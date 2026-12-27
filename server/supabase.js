import { createHmac, timingSafeEqual } from "node:crypto"
import fs from "node:fs/promises"
import path from "node:path"
import { pool } from "./database.js"
import { config } from "./config.js"

const allowedBucketNames = new Set([
  "school-classroom-files",
  "aceedu-registration-documents",
])
const storageRoot = path.resolve(
  process.env.LOCAL_FILE_STORAGE_DIR || "data/files",
)

function identifier(value) {
  if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(value)) {
    throw new Error("Invalid PostgreSQL identifier.")
  }
  return `"${value}"`
}

function quoteTable(table) {
  return table
    .split(".")
    .map(identifier)
    .join(".")
}

function toPostgresValue(value) {
  if (typeof value === "object" && value !== null) return JSON.stringify(value)
  return value
}

function normalizeError(error) {
  if (!error) return null
  return error
}

class QueryBuilder {
  constructor(client, table, operation = "select") {
    this.client = client
    this.table = table
    this.operation = operation
    this.payload = null
    this.columns = "*"
    this.filters = []
    this.orders = []
    this.limitValue = null
    this.offsetValue = null
    this.upsertOptions = null
    this.values = []
  }

  select(columns = "*") {
    this.columns = columns
    return this
  }

  insert(payload) {
    this.operation = "insert"
    this.payload = payload
    return this
  }

  update(payload) {
    this.operation = "update"
    this.payload = payload
    return this
  }

  upsert(payload, options = {}) {
    this.operation = "upsert"
    this.payload = payload
    this.upsertOptions = options
    return this
  }

  delete() {
    this.operation = "delete"
    return this
  }

  addFilter(column, operator, value) {
    this.filters.push({ column, operator, value })
    return this
  }

  eq(column, value) {
    return this.addFilter(column, "eq", value)
  }
  neq(column, value) {
    return this.addFilter(column, "neq", value)
  }
  gt(column, value) {
    return this.addFilter(column, "gt", value)
  }
  gte(column, value) {
    return this.addFilter(column, "gte", value)
  }
  lt(column, value) {
    return this.addFilter(column, "lt", value)
  }
  lte(column, value) {
    return this.addFilter(column, "lte", value)
  }
  in(column, values) {
    return this.addFilter(column, "in", values)
  }
  ilike(column, value) {
    return this.addFilter(column, "ilike", value)
  }
  is(column, value) {
    return this.addFilter(column, "is", value)
  }
  not(column, operator, value) {
    return this.addFilter(column, "not", { operator, value })
  }

  order(column, options = {}) {
    this.orders.push({
      column,
      ascending: options.ascending !== false,
    })
    return this
  }

  limit(value) {
    this.limitValue = Number(value)
    return this
  }

  range(from, to) {
    this.offsetValue = Number(from)
    this.limitValue = Number(to) - Number(from) + 1
    return this
  }

  parameter(value) {
    this.values.push(toPostgresValue(value))
    return `$${this.values.length}`
  }

  buildFilter(filter) {
    const column = identifier(filter.column)
    const value = filter.value
    switch (filter.operator) {
      case "eq":
        return `${column} = ${this.parameter(value)}`
      case "neq":
        return `${column} <> ${this.parameter(value)}`
      case "gt":
        return `${column} > ${this.parameter(value)}`
      case "gte":
        return `${column} >= ${this.parameter(value)}`
      case "lt":
        return `${column} < ${this.parameter(value)}`
      case "lte":
        return `${column} <= ${this.parameter(value)}`
      case "in": {
        if (!Array.isArray(value) || value.length === 0) return "false"
        return `${column} in (${value.map((item) => this.parameter(item)).join(", ")})`
      }
      case "ilike":
        return `${column} ilike ${this.parameter(value)}`
      case "is":
        return value === null
          ? `${column} is null`
          : `${column} is ${this.parameter(value)}`
      case "not":
        if (filter.value.operator === "is" && filter.value.value === null) {
          return `${column} is not null`
        }
        return `${column} <> ${this.parameter(filter.value.value)}`
      default:
        throw new Error(`Unsupported PostgreSQL filter: ${filter.operator}`)
    }
  }

