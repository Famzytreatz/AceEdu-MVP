import test from "node:test"
import assert from "node:assert/strict"

import { parseCsv } from "./csv-import.js"

test("parses quoted commas, escaped quotes, and blank lines", () => {
  const result = parseCsv(
    'Name,Guardian,Address\r\n"Ada Okafor","Mrs. Okafor","12, River Road"\r\n"Bola ""Bee""","Mr. Bola",""\r\n\r\n',
  )

  assert.deepEqual(result.headers, ["Name", "Guardian", "Address"])
  assert.deepEqual(result.records, [
    { Name: "Ada Okafor", Guardian: "Mrs. Okafor", Address: "12, River Road" },
    { Name: 'Bola "Bee"', Guardian: "Mr. Bola", Address: "" },
  ])
})

test("detects tab-delimited files and disambiguates repeated headers", () => {
  const result = parseCsv("Name\tName\tClass\nAda\tA. Okafor\tJSS 1")
  assert.deepEqual(result.headers, ["Name", "Name (2)", "Class"])
  assert.equal(result.records[0]["Name (2)"], "A. Okafor")
})

test("rejects empty data and unclosed quoted fields", () => {
  assert.throws(() => parseCsv("Name,Class"), /at least one student/)
  assert.throws(() => parseCsv('Name\n"Ada'), /unclosed quotation mark/)
})
