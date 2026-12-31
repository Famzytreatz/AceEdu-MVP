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

function sslOptions(url) {
  return url.includes("sslmode=require")
    ? { rejectUnauthorized: true }
    : false
}

const source = new Pool({
  connectionString: sourceUrl,
  ssl: sslOptions(sourceUrl),
  max: 2,
  connectionTimeoutMillis: Number.parseInt(
    process.env.DATABASE_CONNECTION_TIMEOUT_MS || "10000",
    10,
  ),
  statement_timeout: Number.parseInt(
    process.env.DATABASE_QUERY_TIMEOUT_MS || "30000",
    10,
  ),
})

const target = new Pool({
  connectionString: targetUrl,
  ssl: sslOptions(targetUrl),
  max: 1,
  connectionTimeoutMillis: Number.parseInt(
    process.env.DATABASE_CONNECTION_TIMEOUT_MS || "10000",
    10,
  ),
  statement_timeout: Number.parseInt(
    process.env.DATABASE_QUERY_TIMEOUT_MS || "30000",
    10,
  ),
})

async function listTables(client) {
  const result = await client.query(`
    select table_name
    from information_schema.tables
    where table_schema = 'public'
      and table_type = 'BASE TABLE'
      and table_name <> 'schema_migrations'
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
      tableSet.has(row.referenced_table_name)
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
        `Cyclic foreign-key dependencies require a reviewed copy plan. Remaining tables: ${[
          ...remaining,
        ].join(", ")}`,
      )
    }
    for (const table of ready) {
      ordered.push(table)
      remaining.delete(table)
    }
  }
  return ordered
}

async function primaryKeyColumns(client, table) {
  const result = await client.query(
    `select kcu.column_name
     from information_schema.table_constraints tc
     join information_schema.key_column_usage kcu
       on kcu.constraint_name = tc.constraint_name
      and kcu.table_schema = tc.table_schema
     where tc.table_schema = 'public'
       and tc.table_name = $1
       and tc.constraint_type = 'PRIMARY KEY'
     order by kcu.ordinal_position`,
    [table],
  )
  return result.rows.map((row) => row.column_name)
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
  const targetCountResult = await targetClient.query(
    `select count(*)::bigint as count from public.${identifier(table)}`,
  )
  if (BigInt(targetCountResult.rows[0].count) !== 0n) {
    throw new Error(
      `Target table "${table}" is not empty. Refuse to overwrite or mix source data.`,
    )
  }

  const [columns, keyColumns] = await Promise.all([
    columnsForTable(sourceClient, table),
    primaryKeyColumns(sourceClient, table),
  ])
  if (!columns.length) return { table, sourceCount: "0", copied: "0" }

  const pageSize = 500
  let copied = 0n
  let offset = 0n
  let lastKey = null

  for (;;) {
    let result
    if (keyColumns.length) {
      const keyWhere = lastKey
        ? ` where (${keyColumns.map(identifier).join(", ")}) > (${keyColumns
            .map((_, index) => `$${index + 1}`)
            .join(", ")})`
        : ""
      const orderBy = keyColumns.map(identifier).join(", ")
      result = await sourceClient.query(
        `select ${columns.map(identifier).join(", ")}
         from public.${identifier(table)}
         ${keyWhere}
         order by ${orderBy}
         limit $${lastKey ? keyColumns.length + 1 : 1}`,
        lastKey ? [...lastKey, pageSize] : [pageSize],
      )
    } else {
      result = await sourceClient.query(
        `select ${columns.map(identifier).join(", ")}
         from public.${identifier(table)}
         offset $1 limit $2`,
        [offset.toString(), pageSize],
      )
    }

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
      copied += 1n
    }
    offset += BigInt(result.rows.length)

    if (keyColumns.length) {
      const finalRow = result.rows[result.rows.length - 1]
      lastKey = keyColumns.map((column) => finalRow[column])
    }
  }

  const [sourceCount, targetCount] = await Promise.all([
    sourceClient.query(
      `select count(*)::bigint as count from public.${identifier(table)}`,
    ),
    targetClient.query(
      `select count(*)::bigint as count from public.${identifier(table)}`,
    ),
  ])
  const sourceRows = BigInt(sourceCount.rows[0].count)
  const targetRows = BigInt(targetCount.rows[0].count)
  if (sourceRows !== targetRows) {
    throw new Error(
      `Record count mismatch for "${table}": source ${sourceRows}, target ${targetRows}`,
    )
  }

  return {
    table,
    sourceCount: sourceRows.toString(),
    copied: copied.toString(),
  }
}

async function resetIdentitySequence(targetClient, table) {
  const result = await targetClient.query(
    `select column_name
     from information_schema.columns
     where table_schema = 'public'
       and table_name = $1
       and (
         is_identity = 'YES'
         or column_default like 'nextval(%'
       )
     order by ordinal_position
     limit 1`,
    [table],
  )
  const column = result.rows[0]?.column_name
  if (!column) return

  const sequence = await targetClient.query(
    "select pg_get_serial_sequence($1, $2) as sequence",
    [`public.${table}`, column],
  )
  if (!sequence.rows[0].sequence) return

  await targetClient.query(
    `select setval(
       $1,
       coalesce((select max(${identifier(column)}) from public.${identifier(table)}), 1),
       exists (select 1 from public.${identifier(table)})
     )`,
    [sequence.rows[0].sequence],
  )
}

async function validateForeignKeys(client) {
  const result = await client.query(`
    select con.conname,
           con.conrelid::regclass::text as child_table,
           con.confrelid::regclass::text as parent_table,
           con.conkey,
           con.confkey
    from pg_constraint con
    where con.contype = 'f'
      and con.connamespace = 'public'::regnamespace
    order by con.conrelid::regclass::text, con.conname
  `)
  for (const row of result.rows) {
    const childRel = row.child_table.replace(/^public\./, "")
    const parentRel = row.parent_table.replace(/^public\./, "")
    const childColumns = await client.query(
      `select attname
       from pg_attribute
       where attrelid = $1::regclass
         and attnum = any($2::smallint[])
       order by array_position($2::smallint[], attnum)`,
      [row.child_table, row.conkey],
    )
    const parentColumns = await client.query(
      `select attname
       from pg_attribute
       where attrelid = $1::regclass
         and attnum = any($2::smallint[])
       order by array_position($2::smallint[], attnum)`,
      [row.parent_table, row.confkey],
    )
    const joins = childColumns.rows
      .map((child, index) => {
        const parent = parentColumns.rows[index]
        return `c.${identifier(child.attname)} = p.${identifier(parent.attname)}`
      })
      .join(" and ")
    const nonNull = childColumns.rows
      .map((child) => `c.${identifier(child.attname)} is not null`)
      .join(" and ")
    const violations = await client.query(
      `select 1
       from public.${identifier(childRel)} c
       left join public.${identifier(parentRel)} p on ${joins}
       where ${nonNull}
         and (
           ${parentColumns.rows
             .map((parent) => `p.${identifier(parent.attname)} is null`)
             .join(" or ")}
         )
       limit 1`,
    )
    if (violations.rows.length) {
      throw new Error(
        `Foreign-key violation found for ${row.child_table}.${row.conname}`,
      )
    }
  }
}

let sourceClient
let targetClient

try {
  sourceClient = await source.connect()
  targetClient = await target.connect()

  await sourceClient.query("begin isolation level repeatable read read only")

  const sourceTables = await listTables(sourceClient)
  const targetTables = await listTables(targetClient)
  if (!sourceTables.length) {
    throw new Error("No public application tables found in the source database.")
  }
  const missing = sourceTables.filter((table) => !targetTables.includes(table))
  if (missing.length) {
    throw new Error(`Neon target is missing source tables: ${missing.join(", ")}`)
  }

  await targetClient.query("begin")
  try {
    const ordered = await tableDependencies(targetClient, sourceTables)
    const report = []
    for (const table of ordered) {
      const result = await copyTable(sourceClient, targetClient, table)
      await resetIdentitySequence(targetClient, table)
      report.push(result)
    }
    await validateForeignKeys(targetClient)
    await targetClient.query("commit")
    await sourceClient.query("commit")
    console.log(JSON.stringify(report, null, 2))
  } catch (error) {
    await targetClient.query("rollback")
    await sourceClient.query("rollback")
    throw error
  }
} finally {
  sourceClient?.release()
  targetClient?.release()
  await source.end()
  await target.end()
}
