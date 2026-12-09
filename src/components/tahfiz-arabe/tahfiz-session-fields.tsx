'use client'

import { useState } from 'react'

type TahfizLevel = { id: string; code: string; name: string; name_fr?: string | null }
type TahfizProfile = {
  student_id: string
  tahfiz_level_id: string | null
  status?: string | null
  arabic_full_name?: string | null
  students?: { first_name?: string | null; last_name?: string | null; student_number?: string | null } | null
}

const attendanceOptions = [
  ['present', 'Présent'],
  ['absent', 'Absent'],
  ['late', 'Retard'],
  ['excused', 'Excusé'],
] as const

export function TahfizSessionFields({ profiles, levels }: { profiles: TahfizProfile[]; levels: TahfizLevel[] }) {
  const [levelId, setLevelId] = useState('')
  const classProfiles = profiles
    .filter((profile) => profile.tahfiz_level_id === levelId && profile.status !== 'inactive' && profile.students)
    .sort((left, right) => {
      const leftName = `${left.students?.last_name ?? ''} ${left.students?.first_name ?? ''}`
      const rightName = `${right.students?.last_name ?? ''} ${right.students?.first_name ?? ''}`
      return leftName.localeCompare(rightName)
    })

  return <>
    <div className="field">
      <label className="label" htmlFor="tahfiz-session-level">Classe / niveau Tahfiz</label>
      <select className="select" id="tahfiz-session-level" name="levelId" required value={levelId} onChange={(event) => setLevelId(event.target.value)}>
        <option value="">{levels.length ? 'Choisir un niveau Tahfiz' : 'Aucun niveau Tahfiz actif'}</option>
        {levels.map((level) => <option key={level.id} value={level.id}>{level.name_fr && level.name_fr !== level.name ? `${level.name_fr} / ` : ''}{level.name}</option>)}
      </select>
    </div>
    <div className="field" style={{ gridColumn: '1 / -1' }}>
      <span className="label">Présences de la classe</span>
      {!levelId
        ? <p className="field-hint">Choisissez un niveau Tahfiz pour afficher ses élèves.</p>
        : classProfiles.length
          ? <div className="table-wrap">
              <table>
                <thead><tr><th>Élève</th><th>Présence</th><th>Score</th><th>Observation</th></tr></thead>
                <tbody>
                  {classProfiles.map((profile) => {
                    const student = profile.students
                    const frenchName = `${student?.last_name ?? ''} ${student?.first_name ?? ''}`.trim()
                    return <tr key={profile.student_id}>
                      <td>
                        <input type="hidden" name="studentIds" value={profile.student_id} />
                        {student?.student_number ? `${student.student_number} · ` : ''}
                        {frenchName || 'Élève'}
                        {profile.arabic_full_name ? <small className="field-hint" dir="rtl" lang="ar">{profile.arabic_full_name}</small> : null}
                      </td>
                      <td><select className="select" name={`attendance_${profile.student_id}`} defaultValue="present" aria-label={`Présence de ${frenchName}`} required>
                        {attendanceOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                      </select></td>
                      <td><input className="input" name={`score_${profile.student_id}`} type="number" min="0" step="0.01" aria-label={`Score de ${frenchName}`} /></td>
                      <td><input className="input" name={`observation_${profile.student_id}`} maxLength={2000} aria-label={`Observation de ${frenchName}`} /></td>
                    </tr>
                  })}
                </tbody>
              </table>
            </div>
          : <p className="field-hint">Aucun élève actif n’est affecté à ce niveau Tahfiz.</p>}
    </div>
  </>
}
