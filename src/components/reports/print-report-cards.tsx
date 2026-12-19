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
      const pages: string[] = []
      for (const [index, { id }] of reports.entries()) {
        printWindow.document.body.innerHTML = `<p>Chargement du bulletin ${index + 1} sur ${reports.length}…</p>`
        const response = await fetch(`/pedagogie/bulletins/${encodeURIComponent(id)}`, {
          credentials: 'same-origin',
          cache: 'no-store',
          signal: AbortSignal.timeout(30000),
          headers: { Accept: 'text/html' },
        })
        if (!response.ok) throw new Error(`Le bulletin ${index + 1} n’a pas pu être chargé (HTTP ${response.status}).`)
        const html = await response.text()
        const document = new DOMParser().parseFromString(html, 'text/html')
        const paper = document.querySelector('.report-card-paper')
        if (!paper) throw new Error(`Le bulletin ${index + 1} est indisponible. Rechargez la page et vérifiez votre connexion.`)
        pages.push(paper.outerHTML)
      }

      const stylesheets = [...document.querySelectorAll('link[rel="stylesheet"]')]
        .map((link) => `<link rel="stylesheet" href="${(link as HTMLLinkElement).href}">`).join('')
      printWindow.document.open()
      printWindow.document.write(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Bulletins — ${className}</title>${stylesheets}<style>body{margin:12mm}.report-card-paper{break-after:page;page-break-after:always}.report-card-paper:last-child{break-after:auto;page-break-after:auto}@media print{body{margin:0}}</style></head><body>${pages.join('')}<script>window.addEventListener('load',()=>{window.focus();window.print()})<\/script></body></html>`)
      printWindow.document.close()
    } catch (error) {
      const message = error instanceof DOMException && error.name === 'TimeoutError'
        ? 'Le chargement des bulletins a expiré. Vérifiez votre connexion, puis réessayez.'
        : error instanceof Error ? error.message : 'Impossible de préparer les bulletins.'
      printWindow.document.body.innerHTML = `<p style="font:16px Arial,sans-serif;color:#9b1c1c;padding:24px">${message}</p>`
    } finally {
      setPrinting(false)
    }
  }

  return <button className="button button-primary" type="button" onClick={printAll} disabled={!reports.length || printing}>
    {printing ? 'Préparation…' : `Imprimer tous les bulletins (${reports.length})`}
  </button>
}
