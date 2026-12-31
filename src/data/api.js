async function readJson(response) {
  let result
  try {
    result = response.status === 204 ? null : await response.json()
  } catch {
    if (!response.ok) {
      throw new Error(
        `Account service request failed (HTTP ${response.status}).`,
      )
    }
    throw new Error("The server returned an unreadable response.")
  }

  if (!response.ok) {
    const error = new Error(
      result?.error || "The request could not be completed.",
    )
    error.status = response.status
    error.code = result?.code
    throw error
  }
  return result
}

async function postJson(path, body) {
  const response = await fetch(path, {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  })
  return readJson(response)
}

const inFlightGetRequests = new Map()

function getOnce(path, request) {
  if (!inFlightGetRequests.has(path)) {
    const pending = Promise.resolve()
      .then(request)
      .finally(() => inFlightGetRequests.delete(path))
    inFlightGetRequests.set(path, pending)
  }
  return inFlightGetRequests.get(path)
}

export function getCurrentSchool() {
  return getOnce("/api/auth/me", async () => {
    const response = await fetch("/api/auth/me", { credentials: "same-origin" })
    if (response.status === 401) return null
    const result = await readJson(response)
    return result.school
  })
}

export async function registerSchool(values) {
  const {
    schoolName,
    schoolType,
    country,
    state,
    city,
    address,
    schoolEmail,
    schoolPhone,
    adminName,
    adminEmail,
    adminPhone,
    adminRole,
    password,
    confirmPassword,
    acceptTerms,
  } = values
  const result = await postJson("/api/auth/register", {
    schoolName,
    schoolType,
    country,
    state,
    city,
    address,
    schoolEmail,
    schoolPhone,
    adminName,
    adminEmail,
    adminPhone,
    adminRole,
    password,
    confirmPassword,
    acceptTerms,
  })
  return result.school
}

export async function loginSchool({ email, password, schoolSlug }) {
  const result = await postJson("/api/auth/login", {
    email,
    password,
    ...(schoolSlug ? { schoolSlug } : {}),
  })
  return result.school
}

export async function getSchoolBySlug(slug) {
  const response = await fetch(`/api/schools/${encodeURIComponent(slug)}`, {
    credentials: "same-origin",
  })
  try {
    const result = await readJson(response)
    return result.school
  } catch (error) {
    if (error.status === 404) return null
    throw error
  }
}

export async function getSchoolByShortName(shortName) {
  const response = await fetch(
    `/api/schools/short-name/${encodeURIComponent(shortName)}`,
    { credentials: "same-origin" },
  )
  try {
    const result = await readJson(response)
    return result.school
  } catch (error) {
    if (error.status === 404) return null
    throw error
  }
}

export async function getSchoolCurriculum() {
  const response = await fetch("/api/admin/curriculum", {
    credentials: "same-origin",
  })
  return readJson(response)
}

export async function updateSchoolType(schoolType) {
  const response = await fetch("/api/admin/curriculum/school-type", {
    method: "PATCH",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ schoolType }),
  })
  return readJson(response)
}

export async function updateClassLevel(id, values) {
  const response = await fetch(
    `/api/admin/curriculum/classes/${encodeURIComponent(id)}`,
    {
      method: "PATCH",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(values),
    },
  )
  return readJson(response)
}

export async function saveClassSubjectRules(id, values) {
  const response = await fetch(
    `/api/admin/curriculum/classes/${encodeURIComponent(id)}/subject-rules`,
    {
      method: "PUT",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(values),
    },
  )
  return readJson(response)
}

export async function saveClassSubjectPathway(classId, pathway) {
  const isNew = !pathway.id
  const url = `/api/admin/curriculum/classes/${encodeURIComponent(classId)}/pathways${
    isNew ? "" : `/${encodeURIComponent(pathway.id)}`
  }`
  const response = await fetch(url, {
    method: isNew ? "POST" : "PUT",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: pathway.name,
      description: pathway.description,
      minimumSubjects: pathway.minimumSubjects,
      maximumSubjects: pathway.maximumSubjects,
      subjects: pathway.subjects,
      isActive: pathway.isActive,
    }),
  })
  return readJson(response)
}

export async function copySssCurriculumPreset(classLevelId) {
  return postJson(
    `/api/admin/curriculum/classes/${encodeURIComponent(classLevelId)}/copy-sss-preset`,
    {},
  )
}

