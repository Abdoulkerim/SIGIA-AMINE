import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { getCurrentUserContext } from '@/lib/auth/current-user'
import {
  assignWushuSubjectTeacher,
  setWushuSubjectTeacherAssignmentActive,
} from '../wushu-actions'

type Group = { id: string; name: string; level: string | null }
type Subject = { id: string; name: string; is_active: boolean }
type Teacher = { id: string; first_name: string; last_name: string }
type Assignment = {
  id: string
  group_id: string
  subject_id: string
  teacher_id: string
  is_active: boolean
}

export default async function WushuTeacherAssignmentsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; assigned?: string; updated?: string }>
}) {
  const [params, context, supabase] = await Promise.all([
    searchParams,
    getCurrentUserContext(),
    createClient(),
  ])
  if (!context?.profile.school_id) return null
  const schoolId = context.profile.school_id
  const [
    { data: optionsData, error: optionsError },
    { data: coachesData, error: coachesError },
    { data: subjectsData, error: subjectsError },
    { data: assignmentsData, error: assignmentsError },
  ] = await Promise.all([
    (supabase as any).rpc('get_wushu_class_assessment_form_options'),
    (supabase as any).rpc('list_wushu_coaches'),
    (supabase as any).from('wushu_subjects')
      .select('id,name,is_active').eq('school_id', schoolId).order('name'),
    (supabase as any).from('wushu_group_subject_teacher_assignments')
      .select('id,group_id,subject_id,teacher_id,is_active')
      .eq('school_id', schoolId)
      .order('group_id'),
  ])
  const options = (optionsData ?? {}) as { groups?: Group[] }
  const groups = Array.isArray(options.groups) ? options.groups : []
  const teachers = (Array.isArray(coachesData) ? coachesData : []) as Teacher[]
  const allSubjects = (Array.isArray(subjectsData) ? subjectsData : []) as Subject[]
  const subjects = allSubjects.filter(subject => subject.is_active)
  const assignments = (Array.isArray(assignmentsData) ? assignmentsData : []) as Assignment[]
  const loadError = optionsError?.message ?? coachesError?.message ?? subjectsError?.message ?? assignmentsError?.message
  const groupById = new Map(groups.map(group => [group.id, group]))
  const subjectById = new Map(allSubjects.map(subject => [subject.id, subject]))
  const teacherById = new Map(teachers.map(teacher => [teacher.id, teacher]))

  return (
    <main className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Affectations des enseignants Wushu</h1>
          <p className="page-subtitle">Associer un ou plusieurs coachs à chaque groupe et matière Wushu.</p>
        </div>
        <Link className="button button-secondary" href="/wushu">Retour à Wushu</Link>
      </div>
      {params.error ? <p className="error">{params.error}</p> : null}
      {loadError ? <p className="error">Impossible de charger les affectations Wushu : {loadError}</p> : null}
      {params.assigned ? <p className="success">Affectation enregistrée.</p> : null}
      {params.updated ? <p className="success">Affectation mise à jour.</p> : null}

      {!loadError ? <section className="card">
        <h2>Nouvelle affectation</h2>
        <form action={assignWushuSubjectTeacher} className="grid grid-3">
          <label className="field">
            <span className="label">Classe / Groupe Wushu</span>
            <select className="select" name="groupId" required defaultValue="">
              <option value="">Choisir un groupe</option>
              {groups.map(group => <option key={group.id} value={group.id}>{group.name}{group.level ? ` · ${group.level}` : ''}</option>)}
            </select>
          </label>
          <label className="field">
            <span className="label">Matière</span>
            <select className="select" name="subjectId" required defaultValue="">
              <option value="">Choisir une matière</option>
              {subjects.map(subject => <option key={subject.id} value={subject.id}>{subject.name}</option>)}
            </select>
          </label>
          <label className="field">
            <span className="label">Enseignant / Coach</span>
            <select className="select" name="teacherId" required defaultValue="">
              <option value="">Choisir un coach</option>
              {teachers.map(teacher => <option key={teacher.id} value={teacher.id}>{teacher.last_name} {teacher.first_name}</option>)}
            </select>
          </label>
          <div><button className="button button-primary" type="submit">Affecter le coach</button></div>
        </form>
        {!subjects.length ? <p className="field-hint">Créez d’abord une matière dans <Link href="/wushu/matieres">le catalogue Wushu</Link>.</p> : null}
      </section> : null}

      <section className="card" style={{ marginTop: 16 }}>
        <h2>Affectations enregistrées</h2>
        {assignments.length ? (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Groupe</th><th>Matière</th><th>Coach</th><th>État</th><th></th></tr></thead>
              <tbody>
                {assignments.map(assignment => {
                  const group = groupById.get(assignment.group_id)
                  const subject = subjectById.get(assignment.subject_id)
                  const teacher = teacherById.get(assignment.teacher_id)
                  return <tr key={assignment.id}>
                    <td>{group?.name ?? '—'}{group?.level ? ` · ${group.level}` : ''}</td>
                    <td>{subject?.name ?? '—'}</td>
                    <td>{teacher ? `${teacher.last_name} ${teacher.first_name}` : '—'}</td>
                    <td>{assignment.is_active ? 'Active' : 'Inactive'}</td>
                    <td><form action={setWushuSubjectTeacherAssignmentActive}>
                      <input type="hidden" name="assignmentId" value={assignment.id} />
                      <input type="hidden" name="isActive" value={assignment.is_active ? 'false' : 'true'} />
                      <button className="button button-secondary" type="submit">{assignment.is_active ? 'Désactiver' : 'Réactiver'}</button>
                    </form></td>
                  </tr>
                })}
              </tbody>
            </table>
          </div>
        ) : <p className="empty">Aucune affectation. Ajoutez-en une pour chaque matière et groupe concernés.</p>}
      </section>
    </main>
  )
}
