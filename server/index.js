import { config } from "./config.js"
import { createApp } from "./app.js"
import { logError } from "./error-logging.js"
import { closeDatabasePools, verifyDatabaseConnection } from "./database.js"

async function start() {
  await verifyDatabaseConnection()
  const app = createApp()
  const server = app.listen(config.port, "0.0.0.0", () => {
    console.log(`AceEdu server listening on port ${config.port}`)
  })

  for (const signal of ["SIGINT", "SIGTERM"]) {
    process.once(signal, () => {
      server.close(async () => {
        await closeDatabasePools()
        process.exit(0)
      })
    })
  }
}

start().catch((error) => {
  logError("AceEdu API startup failed:", error)
  process.exitCode = 1
})