export async function createClassSubject(id, values) {
  return postJson(
    `/api/admin/curriculum/classes/${encodeURIComponent(id)}/subjects`,
    values,
  )
}

export async function updateClassSubject(classId, subjectId, values) {
  const response = await fetch(
    `/api/admin/curriculum/classes/${encodeURIComponent(classId)}/subjects/${encodeURIComponent(subjectId)}`,
    {
      method: "PATCH",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(values),
    },
  )
  return readJson(response)
}

export async function getSubjectRequests() {
  const response = await fetch("/api/admin/curriculum/subject-requests", {
    credentials: "same-origin",
  })
  return readJson(response)
}

export async function reviewSubjectRequest(id, decision) {
  const response = await fetch(
    `/api/admin/curriculum/subject-requests/${encodeURIComponent(id)}`,
    {
      method: "PATCH",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ decision }),
    },
  )
  return readJson(response)
}

export async function getStudentSubjectChoices() {
  const response = await fetch("/api/portal/student/subjects", {
    credentials: "same-origin",
  })
  return readJson(response)
}

export async function submitStudentSubjectChoices(subjectIds, pathwayId = null) {
  return postJson("/api/portal/student/subjects", { subjectIds, pathwayId })
}

export function loginPortal(values) {
  return postJson("/api/portal/login", values)
}

export async function getPortalMember() {
  const response = await fetch("/api/portal/me", { credentials: "same-origin" })
  if (response.status === 401) return null
  const result = await readJson(response)
  return result.member
}

export async function logoutPortal() {
  const response = await fetch("/api/portal/logout", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: "{}",
  })
  await readJson(response)
}

export async function updateStudentPortalPassword(values) {
  const response = await fetch("/api/portal/password", {
    method: "PATCH",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(values),
  })
  return readJson(response)
}

export async function getStudentPortalDashboard() {
  const response = await fetch("/api/portal/student/dashboard", {
    credentials: "same-origin",
  })
  return readJson(response)
}

export async function getTeacherPortalDashboard() {
  const response = await fetch("/api/portal/teacher/dashboard", {
    credentials: "same-origin",
  })
  return readJson(response)
}

export async function getStudentClassroom() {
  const response = await fetch("/api/portal/student/classroom", {
    credentials: "same-origin",
  })
  return readJson(response)
}

export async function getTeacherClassroom(classId) {
  const params = new URLSearchParams({ classId })
  const response = await fetch(`/api/portal/teacher/classroom?${params}`, {
    credentials: "same-origin",
  })
  return readJson(response)
}

export async function getStudentPortalExams() {
  const response = await fetch("/api/portal/student/exams", {
    credentials: "same-origin",
  })
  return readJson(response)
}

export async function getTeacherPortalExams() {
  const response = await fetch("/api/portal/teacher/exams", {
    credentials: "same-origin",
  })
  return readJson(response)
}

export function startStudentPortalExam(examId) {
  return postJson(
    `/api/portal/student/exams/${encodeURIComponent(examId)}/start`,
    {},
  )
}

export function submitStudentPortalExam(examId, values) {
  return postJson(
    `/api/portal/student/exams/${encodeURIComponent(examId)}/submit`,
    values,
  )
}

export async function saveStudentPortalExamDraft(examId, values) {
  const response = await fetch(
    `/api/portal/student/exams/${encodeURIComponent(examId)}/attempt`,
    {
      method: "PATCH",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(values),
    },
  )
  return readJson(response)
}

export async function createTeacherClassroomPost(values) {
  const { attachment, ...postValues } = values
  if (attachment) {
    const upload = await postJson(
      "/api/portal/teacher/classroom/attachments/upload-url",
      {
        classId: values.classId,
        name: attachment.name,
        mimeType: attachment.type,
        sizeBytes: attachment.size,
      },
    )
    const response = await fetch(upload.signedUrl, {
      method: "PUT",
      headers: {
        "Content-Type": attachment.type,
        "If-None-Match": "*",
      },
      body: attachment,
    })
    if (!response.ok) {
      throw new Error(`The attachment upload failed (HTTP ${response.status}).`)
    }
    postValues.attachment = {
      path: upload.path,
      name: attachment.name,
      mimeType: attachment.type,
      sizeBytes: attachment.size,
    }
  }
  return postJson("/api/portal/teacher/classroom/posts", postValues)
}

