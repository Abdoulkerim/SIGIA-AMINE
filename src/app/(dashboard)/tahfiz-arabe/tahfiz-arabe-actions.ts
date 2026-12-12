'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { cookies } from 'next/headers'

const uuid = z.string().uuid()
const date = z.string().min(1)
const num = z.coerce.number().finite()
const sessionAttendance = z.enum(['present', 'absent', 'late', 'excused'])
const sessionStudentIds = z.array(uuid).min(1).max(1000).refine((ids) => new Set(ids).size === ids.length)

function parseClassSessionStudents(formData: FormData, path: string) {
  const studentIds = sessionStudentIds.safeParse(formData.getAll('studentIds'))
  if (!studentIds.success) fail(path, 'Sélectionnez une classe avec au moins un élève.')

  return studentIds.data.map((studentId) => {
    const attendanceStatus = sessionAttendance.safeParse(formData.get(`attendance_${studentId}`))
    const score = num.min(0).optional().safeParse(formData.get(`score_${studentId}`) || undefined)
    const observation = z.string().trim().max(2000).optional().safeParse(formData.get(`observation_${studentId}`) || undefined)
    if (![attendanceStatus, score, observation].every((value) => value.success)) {
      fail(path, 'Les présences, scores ou observations de la classe sont invalides.')
    }

    return {
      student_id: studentId,
      attendance_status: attendanceStatus.data,
      score: score.data ?? null,
      observation: observation.data ?? null,
    }
  })
}

export async function setArabicActiveStage(formData: FormData) {
  const stage = z.enum(['maternelle', 'primaire', 'secondaire', 'formation', 'autre']).safeParse(formData.get('stage'))
  const returnToValue = formData.get('returnTo')
  const returnTo = typeof returnToValue === 'string' && returnToValue.startsWith('/') && !returnToValue.startsWith('//')
    ? returnToValue
    : '/tahfiz-arabe/arabe'
  if (!stage.success) redirect(`${returnTo}?error=${encodeURIComponent('Cycle Arabe invalide.')}`)

  const { getCurrentUserContext } = await import('@/lib/auth/current-user')
  const context = await getCurrentUserContext()
  if (!context?.profile.school_id || !context.roles.some(({ code }) => code === 'arabic_manager')) {
    redirect(`${returnTo}?error=${encodeURIComponent('Accès responsable Arabe requis.')}`)
  }

  const supabase = await createClient()
  const { data: configuredRows } = await (supabase as any)
    .from('user_access_stages')
    .select('education_stage')
    .eq('user_id', context.profile.id)
    .eq('school_id', context.profile.school_id)
  const configuredStages = (configuredRows ?? []).map((row: any) => row.education_stage)
  if (configuredStages.length > 0 && !configuredStages.includes(stage.data)) {
    redirect(`${returnTo}?error=${encodeURIComponent('Ce cycle ne fait pas partie du périmètre autorisé.')}`)
  }

  const cookieStore = await cookies()
  cookieStore.set('arabic-active-stage', stage.data, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 24 * 365,
  })
  revalidatePath('/tahfiz-arabe/arabe')
  redirect(returnTo)
}

function fail(path: string, message: string): never {
  redirect(`${path}?error=${encodeURIComponent(message)}`)
}

export async function createTahfizLevel(formData: FormData) {
  const code = z.string().trim().min(1).max(60).safeParse(formData.get('code'))
  const name = z.string().trim().min(1).max(160).safeParse(formData.get('name'))
  const frenchName = z.string().trim().min(1).max(160).safeParse(formData.get('frenchName'))
  const sequence = num.int().min(0).safeParse(formData.get('sequenceNo') || 0)
  const description = z.string().trim().max(500).optional().safeParse(formData.get('description') || undefined)
  if (![code, name, frenchName, sequence, description].every((x) => x.success)) fail('/tahfiz-arabe/tahfiz', 'Niveau Tahfiz invalide.')
  const supabase = await createClient()
  const { error } = await (supabase as any).rpc('create_tahfiz_level', {
    p_code: code.data,
    p_name: name.data,
    p_french_name: frenchName.data,
    p_sequence_no: sequence.data,
    p_description: description.data ?? null,
  })
  if (error) fail('/tahfiz-arabe/tahfiz', error.message)
  revalidatePath('/tahfiz-arabe/tahfiz')
  revalidatePath('/tahfiz-arabe')
  redirect('/tahfiz-arabe/tahfiz?created=1')
}

export async function updateTahfizLevel(formData: FormData) {
  const id = uuid.safeParse(formData.get('levelId'))
  const code = z.string().trim().min(1).max(60).safeParse(formData.get('code'))
  const name = z.string().trim().min(1).max(160).safeParse(formData.get('name'))
  const frenchName = z.string().trim().min(1).max(160).safeParse(formData.get('frenchName'))
  const sequence = num.int().min(0).safeParse(formData.get('sequenceNo') || 0)
  const description = z.string().trim().max(500).optional().safeParse(formData.get('description') || undefined)
  if (![id, code, name, frenchName, sequence, description].every((value) => value.success)) fail('/tahfiz-arabe/tahfiz', 'Vérifiez les informations du niveau Tahfiz.')
  const supabase = await createClient()
  const { error } = await (supabase as any).rpc('update_tahfiz_level', {
    p_level_id: id.data,
    p_code: code.data,
    p_name: name.data,
    p_french_name: frenchName.data,
    p_sequence_no: sequence.data,
    p_description: description.data ?? null,
    p_is_active: formData.get('isActive') === 'on',
  })
  if (error) fail('/tahfiz-arabe/tahfiz', error.message)
  revalidatePath('/tahfiz-arabe/tahfiz')
  revalidatePath('/tahfiz-arabe')
  redirect('/tahfiz-arabe/tahfiz?updated=1')
}

