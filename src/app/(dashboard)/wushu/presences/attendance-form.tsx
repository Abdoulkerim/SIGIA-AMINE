'use client'

import { useState } from 'react'
import { recordWushuClassAttendance } from '../wushu-actions'

type AttendanceSession = {
  id: string
  group_id: string
  session_date: string
  session_type: string
  group_name: string
}

type AttendanceStudent = {
  id: string
  group_id: string
  first_name: string
  last_name: string
  student_number: string | null
}

type SavedAttendance = {
  session_id: string
  student_id: string
  status: string
}

const attendanceOptions = [
  ['present', 'Présent'],
  ['absent', 'Absent'],
  ['late', 'Retard'],
  ['excused', 'Excusé'],
] as const

export function WushuAttendanceForm({ sessions, students, attendance }: {
  sessions: AttendanceSession[]
  students: AttendanceStudent[]
  attendance: SavedAttendance[]
}) {
  const [groupId, setGroupId] = useState('')
  const [sessionId, setSessionId] = useState('')
  const selectedSession = sessions.find((session) => session.id === sessionId)
  const groups = [...new Map(sessions.map((session) => [session.group_id, { id: session.group_id, name: session.group_name }])).values()]
  const groupSessions = sessions.filter((session) => session.group_id === groupId)
  const eligibleStudents = groupId ? students.filter((student) => student.group_id === groupId) : []

  return (
    <form action={recordWushuClassAttendance} className="grid grid-3">
      <div className="field">
        <label className="label" htmlFor="wushu-attendance-group">Classe / groupe *</label>
        <select
          className="select"
          id="wushu-attendance-group"
          required
          value={groupId}
          onChange={(event) => {
            setGroupId(event.target.value)
            setSessionId('')
          }}
        >
          <option value="">Choisir un groupe…</option>
          {groups.map((group) => <option key={group.id} value={group.id}>{group.name}</option>)}
        </select>
      </div>
      <div className="field">
        <label className="label" htmlFor="wushu-attendance-session">Séance *</label>
        <select
          className="select"
          id="wushu-attendance-session"
          name="sessionId"
          required
          disabled={!groupId}
          value={sessionId}
          onChange={(event) => setSessionId(event.target.value)}
        >
          <option value="">{groupId ? 'Choisir une séance…' : 'Choisir d’abord un groupe'}</option>
          {groupSessions.map((session) => <option key={session.id} value={session.id}>{session.session_date} · {session.session_type}</option>)}
        </select>
      </div>
      {groupId ? <div className="field" style={{ gridColumn: '1 / -1' }}>
        <span className="label">Élèves du groupe — vérifiez chaque présence</span>
        {eligibleStudents.length
          ? <div className="table-wrap">
              <table>
                <thead><tr><th>Élève</th><th>Présence</th></tr></thead>
                <tbody>
                  {eligibleStudents.map((student) => {
                    const frenchName = `${student.last_name} ${student.first_name}`
                    const savedStatus = attendance.find((row) => row.session_id === sessionId && row.student_id === student.id)?.status
                    return <tr key={student.id}>
                      <td>
                        {selectedSession ? <input type="hidden" name="studentIds" value={student.id} /> : null}
                        {student.student_number ? `${student.student_number} · ` : ''}{frenchName}
                      </td>
                      <td><select
                        key={`${sessionId}:${student.id}`}
                        className="select"
                        name={`status_${student.id}`}
                        defaultValue={savedStatus ?? 'present'}
                        aria-label={`Présence de ${frenchName}`}
                        disabled={!selectedSession}
                        required
                      >
                        {attendanceOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                      </select></td>
                    </tr>
                  })}
                </tbody>
              </table>
            </div>
          : <p className="field-hint">Aucun élève actif n’est affecté à ce groupe Wushu.</p>}
      </div> : null}
      <div><button className="button button-primary" type="submit" disabled={!selectedSession || !eligibleStudents.length}>Enregistrer les présences</button></div>
    </form>
  )
}
