import { Fragment } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { getCurrentUserContext } from '@/lib/auth/current-user'
import { ReportActions } from '@/components/reports/report-actions'
import { StudentDeleteForm } from './student-delete-form'

function genderLabel(gender: string | null | undefined) {
  return gender === 'male' ? 'Masculin' : gender === 'female' ? 'Féminin' : gender === 'other' ? 'Autre' : '—'
}

const cycleOrder = ['maternelle', 'primaire', 'secondaire', 'formation', 'autre'] as const
const cycleLabels: Record<string, string> = { maternelle: 'Maternelle', primaire: 'Primaire', secondaire: 'Secondaire', formation: 'Formation', autre: 'Autre cycle' }

export default async function StudentsPage({ searchParams }: { searchParams: Promise<{ created?: string; classAssigned?: string; classId?: string; deleted?: string; error?: string; sort?: string }> }) {
  const context = await getCurrentUserContext()
  if (!context?.profile.school_id) return null

  const params = await searchParams
  const sort = (['nom-asc', 'nom-desc', 'matricule-asc', 'matricule-desc'] as const)
    .find((option) => option === params.sort) ?? 'matricule-desc'
  const sortByName = sort === 'nom-asc' || sort === 'nom-desc'
  const sortAscending = sort === 'nom-asc' || sort === 'matricule-asc'
  const supabase = await createClient()
  const canViewEveryCycle = context.roles.some(({ code }) => ['founder', 'super_admin'].includes(code ?? ''))
  const cycleScopedQuery = supabase
    .from('students')
    .select('id, student_number, first_name, last_name, gender, date_of_birth, residence_type, status, education_stage')
    .eq('school_id', context.profile.school_id)
  const studentsQuery = !canViewEveryCycle
    ? cycleScopedQuery.eq('education_stage', context.profile.education_stage ?? '__no_cycle__')
    : cycleScopedQuery
  const [{ data: years }, { data: students, error }] = await Promise.all([supabase
    .from('school_years').select('id,name,is_current').eq('school_id', context.profile.school_id).order('start_date', { ascending: false }), studentsQuery
    .order(sortByName ? 'last_name' : 'student_number', { ascending: sortAscending })
    .order(sortByName ? 'first_name' : 'last_name', { ascending: sortByName ? sortAscending : true })
    .order(sortByName ? 'student_number' : 'first_name', { ascending: true })
    .limit(1000)])
  const currentYear = years?.find((year) => year.is_current) ?? years?.[0]
  const { data: classes, error: classesError } = currentYear ? await supabase.from('classes').select('id,name,code').eq('school_id', context.profile.school_id).eq('school_year_id', currentYear.id).order('name') : { data: [], error: null }
  const { data: enrollments, error: enrollmentError } = currentYear
    ? await (supabase as any).rpc('get_student_class_roster', { p_school_year_id: currentYear.id })
    : { data: [], error: null }
  const rosterRows = (enrollments ?? []) as Array<{ student_id: string; class_id: string; class_name: string | null }>
  const classByStudent = new Map<string, string>(rosterRows.map((row): [string, string] => [row.student_id, row.class_name ?? '—']))
  const shownStudents = (students ?? []).filter((student) => !params.classId || rosterRows.some((row) => row.student_id === student.id && row.class_id === params.classId))
  const cycleGroups = [
    ...cycleOrder.map((cycle) => ({ cycle, students: shownStudents.filter((student) => student.education_stage === cycle) })),
    { cycle: 'non-defini', students: shownStudents.filter((student) => !cycleOrder.includes(student.education_stage as typeof cycleOrder[number])) },
  ].filter((group) => group.students.length > 0)
  const lastStudentNumber = sortByName
    ? undefined
    : sortAscending
      ? shownStudents[shownStudents.length - 1]?.student_number
      : shownStudents[0]?.student_number

  return (
    <main className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Élèves</h1>
          <p className="page-subtitle">Dossier administratif numérique des élèves du Complexe Scolaire Al Amine.</p>
        </div>
        <Link className="button button-primary" href="/administration/eleves/nouveau">+ Nouvel élève</Link>
      </div>

      {params.created ? <p className="success">Élève enregistré avec succès.</p> : null}
      {params.classAssigned ? <p className="success">L’élève a aussi été inscrit dans la classe choisie.</p> : null}
      {params.deleted ? <p className="success">Élève supprimé définitivement.</p> : null}
      {params.error ? <p className="error">{params.error}</p> : null}
      {error ? <p className="error">Erreur de lecture : {error.message}</p> : null}
      {classesError ? <p className="error">Impossible de charger les classes : {classesError.message}</p> : null}
      {enrollmentError ? <p className="error">Impossible de charger les élèves par classe : {enrollmentError.message}</p> : null}

      <section className="card" style={{ marginBottom: 16 }}>
        <form method="get" className="grid grid-4">
          <label className="field"><span className="label">Classe — {currentYear?.name ?? 'année actuelle'}</span><select className="select" name="classId" defaultValue={params.classId ?? ''}><option value="">Tous les élèves</option>{(classes ?? []).map((item: any) => <option key={item.id} value={item.id}>{item.name} ({item.code})</option>)}</select></label>
          <label className="field"><span className="label">Ordre d’affichage</span><select className="select" name="sort" defaultValue={sort}><option value="matricule-desc">Dernier matricule en premier</option><option value="matricule-asc">Premier matricule en premier</option><option value="nom-asc">Nom : A à Z</option><option value="nom-desc">Nom : Z à A</option></select></label>
          <div className="field"><span className="label">Élèves affichés</span><span>{shownStudents.length}</span></div>
          <div className="field" style={{ alignSelf: 'end' }}><button className="button button-secondary" type="submit">Afficher</button></div>
        </form>
      </section>
      {lastStudentNumber ? <p className="page-subtitle">Dernier matricule affiché : <strong>{lastStudentNumber}</strong></p> : null}
      <ReportActions title={`Liste des élèves${params.classId ? ` — ${(classes ?? []).find((item: any) => item.id === params.classId)?.name ?? ''}` : ''}`} fileName="liste-eleves" headers={['Cycle', 'Matricule', 'Nom', 'Prénom', 'Classe', 'Genre', 'Naissance', 'Régime', 'Statut']} rows={shownStudents.map((student) => [cycleLabels[student.education_stage] ?? 'Cycle non defini', student.student_number, student.last_name.toLocaleUpperCase('fr-FR'), student.first_name.toLocaleUpperCase('fr-FR'), classByStudent.get(student.id) ?? 'Non inscrit', genderLabel(student.gender), student.date_of_birth, student.residence_type, student.status])} />

      {!enrollmentError && !shownStudents.length ? (
        <section className="card empty">
          <h2 style={{ marginTop: 0, color: 'var(--text)' }}>{params.classId ? 'Aucun élève inscrit dans cette classe' : 'Aucun élève enregistré'}</h2>
          <p>{params.classId ? 'Aucun élève n’est inscrit dans cette classe pour l’année scolaire sélectionnée.' : 'Le seed officiel ne contient volontairement aucune donnée personnelle. Commence par créer le premier dossier.'}</p>
          <Link className="button button-primary" href="/administration/eleves/nouveau">Créer le premier dossier</Link>
        </section>
      ) : !enrollmentError && (
        <section className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Matricule</th>
                <th>Nom</th>
                <th>Prénom</th>
                <th>Classe</th>
                <th>Genre</th>
                <th>Naissance</th>
                <th>Régime</th>
                <th>Statut</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {cycleGroups.map(({ cycle, students: cycleStudents }) => (
                <Fragment key={cycle}>
                <tr className="cycle-group"><th colSpan={9} scope="colgroup">{cycleLabels[cycle] ?? 'Cycle non defini'} <span>({cycleStudents.length})</span></th></tr>
                {cycleStudents.map((student) => (
                <tr key={student.id}>
                  <td>{student.student_number}</td>
                  <td className="student-name">{student.last_name}</td>
                  <td className="student-name">{student.first_name}</td>
                  <td>{classByStudent.get(student.id) ?? '—'}</td>
                  <td>{genderLabel(student.gender)}</td>
                  <td>{student.date_of_birth ?? '—'}</td>
                  <td>{student.residence_type}</td>
                  <td><span className="badge">{student.status}</span></td>
                  <td className="actions">
                    <Link className="button button-secondary" href={`/administration/eleves/${student.id}`}>Ouvrir</Link>
                    <details className="user-delete">
                      <summary>Supprimer</summary>
                      <p className="label">Cette action supprimera définitivement le dossier de {student.first_name} {student.last_name} (matricule {student.student_number}).</p>
                      <StudentDeleteForm
                        studentId={student.id}
                        studentName={`${student.first_name} ${student.last_name}`}
                        studentNumber={student.student_number}
                      />
                    </details>
                  </td>
                </tr>
                ))}
                </Fragment>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </main>
  )
}
