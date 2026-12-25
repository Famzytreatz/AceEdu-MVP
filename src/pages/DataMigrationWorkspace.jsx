import { useMemo, useState } from "react"

import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  ShieldCheck,
  Upload,
  Users,
} from "lucide-react"

import { createEnrollment, getEnrollments } from "../data/api"

import { parseCsv } from "../data/csv-import"

import "./DataMigrationWorkspace.css"

const fields = [
  {
    key: "fullName",

    label: "Student full name",

    required: true,

    aliases: ["student name", "name", "full name"],
  },

  {
    key: "className",

    label: "Student class",

    required: false,

    aliases: ["class", "class name", "grade", "level"],
  },

  {
    key: "guardianName",

    label: "Parent / guardian name",

    required: true,

    aliases: ["guardian", "parent", "parent name", "guardian name"],
  },

  {
    key: "guardianPhone",

    label: "Parent / guardian phone",

    required: true,

    aliases: ["guardian phone", "parent phone", "phone number", "contact"],
  },

  {
    key: "dob",

    label: "Date of birth",

    aliases: ["dob", "date of birth", "birth date"],
  },

  {
    key: "address",

    label: "Home address",

    aliases: ["address", "home address"],
  },

  {
    key: "stateOfOrigin",

    label: "State of origin",

    aliases: ["state", "state of origin"],
  },

  {
    key: "phone",

    label: "Student phone",

    aliases: ["student phone", "personal phone"],
  },
]

const steps = [
  { title: "Upload", description: "Choose your student file" },

  { title: "Match fields", description: "Connect columns and classes" },

  { title: "Review", description: "Check records before import" },

  { title: "Complete", description: "See your import results" },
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

function identityKey(name, phone) {
  const normalizedPhone = String(phone || "").replace(/\D/g, "")

  return normalizedPhone ? `${normalize(name)}|${normalizedPhone}` : ""
}

function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false

  const parsed = new Date(`${value}T00:00:00.000Z`)

  return (
    !Number.isNaN(parsed.valueOf()) &&
    parsed.toISOString().slice(0, 10) === value
  )
}

