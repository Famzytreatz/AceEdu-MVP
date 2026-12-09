import { supabase } from "../supabase.js"

const primaryLevels = [
  ["kg", "Kindergarten", false, 10],
  ["primary_1", "Primary 1", false, 20],
  ["primary_2", "Primary 2", false, 30],
  ["primary_3", "Primary 3", false, 40],
  ["primary_4", "Primary 4", false, 50],
  ["primary_5", "Primary 5", false, 60],
  ["primary_6", "Primary 6", true, 70],
]

const secondaryLevels = [
  ["jss_1", "JSS 1", false, 80],
  ["jss_2", "JSS 2", false, 90],
  ["jss_3", "JSS 3", false, 100],
  ["sss_1", "SSS 1", false, 110],
  ["sss_2", "SSS 2", false, 120],
  ["sss_3", "SSS 3", false, 130],
]

function levelsForSchoolType(schoolType) {
  if (schoolType === "Primary") return primaryLevels
  if (schoolType === "Secondary") return secondaryLevels
  return [...primaryLevels, ...secondaryLevels]
}

function classLevelFromRow(row) {
  return {
    id: String(row.id),
    code: row.code,
    name: row.name,
    nickname: row.nickname || "",
    displayName: row.nickname || row.name,
    isOptional: row.is_optional,
    isActive: row.is_active,
    sortOrder: row.sort_order,
    minimumSubjects: row.rules?.[0]?.minimum_subjects ?? 1,
    maximumSubjects: row.rules?.[0]?.maximum_subjects ?? 15,
    subjects: (row.subjects || []).map((subject) => ({
      id: String(subject.id),
      name: subject.name,
      isCompulsory: subject.is_compulsory,
      isActive: subject.is_active,
    })),
    pathways: row.pathways || [],
  }
}

async function getPathwaysForClassLevels(schoolId, classLevelIds) {
  if (!classLevelIds.length) return new Map()

  const { data: pathways, error: pathwayError } = await supabase
    .from("school_subject_pathways")
    .select(
      "id,class_level_id,name,description,is_active,minimum_subjects,maximum_subjects",
    )
    .eq("school_id", schoolId)
    .in("class_level_id", classLevelIds)
    .order("name")
  if (pathwayError) throw pathwayError
  if (!pathways.length) return new Map()

  const { data: pathwaySubjects, error: subjectsError } = await supabase
    .from("school_subject_pathway_subjects")
    .select(
      "pathway_id,subject_id,is_compulsory,subject:school_subject_options(id,name,is_active)",
    )
    .eq("school_id", schoolId)
    .in(
      "pathway_id",
      pathways.map((pathway) => pathway.id),
    )
  if (subjectsError) throw subjectsError

  const subjectsByPathway = new Map()
  for (const item of pathwaySubjects) {
    const pathwayId = String(item.pathway_id)
    if (!subjectsByPathway.has(pathwayId)) {
      subjectsByPathway.set(pathwayId, [])
    }
    subjectsByPathway.get(pathwayId).push({
      id: String(item.subject_id),
      name: item.subject.name,
      isCompulsory: item.is_compulsory,
      isActive: item.subject.is_active,
    })
  }

  const pathwaysByClass = new Map()
  for (const pathway of pathways) {
    const classLevelId = String(pathway.class_level_id)
    if (!pathwaysByClass.has(classLevelId)) pathwaysByClass.set(classLevelId, [])
    pathwaysByClass.get(classLevelId).push({
      id: String(pathway.id),
      name: pathway.name,
      description: pathway.description || "",
      isActive: pathway.is_active,
      minimumSubjects: pathway.minimum_subjects,
      maximumSubjects: pathway.maximum_subjects,
      subjects: subjectsByPathway.get(String(pathway.id)) || [],
    })
  }
  return pathwaysByClass
}

function normalizeClassName(value) {
  return String(value || "")
    .normalize("NFKC")
    .toLocaleLowerCase()
    .replace(/[^a-z0-9]/g, "")
}

