import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import {
  createArabicSubject,
  deleteArabicSubject,
  setArabicSubjectActive,
  updateArabicSubject,
} from '../../tahfiz-arabe-actions'

type Subject = {
  id: string
  code: string
  name: string
  name_fr: string | null
  name_ar: string | null
  weekly_hours: number | null
  description: string | null
  is_active: boolean
}

export default async function ArabicSubjectsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; created?: string; updated?: string; deleted?: string }>
}) {
  const [params, supabase] = await Promise.all([searchParams, createClient()])
  const { data, error } = await (supabase as any).rpc('get_arabic_subject_catalog')
  const subjects = (Array.isArray(data) ? data : []) as Subject[]

  return (
    <main className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Matières Arabe</h1>
          <p className="page-subtitle">Créer, modifier et consulter les matières du catalogue Arabe de l’établissement.</p>
        </div>
        <Link className="button button-secondary" href="/tahfiz-arabe/arabe">Retour à Arabe</Link>
      </div>
      {params.error ? <p className="error">{params.error}</p> : null}
      {error ? <p className="error">Impossible de charger le catalogue Arabe : {error.message}</p> : null}
      {params.created ? <p className="success">Matière Arabe créée.</p> : null}
      {params.updated ? <p className="success">Matière mise à jour.</p> : null}
      {params.deleted ? <p className="success">Matière Arabe supprimée.</p> : null}

      <section className="card">
        <h2>Créer une matière</h2>
        <form action={createArabicSubject} className="grid grid-2">
          <label className="field">
            <span className="label">Code *</span>
            <input className="input" name="code" required maxLength={50} placeholder="Ex. AR-LECTURE" />
          </label>
          <label className="field">
            <span className="label">Nom français *</span>
            <input className="input" name="nameFr" required maxLength={120} placeholder="Ex. Lecture arabe" />
          </label>
          <label className="field">
            <span className="label">Nom arabe *</span>
            <input className="input" name="nameAr" required maxLength={120} dir="rtl" lang="ar" placeholder="مثال: القراءة العربية" />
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
              <thead><tr><th>Code</th><th>Nom français</th><th>Nom arabe</th><th>Volume horaire</th><th>État</th><th></th></tr></thead>
              <tbody>
                {subjects.map(subject => (
                  <tr key={subject.id}>
                    <td>{subject.code}</td>
                    <td>{subject.name_fr ?? subject.name}</td>
                    <td dir="rtl" lang="ar">{subject.name_ar || '—'}</td>
                    <td>{subject.weekly_hours ?? '—'}</td>
                    <td>{subject.is_active ? 'Active' : 'Inactive'}</td>
                    <td><div className="actions">
                      <details>
                        <summary className="button button-secondary">Modifier</summary>
                        <form action={updateArabicSubject} className="grid">
                          <input type="hidden" name="subjectId" value={subject.id} />
                          <label className="field">
                            <span className="label">Code *</span>
                            <input className="input" name="code" required maxLength={50} defaultValue={subject.code} />
                          </label>
                          <label className="field">
                            <span className="label">Nom français *</span>
                            <input className="input" name="nameFr" required maxLength={120} defaultValue={subject.name_fr ?? subject.name} />
                          </label>
                          <label className="field">
                            <span className="label">Nom arabe *</span>
                            <input className="input" name="nameAr" required maxLength={120} defaultValue={subject.name_ar ?? ''} dir="rtl" lang="ar" />
                          </label>
                          <label className="field">
                            <span className="label">Volume horaire hebdomadaire</span>
                            <input className="input" name="weeklyHours" type="number" min="0.01" step="0.25" defaultValue={subject.weekly_hours ?? ''} />
                          </label>
                          <label className="field">
                            <span className="label">Description</span>
                            <textarea className="input" name="description" rows={3} maxLength={1000} defaultValue={subject.description ?? ''} />
                          </label>
                          <button className="button button-primary" type="submit">Enregistrer les modifications</button>
                        </form>
                      </details>
                      <form action={setArabicSubjectActive}>
                        <input type="hidden" name="subjectId" value={subject.id} />
                        <input type="hidden" name="isActive" value={subject.is_active ? 'false' : 'true'} />
                        <button className="button button-secondary" type="submit">{subject.is_active ? 'Désactiver' : 'Réactiver'}</button>
                      </form>
                      <details>
                        <summary className="button button-danger">Supprimer</summary>
                        <form action={deleteArabicSubject}>
                          <input type="hidden" name="subjectId" value={subject.id} />
                          <label className="field">
                            <span className="label">Confirmer la suppression</span>
                            <input type="checkbox" name="confirmation" required />
                          </label>
                          <button className="button button-danger" type="submit">Confirmer</button>
                        </form>
                      </details>
                    </div></td>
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
