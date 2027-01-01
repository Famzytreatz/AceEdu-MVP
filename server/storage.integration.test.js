import assert from "node:assert/strict"
import test from "node:test"
import { randomUUID } from "node:crypto"

import {
  DeleteObjectCommand,
  GetObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3"
import { getSignedUrl } from "@aws-sdk/s3-request-presigner"
import { S3CompatibleObjectStorage } from "./storage.js"

const enabled =
  process.env.ACEEDU_RUN_STORAGE_INTEGRATION === "true" &&
  process.env.ACEEDU_STORAGE_INTEGRATION_CONFIRM_NONPRODUCTION === "true"
const endpoint = process.env.OBJECT_STORAGE_ENDPOINT?.trim()
const bucket = process.env.OBJECT_STORAGE_BUCKET?.trim()
const accessKeyId = process.env.OBJECT_STORAGE_ACCESS_KEY_ID?.trim()
const secretAccessKey = process.env.OBJECT_STORAGE_SECRET_ACCESS_KEY?.trim()

test("S3-compatible private object lifecycle", {
  skip:
    !enabled || !endpoint || !bucket || !accessKeyId || !secretAccessKey
      ? "Set storage integration opt-in, non-production confirmation, and S3-compatible environment variables"
      : false,
}, async () => {
  const client = new S3Client({
    endpoint,
    region: process.env.OBJECT_STORAGE_REGION || "auto",
    forcePathStyle: process.env.OBJECT_STORAGE_FORCE_PATH_STYLE === "true",
    credentials: { accessKeyId, secretAccessKey },
  })
  const storage = new S3CompatibleObjectStorage({
    s3: client,
    signer: (command, options) => getSignedUrl(client, command, options),
    endpoint,
    bucketName: bucket,
    authorize: async ({ actor, storagePath }) =>
      String(actor?.schoolId) === "42" && storagePath.startsWith("42/"),
  })
  const storagePath = `42/aceedu-integration/${randomUUID()}.txt`
  const expiredPath = `${storagePath}.expired`
  const key = `school-classroom-files/${storagePath}`
  const expiredKey = `school-classroom-files/${expiredPath}`
  const body = Buffer.from("private integration fixture")
  const actor = { schoolId: "42", memberId: "17", role: "teacher" }

  try {
    const upload = await storage
      .from("school-classroom-files")
      .createSignedUploadUrl(storagePath, {
        actor,
        contentLength: body.length,
        contentType: "text/plain",
      })
    assert.equal(upload.error, null)
    const deniedUpload = await storage
      .from("school-classroom-files")
      .createSignedUploadUrl(storagePath, {
        actor: { ...actor, schoolId: "99" },
        contentLength: body.length,
        contentType: "text/plain",
      })
    assert.ok(deniedUpload.error)

    const oversized = await storage
      .from("school-classroom-files")
      .createSignedUploadUrl(`${storagePath}.oversized`, {
        actor,
        contentLength: 5 * 1024 * 1024 + 1,
        contentType: "text/plain",
      })
    assert.ok(oversized.error)

    const expiredUpload = await storage
      .from("school-classroom-files")
      .createSignedUploadUrl(expiredPath, {
        actor,
        contentLength: body.length,
        contentType: "text/plain",
        expiresInSeconds: 3,
      })
    assert.equal(expiredUpload.error, null)
    await new Promise((resolve) => setTimeout(resolve, 5000))
    const expiredUploadResponse = await fetch(expiredUpload.data.signedUrl, {
      method: "PUT",
      headers: { "content-type": "text/plain", "if-none-match": "*" },
      body,
    })
    assert.equal(expiredUploadResponse.ok, false)

    const uploadUrl = new URL(upload.data.signedUrl)
    assert.match(
      uploadUrl.searchParams.get("X-Amz-SignedHeaders"),
      /content-length/,
    )
    assert.match(
      uploadUrl.searchParams.get("X-Amz-SignedHeaders"),
      /if-none-match/,
    )
    const uploaded = await fetch(upload.data.signedUrl, {
      method: "PUT",
      headers: { "content-type": "text/plain", "if-none-match": "*" },
      body,
    })
    assert.equal(uploaded.status, 200)

    const signed = await storage
      .from("school-classroom-files")
      .createSignedUrl(storagePath, 60, { actor })
    assert.equal(signed.error, null)
    const deniedDownload = await storage
      .from("school-classroom-files")
      .createSignedUrl(storagePath, 60, {
        actor: { ...actor, schoolId: "99" },
      })
    assert.ok(deniedDownload.error)
    const signedUrl = signed.data.signedUrl
    const unauthorized = await fetch(signedUrl.split("?")[0])
    assert.equal(unauthorized.ok, false)

    const authorized = await fetch(signedUrl)
    assert.equal(authorized.status, 200)
    assert.equal(await authorized.text(), body.toString())

    const expiringUrl = await getSignedUrl(
      client,
      new GetObjectCommand({ Bucket: bucket, Key: key }),
      { expiresIn: 3 },
    )
    await new Promise((resolve) => setTimeout(resolve, 5000))
    const expired = await fetch(expiringUrl)
    assert.equal(expired.ok, false)

    const deniedDelete = await storage
      .from("school-classroom-files")
      .remove([storagePath], {
        actor: { ...actor, schoolId: "99" },
      })
    assert.ok(deniedDelete.error)
    const removed = await storage
      .from("school-classroom-files")
      .remove([storagePath], { actor })
    assert.equal(removed.error, null)
    const deletedUrl = await getSignedUrl(
      client,
      new GetObjectCommand({ Bucket: bucket, Key: key }),
      { expiresIn: 30 },
    )
    const missing = await fetch(deletedUrl)
    assert.equal(missing.ok, false)
  } finally {
    await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }))
    await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: expiredKey }))
    client.destroy()
  }
})
