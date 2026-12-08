import { describe, expect, it, vi } from 'vitest'
import {
  buildBrevoEmailPayload,
  buildDedupeKey,
  dispatchPushWithCleanup,
  evaluateProactiveTriggers,
  filterUnsentByDedupeKey,
  getWibDateString,
  isStalePushStatus,
  sendBrevoEmail,
  type MaintenanceRecordInput,
  type ScheduleRecordInput,
  type VehicleInput,
} from '@/lib/notifications/engine'

const sampleVehicle: VehicleInput = {
  id: 'veh-1',
  make: 'Toyota',
  model: 'Avanza',
  model_year: 2022,
  nickname: 'Family Car',
}

describe('proactive notification trigger engine', () => {
  it('computes WIB (UTC+7) date accurately across UTC midnight', () => {
    // 2026-12-08 18:30 UTC == 2026-12-09 01:30 WIB
    const date = new Date('2026-12-08T18:30:00.000Z')
    expect(getWibDateString(date)).toBe('2026-12-09')
  })

  it('triggers h-7, h-1, and km_threshold accurately', () => {
    const schedules: ScheduleRecordInput[] = [
      {
        id: 'sch-h7',
        vehicle_id: 'veh-1',
        item_name: 'Engine Oil',
        interval_km: 10_000,
        interval_months: 6,
        baseline_last_service_date: '2026-06-15',
        baseline_last_service_odometer_km: 40_000,
        is_active: true,
      },
      {
        id: 'sch-h1',
        vehicle_id: 'veh-1',
        item_name: 'Brake Fluid',
        interval_km: null,
        interval_months: 12,
        baseline_last_service_date: '2025-12-09',
        baseline_last_service_odometer_km: null,
        is_active: true,
      },
      {
        id: 'sch-km',
        vehicle_id: 'veh-1',
        item_name: 'Air Filter',
        interval_km: 5_000,
        interval_months: null,
        baseline_last_service_date: null,
        baseline_last_service_odometer_km: 45_000,
        is_active: true,
      },
      {
        id: 'sch-inactive',
        vehicle_id: 'veh-1',
        item_name: 'Spark Plugs',
        interval_km: 1_000,
        interval_months: 1,
        baseline_last_service_date: '2026-11-09',
        baseline_last_service_odometer_km: 49_000,
        is_active: false,
      },
    ]

    const records: MaintenanceRecordInput[] = []
    const matches = evaluateProactiveTriggers({
      vehicles: [sampleVehicle],
      schedules,
      records,
      latestOdometerByVehicle: { 'veh-1': 49_600 },
      notifyDaysBefore: [7, 1],
      notifyKmBefore: 500,
      todayWib: '2026-12-08',
    })

    // sch-h7: due 2026-12-15 (7 days left -> h-7) AND due at 50,000 km (400 km left <= 500 -> km_threshold)
    // sch-h1: due 2026-12-09 (1 day left -> h-1)
    // sch-km: due at 50,000 km (400 km left <= 500 -> km_threshold)
    // sch-inactive: ignored
    expect(matches.map((m) => `${m.scheduleId}:${m.triggerType}`)).toEqual([
      'sch-h7:h-7',
      'sch-h7:km_threshold',
      'sch-h1:h-1',
      'sch-km:km_threshold',
    ])
  })

  it('uses latest completed service record over older manual baseline', () => {
    const schedules: ScheduleRecordInput[] = [
      {
        id: 'sch-1',
        vehicle_id: 'veh-1',
        item_name: 'Engine Oil',
        interval_km: 5_000,
        interval_months: 6,
        baseline_last_service_date: '2026-06-09',
        baseline_last_service_odometer_km: 40_000,
        is_active: true,
      },
    ]
    const records: MaintenanceRecordInput[] = [
      {
        vehicle_id: 'veh-1',
        maintenance_schedule_id: 'sch-1',
        service_date: '2026-10-01',
        odometer_km: 48_000,
        is_completed: true,
        created_at: '2026-10-01T10:00:00Z',
      },
    ]

    const matches = evaluateProactiveTriggers({
      vehicles: [sampleVehicle],
      schedules,
      records,
      latestOdometerByVehicle: { 'veh-1': 49_000 },
      notifyDaysBefore: [7, 1],
      notifyKmBefore: 500,
      todayWib: '2026-12-08',
    })

    expect(matches).toHaveLength(0)
  })
})

