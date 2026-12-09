import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { createArabicSubject, setArabicSubjectActive } from '../../tahfiz-arabe-actions'

type Subject = {
  id: string
  code: string
  name: string
  weekly_hours: number | null
  description: string | null
  is_active: boolean
}

export default async function ArabicSubjectsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; created?: string; updated?: string }>
}) {
  const [params, supabase] = await Promise.all([searchParams, createClient()])
  const { data, error } = await (supabase as any).rpc('get_arabic_level_assessment_form_options')
  const options = (data ?? {}) as { subjects?: Subject[] }
  const subjects = Array.isArray(options.subjects) ? options.subjects : []

  return (
    <main className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Matières Arabe</h1>
          <p className="page-subtitle">Créer et consulter les matières du catalogue Arabe de l’établissement.</p>
        </div>
        <Link className="button button-secondary" href="/tahfiz-arabe/arabe">Retour à Arabe</Link>
      </div>
      {params.error ? <p className="error">{params.error}</p> : null}
      {error ? <p className="error">Impossible de charger le catalogue Arabe : {error.message}</p> : null}
      {params.created ? <p className="success">Matière Arabe créée.</p> : null}
      {params.updated ? <p className="success">Matière mise à jour.</p> : null}

      <section className="card">
        <h2>Créer une matière</h2>
        <form action={createArabicSubject} className="grid grid-2">
          <label className="field">
            <span className="label">Code *</span>
            <input className="input" name="code" required maxLength={50} placeholder="Ex. AR-LECTURE" />
          </label>
          <label className="field">
            <span className="label">Nom *</span>
            <input className="input" name="name" required maxLength={120} placeholder="Ex. Lecture arabe" />
          </label>
          <label className="field">
            <span className="label">Volume horaire hebdomadaire</span>
            <input className="input" name="weeklyHours" type="number" min="0.01" step="0.25" />
          </label>
          <label className="field">
            <span className="label">Description</span>
            <textarea className="input" name="description" rows={3} maxLength={1000} />
          </label>
          <div><button className="button button-primary" type="submit">Créer la matière Arabe</button></div>
        </form>
      </section>

      <section className="card" style={{ marginTop: 16 }}>
        <h2>Catalogue Arabe</h2>
        {subjects.length ? (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Code</th><th>Matière</th><th>Volume horaire</th><th>État</th><th></th></tr></thead>
              <tbody>
                {subjects.map(subject => (
                  <tr key={subject.id}>
                    <td>{subject.code}</td>
                    <td>{subject.name}</td>
                    <td>{subject.weekly_hours ?? '—'}</td>
                    <td>{subject.is_active ? 'Active' : 'Inactive'}</td>
                    <td><form action={setArabicSubjectActive}>
                      <input type="hidden" name="subjectId" value={subject.id} />
                      <input type="hidden" name="isActive" value={subject.is_active ? 'false' : 'true'} />
                      <button className="button button-secondary" type="submit">{subject.is_active ? 'Désactiver' : 'Réactiver'}</button>
                    </form></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="empty">Aucune matière Arabe n’est encore configurée.</p>}
      </section>
    </main>
  )
}
