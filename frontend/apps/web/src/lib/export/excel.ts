import type { Row, Sheet } from 'write-excel-file/browser'
import { buildReport, reportFileName, type ReportScope } from './reportData'

/** In the browser build, images would be File | Blob | ArrayBuffer. We use none. */
type XlsxSheet = Sheet<File | Blob | ArrayBuffer>

/**
 * One worksheet per table. Money lands as real numbers with a rupee format so
 * the sheet can be summed, not just read.
 */
export async function exportExcel(scope: ReportScope): Promise<void> {
  const { default: writeXlsxFile } = await import('write-excel-file/browser')
  const report = buildReport(scope)

  const used: string[] = []
  const sheets: XlsxSheet[] = report.tables.map((table) => {
    const header: Row = table.head.map((label) => ({
      value: label,
      fontWeight: 'bold',
      backgroundColor: '#1E5178',
      color: '#FFFFFF',
      wrap: true,
    }))

    const body: Row[] = table.rows.map((row): Row =>
      row.map((cell, index) => {
        if (typeof cell === 'number') {
          return table.moneyColumns?.includes(index)
            ? { type: Number, value: cell, format: '#,##0.00', align: 'right' }
            : { type: Number, value: cell }
        }
        // An empty string would render as a quote-prefixed blank; leave it out.
        return cell === '' ? null : { type: String, value: cell, wrap: true }
      }),
    )

    const name = uniqueSheetName(table.title, used)
    used.push(name)

    return {
      sheet: name,
      data: [header, ...body],
      stickyRowsCount: 1,
      columns: table.head.map((label, index) => ({
        width: table.moneyColumns?.includes(index) ? 14 : Math.min(60, Math.max(12, label.length + 10)),
      })),
    }
  })

  if (!sheets.length) {
    sheets.push({
      sheet: 'Empty',
      data: [[{ value: 'Nothing to export yet', fontWeight: 'bold' }]],
      columns: [{ width: 30 }],
    })
  }

  await writeXlsxFile(sheets).toFile(reportFileName(scope, 'xlsx'))
}

/** Excel sheet names cap at 31 characters, ban : \ / ? * [ ] and must be unique. */
function uniqueSheetName(title: string, taken: string[]): string {
  const base = title.replace(/[:\\/?*[\]]/g, ' ').slice(0, 31) || 'Sheet'
  if (!taken.includes(base)) return base
  for (let i = 2; ; i += 1) {
    const candidate = `${base.slice(0, 30 - String(i).length)} ${i}`
    if (!taken.includes(candidate)) return candidate
  }
}
