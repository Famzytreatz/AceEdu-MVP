import fs from "node:fs/promises"
import path from "node:path"
import pg from "pg"
import "dotenv/config"

const { Client } = pg

const connectionString = process.env.MIGRATION_DATABASE_URL?.trim()

if (!connectionString) {
  throw new Error(
    "Set MIGRATION_DATABASE_URL for direct migrations. DATABASE_URL is the pooled application connection.",
  )
}

const migrationDir = path.resolve("neon/migrations")
const files = (await fs.readdir(migrationDir))
  .filter((file) => file.endsWith(".sql"))
  .sort()

const client = new Client({
  connectionString,
  ssl: connectionString.includes("sslmode=require")
    ? { rejectUnauthorized: true }
    : false,
  connectionTimeoutMillis: Number.parseInt(
    process.env.DATABASE_CONNECTION_TIMEOUT_MS || "10000",
    10,
  ),
  query_timeout: Number.parseInt(
    process.env.DATABASE_QUERY_TIMEOUT_MS || "30000",
    10,
  ),
})

await client.connect()

try {
  await client.query(
    `create table if not exists public.schema_migrations (
      filename text primary key,
      applied_at timestamptz not null default now()
    )`,
  )

  for (const file of files) {
    const applied = await client.query(
      "select 1 from public.schema_migrations where filename = $1",
      [file],
    )
    if (applied.rowCount) {
      console.log(`Skipping already-applied migration ${file}`)
      continue
    }

    const sql = await fs.readFile(path.join(migrationDir, file), "utf8")
    await client.query("begin")
    try {
      await client.query(sql)
      await client.query(
        "insert into public.schema_migrations (filename) values ($1)",
        [file],
      )
      await client.query("commit")
      console.log(`Applied migration ${file}`)
    } catch (error) {
      await client.query("rollback")
      throw new Error(`Migration ${file} failed and was rolled back: ${error.message}`)
    }
  }
} finally {
  await client.end()
}
