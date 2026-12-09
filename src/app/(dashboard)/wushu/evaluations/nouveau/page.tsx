import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { getCurrentUserContext } from '@/lib/auth/current-user'
import { createWushuClassAssessment } from '../../wushu-actions'
import { WushuAssessmentFields } from './assessment-fields'

type FormOptions = {
  years: Array<{ id: string; name: string; is_current: boolean }>
  periods: Array<{
    id: string
    name: string
    school_year_id: string
    start_date: string
    end_date: string
    is_closed: boolean
  }>
  groups: Array<{
    id: string
    name: string
    level: string | null
    teacher_id: string | null
    teacher_first_name: string | null
    teacher_last_name: string | null
  }>
  types: Array<{ id: string; name: string }>
}

export default async function NewWushuAssessmentPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>
}) {
  const context = await getCurrentUserContext()
  if (!context?.profile.school_id) return null

  const query = await searchParams
  const supabase = await createClient()
  const [
    { data, error },
    { data: subjectsData, error: subjectsError },
    { data: assignmentsData, error: assignmentsError },
  ] = await Promise.all([
    (supabase as any).rpc('get_wushu_class_assessment_form_options'),
    (supabase as any).from('wushu_subjects').select('id,name').eq('school_id', context.profile.school_id).eq('is_active', true).order('name'),
    (supabase as any).from('wushu_group_subject_teacher_assignments')
      .select('group_id,subject_id,teacher_id,employees!inner(first_name,last_name)')
      .eq('school_id', context.profile.school_id)
      .eq('is_active', true),
  ])
  const options = (data ?? {}) as FormOptions
  const years = Array.isArray(options.years) ? options.years : []
  const groups = Array.isArray(options.groups) ? options.groups : []
  const subjects = Array.isArray(subjectsData) ? subjectsData : []
  const assignments = Array.isArray(assignmentsData) ? assignmentsData.map((item: any) => ({
    group_id: item.group_id,
    subject_id: item.subject_id,
    teacher_id: item.teacher_id,
    first_name: item.employees?.first_name ?? '',
    last_name: item.employees?.last_name ?? '',
  })) : []
  const loadError = error?.message ?? subjectsError?.message ?? assignmentsError?.message
  const noOptions = !years.length || !options.types?.length

  return (
    <main className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Nouvelle évaluation Wushu</h1>
          <p className="page-subtitle">
            Le groupe Wushu représente la classe, le domaine technique la matière et le coach affecté l’enseignant responsable.
          </p>
        </div>
        <Link className="button button-secondary" href="/wushu/evaluations">Retour</Link>
      </div>
      {query.error ? <p className="error">{query.error}</p> : null}
      {loadError ? <p className="error">Impossible de charger les choix de l’évaluation Wushu : {loadError}</p> : null}
      {!loadError && noOptions ? <p className="error">Aucune année scolaire ou aucun type d’évaluation n’est configuré.</p> : null}
      {!loadError && (!subjects.length || !assignments.length) ? (
        <p className="page-subtitle">
          Configurez les matières et les affectations avant de créer une évaluation.{' '}
          <Link href="/wushu/matieres">Gérer les matières</Link> ·{' '}
          <Link href="/wushu/affectations">Affecter les enseignants</Link>
        </p>
      ) : null}
      {!loadError && !noOptions ? (
        <section className="card">
          <form action={createWushuClassAssessment}>
            <div className="grid grid-2">
              <WushuAssessmentFields
                years={years}
                periods={Array.isArray(options.periods) ? options.periods : []}
                groups={groups}
                subjects={subjects}
                assignments={assignments}
                initialYearId={years.find(year => year.is_current)?.id ?? years[0]?.id ?? ''}
              />
              <label className="field">
                <span className="label">Type d’évaluation</span>
                <select className="select" name="assessmentTypeId" required defaultValue="">
                  <option value="">Choisir le type</option>
                  {(options.types ?? []).map(type => <option key={type.id} value={type.id}>{type.name}</option>)}
                </select>
              </label>
              <label className="field">
                <span className="label">Date</span>
                <input className="input" type="date" name="evaluationDate" required />
              </label>
              <label className="field">
                <span className="label">Barème maximum</span>
                <input className="input" type="number" step="0.01" min="0.01" name="maxScore" defaultValue="20" required />
              </label>
            </div>
            <button className="button button-primary" type="submit">Créer l’évaluation</button>
          </form>
        </section>
      ) : null}
    </main>
  )
}