async function findStudentClassLevel(schoolId, student) {
  if (student.class_level_id) {
    const { data, error } = await supabase
      .from("school_class_levels")
      .select(
        "id,code,name,nickname,rules:school_class_subject_rules(minimum_subjects,maximum_subjects),subjects:school_subject_options(id,name,is_compulsory,is_active)",
      )
      .eq("school_id", schoolId)
      .eq("id", student.class_level_id)
      .maybeSingle()
    if (error) throw error
    return data
  }

  const designation = normalizeClassName(student.designation)
  if (!designation) return null

  const { data: levels, error } = await supabase
    .from("school_class_levels")
    .select(
      "id,code,name,nickname,rules:school_class_subject_rules(minimum_subjects,maximum_subjects),subjects:school_subject_options(id,name,is_compulsory,is_active)",
    )
    .eq("school_id", schoolId)
  if (error) throw error

  const standardMatch = levels.find(
    (level) => normalizeClassName(level.name) === designation,
  )
  const nicknameMatches = levels.filter(
    (level) => normalizeClassName(level.nickname) === designation,
  )
  const match =
    standardMatch ||
    (nicknameMatches.length === 1 ? nicknameMatches[0] : null)
  if (!match) return null

  const { error: updateError } = await supabase
    .from("enrollments")
    .update({
      class_level_id: match.id,
      updated_at: new Date().toISOString(),
    })
    .eq("school_id", schoolId)
    .eq("id", student.id)
    .eq("role", "student")
    .is("class_level_id", null)
  if (updateError) throw updateError
  return match
}

export async function ensureSchoolClassLevels(schoolId, schoolType) {
  const { data: existing, error: existingError } = await supabase
    .from("school_class_levels")
    .select("code")
    .eq("school_id", schoolId)
  if (existingError) throw existingError
  const existingCodes = new Set(existing.map((row) => row.code))
  const defaults = levelsForSchoolType(schoolType)
    .filter(([code]) => !existingCodes.has(code))
    .map(([code, name, isOptional, sortOrder]) => ({
      school_id: schoolId,
      code,
      name,
      is_optional: isOptional,
      is_active: !isOptional,
      sort_order: sortOrder,
    }))
  if (!defaults.length) return

  const { error } = await supabase
    .from("school_class_levels")
    .upsert(defaults, {
      onConflict: "school_id,code",
      ignoreDuplicates: true,
    })
  if (error) throw error
}

export async function getSchoolCurriculum(schoolId, schoolType) {
  await ensureSchoolClassLevels(schoolId, schoolType)
  const allowedCodes = new Set(levelsForSchoolType(schoolType).map(([code]) => code))
  const { data, error } = await supabase
    .from("school_class_levels")
    .select(
      "id,code,name,nickname,is_optional,is_active,sort_order,rules:school_class_subject_rules(minimum_subjects,maximum_subjects),subjects:school_subject_options(id,name,is_compulsory,is_active)",
    )
    .eq("school_id", schoolId)
    .order("sort_order")
  if (error) throw error
  const pathwaysByClass = await getPathwaysForClassLevels(
    schoolId,
    data.map((row) => row.id),
  )
  return data
    .filter((row) => allowedCodes.has(row.code))
    .map((row) =>
      classLevelFromRow({
        ...row,
        pathways: pathwaysByClass.get(String(row.id)) || [],
      }),
    )
}

export async function findSchoolClassLevel(
  schoolId,
  classLevelId,
  schoolType,
) {
  const { data, error } = await supabase
    .from("school_class_levels")
    .select("id,code,name,nickname,is_active")
    .eq("school_id", schoolId)
    .eq("id", classLevelId)
    .maybeSingle()
  if (error) throw error
  const allowedCodes = new Set(levelsForSchoolType(schoolType).map(([code]) => code))
  return data
    ? {
        id: String(data.id),
        name: data.nickname || data.name,
        isActive: data.is_active && allowedCodes.has(data.code),
      }
    : null
}

