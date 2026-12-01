import { useMemo, useState } from "react"
import { AlertCircle, CheckCircle2, FileSpreadsheet, Upload, Users } from "lucide-react"

import { createEnrollment, getEnrollments } from "../data/api"
import { parseCsv } from "../data/csv-import"
import "./DataMigrationWorkspace.css"

const fields = [
  { key: "fullName", label: "Student full name", required: true, aliases: ["student name", "name", "full name"] },
  { key: "className", label: "Class", required: false, aliases: ["class", "class name", "grade", "level"] },
  { key: "guardianName", label: "Parent / guardian name", required: true, aliases: ["guardian", "parent", "parent name", "guardian name"] },
  { key: "guardianPhone", label: "Parent / guardian phone", required: true, aliases: ["guardian phone", "parent phone", "phone number", "contact"] },
  { key: "dob", label: "Date of birth (YYYY-MM-DD)", aliases: ["dob", "date of birth", "birth date"] },
  { key: "address", label: "Home address", aliases: ["address", "home address"] },
  { key: "stateOfOrigin", label: "State of origin", aliases: ["state", "state of origin"] },
  { key: "phone", label: "Student phone", aliases: ["student phone", "personal phone"] },
]

const normalize = (value) =>
  String(value || "")
    .normalize("NFKC")
    .trim()
    .toLocaleLowerCase()
    .replace(/\s+/g, " ")

function suggestMapping(headers) {
  return Object.fromEntries(
    fields.map((field) => {
      const match = headers.find((header) => {
        const normalized = normalize(header)
        return field.aliases.some((alias) => normalized === normalize(alias))
      })
      return [field.key, match || ""]
    }),
  )
}

function classKey(name, phone) {
  return `${normalize(name)}|${String(phone || "").replace(/\D/g, "")}`
}

