import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { getCurrentUserContext } from '@/lib/auth/current-user'
import { PrintButton } from '@/components/print-button'
import { publishReportCard, recalculateReportCardRanks } from '../../pedagogie-actions'

function displayDate(value: string | null | undefined) {
  if (!value) return '—'
  const date = new Date(`${value.slice(0, 10)}T00:00:00`)
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat('fr-FR').format(date)
}

function number(value: number | null | undefined) {
  return value == null ? '—' : Number(value).toLocaleString('fr-FR', { maximumFractionDigits: 2 })
}

function ordinal(value: number | null | undefined) {
  if (!value) return '—'
  return value === 1 ? '1er' : `${value}e`
}

function appreciation(value: number | null | undefined) {
  if (value == null) return 'Non évalué'
  if (value >= 18) return 'Excellent'
  if (value >= 16) return 'Très bien'
  if (value >= 14) return 'Bien'
  if (value >= 10) return 'Assez bien'
  return 'À renforcer'
}

function primaryNote(item: { average?: number | null; coefficient?: number | null }) {
  const isOutOfTen = Number(item.coefficient) === 0.5
  const value = Number(item.average)
  return `${number(isOutOfTen ? value / 2 : value)} sur ${isOutOfTen ? 10 : 20}`
}

function subjectName(subjects: unknown) {
  const subject = Array.isArray(subjects) ? subjects[0] : subjects
  return (subject as { name?: string } | null)?.name ?? '—'
}

function primaryAverage(value: number | null | undefined) {
  return value == null ? '—' : `${number(value / 2)} / 10`
}

function gender(value: string | null | undefined) {
  if (value === 'female') return 'Féminin'
  if (value === 'male') return 'Masculin'
  return '—'
}

function cycleLabel(value: string | null | undefined) {
  const labels: Record<string, string> = {
    maternelle: 'Maternelle',
    primaire: 'Primaire',
    secondaire: 'Secondaire',
    formation: 'Formation professionnelle',
    autre: 'Autre cycle',
  }
  return value ? labels[value.toLowerCase()] ?? value : null
}

function periodLabel(value: string | null | undefined) {
  if (!value) return 'Période'
  const labels: Record<string, string> = {
    'trimestre 1': 'Premier Trimestre',
    'trimestre 2': 'Deuxième Trimestre',
    'trimestre 3': 'Troisième Trimestre',
  }
  return labels[value.trim().toLowerCase()] ?? value
}

