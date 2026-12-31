import { createHmac, timingSafeEqual } from "node:crypto"
import fs from "node:fs/promises"
import path from "node:path"
import { config } from "./config.js"
import { pool } from "./database.js"

const allowedBucketNames = new Set([
  "school-classroom-files",
  "aceedu-registration-documents",
])

function validActor(actor) {
  return (
    actor &&
    /^\d+$/.test(String(actor.schoolId || "")) &&
    ["school-admin", "teacher", "student", "parent"].includes(actor.role)
  )
}

function verifyToken(token) {
  const [encoded, signature] = String(token).split(".")
  if (!encoded || !signature) return null
  const expected = createHmac("sha256", config.sessionSecret)
    .update(encoded)
    .digest("base64url")
  const received = Buffer.from(signature)
  const expectedBytes = Buffer.from(expected)
  if (
    received.length !== expectedBytes.length ||
    !timingSafeEqual(received, expectedBytes)
  ) {
    return null
  }
  try {
    const payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"))
    return payload.expiresAt > Date.now() ? payload : null
  } catch {
    return null
  }
}

function signToken(payload) {
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url")
  const signature = createHmac("sha256", config.sessionSecret)
    .update(encoded)
    .digest("base64url")
  return `${encoded}.${signature}`
}

function sessionActor(session) {
  if (session?.schoolId) {
    return { schoolId: String(session.schoolId), role: "school-admin" }
  }
  if (session?.portalSchoolId && session?.portalMemberId && session?.portalRole) {
    return {
      schoolId: String(session.portalSchoolId),
      memberId: String(session.portalMemberId),
      role: session.portalRole,
    }
  }
  return null
}

function isActorEqual(left, right) {
  return (
    left &&
    right &&
    String(left.schoolId) === String(right.schoolId) &&
    String(left.memberId || "") === String(right.memberId || "") &&
    left.role === right.role
  )
}

