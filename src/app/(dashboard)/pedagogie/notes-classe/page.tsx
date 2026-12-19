import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { getCurrentUserContext } from '@/lib/auth/current-user'
import { ReportActions } from '@/components/reports/report-actions'

export default async function ClassGradesSummaryPage({ searchParams }: { searchParams: Promise<{ classId?: string; yearId?: string; periodId?: string }> }) {
  const context = await getCurrentUserContext()
  if (!context?.profile.school_id) return null
  const params = await searchParams
  const supabase = await createClient()
  const schoolId = context.profile.school_id
  const [{ data: years }, { data: classes }] = await Promise.all([
    supabase.from('school_years').select('id,name,is_current,start_date').eq('school_id', schoolId).order('start_date', { ascending: false }),
    supabase.from('classes').select('id,name,school_year_id').eq('school_id', schoolId).order('name'),
  ])
  const yearId = params.yearId ?? years?.find((item) => item.is_current)?.id ?? years?.[0]?.id ?? ''
  const availableClasses = (classes ?? []).filter((item) => item.school_year_id === yearId)
  const classId = availableClasses.some((item) => item.id === params.classId) ? params.classId! : ''
  const { data: periods } = yearId ? await supabase.from('academic_periods').select('id,name,sequence_no').eq('school_year_id', yearId).order('sequence_no') : { data: [] }
  const periodId = (periods ?? []).some((item) => item.id === params.periodId) ? params.periodId! : ''

  let assessments: any[] = []
  let loadError = ''
  if (classId && periodId) {
    const result = await supabase.from('assessments').select('id,title,assessment_date,max_score,coefficient,subjects(name),grades(score,normalized_score,coefficient,students(first_name,last_name,student_number))').eq('school_id', schoolId).eq('class_id', classId).eq('school_year_id', yearId).eq('period_id', periodId).eq('is_published', true).order('assessment_date')
    assessments = result.data ?? []
    loadError = result.error?.message ?? ''
  }

  const grouped = new Map<string, { student: string; number: string; subject: string; grades: string[]; weighted: number; coefficients: number }>()
  for (const assessment of assessments) {
    const subject = assessment.subjects?.name ?? 'Matière'
    for (const grade of assessment.grades ?? []) {
      const student = grade.students
      if (!student) continue
      const name = `${student.last_name ?? ''} ${student.first_name ?? ''}`.trim()
      const key = `${name}|${student.student_number ?? ''}|${subject}`
      const row: {
              student: string
              number: string
              subject: string
              grades: string[]
              weighted: number
              coefficients: number
            } = grouped.get(key) ?? {
              student: name,
              number: student.student_number ?? '',
              subject,
              grades: [],
              weighted: 0,
              coefficients: 0
          }
      const score = Number(grade.score)
      const max = Number(assessment.max_score)
      const coefficient = Number(grade.coefficient ?? assessment.coefficient ?? 1)
      row.grades.push(`${assessment.title} (${assessment.assessment_date}) : ${score}/${max}`)
      if (Number.isFinite(score) && max > 0 && coefficient > 0) {
        row.weighted += (score / max * 20) * coefficient
        row.coefficients += coefficient
      }
      grouped.set(key, row)
    }
  }
  const rows = [...grouped.values()].sort((a, b) => a.student.localeCompare(b.student) || a.subject.localeCompare(b.subject)).map((row) => [row.student, row.number, row.subject, row.grades.join(' · '), row.coefficients ? (row.weighted / row.coefficients).toFixed(2) : '—'])
  const className = availableClasses.find((item) => item.id === classId)?.name ?? ''
  const yearName = years?.find((item) => item.id === yearId)?.name ?? ''
  const periodName = periods?.find((item) => item.id === periodId)?.name ?? ''

  return <main className="page">
    <div className="page-header"><div><h1 className="page-title">Résumé des notes par classe</h1><p className="page-subtitle">Notes publiées regroupées par élève et par matière.</p></div><Link className="button button-secondary" href="/pedagogie">Retour à la pédagogie</Link></div>
    <section className="card" style={{ marginBottom: 16 }}><form method="get" className="grid grid-3">
      <label className="field"><span className="label">Année scolaire</span><select className="select" name="yearId" defaultValue={yearId}><option value="">Choisir</option>{(years ?? []).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
      <label className="field"><span className="label">Classe</span><select className="select" name="classId" defaultValue={classId} required><option value="">Choisir une classe</option>{availableClasses.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
      <label className="field"><span className="label">Période</span><select className="select" name="periodId" defaultValue={periodId} required><option value="">Choisir une période</option>{(periods ?? []).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
      <button className="button button-secondary" type="submit">Afficher le résumé</button>
    </form></section>
    {loadError ? <p className="error">Impossible de charger les notes : {loadError}</p> : null}
    {classId && periodId ? <><ReportActions title={`Résumé des notes — ${className} — ${periodName} — ${yearName}`} fileName={`resume-notes-${className}`} headers={['Élève', 'Matricule', 'Matière', 'Notes des évaluations', 'Moyenne / 20']} rows={rows} />{!rows.length && !loadError ? <p className="empty">Aucune note publiée pour cette classe et cette période.</p> : null}</> : <p className="empty">Choisissez une année, une classe et une période pour afficher le résumé.</p>}
  </main>
}