export default async function ReportCardDetailPage({ params, searchParams }: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ error?: string; generated?: string; published?: string; recalculated?: string }>
}) {
  const { id } = await params
  const query = await searchParams
  const context = await getCurrentUserContext()
  if (!context?.profile.school_id) return null
  const supabase = await createClient()

  const { data: report, error } = await supabase.from('report_cards')
    .select('id,school_id,student_id,school_year_id,class_id,period_id,status,general_average,rank,decision,overall_observation,attendance_summary,generated_at,published_at,students!report_cards_student_id_fkey(first_name,last_name,student_number,date_of_birth,place_of_birth,gender),school_years!report_cards_school_year_id_fkey(name),academic_periods!report_cards_period_id_fkey(name,is_closed),classes!report_cards_class_id_fkey(id,name,code,education_stage,employees!classes_homeroom_teacher_fk(first_name,last_name))')
    .eq('id', id).eq('school_id', context.profile.school_id).single().overrideTypes<{
      students: { first_name: string; last_name: string; student_number: string | null; date_of_birth: string | null; place_of_birth: string | null; gender: string | null } | null
      school_years: { name: string } | null
      academic_periods: { name: string; is_closed: boolean } | null
      classes: { id: string; name: string; code: string; education_stage: string | null; employees: { first_name: string; last_name: string } | null } | null
    }>()

  if (error || !report) return <main className="page"><p className="error">Bulletin introuvable.</p></main>

  const [{ data: school }, { data: schoolSettings }, { data: items }, { data: classClosure }, { data: classCards }, { data: classPeers }] = await Promise.all([
    supabase.from('schools').select('name,short_name,legal_name,address,city,country,phone,email,logo_url').eq('id', report.school_id).maybeSingle(),
    supabase.from('school_settings').select('settings').eq('school_id', report.school_id).maybeSingle(),
    supabase.from('report_card_items').select('id,average,coefficient,rank,teacher_comment,subjects(name,code)').eq('report_card_id', id),
    (supabase as any).from('class_period_closures').select('id').eq('class_id', report.class_id).eq('period_id', report.period_id).maybeSingle(),
    supabase.from('report_cards').select('general_average').eq('school_id', report.school_id).eq('class_id', report.class_id).eq('school_year_id', report.school_year_id).eq('period_id', report.period_id).not('general_average', 'is', null),
    supabase.from('report_cards').select('id,student_id').eq('school_id', report.school_id).eq('class_id', report.class_id).eq('school_year_id', report.school_year_id).eq('period_id', report.period_id).order('student_id'),
  ])

  const peerRows = classPeers ?? []
  const currentPairIndex = peerRows.findIndex((peer: any) => peer.id === id)
  const partnerIndex = currentPairIndex % 2 === 0 ? currentPairIndex + 1 : currentPairIndex - 1
  const partnerId = currentPairIndex >= 0 ? peerRows[partnerIndex]?.id : null
  const { data: partnerReport } = partnerId ? await supabase.from('report_cards').select('id,general_average,rank,decision,students!report_cards_student_id_fkey(first_name,last_name,student_number,date_of_birth,place_of_birth,gender)').eq('id', partnerId).eq('school_id', report.school_id).maybeSingle() : { data: null }
  const { data: partnerItems } = partnerId ? await supabase.from('report_card_items').select('id,average,coefficient,rank,subjects(name)').eq('report_card_id', partnerId) : { data: [] }
  const partnerStudent = Array.isArray(partnerReport?.students) ? partnerReport.students[0] : partnerReport?.students

  const student = report.students
  const classTeacher = report.classes?.employees
  const subjectItems = [...(items ?? [])].sort((a: any, b: any) => (a.subjects?.name ?? '').localeCompare(b.subjects?.name ?? '', 'fr'))
  const coefficientTotal = subjectItems.reduce((sum: number, item: any) => sum + Number(item.coefficient ?? 0), 0)
  const totalPoints = subjectItems.reduce((sum: number, item: any) => sum + Number(item.average ?? 0) * Number(item.coefficient ?? 0), 0)
  const classAverages = (classCards ?? []).map((card: any) => Number(card.general_average)).filter(Number.isFinite)
  const classAverage = classAverages.length ? classAverages.reduce((sum, value) => sum + value, 0) / classAverages.length : null
  const maxAverage = classAverages.length ? Math.max(...classAverages) : null
  const minAverage = classAverages.length ? Math.min(...classAverages) : null
  const periodClosed = report.academic_periods?.is_closed || !!classClosure
  const settings = (schoolSettings?.settings ?? {}) as Record<string, unknown>
  const schoolName = school?.legal_name || school?.name || 'Établissement scolaire'
  const motto = typeof settings.report_card_tagline === 'string' ? settings.report_card_tagline : 'Un système éducatif digne de confiance'
  const logo = school?.logo_url || '/logo-complexe-scolaire-al-amine.jpg'
  const issueDate = displayDate(report.published_at ?? report.generated_at)
  const storedDecision = report.decision === 'À reprendre' || report.decision === 'A reprendre' ? 'Échoué' : report.decision
  const decision = storedDecision || (report.general_average == null ? null : report.general_average >= 10 ? 'Admis(e)' : 'Échoué')
  const cycle = cycleLabel(report.classes?.education_stage)
  const isPrimary = cycle?.toLocaleLowerCase('fr').includes('primaire') ?? false
  const primaryRowCount = Math.ceil(subjectItems.length / 2)
  const partnerSubjectList = [...(partnerItems ?? [])].sort((a: any, b: any) => (a.subjects?.name ?? '').localeCompare(b.subjects?.name ?? '', 'fr'))
  const partnerPrimaryRowCount = Math.ceil(partnerSubjectList.length / 2)

  return (
    <main className="page report-card-page print-surface">
      <div className="page-header no-print">
        <div><h1 className="page-title">Bulletin scolaire</h1><p className="page-subtitle">{student?.last_name} {student?.first_name} · {report.academic_periods?.name} · {report.school_years?.name}</p></div>
        <div className="actions"><Link className="button button-secondary" href="/pedagogie/bulletins">Retour</Link><PrintButton label={report.status === 'published' ? 'Imprimer le bulletin / PDF' : 'Imprimer le brouillon / PDF'} /></div>
      </div>
      {report.status !== 'published' && !periodClosed ? <p className="report-card-print-note no-print">Ce brouillon est imprimable dès maintenant, sans clôturer le trimestre. Il portera la mention « provisoire » jusqu’à sa publication.</p> : null}
      {query.generated ? <p className="success no-print">Brouillon généré.</p> : null}
      {query.published ? <p className="success no-print">Bulletin publié.</p> : null}
      {query.recalculated ? <p className="success no-print">Rangs et décision recalculés pour la classe.</p> : null}
      {query.error ? <p className="error no-print">{query.error}</p> : null}

      <article className="report-card-paper">
        <header className="report-card-header">
          <div className="report-card-brand">
            <img src={logo} alt={`Logo ${schoolName}`} />
            <div><h1>{schoolName}</h1><p className="report-card-cycle">Cycle : {cycle ?? 'Primaire'}</p><p className="report-card-motto">{motto}</p></div>
            <div className="report-card-school-contact">{school?.address ? <span>{school.address}</span> : null}{school?.city ? <span>{school.city}</span> : null}{school?.country ? <span>{school.country}</span> : <span>Burkina Faso</span>}<span className="report-card-national-motto">La Patrie ou la mort, nous vaincrons !</span>{school?.phone ? <span>{school.phone}</span> : null}{school?.email ? <span>{school.email}</span> : null}</div>
          </div>
          <div className="report-card-title-row"><div><p>Résultats scolaires</p><h2>BULLETIN DE NOTES</h2></div><div className="report-card-period"><strong>{periodLabel(report.academic_periods?.name)}</strong><span>Année scolaire {report.school_years?.name ?? '—'}</span></div></div>
        </header>

        <section className="report-card-student">
          <div className="report-card-student-name"><span>Élève</span><strong>{student?.last_name} {student?.first_name}</strong></div>
          <div><span>Matricule</span><strong>{student?.student_number ?? '—'}</strong></div>
          <div><span>Classe</span><strong>{report.classes?.name ?? '—'}{report.classes?.code ? ` · ${report.classes.code}` : ''}</strong></div>
          <div><span>Date de naissance</span><strong>{displayDate(student?.date_of_birth)}</strong></div>
          <div><span>Lieu de naissance</span><strong>{student?.place_of_birth ?? '—'}</strong></div>
          <div><span>Sexe</span><strong>{gender(student?.gender)}</strong></div>
          <div><span>Code bulletin</span><strong>{report.id.slice(0, 8).toUpperCase()}</strong></div>
        </section>

        {isPrimary ? <table className="report-card-table report-card-primary-table"><thead><tr><th>Matières</th><th>Notes</th><th>Rang</th><th>Matières</th><th>Notes</th><th>Rang</th></tr></thead><tbody>{subjectItems.length ? Array.from({ length: primaryRowCount }, (_, index) => { const rightItem = subjectItems[index + primaryRowCount]; return <tr key={subjectItems[index]?.id ?? index}><td><strong>{subjectName(subjectItems[index]?.subjects)}</strong></td><td>{primaryNote(subjectItems[index])}</td><td>{ordinal(subjectItems[index]?.rank)}</td><td><strong>{rightItem ? subjectName(rightItem.subjects) : '—'}</strong></td><td>{rightItem ? primaryNote(rightItem) : '—'}</td><td>{rightItem ? ordinal(rightItem.rank) : '—'}</td></tr> }) : <tr><td className="report-card-empty" colSpan={6}>Aucune note publiée pour cette période.</td></tr>}</tbody></table> : <table className="report-card-table"><thead><tr><th>Matières</th><th>Moyenne / 20</th><th>Coef.</th><th>Points pondérés</th><th>Rang matière</th><th>Appréciation</th></tr></thead><tbody>{subjectItems.map((item: any) => <tr key={item.id}><td><strong>{item.subjects?.name ?? '—'}</strong>{item.teacher_comment ? <small>{item.teacher_comment}</small> : null}</td><td>{number(item.average)}</td><td>{number(item.coefficient)}</td><td>{number(Number(item.average ?? 0) * Number(item.coefficient ?? 0))}</td><td>{ordinal(item.rank)}</td><td>{appreciation(item.average)}</td></tr>)}{!subjectItems.length ? <tr><td className="report-card-empty" colSpan={6}>Aucune note publiée pour cette période.</td></tr> : null}</tbody>{subjectItems.length ? <tfoot><tr><th colSpan={2}>Total des points pondérés</th><td>{number(coefficientTotal)} coef.</td><td colSpan={3}>{number(totalPoints)} / {number(coefficientTotal * 20)}</td></tr></tfoot> : null}</table>}

        <section className="report-card-results">
          <div className="report-card-average"><span>Moyenne générale</span><strong>{number(isPrimary && report.general_average != null ? report.general_average / 2 : report.general_average)} <small>/ {isPrimary ? 10 : 20}</small></strong><em>{appreciation(report.general_average)}</em></div>
          {isPrimary ? <div className="report-card-class-statistics"><div><span>Rang en classe</span><strong>{ordinal(report.rank)}{report.rank ? ` sur ${classAverages.length} élèves` : ''}</strong></div><div><span>Moyenne de la classe</span><strong>{primaryAverage(classAverage)}</strong></div><div><span>Meilleure moyenne</span><strong>{primaryAverage(maxAverage)}</strong></div><div><span>Moyenne la plus faible</span><strong>{primaryAverage(minAverage)}</strong></div></div> : <div><span>Rang en classe</span><strong>{ordinal(report.rank)}{report.rank ? ` sur ${classAverages.length} élèves` : ''}</strong></div>}
          <div className="report-card-decision"><span>Décision</span><strong>{decision ?? 'À renseigner'}</strong></div>
        </section>

        {report.overall_observation ? <section className="report-card-observation"><span>Observation générale</span><p>{report.overall_observation}</p></section> : null}
        <footer className="report-card-signatures"><div><span>Kombissiri le {issueDate}</span><strong>Le Professeur</strong><b>{classTeacher ? `${classTeacher.last_name} ${classTeacher.first_name}` : 'À renseigner'}</b></div><div><strong>Le parent / tuteur</strong></div><div><strong>Le Directeur des Études</strong><b>Séni ILBOUDO</b></div></footer>
        <div className="report-card-footer-note">Document {report.status === 'published' ? 'officiel' : 'provisoire — brouillon'} · {school?.short_name || schoolName}</div>
      </article>

      {partnerReport ? <article className="report-card-paper report-card-partner">
        <header className="report-card-header"><div className="report-card-brand"><img src={logo} alt="" /><div><h1>{schoolName}</h1><p className="report-card-cycle">Cycle : {cycle ?? 'Primaire'}</p><p className="report-card-motto">{motto}</p></div><div className="report-card-school-contact">{school?.address ? <span>{school.address}</span> : null}{school?.city ? <span>{school.city}</span> : null}{school?.country ? <span>{school.country}</span> : <span>Burkina Faso</span>}<span className="report-card-national-motto">La Patrie ou la mort, nous vaincrons !</span>{school?.phone ? <span>{school.phone}</span> : null}{school?.email ? <span>{school.email}</span> : null}</div></div><div className="report-card-title-row"><div><p>Résultats scolaires</p><h2>BULLETIN DE NOTES</h2></div><div className="report-card-period"><strong>{periodLabel(report.academic_periods?.name)}</strong><span>{report.school_years?.name}</span></div></div></header>
        <section className="report-card-student"><div className="report-card-student-name"><span>Élève</span><strong>{partnerStudent?.last_name} {partnerStudent?.first_name}</strong></div><div><span>Matricule</span><strong>{partnerStudent?.student_number ?? '—'}</strong></div><div><span>Classe</span><strong>{report.classes?.name ?? '—'}{report.classes?.code ? ` · ${report.classes.code}` : ''}</strong></div><div><span>Date de naissance</span><strong>{displayDate(partnerStudent?.date_of_birth)}</strong></div><div><span>Lieu de naissance</span><strong>{partnerStudent?.place_of_birth ?? '—'}</strong></div><div><span>Sexe</span><strong>{gender(partnerStudent?.gender)}</strong></div><div><span>Code bulletin</span><strong>{partnerReport.id.slice(0, 8).toUpperCase()}</strong></div></section>
        {isPrimary ? <table className="report-card-table report-card-primary-table"><thead><tr><th>Matières</th><th>Notes</th><th>Rang</th><th>Matières</th><th>Notes</th><th>Rang</th></tr></thead><tbody>{partnerSubjectList.length ? Array.from({ length: partnerPrimaryRowCount }, (_, index) => { const rightItem = partnerSubjectList[index + partnerPrimaryRowCount]; return <tr key={partnerSubjectList[index]?.id ?? index}><td><strong>{subjectName(partnerSubjectList[index]?.subjects)}</strong></td><td>{primaryNote(partnerSubjectList[index])}</td><td>{ordinal(partnerSubjectList[index]?.rank)}</td><td><strong>{rightItem ? subjectName(rightItem.subjects) : '—'}</strong></td><td>{rightItem ? primaryNote(rightItem) : '—'}</td><td>{rightItem ? ordinal(rightItem.rank) : '—'}</td></tr> }) : <tr><td className="report-card-empty" colSpan={6}>Aucune note publiée pour cette période.</td></tr>}</tbody></table> : <table className="report-card-table"><thead><tr><th>Matières</th><th>Moyenne / 20</th><th>Coef.</th><th>Rang</th><th>Appréciation</th></tr></thead><tbody>{partnerSubjectList.map((item: any) => <tr key={item.id}><td><strong>{item.subjects?.name ?? '—'}</strong></td><td>{number(item.average)}</td><td>{number(item.coefficient)}</td><td>{ordinal(item.rank)}</td><td>{appreciation(item.average)}</td></tr>)}</tbody></table>}
        <section className="report-card-results"><div className="report-card-average"><span>Moyenne générale</span><strong>{number(isPrimary && partnerReport.general_average != null ? partnerReport.general_average / 2 : partnerReport.general_average)} <small>/ {isPrimary ? 10 : 20}</small></strong><em>{appreciation(partnerReport.general_average)}</em></div>{isPrimary ? <div className="report-card-class-statistics"><div><span>Rang en classe</span><strong>{ordinal(partnerReport.rank)} sur {classAverages.length}</strong></div><div><span>Moyenne de la classe</span><strong>{primaryAverage(classAverage)}</strong></div><div><span>Meilleure moyenne</span><strong>{primaryAverage(maxAverage)}</strong></div><div><span>Moyenne la plus faible</span><strong>{primaryAverage(minAverage)}</strong></div></div> : <div><span>Rang en classe</span><strong>{ordinal(partnerReport.rank)} sur {classAverages.length}</strong></div>}<div className="report-card-decision"><span>Décision</span><strong>{partnerReport.decision ?? (Number(partnerReport.general_average) >= 10 ? 'Admis(e)' : 'Échoué')}</strong></div></section>
        <footer className="report-card-signatures"><div><span>Kombissiri le {issueDate}</span><strong>Le Professeur</strong><b>{classTeacher ? `${classTeacher.last_name} ${classTeacher.first_name}` : 'À renseigner'}</b></div><div><strong>Le parent / tuteur</strong></div><div><strong>Le Directeur des Études</strong><b>Séni ILBOUDO</b></div></footer><div className="report-card-footer-note">Document {report.status === 'published' ? 'officiel' : 'provisoire — brouillon'} · {school?.short_name || schoolName}</div>
      </article> : null}

      <section className="card report-card-controls no-print">
        <p>Le bulletin primaire présente les moyennes sur 10, les rangs par matière et le rang en classe. Recalculez les rangs avant l’impression si des notes ont été corrigées. Le brouillon reste imprimable avant la clôture.</p>
        <div className="actions">
          {report.status !== 'published' ? <form action={recalculateReportCardRanks}><input type="hidden" name="id" value={report.id} /><button className="button button-secondary" type="submit">Calculer le rang général et les rangs par matière</button></form> : null}
          {report.status !== 'published' ? <form action={publishReportCard}><input type="hidden" name="id" value={report.id} /><button className="button button-primary" type="submit" disabled={!periodClosed}>Publier le bulletin</button></form> : <span className="badge">Bulletin publié</span>}
          {!periodClosed && report.status !== 'published' ? <span className="badge">Clôturez la période de la classe avant publication.</span> : null}
        </div>
      </section>
    </main>
  )
}
