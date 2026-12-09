import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { getCurrentUserContext } from '@/lib/auth/current-user'
import {
  assignTahfizSurahTeacher,
  setTahfizSurahTeacherAssignmentActive,
} from '../../tahfiz-arabe-actions'

type Level = { id: string; name: string; name_fr: string | null; code: string }
type Surah = { id: number; name_fr: string | null; name_ar: string }
type Teacher = { id: string; first_name: string; last_name: string }
type Assignment = {
  id: string
  tahfiz_level_id: string
  surah_id: number
  teacher_id: string
  is_active: boolean
}

export default async function TahfizTeacherAssignmentsPage({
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
    (supabase as any).rpc('get_tahfiz_level_assessment_form_options'),
    (supabase as any).from('tahfiz_level_surah_teacher_assignments')
      .select('id,tahfiz_level_id,surah_id,teacher_id,is_active')
      .eq('school_id', schoolId)
      .order('tahfiz_level_id'),
  ])
  const options = (optionsData ?? {}) as { levels?: Level[]; surahs?: Surah[]; teachers?: Teacher[] }
  const levels = Array.isArray(options.levels) ? options.levels : []
  const surahs = Array.isArray(options.surahs) ? options.surahs : []
  const teachers = Array.isArray(options.teachers) ? options.teachers : []
  const assignments = (Array.isArray(assignmentsData) ? assignmentsData : []) as Assignment[]
  const loadError = optionsError?.message ?? assignmentsError?.message
  const levelById = new Map(levels.map(level => [level.id, level]))
  const surahById = new Map(surahs.map(surah => [surah.id, surah]))
  const teacherById = new Map(teachers.map(teacher => [teacher.id, teacher]))

  return (
    <main className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Affectations des enseignants Tahfiz</h1>
          <p className="page-subtitle">Associer un ou plusieurs enseignants à chaque niveau et sourate.</p>
        </div>
        <Link className="button button-secondary" href="/tahfiz-arabe/tahfiz">Retour à Tahfiz</Link>
      </div>
      {params.error ? <p className="error">{params.error}</p> : null}
      {loadError ? <p className="error">Impossible de charger les affectations Tahfiz : {loadError}</p> : null}
      {params.assigned ? <p className="success">Affectation enregistrée.</p> : null}
      {params.updated ? <p className="success">Affectation mise à jour.</p> : null}

      {!loadError ? <section className="card">
        <h2>Nouvelle affectation</h2>
        <form action={assignTahfizSurahTeacher} className="grid grid-3">
          <label className="field">
            <span className="label">Classe / Niveau Tahfiz</span>
            <select className="select" name="levelId" required defaultValue="">
              <option value="">Choisir un niveau</option>
              {levels.map(level => <option key={level.id} value={level.id}>{level.name_fr ? `${level.name_fr} / ` : ''}{level.name} ({level.code})</option>)}
            </select>
          </label>
          <label className="field">
            <span className="label">Matière / Sourate</span>
            <select className="select" name="surahId" required defaultValue="">
              <option value="">Choisir une sourate</option>
              {surahs.map(surah => <option key={surah.id} value={surah.id}>{surah.name_fr ?? `Sourate ${surah.id}`} — {surah.name_ar}</option>)}
            </select>
          </label>
          <label className="field">
            <span className="label">Enseignant</span>
            <select className="select" name="teacherId" required defaultValue="">
              <option value="">Choisir un enseignant</option>
              {teachers.map(teacher => <option key={teacher.id} value={teacher.id}>{teacher.last_name} {teacher.first_name}</option>)}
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
              <thead><tr><th>Niveau</th><th>Sourate</th><th>Enseignant</th><th>État</th><th></th></tr></thead>
              <tbody>
                {assignments.map(assignment => {
                  const level = levelById.get(assignment.tahfiz_level_id)
                  const surah = surahById.get(assignment.surah_id)
                  const teacher = teacherById.get(assignment.teacher_id)
                  return <tr key={assignment.id}>
                    <td>{level?.name_fr ? `${level.name_fr} / ` : ''}{level?.name ?? '—'}{level?.code ? ` (${level.code})` : ''}</td>
                    <td>{surah?.name_fr ?? `Sourate ${assignment.surah_id}`} <span dir="rtl" lang="ar">{surah?.name_ar}</span></td>
                    <td>{teacher ? `${teacher.last_name} ${teacher.first_name}` : '—'}</td>
                    <td>{assignment.is_active ? 'Active' : 'Inactive'}</td>
                    <td><form action={setTahfizSurahTeacherAssignmentActive}>
                      <input type="hidden" name="assignmentId" value={assignment.id} />
                      <input type="hidden" name="isActive" value={assignment.is_active ? 'false' : 'true'} />
                      <button className="button button-secondary" type="submit">{assignment.is_active ? 'Désactiver' : 'Réactiver'}</button>
                    </form></td>
                  </tr>
                })}
              </tbody>
            </table>
          </div>
        ) : <p className="empty">Aucune affectation. Ajoutez-en une pour chaque sourate et niveau concernés.</p>}
      </section>
    </main>
  )
}