export async function deleteTahfizLevel(formData: FormData) {
  const id = uuid.safeParse(formData.get('levelId'))
  if (!id.success) fail('/tahfiz-arabe/tahfiz', 'Niveau Tahfiz invalide.')
  const supabase = await createClient()
  const { error } = await (supabase as any).rpc('delete_tahfiz_level', { p_level_id: id.data })
  if (error) fail('/tahfiz-arabe/tahfiz', error.message)
  revalidatePath('/tahfiz-arabe/tahfiz')
  revalidatePath('/tahfiz-arabe')
  redirect('/tahfiz-arabe/tahfiz?deletedLevel=1')
}

async function bulkAssignSpecializedStudents(formData: FormData, module: 'arabic' | 'tahfiz') {
  const path = `/tahfiz-arabe/${module}`
  const students = z.array(uuid).min(1).max(100).safeParse(formData.getAll('studentIds'))
  const mode = z.enum(['level', 'class', 'both']).safeParse(formData.get('bulkMode'))
  const levelId = uuid.optional().safeParse(formData.get('levelId') || undefined)
  const classId = uuid.optional().safeParse(formData.get('classId') || undefined)
  if (!students.success || !mode.success || !levelId.success || !classId.success) {
    fail(path, 'Sélection groupée invalide.')
  }
  if ((mode.data === 'level' || mode.data === 'both') && !levelId.data) {
    fail(path, 'Choisissez un niveau spécialisé.')
  }
  if ((mode.data === 'class' || mode.data === 'both') && !classId.data) {
    fail(path, 'Choisissez une classe scolaire.')
  }

  const supabase = await createClient()
  const { error } = await (supabase as any).rpc('bulk_assign_specialized_students', {
    p_module: module,
    p_student_ids: students.data,
    p_level_id: mode.data === 'class' ? null : levelId.data,
    p_class_id: mode.data === 'level' ? null : classId.data,
  })
  if (error) fail(path, error.message)

  revalidatePath(path)
  revalidatePath('/tahfiz-arabe')
  revalidatePath('/administration/eleves')
  redirect(`${path}?bulkAssigned=1`)
}

export async function bulkAssignTahfizStudents(formData: FormData) {
  await bulkAssignSpecializedStudents(formData, 'tahfiz')
}

export async function assignStudentTahfiz(formData: FormData) {
  const studentId = uuid.safeParse(formData.get('studentId'))
  const levelId = z.string().uuid().optional().safeParse(formData.get('levelId') || undefined)
  const teacherId = z.string().uuid().optional().safeParse(formData.get('teacherId') || undefined)
  const startDate = z.string().optional().safeParse(formData.get('startDate') || undefined)
  const status = z.enum(['active','paused','completed','inactive']).safeParse(formData.get('status') || 'active')
  const notes = z.string().trim().max(1200).optional().safeParse(formData.get('notes') || undefined)
  const arabicFullName = z.string().trim().max(200).optional().safeParse(formData.get('arabicFullName') || undefined)
  if (![studentId, levelId, teacherId, startDate, status, notes, arabicFullName].every((x) => x.success)) fail('/tahfiz-arabe/tahfiz', 'Profil Tahfiz invalide.')
  const supabase = await createClient()
  const { error } = await (supabase as any).rpc('save_student_tahfiz_profile', {
    p_student_id: studentId.data,
    p_tahfiz_level_id: levelId.data ?? null,
    p_teacher_id: teacherId.data ?? null,
    p_start_date: startDate.data || null,
    p_status: status.data,
    p_notes: notes.data ?? null,
    p_arabic_full_name: arabicFullName.data ?? null,
  })
  if (error) fail('/tahfiz-arabe/tahfiz', error.message)
  revalidatePath('/tahfiz-arabe/tahfiz')
  revalidatePath('/tahfiz-arabe')
  redirect('/tahfiz-arabe/tahfiz?assigned=1')
}

export async function recordTahfizClassSession(formData: FormData) {
  const levelId = uuid.safeParse(formData.get('levelId'))
  const sessionDate = date.safeParse(formData.get('sessionDate'))
  const sessionType = z.enum(['new_memorization','revision','recitation','evaluation']).safeParse(formData.get('sessionType'))
  const surahId = z.coerce.number().int().min(1).max(114).optional().safeParse(formData.get('surahId') || undefined)
  const fromVerse = z.coerce.number().int().min(1).optional().safeParse(formData.get('fromVerse') || undefined)
  const toVerse = z.coerce.number().int().min(1).optional().safeParse(formData.get('toVerse') || undefined)
  const teacherId = z.string().uuid().optional().safeParse(formData.get('teacherId') || undefined)
  const published = formData.get('isPublished') === 'on'
  if (![levelId, sessionDate, sessionType, surahId, fromVerse, toVerse, teacherId].every((value) => value.success)) fail('/tahfiz-arabe/tahfiz', 'Séance Tahfiz invalide.')
  if ((fromVerse.data === undefined) !== (toVerse.data === undefined) || (fromVerse.data !== undefined && toVerse.data !== undefined && fromVerse.data > toVerse.data)) {
    fail('/tahfiz-arabe/tahfiz', 'La plage de versets Tahfiz est invalide.')
  }
  const students = parseClassSessionStudents(formData, '/tahfiz-arabe/tahfiz')
  const supabase = await createClient()
  const { error } = await (supabase as any).rpc('record_tahfiz_class_session', {
    p_level_id: levelId.data,
    p_session_date: sessionDate.data,
    p_session_type: sessionType.data,
    p_surah_id: surahId.data ?? null,
    p_from_verse: fromVerse.data ?? null,
    p_to_verse: toVerse.data ?? null,
    p_teacher_id: teacherId.data ?? null,
    p_is_published: published,
    p_students: students,
  })
  if (error) fail('/tahfiz-arabe/tahfiz', error.message)
  revalidatePath('/tahfiz-arabe/tahfiz')
  revalidatePath('/tahfiz-arabe')
  redirect('/tahfiz-arabe/tahfiz?session=1')
}

