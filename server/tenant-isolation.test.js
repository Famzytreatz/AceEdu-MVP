import assert from "node:assert/strict"
import test from "node:test"
import fs from "node:fs"
import path from "node:path"

const routesDir = path.resolve("server/routes")

test("school routes derive tenant IDs from authenticated session or portal middleware", () => {
  const schoolRoutes = [
    "admin.js",
    "academic.js",
    "curriculum.js",
    "finance.js",
    "parents.js",
    "communications.js",
    "registration.js",
  ]
  for (const file of schoolRoutes) {
    const source = fs.readFileSync(path.join(routesDir, file), "utf8")
    assert.match(source, /req\.session\.schoolId/)
  }

  const portalSource = fs.readFileSync(path.join(routesDir, "portal.js"), "utf8")
  assert.match(portalSource, /req\.portalMember\.schoolId/)
  assert.doesNotMatch(portalSource, /body\.schoolId|body\.school_id/)
})

test("school authorization rejects body and query school IDs", () => {
  const securitySource = fs.readFileSync(
    path.resolve("server/security.js"),
    "utf8",
  )
  assert.match(securitySource, /req\.session\?\.schoolId/)
  assert.doesNotMatch(securitySource, /req\.body.*schoolId|req\.query.*schoolId/)
})