export async function deleteTeacherClassroomPost(postId) {
  const response = await fetch(
    `/api/portal/teacher/classroom/posts/${encodeURIComponent(postId)}`,
    { method: "DELETE", credentials: "same-origin" },
  )
  return readJson(response)
}

export function createTeacherPortalExam(values) {
  return postJson("/api/portal/teacher/exams", values)
}

export async function getTeacherPortalExamResults(examId) {
  const response = await fetch(
    `/api/portal/teacher/exams/${encodeURIComponent(examId)}/results`,
    { credentials: "same-origin" },
  )
  return readJson(response)
}

export async function getTeacherAttendance(classId, date) {
  const params = new URLSearchParams({ classId, date })
  const response = await fetch(`/api/portal/teacher/attendance?${params}`, {
    credentials: "same-origin",
  })
  return readJson(response)
}

export function saveTeacherAttendance(values) {
  return postJson("/api/portal/teacher/attendance", values)
}

export async function logoutSchool() {
  const response = await fetch("/api/auth/logout", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: "{}",
  })
  await readJson(response)
}

export function getDashboard() {
  const path = "/api/admin/dashboard"
  return getOnce(path, async () => {
    const response = await fetch(path, { credentials: "same-origin" })
    return readJson(response)
  })
}

export function getSchoolEntitlement() {
  const path = "/api/admin/entitlements"
  return getOnce(path, async () => {
    const response = await fetch(path, { credentials: "same-origin" })
    return readJson(response)
  })
}

export async function getAcademicSetup() {
  const response = await fetch("/api/admin/academic", {
    credentials: "same-origin",
  })
  return readJson(response)
}

export function createAcademicYear(values) {
  return postJson("/api/admin/academic/years", values)
}

export async function setCurrentAcademicYear(yearId) {
  const response = await fetch(
    `/api/admin/academic/years/${encodeURIComponent(yearId)}/current`,
    {
      method: "PATCH",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    },
  )
  await readJson(response)
}

export function createSchoolClass(values) {
  return postJson("/api/admin/academic/classes", values)
}

export async function updateSchoolClassLevel(classId, classLevelId) {
  const response = await fetch(
    `/api/admin/academic/classes/${encodeURIComponent(classId)}/level`,
    {
      method: "PATCH",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ classLevelId }),
    },
  )
  return readJson(response)
}

export async function promoteStudents(values) {
  return postJson("/api/admin/academic/years/promotions", values)
}

export function createSchoolSubject(classId, values) {
  return postJson(
    `/api/admin/academic/classes/${encodeURIComponent(classId)}/subjects`,
    values,
  )
}

export async function assignStudentsToClass(classId, studentIds) {
  const response = await fetch(
    `/api/admin/academic/classes/${encodeURIComponent(classId)}/students`,
    {
      method: "PUT",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ studentIds }),
    },
  )
  return readJson(response)
}

export async function getAttendance(classId, date) {
  const params = new URLSearchParams({ classId, date })
  const response = await fetch(`/api/admin/academic/attendance?${params}`, {
    credentials: "same-origin",
  })
  return readJson(response)
}

export function saveAttendance(values) {
  return postJson("/api/admin/academic/attendance", values)
}

export async function getClassAssessments(classId, termId) {
  const params = new URLSearchParams({ classId, termId })
  const response = await fetch(`/api/admin/academic/assessments?${params}`, {
    credentials: "same-origin",
  })
  return readJson(response)
}

export async function getClassPerformance(classId) {
  const response = await fetch(
    `/api/admin/academic/classes/${encodeURIComponent(classId)}/records`,
    { credentials: "same-origin" },
  )
  return readJson(response)
}

export async function getClassStudentRecords(classId, studentId) {
  const response = await fetch(
    `/api/admin/academic/classes/${encodeURIComponent(classId)}/records/${encodeURIComponent(studentId)}`,
    { credentials: "same-origin" },
  )
  return readJson(response)
}

export async function getAcademicYearRecords(yearId) {
  const response = await fetch(
    `/api/admin/academic/years/${encodeURIComponent(yearId)}/records`,
    { credentials: "same-origin" },
  )
  return readJson(response)
}

export async function getStudentAcademicHistory(studentId) {
  const response = await fetch(
    `/api/admin/academic/students/${encodeURIComponent(studentId)}/academic-history`,
    { credentials: "same-origin" },
  )
  return readJson(response)
}

export function createClassAssessment(values) {
  return postJson("/api/admin/academic/assessments", values)
}

