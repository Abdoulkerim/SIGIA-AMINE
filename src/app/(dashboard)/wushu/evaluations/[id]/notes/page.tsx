import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import {
  publishWushuClassAssessment,
  saveWushuClassAssessmentGrades,
} from '../../../wushu-actions'

type Grade = {
  score?: number | string | null
  grade_awarded?: string | null
  observation?: string | null
}
type GradeStudent = {
  id: string
  student_id: string
  students?: {
    student_number?: string | null
    first_name?: string | null
    last_name?: string | null
  } | null
  grade?: Grade | null
}

export default async function WushuAssessmentGradesPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ created?: string; saved?: string; error?: string; published?: string }>
}) {
  const { id } = await params
  const query = await searchParams
  const supabase = await createClient()
  const { data, error } = await (supabase as any).rpc('get_wushu_class_assessment_grade_sheet', {
    p_assessment_id: id,
  })

  if (error || !data?.assessment) {
    return (
      <main className="page">
        <p className="error">
          Évaluation Wushu introuvable ou impossible à charger{error?.message ? ` : ${error.message}` : '.'}
        </p>
        <Link className="button button-secondary" href="/wushu/evaluations">Retour aux évaluations Wushu</Link>
      </main>
    )
  }

  const assessment = data.assessment
  const students: GradeStudent[] = Array.isArray(data.students) ? data.students : []
  const canEdit = assessment.can_manage === true
    && !assessment.is_published
    && !assessment.academic_periods?.is_closed
  const canPublish = assessment.can_publish === true
  const gradeCount = Number(assessment.grade_count) || 0

  return (
    <main className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Saisie des notes — Wushu</h1>
          <p className="page-subtitle">
            {assessment.assessment_types?.name} · {assessment.skill_area} · {assessment.wushu_groups?.name}
            {' · '}{assessment.school_years?.name} · {assessment.academic_periods?.name}
            {' · '}{assessment.employees?.last_name} {assessment.employees?.first_name}
            {' · '}{assessment.evaluation_date} · barème {assessment.max_score}
          </p>
        </div>
        <Link className="button button-secondary" href="/wushu/evaluations">Retour</Link>
      </div>
      {query.created ? <p className="success">Évaluation créée. Saisissez maintenant les notes.</p> : null}
      {query.saved ? <p className="success">Notes enregistrées.</p> : null}
      {query.published ? <p className="success">Évaluation publiée.</p> : null}
      {query.error ? <p className="error">{query.error}</p> : null}
      {!canEdit ? (
        <p className="error">
          {!assessment.can_manage
            ? 'Consultation seule : vous ne pouvez pas modifier cette évaluation.'
            : assessment.is_published
              ? 'Cette évaluation est publiée : les notes sont verrouillées.'
              : 'La période est clôturée : aucune modification n’est autorisée.'}
        </p>
      ) : null}

      <section className="card">
        <form action={saveWushuClassAssessmentGrades}>
          <input type="hidden" name="assessmentId" value={id} />
          <div className="table-wrap assessment-grade-list">
            <table>
              <thead>
                <tr>
                  <th>N°</th>
                  <th>Élève</th>
                  <th>Note / {assessment.max_score}</th>
                  <th>Grade attribué</th>
                  <th>Observation</th>
                </tr>
              </thead>
              <tbody>
                {students.map(row => (
                  <tr key={row.id}>
                    <td>{row.students?.student_number ?? '—'}</td>
                    <td className="assessment-grade-student">
                      {row.students?.last_name} {row.students?.first_name}
                    </td>
                    <td>
                      <input
                        aria-label={`Note de ${row.students?.last_name ?? ''} ${row.students?.first_name ?? ''}`}
                        className="input"
                        type="number"
                        step="0.01"
                        min="0"
                        max={assessment.max_score}
                        name={`score_${row.student_id}`}
                        defaultValue={row.grade?.score ?? ''}
                        disabled={!canEdit}
                      />
                    </td>
                    <td>
                      <input
                        aria-label={`Grade attribué à ${row.students?.last_name ?? ''} ${row.students?.first_name ?? ''}`}
                        className="input"
                        name={`grade_${row.student_id}`}
                        maxLength={120}
                        defaultValue={row.grade?.grade_awarded ?? ''}
                        disabled={!canEdit}
                      />
                    </td>
                    <td>
                      <input
                        aria-label={`Observation pour ${row.students?.last_name ?? ''} ${row.students?.first_name ?? ''}`}
                        className="input"
                        name={`observation_${row.student_id}`}
                        maxLength={2000}
                        defaultValue={row.grade?.observation ?? ''}
                        disabled={!canEdit}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!students.length ? <p className="empty">Aucun élève inscrit dans ce groupe pour cette évaluation.</p> : null}
          {students.length ? (
            <button className="button button-primary" style={{ marginTop: 16 }} type="submit" disabled={!canEdit}>
              Enregistrer les notes
            </button>
          ) : null}
        </form>
        {canPublish && !assessment.is_published && gradeCount > 0 ? (
          <form action={publishWushuClassAssessment} style={{ marginTop: 10 }}>
            <input type="hidden" name="assessmentId" value={id} />
            <button
              className="button button-secondary"
              type="submit"
              disabled={assessment.academic_periods?.is_closed}
            >
              Publier l’évaluation
            </button>
          </form>
        ) : null}
      </section>
    </main>
  )
}
