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
  const { data, error } = await (supabase as any).rpc('get_wushu_class_assessment_form_options')
  const options = (data ?? {}) as FormOptions
  const years = Array.isArray(options.years) ? options.years : []
  const groups = Array.isArray(options.groups) ? options.groups : []
  const loadError = error?.message
  const noOptions = !years.length || !options.types?.length
  const groupsWithoutCoach = groups.filter(group => !group.teacher_id)

  return (
    <main className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Nouvelle évaluation Wushu</h1>
          <p className="page-subtitle">
            Choisissez un groupe, un domaine technique et son coach pour créer l’évaluation et saisir les notes des élèves.
          </p>
        </div>
        <Link className="button button-secondary" href="/wushu/evaluations">Retour</Link>
      </div>
      {query.error ? <p className="error">{query.error}</p> : null}
      {loadError ? <p className="error">Impossible de charger les choix de l’évaluation Wushu : {loadError}</p> : null}
      {!loadError && noOptions ? <p className="error">Aucune année scolaire ou aucun type d’évaluation n’est configuré.</p> : null}
      {!loadError && groupsWithoutCoach.length ? (
        <p className="page-subtitle">
          Les groupes sans coach affecté ne peuvent pas encore recevoir d’évaluation.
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
