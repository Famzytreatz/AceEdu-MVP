import { supabase } from "../supabase.js"

function mapYear(row) {
  return {
    id: String(row.id),
    name: row.name,
    startsOn: row.starts_on,
    endsOn: row.ends_on,
    termCount: row.term_count,
    isCurrent: row.is_current,
  }
}

export async function promoteSchoolStudents(
  schoolId,
  sourceYearId,
  targetYearId,
  assignments,
) {
  const { data, error } = await supabase.rpc("promote_school_students", {
    target_school_id: schoolId,
    source_year_id: sourceYearId,
    target_year_id: targetYearId,
    promotion_assignments: assignments,
  })
  if (error) throw error
  return Number(data)
}

function mapTerm(row) {
  return {
    id: String(row.id),
    academicYearId: String(row.academic_year_id),
    termNumber: row.term_number,
    name: row.name,
    startsOn: row.starts_on,
    endsOn: row.ends_on,
  }
}

function mapClass(row) {
  return {
    id: String(row.id),
    academicYearId: String(row.academic_year_id),
    classLevelId: row.class_level_id ? String(row.class_level_id) : "",
    name: row.name,
    classTeacherId: row.class_teacher_id ? String(row.class_teacher_id) : null,
  }
}

function mapClassLevel(row) {
  return {
    id: String(row.id),
    code: row.code,
    name: row.nickname || row.name,
    standardName: row.name,
    sortOrder: row.sort_order,
    isActive: row.is_active,
  }
}

function mapSubject(row) {
  return {
    id: String(row.id),
    classId: String(row.class_id),
    name: row.name,
    teacherId: row.teacher_id ? String(row.teacher_id) : null,
  }
}

function mapEnrollment(row) {
  return {
    id: String(row.id),
    fullName: row.full_name,
    designation: row.designation,
    classId: row.class_id ? String(row.class_id) : null,
    classLevelId: row.class_level_id ? String(row.class_level_id) : "",
  }
}

export async function getAcademicSetup(schoolId) {
  const [
    yearsResult,
    termsResult,
    classesResult,
    subjectsResult,
    studentsResult,
    teachersResult,
    rosterResult,
    classLevelsResult,
  ] =
    await Promise.all([
      supabase
        .from("academic_years")
        .select("id,name,starts_on,ends_on,term_count,is_current")
        .eq("school_id", schoolId)
        .order("starts_on", { ascending: false }),
      supabase
        .from("academic_terms")
        .select("id,academic_year_id,term_number,name,starts_on,ends_on")
        .eq("school_id", schoolId)
        .order("term_number"),
      supabase
        .from("school_classes")
        .select("id,academic_year_id,class_level_id,name,class_teacher_id")
        .eq("school_id", schoolId)
        .order("name"),
      supabase
        .from("school_subjects")
        .select("id,class_id,name,teacher_id")
        .eq("school_id", schoolId)
        .order("name"),
      supabase
        .from("enrollments")
        .select("id,full_name,designation,class_id,class_level_id,status")
        .eq("school_id", schoolId)
        .eq("role", "student")
        .order("full_name"),
      supabase
        .from("enrollments")
        .select("id,full_name,designation")
        .eq("school_id", schoolId)
        .eq("role", "teacher")
        .eq("status", "Active")
        .order("full_name"),
      supabase
        .from("school_class_students")
        .select("class_id,student_id,is_active")
        .eq("school_id", schoolId),
      supabase
        .from("school_class_levels")
        .select("id,code,name,nickname,sort_order,is_active")
        .eq("school_id", schoolId)
        .order("sort_order"),
    ])

  for (const result of [
    yearsResult,
    termsResult,
    classesResult,
    subjectsResult,
    studentsResult,
    teachersResult,
    rosterResult,
    classLevelsResult,
  ]) {
    if (result.error) throw result.error
  }

  return {
    academicYears: yearsResult.data.map(mapYear),
    terms: termsResult.data.map(mapTerm),
    classes: classesResult.data.map(mapClass),
    classLevels: classLevelsResult.data.map(mapClassLevel),
    subjects: subjectsResult.data.map(mapSubject),
    classRosters: rosterResult.data.map((row) => ({
      classId: String(row.class_id),
      studentId: String(row.student_id),
      isActive: row.is_active,
    })),
    students: studentsResult.data.map((row) => ({
      ...mapEnrollment(row),
      status: row.status,
    })),
    teachers: teachersResult.data.map((row) => ({
      id: String(row.id),
      fullName: row.full_name,
      designation: row.designation,
    })),
  }
}

export async function createAcademicYear(
  schoolId,
  { name, startsOn, endsOn, termCount },
) {
  const { data, error } = await supabase.rpc("create_academic_year", {
    target_school_id: schoolId,
    year_name: name,
    year_starts_on: startsOn,
    year_ends_on: endsOn,
    number_of_terms: termCount,
  })
  if (error) throw error
  return data
}

export async function setCurrentAcademicYear(schoolId, yearId) {
  const { error } = await supabase.rpc("set_current_academic_year", {
    target_school_id: schoolId,
    target_year_id: yearId,
  })
  if (error) throw error
}

export async function createSchoolClass(schoolId, { academicYearId, classLevelId, name, classTeacherId }) {
  const { data, error } = await supabase
    .from("school_classes")
    .insert({
      school_id: schoolId,
      academic_year_id: academicYearId,
      class_level_id: classLevelId,
      name,
      class_teacher_id: classTeacherId || null,
    })
    .select("id,academic_year_id,class_level_id,name,class_teacher_id")
    .single()
  if (error) throw error
  return mapClass(data)
}

export async function updateSchoolClassLevel(schoolId, classId, classLevelId) {
  const { data, error } = await supabase
    .from("school_classes")
    .update({ class_level_id: classLevelId })
    .eq("school_id", schoolId)
    .eq("id", classId)
    .select("id,academic_year_id,class_level_id,name,class_teacher_id")
    .maybeSingle()
  if (error) throw error
  return data ? mapClass(data) : null
}

export async function findSchoolClassLevel(schoolId, classLevelId) {
  const { data, error } = await supabase
    .from("school_class_levels")
    .select("id")
    .eq("school_id", schoolId)
    .eq("id", classLevelId)
    .maybeSingle()
  if (error) throw error
  return data !== null
}

export async function createSchoolSubject(schoolId, { classId, name, teacherId }) {
  const { data, error } = await supabase
    .from("school_subjects")
    .insert({
      school_id: schoolId,
      class_id: classId,
      name,
      teacher_id: teacherId || null,
    })
    .select("id,class_id,name,teacher_id")
    .single()
  if (error) throw error
  return mapSubject(data)
}

export async function assignStudentsToClass(schoolId, classId, studentIds) {
  const { data, error } = await supabase.rpc("assign_school_class", {
    target_school_id: schoolId,
    target_class_id: classId,
    target_student_ids: studentIds,
  })
  if (error) throw error
  return data
}

export async function findSchoolTeacher(schoolId, teacherId) {
  const { data, error } = await supabase
    .from("enrollments")
    .select("id")
    .eq("id", teacherId)
    .eq("school_id", schoolId)
    .eq("role", "teacher")
    .eq("status", "Active")
    .maybeSingle()
  if (error) throw error
  return data !== null
}
