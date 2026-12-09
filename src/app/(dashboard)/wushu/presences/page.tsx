import { createClient } from '@/lib/supabase/server'
import { WushuAttendanceForm } from './attendance-form'

export default async function WushuAttendancePage({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string }> }) {
  const q = await searchParams
  const supabase = await createClient()
  const [{ data: sessions }, { data: profiles }, { data: students }, { data: groups }] = await Promise.all([
    supabase.from('wushu_sessions').select('id,group_id,session_date,session_type').order('session_date', { ascending: false }).limit(100),
    supabase.from('student_wushu').select('student_id,group_id,status').in('status', ['active', 'completed']),
    supabase.from('students').select('id,first_name,last_name,student_number').eq('status', 'active').order('last_name').limit(1000),
    supabase.from('wushu_groups').select('id,name'),
  ])
  const sessionIds = (sessions ?? []).map((session) => session.id)
  const { data: attendanceRows, error: attendanceError } = sessionIds.length
    ? await supabase.from('wushu_attendance').select('session_id,student_id,status').in('session_id', sessionIds)
    : { data: [], error: null }

  const groupNames = new Map((groups ?? []).map((group) => [group.id, group.name]))
  const sessionChoices = (sessions ?? []).flatMap((session) => {
    const groupName = groupNames.get(session.group_id)
    return groupName ? [{ ...session, group_name: groupName }] : []
  })
  const studentChoices = (profiles ?? []).flatMap((profile) => {
    const student = (students ?? []).find((item) => item.id === profile.student_id)
    return student ? [{ ...student, group_id: profile.group_id }] : []
  })
  const attendanceChoices = (attendanceRows ?? []).map((row) => ({
    session_id: row.session_id,
    student_id: row.student_id,
    status: row.status,
  }))

  return <main className="page">
    <div className="page-header"><div><h1 className="page-title">Présences Wushu</h1><p className="page-subtitle">Présence, absence, retard ou absence justifiée pour chaque séance.</p></div></div>
    {q.error ? <p className="error">{q.error}</p> : null}
    {q.ok ? <p className="success">Présences enregistrées.</p> : null}
    <section className="card">
      <h2>Vérifier les présences de la classe</h2>
      {attendanceError
        ? <p className="error">Impossible de charger les présences déjà saisies : {attendanceError.message}</p>
        : sessionChoices.length
        ? <WushuAttendanceForm sessions={sessionChoices} students={studentChoices} attendance={attendanceChoices} />
        : <p className="empty">Créez une séance dans un groupe actif avant de saisir les présences.</p>}
    </section>
    <section className="card" style={{ marginTop: 16 }}><h2>Conseil</h2><p>Choisissez le groupe et la séance pour afficher tous les élèves affectés, puis vérifiez leur statut de présence avant l’enregistrement.</p></section>
  </main>
}