export async function updateClassLevel(schoolId, classLevelId, values) {
  const { data: current, error: currentError } = await supabase
    .from("school_class_levels")
    .select("id,is_optional")
    .eq("school_id", schoolId)
    .eq("id", classLevelId)
    .maybeSingle()
  if (currentError) throw currentError
  if (!current) return null
  if (!current.is_optional && !values.isActive) {
    const error = new Error("Required class levels cannot be disabled.")
    error.code = "22023"
    throw error
  }

  const { data, error } = await supabase
    .from("school_class_levels")
    .update({
      nickname: values.nickname || null,
      is_active: values.isActive,
    })
    .eq("school_id", schoolId)
    .eq("id", classLevelId)
    .select("id,code,name,nickname,is_optional,is_active,sort_order")
    .maybeSingle()
  if (error) throw error
  return data ? classLevelFromRow(data) : null
}

export async function saveClassSubjectRules(
  schoolId,
  classLevelId,
  minimumSubjects,
  maximumSubjects,
) {
  const { data, error } = await supabase
    .from("school_class_subject_rules")
    .upsert(
      {
        school_id: schoolId,
        class_level_id: classLevelId,
        minimum_subjects: minimumSubjects,
        maximum_subjects: maximumSubjects,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "school_id,class_level_id" },
    )
    .select("minimum_subjects,maximum_subjects")
    .single()
  if (error) throw error
  return data
}

export async function createSchoolSubjectOption(
  schoolId,
  classLevelId,
  name,
  isCompulsory,
) {
  const { data, error } = await supabase
    .from("school_subject_options")
    .insert({
      school_id: schoolId,
      class_level_id: classLevelId,
      name,
      is_compulsory: isCompulsory,
    })
    .select("id,name,is_compulsory,is_active")
    .single()
  if (error) throw error
  return {
    id: String(data.id),
    name: data.name,
    isCompulsory: data.is_compulsory,
    isActive: data.is_active,
  }
}

export async function saveSchoolSubjectPathway(
  schoolId,
  classLevelId,
  pathway,
) {
  const { data, error } = await supabase.rpc("save_school_subject_pathway", {
    target_school_id: schoolId,
    target_class_level_id: classLevelId,
    target_pathway_id: pathway.id ? Number(pathway.id) : null,
    pathway_name: pathway.name,
    pathway_description: pathway.description || null,
    minimum_count: pathway.minimumSubjects,
    maximum_count: pathway.maximumSubjects,
    selected_subjects: pathway.subjects.map((subject) => ({
      subject_id: Number(subject.subjectId),
      is_compulsory: subject.isCompulsory,
    })),
    pathway_is_active: pathway.isActive,
  })
  if (error) throw error
  return { id: String(data) }
}

export async function copySssCurriculumPreset(schoolId, classLevelId) {
  const { data, error } = await supabase.rpc(
    "copy_school_sss_curriculum_preset",
    {
      target_school_id: schoolId,
      source_class_level_id: classLevelId,
    },
  )
  if (error) throw error
  return Number(data)
}

export async function updateSchoolSubjectOption(
  schoolId,
  classLevelId,
  subjectId,
  values,
) {
  const { data, error } = await supabase
    .from("school_subject_options")
    .update({
      name: values.name,
      is_compulsory: values.isCompulsory,
      is_active: values.isActive,
    })
    .eq("school_id", schoolId)
    .eq("class_level_id", classLevelId)
    .eq("id", subjectId)
    .select("id,name,is_compulsory,is_active")
    .maybeSingle()
  if (error) throw error
  return data
    ? {
        id: String(data.id),
        name: data.name,
        isCompulsory: data.is_compulsory,
        isActive: data.is_active,
      }
    : null
}

