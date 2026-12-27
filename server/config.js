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

export const config = {
  appOrigin: allowedOrigin,
  databaseUrl,
  migrationDatabaseUrl,
  isProduction,
  port,
  sessionSecret,
  trustProxy: process.env.TRUST_PROXY === "true",
}
