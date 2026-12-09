import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { getCurrentUserContext } from '@/lib/auth/current-user'
import { DeleteTeacherAssignmentForm } from './delete-teacher-assignment-form'

const ASSIGNMENTS_PER_PAGE = 50

export default async function AssignmentsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; created?: string; updated?: string; deleted?: string; page?: string }>
}) {
  const context = await getCurrentUserContext()
  if (!context?.profile.school_id) return null
  const params = await searchParams
  const requestedPage = Number(params.page ?? '1')
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1
  const supabase = await createClient()

  const { data: assignments, error } = await supabase
    .from('teacher_assignments')
    .select('id, weekly_hours, is_primary, school_years(name), employees(id, first_name, last_name, employee_number), classes(name, code), subjects(name, code)')
    .eq('school_id', context.profile.school_id)
    .order('school_year_id', { ascending: false })
    .order('id', { ascending: true })
    .range((page - 1) * ASSIGNMENTS_PER_PAGE, page * ASSIGNMENTS_PER_PAGE)
  const visibleAssignments = assignments?.slice(0, ASSIGNMENTS_PER_PAGE) ?? []
  const hasNextPage = (assignments?.length ?? 0) > ASSIGNMENTS_PER_PAGE

  return (
    <main className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Affectations des enseignants</h1>
          <p className="page-subtitle">Relier un enseignant à une classe et une matière.</p>
        </div>
        <Link className="button button-primary" href="/pedagogie/affectations/nouveau">+ Nouvelle affectation</Link>
      </div>

      {params.created ? <p className="success">Affectation enregistrée.</p> : null}
      {params.updated ? <p className="success">Affectation modifiée.</p> : null}
      {params.deleted ? <p className="success">Affectation supprimée.</p> : null}
      {params.error ? <p className="error">{params.error}</p> : null}
      {error ? <p className="error">{error.message}</p> : null}

      <section className="card">
        <div className="table-wrap">
          <table>
            <thead><tr><th>Année</th><th>Enseignant</th><th>Classe</th><th>Matière</th><th>H/semaine</th><th>Principal</th><th></th></tr></thead>
            <tbody>
              {visibleAssignments.map((a: any) => (
                <tr key={a.id}>
                  <td>{a.school_years?.name ?? '—'}</td>
                  <td>{a.employees?.last_name} {a.employees?.first_name} ({a.employees?.employee_number})</td>
                  <td>{a.classes?.name ?? '—'}</td>
                  <td>{a.subjects?.name ?? '—'}</td>
                  <td>{a.weekly_hours ?? '—'}</td>
                  <td>{a.is_primary ? 'Oui' : 'Non'}</td>
                  <td style={{ display: 'flex', gap: 8 }}>
                    <Link className="button button-secondary" href={`/pedagogie/affectations/${a.id}/modifier`}>Modifier</Link>
                    <DeleteTeacherAssignmentForm id={a.id} label={`${a.employees?.last_name ?? ''} ${a.employees?.first_name ?? ''} · ${a.classes?.name ?? ''} · ${a.subjects?.name ?? ''}`} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!visibleAssignments.length ? <p className="empty">Aucune affectation.</p> : null}
        {page > 1 || hasNextPage ? (
          <nav aria-label="Pagination des affectations" style={{ display: 'flex', justifyContent: 'space-between', marginTop: 16 }}>
            {page > 1 ? <Link className="button button-secondary" href={`/pedagogie/affectations?page=${page - 1}`}>Précédent</Link> : <span />}
            <span className="field-hint">Page {page}</span>
            {hasNextPage ? <Link className="button button-secondary" href={`/pedagogie/affectations?page=${page + 1}`}>Suivant</Link> : null}
          </nav>
        ) : null}
      </section>
    </main>
  )
}
