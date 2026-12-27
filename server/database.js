import pg from "pg"
import { config } from "./config.js"

const { Pool } = pg

function poolOptions(connectionString) {
  if (!connectionString) return null
  return {
    connectionString,
    ssl: connectionString.includes("sslmode=require")
      ? { rejectUnauthorized: true }
      : false,
    max: Number.parseInt(process.env.DATABASE_POOL_MAX || "10", 10),
    idleTimeoutMillis: Number.parseInt(
      process.env.DATABASE_IDLE_TIMEOUT_MS || "30000",
      10,
    ),
    connectionTimeoutMillis: Number.parseInt(
      process.env.DATABASE_CONNECTION_TIMEOUT_MS || "10000",
      10,
    ),
  }
}

export const pool = config.databaseUrl
  ? new Pool(poolOptions(config.databaseUrl))
  : null

export const migrationPool = config.migrationDatabaseUrl
  ? new Pool({
      ...poolOptions(config.migrationDatabaseUrl),
      max: 1,
    })
  : null

export async function query(text, values = []) {
  if (!pool) throw new Error("DATABASE_URL is not configured.")
  return pool.query(text, values)
}

export async function verifyDatabaseConnection() {
  if (!pool) return null
  const result = await pool.query(
    "select current_database() as database_name, current_setting('server_version') as server_version",
  )
  return result.rows[0]
}

export async function closeDatabasePools() {
  await Promise.all(
    [pool, migrationPool]
      .filter(Boolean)
      .map((activePool) => activePool.end()),
  )
}