export async function getStudentSubjectChoices(schoolId, studentId) {
  const { data: student, error: studentError } = await supabase
    .from("enrollments")
    .select("id,class_level_id,designation")
    .eq("school_id", schoolId)
    .eq("id", studentId)
    .eq("role", "student")
    .eq("status", "Active")
    .maybeSingle()
  if (studentError) throw studentError
  if (!student) {
    return {
      classLevel: null,
      request: null,
      approvedSubjects: [],
      approvedPathway: null,
      hasApprovedSelection: false,
    }
  }

  const classLevel = await findStudentClassLevel(schoolId, student)
  if (!classLevel) {
    return {
      classLevel: null,
      request: null,
      approvedSubjects: [],
      approvedPathway: null,
      hasApprovedSelection: false,
    }
  }

  const pathwaysByClass = await getPathwaysForClassLevels(schoolId, [
    classLevel.id,
  ])
  const activePathways = (pathwaysByClass.get(String(classLevel.id)) || [])
    .filter((pathway) => pathway.isActive)
    .map((pathway) => ({
      ...pathway,
      subjects: pathway.subjects
        .filter((subject) => subject.isActive)
        .map(({ isActive, ...subject }) => subject),
    }))
  const isSss = String(classLevel.code || "").startsWith("sss_")
  const classSubjects = classLevel.subjects
    .filter((subject) => subject.is_active)
    .map((subject) => ({
      id: String(subject.id),
      name: subject.name,
      isCompulsory: subject.is_compulsory,
    }))

  if (isSss && activePathways.length === 0) {
    return {
      classLevel: {
        id: String(classLevel.id),
        code: classLevel.code,
        name: classLevel.nickname || classLevel.name,
        standardName: classLevel.name,
        minimumSubjects: classLevel.rules?.[0]?.minimum_subjects ?? 1,
        maximumSubjects: classLevel.rules?.[0]?.maximum_subjects ?? 15,
        subjects: classSubjects,
        pathways: [],
        isChoiceRequired: true,
      },
      request: null,
      approvedSubjects: [],
      approvedPathway: null,
      hasApprovedSelection: false,
    }
  }

  if (!isSss) {
    return {
      classLevel: {
        id: String(classLevel.id),
        code: classLevel.code,
        name: classLevel.nickname || classLevel.name,
        standardName: classLevel.name,
        minimumSubjects: classLevel.rules?.[0]?.minimum_subjects ?? 1,
        maximumSubjects: classLevel.rules?.[0]?.maximum_subjects ?? 15,
        subjects: classSubjects,
        pathways: [],
        isChoiceRequired: false,
      },
      request: null,
      approvedSubjects: classSubjects,
      approvedPathway: null,
      hasApprovedSelection: classSubjects.length > 0,
    }
  }

  const { data: requests, error: requestError } = await supabase
    .from("student_subject_requests")
    .select("id,class_level_id,status,is_current,submitted_at,pathway_id")
    .eq("school_id", schoolId)
    .eq("student_id", studentId)
    .order("submitted_at", { ascending: false })
    .limit(10)
  if (requestError) throw requestError

  const classRequests = requests.filter(
    (request) => String(request.class_level_id) === String(classLevel.id),
  )
  const current = classRequests.find((request) => request.is_current)
  const latest =
    classRequests.find((request) => request.status === "pending") ||
    current ||
    classRequests.find((request) => request.status === "declined") ||
    null
  const subjectRequest = latest
    ? await getRequestWithSubjects(schoolId, latest)
    : null

  const approvedRequest =
    current?.status === "approved"
      ? await getRequestWithSubjects(schoolId, current)
      : null

  return {
    classLevel: {
      id: String(classLevel.id),
      code: classLevel.code,
      name: classLevel.nickname || classLevel.name,
      standardName: classLevel.name,
      minimumSubjects: classLevel.rules?.[0]?.minimum_subjects ?? 1,
      maximumSubjects: classLevel.rules?.[0]?.maximum_subjects ?? 15,
      subjects: classLevel.subjects
        .filter((subject) => subject.is_active)
        .map((subject) => ({
          id: String(subject.id),
          name: subject.name,
          isCompulsory: subject.is_compulsory,
        })),
      pathways: activePathways,
      isChoiceRequired: true,
    },
    request: subjectRequest,
    approvedSubjects: approvedRequest?.subjects || [],
    approvedPathway: approvedRequest?.pathway || null,
    hasApprovedSelection: Boolean(approvedRequest),
  }
}

async function getRequestWithSubjects(schoolId, request) {
  const [itemsResult, pathwayResult] = await Promise.all([
    supabase
      .from("student_subject_request_items")
      .select("subject:school_subject_options(id,name)")
      .eq("school_id", schoolId)
      .eq("request_id", request.id),
    request.pathway_id
      ? supabase
          .from("school_subject_pathways")
          .select("id,name")
          .eq("school_id", schoolId)
          .eq("id", request.pathway_id)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ])
  const { data, error } = itemsResult
  if (error) throw error
  if (pathwayResult.error) throw pathwayResult.error
  return {
    id: String(request.id),
    status: request.status,
    submittedAt: request.submitted_at,
    pathway: pathwayResult.data
      ? {
          id: String(pathwayResult.data.id),
          name: pathwayResult.data.name,
        }
      : null,
    subjects: data.map((item) => ({
      id: String(item.subject.id),
      name: item.subject.name,
    })),
  }
}

