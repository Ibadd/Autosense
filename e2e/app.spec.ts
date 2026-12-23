import { expect, test } from '@playwright/test'
import { setupSupabaseMocks, signInWithMockAccount } from './mocks/supabaseMock'

test.describe('AutoSense Public & Theme Smoke', () => {
  test('renders login cleanly, toggles ID/EN language, and runs ThemeRevealToggle without pageerror', async ({
    page,
  }) => {
    const pageErrors: Error[] = []
    page.on('pageerror', (err) => pageErrors.push(err))

    await setupSupabaseMocks(page)
    await page.goto('/login')

    // Login screen renders cleanly
    await expect(page.getByRole('heading', { name: 'Sign in to AutoSense' })).toBeVisible()
    await expect(page.getByLabel('Email')).toBeVisible()
    await expect(page.getByLabel('Password')).toBeVisible()

    // Toggle language EN -> ID -> EN
    await page.getByRole('button', { name: 'Switch language' }).click()
    await expect(page.locator('html')).toHaveAttribute('lang', 'id')
    await expect(page.getByRole('heading', { name: 'Masuk ke AutoSense' })).toBeVisible()

    await page.getByRole('button', { name: 'Ganti bahasa' }).click()
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    await expect(page.getByRole('heading', { name: 'Sign in to AutoSense' })).toBeVisible()

    // Toggle ThemeRevealToggle dark -> light without error
    await page.getByRole('button', { name: 'Switch to dark mode' }).click()
    await expect(page.locator('html')).toHaveClass(/\bdark\b/)

    await page.getByRole('button', { name: 'Switch to light mode' }).click()
    await expect(page.locator('html')).not.toHaveClass(/\bdark\b/)

    expect(pageErrors).toEqual([])
  })
})

test.describe('AutoSense Authenticated Core Flows (Desktop)', () => {
  test('walks Dashboard, My Garage, Maintenance, Expenses 3-way filter, and Settings PalettePicker', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop-chromium', 'Desktop-only core flow')

    const pageErrors: Error[] = []
    page.on('pageerror', (err) => pageErrors.push(err))

    await setupSupabaseMocks(page)
    await signInWithMockAccount(page)

    // 1. Dashboard: KPI cards, VehicleHealthGauge, and charts render
    await expect(page.getByRole('heading', { level: 1, name: /Civic RS/i })).toBeVisible()

    const kpiSection = page.locator('section[aria-label="Vehicle summary metrics"]')
    await expect(kpiSection).toBeVisible()
    await expect(kpiSection.getByText('Current Odometer')).toBeVisible()
    await expect(kpiSection.getByText('Upcoming Maintenance')).toBeVisible()
    await expect(kpiSection.getByText('Overdue Items')).toBeVisible()
    await expect(kpiSection.getByText('Maintenance Spend')).toBeVisible()

    const healthSection = page.locator('section[aria-label="Vehicle health and spending"]')
    await expect(healthSection).toBeVisible()
    await expect(healthSection.getByRole('img', { name: /Vehicle Health Score/i })).toBeVisible()

    const breakdownSection = page.locator('section[aria-label="Cost breakdown and odometer trend"]')
    await expect(breakdownSection).toBeVisible()
    await expect(breakdownSection.locator('svg').first()).toBeVisible()

    // 2. Navigate to My Garage
    const primaryNav = page.getByRole('navigation', { name: 'Primary' })
    await primaryNav.getByRole('link', { name: 'My Garage' }).click()
    await expect(page).toHaveURL(/\/garage$/)
    await expect(page.getByRole('heading', { level: 1, name: 'My Garage' })).toBeVisible()
    await expect(page.getByText('B 1234 AS')).toBeVisible()

    // 3. Navigate to Maintenance
    await primaryNav.getByRole('link', { name: 'Maintenance' }).click()
    await expect(page).toHaveURL(/\/maintenance$/)
    await expect(page.getByRole('heading', { level: 1, name: 'Maintenance' })).toBeVisible()
    await expect(page.getByText('Engine Oil Change').first()).toBeVisible()
    await expect(page.getByText('Front Brake Pads').first()).toBeVisible()

    // 4. Navigate to Expenses and verify 3-way filter (All / Workshop / Self-Purchased) & Self-Purchased item
    await primaryNav.getByRole('link', { name: 'Expenses' }).click()
    await expect(page).toHaveURL(/\/expenses$/)
    await expect(page.getByRole('heading', { level: 1, name: 'Expenses' })).toBeVisible()

    const sourceFilterGroup = page.getByRole('group', { name: 'Filter by expense source' })
    await expect(sourceFilterGroup).toBeVisible()

    const workshopCell = page.getByRole('cell', { name: /20k Km Full Service/i })
    const selfPartCell = page.getByRole('cell', { name: /Bosch Aerotwin Wiper Blade/i })

    // All: both workshop service and self-purchased spare part are visible
    await expect(workshopCell).toBeVisible()
    await expect(selfPartCell).toBeVisible()

    // Workshop only
    await sourceFilterGroup.getByRole('button', { name: 'Workshop' }).click()
    await expect(workshopCell).toBeVisible()
    await expect(selfPartCell).toHaveCount(0)

    // Self-Purchased only
    await sourceFilterGroup.getByRole('button', { name: 'Self-Purchased' }).click()
    await expect(selfPartCell).toBeVisible()
    await expect(workshopCell).toHaveCount(0)

    // Back to All
    await sourceFilterGroup.getByRole('button', { name: 'All' }).click()
    await expect(workshopCell).toBeVisible()
    await expect(selfPartCell).toBeVisible()

    // 5. Navigate to Settings and cycle all 4 PalettePicker palettes
    await primaryNav.getByRole('link', { name: 'Settings' }).click()
    await expect(page).toHaveURL(/\/settings$/)
    await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible()

    const paletteGroup = page.getByRole('radiogroup', { name: /Color palette/i })
    await expect(paletteGroup).toBeVisible()

    for (const [label, paletteId] of [
      ['Ocean', 'ocean'],
      ['Sage', 'sage'],
      ['Pastel', 'pastel'],
      ['Mono', 'mono'],
    ] as const) {
      await paletteGroup.getByRole('radio', { name: label }).click()
      await expect(page.locator('html')).toHaveAttribute('data-palette', paletteId)
    }

    expect(pageErrors).toEqual([])
  })
})