export async function publishTahfizSession(formData: FormData) {
  const id = uuid.safeParse(formData.get('sessionId'))
  if (!id.success) fail('/tahfiz-arabe/tahfiz', 'Séance invalide.')
  const supabase = await createClient()
  const { error } = await supabase.rpc('set_tahfiz_session_published', { p_session_id: id.data, p_published: true })
  if (error) fail('/tahfiz-arabe/tahfiz', error.message)
  revalidatePath('/tahfiz-arabe/tahfiz')
  redirect('/tahfiz-arabe/tahfiz?published=1')
}

const tahfizClassAssessmentSchema = z.object({
  schoolYearId: uuid,
  periodId: uuid,
  levelId: uuid,
  surahId: z.coerce.number().int().min(1).max(114),
  teacherId: uuid,
  assessmentTypeId: uuid,
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  maxScore: z.coerce.number().positive().max(999999.99),
})

export async function createTahfizClassAssessment(formData: FormData) {
  const parsed = tahfizClassAssessmentSchema.safeParse({
    schoolYearId: formData.get('schoolYearId'),
    periodId: formData.get('periodId'),
    levelId: formData.get('levelId'),
    surahId: formData.get('surahId'),
    teacherId: formData.get('teacherId'),
    assessmentTypeId: formData.get('assessmentTypeId'),
    date: formData.get('date'),
    maxScore: formData.get('maxScore'),
  })
  const base = '/tahfiz-arabe/tahfiz/evaluations/nouveau'
  if (!parsed.success) fail(base, 'Données d’évaluation Tahfiz invalides.')

  const supabase = await createClient()
  const { data, error } = await (supabase as any).rpc('create_tahfiz_level_assessment', {
    p_school_year_id: parsed.data.schoolYearId,
    p_period_id: parsed.data.periodId,
    p_level_id: parsed.data.levelId,
    p_surah_id: parsed.data.surahId,
    p_teacher_id: parsed.data.teacherId,
    p_assessment_type_id: parsed.data.assessmentTypeId,
    p_evaluation_date: parsed.data.date,
    p_max_score: parsed.data.maxScore,
  })
  if (error) fail(base, error.message)
  const assessmentId = uuid.safeParse(data)
  if (!assessmentId.success) fail(base, 'La création de l’évaluation Tahfiz n’a pas retourné de référence valide.')

  revalidatePath('/tahfiz-arabe/tahfiz')
  revalidatePath('/tahfiz-arabe/tahfiz/bulletins')
  redirect(`/tahfiz-arabe/tahfiz/evaluations/${assessmentId.data}/notes?created=1`)
}

export async function saveTahfizClassAssessmentGrades(formData: FormData) {
  const assessmentId = uuid.safeParse(formData.get('assessmentId'))
  const notesPath = assessmentId.success
    ? `/tahfiz-arabe/tahfiz/evaluations/${assessmentId.data}/notes`
    : '/tahfiz-arabe/tahfiz'
  if (!assessmentId.success) fail(notesPath, 'Évaluation Tahfiz invalide.')

  const grades: Array<{ student_id: string; score: number; observation: string | null }> = []
  for (const [key, value] of formData.entries()) {
    const match = /^score_(.+)$/.exec(key)
    if (!match) continue
    const studentId = uuid.safeParse(match[1])
    if (!studentId.success) fail(notesPath, 'Élève invalide dans la liste des notes.')
    const raw = String(value).trim()
    if (!raw) continue
    const score = Number(raw)
    if (!Number.isFinite(score) || score < 0) fail(notesPath, 'Une note saisie est invalide.')
    const observationValue = formData.get(`observation_${studentId.data}`)
    if (typeof observationValue === 'string' && observationValue.length > 2000) {
      fail(notesPath, 'Une observation dépasse la longueur maximale autorisée.')
    }
    grades.push({
      student_id: studentId.data,
      score,
      observation: typeof observationValue === 'string' ? observationValue.trim() || null : null,
    })
  }
  if (!grades.length) fail(notesPath, 'Aucune note à enregistrer.')

  const supabase = await createClient()
  const { error } = await (supabase as any).rpc('save_tahfiz_class_assessment_grades', {
    p_assessment_id: assessmentId.data,
    p_grades: grades,
  })
  if (error) fail(notesPath, error.message)
  revalidatePath(notesPath)
  revalidatePath('/tahfiz-arabe/tahfiz')
  revalidatePath('/tahfiz-arabe/tahfiz/bulletins')
  revalidatePath('/administration/eleves')
  redirect(`${notesPath}?saved=1`)
}

