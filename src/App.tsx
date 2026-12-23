import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { LazyMotion, MotionConfig, domMax } from 'motion/react'
import { BrowserRouter } from 'react-router'
import { AppRoutes } from '@/app/router'
import { AuthProvider } from '@/features/auth/AuthContext'
import { LanguageProvider } from '@/features/preferences/LanguageProvider'
import { ThemeProvider } from '@/features/preferences/ThemeProvider'
import { PwaProvider } from '@/features/pwa/PwaContext'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 1000 * 60 * 60 * 24,
      networkMode: 'offlineFirst',
      retry: 1,
    },
  },
})

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <LazyMotion features={domMax}>
        <ThemeProvider>
          <LanguageProvider>
            <QueryClientProvider client={queryClient}>
              <AuthProvider>
                <PwaProvider>
                  <BrowserRouter>
                    <AppRoutes />
                  </BrowserRouter>
                </PwaProvider>
              </AuthProvider>
            </QueryClientProvider>
          </LanguageProvider>
        </ThemeProvider>
      </LazyMotion>
    </MotionConfig>
  )
}

export default App
