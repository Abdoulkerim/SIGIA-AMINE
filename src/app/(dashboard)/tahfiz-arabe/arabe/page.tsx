import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { getCurrentUserContext } from '@/lib/auth/current-user'
import { createArabicLevel, updateArabicLevel, deleteArabicLevel, assignStudentArabic, bulkAssignArabicStudents, deleteArabicProfile, recordArabicSession, createArabicEvaluation, publishArabicEvaluation, publishArabicClassAssessment } from '../tahfiz-arabe-actions'
import { ProgressBar } from '@/components/administration/progress-bar'
import { ArabicSessionFields } from '@/components/tahfiz-arabe/arabic-session-fields'
import { StudentFilterSelect, StudentMultiSelect } from '@/components/students/student-filter-select'
import { cookies } from 'next/headers'

const levelFrench: Record<string,string> = { 'الثاني الاعدادي':'Deuxième année du collège', 'الرابع الاعدادي':'Quatrième année du collège', 'الثالث الاعدادي':'Troisième année du collège', 'الأول الاعدادي':'Première année du collège', 'الثانوية':'Première année du lycée', 'الثاني الثانوي':'Deuxième année du lycée', 'الثالث الثانوي':'Troisième année du lycée', 'الأول':'Niveau 1', 'الثاني':'Niveau 2', 'الثالث':'Niveau 3', Cp1:'Cours préparatoire 1' }
const statuses: Record<string,string> = { active:'Actif', paused:'Suspendu', completed:'Terminé', inactive:'Inactif' }
const attendance: Record<string,string> = { present:'Présent', absent:'Absent', late:'Retard', excused:'Excusé' }
function text(v: unknown) { return v === null || v === undefined || v === '' ? '—' : String(v) }
function normalizeStaff(value: unknown): any[] {
  let rows = value
  if (typeof rows === 'string') {
    try { rows = JSON.parse(rows) } catch { return [] }
  }
  if (Array.isArray(rows)) return rows.filter((row: any) => row && typeof row.id === 'string')
  if (rows && typeof rows === 'object' && 'data' in rows && Array.isArray((rows as any).data)) {
    return (rows as any).data.filter((row: any) => row && typeof row.id === 'string')
  }
  return []
}
function arabicStudentLabel(profile: any) {
  const frenchName = `${profile.students?.last_name ?? ''} ${profile.students?.first_name ?? ''}`.trim()
  return profile.arabic_full_name ? `${frenchName} (${profile.arabic_full_name})` : frenchName
}
function arabicTeacherLabel(profile: any, teachers: any[]) {
  const assignedTeacher = teachers.find((teacher) => teacher.id === profile.assigned_teacher_id)
  const relatedTeacher = Array.isArray(profile.employees) ? profile.employees[0] : profile.employees
  const teacher = assignedTeacher ?? relatedTeacher
  return teacher ? `${teacher.last_name} ${teacher.first_name}`.trim() : null
}