export async function publishTahfizClassAssessment(formData: FormData) {
  const assessmentId = uuid.safeParse(formData.get('assessmentId'))
  if (!assessmentId.success) fail('/tahfiz-arabe/tahfiz', 'Évaluation Tahfiz invalide.')
  const supabase = await createClient()
  const { error } = await (supabase as any).rpc('publish_tahfiz_class_assessment', {
    p_assessment_id: assessmentId.data,
  })
  if (error) fail(`/tahfiz-arabe/tahfiz/evaluations/${assessmentId.data}/notes`, error.message)
  revalidatePath('/tahfiz-arabe/tahfiz')
  revalidatePath(`/tahfiz-arabe/tahfiz/evaluations/${assessmentId.data}/notes`)
  revalidatePath('/tahfiz-arabe/tahfiz/bulletins')
  revalidatePath('/administration/eleves')
  redirect(`/tahfiz-arabe/tahfiz/evaluations/${assessmentId.data}/notes?published=1`)
}

export async function createArabicLevel(formData: FormData) {
  const code = z.string().trim().min(1).max(60).safeParse(formData.get('code'))
  const name = z.string().trim().min(1).max(160).safeParse(formData.get('name'))
  const frenchName = z.string().trim().min(1).max(160).safeParse(formData.get('frenchName'))
  const sequence = num.int().min(0).safeParse(formData.get('sequenceNo') || 0)
  const description = z.string().trim().max(500).optional().safeParse(formData.get('description') || undefined)
  if (![code, name, frenchName, sequence, description].every((x) => x.success)) fail('/tahfiz-arabe/arabe', 'Niveau Arabe invalide.')
  const supabase = await createClient()
  const { error } = await (supabase as any).rpc('create_arabic_level', { p_code: code.data, p_name: name.data, p_french_name: frenchName.data, p_sequence_no: sequence.data, p_description: description.data ?? null })
  if (error) fail('/tahfiz-arabe/arabe', error.message)
  revalidatePath('/tahfiz-arabe/arabe')
  revalidatePath('/tahfiz-arabe')
  redirect('/tahfiz-arabe/arabe?created=1')
}

export async function updateArabicLevel(formData: FormData) {
  const id = uuid.safeParse(formData.get('levelId'))
  const code = z.string().trim().min(1).max(60).safeParse(formData.get('code'))
  const name = z.string().trim().min(1).max(160).safeParse(formData.get('name'))
  const frenchName = z.string().trim().min(1).max(160).safeParse(formData.get('frenchName'))
  const sequence = num.int().min(0).safeParse(formData.get('sequenceNo') || 0)
  const description = z.string().trim().max(500).optional().safeParse(formData.get('description') || undefined)
  if (![id, code, name, sequence, description].every((value) => value.success)) fail('/tahfiz-arabe/arabe', 'Vérifiez les informations du niveau Arabe.')
  if (!frenchName.success) fail('/tahfiz-arabe/arabe', 'Le nom français de la classe est obligatoire.')
  const supabase = await createClient()
  const { error } = await (supabase as any).rpc('update_arabic_level', {
    p_level_id: id.data,
    p_code: code.data,
    p_name: name.data,
    p_french_name: frenchName.data,
    p_sequence_no: sequence.data,
    p_description: description.data ?? null,
    p_is_active: formData.get('isActive') === 'on',
  })
  if (error) fail('/tahfiz-arabe/arabe', error.message)
  revalidatePath('/tahfiz-arabe/arabe')
  revalidatePath('/tahfiz-arabe')
  redirect('/tahfiz-arabe/arabe?updated=1')
}

export async function deleteArabicLevel(formData: FormData) {
  const id = uuid.safeParse(formData.get('levelId'))
  if (!id.success) fail('/tahfiz-arabe/arabe', 'Niveau Arabe invalide.')
  const supabase = await createClient()
  const { error } = await (supabase as any).rpc('delete_arabic_level', { p_level_id: id.data })
  if (error) fail('/tahfiz-arabe/arabe', error.message)
  revalidatePath('/tahfiz-arabe/arabe')
  revalidatePath('/tahfiz-arabe')
  redirect('/tahfiz-arabe/arabe?deletedLevel=1')
}

export async function assignStudentArabic(formData: FormData) {
  const studentId = uuid.safeParse(formData.get('studentId'))
  const levelId = z.string().uuid().optional().safeParse(formData.get('levelId') || undefined)
  const teacherId = z.string().uuid().optional().safeParse(formData.get('teacherId') || undefined)
  const startDate = date.optional().safeParse(formData.get('startDate') || undefined)
  const status = z.enum(['active','paused','completed','inactive']).safeParse(formData.get('status') || 'active')
  const notes = z.string().trim().max(1200).optional().safeParse(formData.get('notes') || undefined)
  const arabicFullName = z.string().trim().min(1).max(200).safeParse(formData.get('arabicFullName'))
  const firstName = z.string().trim().min(1).max(120).optional().safeParse(formData.get('firstName') || undefined)
  const lastName = z.string().trim().min(1).max(120).optional().safeParse(formData.get('lastName') || undefined)
  if (![studentId, levelId, teacherId, startDate, status, notes, arabicFullName, firstName, lastName].every((x) => x.success)) fail('/tahfiz-arabe/arabe', 'Profil Arabe invalide.')
  const supabase = await createClient()
  const { error } = await (supabase as any).rpc('save_student_arabic_profile', {
    p_student_id: studentId.data, p_arabic_level_id: levelId.data ?? null, p_teacher_id: teacherId.data ?? null,
    p_start_date: startDate.data ?? null, p_status: status.data, p_notes: notes.data ?? null,
    p_arabic_full_name: (formData.get('arabicFullName') as string | null)?.trim() || null,
    p_first_name: firstName.data ?? null, p_last_name: lastName.data ?? null,
  })
  if (error) fail('/tahfiz-arabe/arabe', error.message)
  revalidatePath('/tahfiz-arabe/arabe')
  revalidatePath('/tahfiz-arabe')
  revalidatePath('/administration/eleves')
  redirect('/tahfiz-arabe/arabe?assigned=1')
}

