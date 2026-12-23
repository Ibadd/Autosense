import type { Page, Route } from '@playwright/test'

export const MOCK_USER_ID = '00000000-0000-4000-8000-000000000001'
export const MOCK_VEHICLE_ID = '11111111-1111-4111-8111-111111111111'
export const MOCK_SCHEDULE_OIL_ID = '22222222-2222-4222-8222-222222222221'
export const MOCK_SCHEDULE_BRAKE_ID = '22222222-2222-4222-8222-222222222222'
export const MOCK_RECORD_ID = '33333333-3333-4333-8333-333333333331'
export const MOCK_PART_PURCHASE_ID = '44444444-4444-4444-8444-444444444441'

function createMockJwt(expiresAtSec: number): string {
  const encode = (obj: Record<string, unknown>) =>
    Buffer.from(JSON.stringify(obj)).toString('base64url')

  const header = encode({ alg: 'HS256', typ: 'JWT' })
  const payload = encode({
    aud: 'authenticated',
    exp: expiresAtSec,
    sub: MOCK_USER_ID,
    email: 'driver@autosense.test',
    role: 'authenticated',
  })

  return `${header}.${payload}.mock-signature`
}

function buildMockSession() {
  const nowSec = Math.floor(Date.now() / 1000)
  const expiresAt = nowSec + 3600
  const user = {
    id: MOCK_USER_ID,
    aud: 'authenticated',
    role: 'authenticated',
    email: 'driver@autosense.test',
    email_confirmed_at: '2026-01-01T00:00:00.000Z',
    phone: '',
    app_metadata: { provider: 'email', providers: ['email'] },
    user_metadata: {},
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
  }

  return {
    access_token: createMockJwt(expiresAt),
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: expiresAt,
    refresh_token: 'mock-refresh-token',
    user,
  }
}

const MOCK_VEHICLES = [
  {
    id: MOCK_VEHICLE_ID,
    owner_id: MOCK_USER_ID,
    make: 'Honda',
    model: 'Civic',
    model_year: 2022,
    nickname: 'Civic RS',
    license_plate: 'B 1234 AS',
    variant: 'RS Turbo',
    engine: '1.5L VTEC Turbo',
    transmission: 'CVT',
    fuel_type: 'Gasoline',
    created_at: '2026-01-10T08:00:00.000Z',
    updated_at: '2026-01-10T08:00:00.000Z',
  },
]

const MOCK_ODOMETER_READINGS = [
  {
    id: '55555555-5555-4555-8555-555555555553',
    owner_id: MOCK_USER_ID,
    vehicle_id: MOCK_VEHICLE_ID,
    maintenance_record_id: null,
    reading_date: '2026-12-01',
    odometer_km: 24500,
    source: 'manual',
    notes: 'Monthly check',
    created_at: '2026-12-01T08:00:00.000Z',
  },
  {
    id: '55555555-5555-4555-8555-555555555552',
    owner_id: MOCK_USER_ID,
    vehicle_id: MOCK_VEHICLE_ID,
    maintenance_record_id: MOCK_RECORD_ID,
    reading_date: '2026-10-15',
    odometer_km: 20000,
    source: 'service_record',
    notes: 'Logged with service',
    created_at: '2026-10-15T08:00:00.000Z',
  },
  {
    id: '55555555-5555-4555-8555-555555555551',
    owner_id: MOCK_USER_ID,
    vehicle_id: MOCK_VEHICLE_ID,
    maintenance_record_id: null,
    reading_date: '2026-08-01',
    odometer_km: 16200,
    source: 'manual',
    notes: 'Initial reading',
    created_at: '2026-08-01T08:00:00.000Z',
  },
]

const MOCK_SCHEDULES = [
  {
    id: MOCK_SCHEDULE_OIL_ID,
    owner_id: MOCK_USER_ID,
    vehicle_id: MOCK_VEHICLE_ID,
    item_name: 'Engine Oil Change',
    category: 'Fluids & Filters',
    interval_km: 5000,
    interval_months: 6,
    due_soon_threshold_km: 500,
    due_soon_threshold_days: 14,
    baseline_last_service_date: '2026-10-15',
    baseline_last_service_odometer_km: 20000,
    schedule_source_note: 'Owner manual',
    is_active: true,
    created_at: '2026-01-12T08:00:00.000Z',
    updated_at: '2026-01-12T08:00:00.000Z',
  },
  {
    id: MOCK_SCHEDULE_BRAKE_ID,
    owner_id: MOCK_USER_ID,
    vehicle_id: MOCK_VEHICLE_ID,
    item_name: 'Front Brake Pads',
    category: 'Brakes',
    interval_km: 20000,
    interval_months: 24,
    due_soon_threshold_km: 1000,
    due_soon_threshold_days: 30,
    baseline_last_service_date: '2026-02-01',
    baseline_last_service_odometer_km: 10000,
    schedule_source_note: 'Owner manual',
    is_active: true,
    created_at: '2026-01-12T08:05:00.000Z',
    updated_at: '2026-01-12T08:05:00.000Z',
  },
]

const MOCK_RECORDS = [
  {
    id: MOCK_RECORD_ID,
    owner_id: MOCK_USER_ID,
    vehicle_id: MOCK_VEHICLE_ID,
    maintenance_schedule_id: MOCK_SCHEDULE_OIL_ID,
    service_date: '2026-10-15',
    odometer_km: 20000,
    title: '20k Km Full Service',
    category: 'Fluids & Filters',
    description: 'Oil, oil filter, and multi-point inspection',
    workshop_name: 'Honda Nusantara Workshop',
    cost_amount: 1450000,
    currency_code: 'IDR',
    is_completed: true,
    receipt_path: null,
    notes: 'Smooth running',
    created_at: '2026-10-15T10:00:00.000Z',
    updated_at: '2026-10-15T10:00:00.000Z',
  },
]