  buildColumns() {
    if (this.columns === "*") return "*"
    return this.parseSelections()
      .filter((selection) => !selection.nested)
      .map((selection) => identifier(selection.column))
      .join(", ") || "*"
  }

  parseSelections() {
    const selections = []
    let start = 0
    let depth = 0
    for (let index = 0; index <= this.columns.length; index += 1) {
      const character = this.columns[index]
      if (character === "(") depth += 1
      if (character === ")") depth -= 1
      if ((character === "," && depth === 0) || index === this.columns.length) {
        const selection = this.columns.slice(start, index).trim()
        start = index + 1
        if (!selection) continue
        const relationship = selection.match(/^([a-zA-Z_][a-zA-Z0-9_]*)\:([a-zA-Z_][a-zA-Z0-9_]*)\((.*)\)$/)
        if (relationship) {
          selections.push({
            nested: true,
            alias: relationship[1],
            table: relationship[2],
            columns: relationship[3].split(",").map((column) => column.trim()),
          })
        } else {
          selections.push({ nested: false, column: selection })
        }
      }
    }
    return selections
  }

  async hydrateRelationships(rows) {
    const nestedSelections = this.parseSelections().filter((selection) => selection.nested)
    if (!nestedSelections.length || !rows.length) return rows

    for (const selection of nestedSelections) {
      for (const row of rows) {
        let related = null
        if (selection.alias === "class_level" && row.class_level_id) {
          const result = await pool.query(
            `select ${selection.columns.map(identifier).join(", ")}
             from public."school_class_levels"
             where id = $1 and school_id = $2`,
            [row.class_level_id, row.school_id],
          )
          related = result.rows[0] ?? null
        } else if (selection.alias === "subject" && row.subject_id) {
          const result = await pool.query(
            `select ${selection.columns.map(identifier).join(", ")}
             from public."school_subject_options"
             where id = $1`,
            [row.subject_id],
          )
          related = result.rows[0] ?? null
        } else if (selection.alias === "rules" && row.class_level_id) {
          const result = await pool.query(
            `select ${selection.columns.map(identifier).join(", ")}
             from public."school_class_subject_rules"
             where school_id = $1 and class_level_id = $2`,
            [row.school_id, row.class_level_id],
          )
          related = result.rows[0] ?? null
        } else if (selection.alias === "subjects" && row.id) {
          const result = await pool.query(
            `select ${selection.columns.map(identifier).join(", ")}
             from public."school_subject_options"
             where school_id = $1 and class_level_id = $2
             order by name`,
            [row.school_id, row.id],
          )
          related = result.rows
        }
        row[selection.alias] = related
      }
    }
    return rows
  }

  buildWhere() {
    if (!this.filters.length) return ""
    return ` where ${this.filters.map((filter) => this.buildFilter(filter)).join(" and ")}`
  }

  buildPayloadColumns() {
    const entries = Object.entries(this.payload || {})
    return {
      entries,
      columns: entries.map(([key]) => identifier(key)).join(", "),
    }
  }

