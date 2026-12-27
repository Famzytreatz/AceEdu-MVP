import pg from "pg"
import "dotenv/config"

const { Pool } = pg

const sourceUrl = process.env.SOURCE_DATABASE_URL?.trim()
const targetUrl = process.env.MIGRATION_DATABASE_URL?.trim()

if (!sourceUrl || !targetUrl) {
  throw new Error(
    "Set SOURCE_DATABASE_URL (read-only source) and MIGRATION_DATABASE_URL (direct Neon target).",
  )
}
if (process.env.CONFIRM_DATA_MIGRATION !== "true") {
  throw new Error(
    "Set CONFIRM_DATA_MIGRATION=true only after explicitly authorizing the data copy.",
  )
}

function identifier(value) {
  if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(value)) {
    throw new Error(`Invalid PostgreSQL identifier: ${value}`)
  }
  return `"${value}"`
}

const source = new Pool({
  connectionString: sourceUrl,
  ssl: sourceUrl.includes("sslmode=require")
    ? { rejectUnauthorized: true }
    : false,
  max: 2,
  connectionTimeoutMillis: Number.parseInt(
    process.env.DATABASE_CONNECTION_TIMEOUT_MS || "10000",
    10,
  ),
})
const target = new Pool({
  connectionString: targetUrl,
  ssl: targetUrl.includes("sslmode=require")
    ? { rejectUnauthorized: true }
    : false,
  max: 1,
  connectionTimeoutMillis: Number.parseInt(
    process.env.DATABASE_CONNECTION_TIMEOUT_MS || "10000",
    10,
  ),
})

async function listTables(client) {
  const result = await client.query(`
    select table_name
    from information_schema.tables
    where table_schema = 'public'
      and table_type = 'BASE TABLE'
      and table_name not in ('schema_migrations', 'sessions')
    order by table_name
  `)
  return result.rows.map((row) => row.table_name)
}

async function tableDependencies(client, tables) {
  const tableSet = new Set(tables)
  const dependencies = new Map(tables.map((table) => [table, new Set()]))
  const result = await client.query(`
    select distinct
      tc.table_name as table_name,
      ccu.table_name as referenced_table_name
    from information_schema.table_constraints tc
    join information_schema.constraint_column_usage ccu
      on ccu.constraint_name = tc.constraint_name
     and ccu.table_schema = tc.table_schema
    where tc.constraint_type = 'FOREIGN KEY'
      and tc.table_schema = 'public'
  `)
  for (const row of result.rows) {
    if (
      tableSet.has(row.table_name) &&
      tableSet.has(row.referenced_table_name) &&
      row.table_name !== row.referenced_table_name
    ) {
      dependencies.get(row.table_name).add(row.referenced_table_name)
    }
  }

  const ordered = []
  const remaining = new Set(tables)
  while (remaining.size) {
    const ready = [...remaining].filter((table) =>
      [...dependencies.get(table)].every((dependency) => ordered.includes(dependency)),
    )
    if (!ready.length) {
      throw new Error(
        `Could not determine a safe dependency order. Remaining tables: ${[...remaining].join(", ")}`,
      )
    }
    for (const table of ready) {
      ordered.push(table)
      remaining.delete(table)
    }
  }
  return ordered
}

async function columnsForTable(client, table) {
  const result = await client.query(
    `select column_name
     from information_schema.columns
     where table_schema = 'public' and table_name = $1
     order by ordinal_position`,
    [table],
  )
  return result.rows.map((row) => row.column_name)
}

async function copyTable(sourceClient, targetClient, table) {
  const targetCount = await targetClient.query(
    `select count(*)::bigint as count from public.${identifier(table)}`,
  )
  if (Number(targetCount.rows[0].count) !== 0) {
    throw new Error(
      `Target table "${table}" is not empty. Refuse to overwrite or mix source data.`,
    )
  }

  const columns = await columnsForTable(sourceClient, table)
  if (!columns.length) return { table, copied: 0 }

  const primary = await sourceClient.query(
    `select kcu.column_name
     from information_schema.table_constraints tc
     join information_schema.key_column_usage kcu
       on kcu.constraint_name = tc.constraint_name
      and kcu.table_schema = tc.table_schema
    where tc.table_schema = 'public'
      and tc.table_name = $1
      and tc.constraint_type = 'PRIMARY KEY'
    order by kcu.ordinal_position
    limit 1`,
    [table],
  )
  const orderColumn = primary.rows[0]?.column_name || columns[0]

  let offset = 0
  let copied = 0
  const batchSize = 500
  for (;;) {
    const result = await sourceClient.query(
      `select ${columns.map(identifier).join(", ")}
       from public.${identifier(table)}
       order by ${identifier(orderColumn)}
       limit $1 offset $2`,
      [batchSize, offset],
    )
    if (!result.rows.length) break

    for (const row of result.rows) {
      const values = columns.map((column) => row[column])
      const placeholders = values.map((_, index) => `$${index + 1}`).join(", ")
      await targetClient.query(
        `insert into public.${identifier(table)}
         (${columns.map(identifier).join(", ")})
         values (${placeholders})
         on conflict do nothing`,
        values,
      )
      copied += 1
    }
    offset += result.rows.length
  }

  const sourceCount = await sourceClient.query(
    `select count(*)::bigint as count from public.${identifier(table)}`,
  )
  const targetCountAfter = await targetClient.query(
    `select count(*)::bigint as count from public.${identifier(table)}`,
  )
  if (Number(sourceCount.rows[0].count) !== Number(targetCountAfter.rows[0].count)) {
    throw new Error(
      `Record count mismatch for "${table}": source ${sourceCount.rows[0].count}, target ${targetCountAfter.rows[0].count}`,
    )
  }

  return {
    table,
    sourceCount: Number(sourceCount.rows[0].count),
    copied,
  }
}

async function resetIdentitySequence(targetClient, table) {
  const result = await targetClient.query(
    `select column_name
     from information_schema.columns
     where table_schema = 'public'
       and table_name = $1
       and is_identity = 'YES'
     order by ordinal_position
     limit 1`,
    [table],
  )
  const column = result.rows[0]?.column_name
  if (!column) return

  await targetClient.query(
    `select setval(
       pg_get_serial_sequence($1, $2),
       coalesce((select max(${identifier(column)}) from public.${identifier(table)}), 1),
       exists (select 1 from public.${identifier(table)})
     )`,
    [`public.${table}`, column],
  )
}

try {
  const sourceTables = await listTables(source)
  const targetTables = await listTables(target)
  if (sourceTables.length === 0) {
    throw new Error("No public application tables found in the source database.")
  }
  const missingTargetTables = sourceTables.filter(
    (table) => !targetTables.includes(table),
  )
  if (missingTargetTables.length) {
    throw new Error(
      `Neon target is missing source tables: ${missingTargetTables.join(", ")}`,
    )
  }

  await target.query("begin")
  try {
    const ordered = await tableDependencies(target, sourceTables)
    const report = []
    for (const table of ordered) {
      const result = await copyTable(source, target, table)
      await resetIdentitySequence(target, table)
      report.push(result)
    }
    await target.query("commit")
    console.log(JSON.stringify(report, null, 2))
  } catch (error) {
    await target.query("rollback")
    throw error
  }
} finally {
  await source.end()
  await target.end()
}