export async function submitStudentSubjectRequest(
  schoolId,
  studentId,
  pathwayId,
  subjectIds,
) {
  const { data, error } = await supabase.rpc(
    "submit_student_subject_pathway_request",
    {
      target_school_id: schoolId,
      target_student_id: studentId,
      target_pathway_id: pathwayId ? Number(pathwayId) : null,
      selected_subject_ids: subjectIds,
    },
  )
  if (error) throw error
  return { requestId: String(data) }
}

export async function listPendingSubjectRequests(schoolId) {
  const { data: requests, error } = await supabase
    .from("student_subject_requests")
    .select("id,student_id,class_level_id,pathway_id,submitted_at")
    .eq("school_id", schoolId)
    .eq("status", "pending")
    .order("submitted_at")
    .limit(200)
  if (error) throw error
  if (!requests.length) return []

  const pathwayIds = [
    ...new Set(requests.map((request) => request.pathway_id).filter(Boolean)),
  ]
  const [studentsResult, classesResult, itemsResult, pathwaysResult] =
    await Promise.all([
      supabase
        .from("enrollments")
        .select("id,full_name,designation")
        .eq("school_id", schoolId)
        .eq("role", "student")
        .eq("status", "Active")
        .in("id", requests.map((request) => request.student_id)),
      supabase
        .from("school_class_levels")
        .select("id,name,nickname")
        .eq("school_id", schoolId)
        .in(
          "id",
          requests.map((request) => request.class_level_id),
        ),
      supabase
        .from("student_subject_request_items")
        .select(
          "request_id,subject:school_subject_options(id,name,is_compulsory)",
        )
        .eq("school_id", schoolId)
        .in(
          "request_id",
          requests.map((request) => request.id),
        ),
      pathwayIds.length
        ? supabase
            .from("school_subject_pathways")
            .select("id,name")
            .eq("school_id", schoolId)
            .in("id", pathwayIds)
        : Promise.resolve({ data: [], error: null }),
    ])
  for (const result of [
    studentsResult,
    classesResult,
    itemsResult,
    pathwaysResult,
  ]) {
    if (result.error) throw result.error
  }
  const students = new Map(
    studentsResult.data.map((student) => [String(student.id), student]),
  )
  const classes = new Map(
    classesResult.data.map((schoolClass) => [
      String(schoolClass.id),
      schoolClass,
    ]),
  )
  const subjects = new Map()
  for (const item of itemsResult.data) {
    const requestId = String(item.request_id)
    if (!subjects.has(requestId)) subjects.set(requestId, [])
    subjects.get(requestId).push({
      id: String(item.subject.id),
      name: item.subject.name,
      isCompulsory: item.subject.is_compulsory,
    })
  }
  const pathwayNames = new Map(
    pathwaysResult.data.map((pathway) => [String(pathway.id), pathway.name]),
  )
  return requests.map((request) => {
    const student = students.get(String(request.student_id))
    const schoolClass = classes.get(String(request.class_level_id))
    return {
      id: String(request.id),
      studentId: String(request.student_id),
      studentName: student?.full_name || "Student",
      studentClass:
        schoolClass?.nickname || schoolClass?.name || student?.designation,
      pathwayName: pathwayNames.get(String(request.pathway_id)) || "",
      submittedAt: request.submitted_at,
      subjects: subjects.get(String(request.id)) || [],
    }
  })
}

export async function reviewStudentSubjectRequest(
  schoolId,
  requestId,
  decision,
) {
  const { data, error } = await supabase.rpc(
    "review_student_subject_request",
    {
      target_school_id: schoolId,
      target_request_id: requestId,
      review_decision: decision,
    },
  )
  if (error) throw error
  return Boolean(data)
}
