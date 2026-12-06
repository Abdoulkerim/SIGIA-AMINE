import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import {
  publishArabicClassAssessment,
  saveArabicClassAssessmentGrades,
} from '../../../../tahfiz-arabe-actions'

type Grade = { score?: number | string | null; observation?: string | null }
type GradeStudent = {
  student_id: string
  students?: { student_number?: string | null; first_name?: string | null; last_name?: string | null } | null
  grade?: Grade | null
}

export default async function ArabicAssessmentGradesPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ created?: string; saved?: string; error?: string; published?: string }>
}) {
  const { id } = await params
  const query = await searchParams
  const supabase = await createClient()
  const { data, error } = await (supabase as any).rpc('get_arabic_class_assessment_grade_sheet', {
    p_assessment_id: id,
  })

  if (error || !data?.assessment) {
    return (
      <main className="page">
        <p className="error">Évaluation Arabe introuvable ou impossible à charger{error?.message ? ` : ${error.message}` : '.'}</p>
        <Link className="button button-secondary" href="/tahfiz-arabe/arabe">Retour à Arabe</Link>
      </main>
    )
  }

  const assessment = data.assessment
  const students: GradeStudent[] = Array.isArray(data.students) ? data.students : []
  const canEdit = !assessment.is_published && !assessment.academic_periods?.is_closed

  return (
    <main className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Saisie des notes — Arabe</h1>
          <p className="page-subtitle">
            {assessment.assessment_types?.name} · {assessment.subjects?.name} · {assessment.classes?.name}
            {' · '}{assessment.school_years?.name} · {assessment.academic_periods?.name}
            {' · '}{assessment.employees?.last_name} {assessment.employees?.first_name}
            {' · '}{assessment.evaluation_date} · barème {assessment.max_score}
          </p>
        </div>
        <Link className="button button-secondary" href="/tahfiz-arabe/arabe">Retour</Link>
      </div>
      {query.created ? <p className="success">Évaluation créée. Saisissez maintenant les notes.</p> : null}
      {query.saved ? <p className="success">Notes enregistrées.</p> : null}
      {query.published ? <p className="success">Évaluation publiée.</p> : null}
      {query.error ? <p className="error">{query.error}</p> : null}
      {!canEdit ? (
        <p className="error">
          {assessment.is_published ? 'Cette évaluation est publiée : les notes sont verrouillées.' : 'La période est clôturée : aucune modification n’est autorisée.'}
        </p>
      ) : null}

      <section className="card">
        <form action={saveArabicClassAssessmentGrades}>
          <input type="hidden" name="assessmentId" value={id} />
          <div className="table-wrap assessment-grade-list">
            <table>
              <thead>
                <tr><th>N°</th><th>Élève</th><th>Note / {assessment.max_score}</th><th>Observation</th></tr>
              </thead>
              <tbody>
                {students.map(row => (
                  <tr key={row.student_id}>
                    <td>{row.students?.student_number ?? '—'}</td>
                    <td className="assessment-grade-student">{row.students?.last_name} {row.students?.first_name}</td>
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
                        aria-label={`Observation pour ${row.students?.last_name ?? ''} ${row.students?.first_name ?? ''}`}
                        className="input"
                        name={`observation_${row.student_id}`}
                        defaultValue={row.grade?.observation ?? ''}
                        disabled={!canEdit}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!students.length ? <p className="empty">Aucun élève inscrit dans cette classe pour cette année.</p> : null}
          {students.length ? (
            <button className="button button-primary" style={{ marginTop: 16 }} type="submit" disabled={!canEdit}>Enregistrer les notes</button>
          ) : null}
        </form>
        {students.length && !assessment.is_published && Number(assessment.grade_count) > 0 ? (
          <form action={publishArabicClassAssessment} style={{ marginTop: 10 }}>
            <input type="hidden" name="assessmentId" value={id} />
            <button className="button button-secondary" type="submit" disabled={!canEdit}>Publier l’évaluation</button>
          </form>
        ) : null}
      </section>
    </main>
  )
}
