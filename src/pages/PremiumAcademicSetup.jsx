import { useEffect, useState } from "react"
import {
  assignStudentsToClass,
  createAcademicYear,
  createSchoolClass,
  createSchoolSubject,
  getAcademicSetup,
  promoteStudents,
  setCurrentAcademicYear,
  updateSchoolClassLevel,
} from "../data/api"
import { BookOpen, CalendarDays, GraduationCap, Users } from "lucide-react"
import LoadingSpinner from "../components/ui/LoadingSpinner"
import "./PremiumAcademicSetup.css"`r`nimport "./PremiumAcademicSetupPolish.css"

const emptyYear = { name: "", startsOn: "", endsOn: "", termCount: "3" }

function buildPromotionGroups(data, sourceYearId, targetYearId, selections) {
  const activeLevelList = data.classLevels
    .filter((level) => level.isActive)
    .sort((left, right) => left.sortOrder - right.sortOrder)
  const studentsById = new Map(
    data.students.map((student) => [student.id, student]),
  )

  return data.classes
    .filter((schoolClass) => schoolClass.academicYearId === sourceYearId)
    .map((schoolClass) => {
      const rosterStudents = data.classRosters
        .filter(
          (entry) => entry.classId === schoolClass.id && entry.isActive,
        )
        .map((entry) => studentsById.get(entry.studentId))
        .filter((student) => student?.status === "Active")
      const rosterLevelIds = [
        ...new Set(
          rosterStudents
            .map((student) => student.classLevelId)
            .filter(Boolean),
        ),
      ]
      const classLevelId =
        schoolClass.classLevelId ||
        (rosterLevelIds.length === 1 ? rosterLevelIds[0] : "")
      const classLevel = activeLevelList.find(
        (level) => level.id === classLevelId,
      )
      const nextLevel = classLevel
        ? activeLevelList.find((level) => level.sortOrder > classLevel.sortOrder)
        : null
      const targetClasses = nextLevel
        ? data.classes.filter(
            (item) =>
              item.academicYearId === targetYearId &&
              item.classLevelId === nextLevel.id,
          )
        : []
      const selection = selections[schoolClass.id] || {}
      const eligibleStudents = rosterStudents.filter(
        (student) => student.classLevelId === classLevelId,
      )
      const selectedStudentIds = selection.studentIds
        ? selection.studentIds.filter((id) =>
            eligibleStudents.some((student) => student.id === id),
          )
        : eligibleStudents.map((student) => student.id)
      const selectedDestinationClass = targetClasses.find(
        (item) => item.id === selection.targetClassId,
      )

      return {
        sourceClass: schoolClass,
        classLevel,
        nextLevel,
        targetClasses,
        students: rosterStudents,
        eligibleStudents,
        selectedStudentIds,
        targetClassId:
          selectedDestinationClass?.id ||
          targetClasses.find((item) => item.name === schoolClass.name)?.id ||
          targetClasses[0]?.id ||
          "",
      }
    })
    .filter((group) => group.students.length > 0)
}

