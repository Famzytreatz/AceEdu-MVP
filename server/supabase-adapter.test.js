import assert from "node:assert/strict"
import test from "node:test"
import fs from "node:fs"

test("compatibility adapter source covers every referenced Supabase method family", () => {
  const adapter = fs.readFileSync("server/supabase.js", "utf8")
  for (const method of [
    "select",
    "insert",
    "update",
    "upsert",
    "delete",
    "eq",
    "neq",
    "gt",
    "gte",
    "lt",
    "lte",
    "in",
    "ilike",
    "is",
    "not",
    "order",
    "limit",
    "range",
    "maybeSingle",
    "single",
    "rpc",
  ]) {
    assert.match(adapter, new RegExp(`\\b${method}\\b`))
  }
})

test("compatibility adapter does not use the Supabase SDK", () => {
  const adapter = fs.readFileSync("server/supabase.js", "utf8")
  const packageJson = JSON.parse(fs.readFileSync("package.json", "utf8"))
  assert.doesNotMatch(adapter, /@supabase\/supabase-js|createClient/)
  assert.equal(packageJson.dependencies["@supabase/supabase-js"], undefined)
})
