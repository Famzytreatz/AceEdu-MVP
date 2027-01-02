import {
  ArrowUpRight,
  CalendarDays,
  Check,
  ClipboardList,
  Search,
  UserCheck,
  Users,
  X,
} from "lucide-react"
import "./FeatureScene.css"

// Illustrative sample rows used by the landing-page feature previews.
const studentRows = [
  { initials: "AO", name: "Adaeze Okafor", id: "STU-1042", className: "SS2A", note: "Profile complete" },
  { initials: "TA", name: "Tunde Adebayo", id: "STU-1058", className: "SS1B", note: "2 notes" },
  { initials: "ZB", name: "Zainab Bello", id: "STU-1071", className: "JSS3A", note: "Profile complete" },
]

const attendanceRows = [
  { initials: "AO", name: "Adaeze Okafor", status: "Present" },
  { initials: "TA", name: "Tunde Adebayo", status: "Present" },
  { initials: "ZB", name: "Zainab Bello", status: "Absent" },
]

const teacherRows = [
  { initials: "FA", name: "Funke Adeyemi", subject: "Mathematics", classes: ["SS2A", "SS2B"] },
  { initials: "CO", name: "Chinedu Obi", subject: "English Language", classes: ["SS1A"] },
  { initials: "MB", name: "Maryam Bello", subject: "Basic Science", classes: ["JSS3A"] },
]

const classRows = [
  { code: "SS2A", students: "32 students", detail: "6 subjects" },
  { code: "JSS1B", students: "28 students", detail: "5 subjects" },
  { code: "SS3A", students: "30 students", detail: "7 subjects" },
]

const resultRows = [
  { subject: "Mathematics", score: "84", grade: "A" },
  { subject: "English Language", score: "78", grade: "B" },
  { subject: "Biology", score: "81", grade: "A" },
]

const sceneMeta = {
  students: {
    title: "Student records",
    tone: "students",
    ariaLabel:
      "Illustrative student records preview showing sample student profiles, classes, and record status.",
  },
  attendance: {
    title: "Attendance register",
    tone: "attendance",
    ariaLabel:
      "Illustrative attendance register preview showing a daily class summary and sample student attendance.",
  },
  teachers: {
    title: "Teacher records",
    tone: "teachers",
    ariaLabel:
      "Illustrative teacher records preview showing sample teachers, subjects, and class assignments.",
  },
  classes: {
    title: "Class groups",
    tone: "classes",
    ariaLabel:
      "Illustrative class groups preview showing sample classes, student counts, and subject totals.",
  },
  results: {
    title: "Results entry",
    tone: "results",
    ariaLabel:
      "Illustrative results preview showing sample subject scores and grades on a report card.",
  },
}

function StudentsScene() {
  return (
    <>
      <div className="scene__toolbar">
        <div className="scene__heading">
          <span className="scene__heading-icon">
            <Users size={16} />
          </span>
          <div>
            <strong>Student records</strong>
            <span>1,240 active students</span>
          </div>
        </div>
        <span className="scene__search">
          <Search size={13} />
          Search students
        </span>
      </div>
      <div className="scene-table">
        <div className="scene-table__head">
          <span>Student</span>
          <span>Class</span>
          <span>Status</span>
          <span>Notes</span>
        </div>
        {studentRows.map((row) => (
          <div className="scene-table__row" key={row.id}>
            <span className="scene-person">
              <span className="scene-avatar">{row.initials}</span>
              <span>
                <strong>{row.name}</strong>
                <small>{row.id}</small>
              </span>
            </span>
            <span className="scene-chip">{row.className}</span>
            <span className="scene-pill scene-pill--positive">
              <Check size={11} />
              Active
            </span>
            <span className="scene-table__note">{row.note}</span>
          </div>
        ))}
      </div>
    </>
  )
}

function AttendanceScene() {
  return (
    <>
      <div className="scene__toolbar">
        <div className="scene__heading">
          <span className="scene__heading-icon">
            <CalendarDays size={16} />
          </span>
          <div>
            <strong>Daily attendance</strong>
            <span>SS2A · Today</span>
          </div>
        </div>
        <span className="scene__action-chip">
          Mark register
          <ArrowUpRight size={13} />
        </span>
      </div>
      <div className="scene-attendance">
        <div className="scene-attendance__summary">
          <div>
            <strong>96%</strong>
            <span>Present today</span>
          </div>
          <div className="scene-attendance__meter">
            <span />
          </div>
          <div className="scene-attendance__legend">
            <span><i className="scene-dot scene-dot--positive" />24 present</span>
            <span><i className="scene-dot scene-dot--neutral" />1 absent</span>
          </div>
        </div>
        <div className="scene-attendance__list">
          {attendanceRows.map((row) => {
            const isPresent = row.status === "Present"
            return (
              <div className="scene-attendance__row" key={row.name}>
                <span className="scene-person">
                  <span className="scene-avatar">{row.initials}</span>
                  <span>
                    <strong>{row.name}</strong>
                    <small>SS2A · Student register</small>
                  </span>
                </span>
                <span
                  className={`scene-pill ${
                    isPresent ? "scene-pill--positive" : "scene-pill--negative"
                  }`}
                >
                  {isPresent ? <Check size={11} /> : <X size={11} />}
                  {row.status}
                </span>
              </div>
            )
          })}
        </div>
      </div>
    </>
  )
}

