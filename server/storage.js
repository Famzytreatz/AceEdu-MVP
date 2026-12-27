import { createHmac, timingSafeEqual } from "node:crypto"
import fs from "node:fs/promises"
import path from "node:path"
import { config } from "./config.js"

const allowedBucketNames = new Set([
  "school-classroom-files",
  "aceedu-registration-documents",
])

export class LocalObjectStorage {
  constructor() {
    this.root = path.resolve(
      process.env.LOCAL_FILE_STORAGE_DIR || "data/files",
    )
  }

  async safePath(bucket, storagePath) {
    if (!allowedBucketNames.has(bucket) || typeof storagePath !== "string") {
      throw new Error("Invalid storage path.")
    }
    const base = path.resolve(this.root, bucket)
    const target = path.resolve(base, storagePath)
    if (target !== base && !target.startsWith(`${base}${path.sep}`)) {
      throw new Error("Invalid storage path.")
    }
    return target
  }

  sign(payload) {
    const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url")
    const signature = createHmac("sha256", config.sessionSecret)
      .update(encoded)
      .digest("base64url")
    return `${encoded}.${signature}`
  }

  verify(token) {
    const [encoded, signature] = String(token).split(".")
    if (!encoded || !signature) return null
    const expected = createHmac("sha256", config.sessionSecret)
      .update(encoded)
      .digest("base64url")
    const a = Buffer.from(signature)
    const b = Buffer.from(expected)
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null
    try {
      const payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"))
      if (!payload.expiresAt || payload.expiresAt < Date.now()) return null
      return payload
    } catch {
      return null
    }
  }

  createSignedUrl(bucket, action, storagePath, expiresInSeconds) {
    const token = this.sign({
      bucket,
      action,
      storagePath,
      expiresAt: Date.now() + expiresInSeconds * 1000,
    })
    return `/api/files/${encodeURIComponent(bucket)}/${action}/${encodeURIComponent(token)}`
  }

  from(bucket) {
    return new LocalStorageBucket(this, bucket)
  }

  async handleRequest(req, res, next) {
    if (!req.path.startsWith("/api/files/")) return next()
    const match = req.path.match(/^\/api\/files\/([^/]+)\/(upload|download)\/([^/]+)$/)
    if (!match) return res.status(404).json({ error: "File not found." })
    const bucket = decodeURIComponent(match[1])
    const action = match[2]
    const payload = this.verify(decodeURIComponent(match[3]))
    if (
      !payload ||
      payload.bucket !== bucket ||
      payload.action !== action ||
      !allowedBucketNames.has(bucket)
    ) {
      return res.status(403).json({ error: "This file link is invalid or expired." })
    }

    try {
      const target = await this.safePath(bucket, payload.storagePath)
      if (action === "upload") {
        if (req.method !== "PUT" && req.method !== "POST") {
          return res.status(405).json({ error: "Method not allowed." })
        }
        await fs.mkdir(path.dirname(target), { recursive: true })
        await fs.writeFile(target, req.body)
        return res.status(200).json({ uploaded: true })
      }
      if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed." })
      const bytes = await fs.readFile(target)
      res.set("Cache-Control", "private, max-age=60")
      res.set("Content-Type", "application/octet-stream")
      res.set("Content-Disposition", "inline")
      return res.send(bytes)
    } catch (error) {
      if (error?.code === "ENOENT") {
        return res.status(404).json({ error: "File not found." })
      }
      return next(error)
    }
  }
}

class LocalStorageBucket {
  constructor(storage, bucket) {
    this.storage = storage
    this.bucket = bucket
  }

  async upload(storagePath, contents, options = {}) {
    try {
      const target = await this.storage.safePath(this.bucket, storagePath)
      await fs.mkdir(path.dirname(target), { recursive: true })
      await fs.writeFile(
        target,
        Buffer.isBuffer(contents) ? contents : Buffer.from(contents),
        { flag: options.upsert === false ? "wx" : "w" },
      )
      return { data: { path: storagePath }, error: null }
    } catch (error) {
      return { data: null, error }
    }
  }

  async download(storagePath) {
    try {
      const target = await this.storage.safePath(this.bucket, storagePath)
      const bytes = await fs.readFile(target)
      return { data: new Blob([bytes]), error: null }
    } catch (error) {
      return { data: null, error }
    }
  }