describe('anti-spam deduplication', () => {
  it('builds deterministic daily dedupe keys and skips already sent items', () => {
    const key1 = buildDedupeKey({
      userId: 'user-1',
      scheduleId: 'sch-1',
      triggerType: 'h-7',
      channel: 'email',
      dateWib: '2026-12-08',
    })
    const key2 = buildDedupeKey({
      userId: 'user-1',
      scheduleId: 'sch-2',
      triggerType: 'h-1',
      channel: 'email',
      dateWib: '2026-12-08',
    })

    expect(key1).toBe('user-1:sch-1:h-7:email:2026-12-08')

    const existing = new Set([key1])
    const result = filterUnsentByDedupeKey(
      [
        { id: 'a', key: key1 },
        { id: 'b', key: key2 },
        { id: 'c', key: key2 },
      ],
      (item) => item.key,
      existing,
    )

    expect(result.unsent).toEqual([{ id: 'b', key: key2 }])
    expect(result.skippedCount).toBe(2)
  })
})

describe('Brevo email payload & graceful not_configured mode', () => {
  it('returns not_configured cleanly without calling fetch when secrets are missing', async () => {
    const fetchSpy = vi.fn()
    const res = await sendBrevoEmail(
      { apiKey: null, senderEmail: null, senderName: 'AutoSense' },
      (senderEmail, senderName) =>
        buildBrevoEmailPayload({
          toEmail: 'driver@example.com',
          senderEmail,
          senderName,
          language: 'id',
          appBaseUrl: 'https://autosense-red.vercel.app',
          items: [],
          isTest: true,
        }),
      fetchSpy as unknown as typeof fetch,
    )

    expect(res.status).toBe('not_configured')
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('builds localized HTML/text Brevo payload and sends via Brevo REST API', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ messageId: '<msg-123@brevo>' }), {
        status: 201,
        headers: { 'Content-Type': 'application/json' },
      }),
    )

    const result = await sendBrevoEmail(
      {
        apiKey: 'xkeysib-test',
        senderEmail: 'owner@gmail.com',
        senderName: 'AutoSense',
      },
      (senderEmail, senderName) =>
        buildBrevoEmailPayload({
          toEmail: 'driver@example.com',
          senderEmail,
          senderName,
          language: 'id',
          appBaseUrl: 'https://autosense-red.vercel.app',
          items: [
            {
              vehicleId: 'veh-1',
              vehicleLabel: 'Family Car (2022 Toyota Avanza)',
              scheduleId: 'sch-1',
              itemName: 'Ganti Oli Mesin',
              triggerType: 'h-7',
              nextDueDate: '2026-12-15',
              remainingDays: 7,
              nextDueOdometerKm: 50_000,
              remainingKm: 400,
            },
          ],
        }),
      fetchMock as unknown as typeof fetch,
    )

    expect(result).toEqual({ status: 'sent', messageId: '<msg-123@brevo>' })
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('https://api.brevo.com/v3/smtp/email')
    const parsedBody = JSON.parse(String(init.body)) as {
      subject: string
      htmlContent: string
      sender: { email: string; name: string }
    }
    expect(parsedBody.sender).toEqual({ email: 'owner@gmail.com', name: 'AutoSense' })
    expect(parsedBody.subject).toContain('Ganti Oli Mesin')
    expect(parsedBody.htmlContent).toContain('https://autosense-red.vercel.app/maintenance')
    expect(parsedBody.htmlContent).toContain('Family Car (2022 Toyota Avanza)')
  })
})

describe('Web Push stale subscription cleanup (404 / 410)', () => {
  it('identifies 404 and 410 as stale endpoints', () => {
    expect(isStalePushStatus(410)).toBe(true)
    expect(isStalePushStatus(404)).toBe(true)
    expect(isStalePushStatus(500)).toBe(false)
    expect(isStalePushStatus(undefined)).toBe(false)
  })

  it('automatically removes 410/404 subscriptions while delivering to healthy devices', async () => {
    const deleteStaleFn = vi.fn().mockResolvedValue(undefined)
    const sendFn = vi
      .fn()
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce({ statusCode: 410, message: 'Gone' })
      .mockRejectedValueOnce({ statusCode: 404, message: 'Not Found' })
      .mockRejectedValueOnce(new Error('Temporary network error'))

    const result = await dispatchPushWithCleanup({
      subscriptions: [
        { id: 'sub-ok', endpoint: 'https://push.example/1', p256dh: 'a', auth: 'b' },
        { id: 'sub-410', endpoint: 'https://push.example/2', p256dh: 'a', auth: 'b' },
        { id: 'sub-404', endpoint: 'https://push.example/3', p256dh: 'a', auth: 'b' },
        { id: 'sub-err', endpoint: 'https://push.example/4', p256dh: 'a', auth: 'b' },
      ],
      sendFn,
      deleteStaleFn,
    })

    expect(result.sentCount).toBe(1)
    expect(result.removedStaleIds).toEqual(['sub-410', 'sub-404'])
    expect(deleteStaleFn).toHaveBeenCalledTimes(2)
    expect(deleteStaleFn).toHaveBeenCalledWith('sub-410')
    expect(deleteStaleFn).toHaveBeenCalledWith('sub-404')
    expect(result.errors).toEqual(['Temporary network error'])
  })
})