export async function bulkAssignArabicStudents(formData: FormData) {
  await bulkAssignSpecializedStudents(formData, 'arabic')
}

export async function deleteArabicProfile(formData: FormData) {
  const id = uuid.safeParse(formData.get('profileId'))
  if (!id.success) fail('/tahfiz-arabe/arabe', 'Profil Arabe invalide.')
  const supabase = await createClient()
  const { error } = await (supabase as any).rpc('delete_student_arabic_profile', { p_profile_id: id.data })
  if (error) fail('/tahfiz-arabe/arabe', error.message)
  revalidatePath('/tahfiz-arabe/arabe')
  revalidatePath('/tahfiz-arabe')
  redirect('/tahfiz-arabe/arabe?deletedProfile=1')
}

export async function recordArabicClassSession(formData: FormData) {
  const levelId = uuid.safeParse(formData.get('levelId'))
  const sessionDate = date.safeParse(formData.get('sessionDate'))
  const activityType = z.string().trim().min(1).max(120).safeParse(formData.get('activityType'))
  const topic = z.string().trim().max(300).optional().safeParse(formData.get('topic') || undefined)
  const teacherId = z.string().uuid().optional().safeParse(formData.get('teacherId') || undefined)
  const published = formData.get('isPublished') === 'on'
  if (![levelId, sessionDate, activityType, topic, teacherId].every((value) => value.success)) fail('/tahfiz-arabe/arabe', 'Séance Arabe invalide.')
  const students = parseClassSessionStudents(formData, '/tahfiz-arabe/arabe')
  const supabase = await createClient()
  const { error } = await (supabase as any).rpc('record_arabic_class_session', {
    p_level_id: levelId.data,
    p_session_date: sessionDate.data,
    p_activity_type: activityType.data,
    p_topic: topic.data ?? null,
    p_teacher_id: teacherId.data ?? null,
    p_is_published: published,
    p_students: students,
  })
  if (error) fail('/tahfiz-arabe/arabe', error.message)
  revalidatePath('/tahfiz-arabe/arabe')
  revalidatePath('/tahfiz-arabe')
  redirect('/tahfiz-arabe/arabe?session=1')
}

export async function createArabicEvaluation(formData: FormData) {
  const studentId = uuid.safeParse(formData.get('studentId'))
  const periodId = z.string().uuid().optional().safeParse(formData.get('periodId') || undefined)
  const evaluationDate = date.safeParse(formData.get('evaluationDate'))
  const title = z.string().trim().min(1).max(200).safeParse(formData.get('title'))
  const skillArea = z.string().trim().max(160).optional().safeParse(formData.get('skillArea') || undefined)
  const score = num.min(0).optional().safeParse(formData.get('score') || undefined)
  const evaluatorId = z.string().uuid().optional().safeParse(formData.get('evaluatorId') || undefined)
  const observation = z.string().trim().max(2000).optional().safeParse(formData.get('observation') || undefined)
  const published = formData.get('isPublished') === 'on'
  if (![studentId, periodId, evaluationDate, title, skillArea, score, evaluatorId, observation].every((x) => x.success)) fail('/tahfiz-arabe/arabe', 'Évaluation Arabe invalide.')
  const supabase = await createClient()
  const { error } = await supabase.rpc('create_arabic_evaluation', { p_student_id: studentId.data, p_period_id: periodId.data ?? null, p_evaluation_date: evaluationDate.data, p_title: title.data, p_skill_area: skillArea.data ?? null, p_score: score.data ?? null, p_observation: observation.data ?? null, p_evaluator_id: evaluatorId.data ?? null, p_is_published: published })
  if (error) fail('/tahfiz-arabe/arabe', error.message)
  revalidatePath('/tahfiz-arabe/arabe')
  revalidatePath('/tahfiz-arabe')
  redirect('/tahfiz-arabe/arabe?evaluation=1')
}

const arabicClassAssessmentSchema = z.object({
  schoolYearId: uuid,
  periodId: uuid,
  levelId: uuid,
  subjectId: uuid,
  teacherId: uuid,
  assessmentTypeId: uuid,
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  maxScore: z.coerce.number().positive().max(999999.99),
})

export async function createArabicClassAssessment(formData: FormData) {
  const parsed = arabicClassAssessmentSchema.safeParse({
    schoolYearId: formData.get('schoolYearId'),
    periodId: formData.get('periodId'),
    levelId: formData.get('levelId'),
    subjectId: formData.get('subjectId'),
    teacherId: formData.get('teacherId'),
    assessmentTypeId: formData.get('assessmentTypeId'),
    date: formData.get('date'),
    maxScore: formData.get('maxScore'),
  })
  const base = '/tahfiz-arabe/arabe/evaluations/nouveau'
  if (!parsed.success) fail(base, 'Données d’évaluation Arabe invalides.')

  const supabase = await createClient()
  const { data, error } = await (supabase as any).rpc('create_arabic_level_assessment', {
    p_school_year_id: parsed.data.schoolYearId,
    p_period_id: parsed.data.periodId,
    p_level_id: parsed.data.levelId,
    p_subject_id: parsed.data.subjectId,
    p_teacher_id: parsed.data.teacherId,
    p_assessment_type_id: parsed.data.assessmentTypeId,
    p_evaluation_date: parsed.data.date,
    p_max_score: parsed.data.maxScore,
  })
  if (error) fail(base, error.message)
  const assessmentId = uuid.safeParse(data)
  if (!assessmentId.success) fail(base, 'La création de l’évaluation Arabe n’a pas retourné de référence valide.')

  revalidatePath('/tahfiz-arabe/arabe')
  revalidatePath('/tahfiz-arabe/arabe/bulletins')
  redirect(`/tahfiz-arabe/arabe/evaluations/${assessmentId.data}/notes?created=1`)
}