  async remove(storagePaths) {
    try {
      for (const storagePath of storagePaths) {
        const target = await this.storage.safePath(this.bucket, storagePath)
        await fs.rm(target, { force: true })
      }
      return { data: [], error: null }
    } catch (error) {
      return { data: null, error }
    }
  }

  createSignedUrl(storagePath, expiresInSeconds = 60) {
    return {
      data: {
        signedUrl: this.storage.createSignedUrl(
          this.bucket,
          "download",
          storagePath,
          expiresInSeconds,
        ),
      },
      error: null,
    }
  }

  createSignedUploadUrl(storagePath, options = {}) {
    return {
      data: {
        signedUrl: this.storage.createSignedUrl(
          this.bucket,
          "upload",
          storagePath,
          options.expiresInSeconds || 60 * 60,
        ),
        token: storagePath,
      },
      error: null,
    }
  }
}

export class S3CompatibleObjectStorage {
  constructor(dependencies) {
    this.s3 = dependencies.s3
    this.signer = dependencies.signer
    this.endpoint = dependencies.endpoint
    this.bucketName = dependencies.bucketName
  }

  from(bucket) {
    return new S3StorageBucket(this, bucket)
  }

  handleRequest(req, res, next) {
    if (req.path.startsWith("/api/files/")) {
      return res.status(404).json({
        error: "This object-storage provider uses signed URLs, not local file routes.",
      })
    }
    return next()
  }
}

class S3StorageBucket {
  constructor(storage, bucket) {
    this.storage = storage
    this.bucket = bucket
  }

  async upload(storagePath, contents, options = {}) {
    try {
      if (!allowedBucketNames.has(this.bucket)) throw new Error("Invalid storage bucket.")
      const { PutObjectCommand } = await import("@aws-sdk/client-s3")
      await this.storage.s3.send(
        new PutObjectCommand({
          Bucket: this.storage.bucketName,
          Key: `${this.bucket}/${storagePath}`,
          Body: Buffer.isBuffer(contents) ? contents : Buffer.from(contents),
          ContentType: options.contentType,
        }),
      )
      return { data: { path: storagePath }, error: null }
    } catch (error) {
      return { data: null, error }
    }
  }

  async download(storagePath) {
    try {
      if (!allowedBucketNames.has(this.bucket)) throw new Error("Invalid storage bucket.")
      const { GetObjectCommand } = await import("@aws-sdk/client-s3")
      const response = await this.storage.s3.send(
        new GetObjectCommand({
          Bucket: this.storage.bucketName,
          Key: `${this.bucket}/${storagePath}`,
        }),
      )
      const chunks = []
      for await (const chunk of response.Body) chunks.push(Buffer.from(chunk))
      return { data: new Blob(chunks), error: null }
    } catch (error) {
      return { data: null, error }
    }
  }

  async remove(storagePaths) {
    try {
      const { DeleteObjectCommand } = await import("@aws-sdk/client-s3")
      for (const storagePath of storagePaths) {
        await this.storage.s3.send(
          new DeleteObjectCommand({
            Bucket: this.storage.bucketName,
            Key: `${this.bucket}/${storagePath}`,
          }),
        )
      }
      return { data: [], error: null }
    } catch (error) {
      return { data: null, error }
    }
  }

  async createSignedUrl(storagePath, expiresInSeconds = 60, options = {}) {
    try {
      const { GetObjectCommand } = await import("@aws-sdk/client-s3")
      const command = new GetObjectCommand({
        Bucket: this.storage.bucketName,
        Key: `${this.bucket}/${storagePath}`,
        ...(options.download
          ? {
              ResponseContentDisposition: `attachment; filename="${String(options.download).replace(/["\\]/g, "_")}"`,
            }
          : {}),
      })
      const signedUrl = await this.storage.signer(command, {
        expiresIn: expiresInSeconds,
      })
      return { data: { signedUrl }, error: null }
    } catch (error) {
      return { data: null, error }
    }
  }

  async createSignedUploadUrl(storagePath, options = {}) {
    try {
      const { PutObjectCommand } = await import("@aws-sdk/client-s3")
      const command = new PutObjectCommand({
        Bucket: this.storage.bucketName,
        Key: `${this.bucket}/${storagePath}`,
        ...(options.contentType ? { ContentType: options.contentType } : {}),
      })
      const signedUrl = await this.storage.signer(command, {
        expiresIn: options.expiresInSeconds || 60 * 60,
      })
      return {
        data: { signedUrl, token: storagePath },
        error: null,
      }
    } catch (error) {
      return { data: null, error }
    }
  }
}
