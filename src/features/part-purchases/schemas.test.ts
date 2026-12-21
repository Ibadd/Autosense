import { describe, expect, it } from 'vitest'
import { partPurchaseSchema } from '@/features/part-purchases/schemas'

describe('partPurchaseSchema', () => {
  it('accepts valid self-purchased item input and normalizes optional fields', () => {
    const parsed = partPurchaseSchema.parse({
      itemName: '  KYB Shock Absorber  ',
      category: 'spare_part',
      purchaseDate: '2026-12-15',
      quantity: '2',
      unitPrice: '450000',
      totalCost: '900000',
      currencyCode: ' idr ',
      vendorOrStore: '  Tokopedia  ',
      brandOrPartNumber: '   ',
      notes: '',
      linkedServiceRecordId: '',
    })

    expect(parsed).toEqual({
      itemName: 'KYB Shock Absorber',
      category: 'spare_part',
      purchaseDate: '2026-12-15',
      quantity: 2,
      unitPrice: 450000,
      totalCost: 900000,
      currencyCode: 'IDR',
      vendorOrStore: 'Tokopedia',
      brandOrPartNumber: null,
      notes: null,
      linkedServiceRecordId: null,
    })
  })

  it('rejects quantity <= 0, negative prices, and invalid category or date', () => {
    const result = partPurchaseSchema.safeParse({
      itemName: '',
      category: 'invalid_cat',
      purchaseDate: '12/15/2026',
      quantity: '0',
      unitPrice: '-50',
      totalCost: '-100',
      currencyCode: 'ID',
    })

    expect(result.success).toBe(false)
    if (!result.success) {
      const fields = result.error.issues.map((i) => i.path[0])
      expect(fields).toContain('itemName')
      expect(fields).toContain('category')
      expect(fields).toContain('purchaseDate')
      expect(fields).toContain('quantity')
      expect(fields).toContain('unitPrice')
      expect(fields).toContain('totalCost')
      expect(fields).toContain('currencyCode')
    }
  })
})
