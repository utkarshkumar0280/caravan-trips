import { buildReport, reportFileName, type ReportScope } from './reportData'

/**
 * jsPDF and autotable are only pulled in when someone actually exports, which
 * keeps them out of the initial bundle.
 */
export async function exportPdf(scope: ReportScope): Promise<void> {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ])

  const report = buildReport(scope)
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' })
  const pageWidth = doc.internal.pageSize.getWidth()

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(18)
  doc.text(report.title, 40, 48)

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(10)
  doc.setTextColor(100)
  doc.text(report.subtitle, 40, 66)
  doc.text(`Generated ${report.generatedAt}`, 40, 80)

  let startY = 104
  for (const table of report.tables) {
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(12)
    doc.setTextColor(30)

    // Start a new page if the heading would land at the very bottom.
    if (startY > doc.internal.pageSize.getHeight() - 110) {
      doc.addPage()
      startY = 56
    }
    doc.text(table.title, 40, startY)

    autoTable(doc, {
      startY: startY + 10,
      head: [table.head],
      body: table.rows.map((row) =>
        row.map((cell, index) =>
          typeof cell === 'number'
            ? table.moneyColumns?.includes(index)
              ? formatSheetMoney(cell)
              : String(cell)
            : cell,
        ),
      ),
      styles: { fontSize: 8, cellPadding: 4, overflow: 'linebreak', valign: 'top' },
      headStyles: { fillColor: [30, 81, 120], textColor: 255, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [242, 247, 251] },
      margin: { left: 40, right: 40 },
      columnStyles: Object.fromEntries(
        (table.moneyColumns ?? []).map((index) => [index, { halign: 'right' as const }]),
      ),
    })

    const finalY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY
    startY = (finalY ?? startY) + 32
  }

  const pages = doc.getNumberOfPages()
  for (let page = 1; page <= pages; page += 1) {
    doc.setPage(page)
    doc.setFontSize(8)
    doc.setTextColor(150)
    doc.text(
      `The Himalayan · page ${page} of ${pages} · amounts in rupees, estimates are marked`,
      pageWidth / 2,
      doc.internal.pageSize.getHeight() - 20,
      { align: 'center' },
    )
  }

  doc.save(reportFileName(scope, 'pdf'))
}

function formatSheetMoney(value: number): string {
  return value.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}
