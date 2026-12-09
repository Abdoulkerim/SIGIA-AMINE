"use server"

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'

const uuid = z.string().uuid()
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
const num = z.coerce.number()

function fail(path: string, message: string): never {
  redirect(`${path}?error=${encodeURIComponent(message)}`)
}

export async function createWushuGroup(formData: FormData) {
  const code = z.string().trim().max(60).optional().safeParse(formData.get('code') || undefined)
  const name = z.string().trim().min(1).max(160).safeParse(formData.get('name'))
  const level = z.string().trim().max(120).optional().safeParse(formData.get('level') || undefined)
  const coach = z.string().uuid().optional().safeParse(formData.get('coachEmployeeId') || undefined)
  const educationStage = z.enum(['maternelle','primaire','secondaire','formation','autre']).safeParse(formData.get('educationStage'))
  if (!educationStage.success) fail('/wushu/groupes', 'Sélectionnez le cycle scolaire du groupe.')
  if (![code,name,level,coach].every(x => x.success)) fail('/wushu/groupes','Données du groupe invalides.')
  const supabase = await createClient()
  const { error } = await supabase.rpc('create_wushu_group_for_stage', { p_code: code.data ?? null, p_name: name.data, p_level: level.data ?? null, p_coach_employee_id: coach.data ?? null, p_schedule: {}, p_education_stage: educationStage.data })
  if (error?.message.includes('EDUCATION_STAGE_REQUIRED')) fail('/wushu/groupes', 'Sélectionnez le cycle scolaire du groupe.')
  if (error?.message.includes('FORBIDDEN_EDUCATION_STAGE')) fail('/wushu/groupes', 'Ce cycle ne fait pas partie du périmètre autorisé à votre compte.')
  if (error) fail('/wushu/groupes', error.message)
  revalidatePath('/wushu')
  revalidatePath('/wushu/groupes')
  redirect('/wushu/groupes?created=1')
}

export async function updateWushuGroup(formData: FormData) {
  const id = uuid.safeParse(formData.get('groupId'))
  const code = z.string().trim().max(60).optional().safeParse(formData.get('code') || undefined)
  const name = z.string().trim().min(1).max(160).safeParse(formData.get('name'))
  const level = z.string().trim().max(120).optional().safeParse(formData.get('level') || undefined)
  const coach = uuid.optional().safeParse(formData.get('coachEmployeeId') || undefined)
  if (![id, code, name, level, coach].every((value) => value.success)) fail('/wushu/groupes', 'Vérifiez les informations du groupe Wushu.')

  const supabase = await createClient()
  const { error } = await (supabase as any).rpc('update_wushu_group', {
    p_group_id: id.data,
    p_code: code.data ?? null,
    p_name: name.data,
    p_level: level.data ?? null,
    p_coach_employee_id: coach.data ?? null,
    p_is_active: formData.get('isActive') === 'on',
  })
  if (error?.message.includes('FORBIDDEN_EDUCATION_STAGE')) fail('/wushu/groupes', 'Ce groupe est hors du cycle autorisé à votre compte.')
  if (error) fail('/wushu/groupes', error.message)
  revalidatePath('/wushu')
  revalidatePath('/wushu/groupes')
  revalidatePath('/wushu/eleves')
  redirect('/wushu/groupes?updated=1')
}

export async function assignStudentWushu(formData: FormData) {
  const studentId = uuid.safeParse(formData.get('studentId'))
  const groupId = uuid.safeParse(formData.get('groupId'))
  const grade = z.string().trim().max(120).optional().safeParse(formData.get('currentGrade') || undefined)
  const startDate = date.optional().safeParse(formData.get('startDate') || undefined)
  const status = z.enum(['active','paused','completed','inactive']).safeParse(formData.get('status') || 'active')
  const notes = z.string().trim().max(1200).optional().safeParse(formData.get('notes') || undefined)
  if (![studentId,groupId,grade,startDate,status,notes].every(x => x.success)) fail('/wushu/eleves','Profil Wushu invalide.')
  const supabase = await createClient()
  const { data: current } = await supabase.from('student_wushu').select('current_progress').eq('student_id', studentId.data).maybeSingle()
  const { error } = await supabase.rpc('assign_student_wushu', { p_student_id: studentId.data, p_group_id: groupId.data, p_current_grade: grade.data ?? null, p_start_date: startDate.data || null, p_status: status.data, p_progress: current?.current_progress ?? 0, p_notes: notes.data ?? null })
  if (error) fail('/wushu/eleves', error.message)
  revalidatePath('/wushu')
  revalidatePath('/wushu/eleves')
  redirect('/wushu/eleves?assigned=1')
}