  async execute() {
    try {
      let text
      let returning = this.columns !== undefined

      if (this.operation === "select") {
        text = `select ${this.buildColumns()} from ${quoteTable(this.table)}`
        text += this.buildWhere()
        if (this.orders.length) {
          text += ` order by ${this.orders
            .map((order) => `${identifier(order.column)} ${order.ascending ? "asc" : "desc"}`)
            .join(", ")}`
        }
        if (Number.isInteger(this.limitValue)) {
          text += ` limit ${this.limitValue}`
        }
        if (Number.isInteger(this.offsetValue)) {
          text += ` offset ${this.offsetValue}`
        }
      } else if (this.operation === "insert" || this.operation === "upsert") {
        const rows = Array.isArray(this.payload) ? this.payload : [this.payload]
        if (!rows.length) return { data: [], error: null }
        const { entries } = this.buildPayloadColumns()
        const columnNames = entries.map(([key]) => identifier(key))
        const rowPlaceholders = rows.map((row) =>
          `(${entries
            .map(([key]) => this.parameter(toPostgresValue(row[key])))
            .join(", ")})`,
        )
        text = `insert into ${quoteTable(this.table)} (${columnNames.join(", ")}) values ${rowPlaceholders.join(", ")}`
        if (this.operation === "upsert" && this.upsertOptions?.onConflict) {
          text += ` on conflict (${this.upsertOptions.onConflict
            .split(",")
            .map((column) => identifier(column.trim()))
            .join(", ")})`
          if (this.upsertOptions.ignoreDuplicates) {
            text += " do nothing"
          } else {
            text += " do update set "
            text += entries
              .map(([key]) => `${identifier(key)} = excluded.${identifier(key)}`)
              .join(", ")
          }
        }
        if (returning) text += ` returning ${this.buildColumns()}`
      } else if (this.operation === "update") {
        const { entries } = this.buildPayloadColumns()
        if (!entries.length) return { data: [], error: null }
        text = `update ${quoteTable(this.table)} set ${entries
          .map(([key, value]) => `${identifier(key)} = ${this.parameter(value)}`)
          .join(", ")}`
        text += this.buildWhere()
        if (returning) text += ` returning ${this.buildColumns()}`
      } else {
        text = `delete from ${quoteTable(this.table)}`
        text += this.buildWhere()
        if (returning) text += ` returning ${this.buildColumns()}`
      }

      const result = await pool.query(text, this.values)
      if (this.operation === "select") {
        return {
          data: await this.hydrateRelationships(result.rows),
          error: null,
        }
      }
      return { data: result.rows || [], error: null }
    } catch (error) {
      return { data: null, error: normalizeError(error) }
    }
  }

  then(resolve, reject) {
    return this.execute().then(resolve, reject)
  }

  single() {
    this.limitValue = 1
    return this.execute().then((result) => ({
      ...result,
      data: result.error ? null : result.data?.[0] ?? null,
    }))
  }

  maybeSingle() {
    this.limitValue = 1
    return this.execute().then((result) => ({
      ...result,
      data: result.error ? null : result.data?.[0] ?? null,
    }))
  }
}

class LocalStorageBucket {
  constructor(bucket) {
    this.bucket = bucket
  }

  async upload(storagePath, contents, options = {}) {
    try {
      if (!allowedBucketNames.has(this.bucket)) throw new Error("Invalid storage bucket.")
      const target = await safeStoragePath(this.bucket, storagePath)
      await fs.mkdir(path.dirname(target), { recursive: true })
      await fs.writeFile(target, Buffer.isBuffer(contents) ? contents : Buffer.from(contents), {
        flag: options.upsert === false ? "wx" : "w",
      })
      return { data: { path: storagePath }, error: null }
    } catch (error) {
      return { data: null, error }
    }
  }

  async download(storagePath) {
    try {
      if (!allowedBucketNames.has(this.bucket)) throw new Error("Invalid storage bucket.")
      const target = await safeStoragePath(this.bucket, storagePath)
      const bytes = await fs.readFile(target)
      return { data: new Blob([bytes]), error: null }
    } catch (error) {
      return { data: null, error }
    }
  }

  async remove(storagePaths) {
    try {
      for (const storagePath of storagePaths) {
        if (!allowedBucketNames.has(this.bucket)) throw new Error("Invalid storage bucket.")
        const target = await safeStoragePath(this.bucket, storagePath)
        await fs.rm(target, { force: true })
      }
      return { data: [], error: null }
    } catch (error) {
      return { data: null, error }
    }
  }

  createSignedUrl(storagePath, expiresInSeconds = 60) {
    return {
      data: { signedUrl: createSignedUrl(this.bucket, "download", storagePath, expiresInSeconds) },
      error: null,
    }
  }

  createSignedUploadUrl(storagePath, options = {}) {
    return {
      data: {
        signedUrl: createSignedUrl(
          this.bucket,
          "upload",
          storagePath,
          options.expiresInSeconds || 60 * 60,
        ),
        token: storagePath,
      },
      error: null,
    }
  }
}

async function safeStoragePath(bucket, storagePath) {
  if (!allowedBucketNames.has(bucket) || typeof storagePath !== "string") {
    throw new Error("Invalid storage path.")
  }
  const base = path.resolve(storageRoot, bucket)
  const target = path.resolve(base, storagePath)
  if (target !== base && !target.startsWith(`${base}${path.sep}`)) {
    throw new Error("Invalid storage path.")
  }
  return target
}

