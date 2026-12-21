import {
  buildUnifiedExpenses,
  calculateUnifiedExpenses,
  type ExpenseSummaryReport,
  type UnifiedExpenseSummaryReport,
} from '@/lib/expense-engine'
import { formatCurrency, formatDate, formatOdometer, formatVehicleTitle } from '@/lib/format'
import type { AppLanguage } from '@/lib/i18n/translations'
import type { EvaluatedSchedule } from '@/lib/maintenance-engine'
import type {
  DiagnosticSession,
  MaintenanceRecord,
  ObdImportSession,
  OdometerReading,
  PartPurchase,
  Vehicle,
} from '@/types/domain'

export interface VehicleDossierInput {
  vehicle: Vehicle
  readings: OdometerReading[]
  evaluatedSchedules: EvaluatedSchedule[]
  records: MaintenanceRecord[]
  partPurchases?: PartPurchase[]
  expenseReport: ExpenseSummaryReport
  unifiedExpenseReport?: UnifiedExpenseSummaryReport
  obdSessions: ObdImportSession[]
  diagnosticSessions: DiagnosticSession[]
  language: AppLanguage
  generatedAtIso?: string
}

function escapeHtml(value: string | number | null | undefined): string {
  const str = value === null || value === undefined ? '' : String(value)
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export function buildVehicleDossierJson(input: VehicleDossierInput): string {
  const generatedAt = input.generatedAtIso ?? new Date().toISOString()
  const partPurchases = input.partPurchases ?? []
  const unifiedReport =
    input.unifiedExpenseReport ??
    calculateUnifiedExpenses(buildUnifiedExpenses(input.records, partPurchases))

  const payload = {
    format: 'autosense-vehicle-dossier-v1',
    generatedAt,
    vehicle: input.vehicle,
    odometerReadings: input.readings,
    schedules: input.evaluatedSchedules.map((e) => ({
      ...e.schedule,
      calculatedStatus: e.status,
      nextDueOdometerKm: e.mileage.nextDueOdometerKm,
      remainingKm: e.mileage.remainingKm,
      nextDueDate: e.time.nextDueDate,
      remainingDays: e.time.remainingDays,
    })),
    maintenanceRecords: input.records,
    partPurchases,
    expenseTotalsByCurrency: unifiedReport.currencies.map((code) => ({
      currencyCode: code,
      totalAmount: unifiedReport.byCurrency[code]?.totalAmount ?? 0,
      workshopTotal: unifiedReport.byCurrency[code]?.workshopTotal ?? 0,
      selfPurchasedTotal: unifiedReport.byCurrency[code]?.selfPurchasedTotal ?? 0,
      recordCount: unifiedReport.byCurrency[code]?.recordCount ?? 0,
      workshopCount: unifiedReport.byCurrency[code]?.workshopCount ?? 0,
      selfPurchasedCount: unifiedReport.byCurrency[code]?.selfPurchasedCount ?? 0,
    })),
    obdSessions: input.obdSessions.map((s) => ({
      id: s.id,
      recordedAt: s.recordedAt,
      sourceApp: s.sourceApp,
      rowCount: s.rowCount,
      dtcCodes: s.dtcCodes,
      summaryMetrics: s.summaryMetrics,
      notes: s.notes,
    })),
    diagnosticSessions: input.diagnosticSessions.map((d) => ({
      id: d.id,
      createdAt: d.createdAt,
      safetyTriage: d.safetyTriage,
      symptoms: d.symptoms,
      dtcCodes: d.dtcCodes,
      summary: d.aiResult.summary,
    })),
  }
  return JSON.stringify(payload, null, 2)
}

export function buildVehicleDossierHtml(input: VehicleDossierInput): string {
  const title = formatVehicleTitle(input.vehicle)
  const generatedAt = (input.generatedAtIso ?? new Date().toISOString()).slice(0, 10)
  const latestReading = input.readings[0] ?? null
  const isId = input.language === 'id'

  const scheduleRows = input.evaluatedSchedules
    .map((item) => {
      const intervalParts: string[] = []
      if (item.schedule.intervalKm) {
        intervalParts.push(`${item.schedule.intervalKm.toLocaleString()} km`)
      }
      if (item.schedule.intervalMonths) {
        intervalParts.push(`${item.schedule.intervalMonths} ${isId ? 'bln' : 'mo'}`)
      }
      return `<tr>
        <td>${escapeHtml(item.schedule.itemName)}</td>
        <td>${escapeHtml(item.schedule.category ?? '—')}</td>
        <td>${escapeHtml(intervalParts.join(' / ') || '—')}</td>
        <td>${escapeHtml(item.status.replace(/_/g, ' '))}</td>
        <td>${escapeHtml(item.schedule.scheduleSourceNote ?? '—')}</td>
      </tr>`
    })
    .join('\n')

  const recordRows = input.records
    .map((rec) => {
      const costText =
        rec.costAmount !== null && rec.currencyCode
          ? formatCurrency(rec.costAmount, rec.currencyCode, input.language)
          : '—'
      return `<tr>
        <td>${escapeHtml(formatDate(rec.serviceDate, input.language))}</td>
        <td>${escapeHtml(rec.title)}</td>
        <td>${escapeHtml(rec.odometerKm !== null ? formatOdometer(rec.odometerKm, input.language) : '—')}</td>
        <td>${escapeHtml(rec.workshopName ?? '—')}</td>
        <td>${escapeHtml(costText)}</td>
      </tr>`
    })
    .join('\n')

  const partPurchases = input.partPurchases ?? []
  const unifiedReport =
    input.unifiedExpenseReport ??
    calculateUnifiedExpenses(buildUnifiedExpenses(input.records, partPurchases))

  const partPurchaseRows = partPurchases
    .map((part) => {
      const costText = formatCurrency(part.totalCost, part.currencyCode, input.language)
      const itemDetail = part.brandOrPartNumber
        ? `${part.itemName} (${part.brandOrPartNumber})`
        : part.itemName
      return `<tr>
        <td>${escapeHtml(formatDate(part.purchaseDate, input.language))}</td>
        <td>${escapeHtml(itemDetail)}</td>
        <td>${escapeHtml(part.category.replace(/_/g, ' '))}</td>
        <td>${escapeHtml(part.vendorOrStore ?? '—')}</td>
        <td>${escapeHtml(part.quantity)}</td>
        <td>${escapeHtml(costText)}</td>
      </tr>`
    })
    .join('\n')

  const expenseBadges = unifiedReport.currencies
    .map((code) => {
      const summary = unifiedReport.byCurrency[code]
      if (!summary) return ''
      const totalStr = formatCurrency(summary.totalAmount, code, input.language)
      const breakdownStr =
        summary.selfPurchasedTotal > 0
          ? ` (${isId ? 'Bengkel' : 'Workshop'}: ${formatCurrency(summary.workshopTotal, code, input.language)} · ${isId ? 'Beli Sendiri' : 'Self-Purchased'}: ${formatCurrency(summary.selfPurchasedTotal, code, input.language)})`
          : ''
      return `<span class="pill">${escapeHtml(totalStr + breakdownStr)}</span>`
    })
    .filter(Boolean)
    .join(' ')

  return `<!doctype html>
<html lang="${input.language}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>AutoSense Dossier — ${escapeHtml(title)}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #111827; margin: 24px auto; max-width: 920px; padding: 0 16px; line-height: 1.5; }
    h1 { margin: 0 0 4px; font-size: 24px; }
    h2 { margin: 28px 0 10px; font-size: 16px; border-bottom: 1px solid #e5e7eb; padding-bottom: 6px; }
    .meta { color: #6b7280; font-size: 13px; margin-bottom: 18px; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 10px; margin-bottom: 18px; }
    .card { border: 1px solid #e5e7eb; border-radius: 8px; padding: 10px 12px; background: #f9fafb; }
    .card-label { font-size: 11px; text-transform: uppercase; color: #6b7280; }
    .card-value { font-size: 15px; font-weight: 600; margin-top: 2px; }
    .pill { display: inline-block; padding: 2px 8px; border-radius: 999px; background: #eef2ff; color: #3730a3; font-size: 12px; font-weight: 600; margin-right: 6px; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th, td { text-align: left; padding: 8px; border-bottom: 1px solid #e5e7eb; vertical-align: top; }
    th { background: #f3f4f6; font-weight: 600; }
    .notice { margin-top: 28px; font-size: 12px; color: #6b7280; border-top: 1px solid #e5e7eb; padding-top: 12px; }
    @media print { body { margin: 0; } .no-print { display: none; } }
  </style>
</head>
<body>
  <header>
    <h1>${escapeHtml(title)} — ${isId ? 'Laporan Riwayat Perawatan' : 'Vehicle Maintenance Dossier'}</h1>
    <p class="meta">AutoSense · ${isId ? 'Dibuat' : 'Generated'}: ${escapeHtml(generatedAt)} · ${escapeHtml(input.vehicle.licensePlate ?? (isId ? 'Tanpa plat nomor' : 'No plate recorded'))}</p>
  </header>

  <section class="grid">
    <div class="card">
      <div class="card-label">${isId ? 'Odometer Terbaru' : 'Latest Odometer'}</div>
      <div class="card-value">${escapeHtml(latestReading ? formatOdometer(latestReading.odometerKm, input.language) : '—')}</div>
    </div>
    <div class="card">
      <div class="card-label">${isId ? 'Mesin & Transmisi' : 'Engine & Transmission'}</div>
      <div class="card-value">${escapeHtml([input.vehicle.engine, input.vehicle.transmission].filter(Boolean).join(' · ') || '—')}</div>
    </div>
    <div class="card">
      <div class="card-label">${isId ? 'Catatan Servis' : 'Service Records'}</div>
      <div class="card-value">${input.records.length}</div>
    </div>
    <div class="card">
      <div class="card-label">${isId ? 'Total Pengeluaran' : 'Recorded Expenses'}</div>
      <div class="card-value">${expenseBadges || '—'}</div>
    </div>
  </section>

  <h2>${isId ? 'Jadwal Perawatan' : 'Maintenance Schedules'} (${input.evaluatedSchedules.length})</h2>
  ${
    input.evaluatedSchedules.length === 0
      ? `<p class="meta">${isId ? 'Belum ada jadwal perawatan tercatat.' : 'No maintenance schedules configured.'}</p>`
      : `<table>
          <thead><tr>
            <th>${isId ? 'Item' : 'Item'}</th>
            <th>${isId ? 'Kategori' : 'Category'}</th>
            <th>${isId ? 'Interval' : 'Interval'}</th>
            <th>${isId ? 'Status' : 'Status'}</th>
            <th>${isId ? 'Sumber / Catatan' : 'Source Note'}</th>
          </tr></thead>
          <tbody>${scheduleRows}</tbody>
        </table>`
  }

  <h2>${isId ? 'Riwayat Servis' : 'Service History'} (${input.records.length})</h2>
  ${
    input.records.length === 0
      ? `<p class="meta">${isId ? 'Belum ada riwayat servis tercatat.' : 'No service records logged.'}</p>`
      : `<table>
          <thead><tr>
            <th>${isId ? 'Tanggal' : 'Date'}</th>
            <th>${isId ? 'Pekerjaan' : 'Service'}</th>
            <th>${isId ? 'Odometer' : 'Odometer'}</th>
            <th>${isId ? 'Bengkel' : 'Workshop'}</th>
            <th>${isId ? 'Biaya' : 'Cost'}</th>
          </tr></thead>
          <tbody>${recordRows}</tbody>
        </table>`
  }

  <h2>${isId ? 'Pembelian Spare Part / Item Beli Sendiri' : 'Self-Purchased Parts &amp; Items'} (${partPurchases.length})</h2>
  ${
    partPurchases.length === 0
      ? `<p class="meta">${isId ? 'Belum ada pembelian spare part mandiri tercatat.' : 'No self-purchased parts logged.'}</p>`
      : `<table>
          <thead><tr>
            <th>${isId ? 'Tanggal' : 'Date'}</th>
            <th>${isId ? 'Item' : 'Item'}</th>
            <th>${isId ? 'Kategori' : 'Category'}</th>
            <th>${isId ? 'Toko / Marketplace' : 'Store / Vendor'}</th>
            <th>${isId ? 'Jml' : 'Qty'}</th>
            <th>${isId ? 'Total' : 'Total'}</th>
          </tr></thead>
          <tbody>${partPurchaseRows}</tbody>
        </table>`
  }

  <p class="notice">
    ${
      isId
        ? 'Laporan ini disusun dari data yang dicatat pemilik di AutoSense. Tidak menggantikan inspeksi mekanik profesional.'
        : 'Compiled from owner-maintained AutoSense records. This report does not replace a professional mechanical inspection.'
    }
  </p>
</body>
</html>`
}