export default function PremiumAcademicSetup({
  classOnly = false,
  academicYearId = "",
  onSaved,
}) {
  const [data, setData] = useState({
    academicYears: [],
    terms: [],
    classes: [],
    classLevels: [],
    classRosters: [],
    subjects: [],
    students: [],
    teachers: [],
  })
  const [loading, setLoading] = useState(true)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")
  const [notice, setNotice] = useState("")
  const [yearForm, setYearForm] = useState(emptyYear)
  const [classForm, setClassForm] = useState({
    academicYearId,
    classLevelId: "",
    name: "",
    classTeacherId: "",
  })
  const [classLevelAssignments, setClassLevelAssignments] = useState({})
  const [subjectForm, setSubjectForm] = useState({
    classId: "",
    name: "",
    teacherId: "",
  })
  const [rosterClassId, setRosterClassId] = useState("")
  const [studentIds, setStudentIds] = useState([])
  const [promotionFromYearId, setPromotionFromYearId] = useState("")
  const [promotionSelections, setPromotionSelections] = useState({})
  const availableYears = classOnly
    ? data.academicYears.filter((year) => year.id === academicYearId)
    : data.academicYears
  const availableClasses = classOnly
    ? data.classes.filter(
        (schoolClass) => schoolClass.academicYearId === academicYearId,
      )
    : data.classes
  const currentAcademicYear = data.academicYears.find((year) => year.isCurrent)
  const sourceAcademicYear = data.academicYears.find(
    (year) => year.id === promotionFromYearId,
  )
  const promotionGroups =
    !classOnly && currentAcademicYear && sourceAcademicYear
      ? buildPromotionGroups(
          data,
          sourceAcademicYear.id,
          currentAcademicYear.id,
          promotionSelections,
        )
      : []
  const hasUnmappedPromotions = promotionGroups.some(
    (group) =>
      !group.classLevel ||
      group.students.some(
        (student) => student.classLevelId !== group.classLevel.id,
      ) ||
      (group.nextLevel &&
        (!group.targetClasses.length || !group.targetClassId)),
  )
  const hasPromotionCandidates = promotionGroups.some(
    (group) =>
      group.classLevel &&
      group.nextLevel &&
      group.targetClassId &&
      group.selectedStudentIds.length > 0,
  )

  async function refresh() {
    setLoading(true)
    setError("")
    try {
      const result = await getAcademicSetup()
      setData(result)
      setClassLevelAssignments(
        Object.fromEntries(
          result.classes.map((schoolClass) => [
            schoolClass.id,
            schoolClass.classLevelId,
          ]),
        ),
      )
      setClassForm((current) => ({
        ...current,
        academicYearId:
          academicYearId ||
          current.academicYearId ||
          result.academicYears.find((year) => year.isCurrent)?.id ||
          result.academicYears[0]?.id ||
          "",
        classLevelId:
          current.classLevelId ||
          result.classLevels.find((level) => level.isActive)?.id ||
          "",
      }))
      setPromotionFromYearId((current) => {
        const activeYear = result.academicYears.find((year) => year.isCurrent)
        const previousYears = result.academicYears
          .filter(
            (year) =>
              !year.isCurrent &&
              activeYear &&
              year.startsOn < activeYear.startsOn,
          )
          .sort((left, right) => right.startsOn.localeCompare(left.startsOn))
        return previousYears.some((year) => year.id === current)
          ? current
          : previousYears[0]?.id || ""
      })
      setSubjectForm((current) => ({
        ...current,
        classId:
          current.classId ||
          result.classes.find(
            (schoolClass) => schoolClass.academicYearId === academicYearId,
          )?.id ||
          result.classes[0]?.id ||
          "",
      }))
      setRosterClassId(
        (current) =>
          current ||
          result.classes.find(
            (schoolClass) => schoolClass.academicYearId === academicYearId,
          )?.id ||
          result.classes[0]?.id ||
          "",
      )
    } catch (loadError) {
      setError(loadError.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void refresh()
  }, [])

  useEffect(() => {
    const roster = data.classRosters
      .filter((entry) => entry.classId === rosterClassId && entry.isActive)
      .map((entry) => entry.studentId)
    setStudentIds(roster)
  }, [rosterClassId, data.classRosters])

  useEffect(() => {
    if (!classOnly || !academicYearId) return
    const firstClass = availableClasses[0]?.id || ""
    setClassForm((current) => ({ ...current, academicYearId }))
    setSubjectForm((current) => ({
      ...current,
      classId: availableClasses.some(
        (schoolClass) => schoolClass.id === current.classId,
      )
        ? current.classId
        : firstClass,
    }))
    setRosterClassId((current) =>
      availableClasses.some((schoolClass) => schoolClass.id === current)
        ? current
        : firstClass,
    )
  }, [classOnly, academicYearId, data.classes])

  async function submit(action, successMessage) {
    setPending(true)
    setError("")
    setNotice("")
    try {
      const result = await action()
      setNotice(
        typeof successMessage === "function"
          ? successMessage(result)
          : successMessage,
      )
      await refresh()
      onSaved?.()
    } catch (submitError) {
      setError(submitError.message)
    } finally {
      setPending(false)
    }
  }

  const selectedRoster = new Set(studentIds)

  if (loading && data.academicYears.length === 0 && data.classes.length === 0) {
    return (
      <div className="premium-academic__loading" role="status">
        <LoadingSpinner /> Loading academic setupâ€¦
      </div>
    )
  }

  return (
    <section className="premium-academic" aria-labelledby="premium-academic-title">
      <header className="premium-academic__heading">
        <div>
          <p className="admin-eyebrow">PREMIUM Â· ACADEMIC FOUNDATION</p>
          <h2 id="premium-academic-title">
            {classOnly ? "Session classes and rosters" : "Academic setup"}
          </h2>
          <p>
            {classOnly
              ? "Create classes, add subjects, and assign students for this session."
              : "Configure your school year, terms, classes, subjects, and student rosters."}
          </p>
        </div>
        <button
          type="button"
          className="admin-outline-button"
          onClick={() => void refresh()}
          disabled={loading || pending}
        >
          Refresh setup
        </button>
      </header>

      {error && <p className="premium-academic__message is-error" role="alert">{error}</p>}
      {notice && <p className="premium-academic__message" role="status">{notice}</p>}
      {loading && <p className="premium-academic__updating" role="status">Refreshing saved setupâ€¦</p>}

      <div className="premium-academic__grid">
        {!classOnly && (
        <form
          className="admin-panel premium-academic__panel"
          onSubmit={(event) => {
            event.preventDefault()
            void submit(
              async () => {
                await createAcademicYear({
                  ...yearForm,
                  termCount: Number(yearForm.termCount),
                })
                setYearForm(emptyYear)
              },
              "Academic year and configured terms created.",
            )
          }}
        >
          <h3><CalendarDays size={18} /> School year and terms</h3>
          <label htmlFor="academic-year-name">Academic year name</label>
          <input
            id="academic-year-name"
            required
            maxLength={80}
            placeholder="2026â€“2027"
            value={yearForm.name}
            onChange={(event) => setYearForm({ ...yearForm, name: event.target.value })}
          />
          <div className="premium-academic__dates">
            <label>
              Starts
              <input
                type="date"
                required
                value={yearForm.startsOn}
                onChange={(event) => setYearForm({ ...yearForm, startsOn: event.target.value })}
              />
            </label>
            <label>
              Ends
              <input
                type="date"
                required
                value={yearForm.endsOn}
                onChange={(event) => setYearForm({ ...yearForm, endsOn: event.target.value })}
              />
            </label>
          </div>
          <label htmlFor="academic-term-count">Number of terms</label>
          <input
            id="academic-term-count"
            type="number"
            min="1"
            max="12"
            required
            value={yearForm.termCount}
            onChange={(event) => setYearForm({ ...yearForm, termCount: event.target.value })}
          />
          <p className="premium-academic__hint">Term dates are divided evenly across the school-year date range.</p>
          <button className="admin-primary-button" type="submit" disabled={pending}>
            Create school year
          </button>
        </form>
        )}

        <form
          className="admin-panel premium-academic__panel"
          onSubmit={(event) => {
            event.preventDefault()
            void submit(async () => {
              await createSchoolClass({
                ...classForm,
                classTeacherId: classForm.classTeacherId || null,
              })
              setClassForm((current) => ({ ...current, name: "" }))
            }, "Class created.")
          }}
        >
          <h3><GraduationCap size={18} /> Classes</h3>
          <label htmlFor="class-year">Academic year</label>
          <select
            id="class-year"
            required
            value={classForm.academicYearId}
            onChange={(event) => setClassForm({ ...classForm, academicYearId: event.target.value })}
          >
            <option value="">Select a year</option>
            {availableYears.map((year) => (
              <option value={year.id} key={year.id}>{year.name}{year.isCurrent ? " Â· Current" : ""}</option>
            ))}
          </select>
          <label htmlFor="class-level">Class level</label>
          <select
            id="class-level"
            required
            value={classForm.classLevelId}
            onChange={(event) => setClassForm({ ...classForm, classLevelId: event.target.value })}
          >
            <option value="">Select a class level</option>
            {data.classLevels.filter((level) => level.isActive).map((level) => (
              <option value={level.id} key={level.id}>{level.name}</option>
            ))}
          </select>
          <label htmlFor="class-name">Class name</label>
          <input
            id="class-name"
            required
            maxLength={80}
            placeholder="JSS 1"
            value={classForm.name}
            onChange={(event) => setClassForm({ ...classForm, name: event.target.value })}
          />
          <label htmlFor="class-teacher">Class teacher <span>(optional)</span></label>
          <select
            id="class-teacher"
            value={classForm.classTeacherId}
            onChange={(event) => setClassForm({ ...classForm, classTeacherId: event.target.value })}
          >
            <option value="">Unassigned</option>
            {data.teachers.map((teacher) => (
              <option value={teacher.id} key={teacher.id}>{teacher.fullName}</option>
            ))}
          </select>
          <button className="admin-primary-button" type="submit" disabled={pending || !data.academicYears.length || !data.classLevels.some((level) => level.isActive)}>
            Create class
          </button>
        </form>

        <form
          className="admin-panel premium-academic__panel"
          onSubmit={(event) => {
            event.preventDefault()
            void submit(async () => {
              await createSchoolSubject(subjectForm.classId, {
                name: subjectForm.name,
                teacherId: subjectForm.teacherId || null,
              })
              setSubjectForm((current) => ({ ...current, name: "" }))
            }, "Subject added to the class.")
          }}
        >
          <h3><BookOpen size={18} /> Subjects</h3>
          <label htmlFor="subject-class">Class</label>
          <select
            id="subject-class"
            required
            value={subjectForm.classId}
            onChange={(event) => setSubjectForm({ ...subjectForm, classId: event.target.value })}
          >
            <option value="">Select a class</option>
            {availableClasses.map((schoolClass) => (
              <option value={schoolClass.id} key={schoolClass.id}>{schoolClass.name}</option>
            ))}
          </select>
          <label htmlFor="subject-name">Subject name</label>
          <input
            id="subject-name"
            required
            maxLength={100}
            placeholder="Mathematics"
            value={subjectForm.name}
            onChange={(event) => setSubjectForm({ ...subjectForm, name: event.target.value })}
          />
          <label htmlFor="subject-teacher">Teacher <span>(optional)</span></label>
          <select
            id="subject-teacher"
            value={subjectForm.teacherId}
            onChange={(event) => setSubjectForm({ ...subjectForm, teacherId: event.target.value })}
          >
            <option value="">Unassigned</option>
            {data.teachers.map((teacher) => (
              <option value={teacher.id} key={teacher.id}>{teacher.fullName}</option>
            ))}
          </select>
          <button className="admin-primary-button" type="submit" disabled={pending || !availableClasses.length}>
            Add subject
          </button>
        </form>

        <form
          className="admin-panel premium-academic__panel premium-academic__roster"
          onSubmit={(event) => {
            event.preventDefault()
            void submit(async () => {
              await assignStudentsToClass(rosterClassId, studentIds)
            }, "Student roster saved.")
          }}
        >
          <h3><Users size={18} /> Student rosters</h3>
          <label htmlFor="roster-class">Class</label>
          <select
            id="roster-class"
            required
            value={rosterClassId}
            onChange={(event) => setRosterClassId(event.target.value)}
          >
            <option value="">Select a class</option>
            {availableClasses.map((schoolClass) => (
              <option value={schoolClass.id} key={schoolClass.id}>{schoolClass.name}</option>
            ))}
          </select>
          <div className="premium-academic__student-list">
            {data.students.length === 0 ? (
              <p>No student records are available yet.</p>
            ) : data.students.map((student) => (
              <label className="premium-academic__student" key={student.id}>
                <input
                  type="checkbox"
                  checked={selectedRoster.has(student.id)}
                  disabled={student.status !== "Active" || pending || !rosterClassId}
                  onChange={(event) => {
                    setStudentIds((current) =>
                      event.target.checked
                        ? [...current, student.id]
                        : current.filter((id) => id !== student.id),
                    )
                  }}
                />
                <span>{student.fullName}</span>
                <small>{student.status === "Active" ? student.designation || "No class" : "Pending verification"}</small>
              </label>
            ))}
          </div>
          <p className="premium-academic__hint">Saving updates this session's roster. A student's past session membership is kept for historical records.</p>
          <button className="admin-primary-button" type="submit" disabled={pending || !rosterClassId}>
            Save roster ({studentIds.length})
          </button>
        </form>
      </div>

      {!classOnly && (
        <section className="admin-panel premium-academic__promotion">
          <header className="premium-academic__promotion-heading">
            <div>
              <p className="admin-eyebrow">NEW ACADEMIC YEAR</p>
              <h3>Review student promotion</h3>
              <p>
                Map each previous-year section to a section in the current
                year. Review the roster, then confirm to advance selected
                students one class level.
              </p>
            </div>
            {currentAcademicYear && (
              <span className="premium-academic__current">
                Destination: {currentAcademicYear.name}
              </span>
            )}
          </header>

          {currentAcademicYear ? (
            <>
              <label className="premium-academic__promotion-year">
                Promote students from
                <select
                  value={promotionFromYearId}
                  onChange={(event) => {
                    setPromotionFromYearId(event.target.value)
                    setPromotionSelections({})
                  }}
                >
                  <option value="">Select a previous year</option>
                  {data.academicYears
                    .filter(
                      (year) =>
                        !year.isCurrent &&
                        year.startsOn < currentAcademicYear.startsOn,
                    )
                    .map((year) => (
                      <option value={year.id} key={year.id}>
                        {year.name}
                      </option>
                    ))}
                </select>
              </label>

              {sourceAcademicYear && promotionGroups.length === 0 && (
                <p className="premium-academic__empty">
                  No active student rosters were found in {sourceAcademicYear.name}.
                </p>
              )}

              {promotionGroups.map((group) => {
                const selectedIds = new Set(group.selectedStudentIds)
                return (
                  <article
                    className="premium-academic__promotion-group"
                    key={group.sourceClass.id}
                  >
                    <div className="premium-academic__promotion-summary">
                      <div>
                        <strong>{group.sourceClass.name}</strong>
                        <span>
                          {group.classLevel
                            ? `${group.classLevel.name}${group.nextLevel ? ` → ${group.nextLevel.name}` : " · Final configured level"}`
                            : "Class level must be set before promotion"}
                        </span>
                      </div>
                      {group.nextLevel && group.targetClasses.length > 0 && (
                        <label>
                          Destination section
                          <select
                            value={group.targetClassId}
                            onChange={(event) =>
                              setPromotionSelections((current) => ({
                                ...current,
                                [group.sourceClass.id]: {
                                  ...current[group.sourceClass.id],
                                  targetClassId: event.target.value,
                                },
                              }))
                            }
                          >
                            <option value="">Select a section</option>
                            {group.targetClasses.map((schoolClass) => (
                              <option value={schoolClass.id} key={schoolClass.id}>
                                {schoolClass.name}
                              </option>
                            ))}
                          </select>
                        </label>
                      )}
                    </div>

                    {!group.classLevel && (
                      <p className="premium-academic__promotion-warning">
                        Assign this section a grade level using the class list
                        below before confirming promotion.
                      </p>
                    )}
                    {group.classLevel &&
                      group.students.some(
                        (student) =>
                          student.classLevelId !== group.classLevel.id,
                      ) && (
                        <p className="premium-academic__promotion-warning">
                          Some roster students have a different grade level
                          from this section. Correct the class level or roster
                          assignment before confirming.
                        </p>
                      )}
                    {group.nextLevel && group.targetClasses.length === 0 && (
                      <p className="premium-academic__promotion-warning">
                        Create a {group.nextLevel.name} section in the current
                        year and assign its grade level before confirming.
                      </p>
                    )}
                    {!group.nextLevel && group.classLevel && (
                      <p className="premium-academic__promotion-warning">
                        No next grade level is configured. These students are
                        excluded from automatic promotion and remain available
                        for separate graduation or placement handling.
                      </p>
                    )}

                    {group.nextLevel && (
                      <details className="premium-academic__promotion-roster">
                        <summary>
                          Review students ({group.selectedStudentIds.length} of{" "}
                          {group.students.length} selected)
                        </summary>
                        <div>
                          {group.students.map((student) => {
                            const eligible =
                              student.classLevelId === group.classLevel?.id
                            return (
                              <label
                                className="premium-academic__promotion-student"
                                key={student.id}
                              >
                                <input
                                  type="checkbox"
                                  checked={selectedIds.has(student.id)}
                                  disabled={!eligible || pending}
                                  onChange={(event) =>
                                    setPromotionSelections((current) => {
                                      const previous =
                                        current[group.sourceClass.id] || {}
                                      const selected = new Set(
                                        previous.studentIds ||
                                          group.eligibleStudents.map(
                                            (item) => item.id,
                                          ),
                                      )
                                      if (event.target.checked) {
                                        selected.add(student.id)
                                      } else {
                                        selected.delete(student.id)
                                      }
                                      return {
                                        ...current,
                                        [group.sourceClass.id]: {
                                          ...previous,
                                          studentIds: [...selected],
                                        },
                                      }
                                    })
                                  }
                                />
                                <span>{student.fullName}</span>
                                {!eligible && (
                                  <small>Grade level mismatch</small>
                                )}
                              </label>
                            )
                          })}
                        </div>
                      </details>
                    )}
                  </article>
                )
              })}

              <button
                className="admin-primary-button"
                type="button"
                disabled={
                  pending ||
                  !sourceAcademicYear ||
                  !hasPromotionCandidates ||
                  hasUnmappedPromotions
                }
                onClick={() => {
                  const assignments = promotionGroups
                    .filter(
                      (group) =>
                        group.nextLevel &&
                        group.targetClassId &&
                        group.selectedStudentIds.length > 0,
                    )
                    .map((group) => ({
                      sourceClassId: group.sourceClass.id,
                      targetClassId: group.targetClassId,
                      studentIds: group.selectedStudentIds,
                    }))
                  const selectedCount = assignments.reduce(
                    (total, assignment) =>
                      total + assignment.studentIds.length,
                    0,
                  )
                  if (
                    !window.confirm(
                      `Promote ${selectedCount} selected students from ${sourceAcademicYear.name} into ${currentAcademicYear.name}? Their previous-year roster history will be preserved.`,
                    )
                  ) {
                    return
                  }
                  void submit(
                    () =>
                      promoteStudents({
                        sourceYearId: sourceAcademicYear.id,
                        targetYearId: currentAcademicYear.id,
                        assignments,
                      }),
                    ({ promoted }) =>
                      `${promoted} students promoted into ${currentAcademicYear.name}.`,
                  )
                }}
              >
                Review and confirm promotion
              </button>
            </>
          ) : (
            <p className="premium-academic__empty">
              Set the new academic year as current after creating its sections.
              Promotion review will then be available here.
            </p>
          )}
        </section>
      )}

      <section className="admin-panel premium-academic__saved">
        <div className="premium-academic__saved-heading">
          <div>
            <h3>{classOnly ? "Classes in this session" : "Saved academic structure"}</h3>
            <p>
              {classOnly
                ? `${availableClasses.length} classes Â· ${data.subjects.filter((subject) => availableClasses.some((schoolClass) => schoolClass.id === subject.classId)).length} subjects`
                : `${data.academicYears.length} years Â· ${data.classes.length} classes Â· ${data.subjects.length} subjects`}
            </p>
          </div>
        </div>
        {!classOnly && data.academicYears.map((year) => (
          <article className="premium-academic__year" key={year.id}>
            <div>
              <strong>{year.name}</strong>
              <span>{year.startsOn} â€” {year.endsOn} Â· {year.termCount} terms</span>
            </div>
            {!year.isCurrent && (
              <button
                type="button"
                className="admin-outline-button"
                disabled={pending}
                onClick={() => void submit(
                  () => setCurrentAcademicYear(year.id),
                  `${year.name} is now the current academic year.`,
                )}
              >
                Set current
              </button>
            )}
            {year.isCurrent && <span className="premium-academic__current">Current year</span>}
            <div className="premium-academic__terms">
              {data.terms.filter((term) => term.academicYearId === year.id).map((term) => (
                <span key={term.id}>{term.name}: {term.startsOn} â€“ {term.endsOn}</span>
              ))}
            </div>
          </article>
        ))}
        {availableClasses.map((schoolClass) => (
          <article className="premium-academic__class" key={schoolClass.id}>
            <strong>{schoolClass.name}</strong>
            <span>{data.academicYears.find((year) => year.id === schoolClass.academicYearId)?.name}</span>
            <span>{data.subjects.filter((subject) => subject.classId === schoolClass.id).map((subject) => subject.name).join(", ") || "No subjects yet"}</span>
            <span>{data.classRosters.filter((entry) => entry.classId === schoolClass.id).length} students</span>
            <form
              className="premium-academic__class-level"
              onSubmit={(event) => {
                event.preventDefault()
                const classLevelId = classLevelAssignments[schoolClass.id]
                if (!classLevelId) return
                void submit(
                  () => updateSchoolClassLevel(schoolClass.id, classLevelId),
                  `${schoolClass.name} class level saved.`,
                )
              }}
            >
              <label>
                Grade level
                <select
                  required
                  value={classLevelAssignments[schoolClass.id] || ""}
                  onChange={(event) =>
                    setClassLevelAssignments((current) => ({
                      ...current,
                      [schoolClass.id]: event.target.value,
                    }))
                  }
                >
                  <option value="">Select a grade level</option>
                  {data.classLevels.map((level) => (
                    <option value={level.id} key={level.id}>{level.name}</option>
                  ))}
                </select>
              </label>
              <button
                className="admin-outline-button"
                type="submit"
                disabled={pending || !classLevelAssignments[schoolClass.id]}
              >
                Save level
              </button>
            </form>
          </article>
        ))}
        {!availableYears.length && !availableClasses.length && (
          <p className="premium-academic__empty">No academic years or classes have been created yet.</p>
        )}
      </section>
    </section>
  )
}

