import session from "express-session"
import { pool } from "./database.js"

function sessionExpiry(sessionData) {
  const expiry = sessionData.cookie?.expires
    ? new Date(sessionData.cookie.expires)
    : new Date(Date.now() + (sessionData.cookie?.maxAge ?? 8 * 60 * 60 * 1000))
  if (!Number.isFinite(expiry.getTime())) throw new Error("Session expiration is invalid.")
  return expiry.toISOString()
}

function complete(operation, callback) {
  operation.then(
    (value) => callback?.(null, value),
    (error) => callback?.(error),
  )
}

export class PostgresSessionStore extends session.Store {
  constructor(client = pool) {
    super()
    this.client = client
    this.lastCleanupAt = 0
  }

  get(sid, callback) {
    complete(
      (async () => {
        const result = await this.client.query(
          "select sess from public.sessions where sid = $1 and expire > now()",
          [sid],
        )
        return result.rows[0]?.sess ?? null
      })(),
      callback,
    )
  }

  set(sid, sessionData, callback) {
    complete(
      (async () => {
        const now = Date.now()
        if (now - this.lastCleanupAt > 15 * 60 * 1000) {
          await this.client.query(
            "delete from public.sessions where expire <= $1",
            [new Date(now).toISOString()],
          )
          this.lastCleanupAt = now
        }

        await this.client.query(
          `insert into public.sessions (sid, sess, expire)
           values ($1, $2::jsonb, $3)
           on conflict (sid) do update
           set sess = excluded.sess, expire = excluded.expire`,
          [sid, JSON.stringify(sessionData), sessionExpiry(sessionData)],
        )
      })(),
      callback,
    )
  }

  touch(sid, sessionData, callback) {
    complete(
      (async () => {
        await this.client.query(
          "update public.sessions set expire = $1 where sid = $2",
          [sessionExpiry(sessionData), sid],
        )
      })(),
      callback,
    )
  }

  destroy(sid, callback) {
    complete(
      (async () => {
        await this.client.query(
          "delete from public.sessions where sid = $1",
          [sid],
        )
      })(),
      callback,
    )
  }
}
