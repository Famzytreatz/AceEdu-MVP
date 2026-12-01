import test from "node:test"
import assert from "node:assert/strict"

import { getRosterStudents } from "./academic-roster.js"

test("uses active session roster membership rather than current enrollment class", () => {
  const setup = {
    students: [
      { id: "1", fullName: "Ada", classId: "new-class", status: "Active" },
      { id: "2", fullName: "Bola", classId: "old-class", status: "Active" },
      { id: "3", fullName: "Chika", classId: "old-class", status: "Active" },
    ],
    classRosters: [
      { classId: "old-class", studentId: "1", isActive: true },
      { classId: "old-class", studentId: "2", isActive: true },
      { classId: "old-class", studentId: "3", isActive: false },
    ],
  }

  assert.deepEqual(
    getRosterStudents(setup, "old-class").map((student) => student.id),
    ["1", "2"],
  )
})

test("returns an empty roster when setup is missing or no class membership exists", () => {
  assert.deepEqual(getRosterStudents(null, "1"), [])
  assert.deepEqual(getRosterStudents({ students: [], classRosters: [] }, "1"), [])
})

test("matches numeric and string IDs consistently without duplicating students", () => {
  const setup = {
    students: [{ id: 7, fullName: "Dara" }],
    classRosters: [
      { classId: 4, studentId: 7, isActive: true },
      { classId: "4", studentId: "7", isActive: true },
    ],
  }

  assert.deepEqual(getRosterStudents(setup, "4"), setup.students)
})
