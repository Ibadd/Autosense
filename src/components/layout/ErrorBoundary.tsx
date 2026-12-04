import { Component, type ErrorInfo, type ReactNode } from 'react'
import { AlertTriangle, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useLanguage } from '@/features/preferences/useLanguage'

interface ErrorBoundaryInnerProps {
  children: ReactNode
  title: string
  description: string
  retryLabel: string
  reloadLabel: string
}

interface ErrorBoundaryState {
  hasError: boolean
  errorMessage: string | null
}

class ErrorBoundaryInner extends Component<ErrorBoundaryInnerProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    errorMessage: null,
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || null,
    }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('AutoSense UI error boundary caught an error:', error, info)
  }

  private handleReset = () => {
    this.setState({ hasError: false, errorMessage: null })
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children
    }

    return (
      <div className="flex min-h-[50vh] items-center justify-center p-4">
        <Card className="w-full max-w-md">
          <CardHeader>
            <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-status-overdue text-status-overdue-foreground">
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            </div>
            <CardTitle>{this.props.title}</CardTitle>
            <CardDescription>{this.props.description}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {this.state.errorMessage ? (
              <p className="rounded-md bg-muted px-3 py-2 font-mono text-xs text-muted-foreground">
                {this.state.errorMessage}
              </p>
            ) : null}
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={this.handleReset}>
                {this.props.retryLabel}
              </Button>
              <Button onClick={() => window.location.reload()}>
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                {this.props.reloadLabel}
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    )
  }
}

export function ErrorBoundary({ children }: { children: ReactNode }) {
  const { t } = useLanguage()

  return (
    <ErrorBoundaryInner
      title={t.common.errorBoundaryTitle}
      description={t.common.errorBoundaryDesc}
      retryLabel={t.common.retry}
      reloadLabel={t.common.reloadPage}
    >
      {children}
    </ErrorBoundaryInner>
  )
}
