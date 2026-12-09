import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { getCurrentUserContext } from '@/lib/auth/current-user'
import {
  assignArabicSubjectTeacher,
  setArabicSubjectTeacherAssignmentActive,
} from '../../tahfiz-arabe-actions'

type Level = { id: string; name: string; name_fr: string | null; code: string }
type Subject = { id: string; name: string; code: string; is_active: boolean }
type Teacher = { id: string; first_name: string; last_name: string; employee_number: string }
type Assignment = {
  id: string
  arabic_level_id: string
  subject_id: string
  teacher_id: string
  is_active: boolean
}

export default async function ArabicTeacherAssignmentsPage({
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
    { data: assignmentsData, error: assignmentsError },
  ] = await Promise.all([
    (supabase as any).rpc('get_arabic_level_assessment_form_options'),
    (supabase as any).from('arabic_level_subject_teacher_assignments')
      .select('id,arabic_level_id,subject_id,teacher_id,is_active')
      .eq('school_id', schoolId)
      .order('arabic_level_id'),
  ])
  const options = (optionsData ?? {}) as { levels?: Level[]; subjects?: Subject[]; teachers?: Teacher[] }
  const levels = Array.isArray(options.levels) ? options.levels : []
  const subjects = Array.isArray(options.subjects) ? options.subjects : []
  const activeSubjects = subjects.filter(subject => subject.is_active)
  const teachers = Array.isArray(options.teachers) ? options.teachers : []
  const assignments = (Array.isArray(assignmentsData) ? assignmentsData : []) as Assignment[]
  const loadError = optionsError?.message ?? assignmentsError?.message
  const levelById = new Map(levels.map(level => [level.id, level]))
  const subjectById = new Map(subjects.map(subject => [subject.id, subject]))
  const teacherById = new Map(teachers.map(teacher => [teacher.id, teacher]))

  return (
    <main className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Affectations des enseignants Arabe</h1>
          <p className="page-subtitle">Associer un ou plusieurs enseignants à chaque niveau et matière Arabe.</p>
        </div>
        <Link className="button button-secondary" href="/tahfiz-arabe/arabe">Retour à Arabe</Link>
      </div>
      {params.error ? <p className="error">{params.error}</p> : null}
      {loadError ? <p className="error">Impossible de charger les affectations Arabe : {loadError}</p> : null}
      {params.assigned ? <p className="success">Affectation enregistrée.</p> : null}
      {params.updated ? <p className="success">Affectation mise à jour.</p> : null}

      {!loadError ? <section className="card">
        <h2>Nouvelle affectation</h2>
        <form action={assignArabicSubjectTeacher} className="grid grid-3">
          <label className="field">
            <span className="label">Classe / Niveau Arabe</span>
            <select className="select" name="levelId" required defaultValue="">
              <option value="">Choisir un niveau</option>
              {levels.map(level => <option key={level.id} value={level.id}>{level.name_fr ? `${level.name_fr} / ` : ''}{level.name} ({level.code})</option>)}
            </select>
          </label>
          <label className="field">
            <span className="label">Matière Arabe</span>
            <select className="select" name="subjectId" required defaultValue="">
              <option value="">Choisir une matière</option>
              {activeSubjects.map(subject => <option key={subject.id} value={subject.id}>{subject.name} ({subject.code})</option>)}
            </select>
          </label>
          <label className="field">
            <span className="label">Enseignant</span>
            <select className="select" name="teacherId" required defaultValue="">
              <option value="">Choisir un enseignant</option>
              {teachers.map(teacher => <option key={teacher.id} value={teacher.id}>{teacher.last_name} {teacher.first_name} ({teacher.employee_number})</option>)}
            </select>
          </label>
          <div><button className="button button-primary" type="submit">Affecter l’enseignant</button></div>
        </form>
      </section> : null}

      <section className="card" style={{ marginTop: 16 }}>
        <h2>Affectations enregistrées</h2>
        {assignments.length ? (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Niveau</th><th>Matière</th><th>Enseignant</th><th>État</th><th></th></tr></thead>
              <tbody>
                {assignments.map(assignment => {
                  const level = levelById.get(assignment.arabic_level_id)
                  const subject = subjectById.get(assignment.subject_id)
                  const teacher = teacherById.get(assignment.teacher_id)
                  return <tr key={assignment.id}>
                    <td>{level?.name_fr ? `${level.name_fr} / ` : ''}{level?.name ?? '—'}{level?.code ? ` (${level.code})` : ''}</td>
                    <td>{subject?.name ?? '—'}</td>
                    <td>{teacher ? `${teacher.last_name} ${teacher.first_name}` : '—'}</td>
                    <td>{assignment.is_active ? 'Active' : 'Inactive'}</td>
                    <td><form action={setArabicSubjectTeacherAssignmentActive}>
                      <input type="hidden" name="assignmentId" value={assignment.id} />
                      <input type="hidden" name="isActive" value={assignment.is_active ? 'false' : 'true'} />
                      <button className="button button-secondary" type="submit">{assignment.is_active ? 'Désactiver' : 'Réactiver'}</button>
                    </form></td>
                  </tr>
                })}
              </tbody>
            </table>
          </div>
        ) : <p className="empty">Aucune affectation. Ajoutez-en une pour chaque matière et niveau concernés.</p>}
      </section>
    </main>
  )
}