export async function saveAssessmentResults(assessmentId, results) {
  const response = await fetch(
    `/api/admin/academic/assessments/${encodeURIComponent(assessmentId)}/results`,
    {
      method: "PUT",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ results }),
    },
  )
  return readJson(response)
}

export async function getFinanceData() {
  const response = await fetch("/api/admin/finance", {
    credentials: "same-origin",
  })
  return readJson(response)
}

export function createFeeSchedule(values) {
  return postJson("/api/admin/finance/schedules", values)
}

export function createFeeInvoice(values) {
  return postJson("/api/admin/finance/invoices", values)
}

export function recordFeePayment(invoiceId, values) {
  return postJson(
    `/api/admin/finance/invoices/${encodeURIComponent(invoiceId)}/payments`,
    values,
  )
}

export async function getSchoolParents() {
  const response = await fetch("/api/admin/parents", {
    credentials: "same-origin",
  })
  return readJson(response)
}

export async function updateParentStudents(parentId, studentIds) {
  const response = await fetch(
    `/api/admin/parents/${encodeURIComponent(parentId)}/students`,
    {
      method: "PUT",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ studentIds }),
    },
  )
  return readJson(response)
}

export function resetParentPortalPassword(parentId) {
  return postJson(
    `/api/admin/parents/${encodeURIComponent(parentId)}/password/reset`,
    {},
  )
}

export async function getSchoolAnnouncements() {
  const response = await fetch("/api/admin/communications", {
    credentials: "same-origin",
  })
  return readJson(response)
}

export function createSchoolAnnouncement(values) {
  return postJson("/api/admin/communications", values)
}

export async function deleteSchoolAnnouncement(id) {
  const response = await fetch(
    `/api/admin/communications/${encodeURIComponent(id)}`,
    { method: "DELETE", credentials: "same-origin" },
  )
  return readJson(response)
}

export async function getParentPortalDashboard() {
  const response = await fetch("/api/portal/parent/dashboard", {
    credentials: "same-origin",
  })
  return readJson(response)
}

export async function getPortalAnnouncements(role) {
  if (!["student", "teacher"].includes(role)) {
    throw new Error("Choose a valid portal audience.")
  }
  const response = await fetch(`/api/portal/${role}/announcements`, {
    credentials: "same-origin",
  })
  return readJson(response)
}

export async function getAllActiveStudents() {
  const students = []
  let cursor = null
  do {
    const result = await getEnrollments({
      role: "student",
      status: "Active",
      cursor,
    })
    students.push(...result.items)
    cursor = result.nextCursor
  } while (cursor)
  return students
}

export async function getAllStudents() {
  const students = []
  let cursor = null
  do {
    const result = await getEnrollments({
      role: "student",
      cursor,
    })
    students.push(...result.items)
    cursor = result.nextCursor
  } while (cursor)
  return students
}

export function requestSchoolVerification(registrationId) {
  return postJson("/api/admin/entitlements/verification-requests", {
    registrationId,
  })
}

export async function getCurrentPlatformOperator() {
  const response = await fetch("/api/platform/me", {
    credentials: "same-origin",
  })
  if (response.status === 401) return null
  const result = await readJson(response)
  return result.operator
}

export async function loginPlatformOperator({ email, password }) {
  const result = await postJson("/api/platform/login", { email, password })
  return result.operator
}

export async function logoutPlatformOperator() {
  const response = await fetch("/api/platform/logout", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: "{}",
  })
  await readJson(response)
}

export async function getVerificationRequests() {
  const response = await fetch("/api/platform/verification-requests", {
    credentials: "same-origin",
  })
  return readJson(response)
}

export async function getActivePremiumSchools() {
  const response = await fetch("/api/platform/premium-schools", {
    credentials: "same-origin",
  })
  return readJson(response)
}

export function approveSchoolVerificationRequest(requestId) {
  return postJson(
    `/api/platform/verification-requests/${encodeURIComponent(requestId)}/approve`,
    {},
  )
}

export function rejectSchoolVerificationRequest(requestId, reason) {
  return postJson(
    `/api/platform/verification-requests/${encodeURIComponent(requestId)}/reject`,
    { reason },
  )
}

