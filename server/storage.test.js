import assert from "node:assert/strict"
import test from "node:test"
import fs from "node:fs/promises"
import path from "node:path"
import os from "node:os"
import express from "express"

import {
  LocalObjectStorage,
  S3CompatibleObjectStorage,
} from "./storage.js"
import { config } from "./config.js"

test("local object storage rejects unsafe paths and supports signed local operations", async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "aceedu-storage-"))
  const storage = new LocalObjectStorage({
    authorize: async ({ actor, storagePath }) =>
      String(actor?.schoolId) === "42" && storagePath.startsWith("42/"),
  })
  storage.root = root
  const bucket = storage.from("aceedu-registration-documents")

  const unsafe = await bucket.upload("../outside.txt", Buffer.from("unsafe"))
  assert.match(unsafe.error.message, /Invalid storage path/)

  const uploaded = await bucket.upload(
    "42/7/document.pdf",
    Buffer.from("%PDF-test"),
    { actor: { schoolId: "42", role: "school-admin" } },
  )
  assert.equal(uploaded.error, null)
  const downloaded = await bucket.download("42/7/document.pdf", {
    actor: { schoolId: "42", role: "school-admin" },
  })
  assert.equal(downloaded.error, null)
  assert.equal(
    Buffer.from(await downloaded.data.arrayBuffer()).toString("utf8"),
    "%PDF-test",
  )
  const removed = await bucket.remove(["42/7/document.pdf"], {
    actor: { schoolId: "42", role: "school-admin" },
  })
  assert.equal(removed.error, null)
  await fs.rm(root, { recursive: true, force: true })
})

test("private signed file routes enforce tenant identity, expiry, size and deletion", async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "aceedu-storage-route-"))
  const storage = new LocalObjectStorage({
    authorize: async ({ actor, storagePath, action }) =>
      String(actor?.schoolId) === "42" &&
      storagePath.startsWith("42/") &&
      ["upload", "download", "delete"].includes(action),
  })

  storage.root = root
  const bucket = storage.from("school-classroom-files")
  const actor = { schoolId: "42", role: "school-admin" }
  const reservationPath = "42/7/document.pdf"
  const signed = await bucket.createSignedUploadUrl(reservationPath, { actor })
  assert.equal(signed.error, null)

  const app = express()
  app.use(express.raw({ limit: "16mb", type: "*/*" }))
  app.use((req, _res, next) => {
    req.session = {
      schoolId: req.get("x-school-id") || "42",
    }
    next()
  })
  app.use((req, res, next) => storage.handleRequest(req, res, next))
  const server = await new Promise((resolve) => {
    const activeServer = app.listen(0, "127.0.0.1", () => resolve(activeServer))
  })

  try {
    const base = `http://127.0.0.1:${server.address().port}`
    const uploadUrl = new URL(signed.data.signedUrl, base)
    const uploadHeaders = {
      origin: config.appOrigin,
      "content-type": "application/pdf",
    }
    const unauthorized = await fetch(uploadUrl, {
      method: "PUT",
      headers: { ...uploadHeaders, "x-school-id": "99" },
      body: "%PDF-test",
    })
    assert.equal(unauthorized.status, 403)
    const oversized = await fetch(uploadUrl, {
      method: "PUT",
      headers: uploadHeaders,
      body: Buffer.alloc(5 * 1024 * 1024 + 1),
    })
    assert.equal(oversized.status, 413)

    const uploaded = await fetch(uploadUrl, {
      method: "PUT",
      headers: uploadHeaders,
      body: "%PDF-test",
    })
    assert.equal(uploaded.status, 200)

    const download = await bucket.createSignedUrl(reservationPath, 60, { actor })
    const deniedDownload = await fetch(new URL(download.data.signedUrl, base), {
      headers: { "x-school-id": "99" },
    })
    assert.equal(deniedDownload.status, 403)
    const downloaded = await fetch(new URL(download.data.signedUrl, base), {
      headers: { "x-school-id": "42" },
    })
    assert.equal(await downloaded.text(), "%PDF-test")

    const expiredToken = storage.sign({
      bucket: "school-classroom-files",
      action: "download",
      storagePath: reservationPath,
      actor,
      expiresAt: Date.now() - 1000,
    })
    const expired = await fetch(
      `${base}/api/files/school-classroom-files/download/${encodeURIComponent(expiredToken)}`,
      { headers: { "x-school-id": "42" } },
    )
    assert.equal(expired.status, 403)

    const deniedDelete = await bucket.remove([reservationPath], {
      actor: { schoolId: "99", role: "school-admin" },
    })
    assert.ok(deniedDelete.error)
    const deleted = await bucket.remove([reservationPath], { actor })
    assert.equal(deleted.error, null)
  } finally {
    await new Promise((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    )
    await fs.rm(root, { recursive: true, force: true })
  }
})

test("S3 upload links are authorized and bind size, MIME type and create-only writes", async () => {
  let signedInput
  const storage = new S3CompatibleObjectStorage({
    s3: { send: async () => ({}) },
    signer: async (command) => {
      signedInput = command.input
      return "https://private-storage.test/upload"
    },
    endpoint: "https://private-storage.test",
    bucketName: "aceedu-private",
    authorize: async ({ actor, storagePath }) =>
      String(actor?.schoolId) === "42" && storagePath.startsWith("42/"),
  })
  const bucket = storage.from("aceedu-registration-documents")
  const options = {
    actor: { schoolId: "42", role: "school-admin" },
    contentLength: 100,
    contentType: "application/pdf",
  }

  const denied = await bucket.createSignedUploadUrl("99/form/document.pdf", options)
  assert.ok(denied.error)

  const signed = await bucket.createSignedUploadUrl(
    "42/form/document.pdf",
    options,
  )
  assert.equal(signed.error, null)
  assert.equal(signed.data.signedUrl, "https://private-storage.test/upload")
  assert.equal(signedInput.ContentLength, 100)
  assert.equal(signedInput.ContentType, "application/pdf")
  assert.equal(signedInput.IfNoneMatch, "*")

  const oversized = await bucket.createSignedUploadUrl("42/form/large.pdf", {
    ...options,
    contentLength: 15 * 1024 * 1024 + 1,
  })
  assert.ok(oversized.error)
})