function csvCell(value) {
  const text = String(value ?? "")

  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

function downloadCsv(filename, rows) {
  const csv = rows.map((row) => row.map(csvCell).join(",")).join("\r\n")

  const url = URL.createObjectURL(
    new Blob([csv], { type: "text/csv;charset=utf-8" }),
  )

  const link = document.createElement("a")

  link.href = url

  link.download = filename

  link.click()

  window.setTimeout(() => URL.revokeObjectURL(url), 0)
}

function classLabel(level) {
  return level.displayName || level.nickname || level.name
}

export default function DataMigrationWorkspace({ classLevels = [] }) {
  const [fileName, setFileName] = useState("")

  const [headers, setHeaders] = useState([])

  const [records, setRecords] = useState([])

  const [mapping, setMapping] = useState({})

  const [classMappings, setClassMappings] = useState({})

  const [defaultClassId, setDefaultClassId] = useState("")

  const [preview, setPreview] = useState([])

  const [step, setStep] = useState(1)

  const [filter, setFilter] = useState("all")

  const [busy, setBusy] = useState(false)

  const [confirmImport, setConfirmImport] = useState(false)

  const [progress, setProgress] = useState({ done: 0, total: 0 })

  const [message, setMessage] = useState("")

  const [error, setError] = useState("")

  const [results, setResults] = useState(null)

  const activeLevels = useMemo(
    () => classLevels.filter((level) => level.isActive),

    [classLevels],
  )

  const importedClassValues = useMemo(() => {
    const header = mapping.className

    if (!header) return []

    return [
      ...new Set(
        records

          .map((record) => String(record[header] || "").trim())

          .filter(Boolean),
      ),
    ]
  }, [mapping.className, records])

  const readyRows = preview.filter((item) => item.problems.length === 0)

  const duplicateCount = preview.filter((item) => item.isDuplicate).length

  const needsAttentionCount = preview.filter(
    (item) => item.problems.length > 0 && !item.isDuplicate,
  ).length

  const visibleRows = preview.filter((item) => {
    if (filter === "ready") return item.problems.length === 0

    if (filter === "duplicates") return item.isDuplicate

    if (filter === "attention") {
      return item.problems.length > 0 && !item.isDuplicate
    }

    return true
  })

  function resetReview() {
    setPreview([])

    setResults(null)

    setConfirmImport(false)

    setError("")

    setMessage("")

    setStep(2)
  }

  async function handleFile(event) {
    const file = event.target.files?.[0]

    if (!file) return

    setError("")

    setMessage("")

    setPreview([])

    setResults(null)

    setConfirmImport(false)

    try {
      if (!/\.csv$/i.test(file.name)) {
        throw new Error("Please export your spreadsheet as a CSV file first.")
      }

      if (file.size > 5 * 1024 * 1024) {
        throw new Error("The CSV file must be 5 MB or smaller.")
      }

      const parsed = parseCsv(await file.text())

      if (parsed.records.length > 500) {
        throw new Error(
          "Import up to 500 students per batch. Split larger files into batches.",
        )
      }

      const nextMapping = suggestMapping(parsed.headers)

      const mappedClassHeader = nextMapping.className

      const nextClassMappings = {}

      if (mappedClassHeader) {
        for (const sourceClass of new Set(
          parsed.records

            .map((record) => String(record[mappedClassHeader] || "").trim())

            .filter(Boolean),
        )) {
          const matchingLevel = activeLevels.find((level) =>
            [level.name, level.nickname, level.displayName]

              .filter(Boolean)

              .some(
                (name) => normalize(name) === normalize(sourceClass),
              ),
          )

          nextClassMappings[normalize(sourceClass)] = matchingLevel?.id || ""
        }
      }

      setFileName(file.name)

      setHeaders(parsed.headers)

      setRecords(parsed.records)

      setMapping(nextMapping)

      setClassMappings(nextClassMappings)

      setDefaultClassId("")

      setStep(2)

      setMessage(`${parsed.records.length} student rows loaded.`)
    } catch (loadError) {
      setFileName("")

      setHeaders([])

      setRecords([])

      setMapping({})

      setClassMappings({})

      setError(loadError.message)

      setStep(1)
    }

    event.target.value = ""
  }

  function buildCandidate(record) {
    const value = (key) => {
      const header = mapping[key]

      return header ? String(record[header] || "").trim() : ""
    }

    const sourceClass = value("className")

    const classLevelId = sourceClass
      ? classMappings[normalize(sourceClass)] || ""
      : defaultClassId

    const selectedLevel = activeLevels.find(
      (level) => level.id === classLevelId,
    )

    return {
      fullName: value("fullName"),

      sourceClass,

      classLevelId,

      designation: selectedLevel ? classLabel(selectedLevel) : "",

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

    setConfirmImport(false)

    try {
      const existing = []

      let cursor = null

      do {
        const page = await getEnrollments({ role: "student", cursor })

        existing.push(...page.items)

        cursor = page.nextCursor
      } while (cursor)

      const existingKeys = new Set(
        existing.map((student) =>
          identityKey(student.fullName, student.guardianPhone),
        ),
      )

      const seen = new Set()

      const nextPreview = records.map((record, index) => {
        const candidate = buildCandidate(record)

        const problems = []

        if (!candidate.fullName) problems.push("Student name is missing")

        if (!candidate.guardianName) problems.push("Guardian name is missing")

        if (!candidate.guardianPhone) problems.push("Guardian phone is missing")

        if (!candidate.classLevelId) {
          problems.push(
            candidate.sourceClass
              ? `Class “${candidate.sourceClass}” is not mapped`
              : "Student class is missing",
          )
        }

        if (candidate.dob && !validDate(candidate.dob)) {
          problems.push(
            "Date of birth must be a real date in YYYY-MM-DD format",
          )
        }

        const key = identityKey(candidate.fullName, candidate.guardianPhone)

        const isDuplicate =
          Boolean(key) && (existingKeys.has(key) || seen.has(key))

        if (isDuplicate) {
          problems.push(
            "Possible existing student with the same name and guardian phone",
          )
        }

        if (key && !problems.length) seen.add(key)

        return { row: index + 2, candidate, problems, isDuplicate }
      })

      setPreview(nextPreview)

      setFilter("all")

      setStep(3)

      setMessage(
        `Review complete: ${nextPreview.filter((item) => !item.problems.length).length} ready, ${nextPreview.filter((item) => item.problems.length).length} need attention.`,
      )
    } catch (validationError) {
      setError(validationError.message)
    } finally {
      setBusy(false)
    }
  }

  async function importValidRows() {
    if (!confirmImport || !readyRows.length) return

    setBusy(true)

    setError("")

    setMessage("")

    setProgress({ done: 0, total: readyRows.length })

    const imported = []

    const failed = []

    for (let offset = 0; offset < readyRows.length; offset += 5) {
      const batch = readyRows.slice(offset, offset + 5)

      await Promise.all(
        batch.map(async (item) => {
          try {
            await createEnrollment({
              role: "student",

              fullName: item.candidate.fullName,

              classLevelId: item.candidate.classLevelId,

              designation: item.candidate.designation,

              guardianName: item.candidate.guardianName,

              guardianPhone: item.candidate.guardianPhone,

              ...(item.candidate.dob ? { dob: item.candidate.dob } : {}),

              ...(item.candidate.address
                ? { address: item.candidate.address }
                : {}),

              ...(item.candidate.stateOfOrigin
                ? { stateOfOrigin: item.candidate.stateOfOrigin }
                : {}),

              ...(item.candidate.phone ? { phone: item.candidate.phone } : {}),
            })

            imported.push(item.row)
          } catch (importError) {
            failed.push({ row: item.row, message: importError.message })
          } finally {
            setProgress((current) => ({
              ...current,

              done: current.done + 1,
            }))
          }
        }),
      )
    }

    setResults({
      imported: imported.sort((left, right) => left - right),

      failed: failed.sort((left, right) => left.row - right.row),

      skipped: preview.length - readyRows.length,
    })

    setStep(4)

    setMessage(
      `Import finished: ${imported.length} student records added${
        failed.length ? `, ${failed.length} failed` : ""
      }.`,
    )

    setBusy(false)
  }

  function exportReview() {
    downloadCsv(`${fileName.replace(/\.csv$/i, "")}-review.csv`, [
      [
        "CSV row",
        "Student",
        "Class",
        "Guardian",
        "Guardian phone",
        "Result",
        "Details",
      ],

      ...preview.map((item) => [
        item.row,

        item.candidate.fullName,

        item.candidate.designation || item.candidate.sourceClass,

        item.candidate.guardianName,

        item.candidate.guardianPhone,

        item.problems.length ? "Needs review" : "Ready",

        item.problems.join("; "),
      ]),
    ])
  }

  function exportResults() {
    if (!results) return

    const importedRows = new Set(results.imported)

    const failedRows = new Map(
      results.failed.map((item) => [item.row, item.message]),
    )

    downloadCsv(`${fileName.replace(/\.csv$/i, "")}-import-results.csv`, [
      ["CSV row", "Student", "Class", "Result", "Details"],

      ...preview.map((item) => [
        item.row,

        item.candidate.fullName,

        item.candidate.designation || item.candidate.sourceClass,

        importedRows.has(item.row)
          ? "Added — pending verification"
          : failedRows.has(item.row)
            ? "Import failed"
            : "Skipped — needs review",

        failedRows.get(item.row) || item.problems.join("; "),
      ]),
    ])
  }

  const mappingReady =
    Boolean(mapping.fullName) &&
    Boolean(mapping.guardianName) &&
    Boolean(mapping.guardianPhone) &&
    (mapping.className
      ? importedClassValues.every((sourceClass) =>
          Boolean(classMappings[normalize(sourceClass)]),
        ) &&
        (!records.some(
          (record) => !String(record[mapping.className] || "").trim(),
        ) ||
          Boolean(defaultClassId))
      : Boolean(defaultClassId))

  return (
    <section className="data-migration" aria-labelledby="data-migration-title">
      <header className="data-migration__intro">
        <div className="data-migration__icon" aria-hidden="true">
          <FileSpreadsheet size={22} />
        </div>
        <div>
          <p className="admin-eyebrow">SCHOOL OPERATIONS · DATA MIGRATION</p>
          <h2 id="data-migration-title">
            Bring your student records to AceEdu
          </h2>
          <p>
            Upload a spreadsheet, match your school’s classes, and review every
            record before it is added.
          </p>
        </div>
      </header>

      <nav className="data-migration__stepper" aria-label="Import progress">
        {steps.map((item, index) => {
          const stepNumber = index + 1

          const isComplete = stepNumber < step

          const isCurrent = stepNumber === step

          return (
            <button
              className={`data-migration__step${
                isComplete ? " is-complete" : ""
              }${isCurrent ? " is-current" : ""}`}
              type="button"
              key={item.title}
              aria-current={isCurrent ? "step" : undefined}
              disabled={
                busy ||
                stepNumber > step ||
                (stepNumber === 3 && preview.length === 0) ||
                (stepNumber === 4 && !results)
              }
              onClick={() => setStep(stepNumber)}
            >
              <span className="data-migration__step-number">
                {isComplete ? <Check size={15} /> : `0${stepNumber}`}
              </span>
              <span>
                <strong>{item.title}</strong>
                <small>{item.description}</small>
              </span>
            </button>
          )
        })}
      </nav>

      {message && (
        <p className="data-migration__notice" role="status">
          <CheckCircle2 size={17} /> {message}
        </p>
      )}
      {error && (
        <p className="data-migration__error" role="alert">
          <AlertCircle size={17} /> {error}
        </p>
      )}

      {step === 1 && (
        <section className="data-migration__panel">
          <div className="data-migration__panel-heading">
            <div>
              <span className="data-migration__eyebrow">STEP 1 OF 4</span>
              <h3>Choose your student spreadsheet</h3>
              <p>
                Start with a CSV file containing student names, classes, and
                guardian contact details. You can import up to 500 records at a
                time.
              </p>
            </div>
          </div>
          <div className="data-migration__upload-card">
            <div className="data-migration__upload-icon">
              <Upload size={21} />
            </div>
            <strong>Upload a CSV file</strong>
            <span>Maximum 5 MB · one row per student</span>
            <label className="data-migration__upload">
              <Upload size={16} /> Choose file
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={handleFile}
                disabled={busy}
              />
            </label>
            <a href="/templates/aceedu-student-import-template.csv" download>
              <Download size={15} /> Download the AceEdu template
            </a>
          </div>
          <div className="data-migration__privacy-note">
            <ShieldCheck size={19} />
            <p>
              Your file is processed for this school account. Records are
              created as pending for staff verification; existing student
              records are flagged for review rather than silently replaced.
            </p>
          </div>
          {fileName && (
            <p className="data-migration__file">
              <FileSpreadsheet size={16} /> {fileName} · {records.length} rows
            </p>
          )}
        </section>
      )}

      {step === 2 && (
        <section className="data-migration__panel">
          <div className="data-migration__panel-heading">
            <div>
              <span className="data-migration__eyebrow">STEP 2 OF 4</span>
              <h3>Match spreadsheet details</h3>
              <p>
                We matched columns by their headings where possible. Confirm
                them, then connect each class name in your file to an AceEdu
                class level.
              </p>
            </div>
            <button
              className="data-migration__text-button"
              type="button"
              onClick={() => setStep(1)}
              disabled={busy}
            >
              <ArrowLeft size={15} /> Change file
            </button>
          </div>
          <p className="data-migration__file">
            <FileSpreadsheet size={16} /> {fileName} · {records.length} rows
          </p>
          <div className="data-migration__mapping">
            {fields.map((field) => (
              <label key={field.key}>
                <span>
                  {field.label}
                  {field.required ? <b>Required</b> : <small>Optional</small>}
                </span>
                <select
                  value={mapping[field.key] || ""}
                  onChange={(event) => {
                    setMapping((current) => ({
                      ...current,

                      [field.key]: event.target.value,
                    }))

                    resetReview()
                  }}
                >
                  <option value="">Do not import this field</option>
                  {headers.map((header) => (
                    <option key={header} value={header}>
                      {header}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
          {mapping.className ? (
            <div className="data-migration__class-mapping">
              <div>
                <h4>Match your class names</h4>
                <p>
                  Each class found in the spreadsheet needs a matching active
                  class level in AceEdu.
                </p>
              </div>
              {importedClassValues.length ? (
                importedClassValues.map((sourceClass) => (
                  <label key={sourceClass}>
                    <span>{sourceClass}</span>
                    <select
                      value={classMappings[normalize(sourceClass)] || ""}
                      onChange={(event) => {
                        setClassMappings((current) => ({
                          ...current,

                          [normalize(sourceClass)]: event.target.value,
                        }))

                        resetReview()
                      }}
                    >
                      <option value="">Choose matching class level</option>
                      {activeLevels.map((level) => (
                        <option value={level.id} key={level.id}>
                          {classLabel(level)}
                        </option>
                      ))}
                    </select>
                  </label>
                ))
              ) : (
                <p className="data-migration__inline-warning">
                  No class names were found in this column. Select a default
                  class level below for these rows.
                </p>
              )}
              {records.some(
                (record) => !String(record[mapping.className] || "").trim(),
              ) && (
                <label className="data-migration__default-class">
                  Default class for rows with a blank class
                  <select
                    value={defaultClassId}
                    onChange={(event) => {
                      setDefaultClassId(event.target.value)

                      resetReview()
                    }}
                  >
                    <option value="">Choose a default class level</option>
                    {activeLevels.map((level) => (
                      <option value={level.id} key={level.id}>
                        {classLabel(level)}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
          ) : (
            <label className="data-migration__default-class">
              Assign all imported students to
              <select
                value={defaultClassId}
                onChange={(event) => {
                  setDefaultClassId(event.target.value)

                  resetReview()
                }}
              >
                <option value="">Choose a default class level</option>
                {activeLevels.map((level) => (
                  <option value={level.id} key={level.id}>
                    {classLabel(level)}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div className="data-migration__mapping-footer">
            <p>
              Parent / guardian details are required for student registration.
              Matching existing guardian details follow your school’s normal
              parent-account linking process.
            </p>
            <button
              type="button"
              className="admin-primary-button"
              onClick={validateRows}
              disabled={busy || !mappingReady}
            >
              {busy ? "Checking existing records…" : "Check and review records"}
              {!busy && <ArrowRight size={16} />}
            </button>
          </div>
          {!activeLevels.length && (
            <p className="data-migration__inline-warning">
              Add active class levels in Classes &amp; subjects before importing
              students.
            </p>
          )}
        </section>
      )}

      {step === 3 && (
        <section className="data-migration__panel">
          <div className="data-migration__panel-heading">
            <div>
              <span className="data-migration__eyebrow">STEP 3 OF 4</span>
              <h3>Review before importing</h3>
              <p>
                Only ready records will be added. Rows needing attention or
                flagged as possible duplicates will be skipped.
              </p>
            </div>
            <button
              className="data-migration__text-button"
              type="button"
              onClick={() => setStep(2)}
              disabled={busy}
            >
              <ArrowLeft size={15} /> Back to matching
            </button>
          </div>

          <div className="data-migration__summary">
            <button
              type="button"
              className={filter === "all" ? "is-selected" : ""}
              onClick={() => setFilter("all")}
            >
              <strong>{preview.length}</strong> Total rows
            </button>
            <button
              type="button"
              className={
                filter === "ready" ? "is-selected is-ready" : "is-ready"
              }
              onClick={() => setFilter("ready")}
            >
              <strong>{readyRows.length}</strong> Ready
            </button>
            <button
              type="button"
              className={
                filter === "attention" ? "is-selected is-warning" : "is-warning"
              }
              onClick={() => setFilter("attention")}
            >
              <strong>{needsAttentionCount}</strong> Needs attention
            </button>
            <button
              type="button"
              className={
                filter === "duplicates"
                  ? "is-selected is-duplicate"
                  : "is-duplicate"
              }
              onClick={() => setFilter("duplicates")}
            >
              <strong>{duplicateCount}</strong> Possible duplicates
            </button>
          </div>

          <div className="data-migration__table-wrap">
            <table>
              <thead>
                <tr>
                  <th>CSV row</th>
                  <th>Student</th>
                  <th>Class level</th>
                  <th>Guardian</th>
                  <th>Review status</th>
                </tr>
              </thead>
              <tbody>
                {visibleRows.slice(0, 50).map((item) => (
                  <tr key={item.row}>
                    <td>{item.row}</td>
                    <td>{item.candidate.fullName || "—"}</td>
                    <td>
                      {item.candidate.designation ||
                        item.candidate.sourceClass ||
                        "—"}
                    </td>
                    <td>
                      {item.candidate.guardianName || "—"}
                      {item.candidate.guardianPhone && (
                        <small>{item.candidate.guardianPhone}</small>
                      )}
                    </td>
                    <td>
                      {item.problems.length ? (
                        <span
                          className={`data-migration__status ${
                            item.isDuplicate ? "is-duplicate" : "is-warning"
                          }`}
                        >
                          {item.isDuplicate
                            ? "Possible duplicate"
                            : "Needs attention"}
                          <small>{item.problems.join("; ")}</small>
                        </span>
                      ) : (
                        <span className="data-migration__status is-ready">
                          <CheckCircle2 size={14} /> Ready
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
                {!visibleRows.length && (
                  <tr>
                    <td colSpan="5">No rows in this group.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          {visibleRows.length > 50 && (
            <p className="data-migration__muted">
              Showing 50 of {visibleRows.length} rows in this view. The summary
              includes all {preview.length} records.
            </p>
          )}
          <div className="data-migration__review-actions">
            <button
              className="data-migration__text-button"
              type="button"
              onClick={exportReview}
            >
              <Download size={15} /> Download review report
            </button>
            {!confirmImport ? (
              <button
                type="button"
                className="admin-primary-button"
                onClick={() => setConfirmImport(true)}
                disabled={!readyRows.length || busy}
              >
                Continue with {readyRows.length} ready students
                <ArrowRight size={16} />
              </button>
            ) : (
              <div className="data-migration__confirm">
                <p>
                  This will add{" "}
                  <strong>{readyRows.length} pending student records</strong>.
                  Rows with issues ({preview.length - readyRows.length}) will
                  not be imported. Confirm to proceed.
                </p>
                <button
                  type="button"
                  className="data-migration__text-button"
                  onClick={() => setConfirmImport(false)}
                  disabled={busy}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="admin-primary-button"
                  onClick={importValidRows}
                  disabled={busy}
                >
                  <Users size={16} /> Confirm and import
                </button>
              </div>
            )}
          </div>
        </section>
      )}

      {step === 4 && results && (
        <section className="data-migration__results">
          <div className="data-migration__complete-icon">
            <CheckCircle2 size={24} />
          </div>
          <span className="data-migration__eyebrow">IMPORT SUMMARY</span>
          <h3>
            Import{" "}
            {results.failed.length ? "finished with some issues" : "complete"}
          </h3>
          <div className="data-migration__result-counts">
            <div>
              <strong>{results.imported.length}</strong>
              <span>Added as pending</span>
            </div>
            <div>
              <strong>{results.skipped}</strong>
              <span>Skipped for review</span>
            </div>
            <div>
              <strong>{results.failed.length}</strong>
              <span>Import failures</span>
            </div>
          </div>
          {results.failed.length > 0 && (
            <div className="data-migration__failures">
              <h4>Rows that could not be imported</h4>
              <ul>
                {results.failed.map((item) => (
                  <li key={item.row}>
                    Row {item.row}: {item.message}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <p>
            Added records are pending until school staff verify them in the
            Student Registry. Student and guardian records already in AceEdu
            were not updated by this import.
          </p>
          <div className="data-migration__review-actions">
            <button
              className="data-migration__text-button"
              type="button"
              onClick={exportResults}
            >
              <Download size={15} /> Download import report
            </button>
            <button
              type="button"
              className="admin-primary-button"
              onClick={() => {
                setFileName("")

                setHeaders([])

                setRecords([])

                setMapping({})

                setClassMappings({})

                setDefaultClassId("")

                setPreview([])

                setResults(null)

                setConfirmImport(false)

                setMessage("")

                setError("")

                setStep(1)
              }}
            >
              Start another import
            </button>
          </div>
        </section>
      )}

      {busy && progress.total > 0 && (
        <div className="data-migration__progress" role="status">
          <div>
            <strong>Adding student records</strong>
            <span>
              {progress.done} of {progress.total}
            </span>
          </div>
          <progress value={progress.done} max={progress.total} />
          <p>
            Keep this page open until the import finishes. A partial import
            report will show any rows that could not be added.
          </p>
        </div>
      )}
    </section>
  )
}
