'use client'

import { useState } from 'react'

export function PrintReportCards({ reports, className }: { reports: { id: string }[]; className: string }) {
  const [printing, setPrinting] = useState(false)

  async function printAll() {
    if (!reports.length || printing) return
    const printWindow = window.open('', '_blank', 'width=1100,height=800')
    if (!printWindow) {
      window.alert('Autorisez les fenêtres contextuelles pour imprimer les bulletins.')
      return
    }
    setPrinting(true)
    printWindow.document.write('<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Bulletins</title></head><body><p>Préparation des bulletins…</p></body></html>')
    printWindow.document.close()

    try {
      const pages = await Promise.all(reports.map(async ({ id }) => {
        const response = await fetch(`/pedagogie/bulletins/${encodeURIComponent(id)}`)
        if (!response.ok) throw new Error('Un bulletin n’a pas pu être chargé.')
        const html = await response.text()
        const document = new DOMParser().parseFromString(html, 'text/html')
        const paper = document.querySelector('.report-card-paper')
        if (!paper) throw new Error('Un bulletin est indisponible.')
        return paper.outerHTML
      }))

      const stylesheets = [...document.querySelectorAll('link[rel="stylesheet"]')]
        .map((link) => `<link rel="stylesheet" href="${(link as HTMLLinkElement).href}">`).join('')
      printWindow.document.open()
      printWindow.document.write(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Bulletins — ${className}</title>${stylesheets}<style>body{margin:12mm}.report-card-paper{break-after:page;page-break-after:always}.report-card-paper:last-child{break-after:auto;page-break-after:auto}@media print{body{margin:0}}</style></head><body>${pages.join('')}<script>window.addEventListener('load',()=>{window.focus();window.print()})<\/script></body></html>`)
      printWindow.document.close()
    } catch (error) {
      printWindow.close()
      window.alert(error instanceof Error ? error.message : 'Impossible de préparer les bulletins.')
    } finally {
      setPrinting(false)
    }
  }

  return <button className="button button-primary" type="button" onClick={printAll} disabled={!reports.length || printing}>
    {printing ? 'Préparation…' : `Imprimer tous les bulletins (${reports.length})`}
  </button>
}