function TeachersScene() {
  return (
    <>
      <div className="scene__toolbar">
        <div className="scene__heading">
          <span className="scene__heading-icon">
            <UserCheck size={16} />
          </span>
          <div>
            <strong>Teacher records</strong>
            <span>45 active teachers</span>
          </div>
        </div>
        <span className="scene__action-chip">
          Assign classes
          <ArrowUpRight size={13} />
        </span>
      </div>
      <div className="scene-list">
        {teacherRows.map((row) => (
          <div className="scene-list__row" key={row.name}>
            <span className="scene-person">
              <span className="scene-avatar">{row.initials}</span>
              <span>
                <strong>{row.name}</strong>
                <small>{row.subject}</small>
              </span>
            </span>
            <span className="scene-chip-group">
              {row.classes.map((className) => (
                <span className="scene-chip" key={className}>{className}</span>
              ))}
            </span>
          </div>
        ))}
      </div>
    </>
  )
}

function ClassesScene() {
  return (
    <>
      <div className="scene__toolbar">
        <div className="scene__heading">
          <span className="scene__heading-icon">
            <CalendarDays size={16} />
          </span>
          <div>
            <strong>Class groups</strong>
            <span>24 classes this session</span>
          </div>
        </div>
        <span className="scene__action-chip">
          View classes
          <ArrowUpRight size={13} />
        </span>
      </div>
      <div className="scene-classes">
        {classRows.map((row) => (
          <div className="scene-classes__tile" key={row.code}>
            <strong>{row.code}</strong>
            <span>{row.students}</span>
            <small>{row.detail}</small>
          </div>
        ))}
      </div>
    </>
  )
}

function ResultsScene() {
  return (
    <>
      <div className="scene__toolbar">
        <div className="scene__heading">
          <span className="scene__heading-icon">
            <ClipboardList size={16} />
          </span>
          <div>
            <strong>Results entry</strong>
            <span>Sample report card · First term</span>
          </div>
        </div>
        <span className="scene__action-chip">
          Open report
          <ArrowUpRight size={13} />
        </span>
      </div>
      <div className="scene-results">
        <div className="scene-results__head">
          <span>Subject</span>
          <span>Score</span>
          <span>Grade</span>
        </div>
        {resultRows.map((row) => (
          <div className="scene-results__row" key={row.subject}>
            <span>{row.subject}</span>
            <strong>{row.score}</strong>
            <span className="scene-chip">{row.grade}</span>
          </div>
        ))}
        <div className="scene-results__footer">
          <span><Check size={12} />Scores saved to sample report</span>
          <span>3 of 9 subjects</span>
        </div>
      </div>
    </>
  )
}

function SceneContent({ type }) {
  if (type === "attendance") return <AttendanceScene />
  if (type === "teachers") return <TeachersScene />
  if (type === "classes") return <ClassesScene />
  if (type === "results") return <ResultsScene />
  return <StudentsScene />
}

// Reusable feature visual: a framed dark product window floating on a
// cool gradient backplate. Compact mode reuses the same scenes in feature cards.
export default function FeatureScene({ type = "students", compact = false }) {
  const meta = sceneMeta[type] || sceneMeta.students
  return (
    <div
      className={`feature-stage feature-stage--${meta.tone} ${
        compact ? "feature-stage--compact" : ""
      }`}
    >
      <div className="feature-window">
        <div className="feature-window__bar" aria-hidden="true">
          <span className="feature-window__dots">
            <i />
            <i />
            <i />
          </span>
          <span className="feature-window__title">{meta.title}</span>
          <span className="feature-window__badge">Sample preview</span>
        </div>
        <div
          className="feature-window__body"
          role="img"
          aria-label={meta.ariaLabel}
        >
          <div className="feature-scene" aria-hidden="true">
            <SceneContent type={type} />
          </div>
        </div>
      </div>
    </div>
  )
}