export default async function ArabicPage({ searchParams }: { searchParams: Promise<{ error?: string; created?: string; updated?: string; assigned?: string; bulkAssigned?: string; session?: string; evaluation?: string; published?: string; stage?: string }> }) {
  const query = await searchParams
  const cookieStore = await cookies()
  const persistedStage = cookieStore.get('arabic-active-stage')?.value
  const context = await getCurrentUserContext()
  if (!context?.profile.school_id) return null
  const supabase = await createClient()
  const schoolId = context.profile.school_id
  const [{ data: levels }, { data: optionsJson, error: optionsError }, { data: staffJson, error: staffError }, { data: profiles, error: profilesError }, { data: sessions }, { data: evaluations }, { data: accessibleStageRows }, { data: classAssessmentsJson, error: classAssessmentsError }, { data: roleAssignments }, { data: permissionOverrides }] = await Promise.all([
    supabase.from('arabic_levels').select('id,code,name,name_fr,education_stage,sequence_no,is_active,description').eq('school_id',schoolId).order('sequence_no').order('name'),
    supabase.rpc('get_specialized_form_options', { p_module: 'arabic' }),
    supabase.rpc('get_specialized_staff', { p_module: 'arabic' }),
    (supabase as any).from('student_arabic').select('id,student_id,arabic_level_id,assigned_teacher_id,start_date,current_progress,status,notes,arabic_full_name,arabic_levels(code,name,name_fr,education_stage),employees(first_name,last_name)').eq('school_id',schoolId).order('updated_at',{ascending:false}),
    supabase.from('arabic_sessions').select('id,student_id,session_date,activity_type,topic,score,observation,teacher_id,attendance_status,is_published,students(first_name,last_name),employees(first_name,last_name)').eq('school_id',schoolId).order('session_date',{ascending:false}).limit(30),
    supabase.from('arabic_evaluations').select('id,student_id,period_id,evaluation_date,title,skill_area,score,observation,evaluator_id,is_published,published_at,class_assessment_id,students(first_name,last_name),academic_periods(name)').eq('school_id',schoolId).order('evaluation_date',{ascending:false}).limit(30),
    (supabase as any).from('user_access_stages').select('education_stage').eq('user_id',context.claims.sub).eq('school_id',schoolId),
    (supabase as any).rpc('get_arabic_class_assessments'),
    supabase.from('user_roles').select('school_id,roles(role_permissions(permissions(code)))').eq('user_id',context.profile.id).eq('is_active',true),
    (supabase as any).from('user_permission_overrides').select('is_granted,permissions(code)').eq('user_id',context.profile.id).eq('school_id',schoolId),
  ])
  const options = (optionsJson ?? {}) as any
  const students = Array.isArray(options.students) ? options.students : []
  const classes = Array.isArray(options.classes) ? options.classes : []
  const enrollments = Array.isArray(options.enrollments) ? options.enrollments : []
  const stageLabels: Record<string, string> = {
    maternelle: 'Maternelle',
    primaire: 'Primaire',
    secondaire: 'Secondaire',
    formation: 'Centre de formation',
    autre: 'Autre',
  }
  const allAvailableStages: string[] = [...new Set(enrollments
    .map((enrollment: any) => enrollment.education_stage)
    .filter((stage: unknown): stage is string => typeof stage === 'string' && Boolean(stage)))].sort() as string[]
  const isArabicManager = context.roles.some(({ code }) => code === 'arabic_manager')
  const isSuperAdmin = context.roles.some(({ code }) => code === 'super_admin')
  const roleCanManageArabic = (roleAssignments ?? []).some((assignment: any) =>
    (assignment.school_id === null || assignment.school_id === schoolId)
      && (assignment.roles?.role_permissions ?? []).some(
        (item: any) => item.permissions?.code === 'arabic.manage',
      ),
  )
  const arabicManageOverride = (permissionOverrides ?? []).find(
    (override: any) => override.permissions?.code === 'arabic.manage',
  )
  const canManageArabicAssessments = isSuperAdmin
    || (arabicManageOverride ? arabicManageOverride.is_granted : roleCanManageArabic)
  const configuredAccessibleStages = (accessibleStageRows ?? []).map((row: any) => row.education_stage)
  const availableStages = isArabicManager
    ? allAvailableStages.filter((stage) => configuredAccessibleStages.length === 0 || configuredAccessibleStages.includes(stage))
    : allAvailableStages
  const selectedStage = typeof query.stage === 'string' && availableStages.includes(query.stage)
    ? query.stage
    : persistedStage && availableStages.includes(persistedStage)
      ? persistedStage
      : context.profile.education_stage && availableStages.includes(context.profile.education_stage)
      ? context.profile.education_stage
      : availableStages[0] ?? ''
  const studentStageById = new Map<string, string>()
  for (const enrollment of enrollments as any[]) {
    if (enrollment.student_id && typeof enrollment.education_stage === 'string') {
      studentStageById.set(enrollment.student_id, enrollment.education_stage)
    }
  }
  const periods = Array.isArray(options.periods) ? options.periods : []
  const arabicSubjects = Array.isArray(options.subjects) ? options.subjects : []
  const classAssessments = Array.isArray(classAssessmentsJson) ? classAssessmentsJson : []
  const activeLevels = (levels ?? []).filter((level: any) => level.is_active)
  const studentById = new Map((students ?? []).map((student: any) => [student.id, student]))
  const arabicProfiles = (profiles ?? []).map((profile: any) => ({ ...profile, students: studentById.get(profile.student_id) ?? null }))
  const stageProfiles = selectedStage
    ? arabicProfiles.filter((profile: any) => studentStageById.get(profile.student_id) === selectedStage)
    : arabicProfiles
  const stageSessions = selectedStage
    ? (sessions ?? []).filter((session: any) => studentStageById.get(session.student_id) === selectedStage)
    : (sessions ?? [])
  const stageEvaluations = selectedStage
    ? (evaluations ?? []).filter((evaluation: any) => studentStageById.get(evaluation.student_id) === selectedStage)
    : (evaluations ?? [])
  let teachers = normalizeStaff(staffJson)

  const subjectLabels: Record<string, { fr: string; ar: string }> = {
    alad: { fr: 'Littérature et textes', ar: 'الأدب والنصوص' }, almo: { fr: 'Lecture', ar: 'المطالعة' },
    alfr: { fr: 'Sciences des successions', ar: 'الفرائض' }, 'an nah': { fr: 'Grammaire et morphologie arabes', ar: 'النحو والصرف' },
    aqui: { fr: 'Doctrine islamique', ar: 'العقيدة' }, 'cor h': { fr: 'Mémorisation du Coran', ar: 'حفظ القرآن الكريم' },
    'cor l': { fr: 'Lecture du Coran', ar: 'قراءة القرآن الكريم' }, fiq: { fr: 'Jurisprudence islamique', ar: 'الفقه' },
    hadi: { fr: 'Hadith', ar: 'الحديث' }, 'oul h': { fr: 'Sciences du hadith', ar: 'علوم الحديث' },
    oul: { fr: 'Sciences du Coran', ar: 'علوم القرآن' }, ouss: { fr: 'Fondements de la jurisprudence', ar: 'أصول الفقه' },
    sirr: { fr: 'Biographie prophétique et histoire', ar: 'السيرة والتاريخ' }, taf: { fr: 'Exégèse du Coran', ar: 'التفسير' },
  }
  const arabicSubjectLabel = (value: string) => {
    const subject = (arabicSubjects ?? []).find((item: any) => item.name === value)
    const label = subject ? subjectLabels[subject.code.trim().toLowerCase()] : null
    return label ? <>{label.fr} / <span dir="rtl" lang="ar">{label.ar}</span></> : value
  }
  return <main className="page">
    <div className="page-header"><div><p className="page-subtitle">Formation spécialisée</p><h1 className="page-title">Arabe</h1><p className="page-subtitle">Niveaux, parcours, séances, présence, évaluations et progression. Les domaines précis restent configurables.</p></div>{canManageArabicAssessments ? <Link className="button button-primary" href="/tahfiz-arabe/arabe/evaluations/nouveau">+ Nouvelle évaluation</Link> : null}<Link className="button button-secondary" href="#class-assessments">Voir les évaluations</Link><Link className="button button-primary" href="/tahfiz-arabe/arabe/bulletins">Bulletins Arabe</Link><Link className="button button-secondary" href="/tahfiz-arabe">Retour Tahfiz / Arabe</Link></div>
    {query.error ? <p className="error">{query.error}</p> : null}
    {optionsError ? <p className="error">Impossible de charger les listes Arabe (élèves, périodes et matières) : {optionsError.message}</p> : null}
    {staffError && !teachers.length ? <p className="error">Impossible de charger les responsables Arabe : {staffError.message}</p> : null}
    {classAssessmentsError ? <p className="error">Impossible de charger les évaluations Arabe par classe : {classAssessmentsError.message}</p> : null}
    {profilesError ? <p className="error">Impossible de charger les élèves Arabe : {profilesError.message}</p> : null}
    {query.created || query.updated || query.assigned || query.bulkAssigned || query.session || query.evaluation || query.published ? <p className="success">Opération enregistrée.</p> : null}

    <section id="class-assessments" className="card" style={{marginTop:16, scrollMarginTop:24}}><h2>Évaluations Arabe par classe</h2>
      {classAssessments.length ? <div className="table-wrap"><table><thead><tr><th>Date</th><th>Type</th><th>Année scolaire</th><th>Période</th><th>Classe</th><th>Matière</th><th>Enseignant</th><th>Barème</th><th>Statut</th><th></th></tr></thead><tbody>
        {classAssessments.map((assessment: any) => <tr key={assessment.id}>
          <td>{assessment.evaluation_date}</td><td>{assessment.assessment_types?.name ?? '—'}</td><td>{assessment.school_years?.name ?? '—'}</td><td>{assessment.academic_periods?.name ?? '—'}</td>
          <td>{assessment.classes?.name ?? '—'}</td><td>{assessment.subjects?.name ?? '—'}</td><td>{assessment.employees ? `${assessment.employees.last_name} ${assessment.employees.first_name}` : '—'}</td><td>{assessment.max_score}</td>
          <td><span className="badge">{assessment.is_published ? 'Publiée' : 'Brouillon'}</span></td>
          <td style={{display:'flex',gap:8}}>
            {canManageArabicAssessments ? <Link className="button button-secondary" href={`/tahfiz-arabe/arabe/evaluations/${assessment.id}/notes`}>Saisir les notes</Link> : null}
            {canManageArabicAssessments && !assessment.is_published && Number(assessment.grade_count) > 0 ? <form action={publishArabicClassAssessment}><input type="hidden" name="assessmentId" value={assessment.id}/><button className="button button-primary" type="submit">Publier</button></form> : null}
          </td>
        </tr>)}
      </tbody></table></div> : <p className="empty">Aucune évaluation Arabe par classe pour le moment.</p>}
    </section>

    <section className="grid grid-2">
      <article className="card"><h2>Créer un niveau Arabe</h2><form action={createArabicLevel} className="grid grid-2">
        <div className="field"><label className="label">Code</label><input className="input" name="code" required placeholder="A1" /></div>
        <div className="field"><label className="label">Classe (nom arabe)</label><input className="input" name="name" required placeholder="فصل الأول الإعدادي" dir="rtl" lang="ar" /></div>
        <div className="field"><label className="label">Classe (nom français)</label><input className="input" name="frenchName" required maxLength={160} placeholder="Ex. Première année du collège" /></div>
        <div className="field"><label className="label">Ordre</label><input className="input" name="sequenceNo" type="number" min="0" defaultValue="0" /></div>
        <div className="field"><label className="label">Description</label><input className="input" name="description" placeholder="Description facultative" /></div>
        <button className="button button-primary" type="submit">Créer le niveau</button>
      </form></article>
      <article className="card"><h2>Niveaux configurés</h2>{levels?.length ? <div className="table-wrap"><table><thead><tr><th>Code</th><th>Classe Arabe / المستوى</th><th>Classe française</th><th>Ordre</th><th>État</th><th></th></tr></thead><tbody>{levels.map((l:any)=><tr key={l.id}><td>{l.code}</td><td><span dir="rtl" lang="ar">{l.name}</span></td><td>{l.name_fr || levelFrench[l.code] || '—'}</td><td>{l.sequence_no}</td><td>{l.is_active ? 'Actif' : 'Inactif'}</td><td><details><summary>Modifier</summary><form action={updateArabicLevel} className="grid" style={{minWidth:260,marginTop:8}}><input type="hidden" name="levelId" value={l.id}/><label className="field"><span className="label">Code</span><input className="input" name="code" defaultValue={l.code} required maxLength={60}/></label><label className="field"><span className="label">Classe (nom arabe)</span><input className="input" name="name" defaultValue={l.name} required maxLength={160} dir="rtl" lang="ar"/></label><label className="field"><span className="label">Classe (nom français)</span><input className="input" name="frenchName" defaultValue={l.name_fr ?? levelFrench[l.code] ?? ''} required maxLength={160}/></label><label className="field"><span className="label">Ordre</span><input className="input" name="sequenceNo" type="number" min="0" defaultValue={l.sequence_no}/></label><label className="field"><span className="label">Description</span><input className="input" name="description" defaultValue={l.description ?? ''} maxLength={500}/></label><label><input type="checkbox" name="isActive" defaultChecked={l.is_active}/> Niveau actif</label><button className="button button-primary" type="submit">Enregistrer les modifications</button></form><form action={deleteArabicLevel} className="delete-action"><input type="hidden" name="levelId" value={l.id}/><button className="button button-danger" type="submit">Supprimer le niveau</button></form></details></td></tr>)}</tbody></table></div> : <p className="empty">Aucun niveau Arabe configuré.</p>}</article>
    </section>

    <section className="card" style={{marginTop:16}}><h2>Affecter / mettre à jour un élève</h2><p className="page-subtitle">La progression est calculée depuis la moyenne des notes de séances et des évaluations, rapportée au barème configuré.</p><form action={assignStudentArabic} className="grid grid-3"><div className="field" style={{gridColumn:"1 / -1"}}><label className="label">Nom complet en arabe</label><input className="input" name="arabicFullName" dir="rtl" lang="ar" maxLength={200} placeholder="Saisir le nom en arabe" required/><small>Le nom français est conservé dans le dossier élève.</small></div>
      {availableStages.length > 0 ? (
        <div className="field" style={{gridColumn:'1 / -1'}}>
          <form method="get" className="it-access-status-form">
            <label className="field" style={{margin:0,flex:1}}>
              <span className="label">Cycle sélectionné</span>
              <select className="select" name="stage" defaultValue={selectedStage}>
                {availableStages.map((stage: string) => (
                  <option key={stage} value={stage}>{stageLabels[stage] ?? stage}</option>
                ))}
              </select>
            </label>
            <button className="button button-secondary" type="submit">Afficher le cycle</button>
          </form>
        </div>
      ) : null}
      <StudentFilterSelect students={students as any[]} classes={classes} enrollments={enrollments} initialStage={selectedStage} hideStageFilter />
      <div className="field"><label className="label">Classe Arabe</label><select className="select" name="levelId"><option value="">Non défini</option>{activeLevels.map((l:any)=><option key={l.id} value={l.id}>{l.code} — {levelFrench[l.code] ? `${levelFrench[l.code]} / ` : ""}{l.name}</option>)}</select></div>
      <div className="field"><label className="label">Responsable enseignant</label><select className="select" name="teacherId"><option value="">{teachers.length ? 'Non défini' : 'Aucun enseignant actif disponible'}</option>{teachers.map((t:any)=><option key={t.id} value={t.id}>{t.last_name} {t.first_name} — {text(t.job_title)}</option>)}</select>{!teachers.length && !staffError ? (
  <small className="field-hint">
    Vérifiez qu’au moins un employé actif est enregistré dans le personnel de cet établissement.
  </small>
) : null}</div>
      <div className="field"><label className="label">Début</label><input className="input" name="startDate" type="date" /></div>
      <div className="field"><label className="label">Statut</label><select className="select" name="status"><option value="active">Actif</option><option value="paused">Suspendu</option><option value="completed">Terminé</option><option value="inactive">Inactif</option></select></div>
      <div className="field" style={{gridColumn:'1 / -1'}}><label className="label">Notes</label><textarea className="input" name="notes" rows={3} /></div>
      <button className="button button-primary" type="submit">Enregistrer le profil</button>
    </form></section>

    <section className="card" style={{marginTop:16}}><h2>Affectation groupée : classe Arabe et classe scolaire</h2>
      <p className="page-subtitle">Sélectionnez plusieurs élèves, puis affectez-leur une classe Arabe, une classe scolaire de l’année en cours, ou les deux. L’affectation à une classe exige une inscription active et le droit de gérer les inscriptions.</p>
      <form action={bulkAssignArabicStudents} className="grid grid-3">
        <StudentMultiSelect students={students as any[]} classes={classes} enrollments={enrollments} initialStage={selectedStage} hideStageFilter />
        <div className="field"><label className="label">Opération</label><select className="select" name="bulkMode" defaultValue="level" required><option value="level">Affecter une classe Arabe</option><option value="class">Affecter une classe scolaire</option><option value="both">Affecter les deux classes</option></select></div>
        <div className="field"><label className="label">Classe Arabe</label><select className="select" name="levelId"><option value="">Choisir une classe Arabe</option>{activeLevels.map((level:any)=><option key={level.id} value={level.id}>{level.code} — {level.name_fr || levelFrench[level.code] || ''}{level.name_fr || levelFrench[level.code] ? ' / ' : ''}{level.name}</option>)}</select></div>
        <div className="field"><label className="label">Classe scolaire (année en cours)</label><select className="select" name="classId"><option value="">Choisir une classe</option>{classes.map((item:any)=><option key={item.id} value={item.id}>{item.name}{item.code ? ` (${item.code})` : ''}{item.school_year_name ? ` — ${item.school_year_name}` : ''}</option>)}</select></div>
        <button className="button button-primary" type="submit">Appliquer aux élèves sélectionnés</button>
      </form>
    </section>

        <section className="card" style={{marginTop:16}}><h2>Profils Arabe</h2>{stageProfiles.length ? <div className="table-wrap"><table><thead><tr><th>Élève (français)</th><th>Nom écrit en arabe</th><th>Classe Arabe / المستوى</th><th>Responsable</th><th>Progression</th><th>Statut</th><th>Modification</th></tr></thead><tbody>{stageProfiles.map((p:any)=><tr key={p.id}>
        <td>{p.students?.last_name} {p.students?.first_name}</td><td dir="rtl" lang="ar">{text(p.arabic_full_name)}</td><td dir="rtl" lang="ar">{text(p.arabic_levels?.name)}{p.arabic_levels?.name_fr || levelFrench[p.arabic_levels?.code ?? ""] ? <small className="field-hint">{p.arabic_levels?.name_fr || levelFrench[p.arabic_levels?.code]}</small> : null}</td><td>{text(arabicTeacherLabel(p, teachers))}</td><td><ProgressBar value={p.current_progress} /></td><td><span className="badge">{statuses[p.status] || p.status}</span></td>
      <td><details><summary>Modifier le profil</summary><form action={assignStudentArabic} className="grid" style={{minWidth:280,marginTop:8}}>
        <input type="hidden" name="studentId" value={p.student_id}/>
        <label className="field"><span className="label">Nom en français</span><input className="input" name="lastName" required maxLength={120} defaultValue={p.students?.last_name ?? ''}/></label>
        <label className="field"><span className="label">Prénom en français</span><input className="input" name="firstName" required maxLength={120} defaultValue={p.students?.first_name ?? ''}/></label>
        <label className="field"><span className="label">Nom complet en arabe</span><input className="input" name="arabicFullName" dir="rtl" lang="ar" maxLength={200} defaultValue={p.arabic_full_name ?? ''} placeholder="Saisir le nom en arabe" required/></label>
        <label className="field"><span className="label">Classe Arabe</span><select className="select" name="levelId" defaultValue={p.arabic_level_id ?? ''}><option value="">Non défini</option>{levels?.map((level:any)=><option key={level.id} value={level.id}>{level.code} — {level.name_fr || levelFrench[level.code] ? `${level.name_fr || levelFrench[level.code]} / ` : ""}{level.name}{level.is_active ? '' : ' (inactif)'}</option>)}</select></label>
        <label className="field"><span className="label">Responsable</span><select className="select" name="teacherId" defaultValue={p.assigned_teacher_id ?? ''}><option value="">Non défini</option>{teachers.map((teacher:any)=><option key={teacher.id} value={teacher.id}>{teacher.last_name} {teacher.first_name}</option>)}</select></label>
        <label className="field"><span className="label">Début</span><input className="input" name="startDate" type="date" defaultValue={p.start_date ?? ''}/></label>
        <label className="field"><span className="label">Statut</span><select className="select" name="status" defaultValue={p.status}><option value="active">Actif</option><option value="paused">Suspendu</option><option value="completed">Terminé</option><option value="inactive">Inactif</option></select></label>
        <label className="field"><span className="label">Notes</span><textarea className="input" name="notes" rows={2} defaultValue={p.notes ?? ''} maxLength={1200}/></label>
        <button className="button button-primary" type="submit">Enregistrer les corrections</button></form><form action={deleteArabicProfile} className="delete-action"><input type="hidden" name="profileId" value={p.id}/><button className="button button-danger" type="submit">Supprimer le profil</button></form></details></td>
    </tr>)}</tbody></table></div> : <p className="empty">Aucun profil Arabe.</p>}</section>

    <section className="card" style={{marginTop:16}}><h2>Enregistrer une séance</h2><form action={recordArabicSession} className="grid grid-3"><ArabicSessionFields profiles={stageProfiles as any[]} levels={(levels ?? []) as any[]} subjects={(arabicSubjects ?? []) as any[]} /><div className="field"><label className="label">Date</label><input className="input" name="sessionDate" type="date" required /></div>
      <div className="field"><label className="label">Thème / contenu</label><input className="input" name="topic" /></div>
      <div className="field"><label className="label">Score</label><input className="input" name="score" type="number" min="0" step="0.01" /></div>
      <div className="field"><label className="label">Présence</label><select className="select" name="attendanceStatus">{Object.entries(attendance).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></div>
      <div className="field"><label className="label">Responsable</label><select className="select" name="teacherId"><option value="">Non défini</option>{teachers?.map((t:any)=><option key={t.id} value={t.id}>{t.last_name} {t.first_name}</option>)}</select></div>
      <div className="field" style={{gridColumn:'1 / -1'}}><label className="label">Observation</label><textarea className="input" name="observation" rows={3} /></div>
      <label style={{display:'flex',alignItems:'center',gap:8}}><input type="checkbox" name="isPublished" /> Publier pour les espaces autorisés</label>
      <button className="button button-primary" type="submit">Enregistrer la séance</button>
    </form></section>

    <section className="card" style={{marginTop:16}}><h2>Évaluation individuelle Arabe</h2><form action={createArabicEvaluation} className="grid grid-3">
      <div className="field"><label className="label">Élève</label><select className="select" name="studentId" required><option value="">{stageProfiles.length ? 'Choisir' : 'Aucun élève Arabe disponible'}</option>{stageProfiles.map((p:any)=><option key={p.student_id} value={p.student_id}>{arabicStudentLabel(p)}</option>)}</select>{!profilesError && !stageProfiles.length ? <small className="field-hint">Créez d’abord un profil dans « Affecter / mettre à jour un élève ».</small> : null}</div>
      <div className="field"><label className="label">Période</label><select className="select" name="periodId"><option value="">Non définie</option>{periods?.map((p:any)=><option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
      <div className="field"><label className="label">Date</label><input className="input" name="evaluationDate" type="date" required /></div>
      <div className="field"><label className="label">Titre</label><input className="input" name="title" required placeholder="Évaluation" /></div>
      <div className="field"><label className="label">Domaine évalué</label><input className="input" name="skillArea" placeholder="Domaine / compétence" /></div>
      <div className="field"><label className="label">Score</label><input className="input" name="score" type="number" min="0" step="0.01" /></div>
      <div className="field" style={{gridColumn:'1 / -1'}}><label className="label">Observation</label><textarea className="input" name="observation" rows={3} /></div>
      <div className="field"><label className="label">Évaluateur</label><select className="select" name="evaluatorId"><option value="">Non défini</option>{teachers?.map((t:any)=><option key={t.id} value={t.id}>{t.last_name} {t.first_name}</option>)}</select></div>
      <label style={{display:'flex',alignItems:'center',gap:8}}><input type="checkbox" name="isPublished" /> Publier</label>
      <button className="button button-primary" type="submit">Enregistrer l’évaluation</button>
    </form></section>

    <section className="grid grid-2" style={{marginTop:16}}>
      <article className="card"><h2>Dernières séances</h2>{stageSessions.length ? <div className="table-wrap"><table><thead><tr><th>Date</th><th>Élève</th><th>Activité</th><th>Présence</th><th>Publication</th></tr></thead><tbody>{stageSessions.map((s:any)=><tr key={s.id}><td>{s.session_date}</td><td>{s.students?.last_name} {s.students?.first_name}</td><td>{arabicSubjectLabel(s.activity_type)}</td><td>{attendance[s.attendance_status] || s.attendance_status}</td><td>{s.is_published ? 'Publié' : 'Brouillon'}</td></tr>)}</tbody></table></div> : <p className="empty">Aucune séance.</p>}</article>
      <article className="card"><h2>Dernières évaluations</h2>{stageEvaluations.length ? <div className="table-wrap"><table><thead><tr><th>Date</th><th>Élève</th><th>Titre</th><th>Domaine</th><th>Score</th><th>Publication</th><th></th></tr></thead><tbody>{stageEvaluations.map((e:any)=><tr key={e.id}><td>{e.evaluation_date}</td><td>{e.students?.last_name} {e.students?.first_name}</td><td>{e.title}</td><td>{text(e.skill_area)}</td><td>{text(e.score)}</td><td>{e.is_published ? 'Publié' : 'Brouillon'}</td><td>{!e.is_published && !e.class_assessment_id ? <form action={publishArabicEvaluation}><input type="hidden" name="evaluationId" value={e.id}/><button className="button button-secondary" type="submit">Publier</button></form> : null}</td></tr>)}</tbody></table></div> : <p className="empty">Aucune évaluation.</p>}</article>
    </section>
  </main>
}
