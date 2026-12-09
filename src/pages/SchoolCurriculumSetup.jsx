import { useEffect, useState } from "react"
import {
  createClassSubject,
  copySssCurriculumPreset,
  getSchoolCurriculum,
  saveClassSubjectPathway,
  updateClassLevel,
  updateClassSubject,
} from "../data/api"

import "./SchoolCurriculumSetup.css"

export default function SchoolCurriculumSetup({
  schoolType,
  onSchoolTypeChange,
}) {
  const [classLevels, setClassLevels] = useState([])

  const [loading, setLoading] = useState(true)

  const [busy, setBusy] = useState(false)

  const [error, setError] = useState("")

  const [notice, setNotice] = useState("")

  const [newSubjects, setNewSubjects] = useState({})

  const [selectedClassId, setSelectedClassId] = useState("")
  const [activeTab, setActiveTab] = useState("subjects")

  async function refresh() {
    setLoading(true)

    setError("")

    try {
      const curriculum = await getSchoolCurriculum()

      setClassLevels(curriculum.classLevels)

      setSelectedClassId((current) =>
        curriculum.classLevels.some((level) => level.id === current)
          ? current
          : curriculum.classLevels.find((level) => level.isActive)?.id || "",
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

  async function run(action, successMessage) {
    setBusy(true)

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
    } catch (actionError) {
      setError(actionError.message)
    } finally {
      setBusy(false)
    }
  }

  function updateLevel(levelId, changes) {
    setClassLevels((current) =>
      current.map((level) =>
        level.id === levelId ? { ...level, ...changes } : level,
      ),
    )
  }

  function updatePathway(levelId, pathwayIndex, changes) {
    setClassLevels((current) =>
      current.map((level) =>
        level.id === levelId
          ? {
              ...level,
              pathways: level.pathways.map((pathway, index) =>
                index === pathwayIndex ? { ...pathway, ...changes } : pathway,
              ),
            }
          : level,
      ),
    )
  }

  function addPathway(level) {
    updateLevel(level.id, {
      pathways: [
        ...level.pathways,
        {
          id: "",
          name: "",
          description: "",
          isActive: true,
          minimumSubjects: 1,
          maximumSubjects: 15,
          subjects: [],
        },
      ],
    })
  }

  const selectedLevel = classLevels.find(
    (level) => level.id === selectedClassId,
  )
  const isSeniorSecondary = selectedLevel?.code.startsWith("sss_") || false

  return (
    <section
      className="school-curriculum"
      aria-labelledby="school-curriculum-title"
    >
      <header className="school-curriculum__heading">
        <div>
          <p className="admin-eyebrow">SCHOOL SETUP</p>
          <h2 id="school-curriculum-title">Class and subject setup</h2>
          <p>
            Set subjects once for each level. SSS students choose a pathway;
            other levels receive all available subjects automatically.
          </p>
        </div>
        <button
          type="button"
          className="admin-outline-button"
          onClick={() => void refresh()}
          disabled={loading || busy}
        >
          Refresh
        </button>
      </header>

      {error && (
        <p className="school-curriculum__message is-error" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="school-curriculum__message" role="status">
          {notice}
        </p>
      )}
      {loading && <p role="status">Loading your class and subject setup…</p>}

      {!loading && (
        <>
          <label className="school-curriculum__level-picker">
            <span>Choose class level</span>
            <select
              value={selectedClassId}
              onChange={(event) => {
                setSelectedClassId(event.target.value)
                setActiveTab("subjects")
              }}
            >
              {classLevels.map((level) => (
                <option value={level.id} key={level.id}>
                  {level.displayName}{level.isActive ? "" : " · Not offered"}
                </option>
              ))}
            </select>
          </label>

          {selectedLevel && (
            <section
              className="admin-panel school-curriculum__panel school-curriculum__details"
              id="school-class-settings"
              key={selectedLevel.id}
            >
              <header>
                <div>
                  <p className="admin-eyebrow">
                    {isSeniorSecondary ? "SSS CURRICULUM" : "CLASS CURRICULUM"}
                  </p>
                  <h3>{selectedLevel.displayName}</h3>
                  <p>
                    {isSeniorSecondary
                      ? "Configure the subjects students can choose from and the pathways they follow."
                      : "All active subjects configured here are automatically assigned to students at this level."}
                  </p>
                </div>
              </header>
              <form
                className="school-curriculum__class-settings"
                onSubmit={(event) => {
                  event.preventDefault()

                  void run(
                    () =>
                      updateClassLevel(selectedLevel.id, {
                        nickname: selectedLevel.nickname,

                        isActive: selectedLevel.isActive,
                      }),

                    `${selectedLevel.displayName} class settings saved.`,
                  )
                }}
              >
                <label>
                  Class display name / nickname
                  <input
                    value={selectedLevel.nickname}
                    maxLength={80}
                    placeholder={selectedLevel.name}
                    onChange={(event) =>
                      updateLevel(selectedLevel.id, {
                        nickname: event.target.value,
                      })
                    }
                  />
                </label>
                {selectedLevel.isOptional && (
                  <label className="school-curriculum__check">
                    <input
                      type="checkbox"
                      checked={selectedLevel.isActive}
                      onChange={(event) =>
                        updateLevel(selectedLevel.id, {
                          isActive: event.target.checked,
                        })
                      }
                    />
                    Offer this class to students
                  </label>
                )}
                <button
                  type="submit"
                  className="admin-primary-button"
                  disabled={busy}
                >
                  Save class settings
                </button>
              </form>

              <div className="school-curriculum__tabs" role="tablist" aria-label="Curriculum settings">
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === "subjects"}
                  onClick={() => setActiveTab("subjects")}
                >
                  Subject catalog
                </button>
                {isSeniorSecondary && (
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === "pathways"}
                    onClick={() => setActiveTab("pathways")}
                  >
                    SSS pathways
                  </button>
                )}
              </div>

              {activeTab === "subjects" && (
                <div className="school-curriculum__subject-class">
                  <div className="school-curriculum__subject-list">
                    {selectedLevel.subjects.length === 0 && (
                      <p className="school-curriculum__empty">
                        No subjects yet. Add the subjects taught at this level.
                      </p>
                    )}
                    {selectedLevel.subjects.map((subject) => (
                      <form
                        className="school-curriculum__subject-row"
                        key={subject.id}
                        onSubmit={(event) => {
                          event.preventDefault()
                          void run(
                            () =>
                              updateClassSubject(
                                selectedLevel.id,
                                subject.id,
                                subject,
                              ),
                            `${subject.name} settings saved.`,
                          )
                        }}
                      >
                        <input
                          aria-label={`${subject.name} subject name`}
                          value={subject.name}
                          maxLength={100}
                          onChange={(event) =>
                            updateLevel(selectedLevel.id, {
                              subjects: selectedLevel.subjects.map((item) =>
                                item.id === subject.id
                                  ? { ...item, name: event.target.value }
                                  : item,
                              ),
                            })
                          }
                        />
                        {isSeniorSecondary && (
                          <label className="school-curriculum__check">
                            <input
                              type="checkbox"
                              checked={subject.isCompulsory}
                              onChange={(event) =>
                                updateLevel(selectedLevel.id, {
                                  subjects: selectedLevel.subjects.map((item) =>
                                    item.id === subject.id
                                      ? {
                                          ...item,
                                          isCompulsory: event.target.checked,
                                        }
                                      : item,
                                  ),
                                })
                              }
                            />
                            Compulsory for all pathways
                          </label>
                        )}
                        <label className="school-curriculum__check">
                          <input
                            type="checkbox"
                            checked={subject.isActive}
                            onChange={(event) =>
                              updateLevel(selectedLevel.id, {
                                subjects: selectedLevel.subjects.map((item) =>
                                  item.id === subject.id
                                    ? { ...item, isActive: event.target.checked }
                                    : item,
                                ),
                              })
                            }
                          />
                          Available
                        </label>
                        <button
                          className="admin-outline-button"
                          type="submit"
                          disabled={busy}
                        >
                          Save
                        </button>
                      </form>
                    ))}
                    <form
                      className="school-curriculum__add-subject"
                      onSubmit={(event) => {
                        event.preventDefault()
                        const name = newSubjects[selectedLevel.id]?.name?.trim()
                        if (!name) return

                        void run(async () => {
                          await createClassSubject(selectedLevel.id, {
                            name,
                            isCompulsory:
                              isSeniorSecondary &&
                              Boolean(
                                newSubjects[selectedLevel.id]?.isCompulsory,
                              ),
                          })
                          setNewSubjects((current) => ({
                            ...current,
                            [selectedLevel.id]: {
                              name: "",
                              isCompulsory: false,
                            },
                          }))
                        }, `${name} added to ${selectedLevel.displayName}.`)
                      }}
                    >
                      <input
                        value={newSubjects[selectedLevel.id]?.name || ""}
                        maxLength={100}
                        placeholder="Add a subject"
                        aria-label={`Add subject to ${selectedLevel.displayName}`}
                        onChange={(event) =>
                          setNewSubjects((current) => ({
                            ...current,
                            [selectedLevel.id]: {
                              ...current[selectedLevel.id],
                              name: event.target.value,
                            },
                          }))
                        }
                      />
                      {isSeniorSecondary && (
                        <label className="school-curriculum__check">
                          <input
                            type="checkbox"
                            checked={Boolean(
                              newSubjects[selectedLevel.id]?.isCompulsory,
                            )}
                            onChange={(event) =>
                              setNewSubjects((current) => ({
                                ...current,
                                [selectedLevel.id]: {
                                  ...current[selectedLevel.id],
                                  isCompulsory: event.target.checked,
                                },
                              }))
                            }
                          />
                          Compulsory for all pathways
                        </label>
                      )}
                      <button
                        className="admin-primary-button"
                        type="submit"
                        disabled={busy}
                      >
                        Add subject
                      </button>
                    </form>
                  </div>
                </div>
              )}
            </section>
          )}

          {selectedLevel && isSeniorSecondary && activeTab === "pathways" && (
            <section className="admin-panel school-curriculum__panel">
              <header>
                <div>
                  <p className="admin-eyebrow">SUBJECT PATHWAYS</p>
                  <h3>Set up SSS pathways</h3>
                  <p>
                    Define Science, Arts, or other combinations. Students'
                    required subjects are preselected, and valid choices save
                    directly to their records.
                  </p>
                </div>
                <div className="school-curriculum__pathway-actions">
                  <button
                    type="button"
                    className="admin-outline-button"
                    onClick={() => {
                      if (
                        window.confirm(
                          "Apply this SSS subject catalog and pathways to the other SSS levels? Existing subject selections in those levels will need to be saved again.",
                        )
                      ) {
                        void run(
                          () => copySssCurriculumPreset(selectedLevel.id),
                          ({ copiedLevels }) =>
                            `SSS curriculum applied to ${copiedLevels} other class levels.`,
                        )
                      }
                    }}
                    disabled={
                      busy ||
                      !selectedLevel.pathways.some((pathway) => pathway.isActive) ||
                      selectedLevel.pathways.some(
                        (pathway) => pathway.isActive && !pathway.id,
                      )
                    }
                  >
                    Apply preset to other SSS levels
                  </button>
                  <button
                    type="button"
                    className="admin-primary-button"
                    onClick={() => addPathway(selectedLevel)}
                    disabled={busy}
                  >
                    Add pathway
                  </button>
                </div>
              </header>

              {selectedLevel.pathways.length ? (
                <div className="school-curriculum__pathways">
                  {selectedLevel.pathways.map((pathway, index) => {
                    const includedSubjectIds = new Set(
                      pathway.subjects.map((subject) => String(subject.id)),
                    )
                    const requiredSubjectIds = new Set(
                      pathway.subjects
                        .filter((subject) => subject.isCompulsory)
                        .map((subject) => String(subject.id)),
                    )

                    return (
                      <form
                        className="school-curriculum__pathway"
                        key={pathway.id || `new-${index}`}
                        onSubmit={(event) => {
                          event.preventDefault()
                          void run(
                            () =>
                              saveClassSubjectPathway(selectedLevel.id, {
                                id: pathway.id || null,
                                name: pathway.name,
                                description: pathway.description,
                                isActive: pathway.isActive,
                                minimumSubjects: Number(
                                  pathway.minimumSubjects,
                                ),
                                maximumSubjects: Number(
                                  pathway.maximumSubjects,
                                ),
                                subjects: pathway.subjects.map((subject) => ({
                                  subjectId: subject.id,
                                  isCompulsory: subject.isCompulsory,
                                })),
                              }),
                            `${pathway.name.trim() || "Pathway"} saved.`,
                          )
                        }}
                      >
                        <div className="school-curriculum__pathway-fields">
                          <label>
                            Pathway name
                            <input
                              required
                              maxLength={80}
                              placeholder="Science"
                              value={pathway.name}
                              onChange={(event) =>
                                updatePathway(selectedLevel.id, index, {
                                  name: event.target.value,
                                })
                              }
                            />
                          </label>
                          <label>
                            Description <span>(optional)</span>
                            <input
                              maxLength={300}
                              placeholder="For students following the science pathway"
                              value={pathway.description}
                              onChange={(event) =>
                                updatePathway(selectedLevel.id, index, {
                                  description: event.target.value,
                                })
                              }
                            />
                          </label>
                          <label>
                            Minimum subjects
                            <input
                              type="number"
                              min="0"
                              max="50"
                              required
                              value={pathway.minimumSubjects}
                              onChange={(event) =>
                                updatePathway(selectedLevel.id, index, {
                                  minimumSubjects: event.target.value,
                                })
                              }
                            />
                          </label>
                          <label>
                            Maximum subjects
                            <input
                              type="number"
                              min="1"
                              max="50"
                              required
                              value={pathway.maximumSubjects}
                              onChange={(event) =>
                                updatePathway(selectedLevel.id, index, {
                                  maximumSubjects: event.target.value,
                                })
                              }
                            />
                          </label>
                        </div>

                        <fieldset className="school-curriculum__pathway-subjects">
                          <legend>Subjects in this pathway</legend>
                          {selectedLevel.subjects
                            .filter((subject) => subject.isActive)
                            .map((subject) => {
                              const subjectId = String(subject.id)
                              const isIncluded =
                                subject.isCompulsory ||
                                includedSubjectIds.has(subjectId)
                              const isRequired =
                                requiredSubjectIds.has(subjectId)
                              return (
                                <div
                                  className="school-curriculum__pathway-subject"
                                  key={subject.id}
                                >
                                  <label className="school-curriculum__check">
                                    <input
                                      type="checkbox"
                                      checked={isIncluded}
                                      disabled={subject.isCompulsory}
                                      onChange={(event) => {
                                        const nextSubjects = pathway.subjects
                                          .filter(
                                            (item) =>
                                              String(item.id) !== subjectId,
                                          )
                                          .concat(
                                            event.target.checked
                                              ? [
                                                  {
                                                    ...subject,
                                                    isCompulsory: false,
                                                  },
                                                ]
                                              : [],
                                          )
                                        updatePathway(
                                          selectedLevel.id,
                                          index,
                                          { subjects: nextSubjects },
                                        )
                                      }}
                                    />
                                    {subject.name}
                                    {subject.isCompulsory
                                      ? " · Required for all students"
                                      : ""}
                                  </label>
                                  {isIncluded && !subject.isCompulsory && (
                                    <label className="school-curriculum__check">
                                      <input
                                        type="checkbox"
                                        checked={isRequired}
                                        onChange={(event) =>
                                          updatePathway(
                                            selectedLevel.id,
                                            index,
                                            {
                                              subjects: pathway.subjects.map(
                                                (item) =>
                                                  String(item.id) === subjectId
                                                    ? {
                                                        ...item,
                                                        isCompulsory:
                                                          event.target.checked,
                                                      }
                                                    : item,
                                              ),
                                            },
                                          )
                                        }
                                      />
                                      Required in pathway
                                    </label>
                                  )}
                                </div>
                              )
                            })}
                          {!selectedLevel.subjects.some(
                            (subject) => subject.isActive,
                          ) && (
                            <p>
                              Add available subjects above before configuring a
                              pathway.
                            </p>
                          )}
                        </fieldset>

                        <div className="school-curriculum__pathway-footer">
                          <label className="school-curriculum__check">
                            <input
                              type="checkbox"
                              checked={pathway.isActive}
                              onChange={(event) =>
                                updatePathway(selectedLevel.id, index, {
                                  isActive: event.target.checked,
                                })
                              }
                            />
                            Offer this pathway to students
                          </label>
                          <button
                            className="admin-primary-button"
                            type="submit"
                            disabled={busy}
                          >
                            Save pathway
                          </button>
                        </div>
                      </form>
                    )
                  })}
                </div>
              ) : (
                <p className="school-curriculum__empty">
                  No pathways configured for this class level yet. Add Science
                  and Arts before students can choose their SSS subjects.
                </p>
              )}
            </section>
          )}
        </>
      )}
      {schoolType && (
        <p className="school-curriculum__footnote">
          School type: <strong>{schoolType}</strong>. Changing it keeps existing
          class, student, and subject records; it only changes which standard
          class levels are offered.
          <button
            type="button"
            className="admin-text-button"
            onClick={onSchoolTypeChange}
          >
            Change in settings
          </button>
        </p>
      )}
    </section>
  )
}