test.describe('AutoSense Mobile Layout (375x812)', () => {
  test('shows floating bottom dock, has no horizontal overflow, and navigates across tabs', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile-chromium', 'Mobile-only layout flow')

    const pageErrors: Error[] = []
    page.on('pageerror', (err) => pageErrors.push(err))

    await setupSupabaseMocks(page)
    await signInWithMockAccount(page)

    const mobileDock = page.getByRole('navigation', { name: 'Mobile navigation' })
    await expect(mobileDock).toBeVisible()

    const assertNoHorizontalOverflow = async () => {
      const overflow = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
      }))
      expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth)
    }

    // Dashboard overflow check
    await expect(page.getByRole('heading', { level: 1, name: /Civic RS/i })).toBeVisible()
    await assertNoHorizontalOverflow()

    // Navigate via floating bottom dock
    await mobileDock.getByRole('link', { name: 'My Garage' }).click()
    await expect(page).toHaveURL(/\/garage$/)
    await expect(page.getByRole('heading', { level: 1, name: 'My Garage' })).toBeVisible()
    await assertNoHorizontalOverflow()

    await mobileDock.getByRole('link', { name: 'Maintenance' }).click()
    await expect(page).toHaveURL(/\/maintenance$/)
    await expect(page.getByRole('heading', { level: 1, name: 'Maintenance' })).toBeVisible()
    await assertNoHorizontalOverflow()

    await mobileDock.getByRole('link', { name: 'Expenses' }).click()
    await expect(page).toHaveURL(/\/expenses$/)
    await expect(page.getByRole('heading', { level: 1, name: 'Expenses' })).toBeVisible()
    await assertNoHorizontalOverflow()

    await mobileDock.getByRole('link', { name: 'Settings' }).click()
    await expect(page).toHaveURL(/\/settings$/)
    await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible()
    await assertNoHorizontalOverflow()

    expect(pageErrors).toEqual([])
  })
})