export async function authorizeObjectAccess({
  bucket,
  storagePath,
  action,
  actor,
}) {
  if (!validActor(actor) || !allowedBucketNames.has(bucket)) return false
  const [pathSchoolId, pathParentId] = storagePath.split("/")
  if (String(actor.schoolId) !== pathSchoolId) return false
  if (bucket === "aceedu-registration-documents") {
    if (actor.role !== "school-admin") return false
    const result = await pool.query(
      `select 1
       from public.school_registration_documents document
       join public.school_registration_forms form
         on form.id = document.form_id
        and form.school_id = document.school_id
       where document.school_id = $1
         and document.form_id = $2
         and document.storage_path = $3
         and (
           ($4 = 'upload' and document.upload_status = 'pending'
             and document.expires_at > now() and form.is_active)
         or ($4 = 'verify-upload' and document.upload_status = 'pending'
           and document.expires_at > now() and form.is_active)
           or ($4 = 'download' and document.upload_status = 'uploaded')
           or ($4 = 'delete' and document.upload_status <> 'deleted')
         )`,
      [actor.schoolId, pathParentId, storagePath, action],
    )
    return result.rowCount === 1
  }

  const classId = pathParentId
  const pathTeacherId = storagePath.split("/")[2]
  if (!/^\d+$/.test(classId || "")) return false
  if (actor.role === "school-admin") {
    const post = await pool.query(
      `select 1 from public.school_classroom_posts
       where school_id = $1 and class_id = $2 and attachment_path = $3`,
      [actor.schoolId, classId, storagePath],
    )
    if (action === "upload") {
      const schoolClass = await pool.query(
        "select 1 from public.school_classes where school_id = $1 and id = $2",
        [actor.schoolId, classId],
      )
      return schoolClass.rowCount === 1
    }
    return post.rowCount === 1
  }

  if (!actor.memberId || !/^\d+$/.test(String(actor.memberId))) return false
  const roleExists =
    actor.role === "parent"
      ? await pool.query(
          `select 1 from public.parent_accounts
           where school_id = $1 and id = $2 and is_active = true`,
          [actor.schoolId, actor.memberId],
        )
      : await pool.query(
          `select 1 from public.enrollments
           where school_id = $1 and id = $2 and role = $3 and status = 'Active'`,
          [actor.schoolId, actor.memberId, actor.role],
        )
  if (roleExists.rowCount !== 1) return false

  if (actor.role === "teacher") {
    if (action === "delete") {
      const ownedPost = await pool.query(
        `select 1 from public.school_classroom_posts
         where school_id = $1 and class_id = $2 and attachment_path = $3
           and author_id = $4`,
        [actor.schoolId, classId, storagePath, actor.memberId],
      )
      return ownedPost.rowCount === 1
    }
    const classAccess = await pool.query(
      `select 1
       from public.school_classes school_class
       join public.enrollments teacher
         on teacher.school_id = school_class.school_id
        and teacher.id = $3
        and teacher.role = 'teacher'
        and teacher.status = 'Active'
       where school_class.school_id = $1
         and school_class.id = $2
         and (
           school_class.class_teacher_id = teacher.id
           or exists (
             select 1 from public.school_subjects subject
             where subject.school_id = school_class.school_id
               and subject.class_id = school_class.id
               and subject.teacher_id = teacher.id
           )
           or exists (
             select 1 from unnest(string_to_array(coalesce(teacher.assigned_classes, ''), ',')) assigned
             where regexp_replace(lower(trim(assigned)), '[^a-z0-9]', '', 'g')
               = regexp_replace(lower(trim(school_class.name)), '[^a-z0-9]', '', 'g')
           )
         )`,
      [actor.schoolId, classId, actor.memberId],
    )
    if (classAccess.rowCount !== 1) return false
    if (action === "upload" || action === "verify-upload") {
      return String(pathTeacherId) === String(actor.memberId)
    }
    if (action === "abandon-upload") {
      if (String(pathTeacherId) !== String(actor.memberId)) return false
      const attached = await pool.query(
        `select 1 from public.school_classroom_posts
         where school_id = $1 and class_id = $2 and attachment_path = $3`,
        [actor.schoolId, classId, storagePath],
      )
      return attached.rowCount === 0
    }
    const exists = await pool.query(
      `select 1 from public.school_classroom_posts
       where school_id = $1 and class_id = $2 and attachment_path = $3`,
      [actor.schoolId, classId, storagePath],
    )
    return exists.rowCount === 1
  }

  const post = await pool.query(
    `select 1 from public.school_classroom_posts
     where school_id = $1 and class_id = $2 and attachment_path = $3`,
    [actor.schoolId, classId, storagePath],
  )
  if (post.rowCount !== 1 || action === "delete" || action === "upload") {
    return false
  }
  if (actor.role === "student") {
    const membership = await pool.query(
      `select 1 from public.enrollments student
       where student.school_id = $1 and student.id = $3
         and student.role = 'student' and student.status = 'Active'
         and (
           student.class_id = $2
           or exists (
             select 1 from public.school_class_students roster
             where roster.school_id = student.school_id
               and roster.class_id = $2
               and roster.student_id = student.id
               and roster.is_active = true
           )
         )`,
      [actor.schoolId, classId, actor.memberId],
    )
    return membership.rowCount === 1
  }
  const parentLink = await pool.query(
    `select 1
     from public.parent_student_links link
     join public.parent_accounts parent
       on parent.school_id = link.school_id
      and parent.id = link.parent_id
      and parent.is_active = true
     join public.enrollments student
       on student.school_id = link.school_id
      and student.id = link.student_id
      and student.role = 'student'
      and student.status = 'Active'
     where link.school_id = $1
       and link.parent_id = $3
       and (
         student.class_id = $2
         or exists (
           select 1 from public.school_class_students roster
           where roster.school_id = student.school_id
             and roster.class_id = $2
             and roster.student_id = student.id
             and roster.is_active = true
         )
       )
     limit 1`,
    [actor.schoolId, classId, actor.memberId],
  )
  return parentLink.rowCount === 1
}