const MOCK_PART_PURCHASES = [
  {
    id: MOCK_PART_PURCHASE_ID,
    user_id: MOCK_USER_ID,
    vehicle_id: MOCK_VEHICLE_ID,
    item_name: 'Bosch Aerotwin Wiper Blade',
    category: 'wiper',
    purchase_date: '2026-11-10',
    quantity: 2,
    unit_price: 175000,
    total_cost: 350000,
    currency_code: 'IDR',
    vendor_or_store: 'Tokopedia Official Store',
    brand_or_part_number: 'Bosch 3397007297',
    notes: 'Front pair replacement',
    receipt_url: null,
    linked_service_record_id: null,
    created_at: '2026-11-10T09:00:00.000Z',
    updated_at: '2026-11-10T09:00:00.000Z',
  },
]

const MOCK_PROFILE = {
  user_id: MOCK_USER_ID,
  default_currency: 'IDR',
  default_due_soon_km: 500,
  default_due_soon_days: 14,
  reminders_enabled: true,
  browser_notifications_enabled: false,
  plan_tier: 'free',
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-01-01T00:00:00.000Z',
}

const MOCK_NOTIFICATION_PREFS = {
  user_id: MOCK_USER_ID,
  web_push_enabled: false,
  email_enabled: false,
  notify_days_before: [7, 1],
  notify_km_before: 500,
  preferred_hour_wib: 8,
  preferred_language: 'en',
  updated_at: '2026-01-01T00:00:00.000Z',
}

async function fulfillJson(route: Route, body: unknown, status = 200, extraHeaders?: Record<string, string>) {
  await route.fulfill({
    status,
    contentType: 'application/json',
    headers: {
      'access-control-allow-origin': '*',
      ...extraHeaders,
    },
    body: JSON.stringify(body),
  })
}

/**
 * Intercepts all Supabase auth, REST, Edge Function, and Storage endpoints
 * so E2E tests remain 100% deterministic and offline from live Supabase.
 */
export async function setupSupabaseMocks(page: Page) {
  const session = buildMockSession()

  await page.route('**/*.supabase.co/**', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const path = url.pathname
    const accept = request.headers()['accept'] ?? ''
    const expectsObject = accept.includes('application/vnd.pgrst.object+json')

    if (request.method() === 'OPTIONS') {
      await route.fulfill({ status: 204 })
      return
    }

    // Auth endpoints
    if (path.startsWith('/auth/v1/token')) {
      await fulfillJson(route, session)
      return
    }
    if (path.startsWith('/auth/v1/user')) {
      await fulfillJson(route, session.user)
      return
    }
    if (path.startsWith('/auth/v1/logout')) {
      await route.fulfill({ status: 204 })
      return
    }

    // REST endpoints
    if (path.startsWith('/rest/v1/vehicles')) {
      await fulfillJson(route, expectsObject ? MOCK_VEHICLES[0] : MOCK_VEHICLES)
      return
    }
    if (path.startsWith('/rest/v1/odometer_readings')) {
      await fulfillJson(route, expectsObject ? MOCK_ODOMETER_READINGS[0] : MOCK_ODOMETER_READINGS)
      return
    }
    if (path.startsWith('/rest/v1/maintenance_schedules')) {
      await fulfillJson(route, expectsObject ? MOCK_SCHEDULES[0] : MOCK_SCHEDULES)
      return
    }
    if (path.startsWith('/rest/v1/maintenance_records')) {
      await fulfillJson(route, expectsObject ? MOCK_RECORDS[0] : MOCK_RECORDS)
      return
    }
    if (path.startsWith('/rest/v1/part_purchases')) {
      await fulfillJson(route, expectsObject ? MOCK_PART_PURCHASES[0] : MOCK_PART_PURCHASES)
      return
    }
    if (path.startsWith('/rest/v1/user_profiles')) {
      await fulfillJson(route, expectsObject ? MOCK_PROFILE : [MOCK_PROFILE])
      return
    }
    if (path.startsWith('/rest/v1/notification_preferences')) {
      await fulfillJson(route, expectsObject ? MOCK_NOTIFICATION_PREFS : [MOCK_NOTIFICATION_PREFS])
      return
    }
    if (path.startsWith('/rest/v1/push_subscriptions')) {
      await fulfillJson(route, [], 200, { 'content-range': '0-0/0' })
      return
    }
    if (path.startsWith('/rest/v1/ai_usage_logs')) {
      await fulfillJson(route, [])
      return
    }

    // Edge Functions
    if (path.startsWith('/functions/v1/send-test-notification')) {
      await fulfillJson(route, {
        vapidPublicKey: null,
        vapidConfigured: false,
        brevoConfigured: false,
      })
      return
    }

    // Storage
    if (path.startsWith('/storage/v1/')) {
      await fulfillJson(route, { signedURL: '/mock-receipt.pdf' })
      return
    }

    // Safe fallback for any other Supabase REST table
    await fulfillJson(route, expectsObject ? null : [])
  })
}

export async function signInWithMockAccount(page: Page) {
  await page.goto('/login')
  await page.getByLabel('Email').fill('driver@autosense.test')
  await page.getByLabel('Password').fill('password123')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await page.waitForURL('**/dashboard')
}