export async function createArabicSubject(formData: FormData) {
  const parsed = z.object({
    code: z.string().trim().min(1).max(50),
    nameFr: z.string().trim().min(1).max(120),
    nameAr: z.string().trim().min(1).max(120),
    weeklyHours: z.coerce.number().positive().optional(),
    description: z.string().trim().max(1000).optional(),
  }).safeParse({
    code: formData.get('code'),
    nameFr: formData.get('nameFr'),
    nameAr: formData.get('nameAr'),
    weeklyHours: formData.get('weeklyHours') || undefined,
    description: formData.get('description') || undefined,
  })
  const base = '/tahfiz-arabe/arabe/matieres'
  if (!parsed.success) fail(base, 'Vérifiez le code, les noms français et arabe et le volume horaire.')

  const supabase = await createClient()
  const { error } = await (supabase as any).rpc('create_arabic_subject_bilingual', {
    p_code: parsed.data.code,
    p_name_fr: parsed.data.nameFr,
    p_name_ar: parsed.data.nameAr,
    p_weekly_hours: parsed.data.weeklyHours ?? null,
    p_description: parsed.data.description ?? null,
  })
  if (error) fail(base, error.message)
  revalidatePath('/tahfiz-arabe/arabe')
  revalidatePath('/tahfiz-arabe/arabe/evaluations/nouveau')
  redirect(`${base}?created=1`)
}

export async function updateArabicSubject(formData: FormData) {
  const parsed = z.object({
    subjectId: uuid,
    code: z.string().trim().min(1).max(50),
    nameFr: z.string().trim().min(1).max(120),
    nameAr: z.string().trim().min(1).max(120),
    weeklyHours: z.coerce.number().positive().optional(),
    description: z.string().trim().max(1000).optional(),
  }).safeParse({
    subjectId: formData.get('subjectId'),
    code: formData.get('code'),
    nameFr: formData.get('nameFr'),
    nameAr: formData.get('nameAr'),
    weeklyHours: formData.get('weeklyHours') || undefined,
    description: formData.get('description') || undefined,
  })
  const base = '/tahfiz-arabe/arabe/matieres'
  if (!parsed.success) fail(base, 'Vérifiez le code, les noms français et arabe et le volume horaire.')

  const supabase = await createClient()
  const { error } = await (supabase as any).rpc('update_arabic_subject_bilingual', {
    p_subject_id: parsed.data.subjectId,
    p_code: parsed.data.code,
    p_name_fr: parsed.data.nameFr,
    p_name_ar: parsed.data.nameAr,
    p_weekly_hours: parsed.data.weeklyHours ?? null,
    p_description: parsed.data.description ?? null,
  })
  if (error) fail(base, error.message)
  revalidatePath('/tahfiz-arabe/arabe')
  revalidatePath(base)
  revalidatePath('/tahfiz-arabe/arabe/affectations')
  revalidatePath('/tahfiz-arabe/arabe/evaluations/nouveau')
  redirect(`${base}?updated=1`)
}

export async function deleteArabicSubject(formData: FormData) {
  const parsed = z.object({
    subjectId: uuid,
    confirmation: z.literal('on'),
  }).safeParse({
    subjectId: formData.get('subjectId'),
    confirmation: formData.get('confirmation'),
  })
  const base = '/tahfiz-arabe/arabe/matieres'
  if (!parsed.success) fail(base, 'Confirmez la suppression de cette matière.')

  const supabase = await createClient()
  const { error } = await (supabase as any).rpc('delete_arabic_subject', {
    p_subject_id: parsed.data.subjectId,
  })
  if (error) fail(base, error.message)
  revalidatePath('/tahfiz-arabe/arabe')
  revalidatePath(base)
  revalidatePath('/tahfiz-arabe/arabe/affectations')
  revalidatePath('/tahfiz-arabe/arabe/evaluations/nouveau')
  redirect(`${base}?deleted=1`)
}

export async function setArabicSubjectActive(formData: FormData) {
  const parsed = z.object({
    subjectId: uuid,
    isActive: z.enum(['true', 'false']),
  }).safeParse({
    subjectId: formData.get('subjectId'),
    isActive: formData.get('isActive'),
  })
  const base = '/tahfiz-arabe/arabe/matieres'
  if (!parsed.success) fail(base, 'Matière Arabe invalide.')
  const supabase = await createClient()
  const { error } = await (supabase as any).rpc('set_arabic_subject_active', {
    p_subject_id: parsed.data.subjectId,
    p_is_active: parsed.data.isActive === 'true',
  })
  if (error) fail(base, error.message)
  revalidatePath('/tahfiz-arabe/arabe')
  revalidatePath('/tahfiz-arabe/arabe/matieres')
  revalidatePath('/tahfiz-arabe/arabe/affectations')
  revalidatePath('/tahfiz-arabe/arabe/evaluations/nouveau')
  redirect(`${base}?updated=1`)
}

