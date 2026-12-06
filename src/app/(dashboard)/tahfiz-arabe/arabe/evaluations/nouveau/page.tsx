import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { getCurrentUserContext } from '@/lib/auth/current-user'
import { createArabicClassAssessment } from '../../../tahfiz-arabe-actions'
import { ArabicAssessmentFields } from './assessment-fields'

type FormOptions = {
  years: Array<{ id: string; name: string; is_current: boolean }>
  periods: Array<{ id: string; name: string; school_year_id: string; is_closed: boolean }>
  classes: Array<{ id: string; name: string; code: string; school_year_id: string }>
  subjects: Array<{ id: string; name: string; code: string }>
  teachers: Array<{ id: string; first_name: string; last_name: string; employee_number: string }>
  types: Array<{ id: string; name: string }>
  assignments: Array<{ school_year_id: string; class_id: string; subject_id: string; teacher_id: string }>
}

export default async function NewArabicAssessmentPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>
}) {
  const context = await getCurrentUserContext()
  if (!context?.profile.school_id) return null

  const query = await searchParams
  const supabase = await createClient()
  const { data, error } = await (supabase as any).rpc('get_arabic_class_assessment_form_options')
  const options = (data ?? {}) as FormOptions
  const years = Array.isArray(options.years) ? options.years : []
  const currentYear = years.find(year => year.is_current) ?? years[0]
  const loadError = error?.message
  const listsAreEmpty = !years.length || !options.types?.length

  return (
    <main className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Nouvelle évaluation Arabe</h1>
          <p className="page-subtitle">Choisissez la classe et la matière pour créer l’évaluation et saisir les notes des élèves inscrits.</p>
        </div>
        <Link className="button button-secondary" href="/tahfiz-arabe/arabe">Retour</Link>
      </div>
      {query.error ? <p className="error">{query.error}</p> : null}
      {loadError ? <p className="error">Impossible de charger les choix de l’évaluation Arabe : {loadError}</p> : null}
      {!loadError && listsAreEmpty ? <p className="error">Aucune année scolaire ou aucun type d’évaluation n’est configuré.</p> : null}
      {!loadError && !listsAreEmpty ? (
        <section className="card">
          <form action={createArabicClassAssessment}>
            <div className="grid grid-2">
              <ArabicAssessmentFields
                years={years}
                periods={Array.isArray(options.periods) ? options.periods : []}
                classes={Array.isArray(options.classes) ? options.classes : []}
                subjects={Array.isArray(options.subjects) ? options.subjects : []}
                teachers={Array.isArray(options.teachers) ? options.teachers : []}
                assignments={Array.isArray(options.assignments) ? options.assignments : []}
                initialYearId={currentYear?.id ?? ''}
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
                <input className="input" type="date" name="date" required />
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