function signPayload(payload) {
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url")
  const signature = createHmac("sha256", config.sessionSecret)
    .update(encoded)
    .digest("base64url")
  return `${encoded}.${signature}`
}

function verifySignedToken(token) {
  const [encoded, signature] = String(token).split(".")
  if (!encoded || !signature) return null
  const expected = createHmac("sha256", config.sessionSecret)
    .update(encoded)
    .digest("base64url")
  const a = Buffer.from(signature)
  const b = Buffer.from(expected)
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null
  try {
    const payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"))
    if (!payload.expiresAt || payload.expiresAt < Date.now()) return null
    return payload
  } catch {
    return null
  }
}

function createSignedUrl(bucket, action, storagePath, expiresInSeconds) {
  const token = signPayload({
    bucket,
    action,
    storagePath,
    expiresAt: Date.now() + expiresInSeconds * 1000,
  })
  if (action === "upload") {
    return `/api/files/${encodeURIComponent(bucket)}/upload/${encodeURIComponent(token)}`
  }
  return `/api/files/${encodeURIComponent(bucket)}/download/${encodeURIComponent(token)}`
}

export async function handleLocalFileRequest(req, res, next) {
  if (!req.path.startsWith("/api/files/")) return next()
  const match = req.path.match(/^\/api\/files\/([^/]+)\/(upload|download)\/([^/]+)$/)
  if (!match) return res.status(404).json({ error: "File not found." })
  const bucket = decodeURIComponent(match[1])
  const action = match[2]
  const token = decodeURIComponent(match[3])
  const payload = verifySignedToken(token)
  if (
    !payload ||
    payload.bucket !== bucket ||
    payload.action !== action ||
    !allowedBucketNames.has(bucket)
  ) {
    return res.status(403).json({ error: "This file link is invalid or expired." })
  }

  try {
    const target = await safeStoragePath(bucket, payload.storagePath)
    if (action === "upload") {
      if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed." })
      await fs.mkdir(path.dirname(target), { recursive: true })
      await fs.writeFile(target, req.body)
      return res.status(200).json({ uploaded: true })
    }
    if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed." })
    const bytes = await fs.readFile(target)
    res.set("Cache-Control", "private, max-age=60")
    res.set("Content-Type", "application/octet-stream")
    res.set("Content-Disposition", "inline")
    return res.send(bytes)
  } catch (error) {
    if (error?.code === "ENOENT") {
      return res.status(404).json({ error: "File not found." })
    }
    return next(error)
  }
}

class PostgresCompatibilityClient {
  constructor(client) {
    this.client = client
    this.storage = {
      from: (bucket) => new LocalStorageBucket(bucket),
    }
  }

  from(table) {
    return new QueryBuilder(this.client, table)
  }

  async rpc(functionName, args = {}) {
    try {
      if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(functionName)) {
        throw new Error("Invalid PostgreSQL function name.")
      }
      const entries = Object.entries(args)
      let text
      let values = []
      if (entries.length) {
        const namedArguments = entries.map(([name, value]) => {
          values.push(toPostgresValue(value))
          if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(name)) {
            throw new Error("Invalid PostgreSQL function argument name.")
          }
          return `${identifier(name)} => $${values.length}`
        })
        text = `select * from public.${identifier(functionName)}(${namedArguments.join(", ")})`
      } else {
        text = `select * from public.${identifier(functionName)}()`
      }
      const result = await pool.query(text, values)
      if (result.rows.length === 1) {
        const valuesOnly = Object.values(result.rows[0])
        if (valuesOnly.length === 1) {
          const scalar = valuesOnly[0]
          return {
            data: typeof scalar === "string" && /^-?\d+$/.test(scalar)
              ? Number(scalar)
              : scalar,
            error: null,
          }
        }
        return { data: result.rows[0], error: null }
      }
      return { data: result.rows, error: null }
    } catch (error) {
      return { data: null, error: normalizeError(error) }
    }
  }
}

export const supabase =
  pool ? new PostgresCompatibilityClient(pool) : null

export async function verifySupabaseConnection() {
  if (!pool) throw new Error("DATABASE_URL is not configured.")
  await pool.query("select 1")
}
