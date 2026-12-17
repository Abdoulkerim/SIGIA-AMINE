import Link from 'next/link'
import { Fragment } from 'react'
import { createClient } from '@/lib/supabase/server'
import { getCurrentUserContext } from '@/lib/auth/current-user'
import { publishAssessment, reopenAssessmentForCorrection } from '../pedagogie-actions'
import { ReportActions } from '@/components/reports/report-actions'
import { DeleteAssessmentForm } from './delete-assessment-form'

export default async function AssessmentsPage({ searchParams }: { searchParams: Promise<{ error?: string; published?: string; reopened?: string; updated?: string; deleted?: string }> }) {
  const context = await getCurrentUserContext()
  if (!context?.profile.school_id) return null
  const params = await searchParams
  const supabase = await createClient()
  const isTeacher = context.roles.some((role) => role.code === 'teacher')
  let assessments: any[] = []
  let error: { message: string } | null = null
  let teacherProfileMissing = false
  if (isTeacher) {
    const [result, teacherResult] = await Promise.all([
      supabase.rpc('get_teacher_assessments_for_grading'),
      supabase.from('employees').select('id').eq('school_id', context.profile.school_id).eq('user_id', context.profile.id).eq('status', 'active').maybeSingle(),
    ])
    assessments = Array.isArray(result.data) ? result.data as any[] : []
    error = result.error ?? teacherResult.error
    teacherProfileMissing = !teacherResult.data && !teacherResult.error
  } else {
    const result = await supabase
      .from('assessments')
      .select('id,title,assessment_date,max_score,is_published,school_years(name),academic_periods(name),classes(id,name,code),subjects(name,code),employees(first_name,last_name),assessment_types(name)')
      .eq('school_id', context.profile.school_id)
      .order('assessment_date', { ascending: false })
    assessments = result.data ?? []
    error = result.error
  }
  const groupedAssessments = Object.values(
    (assessments ?? []).reduce((groups: Record<string, { label: string; items: any[] }>, assessment: any) => {
      const label = assessment.classes?.name ?? 'Classe non définie'
      const key = assessment.classes?.id ?? `${label}:${assessment.classes?.code ?? ''}`
      groups[key] ??= { label, items: [] }
      groups[key].items.push(assessment)
      return groups
    }, {}),
  ).sort((a, b) => a.label.localeCompare(b.label, 'fr'))
  return (
    <main className="page">
      <div className="page-header"><div><h1 className="page-title">Évaluations</h1><p className="page-subtitle">Création, saisie des notes et publication des évaluations.</p></div><Link className="button button-primary" href="/pedagogie/evaluations/nouveau">+ Nouvelle évaluation</Link></div>
      {params.published ? <p className="success">Évaluation publiée.</p> : null}{params.reopened ? <p className="success">Évaluation rouverte : vous pouvez corriger les notes puis la republier.</p> : null}{params.error ? <p className="error">{params.error}</p> : null}{error ? <p className="error">{error.message}</p> : null}
      {isTeacher && teacherProfileMissing ? <p className="error">Votre compte n’est pas relié à un profil enseignant. Demandez à l’administrateur de faire cette association pour afficher vos évaluations et saisir les notes.</p> : null}
      {params.updated ? <p className="success">Évaluation modifiée.</p> : null}{params.deleted ? <p className="success">Évaluation supprimée avec ses notes.</p> : null}
      <ReportActions title="Liste des évaluations" fileName="liste-evaluations" headers={['Date', 'Évaluation', 'Classe', 'Matière', 'Enseignant', 'Période', 'Barème', 'Statut']} rows={(assessments ?? []).map((a: any) => [a.assessment_date, a.title, a.classes?.name, a.subjects?.name, a.employees ? `${a.employees.last_name} ${a.employees.first_name}` : '—', a.academic_periods?.name, a.max_score, a.is_published ? 'Publiée' : 'Brouillon'])} />
      <section className="card"><div className="table-wrap"><table><thead><tr><th>Date</th><th>Évaluation</th><th>Classe</th><th>Matière</th><th>Enseignant</th><th>Période</th><th>Barème</th><th>Statut</th><th></th></tr></thead><tbody>
        {groupedAssessments.map((group) => <Fragment key={`group-${group.items[0]?.id ?? group.label}`}>
          <tr><th colSpan={9} scope="rowgroup" style={{textAlign:'left',background:'var(--surface-muted, #f8fafc)'}}>{group.label} <span style={{fontWeight:400,color:'var(--muted)'}}>({group.items.length} évaluation{group.items.length > 1 ? 's' : ''})</span></th></tr>
          {group.items.map((a: any) => <tr key={a.id}><td>{a.assessment_date}</td><td>{a.title}<div style={{fontSize:12,color:'var(--muted)'}}>{a.assessment_types?.name ?? 'Type non défini'}</div></td><td>{a.classes?.name ?? '—'}</td><td>{a.subjects?.name ?? '—'}</td><td>{a.employees ? `${a.employees.last_name} ${a.employees.first_name}` : '—'}</td><td>{a.academic_periods?.name ?? '—'}</td><td>{a.max_score}</td><td><span className="badge">{a.is_published ? 'Publiée' : 'Brouillon'}</span></td><td style={{display:'flex',gap:8}}><Link className="button button-secondary" href={`/pedagogie/evaluations/${a.id}/notes`}>Saisir les notes</Link>{!isTeacher ? <><Link className="button button-secondary" href={`/pedagogie/evaluations/${a.id}/modifier`}>Modifier</Link><DeleteAssessmentForm id={a.id} title={a.title} />{!a.is_published ? <form action={publishAssessment}><input type="hidden" name="id" value={a.id} /><button className="button button-primary" type="submit">Publier</button></form> : <form action={reopenAssessmentForCorrection}><input type="hidden" name="id" value={a.id} /><button className="button button-secondary" type="submit">Réouvrir pour correction</button></form>}</> : null}</td></tr>)}
        </Fragment>)}
      </tbody></table></div>{!assessments?.length ? <p className="empty">{isTeacher && !teacherProfileMissing ? 'Aucune évaluation ne vous est affectée pour le moment.' : 'Aucune évaluation.'}</p> : null}</section>
    </main>
  )
}
