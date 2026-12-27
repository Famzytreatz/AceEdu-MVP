import "dotenv/config"

const isProduction = process.env.NODE_ENV === "production"
const databaseUrl = process.env.DATABASE_URL?.trim()
const migrationDatabaseUrl = process.env.MIGRATION_DATABASE_URL?.trim()
const sessionSecret = process.env.SESSION_SECRET

if (!sessionSecret || Buffer.byteLength(sessionSecret) < 32) {
  throw new Error("SESSION_SECRET must contain at least 32 bytes.")
}

const appOrigin = process.env.APP_ORIGIN || (isProduction ? "" : "http://localhost:8443")
if (!appOrigin) {
  throw new Error("APP_ORIGIN is required in production.")
}

let allowedOrigin
try {
  allowedOrigin = new URL(appOrigin).origin
} catch {
  throw new Error("APP_ORIGIN must be a valid absolute URL.")
}
if (isProduction && new URL(appOrigin).protocol !== "https:") {
  throw new Error("APP_ORIGIN must use HTTPS in production.")
}

const port = Number.parseInt(process.env.PORT || "3001", 10)
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("PORT must be a valid TCP port number.")
}

if (isProduction) {
  for (const [name, value] of [
    ["OBJECT_STORAGE_ENDPOINT", process.env.OBJECT_STORAGE_ENDPOINT],
    ["OBJECT_STORAGE_ACCESS_KEY_ID", process.env.OBJECT_STORAGE_ACCESS_KEY_ID],
    ["OBJECT_STORAGE_SECRET_ACCESS_KEY", process.env.OBJECT_STORAGE_SECRET_ACCESS_KEY],
    ["OBJECT_STORAGE_BUCKET", process.env.OBJECT_STORAGE_BUCKET],
  ]) {
    if (!value?.trim()) {
      throw new Error(`${name} is required for production object storage.`)
    }
  }
}

export const config = {
  appOrigin: allowedOrigin,
  databaseUrl,
  migrationDatabaseUrl,
  isProduction,
  port,
  sessionSecret,
  objectStorageEndpoint: process.env.OBJECT_STORAGE_ENDPOINT?.trim() || null,
  objectStorageRegion: process.env.OBJECT_STORAGE_REGION?.trim() || "auto",
  objectStorageAccessKeyId:
    process.env.OBJECT_STORAGE_ACCESS_KEY_ID?.trim() || null,
  objectStorageSecretAccessKey:
    process.env.OBJECT_STORAGE_SECRET_ACCESS_KEY?.trim() || null,
  objectStorageBucket: process.env.OBJECT_STORAGE_BUCKET?.trim() || null,
  objectStorageForcePathStyle:
    process.env.OBJECT_STORAGE_FORCE_PATH_STYLE === "true",
  trustProxy: process.env.TRUST_PROXY === "true",
}
