import assert from "node:assert/strict"
import test from "node:test"

import { QueryBuilder } from "./supabase.js"

function fakeClient(responses) {
  const calls = []
  return {
    calls,
    async query(text, values = []) {
      calls.push({ text, values })
      const response = responses.shift() || { rows: [] }
      if (response.error) throw response.error
      return response
    },
  }
}

test("query filters, ordering, range and exact count use parameterized SQL", async () => {
  const client = fakeClient([
    { rows: [{ id: 3, school_id: 42 }] },
    { rows: [{ count: "7" }] },
  ])
  const result = await new QueryBuilder(client, "enrollments")
    .select("id,school_id", { count: "exact" })
    .eq("school_id", 42)
    .neq("status", "deleted")
    .gt("id", 1)
    .gte("id", 2)
    .lt("id", 10)
    .lte("id", 9)
    .in("role", ["student", "teacher"])
    .ilike("full_name", "A%")
    .is("deleted_at", null)
    .not("archived_at", "is", null)
    .order("id", { ascending: false })
    .range(2, 4)

  assert.equal(result.count, 7)
  assert.deepEqual(result.data, [{ id: 3, school_id: 42 }])
  assert.match(client.calls[0].text, /order by "id" desc limit 3 offset 2/)
  assert.match(client.calls[0].text, /"school_id" = \$1/)
  assert.match(client.calls[0].text, /"deleted_at" is null/)
  assert.match(client.calls[0].text, /"archived_at" is not null/)
  assert.deepEqual(client.calls[0].values, [
    42,
    "deleted",
    1,
    2,
    10,
    9,
    "student",
    "teacher",
    "A%",
  ])
  assert.match(client.calls[1].text, /select count\(\*\)::bigint/)
  assert.deepEqual(client.calls[1].values, client.calls[0].values)
})

test("insert, update and upsert preserve return rows and parameterize values", async () => {
  const client = fakeClient([
    { rows: [{ id: "8", name: "First" }] },
    { rows: [{ id: "8", name: "Updated" }] },
    { rows: [{ id: "8", name: "Upserted" }] },
  ])
  const inserted = await new QueryBuilder(client, "test_rows")
    .insert({ name: "First" })
    .select("id,name")
    .single()
  const updated = await new QueryBuilder(client, "test_rows")
    .update({ name: "Updated" })
    .eq("id", 8)
    .select("id,name")
    .single()
  const upserted = await new QueryBuilder(client, "test_rows")
    .upsert({ id: 8, name: "Upserted" }, { onConflict: "id" })
    .select("id,name")
    .single()

  assert.deepEqual(inserted.data, { id: "8", name: "First" })
  assert.deepEqual(updated.data, { id: "8", name: "Updated" })
  assert.deepEqual(upserted.data, { id: "8", name: "Upserted" })
  assert.match(client.calls[0].text, /insert into "test_rows"/)
  assert.match(client.calls[1].text, /where "id" = \$2 returning/)
  assert.match(client.calls[2].text, /on conflict \("id"\) do update set/)
})

test("single and maybeSingle enforce PostgREST cardinality", async () => {
  const client = fakeClient([
    { rows: [] },
    { rows: [] },
    { rows: [{ id: 1 }, { id: 2 }] },
    { rows: [{ id: 1 }, { id: 2 }] },
  ])

  const requiredMissing = await new QueryBuilder(client, "test_rows")
    .select("id")
    .single()
  const optionalMissing = await new QueryBuilder(client, "test_rows")
    .select("id")
    .maybeSingle()
  const requiredMany = await new QueryBuilder(client, "test_rows")
    .select("id")
    .single()
  const optionalMany = await new QueryBuilder(client, "test_rows")
    .select("id")
    .maybeSingle()

  assert.equal(requiredMissing.error.code, "PGRST116")
  assert.equal(optionalMissing.error, null)
  assert.equal(optionalMissing.data, null)
  assert.equal(requiredMany.error.code, "PGRST116")
  assert.equal(optionalMany.error.code, "PGRST116")
  assert.match(client.calls[0].text, /limit 2/)
})

test("empty IN filters match no rows without emitting invalid SQL", async () => {
  const client = fakeClient([{ rows: [] }])
  await new QueryBuilder(client, "test_rows").select("id").in("id", [])
  assert.match(client.calls[0].text, /where false/)
  assert.deepEqual(client.calls[0].values, [])
})

test("nested selections fetch hidden foreign keys and reject unsupported relations", async () => {
  const client = fakeClient([
    { rows: [{ request_id: 5, subject_id: 8 }] },
    { rows: [{ id: 8, name: "Science" }] },
    { rows: [] },
  ])
  const result = await new QueryBuilder(client, "student_subject_request_items")
    .select("request_id,subject:school_subject_options(id,name)")
    .eq("school_id", 42)

  assert.deepEqual(result.data, [
    { request_id: 5, subject: { id: 8, name: "Science" } },
  ])
  assert.match(client.calls[0].text, /"request_id", "subject_id"/)

  const unsupported = await new QueryBuilder(client, "student_subject_request_items")
    .select("request_id,subject:another_table(id)")
  assert.match(unsupported.error.message, /Unsupported nested relationship/)
})