export async function createWushuSession(formData: FormData) {
  const groupId = uuid.safeParse(formData.get('groupId'))
  const sessionDate = date.safeParse(formData.get('sessionDate'))
  const type = z.enum(['training','technique','exam_preparation','competition_preparation','other']).safeParse(formData.get('sessionType'))
  const topic = z.string().trim().max(300).optional().safeParse(formData.get('topic') || undefined)
  const coach = uuid.optional().safeParse(formData.get('coachEmployeeId') || undefined)
  const notes = z.string().trim().max(2000).optional().safeParse(formData.get('notes') || undefined)
  if (![groupId,sessionDate,type,topic,coach,notes].every(x => x.success)) fail('/wushu/entrainements','Séance invalide.')
  const supabase = await createClient()
  const { error } = await supabase.rpc('create_wushu_session', { p_group_id: groupId.data, p_session_date: sessionDate.data, p_session_type: type.data, p_topic: topic.data ?? null, p_coach_employee_id: coach.data ?? null, p_notes: notes.data ?? null, p_progress_after: null, p_is_published: false })
  if (error) fail('/wushu/entrainements', error.message)
  revalidatePath('/wushu')
  revalidatePath('/wushu/entrainements')
  redirect('/wushu/entrainements?created=1')
}

export async function updateWushuSession(formData: FormData) {
  const sessionId = uuid.safeParse(formData.get('sessionId'))
  const groupId = uuid.safeParse(formData.get('groupId'))
  const sessionDate = date.safeParse(formData.get('sessionDate'))
  const type = z.enum(['training','technique','exam_preparation','competition_preparation','other']).safeParse(formData.get('sessionType'))
  const topic = z.string().trim().max(300).optional().safeParse(formData.get('topic') || undefined)
  const coach = uuid.optional().safeParse(formData.get('coachEmployeeId') || undefined)
  const notes = z.string().trim().max(2000).optional().safeParse(formData.get('notes') || undefined)
  if (![sessionId,groupId,sessionDate,type,topic,coach,notes].every(value => value.success)) fail('/wushu/entrainements', 'Vérifiez les informations de la séance Wushu.')

  const supabase = await createClient()
  const { error } = await (supabase as any).rpc('update_wushu_session', {
    p_session_id: sessionId.data,
    p_group_id: groupId.data,
    p_session_date: sessionDate.data,
    p_session_type: type.data,
    p_topic: topic.data ?? null,
    p_coach_employee_id: coach.data ?? null,
    p_notes: notes.data ?? null,
  })
  if (error) fail('/wushu/entrainements', error.message)
  revalidatePath('/wushu')
  revalidatePath('/wushu/entrainements')
  revalidatePath('/wushu/presences')
  redirect('/wushu/entrainements?updated=1')
}

export async function deleteWushuSession(formData: FormData) {
  const sessionId = uuid.safeParse(formData.get('sessionId'))
  if (!sessionId.success) fail('/wushu/entrainements', 'Séance Wushu invalide.')

  const supabase = await createClient()
  const { error } = await (supabase as any).rpc('delete_wushu_session', { p_session_id: sessionId.data })
  if (error) fail('/wushu/entrainements', error.message)
  revalidatePath('/wushu')
  revalidatePath('/wushu/entrainements')
  revalidatePath('/wushu/presences')
  redirect('/wushu/entrainements?deleted=1')
}

export async function recordWushuClassAttendance(formData: FormData) {
  const sessionId = uuid.safeParse(formData.get('sessionId'))
  const studentIds = z.array(uuid).min(1).max(1000).refine((ids) => new Set(ids).size === ids.length).safeParse(formData.getAll('studentIds'))
  if (!sessionId.success || !studentIds.success) fail('/wushu/presences', 'Sélectionnez une séance et une classe avec au moins un élève.')

  const attendance = studentIds.data.map((studentId) => {
    const status = z.enum(['present', 'absent', 'late', 'excused']).safeParse(formData.get(`status_${studentId}`))
    if (!status.success) fail('/wushu/presences', 'Le statut de présence d’un élève est invalide.')
    return { student_id: studentId, status: status.data }
  })

  const supabase = await createClient()
  const { error } = await (supabase as any).rpc('record_wushu_class_attendance', {
    p_session_id: sessionId.data,
    p_attendance: attendance,
  })
  if (error) fail('/wushu/presences', error.message)
  revalidatePath('/wushu/presences')
  redirect('/wushu/presences?ok=1')
}