export async function assignArabicSubjectTeacher(formData: FormData) {
  const parsed = z.object({ levelId: uuid, subjectId: uuid, teacherId: uuid }).safeParse({
    levelId: formData.get('levelId'),
    subjectId: formData.get('subjectId'),
    teacherId: formData.get('teacherId'),
  })
  const base = '/tahfiz-arabe/arabe/affectations'
  if (!parsed.success) fail(base, 'Sélectionnez un niveau, une matière et un enseignant valides.')
  const supabase = await createClient()
  const { error } = await (supabase as any).rpc('assign_arabic_level_subject_teacher', {
    p_level_id: parsed.data.levelId,
    p_subject_id: parsed.data.subjectId,
    p_teacher_id: parsed.data.teacherId,
  })
  if (error) fail(base, error.message)
  revalidatePath('/tahfiz-arabe/arabe')
  revalidatePath('/tahfiz-arabe/arabe/affectations')
  revalidatePath('/tahfiz-arabe/arabe/evaluations/nouveau')
  redirect(`${base}?assigned=1`)
}

export async function createArabicTeacher(formData: FormData) {
  const parsed = z.object({
    employeeNumber: z.string().trim().min(1).max(50),
    firstName: z.string().trim().min(1).max(120),
    lastName: z.string().trim().min(1).max(120),
    phone: z.string().trim().max(50),
    email: z.string().trim().max(254).refine((value) => !value || z.email().safeParse(value).success),
    diploma: z.string().trim().max(255),
  }).safeParse({
    employeeNumber: formData.get('employeeNumber'),
    firstName: formData.get('firstName'),
    lastName: formData.get('lastName'),
    phone: formData.get('phone') ?? '',
    email: formData.get('email') ?? '',
    diploma: formData.get('diploma') ?? '',
  })
  const base = '/tahfiz-arabe/arabe/affectations'
  if (!parsed.success) fail(base, 'Vérifiez les informations de l’enseignant Arabe.')
  const supabase = await createClient()
  const { error } = await (supabase as any).rpc('create_arabic_teacher', {
    p_employee_number: parsed.data.employeeNumber,
    p_first_name: parsed.data.firstName,
    p_last_name: parsed.data.lastName.toLocaleUpperCase('fr-FR'),
    p_phone: parsed.data.phone || null,
    p_email: parsed.data.email || null,
    p_diploma: parsed.data.diploma || null,
  })
  if (error) fail(base, error.message)
  revalidatePath('/tahfiz-arabe/arabe')
  revalidatePath('/tahfiz-arabe/arabe/affectations')
  revalidatePath('/tahfiz-arabe/arabe/evaluations/nouveau')
  redirect(`${base}?teacherCreated=1`)
}

export async function addExistingArabicTeacher(formData: FormData) {
  const employeeId = uuid.safeParse(formData.get('employeeId'))
  const base = '/tahfiz-arabe/arabe/affectations'
  if (!employeeId.success) fail(base, 'Sélectionnez un enseignant valide.')
  const supabase = await createClient()
  const { error } = await (supabase as any).rpc('add_existing_arabic_teacher', {
    p_employee_id: employeeId.data,
  })
  if (error) fail(base, error.message)
  revalidatePath('/tahfiz-arabe/arabe')
  revalidatePath('/tahfiz-arabe/arabe/affectations')
  revalidatePath('/tahfiz-arabe/arabe/evaluations/nouveau')
  redirect(`${base}?teacherAdded=1`)
}

export async function setArabicSubjectTeacherAssignmentActive(formData: FormData) {
  const parsed = z.object({
    assignmentId: uuid,
    isActive: z.enum(['true', 'false']),
  }).safeParse({
    assignmentId: formData.get('assignmentId'),
    isActive: formData.get('isActive'),
  })
  const base = '/tahfiz-arabe/arabe/affectations'
  if (!parsed.success) fail(base, 'Affectation Arabe invalide.')
  const supabase = await createClient()
  const { error } = await (supabase as any).rpc('set_arabic_level_subject_teacher_assignment_active', {
    p_assignment_id: parsed.data.assignmentId,
    p_is_active: parsed.data.isActive === 'true',
  })
  if (error) fail(base, error.message)
  revalidatePath('/tahfiz-arabe/arabe')
  revalidatePath('/tahfiz-arabe/arabe/affectations')
  revalidatePath('/tahfiz-arabe/arabe/evaluations/nouveau')
  redirect(`${base}?updated=1`)
}

export async function deleteArabicSubjectTeacherAssignment(formData: FormData) {
  const parsed = z.object({
    assignmentId: uuid,
    confirmation: z.literal('on'),
  }).safeParse({
    assignmentId: formData.get('assignmentId'),
    confirmation: formData.get('confirmation'),
  })
  const base = '/tahfiz-arabe/arabe/affectations'
  if (!parsed.success) fail(base, 'Confirmez la suppression de cette affectation.')
  const supabase = await createClient()
  const { error } = await (supabase as any).rpc('delete_arabic_level_subject_teacher_assignment', {
    p_assignment_id: parsed.data.assignmentId,
  })
  if (error) fail(base, error.message)
  revalidatePath('/tahfiz-arabe/arabe')
  revalidatePath('/tahfiz-arabe/arabe/affectations')
  revalidatePath('/tahfiz-arabe/arabe/evaluations/nouveau')
  redirect(`${base}?deleted=1`)
}

