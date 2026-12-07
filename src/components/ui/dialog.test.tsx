import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Dialog } from '@/components/ui/dialog'

describe('Dialog', () => {
  it('renders via portal into document.body and closes on outside click or Escape', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()

    const { container } = render(
      <header className="sticky top-0 backdrop-blur-xs">
        <Dialog open onClose={onClose} title="Reminders" description="Active items">
          <p>Dialog body content</p>
        </Dialog>
      </header>,
    )

    // Dialog should be portaled directly under document.body, NOT trapped inside <header>
    const dialog = screen.getByRole('dialog')
    expect(container.contains(dialog)).toBe(false)
    expect(document.body.contains(dialog)).toBe(true)

    // Clicking inside body does not close
    await user.click(screen.getByText('Dialog body content'))
    expect(onClose).not.toHaveBeenCalled()

    // Clicking the backdrop closes the dialog
    const backdrop = dialog.firstElementChild as HTMLElement
    await user.click(backdrop)
    expect(onClose).toHaveBeenCalledTimes(1)

    // Pressing Escape closes the dialog
    await user.keyboard('{Escape}')
    expect(onClose).toHaveBeenCalledTimes(2)
  })
})