export async function createWushuEvaluation(formData: FormData) {
  const studentId = uuid.safeParse(formData.get('studentId'))
  const evaluationDate = date.safeParse(formData.get('evaluationDate'))
  const evaluationType = z.string().trim().min(1).max(160).safeParse(formData.get('evaluationType'))
  const score = num.min(0).optional().safeParse(formData.get('score') || undefined)
  const maxScore = num.min(0.01).optional().safeParse(formData.get('maxScore') || undefined)
  const grade = z.string().trim().max(120).optional().safeParse(formData.get('gradeAwarded') || undefined)
  const skillArea = z.string().trim().max(160).optional().safeParse(formData.get('skillArea') || undefined)
  const observation = z.string().trim().max(2000).optional().safeParse(formData.get('observation') || undefined)
  const evaluator = uuid.optional().safeParse(formData.get('evaluatorId') || undefined)
  if (![studentId,evaluationDate,evaluationType,score,maxScore,grade,skillArea,observation,evaluator].every(x => x.success)) fail('/wushu/evaluations','Évaluation Wushu invalide.')
  const supabase = await createClient()
  const { error } = await supabase.rpc('create_wushu_evaluation', { p_student_id: studentId.data, p_evaluation_date: evaluationDate.data, p_evaluation_type: evaluationType.data, p_score: score.data ?? null, p_max_score: maxScore.data ?? null, p_grade_awarded: grade.data ?? null, p_skill_area: skillArea.data ?? null, p_observation: observation.data ?? null, p_evaluator_id: evaluator.data ?? null, p_is_published: false })
  if (error) fail('/wushu/evaluations', error.message)
  revalidatePath('/wushu/evaluations')
  redirect('/wushu/evaluations?created=1')
}

export async function publishWushuEvaluation(formData: FormData) {
  const id = uuid.safeParse(formData.get('evaluationId'))
  if (!id.success) fail('/wushu/evaluations','Évaluation invalide.')
  const supabase = await createClient()
  const { error } = await supabase.rpc('set_wushu_evaluation_published', { p_evaluation_id: id.data, p_published: true })
  if (error) fail('/wushu/evaluations', error.message)
  revalidatePath('/wushu/evaluations')
  redirect('/wushu/evaluations?published=1')
}

const wushuClassAssessmentSchema = z.object({
  schoolYearId: uuid,
  periodId: uuid,
  groupId: uuid,
  skillArea: z.string().trim().min(1).max(160),
  teacherId: uuid,
  assessmentTypeId: uuid,
  evaluationDate: date,
  maxScore: z.coerce.number().finite().positive().max(999999.99),
})

export async function createWushuClassAssessment(formData: FormData) {
  const parsed = wushuClassAssessmentSchema.safeParse({
    schoolYearId: formData.get('schoolYearId'),
    periodId: formData.get('periodId'),
    groupId: formData.get('groupId'),
    skillArea: formData.get('skillArea'),
    teacherId: formData.get('teacherId'),
    assessmentTypeId: formData.get('assessmentTypeId'),
    evaluationDate: formData.get('evaluationDate'),
    maxScore: formData.get('maxScore'),
  })
  const base = '/wushu/evaluations/nouveau'
  if (!parsed.success) fail(base, 'Données d’évaluation Wushu invalides.')

  const supabase = await createClient()
  const { data, error } = await (supabase as any).rpc('create_wushu_class_assessment', {
    p_school_year_id: parsed.data.schoolYearId,
    p_period_id: parsed.data.periodId,
    p_group_id: parsed.data.groupId,
    p_skill_area: parsed.data.skillArea,
    p_teacher_id: parsed.data.teacherId,
    p_assessment_type_id: parsed.data.assessmentTypeId,
    p_evaluation_date: parsed.data.evaluationDate,
    p_max_score: parsed.data.maxScore,
  })
  if (error) fail(base, error.message)
  const assessmentId = uuid.safeParse(data)
  if (!assessmentId.success) fail(base, 'La création de l’évaluation Wushu n’a pas retourné de référence valide.')

  revalidatePath('/wushu')
  revalidatePath('/wushu/evaluations')
  redirect(`/wushu/evaluations/${assessmentId.data}/notes?created=1`)
}

