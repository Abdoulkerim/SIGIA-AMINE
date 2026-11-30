import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { canManageFinance } from '@/lib/auth/finance-access'
import { loadFinanceDirectory, type FinanceStudent } from '@/lib/finance/finance-directory'
import { fetchAllRows } from '@/lib/supabase/fetch-all-rows'
import { FinanceStudentFilters } from '@/components/finance-student-filters'

const money = (n: unknown) => `${Number(n ?? 0).toLocaleString('fr-FR')} FCFA`

type PaymentRow = {
  id: string
  payment_number: string
  payment_date: string
  amount: number | string
  method: string
  status: string
  reference: string | null
  student_id: string | null
}

type PaymentRecord = PaymentRow & { student: FinanceStudent | null }

export default async function PaymentsPage({ searchParams }: { searchParams: Promise<{ error?: string; created?: string; cycle?: string; classId?: string }> }) {
  const q = await searchParams
  const supabase = await createClient()
  const [paymentsResult, invoicesResult, chargesResult, allocationsResult, summary, directory, canEdit] = await Promise.all([
    fetchAllRows<PaymentRow>(() => supabase.from('payments').select('id,payment_number,payment_date,amount,method,status,reference,student_id').order('payment_date', { ascending: false }).order('id')),
    fetchAllRows<{ id: string; student_id: string | null; total: number | string; status: string }>(() => supabase.from('invoices').select('id,student_id,total,status').order('id')),
    fetchAllRows<{ id: string; student_id: string; amount_due: number | string; status: string }>(() => supabase.from('student_charges').select('id,student_id,amount_due,status').order('id')),
    fetchAllRows<{ invoice_id: string | null; student_charge_id: string | null; amount: number | string }>(() => supabase.from('payment_allocations').select('invoice_id,student_charge_id,amount').order('id')),
    supabase.rpc('get_payment_summary'),
    loadFinanceDirectory(supabase),
    canManageFinance(),
  ])
  const students = new Map((directory.data?.students ?? []).map((student) => [student.id, student]))
  const enrollments = directory.data?.enrollments ?? []
  const cycles = [...new Set(enrollments.map((enrollment) => enrollment.education_stage).filter((cycle): cycle is string => Boolean(cycle)))].sort()
  const selectedCycle = cycles.includes(q.cycle ?? '') ? q.cycle ?? '' : ''
  const selectedClassId = (directory.data?.classes ?? []).some((schoolClass) => schoolClass.id === q.classId) ? q.classId ?? '' : ''
  const hasStudentFilter = Boolean(selectedCycle || selectedClassId)
  const matchingStudentIds = new Set(enrollments
    .filter((enrollment) => (!selectedCycle || enrollment.education_stage === selectedCycle)
      && (!selectedClassId || enrollment.class_id === selectedClassId))
    .map((enrollment) => enrollment.student_id))
  const payments: PaymentRecord[] = paymentsResult.data.map((payment) => ({
    ...payment,
    student: payment.student_id ? students.get(payment.student_id) ?? null : null,
  }))
  const visiblePayments = payments.filter((payment) => !hasStudentFilter || Boolean(payment.student_id && matchingStudentIds.has(payment.student_id)))
  const paymentGroupsByStudent = new Map<string, { student: FinanceStudent | null; payments: PaymentRecord[]; totalPaid: number }>()
  for (const payment of visiblePayments) {
    const key = payment.student_id ?? 'unassigned'
    let group = paymentGroupsByStudent.get(key)
    if (!group) {
      group = { student: payment.student, payments: [], totalPaid: 0 }
      paymentGroupsByStudent.set(key, group)
    }
    group.payments.push(payment)
    if (payment.status === 'paid') group.totalPaid += Number(payment.amount)
  }
  const paymentGroups = [...paymentGroupsByStudent.entries()]
    .map(([studentId, group]) => ({ studentId, ...group }))
    .sort((left, right) => {
      const leftName = left.student ? `${left.student.last_name} ${left.student.first_name}` : left.studentId
      const rightName = right.student ? `${right.student.last_name} ${right.student.first_name}` : right.studentId
      return leftName.localeCompare(rightName, 'fr')
    })

  const balanceError = invoicesResult.error ?? chargesResult.error ?? allocationsResult.error
  const paidByInvoice = new Map<string, number>()
  const paidByCharge = new Map<string, number>()
  for (const allocation of allocationsResult.data) {
    if (allocation.invoice_id) {
      paidByInvoice.set(allocation.invoice_id, (paidByInvoice.get(allocation.invoice_id) ?? 0) + Number(allocation.amount))
    } else if (allocation.student_charge_id) {
      paidByCharge.set(allocation.student_charge_id, (paidByCharge.get(allocation.student_charge_id) ?? 0) + Number(allocation.amount))
    }
  }
  const balancesByStudent = new Map<string, { totalDue: number; remaining: number }>()
  function addStudentBalance(studentId: string | null, amountDue: number | string, amountPaid: number) {
    if (!studentId) return
    const due = Number(amountDue)
    const balance = balancesByStudent.get(studentId) ?? { totalDue: 0, remaining: 0 }
    balance.totalDue += due
    balance.remaining += Math.max(0, due - amountPaid)
    balancesByStudent.set(studentId, balance)
  }
  for (const invoice of invoicesResult.data) {
    if (invoice.status !== 'cancelled') addStudentBalance(invoice.student_id, invoice.total, paidByInvoice.get(invoice.id) ?? 0)
  }
  for (const charge of chargesResult.data) {
    if (charge.status !== 'cancelled') addStudentBalance(charge.student_id, charge.amount_due, paidByCharge.get(charge.id) ?? 0)
  }
  const fullyPaidStudents = balanceError ? [] : [...balancesByStudent.entries()]
    .filter(([studentId, balance]) => balance.totalDue > 0 && balance.remaining <= 0.005
      && (!hasStudentFilter || matchingStudentIds.has(studentId)))
    .map(([studentId, balance]) => ({
      studentId,
      student: students.get(studentId) ?? null,
      totalDue: balance.totalDue,
      paymentCount: paymentGroupsByStudent.get(studentId)?.payments.filter((payment) => payment.status === 'paid').length ?? 0,
    }))
    .sort((left, right) => {
      const leftName = left.student ? `${left.student.last_name} ${left.student.first_name}` : left.studentId
      const rightName = right.student ? `${right.student.last_name} ${right.student.first_name}` : right.studentId
      return leftName.localeCompare(rightName, 'fr')
    })

  return <main className="page"><div className="page-header"><div><h1 className="page-title">Paiements & reçus</h1><p className="page-subtitle">Encaissements, références et reçus des élèves.</p></div>{canEdit ? <Link className="button button-primary" href="/finance/paiements/nouveau">Enregistrer un paiement</Link> : null}</div>
    {q.error ? <p className="error">{q.error}</p> : null}{q.created ? <p className="success">Paiement enregistré et reçu généré.</p> : null}
    {paymentsResult.error ? <p className="error">Impossible de charger la liste complète des paiements : {paymentsResult.error.message}</p> : null}
    {directory.error ? <p className="error">{directory.error}</p> : null}
    <FinanceStudentFilters cycles={cycles} classes={directory.data?.classes ?? []} selectedCycle={selectedCycle} selectedClassId={selectedClassId} />
    <section className="card" style={{ marginBottom: 16 }}>
      <h2 style={{ marginTop: 0 }}>Élèves ayant réglé la totalité de leurs frais ({balanceError ? '—' : fullyPaidStudents.length})</h2>
      {balanceError ? <p className="error">Impossible de vérifier les soldes des élèves : {balanceError.message}</p> : fullyPaidStudents.length ? <div className="table-wrap"><table><thead><tr><th>Élève</th><th>N° élève</th><th>Total réglé</th><th>Paiements encaissés</th></tr></thead><tbody>{fullyPaidStudents.map((item) => <tr key={item.studentId}><td>{item.student ? `${item.student.first_name} ${item.student.last_name}` : `Élève (${item.studentId})`}</td><td>{item.student?.student_number ?? '—'}</td><td>{money(item.totalDue)}</td><td>{item.paymentCount}</td></tr>)}</tbody></table></div> : <p className="empty">Aucun élève n’a encore réglé la totalité des frais enregistrés.</p>}
    </section>
    {summary.error ? <p className="error">Impossible de charger le cumul des paiements : {summary.error.message}</p> : <section className="grid grid-2" style={{ marginBottom: 16 }}>
      <article className="card"><div className="stat-label">Cumul des paiements encaissés</div><div className="stat-value">{money(summary.data?.total_paid)}</div><p className="page-subtitle">Total des paiements au statut « payé » pour cet établissement.</p></article>
      <article className="card"><div className="stat-label">Encaissements du jour</div><div className="stat-value">{money(summary.data?.received_today)}</div><p className="page-subtitle">Paiements enregistrés aujourd’hui au statut « payé ».</p></article>
    </section>}
    <section className="card"><h2 style={{ marginTop: 0 }}>Tous les paiements par élève</h2><div className="table-wrap"><table><thead><tr><th>Paiement</th><th>Élève</th><th>Date</th><th>Montant</th><th>Mode</th><th>Référence</th><th>Statut</th><th>Actions</th></tr></thead><tbody>{paymentGroups.flatMap((group) => [
      <tr key={`student-${group.studentId}`}><th colSpan={8} scope="rowgroup"><div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}><span>{group.student ? `${group.student.first_name} ${group.student.last_name} · ${group.student.student_number}` : group.studentId === 'unassigned' ? 'Paiements sans élève associé' : `Élève (${group.studentId})`} · {group.payments.length} {group.payments.length === 1 ? 'paiement' : 'paiements'}</span><span>Total encaissé : {money(group.totalPaid)}</span></div></th></tr>,
      ...group.payments.map((payment) => <tr key={payment.id}><td>{payment.payment_number}</td><td>{payment.student ? `${payment.student.student_number} · ${payment.student.first_name} ${payment.student.last_name}` : '—'}</td><td>{new Date(payment.payment_date).toLocaleString('fr-FR')}</td><td>{money(payment.amount)}</td><td>{payment.method}</td><td>{payment.reference ?? '—'}</td><td><span className="badge">{payment.status}</span></td><td><div className="actions"><Link className="button button-secondary" href={`/finance/paiements/${payment.id}/recu`}>Imprimer le reçu</Link>{canEdit ? <Link className="button button-secondary" href={`/finance/paiements/${payment.id}/modifier`}>Modifier</Link> : null}</div></td></tr>),
    ])}</tbody></table></div>{!visiblePayments.length ? <p className="empty">{hasStudentFilter ? 'Aucun paiement trouvé pour ces filtres.' : 'Aucun paiement visible.'}</p> : null}</section>
  </main>
}
