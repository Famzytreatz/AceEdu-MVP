/**
 * Resolve the students belonging to a class from the academic-session roster.
 *
 * enrollments.class_id is only the current enrollment placement. It cannot
 * represent historical class membership, so academic workflows must use the
 * session roster returned by getAcademicSetup().
 */
export function getRosterStudents(setup, classId) {
  if (!setup || !Array.isArray(setup.students) || !Array.isArray(setup.classRosters)) {
    return []
  }

  const rosterIds = new Set(
    setup.classRosters
      .filter((entry) => entry.classId === String(classId) && entry.isActive)
      .map((entry) => String(entry.studentId)),
  )

  return setup.students.filter((student) => rosterIds.has(String(student.id)))
}
