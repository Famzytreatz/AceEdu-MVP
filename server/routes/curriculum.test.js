import assert from "node:assert/strict"
import { createServer } from "node:http"
import test from "node:test"
import express from "express"

import curriculumRouter from "./curriculum.js"

test("curriculum pathway routes reject invalid IDs and malformed pathway options", async () => {
  const app = express()
  app.use(express.json())
  app.use((req, _res, next) => {
    req.session = { schoolId: "42" }
    req.school = { schoolType: "Secondary" }
    next()
  })
  app.use("/api/admin/curriculum", curriculumRouter)

  const server = createServer(app)
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve))

  try {
    const baseUrl = `http://127.0.0.1:${server.address().port}/api/admin/curriculum`
    const invalidClass = await fetch(`${baseUrl}/classes/not-an-id/pathways`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    })
    assert.equal(invalidClass.status, 400)

    const invalidLimits = await fetch(`${baseUrl}/classes/4/pathways`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Science",
        description: "",
        minimumSubjects: 5,
        maximumSubjects: 4,
        subjects: [],
        isActive: true,
      }),
    })
    assert.equal(invalidLimits.status, 400)

    const duplicateSubjects = await fetch(`${baseUrl}/classes/4/pathways`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Science",
        description: "",
        minimumSubjects: 1,
        maximumSubjects: 5,
        subjects: [
          { subjectId: "12", isCompulsory: true },
          { subjectId: "12", isCompulsory: false },
        ],
        isActive: true,
      }),
    })
    assert.equal(duplicateSubjects.status, 400)
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()))
    })
  }
})
