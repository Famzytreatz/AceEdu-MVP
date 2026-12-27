import assert from "node:assert/strict"
import test from "node:test"
import fs from "node:fs/promises"
import path from "node:path"
import os from "node:os"

import { LocalObjectStorage } from "./storage.js"

test("local object storage rejects unsafe paths and supports signed local operations", async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "aceedu-storage-"))
  process.env.LOCAL_FILE_STORAGE_DIR = root
  const storage = new LocalObjectStorage()
  const bucket = storage.from("aceedu-registration-documents")

  const unsafe = await bucket.upload("../outside.txt", Buffer.from("unsafe"))
  assert.match(unsafe.error.message, /Invalid storage path/)

  const uploaded = await bucket.upload(
    "42/7/document.pdf",
    Buffer.from("%PDF-test"),
  )
  assert.equal(uploaded.error, null)
  const downloaded = await bucket.download("42/7/document.pdf")
  assert.equal(downloaded.error, null)
  assert.equal(
    Buffer.from(await downloaded.data.arrayBuffer()).toString("utf8"),
    "%PDF-test",
  )
  const removed = await bucket.remove(["42/7/document.pdf"])
  assert.equal(removed.error, null)
  await fs.rm(root, { recursive: true, force: true })
})
