import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { getCurrentUserContext } from '@/lib/auth/current-user'
import { createWushuSubject, setWushuSubjectActive } from '../wushu-actions'

type Subject = {
  id: string
  name: string
  description: string | null
  is_active: boolean
}

export default async function WushuSubjectsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; created?: string; updated?: string }>
}) {
  const [params, context, supabase] = await Promise.all([
    searchParams,
    getCurrentUserContext(),
    createClient(),
  ])
  if (!context?.profile.school_id) return null
  const { data, error } = await (supabase as any).from('wushu_subjects')
    .select('id,name,description,is_active')
    .eq('school_id', context.profile.school_id)
    .order('name')
  const subjects = (Array.isArray(data) ? data : []) as Subject[]

  return (
    <main className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Matières Wushu</h1>
          <p className="page-subtitle">Gérer le catalogue des disciplines et domaines évalués en Wushu.</p>
        </div>
        <Link className="button button-secondary" href="/wushu">Retour à Wushu</Link>
      </div>
      {params.error ? <p className="error">{params.error}</p> : null}
      {error ? <p className="error">Impossible de charger le catalogue Wushu : {error.message}</p> : null}
      {params.created ? <p className="success">Matière Wushu créée.</p> : null}
      {params.updated ? <p className="success">Matière mise à jour.</p> : null}

      <section className="card">
        <h2>Créer une matière</h2>
        <form action={createWushuSubject} className="grid grid-2">
          <label className="field">
            <span className="label">Nom de la matière *</span>
            <input className="input" name="name" required maxLength={120} placeholder="Ex. Tao traditionnel" />
          </label>
          <label className="field">
            <span className="label">Description</span>
            <textarea className="input" name="description" rows={3} maxLength={1000} />
          </label>
          <div><button className="button button-primary" type="submit">Créer la matière Wushu</button></div>
        </form>
      </section>

      <section className="card" style={{ marginTop: 16 }}>
        <h2>Catalogue Wushu</h2>
        {subjects.length ? (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Matière</th><th>Description</th><th>État</th><th></th></tr></thead>
              <tbody>
                {subjects.map(subject => <tr key={subject.id}>
                  <td>{subject.name}</td>
                  <td>{subject.description ?? '—'}</td>
                  <td>{subject.is_active ? 'Active' : 'Inactive'}</td>
                  <td><form action={setWushuSubjectActive}>
                    <input type="hidden" name="subjectId" value={subject.id} />
                    <input type="hidden" name="isActive" value={subject.is_active ? 'false' : 'true'} />
                    <button className="button button-secondary" type="submit">{subject.is_active ? 'Désactiver' : 'Réactiver'}</button>
                  </form></td>
                </tr>)}
              </tbody>
            </table>
          </div>
        ) : <p className="empty">Aucune matière Wushu configurée.</p>}
      </section>
    </main>
  )
}