export async function assignTahfizSurahTeacher(formData: FormData) {
  const parsed = z.object({
    levelId: uuid,
    surahId: z.coerce.number().int().min(1).max(114),
    teacherId: uuid,
  }).safeParse({
    levelId: formData.get('levelId'),
    surahId: formData.get('surahId'),
    teacherId: formData.get('teacherId'),
  })
  const base = '/tahfiz-arabe/tahfiz/affectations'
  if (!parsed.success) fail(base, 'Sélectionnez un niveau, une sourate et un enseignant valides.')
  const supabase = await createClient()
  const { error } = await (supabase as any).rpc('assign_tahfiz_level_surah_teacher', {
    p_level_id: parsed.data.levelId,
    p_surah_id: parsed.data.surahId,
    p_teacher_id: parsed.data.teacherId,
  })
  if (error) fail(base, error.message)
  revalidatePath('/tahfiz-arabe/tahfiz')
  revalidatePath('/tahfiz-arabe/tahfiz/affectations')
  revalidatePath('/tahfiz-arabe/tahfiz/evaluations/nouveau')
  redirect(`${base}?assigned=1`)
}

export async function setTahfizSurahTeacherAssignmentActive(formData: FormData) {
  const parsed = z.object({
    assignmentId: uuid,
    isActive: z.enum(['true', 'false']),
  }).safeParse({
    assignmentId: formData.get('assignmentId'),
    isActive: formData.get('isActive'),
  })
  const base = '/tahfiz-arabe/tahfiz/affectations'
  if (!parsed.success) fail(base, 'Affectation Tahfiz invalide.')
  const supabase = await createClient()
  const { error } = await (supabase as any).rpc('set_tahfiz_level_surah_teacher_assignment_active', {
    p_assignment_id: parsed.data.assignmentId,
    p_is_active: parsed.data.isActive === 'true',
  })
  if (error) fail(base, error.message)
  revalidatePath('/tahfiz-arabe/tahfiz')
  revalidatePath('/tahfiz-arabe/tahfiz/affectations')
  revalidatePath('/tahfiz-arabe/tahfiz/evaluations/nouveau')
  redirect(`${base}?updated=1`)
}

export async function saveArabicClassAssessmentGrades(formData: FormData) {
  const assessmentId = uuid.safeParse(formData.get('assessmentId'))
  const notesPath = assessmentId.success
    ? `/tahfiz-arabe/arabe/evaluations/${assessmentId.data}/notes`
    : '/tahfiz-arabe/arabe'
  if (!assessmentId.success) fail(notesPath, 'Évaluation Arabe invalide.')

  const grades: Array<{ student_id: string; score: number; observation: string | null }> = []
  for (const [key, value] of formData.entries()) {
    const match = /^score_(.+)$/.exec(key)
    if (!match) continue
    const studentId = uuid.safeParse(match[1])
    if (!studentId.success) fail(notesPath, 'Élève invalide dans la liste des notes.')
    const raw = String(value).trim()
    if (!raw) continue
    const score = Number(raw)
    if (!Number.isFinite(score) || score < 0) fail(notesPath, 'Une note saisie est invalide.')
    const observationValue = formData.get(`observation_${studentId.data}`)
    if (typeof observationValue === 'string' && observationValue.length > 2000) {
      fail(notesPath, 'Une observation dépasse la longueur maximale autorisée.')
    }
    grades.push({
      student_id: studentId.data,
      score,
      observation: typeof observationValue === 'string' ? observationValue.trim() || null : null,
    })
  }
  if (!grades.length) fail(notesPath, 'Aucune note à enregistrer.')

  const supabase = await createClient()
  const { error } = await (supabase as any).rpc('save_arabic_class_assessment_grades', {
    p_assessment_id: assessmentId.data,
    p_grades: grades,
  })
  if (error) fail(notesPath, error.message)
  revalidatePath(notesPath)
  revalidatePath('/tahfiz-arabe/arabe')
  revalidatePath('/tahfiz-arabe/arabe/bulletins')
  revalidatePath('/administration/eleves')
  redirect(`${notesPath}?saved=1`)
}

export async function publishArabicClassAssessment(formData: FormData) {
  const assessmentId = uuid.safeParse(formData.get('assessmentId'))
  if (!assessmentId.success) fail('/tahfiz-arabe/arabe', 'Évaluation Arabe invalide.')
  const supabase = await createClient()
  const { error } = await (supabase as any).rpc('publish_arabic_class_assessment', {
    p_assessment_id: assessmentId.data,
  })
  if (error) fail(`/tahfiz-arabe/arabe/evaluations/${assessmentId.data}/notes`, error.message)
  revalidatePath('/tahfiz-arabe/arabe')
  revalidatePath(`/tahfiz-arabe/arabe/evaluations/${assessmentId.data}/notes`)
  revalidatePath('/tahfiz-arabe/arabe/bulletins')
  revalidatePath('/administration/eleves')
  redirect(`/tahfiz-arabe/arabe/evaluations/${assessmentId.data}/notes?published=1`)
}

export async function publishArabicEvaluation(formData: FormData) {
  const id = uuid.safeParse(formData.get('evaluationId'))
  if (!id.success) fail('/tahfiz-arabe/arabe', 'Évaluation invalide.')
  const supabase = await createClient()
  const { error } = await supabase.rpc('set_arabic_evaluation_published', { p_evaluation_id: id.data, p_published: true })
  if (error) fail('/tahfiz-arabe/arabe', error.message)
  revalidatePath('/tahfiz-arabe/arabe')
  redirect('/tahfiz-arabe/arabe?published=1')
}