export function getEnrollments({
  query = "",
  cursor = null,
  role = "",
  status = "",
} = {}) {
  const params = new URLSearchParams()
  if (query) params.set("q", query)
  if (cursor) params.set("cursor", cursor)
  if (role) params.set("role", role)
  if (status) params.set("status", status)
  const path = `/api/admin/users${params.size ? `?${params.toString()}` : ""}`
  return getOnce(path, async () => {
    const response = await fetch(path, { credentials: "same-origin" })
    return readJson(response)
  })
}

export async function createEnrollment(values) {
  return postJson("/api/admin/users", values)
}
export function getRegistrationForms() {
  const path = "/api/admin/registration/forms"
  return getOnce(path, async () => {
    const response = await fetch(path, { credentials: "same-origin" })
    return readJson(response)
  })
}

export async function getRegistrationForm(formId) {
  const response = await fetch(
    `/api/admin/registration/forms/${encodeURIComponent(formId)}`,
    { credentials: "same-origin" },
  )
  return readJson(response)
}

export function createRegistrationForm(values) {
  return postJson("/api/admin/registration/forms", values)
}

export async function saveRegistrationFormDraft(formId, values) {
  const response = await fetch(
    `/api/admin/registration/forms/${encodeURIComponent(formId)}/draft`,
    {
      method: "PUT",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(values),
    },
  )
  return readJson(response)
}

export function publishRegistrationForm(formId, versionId) {
  return postJson(
    `/api/admin/registration/forms/${encodeURIComponent(formId)}/publish`,
    { versionId },
  )
}


export async function saveSchoolShortName(shortName) {
  const response = await fetch("/api/admin/school/short-name", {
    method: "PATCH",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ shortName }),
  })
  return readJson(response)
}

export async function verifyEnrollment(id) {
  const response = await fetch(
    `/api/admin/users/${encodeURIComponent(id)}/verify`,
    {
      method: "PATCH",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    },
  )
  return readJson(response)
}

export async function resetPortalMemberPassword(id) {
  return postJson(
    `/api/admin/users/${encodeURIComponent(id)}/password/reset`,
    {},
  )
}

export async function deleteEnrollment(id) {
  const response = await fetch(`/api/admin/users/${encodeURIComponent(id)}`, {
    method: "DELETE",
    credentials: "same-origin",
  })
  await readJson(response)
}

export async function downloadRegistry() {
  const response = await fetch("/api/admin/users/export.csv", {
    credentials: "same-origin",
  })
  if (!response.ok) {
    await readJson(response)
    return
  }
  const file = await response.blob()
  const objectUrl = URL.createObjectURL(file)
  const link = document.createElement("a")
  link.href = objectUrl
  link.download = "aceedu-school-registry.csv"
  document.body.append(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(objectUrl)
}

export async function getRegistrationDocuments(formId) {
  const response = await fetch(
    `/api/admin/registration/forms/${encodeURIComponent(formId)}/documents`,
    { credentials: "same-origin" },
  )
  return readJson(response)
}

export async function createRegistrationDocumentUpload(formId, file) {
  const reservation = await postJson(
    `/api/admin/registration/forms/${encodeURIComponent(formId)}/documents`,
    { fileName: file.name, mimeType: file.type, sizeBytes: file.size },
  )

  const uploadResponse = await fetch(reservation.upload.signedUrl, {
    method: "PUT",
    headers: {
      "Content-Type": file.type,
      "If-None-Match": "*",
    },
    body: file,
  })

  if (!uploadResponse.ok) {
    let message = "The document upload failed. Please try again."
    try {
      const result = await uploadResponse.json()
      message = result.message || result.error || message
    } catch {
      // Keep the safe fallback message for non-JSON storage errors.
    }
    throw new Error(message)
  }

  const completeResponse = await fetch(
    `/api/admin/registration/forms/${encodeURIComponent(formId)}/documents/${encodeURIComponent(reservation.document.id)}/complete`,
    { method: "POST", credentials: "same-origin" },
  )
  return readJson(completeResponse)
}

export async function getRegistrationDocumentDownload(formId, documentId) {
  const response = await fetch(
    `/api/admin/registration/forms/${encodeURIComponent(formId)}/documents/${encodeURIComponent(documentId)}/download`,
    { credentials: "same-origin" },
  )
  return readJson(response)
}

export async function deleteRegistrationDocument(formId, documentId) {
  const response = await fetch(
    `/api/admin/registration/forms/${encodeURIComponent(formId)}/documents/${encodeURIComponent(documentId)}`,
    { method: "DELETE", credentials: "same-origin" },
  )
  return readJson(response)
}

