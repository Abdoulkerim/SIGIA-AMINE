import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { getCurrentUserContext } from '@/lib/auth/current-user'
import { createTahfizLevel, updateTahfizLevel, deleteTahfizLevel, assignStudentTahfiz, bulkAssignTahfizStudents, recordTahfizClassSession, publishTahfizSession, publishTahfizClassAssessment } from '../tahfiz-arabe-actions'
import { ProgressBar } from '@/components/administration/progress-bar'
import { StudentFilterSelect, StudentMultiSelect } from '@/components/students/student-filter-select'
import { TahfizSessionFields } from '@/components/tahfiz-arabe/tahfiz-session-fields'

const statusLabels: Record<string,string> = { active:'Actif', paused:'Suspendu', completed:'Terminé', inactive:'Inactif' }
const attendanceLabels: Record<string,string> = { present:'Présent', absent:'Absent', late:'Retard', excused:'Excusé' }
const sessionLabels: Record<string,string> = { new_memorization:'Nouvelle mémorisation', revision:'Révision', recitation:'Récitation', evaluation:'Évaluation' }
function text(v: unknown) { return v === null || v === undefined || v === '' ? '—' : String(v) }

export default async function TahfizPage({ searchParams }: { searchParams: Promise<{ error?: string; created?: string; updated?: string; assigned?: string; bulkAssigned?: string; deletedLevel?: string; session?: string; published?: string }> }) {
  const query = await searchParams
  const context = await getCurrentUserContext()
  if (!context?.profile.school_id) return null
  const supabase = await createClient()
  const schoolId = context.profile.school_id
  const [{ data: levels, error: levelsError }, { data: optionsJson, error: optionsError }, { data: staffJson, error: staffError }, { data: surahs, error: surahsError }, { data: profiles, error: profilesError }, { data: sessions, error: sessionsError }, { data: classAssessmentsJson, error: classAssessmentsError }, { data: roleAssignments }, { data: permissionOverrides }] = await Promise.all([
    (supabase as any).from('tahfiz_levels').select('id,code,name,name_fr,sequence_no,is_active,description').eq('school_id', schoolId).order('sequence_no').order('name'),
    supabase.rpc('get_specialized_form_options', { p_module: 'tahfiz' }),
    supabase.rpc('get_specialized_staff', { p_module: 'tahfiz' }),
    supabase.from('quran_surahs').select('id,name_ar,name_fr,surah_number').order('surah_number'),
    (supabase as any).from('student_tahfiz').select('id,student_id,tahfiz_level_id,assigned_teacher_id,start_date,current_progress,status,notes,arabic_full_name,tahfiz_levels(name,name_fr),employees(id,first_name,last_name,status)').eq('school_id', schoolId).order('updated_at', { ascending:false }).limit(1000),
    supabase.from('tahfiz_sessions').select('id,student_id,session_date,session_type,surah_id,from_verse,to_verse,score,observation,teacher_id,attendance_status,is_published,class_assessment_id,max_score,quran_surahs(name_fr,name_ar),employees(first_name,last_name)').eq('school_id', schoolId).order('session_date',{ascending:false}).limit(30),
    (supabase as any).rpc('get_tahfiz_class_assessments'),
    supabase.from('user_roles').select('school_id,roles(role_permissions(permissions(code)))').eq('user_id',context.profile.id).eq('is_active',true),
    (supabase as any).from('user_permission_overrides').select('is_granted,permissions(code)').eq('user_id',context.profile.id).eq('school_id',schoolId),
  ])
  const options = (optionsJson ?? {}) as any
  const students = Array.isArray(options.students) ? options.students : []
  const classes = Array.isArray(options.classes) ? options.classes : []
  const enrollments = Array.isArray(options.enrollments) ? options.enrollments : []
  const studentById = new Map(students.map((student: any) => [student.id, student]))
  const tahfizProfiles = (profiles ?? []).map((profile: any) => ({ ...profile, students: studentById.get(profile.student_id) ?? null }))
  const tahfizSessions = (sessions ?? []).map((session: any) => ({ ...session, students: studentById.get(session.student_id) ?? null }))
  const activeLevels = (levels ?? []).filter((level: any) => level.is_active)
  const teachers = (staffJson as any[]) ?? []
  const classAssessments = Array.isArray(classAssessmentsJson) ? classAssessmentsJson : []
  const isSuperAdmin = context.roles.some(({ code }) => code === 'super_admin')
  const roleCanManageTahfiz = (roleAssignments ?? []).some((assignment: any) =>
    (assignment.school_id === null || assignment.school_id === schoolId)
      && (assignment.roles?.role_permissions ?? []).some(
        (item: any) => item.permissions?.code === 'tahfiz.manage',
      ),
  )
  const tahfizManageOverride = (permissionOverrides ?? []).find(
    (override: any) => override.permissions?.code === 'tahfiz.manage',
  )
  const canManageTahfizAssessments = isSuperAdmin
    || (tahfizManageOverride ? tahfizManageOverride.is_granted : roleCanManageTahfiz)
  return <main className="page">
    <div className="page-header"><div><p className="page-subtitle">Formation spécialisée</p><h1 className="page-title">Tahfiz</h1><p className="page-subtitle">Niveaux, mémorisation, révisions, récitations, évaluations et progression.</p></div>{canManageTahfizAssessments ? <><Link className="button button-primary" href="/tahfiz-arabe/tahfiz/evaluations/nouveau">+ Nouvelle évaluation</Link><Link className="button button-secondary" href="/tahfiz-arabe/tahfiz/affectations">Affecter les enseignants</Link></> : null}<Link className="button button-secondary" href="#class-assessments">Voir les évaluations</Link><Link className="button button-primary" href="/tahfiz-arabe/tahfiz/bulletins">Bulletins Tahfiz</Link><Link className="button button-secondary" href="/tahfiz-arabe">Retour Tahfiz / Arabe</Link></div>
    {query.error ? <p className="error">{query.error}</p> : null}
    {levelsError ? <p className="error">Impossible de charger les niveaux Tahfiz : {levelsError.message}</p> : null}
    {optionsError ? <p className="error">Impossible de charger les listes Tahfiz (élèves et classes) : {optionsError.message}</p> : null}
    {staffError ? <p className="error">Impossible de charger la liste des responsables Tahfiz : {staffError.message}</p> : null}
    {surahsError ? <p className="error">Impossible de charger les sourates : {surahsError.message}</p> : null}
    {profilesError ? <p className="error">Impossible de charger les profils Tahfiz : {profilesError.message}</p> : null}
    {sessionsError ? <p className="error">Impossible de charger les séances Tahfiz : {sessionsError.message}</p> : null}
    {classAssessmentsError ? <p className="error">Impossible de charger les évaluations Tahfiz par classe : {classAssessmentsError.message}</p> : null}
    {query.created || query.updated || query.assigned || query.bulkAssigned || query.deletedLevel || query.session || query.published ? <p className="success">Opération enregistrée.</p> : null}

    <section id="class-assessments" className="card" style={{marginTop:16, scrollMarginTop:24}}><h2>Évaluations Tahfiz par classe</h2>
      {classAssessmentsError ? <p className="empty">Évaluations indisponibles à cause de l’erreur ci-dessus.</p> : classAssessments.length ? <div className="table-wrap"><table><thead><tr><th>Date</th><th>Type</th><th>Année scolaire</th><th>Période</th><th>Classe</th><th>Matière / sourate</th><th>Enseignant</th><th>Barème</th><th>Statut</th><th></th></tr></thead><tbody>
        {classAssessments.map((assessment: any) => <tr key={assessment.id}>
          <td>{assessment.evaluation_date}</td><td>{assessment.assessment_types?.name ?? '—'}</td><td>{assessment.school_years?.name ?? '—'}</td><td>{assessment.academic_periods?.name ?? '—'}</td>
          <td>{assessment.classes?.name ?? '—'}</td><td>{assessment.quran_surahs?.name_fr ?? '—'} <span dir="rtl" lang="ar">{assessment.quran_surahs?.name_ar}</span></td>
          <td>{assessment.employees ? `${assessment.employees.last_name} ${assessment.employees.first_name}` : '—'}</td><td>{assessment.max_score}</td>
          <td><span className="badge">{assessment.is_published ? 'Publiée' : 'Brouillon'}</span></td>
          <td style={{display:'flex',gap:8}}>
            {canManageTahfizAssessments ? <Link className="button button-secondary" href={`/tahfiz-arabe/tahfiz/evaluations/${assessment.id}/notes`}>Saisir les notes</Link> : null}
            {canManageTahfizAssessments && !assessment.is_published && Number(assessment.grade_count) > 0 ? <form action={publishTahfizClassAssessment}><input type="hidden" name="assessmentId" value={assessment.id}/><button className="button button-primary" type="submit">Publier</button></form> : null}
          </td>
        </tr>)}
      </tbody></table></div> : <p className="empty">Aucune évaluation Tahfiz par classe pour le moment.</p>}
    </section>

    <section className="grid grid-2">
      <article className="card"><h2>Créer un niveau Tahfiz</h2><form action={createTahfizLevel} className="grid grid-2">
        <div className="field"><label className="label">Code</label><input className="input" name="code" required placeholder="N1" /></div>
        <div className="field"><label className="label">Classe (nom arabe)</label><input className="input" name="name" required maxLength={160} placeholder="الفصل الأول" dir="rtl" lang="ar" /></div>
        <div className="field"><label className="label">Classe (nom français)</label><input className="input" name="frenchName" required maxLength={160} placeholder="Ex. Niveau 1" /></div>
        <div className="field"><label className="label">Ordre</label><input className="input" name="sequenceNo" type="number" min="0" defaultValue="0" /></div>
        <div className="field"><label className="label">Description</label><input className="input" name="description" maxLength={500} placeholder="Description facultative" /></div>
        <button className="button button-primary" type="submit">Créer le niveau</button>
      </form></article>
      <article className="card"><h2>Niveaux configurés</h2>{levelsError ? <p className="empty">Niveaux indisponibles à cause de l’erreur ci-dessus.</p> : levels?.length ? <div className="table-wrap"><table><thead><tr><th>Code</th><th>Classe Arabe / المستوى</th><th>Classe française</th><th>Ordre</th><th>État</th><th></th></tr></thead><tbody>{levels.map((l:any)=><tr key={l.id}><td>{l.code}</td><td dir="rtl" lang="ar">{l.name}</td><td>{l.name_fr || l.name}</td><td>{l.sequence_no}</td><td>{l.is_active ? 'Actif' : 'Inactif'}</td><td><details><summary>Modifier</summary><form action={updateTahfizLevel} className="grid" style={{minWidth:260,marginTop:8}}><input type="hidden" name="levelId" value={l.id}/><label className="field"><span className="label">Code</span><input className="input" name="code" defaultValue={l.code} required maxLength={60}/></label><label className="field"><span className="label">Classe (nom arabe)</span><input className="input" name="name" defaultValue={l.name} required maxLength={160} dir="rtl" lang="ar"/></label><label className="field"><span className="label">Classe (nom français)</span><input className="input" name="frenchName" defaultValue={l.name_fr ?? ''} required maxLength={160}/></label><label className="field"><span className="label">Ordre</span><input className="input" name="sequenceNo" type="number" min="0" defaultValue={l.sequence_no}/></label><label className="field"><span className="label">Description</span><input className="input" name="description" defaultValue={l.description ?? ''} maxLength={500}/></label><label><input type="checkbox" name="isActive" defaultChecked={l.is_active}/> Niveau actif</label><button className="button button-primary" type="submit">Enregistrer les modifications</button></form><form action={deleteTahfizLevel} className="delete-action"><input type="hidden" name="levelId" value={l.id}/><button className="button button-danger" type="submit">Supprimer le niveau</button></form></details></td></tr>)}</tbody></table></div> : <p className="empty">Aucun niveau Tahfiz configuré.</p>}</article>
    </section>

    <section className="card" style={{marginTop:16}}><h2>Affecter / mettre à jour un élève</h2><p className="page-subtitle">La progression est calculée à partir des versets distincts enregistrés en nouvelle mémorisation, sur les 6 236 versets du Coran.</p><form action={assignStudentTahfiz} className="grid grid-3">
      <div className="field" style={{gridColumn:'1 / -1'}}><label className="label">Nom complet en arabe</label><input className="input" name="arabicFullName" dir="rtl" lang="ar" maxLength={200} placeholder="الاسم الكامل" /><small>Champ facultatif ; le nom français du dossier est conservé.</small></div>
      <StudentFilterSelect students={(students ?? []) as any[]} classes={classes} enrollments={enrollments} />
      <div className="field"><label className="label">Niveau</label><select className="select" name="levelId"><option value="">Non défini</option>{activeLevels.map((l:any)=><option key={l.id} value={l.id}>{l.code} — {l.name_fr || l.name}</option>)}</select></div>
      <div className="field"><label className="label">Responsable</label><select className="select" name="teacherId"><option value="">Non défini</option>{teachers?.map((t:any)=><option key={t.id} value={t.id}>{t.last_name} {t.first_name} — {text(t.job_title)}</option>)}</select></div>
      <div className="field"><label className="label">Début</label><input className="input" name="startDate" type="date" /></div>
      
      <div className="field"><label className="label">Statut</label><select className="select" name="status"><option value="active">Actif</option><option value="paused">Suspendu</option><option value="completed">Terminé</option><option value="inactive">Inactif</option></select></div>
      <div className="field" style={{gridColumn:'1 / -1'}}><label className="label">Notes</label><textarea className="input" name="notes" rows={3} /></div>
      <button className="button button-primary" type="submit">Enregistrer le profil</button>
    </form></section>

    <section className="card" style={{marginTop:16}}><h2>Affectation groupée : niveau spécialisé et classe scolaire</h2>
      <p className="page-subtitle">Sélectionnez plusieurs élèves, puis affectez-leur un niveau Tahfiz, une classe scolaire de l’année en cours, ou les deux. L’affectation à une classe exige une inscription active et le droit de gérer les inscriptions.</p>
      <form action={bulkAssignTahfizStudents} className="grid grid-3">
        <StudentMultiSelect students={students as any[]} classes={classes} enrollments={enrollments} />
        <div className="field"><label className="label">Opération</label><select className="select" name="bulkMode" defaultValue="level" required><option value="level">Affecter un niveau Tahfiz</option><option value="class">Affecter une classe scolaire</option><option value="both">Affecter le niveau et la classe</option></select></div>
        <div className="field"><label className="label">Niveau Tahfiz</label><select className="select" name="levelId"><option value="">Choisir un niveau</option>{activeLevels.map((level:any)=><option key={level.id} value={level.id}>{level.code} — {level.name_fr || level.name}</option>)}</select></div>
        <div className="field"><label className="label">Classe scolaire (année en cours)</label><select className="select" name="classId"><option value="">Choisir une classe</option>{classes.map((item:any)=><option key={item.id} value={item.id}>{item.name}{item.code ? ` (${item.code})` : ''}{item.school_year_name ? ` — ${item.school_year_name}` : ''}</option>)}</select></div>
        <button className="button button-primary" type="submit">Appliquer aux élèves sélectionnés</button>
      </form>
    </section>

    <section className="card" style={{marginTop:16}}><h2>Profils Tahfiz</h2>{profilesError ? <p className="empty">Profils indisponibles à cause de l’erreur ci-dessus.</p> : tahfizProfiles.length ? <div className="table-wrap"><table><thead><tr><th>Élève</th><th>Nom en arabe</th><th>Niveau</th><th>Responsable</th><th>Progression</th><th>Statut</th><th>Modification</th></tr></thead><tbody>{tahfizProfiles.map((p:any)=><tr key={p.id}>
      <td>{p.students?.last_name} {p.students?.first_name}</td><td dir="rtl" lang="ar">{text(p.arabic_full_name)}</td><td>{text(p.tahfiz_levels ? `${p.tahfiz_levels.name_fr ? `${p.tahfiz_levels.name_fr} / ` : ''}${p.tahfiz_levels.name}` : null)}</td><td>{text(p.employees ? `${p.employees.last_name} ${p.employees.first_name}` : null)}</td><td><ProgressBar value={p.current_progress} /></td><td><span className="badge">{statusLabels[p.status] || p.status}</span></td>
      <td><details><summary>Modifier</summary><form action={assignStudentTahfiz} className="grid" style={{minWidth:280,marginTop:8}}>
        <input type="hidden" name="studentId" value={p.student_id}/>
        <label className="field"><span className="label">Nom complet en arabe</span><input className="input" name="arabicFullName" dir="rtl" lang="ar" maxLength={200} defaultValue={p.arabic_full_name ?? ''}/></label>
        <label className="field"><span className="label">Niveau</span><select className="select" name="levelId" defaultValue={p.tahfiz_level_id ?? ''}><option value="">Non défini</option>{levels?.map((level:any)=><option key={level.id} value={level.id}>{level.code} — {level.name_fr || level.name}{level.is_active ? '' : ' (inactif)'}</option>)}</select></label>
        <label className="field"><span className="label">Responsable</span><select className="select" name="teacherId" defaultValue={p.assigned_teacher_id ?? ''}><option value="">Non défini</option>{p.assigned_teacher_id && !teachers.some((teacher:any)=>teacher.id === p.assigned_teacher_id) ? <option value={p.assigned_teacher_id}>{p.employees ? `${p.employees.last_name} ${p.employees.first_name}` : 'Responsable actuel'} (inactif)</option> : null}{teachers.map((teacher:any)=><option key={teacher.id} value={teacher.id}>{teacher.last_name} {teacher.first_name}</option>)}</select></label>
        <label className="field"><span className="label">Début</span><input className="input" name="startDate" type="date" defaultValue={p.start_date ?? ''}/></label>
        <label className="field"><span className="label">Statut</span><select className="select" name="status" defaultValue={p.status}>{Object.entries(statusLabels).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
        <label className="field"><span className="label">Notes</span><textarea className="input" name="notes" rows={3} defaultValue={p.notes ?? ''}/></label>
        <button className="button button-primary" type="submit">Enregistrer les modifications</button>
      </form></details></td>
    </tr>)}</tbody></table></div> : <p className="empty">Aucun profil Tahfiz.</p>}</section>

    <section className="card" style={{marginTop:16}}><h2>Enregistrer une séance par classe</h2><form action={recordTahfizClassSession} className="grid grid-3">
      <TahfizSessionFields profiles={tahfizProfiles as any[]} levels={activeLevels as any[]} />
      <div className="field"><label className="label">Date</label><input className="input" name="sessionDate" type="date" required /></div>
      <div className="field"><label className="label">Type</label><select className="select" name="sessionType" required>{Object.entries(sessionLabels).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></div>
      <div className="field"><label className="label">Sourate</label><select className="select" name="surahId"><option value="">Aucune</option>{surahs?.map((s:any)=><option key={s.id} value={s.id}>{s.surah_number}. {s.name_fr} — {s.name_ar}</option>)}</select></div>
      <div className="field"><label className="label">Verset début</label><input className="input" name="fromVerse" type="number" min="1" /></div>
      <div className="field"><label className="label">Verset fin</label><input className="input" name="toVerse" type="number" min="1" /></div>
      <div className="field"><label className="label">Responsable</label><select className="select" name="teacherId"><option value="">Non défini</option>{teachers?.map((t:any)=><option key={t.id} value={t.id}>{t.last_name} {t.first_name}</option>)}</select></div>
      <label style={{display:'flex',alignItems:'center',gap:8}}><input type="checkbox" name="isPublished" /> Publier pour les espaces autorisés</label>
      <button className="button button-primary" type="submit">Enregistrer les séances de la classe</button>
    </form></section>

    <section className="card" style={{marginTop:16}}><h2>Dernières séances</h2>{sessionsError ? <p className="empty">Séances indisponibles à cause de l’erreur ci-dessus.</p> : tahfizSessions.length ? <div className="table-wrap"><table><thead><tr><th>Date</th><th>Élève</th><th>Type</th><th>Sourate</th><th>Présence</th><th>Score</th><th>Publication</th><th></th></tr></thead><tbody>{tahfizSessions.map((s:any)=><tr key={s.id}><td>{s.session_date}</td><td>{s.students?.last_name} {s.students?.first_name}</td><td>{sessionLabels[s.session_type] || s.session_type}</td><td>{text(s.quran_surahs ? `${s.quran_surahs.name_fr} ${s.from_verse ? `(${s.from_verse}-${s.to_verse})` : ''}` : null)}</td><td>{attendanceLabels[s.attendance_status] || s.attendance_status}</td><td>{text(s.score)}</td><td>{s.is_published ? 'Publié' : 'Brouillon'}</td><td>{!s.is_published && !s.class_assessment_id ? <form action={publishTahfizSession}><input type="hidden" name="sessionId" value={s.id}/><button className="button button-secondary" type="submit">Publier</button></form> : null}</td></tr>)}</tbody></table></div> : <p className="empty">Aucune séance.</p>}</section>
  </main>
}