test.describe('AutoSense Offline Write & Sync Queue', () => {
  test('queues odometer, service record, and self-purchased part offline then auto-syncs cleanly when back online', async ({
    page,
    context,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop-chromium', 'Desktop offline write E2E flow')

    const pageErrors: Error[] = []
    page.on('pageerror', (err) => pageErrors.push(err))

    const mock = await setupSupabaseMocks(page)
    await signInWithMockAccount(page)

    // Wait for dashboard data to hydrate & visit Expenses once so its lazy chunk and cache are hydrated offline
    await expect(page.getByRole('heading', { level: 1, name: /Civic RS/i })).toBeVisible({
      timeout: 15_000,
    })
    await expect(page.getByText('24,500 km').first()).toBeVisible()

    const primaryNav = page.getByRole('navigation', { name: 'Primary' })
    await primaryNav.getByRole('link', { name: 'Expenses' }).click()
    await expect(page).toHaveURL(/\/expenses$/)
    await expect(page.getByRole('heading', { level: 1, name: 'Expenses' })).toBeVisible({
      timeout: 15_000,
    })
    await expect(page.getByRole('cell', { name: /Bosch Aerotwin Wiper Blade/i })).toBeVisible()

    await primaryNav.getByRole('link', { name: 'Dashboard' }).click()
    await expect(page).toHaveURL(/\/dashboard$/)
    await expect(page.getByRole('heading', { level: 1, name: /Civic RS/i })).toBeVisible()

    // Go offline
    await context.setOffline(true)
    await expect(page.getByText(/You are offline/i)).toBeVisible()

    const sidebarQueue = page.locator('aside [data-testid="sync-queue-sidebar"]')

    // 1. Log Odometer offline
    await page.getByRole('button', { name: 'Update Odometer' }).first().click()
    await expect(page.getByText(/saved locally on this device/i)).toBeVisible()
    await page.getByLabel('Odometer (km)').fill('25200')
    await page.getByLabel('Notes').fill('Basement garage log')
    await page.getByRole('button', { name: 'Save Reading' }).click()

    // Optimistic entry appears with Pending sync badge & sidebar queue indicator shows 1 waiting
    await expect(page.getByText('25,200 km').first()).toBeVisible()
    await expect(page.locator('table').getByText('Pending sync').first()).toBeVisible()
    await expect(sidebarQueue.getByText('1 waiting to sync')).toBeVisible()
    await expect(sidebarQueue.getByRole('button', { name: 'Sync Now' })).toBeDisabled()

    // 2. Log Service Record offline and verify receipt upload is disabled with explanation
    await page.getByRole('button', { name: 'Log Service' }).first().click()
    await expect(page.getByLabel(/Receipt/i)).toBeDisabled()
    await expect(page.getByText(/Receipt photo upload is disabled offline/i)).toBeVisible()
    await page.getByLabel(/Maintenance Item \/ Title/i).fill('Offline Oil Top-Up')
    await page.getByLabel(/Item \/ Record Cost/i).fill('250000')
    await page.getByLabel('Odometer at Service (km)').fill('25250')
    await page.getByRole('button', { name: 'Save Service Record' }).click()

    await expect(page.getByText('Offline Oil Top-Up').first()).toBeVisible()
    await expect(sidebarQueue.getByText('2 waiting to sync')).toBeVisible()

    // 3. Navigate to Expenses and log a Self-Purchased Part offline
    await primaryNav.getByRole('link', { name: 'Expenses' }).click()
    await expect(page).toHaveURL(/\/expenses$/)

    await page.getByRole('button', { name: /Add Self-Purchased Part/i }).click()
    await expect(page.getByLabel(/Receipt/i)).toBeDisabled()
    await expect(page.getByText(/Receipt photo upload is disabled offline/i)).toBeVisible()
    await page.getByLabel('Item Name').fill('Offline Cabin Filter')
    await page.getByLabel('Unit Price').fill('120000')
    await page.getByRole('button', { name: 'Save Purchase' }).click()

    await expect(page.getByRole('cell', { name: /Offline Cabin Filter/i })).toBeVisible()
    await expect(sidebarQueue.getByText('3 waiting to sync')).toBeVisible()

    // Zero Supabase POSTs happened while offline
    expect(mock.postCounts).toEqual({
      odometer_readings: 0,
      maintenance_records: 0,
      part_purchases: 0,
    })

    // Go back online -> auto-sync flushes FIFO once per item
    await context.setOffline(false)

    // Wait for queue indicator and Pending sync badges to disappear after auto-sync
    await expect(sidebarQueue).toHaveCount(0, { timeout: 10_000 })
    await expect(page.getByText('Pending sync')).toHaveCount(0, { timeout: 10_000 })

    // Verify exact POST counts (no duplicate inserts; maintenance record had syncOdometer=true -> +1 odometer_readings)
    expect(mock.postCounts).toEqual({
      odometer_readings: 2,
      maintenance_records: 1,
      part_purchases: 1,
    })

    // Official synced records remain visible on Expenses and Dashboard
    await expect(page.getByRole('cell', { name: /Offline Cabin Filter/i })).toBeVisible()
    await expect(page.getByRole('cell', { name: /Offline Oil Top-Up/i })).toBeVisible()

    await primaryNav.getByRole('link', { name: 'Dashboard' }).click()
    await expect(page.getByText('25,250 km').first()).toBeVisible()
    await expect(page.getByText('Pending sync')).toHaveCount(0)

    expect(pageErrors).toEqual([])
  })

  test('renders mobile offline sync strip cleanly without horizontal overflow at 375x812', async ({
    page,
    context,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile-chromium', 'Mobile-only offline sync strip check')

    const pageErrors: Error[] = []
    page.on('pageerror', (err) => pageErrors.push(err))

    await setupSupabaseMocks(page)
    await signInWithMockAccount(page)

    await expect(page.getByRole('heading', { level: 1, name: /Civic RS/i })).toBeVisible({
      timeout: 15_000,
    })

    await context.setOffline(true)
    await page.getByRole('button', { name: 'Update Odometer' }).first().click()
    await page.getByLabel('Odometer (km)').fill('25300')
    await page.getByRole('button', { name: 'Save Reading' }).click()

    const mobileQueue = page.getByTestId('sync-queue-mobile')
    await expect(mobileQueue.getByText('1 waiting to sync')).toBeVisible()
    await expect(mobileQueue.getByRole('button', { name: 'Sync Now' })).toBeVisible()

    const overflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }))
    expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth)

    await context.setOffline(false)
    await expect(mobileQueue).toHaveCount(0, { timeout: 10_000 })
    expect(pageErrors).toEqual([])
  })
})
