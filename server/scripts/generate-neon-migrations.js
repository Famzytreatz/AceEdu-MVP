import fs from "node:fs/promises"
import path from "node:path"

const sourceDir = path.resolve("supabase/migrations")
const targetDir = path.resolve("neon/migrations")

function convertSupabaseSql(source) {
  let sql = source

  sql = sql.replace(
    /insert\s+into\s+storage\.buckets[\s\S]*?;\s*/gi,
    "-- Supabase Storage bucket declaration removed: use secure server-owned file access.\n",
  )
  sql = sql.replace(
    /alter\s+table\s+(?:public\.)?[^\n;]+enable\s+row\s+level\s+security\s*;\s*/gi,
    "",
  )
  sql = sql.replace(/\brevoke\s+[^;]*;\s*/gi, "")
  sql = sql.replace(/\bgrant\s+[^;]*;\s*/gi, "")
  sql = sql.replace(/\bsecurity\s+definer\b/gi, "security invoker")
  sql = sql.replace(
    /set\s+search_path\s*=\s*public\s*/gi,
    "set search_path = public, pg_temp\n",
  )

  return `-- Standalone PostgreSQL migration generated from the Supabase migration inventory.\n-- Supabase roles, RLS policies, and Storage bucket declarations are not copied.\n\n${sql.trim()}\n`
}

await fs.mkdir(targetDir, { recursive: true })
const sourceFiles = (await fs.readdir(sourceDir))
  .filter((file) => file.endsWith(".sql"))
  .sort()

for (const file of sourceFiles) {
  const source = await fs.readFile(path.join(sourceDir, file), "utf8")
  await fs.writeFile(path.join(targetDir, file), convertSupabaseSql(source))
}

console.log(`Generated ${sourceFiles.length} standalone PostgreSQL migrations in neon/migrations/.`)
