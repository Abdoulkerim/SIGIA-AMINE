import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { createWushuEvaluation, publishWushuEvaluation } from '../wushu-actions'
import { StudentFilterSelect } from '@/components/students/student-filter-select'
import { getCurrentUserContext } from '@/lib/auth/current-user'
import { getCurrentClassFilters } from '@/lib/students/current-class-filters'

type WushuClassAssessment = {
  id: string
  evaluation_date: string
  max_score: number
  skill_area: string
  is_published: boolean
  grade_count: number
  school_years?: { name?: string }
  academic_periods?: { name?: string }
  wushu_groups?: { name?: string; level?: string | null }
  employees?: { first_name?: string; last_name?: string }
  assessment_types?: { name?: string }
}
type WushuEvaluation = {
  id: string
  student_id: string
  evaluation_date: string
  evaluation_type: string
  score: number | null
  max_score: number | null
  grade_awarded: string | null
  observation: string | null
  is_published: boolean
}

export default async function WushuEvaluationsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; created?: string; published?: string }>
}) {
  const [query, context, supabase] = await Promise.all([
    searchParams,
    getCurrentUserContext(),
    createClient(),
  ])
  const schoolId = context?.profile.school_id
  const { classes, enrollments } = schoolId
    ? await getCurrentClassFilters(supabase, schoolId)
    : { classes: [], enrollments: [] }
  const db = supabase as any
  const [
    { data: students },
    { data: profiles },
    { data: evaluations },
    { data: employees },
    { data: classAssessmentData, error: classAssessmentsError },
  ] = await Promise.all([
    supabase.from('students').select('id,first_name,last_name,student_number')
      .eq('school_id', schoolId ?? '').eq('status', 'active').order('last_name').limit(1000),
    supabase.from('student_wushu').select('student_id')
      .eq('school_id', schoolId ?? '').in('status', ['active', 'completed']),
    db.from('wushu_evaluations')
      .select('id,student_id,evaluation_date,evaluation_type,score,max_score,grade_awarded,skill_area,observation,is_published')
      .is('class_assessment_id', null).order('evaluation_date', { ascending: false }).limit(300),
    supabase.from('employees').select('id,first_name,last_name')
      .eq('status', 'active').order('last_name').limit(200),
    db.rpc('get_wushu_class_assessments'),
  ])
  const wushuStudentIds = new Set((profiles ?? []).map(profile => profile.student_id))
  const wushuStudents = (students ?? []).filter(student => wushuStudentIds.has(student.id))
  const classAssessments: WushuClassAssessment[] = Array.isArray(classAssessmentData)
    ? classAssessmentData
    : []
  const individualEvaluations: WushuEvaluation[] = evaluations ?? []

  return (
    <main className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Évaluations / Grades Wushu</h1>
          <p className="page-subtitle">Évaluations par groupe, notes, grades et observations.</p>
        </div>
        <Link className="button button-primary" href="/wushu/evaluations/nouveau">
          Nouvelle évaluation de groupe
        </Link>
      </div>
      {query.error ? <p className="error">{query.error}</p> : null}
      {query.created ? <p className="success">Évaluation enregistrée.</p> : null}
      {query.published ? <p className="success">Évaluation publiée.</p> : null}

      <section className="card">
        <div className="page-header">
          <div>
            <h2>Évaluations par groupe</h2>
            <p className="page-subtitle">Ouvrez une évaluation pour saisir les notes de tous les élèves du groupe.</p>
          </div>
          <Link className="button button-secondary" href="/wushu/evaluations/nouveau">Créer une évaluation</Link>
        </div>
        {classAssessmentsError ? (
          <p className="error">Impossible de charger les évaluations de groupe Wushu : {classAssessmentsError.message}</p>
        ) : classAssessments.length ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Année / Période</th>
                  <th>Groupe</th>
                  <th>Domaine technique</th>
                  <th>Type</th>
                  <th>Coach</th>
                  <th>Notes</th>
                  <th>Statut</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {classAssessments.map(assessment => (
                  <tr key={assessment.id}>
                    <td>{assessment.evaluation_date}</td>
                    <td>{assessment.school_years?.name} · {assessment.academic_periods?.name}</td>
                    <td>{assessment.wushu_groups?.name}</td>
                    <td>{assessment.skill_area}</td>
                    <td>{assessment.assessment_types?.name}</td>
                    <td>{assessment.employees?.last_name} {assessment.employees?.first_name}</td>
                    <td>{assessment.grade_count ?? 0}</td>
                    <td><span className="badge">{assessment.is_published ? 'Publié' : 'Brouillon'}</span></td>
                    <td>
                      <Link
                        className="button button-secondary"
                        href={`/wushu/evaluations/${assessment.id}/notes`}
                      >
                        {assessment.is_published ? 'Consulter' : 'Saisir les notes'}
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="empty">Aucune évaluation de groupe enregistrée.</p>
        )}
      </section>

      <details className="card" style={{ marginTop: 16 }}>
        <summary>Saisie individuelle et évaluations existantes</summary>
        <form action={createWushuEvaluation} className="grid grid-4" style={{ marginTop: 16 }}>
          <StudentFilterSelect students={wushuStudents as any[]} classes={classes} enrollments={enrollments} />
          <div className="field">
            <label className="label">Date *</label>
            <input className="input" type="date" name="evaluationDate" required />
          </div>
          <div className="field">
            <label className="label">Type *</label>
            <input className="input" name="evaluationType" placeholder="Examen / passage de grade…" required />
          </div>
          <div className="field">
            <label className="label">Domaine technique</label>
            <input className="input" name="skillArea" />
          </div>
          <div className="field">
            <label className="label">Score</label>
            <input className="input" type="number" step="0.01" name="score" />
          </div>
          <div className="field">
            <label className="label">Barème max</label>
            <input className="input" type="number" step="0.01" name="maxScore" />
          </div>
          <div className="field">
            <label className="label">Grade attribué</label>
            <input className="input" name="gradeAwarded" placeholder="Paramétrable" />
          </div>
          <div className="field">
            <label className="label">Évaluateur</label>
            <select className="select" name="evaluatorId">
              <option value="">—</option>
              {employees?.map(employee => (
                <option key={employee.id} value={employee.id}>
                  {employee.last_name} {employee.first_name}
                </option>
              ))}
            </select>
          </div>
          <div className="field" style={{ gridColumn: 'span 2' }}>
            <label className="label">Observation</label>
            <input className="input" name="observation" />
          </div>
          <div><button className="button button-primary" type="submit">Enregistrer</button></div>
        </form>

        <h2 style={{ marginTop: 24 }}>Historique individuel</h2>
        {individualEvaluations.length ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Élève</th>
                  <th>Type</th>
                  <th>Score</th>
                  <th>Grade</th>
                  <th>Publication</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {individualEvaluations.map(evaluation => {
                  const student = students?.find(item => item.id === evaluation.student_id)
                  return (
                    <tr key={evaluation.id}>
                      <td>{evaluation.evaluation_date}</td>
                      <td>{student ? `${student.last_name} ${student.first_name}` : '—'}</td>
                      <td>{evaluation.evaluation_type}</td>
                      <td>
                        {evaluation.score == null
                          ? '—'
                          : `${evaluation.score}${evaluation.max_score ? ` / ${evaluation.max_score}` : ''}`}
                      </td>
                      <td>{evaluation.grade_awarded || '—'}</td>
                      <td><span className="badge">{evaluation.is_published ? 'Publié' : 'Brouillon'}</span></td>
                      <td>
                        {!evaluation.is_published ? (
                          <form action={publishWushuEvaluation}>
                            <input type="hidden" name="evaluationId" value={evaluation.id} />
                            <button className="button button-secondary" type="submit">Publier</button>
                          </form>
                        ) : '—'}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        ) : <p className="empty">Aucune évaluation individuelle.</p>}
      </details>
    </main>
  )
}
