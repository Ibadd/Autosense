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