export class LocalObjectStorage {
  constructor({ authorize = authorizeObjectAccess } = {}) {
    this.authorizeOperation = authorize
    this.root = path.resolve(
      process.env.LOCAL_FILE_STORAGE_DIR || "data/files",
    )
  }

  async authorize(input) {
    return this.authorizeOperation(input)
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

  createSignedUrl(bucket, action, storagePath, expiresInSeconds, actor) {
    const token = this.sign({
      bucket,
      action,
      storagePath,
      actor,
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
      !allowedBucketNames.has(bucket) ||
      !req.session
    ) {
      return res.status(403).json({ error: "This file link is invalid or expired." })
    }
    if (action === "upload") {
      const origin = req.get("origin")
      if (origin !== config.appOrigin) {
        return res.status(403).json({ error: "Request origin is not allowed." })
      }
    }

    try {
      const actor = sessionActor(req.session)
      if (
        !actor ||
        (payload.actor && !isActorEqual(actor, payload.actor)) ||
        !(await this.authorize({
          bucket,
          storagePath: payload.storagePath,
          action,
          actor,
        }))
      ) {
        return res.status(403).json({ error: "You are not authorized to access this file." })
      }
      const target = await this.safePath(bucket, payload.storagePath)
      if (action === "upload") {
        if (req.method !== "PUT" && req.method !== "POST") {
          return res.status(405).json({ error: "Method not allowed." })
        }
        await fs.mkdir(path.dirname(target), { recursive: true })
        const maximumSize =
          bucket === "school-classroom-files" ? 5 * 1024 * 1024 : 15 * 1024 * 1024
        if (!Buffer.isBuffer(req.body) || req.body.length > maximumSize) {
          return res.status(413).json({ error: "The file exceeds the allowed size." })
        }
        if (bucket === "aceedu-registration-documents") {
          const reservation = await pool.query(
            `select file_size_bytes, mime_type
             from public.school_registration_documents
             where school_id = $1 and storage_path = $2
               and upload_status = 'pending' and expires_at > now()`,
            [actor.schoolId, payload.storagePath],
          )
          const row = reservation.rows[0]
          if (
            !row ||
            Number(row.file_size_bytes) !== req.body.length ||
            row.mime_type !== req.get("content-type")
          ) {
            return res.status(400).json({
              error: "The upload does not match its active file reservation.",
            })
          }
        }
        await fs.writeFile(target, req.body, { flag: "wx" })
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
      if (!(await this.storage.authorize({
        bucket: this.bucket,
        storagePath,
        action: "upload",
        actor: options.actor,
      }))) {
        throw new Error("File upload is not authorized.")
      }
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

  async download(storagePath, options = {}) {
    try {
      const action = options.action || "download"
      if (!(await this.storage.authorize({
        bucket: this.bucket,
        storagePath,
        action,
        actor: options.actor,
      }))) {
        throw new Error("File download is not authorized.")
      }
      const target = await this.storage.safePath(this.bucket, storagePath)
      const bytes = await fs.readFile(target)
      return { data: new Blob([bytes]), error: null }
    } catch (error) {
      return { data: null, error }
    }
  }

  async remove(storagePaths, options = {}) {
    try {
      const action = options.action || "delete"
      for (const storagePath of storagePaths) {
        if (!(await this.storage.authorize({
          bucket: this.bucket,
          storagePath,
          action,
          actor: options.actor,
        }))) {
          throw new Error("File deletion is not authorized.")
        }
        const target = await this.storage.safePath(this.bucket, storagePath)
        await fs.rm(target, { force: true })
      }
      return { data: [], error: null }
    } catch (error) {
      return { data: null, error }
    }
  }

  async createSignedUrl(storagePath, expiresInSeconds = 60, options = {}) {
    if (
      !(await this.storage.authorize({
        bucket: this.bucket,
        storagePath,
        action: "download",
        actor: options.actor,
      }))
    ) {
      return { data: null, error: new Error("File download is not authorized.") }
    }
    return {
      data: {
        signedUrl: this.storage.createSignedUrl(
          this.bucket,
          "download",
          storagePath,
          expiresInSeconds,
          options.actor,
        ),
      },
      error: null,
    }
  }

  createSignedUploadUrl(storagePath, options = {}) {
    return this.createUploadUrl(storagePath, options)
  }

  async createUploadUrl(storagePath, options = {}) {
    if (
      !(await this.storage.authorize({
        bucket: this.bucket,
        storagePath,
        action: "upload",
        actor: options.actor,
      }))
    ) {
      return { data: null, error: new Error("File upload is not authorized.") }
    }
    const token = this.storage.sign({
      bucket: this.bucket,
      action: "upload",
      storagePath,
      actor: options.actor,
      expiresAt: Date.now() + (options.expiresInSeconds || 60 * 60) * 1000,
    })
    return {
      data: {
        signedUrl: `/api/files/${encodeURIComponent(this.bucket)}/upload/${encodeURIComponent(token)}`,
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
    this.authorizeOperation =
      dependencies.authorize || authorizeObjectAccess
  }

  from(bucket) {
    return new S3StorageBucket(this, bucket)
  }

  async handleRequest(req, res, next) {
    if (!req.path.startsWith("/api/files/")) return next()
    const match = req.path.match(/^\/api\/files\/([^/]+)\/upload\/([^/]+)$/)
    if (!match) return res.status(404).json({ error: "File not found." })
    const bucket = decodeURIComponent(match[1])
    const payload = verifyToken(decodeURIComponent(match[2]))
    const actor = sessionActor(req.session)
    if (
      !payload ||
      payload.action !== "upload" ||
      payload.bucket !== bucket ||
      !allowedBucketNames.has(bucket) ||
      !isActorEqual(actor, payload.actor) ||
      !(await this.authorizeOperation({
        bucket,
        storagePath: payload.storagePath,
        action: "upload",
        actor,
      }))
    ) {
      return res.status(403).json({ error: "You are not authorized to upload this file." })
    }
    if (req.get("origin") !== config.appOrigin) {
      return res.status(403).json({ error: "Request origin is not allowed." })
    }
    if (req.method !== "PUT" && req.method !== "POST") {
      return res.status(405).json({ error: "Method not allowed." })
    }
    const limit =
      bucket === "school-classroom-files" ? 5 * 1024 * 1024 : 15 * 1024 * 1024
    if (!Buffer.isBuffer(req.body) || req.body.length > limit) {
      return res.status(413).json({ error: "The file exceeds the allowed size." })
    }
    try {
      if (bucket === "aceedu-registration-documents") {
        const reservation = await pool.query(
          `select file_size_bytes, mime_type
           from public.school_registration_documents
           where school_id = $1 and storage_path = $2
             and upload_status = 'pending' and expires_at > now()`,
          [actor.schoolId, payload.storagePath],
        )
        const row = reservation.rows[0]
        if (
          !row ||
          Number(row.file_size_bytes) !== req.body.length ||
          row.mime_type !== req.get("content-type")
        ) {
          return res.status(400).json({
            error: "The upload does not match its active file reservation.",
          })
        }
      }
      const { PutObjectCommand } = await import("@aws-sdk/client-s3")
      await this.s3.send(
        new PutObjectCommand({
          Bucket: this.bucketName,
          Key: `${bucket}/${payload.storagePath}`,
          Body: req.body,
          ContentType: req.get("content-type") || "application/octet-stream",
          IfNoneMatch: "*",
        }),
      )
      return res.status(200).json({ uploaded: true })
    } catch (error) {
      return next(error)
    }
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
      if (!(await this.storage.authorizeOperation({
        bucket: this.bucket,
        storagePath,
        action: "upload",
        actor: options.actor,
      }))) {
        throw new Error("File upload is not authorized.")
      }
      const bytes = Buffer.isBuffer(contents) ? contents : Buffer.from(contents)
      const limit =
        this.bucket === "school-classroom-files" ? 5 * 1024 * 1024 : 15 * 1024 * 1024
      if (bytes.length > limit) throw new Error("The file exceeds the allowed size.")
      const { PutObjectCommand } = await import("@aws-sdk/client-s3")
      await this.storage.s3.send(
        new PutObjectCommand({
          Bucket: this.storage.bucketName,
          Key: `${this.bucket}/${storagePath}`,
          Body: bytes,
          ContentType: options.contentType,
          ...(options.upsert === false ? { IfNoneMatch: "*" } : {}),
        }),
      )
      return { data: { path: storagePath }, error: null }
    } catch (error) {
      return { data: null, error }
    }
  }

  async download(storagePath, options = {}) {
    try {
      const action = options.action || "download"
      if (!allowedBucketNames.has(this.bucket)) throw new Error("Invalid storage bucket.")
      if (!(await this.storage.authorizeOperation({
        bucket: this.bucket,
        storagePath,
        action,
        actor: options.actor,
      }))) {
        throw new Error("File download is not authorized.")
      }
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

  async remove(storagePaths, options = {}) {
    try {
      const action = options.action || "delete"
      const { DeleteObjectCommand } = await import("@aws-sdk/client-s3")
      for (const storagePath of storagePaths) {
        if (!(await this.storage.authorizeOperation({
          bucket: this.bucket,
          storagePath,
          action,
          actor: options.actor,
        }))) {
          throw new Error("File deletion is not authorized.")
        }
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
      if (!(await this.storage.authorizeOperation({
        bucket: this.bucket,
        storagePath,
        action: "download",
        actor: options.actor,
      }))) {
        throw new Error("File download is not authorized.")
      }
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
      if (!allowedBucketNames.has(this.bucket)) {
        throw new Error("Invalid storage bucket.")
      }
      if (!(await this.storage.authorizeOperation({
        bucket: this.bucket,
        storagePath,
        action: "upload",
        actor: options.actor,
      }))) {
        throw new Error("File upload is not authorized.")
      }
      const maximumSize =
        this.bucket === "school-classroom-files"
          ? 5 * 1024 * 1024
          : 15 * 1024 * 1024
      if (
        !Number.isSafeInteger(options.contentLength) ||
        options.contentLength < 1 ||
        options.contentLength > maximumSize
      ) {
        throw new Error("The file size is outside the allowed range.")
      }
      if (
        this.bucket === "aceedu-registration-documents" &&
        ![
          "application/pdf",
          "image/jpeg",
          "image/png",
          "image/webp",
        ].includes(options.contentType)
      ) {
        throw new Error("The registration document type is not allowed.")
      }
      const { PutObjectCommand } = await import("@aws-sdk/client-s3")
      const signedUrl = await this.storage.signer(
        new PutObjectCommand({
          Bucket: this.storage.bucketName,
          Key: `${this.bucket}/${storagePath}`,
          ContentLength: options.contentLength,
          ContentType: options.contentType,
          IfNoneMatch: "*",
        }),
        { expiresIn: options.expiresInSeconds || 60 * 60 },
      )
      const expiresInSeconds = options.expiresInSeconds || 60 * 60
      const token = signToken({
        bucket: this.bucket,
        action: "upload",
        storagePath,
        actor: options.actor,
        expiresAt: Date.now() + expiresInSeconds * 1000,
      })
      return {
        data: {
          signedUrl,
          token: storagePath,
        },
        error: null,
      }
    } catch (error) {
      return { data: null, error }
    }
  }
}