export async function createWushuSubject(formData: FormData) {
  const parsed = z.object({
    name: z.string().trim().min(1).max(120),
    description: z.string().trim().max(1000).optional(),
  }).safeParse({
    name: formData.get('name'),
    description: formData.get('description') || undefined,
  })
  const base = '/wushu/matieres'
  if (!parsed.success) fail(base, 'Saisissez un nom de matière Wushu valide.')
  const supabase = await createClient()
  const { error } = await (supabase as any).rpc('create_wushu_subject', {
    p_name: parsed.data.name,
    p_description: parsed.data.description ?? null,
  })
  if (error) fail(base, error.message)
  revalidatePath('/wushu')
  revalidatePath('/wushu/matieres')
  revalidatePath('/wushu/evaluations/nouveau')
  redirect(`${base}?created=1`)
}

export async function setWushuSubjectActive(formData: FormData) {
  const parsed = z.object({
    subjectId: uuid,
    isActive: z.enum(['true', 'false']),
  }).safeParse({
    subjectId: formData.get('subjectId'),
    isActive: formData.get('isActive'),
  })
  const base = '/wushu/matieres'
  if (!parsed.success) fail(base, 'Matière Wushu invalide.')
  const supabase = await createClient()
  const { error } = await (supabase as any).rpc('set_wushu_subject_active', {
    p_subject_id: parsed.data.subjectId,
    p_is_active: parsed.data.isActive === 'true',
  })
  if (error) fail(base, error.message)
  revalidatePath('/wushu')
  revalidatePath('/wushu/matieres')
  revalidatePath('/wushu/affectations')
  revalidatePath('/wushu/evaluations/nouveau')
  redirect(`${base}?updated=1`)
}

export async function assignWushuSubjectTeacher(formData: FormData) {
  const parsed = z.object({ groupId: uuid, subjectId: uuid, teacherId: uuid }).safeParse({
    groupId: formData.get('groupId'),
    subjectId: formData.get('subjectId'),
    teacherId: formData.get('teacherId'),
  })
  const base = '/wushu/affectations'
  if (!parsed.success) fail(base, 'Sélectionnez un groupe, une matière et un coach valides.')
  const supabase = await createClient()
  const { error } = await (supabase as any).rpc('assign_wushu_group_subject_teacher', {
    p_group_id: parsed.data.groupId,
    p_subject_id: parsed.data.subjectId,
    p_teacher_id: parsed.data.teacherId,
  })
  if (error) fail(base, error.message)
  revalidatePath('/wushu')
  revalidatePath('/wushu/affectations')
  revalidatePath('/wushu/evaluations/nouveau')
  redirect(`${base}?assigned=1`)
}

export async function setWushuSubjectTeacherAssignmentActive(formData: FormData) {
  const parsed = z.object({
    assignmentId: uuid,
    isActive: z.enum(['true', 'false']),
  }).safeParse({
    assignmentId: formData.get('assignmentId'),
    isActive: formData.get('isActive'),
  })
  const base = '/wushu/affectations'
  if (!parsed.success) fail(base, 'Affectation Wushu invalide.')
  const supabase = await createClient()
  const { error } = await (supabase as any).rpc('set_wushu_group_subject_teacher_assignment_active', {
    p_assignment_id: parsed.data.assignmentId,
    p_is_active: parsed.data.isActive === 'true',
  })
  if (error) fail(base, error.message)
  revalidatePath('/wushu')
  revalidatePath('/wushu/affectations')
  revalidatePath('/wushu/evaluations/nouveau')
  redirect(`${base}?updated=1`)
}
export async function saveWushuClassAssessmentGrades(formData: FormData) {
  const assessmentId = uuid.safeParse(formData.get('assessmentId'))
  const notesPath = assessmentId.success
    ? `/wushu/evaluations/${assessmentId.data}/notes`
    : '/wushu/evaluations'
  if (!assessmentId.success) fail(notesPath, 'Évaluation Wushu invalide.')

  const grades: Array<{
    student_id: string
    score: number
    grade_awarded: string | null
    observation: string | null
  }> = []
  for (const [key, value] of formData.entries()) {
    const match = /^score_(.+)$/.exec(key)
    if (!match) continue
    const studentId = uuid.safeParse(match[1])
    if (!studentId.success) fail(notesPath, 'Élève invalide dans la liste des notes.')

    const raw = String(value).trim()
    if (!raw) continue
    const score = z.coerce.number().finite().min(0).max(999999.99).safeParse(raw)
    const grade = z.string().trim().max(120).optional().safeParse(formData.get(`grade_${studentId.data}`) || undefined)
    const observation = z.string().trim().max(2000).optional().safeParse(formData.get(`observation_${studentId.data}`) || undefined)
    if (!score.success || !grade.success || !observation.success) {
      fail(notesPath, 'Vérifiez les notes, grades et observations saisis.')
    }

    grades.push({
      student_id: studentId.data,
      score: score.data,
      grade_awarded: grade.data ?? null,
      observation: observation.data ?? null,
    })
  }
  if (!grades.length) fail(notesPath, 'Saisissez au moins une note avant l’enregistrement.')

  const supabase = await createClient()
  const { error } = await (supabase as any).rpc('save_wushu_class_assessment_grades', {
    p_assessment_id: assessmentId.data,
    p_grades: grades,
  })
  if (error) fail(notesPath, error.message)

  revalidatePath(notesPath)
  revalidatePath('/wushu/evaluations')
  revalidatePath('/wushu/bulletins')
  revalidatePath('/wushu')
  redirect(`${notesPath}?saved=1`)
}

