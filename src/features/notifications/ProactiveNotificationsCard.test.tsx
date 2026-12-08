import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ProactiveNotificationsCard } from '@/features/notifications/ProactiveNotificationsCard'
import { LanguageProvider } from '@/features/preferences/LanguageProvider'

const mockMutatePrefs = vi.fn()
const mockSendTest = vi.fn()

vi.mock('@/features/auth/useAuth', () => ({
  useAuth: () => ({
    user: { id: 'user-1', email: 'owner@example.com' },
    isConfigured: true,
  }),
}))

vi.mock('@/features/notifications/hooks', () => ({
  notificationKeys: {
    prefs: (id: string) => ['notification_preferences', id],
    subCount: (id: string) => ['push_subscriptions_count', id],
    channelStatus: ['notification_channel_status'],
  },
  useNotificationPreferences: () => ({
    data: {
      userId: 'user-1',
      webPushEnabled: false,
      emailEnabled: true,
      notifyDaysBefore: [7, 1],
      notifyKmBefore: 500,
      preferredHourWib: 8,
      preferredLanguage: 'en',
      updatedAt: null,
    },
    isLoading: false,
  }),
  usePushSubscriptionCount: () => ({ data: 1 }),
  useNotificationChannelStatus: () => ({
    data: {
      vapidPublicKey: 'BMz_test_public_key',
      vapidConfigured: true,
      brevoConfigured: false,
    },
  }),
  useUpdateNotificationPreferences: () => ({
    mutateAsync: mockMutatePrefs,
    isPending: false,
  }),
  useSendTestNotification: () => ({
    mutateAsync: mockSendTest,
    isPending: false,
  }),
}))

function renderCard() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <LanguageProvider>
        <ProactiveNotificationsCard />
      </LanguageProvider>
    </QueryClientProvider>,
  )
}

describe('ProactiveNotificationsCard', () => {
  afterEach(() => {
    cleanup()
  })

  beforeEach(() => {
    mockMutatePrefs.mockReset()
    mockSendTest.mockReset()
    window.localStorage.setItem('autosense.language', 'en')
  })

  it('renders proactive notification controls, active email, and saves updated rules', async () => {
    mockMutatePrefs.mockResolvedValue({
      userId: 'user-1',
      webPushEnabled: false,
      emailEnabled: true,
      notifyDaysBefore: [7],
      notifyKmBefore: 750,
      preferredHourWib: 8,
      preferredLanguage: 'en',
      updatedAt: '2026-12-08T01:00:00Z',
    })

    renderCard()
    const user = userEvent.setup()

    expect(screen.getByText('Proactive Notifications')).toBeInTheDocument()
    expect(screen.getByText(/owner@example\.com/)).toBeInTheDocument()
    expect(screen.getByText('Email server not configured')).toBeInTheDocument()

    const kmInput = screen.getByLabelText('Mileage threshold before due (km)')
    await user.clear(kmInput)
    await user.type(kmInput, '750')

    await user.click(screen.getByRole('button', { name: 'Save Notification Rules' }))

    await waitFor(() => {
      expect(mockMutatePrefs).toHaveBeenCalledWith(
        expect.objectContaining({
          emailEnabled: true,
          notifyKmBefore: 750,
        }),
      )
    })

    expect(await screen.findByText('Proactive notification preferences saved.')).toBeInTheDocument()
  })

  it('displays clear test notification feedback including Brevo not_configured status', async () => {
    mockSendTest.mockResolvedValue({
      ok: true,
      vapidConfigured: true,
      brevoConfigured: false,
      webPush: {
        status: 'sent',
        sentCount: 1,
        removedStaleCount: 0,
        message: 'Web Push notification sent to 1 device(s).',
      },
      email: {
        status: 'not_configured',
        message:
          'Brevo email is not configured on the server yet (BREVO_API_KEY & BREVO_SENDER_EMAIL). Web Push works independently.',
      },
    })

    renderCard()
    const user = userEvent.setup()

    await user.click(screen.getByRole('button', { name: 'Send Test Notification' }))

    expect(await screen.findByText('Test Notification Result')).toBeInTheDocument()
    expect(screen.getByText(/Web Push notification sent to 1 device\(s\)\./)).toBeInTheDocument()
    expect(screen.getByText(/Brevo email is not configured on the server yet/)).toBeInTheDocument()
  })
})
