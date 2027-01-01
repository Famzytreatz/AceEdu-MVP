import { pool } from "./database.js"
import { config } from "./config.js"
import {
  LocalObjectStorage,
  S3CompatibleObjectStorage,
} from "./storage.js"
import { S3Client } from "@aws-sdk/client-s3"
import { getSignedUrl } from "@aws-sdk/s3-request-presigner"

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
  if (Array.isArray(value)) return value
  if (typeof value === "object" && value !== null) return JSON.stringify(value)
  return value
}

const jsonRpcArguments = new Set([
  "promotion_assignments",
  "attendance_entries",
  "assessment_results",
  "selected_subjects",
  "submitted_answers",
  "linked_student_ids",
])

function normalizeError(error) {
  if (!error) return null
  return error
}

export class QueryBuilder {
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
    this.countMode = null
    this.cardinality = null
  }

  select(columns = "*", options = {}) {
    this.columns = columns
    this.countMode = options?.count || null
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
          : `${column} = ${this.parameter(value)}`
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
    if (this.columns === "*") {
      this.hiddenColumns = new Set()
      return "*"
    }
    const selections = this.parseSelections()
    const columns = selections
      .filter((selection) => !selection.nested)
      .map((selection) => selection.column)
    const selectedColumns = new Set(columns)
    this.hiddenColumns = new Set()
    const relationshipKeys = {
      class_level: "class_level_id",
      subject: "subject_id",
      rules: "class_level_id",
      subjects: "id",
    }
    for (const selection of selections.filter((item) => item.nested)) {
      const key = relationshipKeys[selection.alias]
      if (!key) {
        throw new Error(`Unsupported nested relationship: ${selection.alias}`)
      }
      if (!selectedColumns.has(key) && !selectedColumns.has("*")) {
        columns.push(key)
        this.hiddenColumns.add(key)
      }
    }
    return columns.map(identifier).join(", ") || "*"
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
    const relationships = {
      class_level: "school_class_levels",
      subject: "school_subject_options",
      rules: "school_class_subject_rules",
      subjects: "school_subject_options",
    }
    for (const selection of nestedSelections) {
      if (relationships[selection.alias] !== selection.table) {
        throw new Error(`Unsupported nested relationship: ${selection.alias}`)
      }
    }
    if (!nestedSelections.length || !rows.length) return rows

    for (const selection of nestedSelections) {
      for (const row of rows) {
        let related = null
        const schoolId =
          row.school_id ??
          this.filters.find(
            (filter) => filter.column === "school_id" && filter.operator === "eq",
          )?.value
        if (selection.alias === "class_level" && row.class_level_id) {
          if (selection.table !== "school_class_levels" || !schoolId) {
            throw new Error(`Unsupported nested relationship: ${selection.alias}`)
          }
          const result = await this.client.query(
            `select ${selection.columns.map(identifier).join(", ")}
             from public."school_class_levels"
             where id = $1 and school_id = $2`,
            [row.class_level_id, schoolId],
          )
          related = result.rows[0] ?? null
        } else if (selection.alias === "subject" && row.subject_id) {
          if (selection.table !== "school_subject_options" || !schoolId) {
            throw new Error(`Unsupported nested relationship: ${selection.alias}`)
          }
          const result = await this.client.query(
            `select ${selection.columns.map(identifier).join(", ")}
             from public."school_subject_options"
             where id = $1 and school_id = $2`,
            [row.subject_id, schoolId],
          )
          related = result.rows[0] ?? null
        } else if (selection.alias === "rules" && row.class_level_id) {
          if (selection.table !== "school_class_subject_rules" || !schoolId) {
            throw new Error(`Unsupported nested relationship: ${selection.alias}`)
          }
          const result = await this.client.query(
            `select ${selection.columns.map(identifier).join(", ")}
             from public."school_class_subject_rules"
             where school_id = $1 and class_level_id = $2`,
            [schoolId, row.class_level_id],
          )
          related = result.rows[0] ?? null
        } else if (selection.alias === "subjects" && row.id) {
          if (selection.table !== "school_subject_options" || !schoolId) {
            throw new Error(`Unsupported nested relationship: ${selection.alias}`)
          }
          const result = await this.client.query(
            `select ${selection.columns.map(identifier).join(", ")}
             from public."school_subject_options"
             where school_id = $1 and class_level_id = $2
             order by name`,
            [schoolId, row.id],
          )
          related = result.rows
        } else if (
          ["class_level", "subject", "rules", "subjects"].includes(
            selection.alias,
          )
        ) {
          if (!selection.table) {
            throw new Error(`Unsupported nested relationship: ${selection.alias}`)
          }
        } else {
          throw new Error(`Unsupported nested relationship: ${selection.alias}`)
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

  buildPayloadColumns(payload = this.payload) {
    const firstRow = Array.isArray(payload) ? payload[0] : payload
    const entries = Object.entries(firstRow || {})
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
        const effectiveLimit =
          this.cardinality && !Number.isInteger(this.limitValue)
            ? 2
            : this.limitValue
        if (Number.isInteger(effectiveLimit)) {
          text += ` limit ${effectiveLimit}`
        }
        if (Number.isInteger(this.offsetValue)) {
          text += ` offset ${this.offsetValue}`
        }
      } else if (this.operation === "insert" || this.operation === "upsert") {
        const rows = Array.isArray(this.payload) ? this.payload : [this.payload]
        if (!rows.length) return { data: [], error: null }
        const { entries } = this.buildPayloadColumns(rows)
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

      const result = await this.client.query(text, this.values)
      if (this.operation === "select") {
        let count = null
        if (this.countMode === "exact") {
          let countText = `select count(*)::bigint as count from ${quoteTable(this.table)}`
          const countFilters = this.filters
          if (countFilters.length) {
            const countValues = []
            const oldValues = this.values
            this.values = countValues
            countText += this.buildWhere()
            const countResult = await this.client.query(countText, countValues)
            this.values = oldValues
            count = Number(countResult.rows[0].count)
          } else {
            const countResult = await this.client.query(countText)
            count = Number(countResult.rows[0].count)
          }
        }
        const rows = await this.hydrateRelationships(result.rows)
        for (const row of rows) {
          for (const column of this.hiddenColumns || []) delete row[column]
        }
        if (this.cardinality === "single" && rows.length !== 1) {
          return {
            data: null,
            error: {
              code: "PGRST116",
              message: `Expected exactly one row, received ${rows.length}.`,
            },
            count,
          }
        }
        if (this.cardinality === "maybeSingle" && rows.length > 1) {
          return {
            data: null,
            error: {
              code: "PGRST116",
              message: `Expected zero or one row, received ${rows.length}.`,
            },
            count,
          }
        }
        return {
          data: this.cardinality ? rows[0] ?? null : rows,
          error: null,
          count,
        }
      }
      if (
        this.cardinality === "single" &&
        result.rows.length !== 1
      ) {
        return {
          data: null,
          error: {
            code: "PGRST116",
            message: `Expected exactly one row, received ${result.rows.length}.`,
          },
        }
      }
      if (this.cardinality === "maybeSingle" && result.rows.length > 1) {
        return {
          data: null,
          error: {
            code: "PGRST116",
            message: `Expected zero or one row, received ${result.rows.length}.`,
          },
        }
      }
      return {
        data: this.cardinality ? result.rows[0] ?? null : result.rows || [],
        error: null,
      }
    } catch (error) {
      return { data: null, error: normalizeError(error) }
    }
  }

  then(resolve, reject) {
    return this.execute().then(resolve, reject)
  }

  single() {
    this.cardinality = "single"
    return this.execute()
  }

  maybeSingle() {
    this.cardinality = "maybeSingle"
    return this.execute()
  }
}

function createObjectStorage() {
  if (
    config.objectStorageEndpoint &&
    config.objectStorageAccessKeyId &&
    config.objectStorageSecretAccessKey
  ) {
    const s3 = new S3Client({
      region: config.objectStorageRegion,
      endpoint: config.objectStorageEndpoint,
      forcePathStyle: config.objectStorageForcePathStyle,
      credentials: {
        accessKeyId: config.objectStorageAccessKeyId,
        secretAccessKey: config.objectStorageSecretAccessKey,
      },
    })
    return new S3CompatibleObjectStorage({
      s3,
      signer: (command, options) => getSignedUrl(s3, command, options),
      endpoint: config.objectStorageEndpoint,
      bucketName: config.objectStorageBucket,
    })
  }
  return new LocalObjectStorage()
}

const objectStorage = createObjectStorage()

export function handleObjectStorageRequest(req, res, next) {
  return objectStorage.handleRequest(req, res, next)
}

export class PostgresCompatibilityClient {
  constructor(client) {
    this.client = client
    this.storage = objectStorage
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
          values.push(
            jsonRpcArguments.has(name) && value !== null
              ? JSON.stringify(value)
              : toPostgresValue(value),
          )
          if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(name)) {
            throw new Error("Invalid PostgreSQL function argument name.")
          }
          return `${name} => $${values.length}`
        })
        text = `select * from public.${identifier(functionName)}(${namedArguments.join(", ")})`
      } else {
        text = `select * from public.${identifier(functionName)}()`
      }
      const result = await this.client.query(text, values)
      if (result.rows.length === 1) {
        const valuesOnly = Object.values(result.rows[0])
        if (valuesOnly.length === 1) {
          const scalar = valuesOnly[0]
          return {
            data: scalar,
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