export async function publishWushuClassAssessment(formData: FormData) {
  const assessmentId = uuid.safeParse(formData.get('assessmentId'))
  if (!assessmentId.success) fail('/wushu/evaluations', 'Évaluation Wushu invalide.')

  const supabase = await createClient()
  const { error } = await (supabase as any).rpc('publish_wushu_class_assessment', {
    p_assessment_id: assessmentId.data,
  })
  const notesPath = `/wushu/evaluations/${assessmentId.data}/notes`
  if (error) fail(notesPath, error.message)

  revalidatePath(notesPath)
  revalidatePath('/wushu/evaluations')
  revalidatePath('/wushu/bulletins')
  revalidatePath('/wushu')
  redirect(`${notesPath}?published=1`)
}

export async function createWushuCompetition(formData: FormData) {
  const name = z.string().trim().min(1).max(200).safeParse(formData.get('name'))
  const competitionDate = date.safeParse(formData.get('competitionDate'))
  const location = z.string().trim().max(200).optional().safeParse(formData.get('location') || undefined)
  const notes = z.string().trim().max(2000).optional().safeParse(formData.get('notes') || undefined)
  if (![name,competitionDate,location,notes].every(x => x.success)) fail('/wushu/competitions','Compétition invalide.')
  const supabase = await createClient()
  const { error } = await supabase.rpc('create_wushu_competition', { p_name: name.data, p_competition_date: competitionDate.data, p_location: location.data ?? null, p_notes: notes.data ?? null })
  if (error) fail('/wushu/competitions', error.message)
  revalidatePath('/wushu/competitions')
  redirect('/wushu/competitions?created=1')
}

export async function recordWushuCompetitionResult(formData: FormData) {
  const competitionId = uuid.safeParse(formData.get('competitionId'))
  const studentId = uuid.safeParse(formData.get('studentId'))
  const category = z.string().trim().max(160).optional().safeParse(formData.get('category') || undefined)
  const result = z.string().trim().max(200).optional().safeParse(formData.get('result') || undefined)
  const rank = num.int().min(1).optional().safeParse(formData.get('rank') || undefined)
  const medal = z.string().trim().max(80).optional().safeParse(formData.get('medal') || undefined)
  const observation = z.string().trim().max(1000).optional().safeParse(formData.get('observation') || undefined)
  if (![competitionId,studentId,category,result,rank,medal,observation].every(x => x.success)) fail('/wushu/competitions','Résultat invalide.')
  const supabase = await createClient()
  const { error } = await supabase.rpc('record_wushu_competition_result', { p_competition_id: competitionId.data, p_student_id: studentId.data, p_category: category.data ?? null, p_result: result.data ?? null, p_rank: rank.data ?? null, p_medal: medal.data ?? null, p_observation: observation.data ?? null })
  if (error) fail('/wushu/competitions', error.message)
  revalidatePath('/wushu/competitions')
  redirect('/wushu/competitions?result=1')
}

export async function publishWushuCompetition(formData: FormData) {
  const id = uuid.safeParse(formData.get('competitionId'))
  if (!id.success) fail('/wushu/competitions','Compétition invalide.')
  const supabase = await createClient()
  const { error } = await supabase.rpc('publish_wushu_competition', { p_competition_id: id.data, p_published: true })
  if (error) fail('/wushu/competitions', error.message)
  revalidatePath('/wushu/competitions')
  redirect('/wushu/competitions?published=1')
}