export default function DataMigrationWorkspace({ classLevels = [] }) {
  const [fileName, setFileName] = useState("")
  const [headers, setHeaders] = useState([])
  const [records, setRecords] = useState([])
  const [mapping, setMapping] = useState({})
  const [defaultClassId, setDefaultClassId] = useState("")
  const [preview, setPreview] = useState([])
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState({ done: 0, total: 0 })
  const [message, setMessage] = useState("")
  const [error, setError] = useState("")
  const [results, setResults] = useState(null)

  const activeLevels = useMemo(
    () => classLevels.filter((level) => level.isActive),
    [classLevels],
  )

  async function handleFile(event) {
    const file = event.target.files?.[0]
    if (!file) return
    setError("")
    setMessage("")
    setPreview([])
    setResults(null)
    try {
      if (!/\.csv$/i.test(file.name)) {
        throw new Error("Please export your spreadsheet as a CSV file first.")
      }
      if (file.size > 5 * 1024 * 1024) {
        throw new Error("The CSV file must be 5 MB or smaller.")
      }
      const parsed = parseCsv(await file.text())
      if (parsed.records.length > 500) {
        throw new Error("Import up to 500 students per batch. Split larger files into batches.")
      }
      setFileName(file.name)
      setHeaders(parsed.headers)
      setRecords(parsed.records)
      setMapping(suggestMapping(parsed.headers))
      setMessage(`${parsed.records.length} rows loaded. Map the columns before validating.`)
    } catch (loadError) {
      setError(loadError.message)
      setFileName("")
      setHeaders([])
      setRecords([])
    }
    event.target.value = ""
  }

  function buildCandidate(record) {
    const value = (key) => {
      const header = mapping[key]
      return header ? String(record[header] || "").trim() : ""
    }
    const className = value("className")
    const selectedLevel = className
      ? activeLevels.find((level) =>
          [level.name, level.nickname, level.displayName]
            .filter(Boolean)
            .some((candidate) => normalize(candidate) === normalize(className)),
        )
      : activeLevels.find((level) => level.id === defaultClassId)

    return {
      fullName: value("fullName"),
      className,
      classLevelId: selectedLevel?.id || "",
      designation: selectedLevel?.displayName || selectedLevel?.nickname || selectedLevel?.name || "",
      guardianName: value("guardianName"),
      guardianPhone: value("guardianPhone"),
      dob: value("dob"),
      address: value("address"),
      stateOfOrigin: value("stateOfOrigin"),
      phone: value("phone"),
    }
  }

  async function validateRows() {
    setBusy(true)
    setError("")
    setMessage("")
    setResults(null)
    try {
      const existing = []
      let cursor = null
      do {
        const page = await getEnrollments({ role: "student", cursor })
        existing.push(...page.items)
        cursor = page.nextCursor
      } while (cursor)

      const existingKeys = new Set(
        existing.map((student) => classKey(student.fullName, student.guardianPhone)),
      )
      const seen = new Set()
      const nextPreview = records.map((record, index) => {
        const candidate = buildCandidate(record)
        const problems = []
        if (!candidate.fullName) problems.push("Student name is missing")
        if (!candidate.guardianName) problems.push("Guardian name is missing")
        if (!candidate.guardianPhone) problems.push("Guardian phone is missing")
        if (!candidate.classLevelId) problems.push("Class is missing or does not match an active class")
        if (candidate.dob && !/^\d{4}-\d{2}-\d{2}$/.test(candidate.dob)) {
          problems.push("Date of birth must use YYYY-MM-DD")
        }
        const key = classKey(candidate.fullName, candidate.guardianPhone)
        if (key !== "|" && (existingKeys.has(key) || seen.has(key))) {
          problems.push("Possible duplicate student and guardian")
        }
        if (key !== "|") seen.add(key)
        return { row: index + 2, candidate, problems }
      })
      setPreview(nextPreview)
      setMessage(`Validation complete: ${nextPreview.filter((item) => !item.problems.length).length} ready, ${nextPreview.filter((item) => item.problems.length).length} need attention.`)
    } catch (validationError) {
      setError(validationError.message)
    } finally {
      setBusy(false)
    }
  }

  async function importValidRows() {
    const validRows = preview.filter((item) => item.problems.length === 0)
    if (!validRows.length) return
    setBusy(true)
    setError("")
    setMessage("")
    setProgress({ done: 0, total: validRows.length })
    const imported = []
    const failed = []
    for (let offset = 0; offset < validRows.length; offset += 5) {
      const batch = validRows.slice(offset, offset + 5)
      await Promise.all(batch.map(async (item) => {
        try {
          await createEnrollment({
            role: "student",
            fullName: item.candidate.fullName,
            classLevelId: item.candidate.classLevelId,
            designation: item.candidate.designation,
            guardianName: item.candidate.guardianName,
            guardianPhone: item.candidate.guardianPhone,
            ...(item.candidate.dob ? { dob: item.candidate.dob } : {}),
            ...(item.candidate.address ? { address: item.candidate.address } : {}),
            ...(item.candidate.stateOfOrigin ? { stateOfOrigin: item.candidate.stateOfOrigin } : {}),
            ...(item.candidate.phone ? { phone: item.candidate.phone } : {}),
          })
          imported.push(item.row)
        } catch (importError) {
          failed.push({ row: item.row, message: importError.message })
        } finally {
          setProgress((current) => ({ ...current, done: current.done + 1 }))
        }
      }))
    }
    setResults({ imported, failed, skipped: preview.length - validRows.length })
    setMessage(`Import finished. ${imported.length} students were added as pending records.`)
    setBusy(false)
  }

  return (
    <section className="data-migration" aria-labelledby="data-migration-title">
      <header className="data-migration__intro">
        <div className="data-migration__icon"><FileSpreadsheet size={22} /></div>
        <div>
          <p className="admin-eyebrow">SCHOOL OPERATIONS · DATA MIGRATION</p>
          <h2 id="data-migration-title">Data Migration Centre</h2>
          <p>Move existing student records into AceEdu in batches instead of registering every student one by one.</p>
        </div>
      </header>

      <div className="data-migration__steps">
        <article><span>01</span><strong>Upload</strong><small>Export your spreadsheet as CSV</small></article>
        <article><span>02</span><strong>Map & validate</strong><small>Match columns and review duplicates</small></article>
        <article><span>03</span><strong>Import</strong><small>Confirm valid rows for registry review</small></article>
      </div>

      <section className="data-migration__panel">
        <div className="data-migration__panel-heading">
          <div><h3>1. Upload student records</h3><p>CSV files up to 5 MB and 500 students per batch are supported.</p></div>
          <div className="data-migration__upload-actions">
            <a href="/templates/aceedu-student-import-template.csv" download>Download sample template</a>
            <label className="data-migration__upload">
              <Upload size={17} /> Choose CSV
              <input type="file" accept=".csv,text/csv" onChange={handleFile} disabled={busy} />
            </label>
          </div>
        </div>
        {fileName && <p className="data-migration__file"><FileSpreadsheet size={16} /> {fileName} · {records.length} records</p>}
      </section>

      {headers.length > 0 && (
        <section className="data-migration__panel">
          <div className="data-migration__panel-heading">
            <div><h3>2. Match spreadsheet columns</h3><p>Choose which source column contains each student detail.</p></div>
          </div>
          <div className="data-migration__mapping">
            {fields.map((field) => (
              <label key={field.key}>
                <span>{field.label}{field.required ? " *" : ""}</span>
                <select value={mapping[field.key] || ""} onChange={(event) => {
                  setMapping((current) => ({ ...current, [field.key]: event.target.value }))
                  setPreview([])
                  setResults(null)
                }}>
                  <option value="">Not mapped</option>
                  {headers.map((header) => <option key={header} value={header}>{header}</option>)}
                </select>
              </label>
            ))}
          </div>
          {!mapping.className && (
            <label className="data-migration__default-class">
              Assign every imported student to
              <select value={defaultClassId} onChange={(event) => { setDefaultClassId(event.target.value); setPreview([]) }}>
                <option value="">Choose a default class</option>
                {activeLevels.map((level) => <option key={level.id} value={level.id}>{level.displayName || level.name}</option>)}
              </select>
            </label>
          )}
          <button type="button" className="admin-primary-button" onClick={validateRows} disabled={busy || !mapping.fullName || !mapping.guardianName || !mapping.guardianPhone || (!mapping.className && !defaultClassId)}>
            {busy ? "Validating…" : "Validate and preview"}
          </button>
        </section>
      )}

      {preview.length > 0 && (
        <section className="data-migration__panel">
          <div className="data-migration__panel-heading">
            <div><h3>3. Review import preview</h3><p>Records are created as pending and must be verified in the Student Registry.</p></div>
          </div>
          <div className="data-migration__summary">
            <span><strong>{preview.filter((item) => !item.problems.length).length}</strong> ready</span>
            <span><strong>{preview.filter((item) => item.problems.length).length}</strong> skipped</span>
          </div>
          <div className="data-migration__table-wrap">
            <table>
              <thead><tr><th>Row</th><th>Student</th><th>Class</th><th>Guardian</th><th>Validation</th></tr></thead>
              <tbody>
                {preview.slice(0, 30).map((item) => (
                  <tr key={item.row}>
                    <td>{item.row}</td><td>{item.candidate.fullName || "—"}</td><td>{item.candidate.designation || item.candidate.className || "—"}</td><td>{item.candidate.guardianName || "—"}</td>
                    <td>{item.problems.length ? <span className="data-migration__invalid">{item.problems.join("; ")}</span> : <span className="data-migration__valid">Ready</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {preview.length > 30 && <p className="data-migration__muted">Showing the first 30 of {preview.length} rows. All rows are included in the validation summary.</p>}
          <button type="button" className="admin-primary-button" onClick={importValidRows} disabled={busy || Boolean(results) || !preview.some((item) => !item.problems.length)}>
            <Users size={17} /> Import {preview.filter((item) => !item.problems.length).length} valid students
          </button>
          {busy && progress.total > 0 && <p className="data-migration__muted">Importing {progress.done} of {progress.total}…</p>}
        </section>
      )}

      {message && <p className="data-migration__notice" role="status"><CheckCircle2 size={17} /> {message}</p>}
      {error && <p className="data-migration__error" role="alert"><AlertCircle size={17} /> {error}</p>}
      {results && (
        <section className="data-migration__results">
          <h3>Import results</h3>
          <p>{results.imported.length} added · {results.skipped} skipped during validation · {results.failed.length} failed during import</p>
          {results.failed.length > 0 && <ul>{results.failed.map((item) => <li key={item.row}>Row {item.row}: {item.message}</li>)}</ul>}
          <p>Imported records remain pending until school staff verify them in the Student Registry.</p>
        </section>
      )}
    </section>
  )
}
