import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { PartPurchaseFormDialog } from '@/features/part-purchases/PartPurchaseFormDialog'
import { LanguageProvider } from '@/features/preferences/LanguageProvider'

describe('PartPurchaseFormDialog', () => {
  it('auto-calculates total cost from quantity and unit price and submits valid purchase data', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined)
    const onClose = vi.fn()

    render(
      <LanguageProvider>
        <PartPurchaseFormDialog
          open
          onClose={onClose}
          maintenanceRecords={[]}
          defaultCurrency="IDR"
          onSubmit={onSubmit}
        />
      </LanguageProvider>,
    )

    fireEvent.change(screen.getByLabelText(/Item Name/i), {
      target: { value: 'Denso Iridium Spark Plug' },
    })
    fireEvent.change(screen.getByLabelText(/Quantity/i), {
      target: { value: '4' },
    })
    fireEvent.change(screen.getByLabelText(/Unit Price/i), {
      target: { value: '125000' },
    })

    const totalInput = screen.getByLabelText(/Total Cost/i) as HTMLInputElement
    expect(totalInput.value).toBe('500000')

    fireEvent.change(screen.getByLabelText(/Store \/ Marketplace/i), {
      target: { value: 'Official Denso Store' },
    })

    fireEvent.click(screen.getByRole('button', { name: /Save Purchase/i }))

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledTimes(1)
    })

    expect(onSubmit.mock.calls[0][0].values).toMatchObject({
      itemName: 'Denso Iridium Spark Plug',
      category: 'spare_part',
      quantity: 4,
      unitPrice: 125000,
      totalCost: 500000,
      currencyCode: 'IDR',
      vendorOrStore: 'Official Denso Store',
      linkedServiceRecordId: null,
    })
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})
