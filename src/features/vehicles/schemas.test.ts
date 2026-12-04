import { describe, expect, it } from 'vitest'
import { vehicleFormSchema } from '@/features/vehicles/schemas'

describe('vehicleFormSchema', () => {
  it('allows creating a vehicle with only make and model filled', () => {
    const parsed = vehicleFormSchema.parse({
      make: '  Honda ',
      model: ' Civic ',
      modelYear: '',
      nickname: '',
      licensePlate: '',
      variant: '',
      engine: '',
      transmission: '',
      fuelType: '',
      initialOdometerKm: '',
    })

    expect(parsed).toEqual({
      make: 'Honda',
      model: 'Civic',
      modelYear: null,
      nickname: null,
      licensePlate: null,
      variant: null,
      engine: null,
      transmission: null,
      fuelType: null,
      initialOdometerKm: null,
    })
  })

  it('parses valid model year and starting odometer', () => {
    const parsed = vehicleFormSchema.parse({
      make: 'Toyota',
      model: 'Corolla',
      modelYear: '2014',
      initialOdometerKm: '112400',
    })

    expect(parsed.modelYear).toBe(2014)
    expect(parsed.initialOdometerKm).toBe(112400)
  })

  it('rejects missing make, invalid year, or negative odometer', () => {
    expect(() => vehicleFormSchema.parse({ make: ' ', model: 'Corolla' })).toThrow()
    expect(() =>
      vehicleFormSchema.parse({ make: 'Toyota', model: 'Corolla', modelYear: '1850' }),
    ).toThrow()
    expect(() =>
      vehicleFormSchema.parse({ make: 'Toyota', model: 'Corolla', initialOdometerKm: '-10' }),
    ).toThrow()
  })
})
