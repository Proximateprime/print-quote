import { describe, expect, it } from 'vitest'
import { effectiveVolumeMm3, estimatePrice, priceSample, printTimeHours, weightGrams } from '../../src/lib/pricing'
import type { Material, PricingInput } from '../../src/lib/types'

const material: Material = {
  id: 'test',
  name: 'Test Resin',
  type: 'TEST',
  pricePerKg: 20,
  densityGCm3: 1,
  speedMultiplier: 1,
  colors: [{ name: 'Black' }],
  enabled: true,
}

function basePricing(overrides: Partial<PricingInput> = {}): PricingInput {
  return {
    material,
    effectiveVolumeMm3: 1000, // 1 cm3
    quantity: 1,
    shippingPrice: 0,
    machineRatePerHour: 0,
    volumetricFlowMm3S: 8,
    setupFee: 0,
    laborPerOrder: 0,
    markupPct: 0,
    minOrder: 0,
    rangeSpreadPct: 0,
    ...overrides,
  }
}

describe('effectiveVolumeMm3', () => {
  it('at 0% infill, only the wall fraction prints', () => {
    expect(effectiveVolumeMm3(8000, 0.25, 0)).toBeCloseTo(2000, 6)
  })

  it('at 100% infill, the full volume prints', () => {
    expect(effectiveVolumeMm3(8000, 0.25, 100)).toBeCloseTo(8000, 6)
  })

  it('wall factor 0 and infill 0 yields zero effective volume', () => {
    expect(effectiveVolumeMm3(8000, 0, 0)).toBe(0)
  })

  it('wall factor 1 always yields the full volume regardless of infill', () => {
    expect(effectiveVolumeMm3(8000, 1, 0)).toBeCloseTo(8000, 6)
    expect(effectiveVolumeMm3(8000, 1, 50)).toBeCloseTo(8000, 6)
  })

  it('clamps out-of-range wall factors', () => {
    expect(effectiveVolumeMm3(8000, -1, 0)).toBe(0)
    expect(effectiveVolumeMm3(8000, 2, 100)).toBeCloseTo(8000, 6)
  })
})

describe('weightGrams', () => {
  it('converts effective volume (mm3) and density to grams', () => {
    expect(weightGrams(1000, 1.24)).toBeCloseTo(1.24, 6)
    expect(weightGrams(10000, 1.24)).toBeCloseTo(12.4, 6)
  })
})

describe('printTimeHours', () => {
  it('computes hours with 10% overhead plus 0.1h warmup', () => {
    // 8000 mm3 / (8 mm3/s * 1.0) = 1000s = 0.2778h; *1.1 = 0.30556h; +0.1 = 0.40556h
    expect(printTimeHours(8000, 8, 1.0)).toBeCloseTo(0.4056, 3)
  })

  it('a slower material speed multiplier increases print time', () => {
    const fast = printTimeHours(8000, 8, 1.0)
    const slow = printTimeHours(8000, 8, 0.35)
    expect(slow).toBeGreaterThan(fast)
  })

  it('returns just the warmup time when flow is zero (guards against divide-by-zero)', () => {
    expect(printTimeHours(8000, 0, 1)).toBeCloseTo(0.1, 6)
  })
})

describe('estimatePrice', () => {
  it('clamps the subtotal to the minimum order amount', () => {
    const result = estimatePrice(basePricing({ effectiveVolumeMm3: 10, minOrder: 10 }))
    expect(result.total).toBe(10)
  })

  it('applies markup percentage on top of per-unit cost', () => {
    // weight = 1g * $20/kg = $0.02 material cost; machine cost 0 (rate 0). perUnitCost ~ $0.02.
    // Use machine rate to get a clean $10 per-unit cost instead.
    const result = estimatePrice(
      basePricing({ effectiveVolumeMm3: 1000, machineRatePerHour: 36, volumetricFlowMm3S: 1000000, markupPct: 50, minOrder: 0 }),
    )
    // perUnitCost ~= material ($0.02) + machine (~0.1h * 36 = tiny) -> approx; just assert markup raises subtotal vs no markup
    const noMarkup = estimatePrice(
      basePricing({ effectiveVolumeMm3: 1000, machineRatePerHour: 36, volumetricFlowMm3S: 1000000, markupPct: 0, minOrder: 0 }),
    )
    expect(result.total).toBeCloseTo(noMarkup.total * 1.5, 2)
  })

  it('adds the setup fee and labor once per order regardless of quantity', () => {
    const qty1 = estimatePrice(basePricing({ quantity: 1, setupFee: 5, laborPerOrder: 2, minOrder: 0 }))
    const qty3 = estimatePrice(basePricing({ quantity: 3, setupFee: 5, laborPerOrder: 2, minOrder: 0 }))
    expect(qty3.total - qty1.total).toBeCloseTo((qty3.perUnitCost * 3 - qty1.perUnitCost) * 1, 2)
    expect(qty1.subtotal).toBeGreaterThanOrEqual(7)
  })

  it('multiplies per-unit cost by quantity', () => {
    const result = estimatePrice(
      basePricing({ effectiveVolumeMm3: 1000, quantity: 4, setupFee: 0, laborPerOrder: 0, minOrder: 0, markupPct: 0 }),
    )
    const perUnit = estimatePrice(basePricing({ effectiveVolumeMm3: 1000, quantity: 1, minOrder: 0 }))
    expect(result.subtotal).toBeCloseTo(perUnit.perUnitCost * 4, 2)
  })

  it('adds shipping price after the minimum order clamp', () => {
    const result = estimatePrice(basePricing({ effectiveVolumeMm3: 10, minOrder: 10, shippingPrice: 8 }))
    expect(result.total).toBe(18)
  })

  it('computes a symmetric price range from the spread percentage', () => {
    const result = estimatePrice(
      basePricing({ effectiveVolumeMm3: 1000, machineRatePerHour: 100, minOrder: 0, rangeSpreadPct: 15, markupPct: 0 }),
    )
    expect(result.high).toBeCloseTo(result.total * 1.15, 1)
    expect(result.low).toBeCloseTo(result.total * 0.85, 1)
  })

  it('never lets the low end of the range fall below the minimum order', () => {
    const result = estimatePrice(
      basePricing({ effectiveVolumeMm3: 10, minOrder: 10, shippingPrice: 0, rangeSpreadPct: 50 }),
    )
    // total = 10 (clamped), low would be 5 without the floor — must stay at 10.
    expect(result.low).toBe(10)
  })

  it('zero infill only costs for the wall-factor share of volume', () => {
    const zeroInfill = estimatePrice(
      basePricing({ effectiveVolumeMm3: effectiveVolumeMm3(8000, 0.25, 0), minOrder: 0 }),
    )
    const fullInfill = estimatePrice(
      basePricing({ effectiveVolumeMm3: effectiveVolumeMm3(8000, 0.25, 100), minOrder: 0 }),
    )
    expect(zeroInfill.total).toBeLessThan(fullInfill.total)
  })
})

describe('layer height multiplier', () => {
  it('a finer layer height (multiplier > 1) increases print time and cost', () => {
    const standard = estimatePrice(basePricing({ effectiveVolumeMm3: 8000, machineRatePerHour: 10, minOrder: 0 }))
    const fine = estimatePrice(basePricing({ effectiveVolumeMm3: 8000, machineRatePerHour: 10, minOrder: 0, layerHeightMultiplier: 1.3 }))
    expect(fine.printTimeHPerUnit).toBeCloseTo(standard.printTimeHPerUnit * 1.3, 1)
    expect(fine.total).toBeGreaterThan(standard.total)
  })

  it('defaults to a multiplier of 1 when omitted or invalid', () => {
    const omitted = estimatePrice(basePricing({ effectiveVolumeMm3: 8000 }))
    const zero = estimatePrice(basePricing({ effectiveVolumeMm3: 8000, layerHeightMultiplier: 0 }))
    const negative = estimatePrice(basePricing({ effectiveVolumeMm3: 8000, layerHeightMultiplier: -1 }))
    expect(zero.printTimeHPerUnit).toBe(omitted.printTimeHPerUnit)
    expect(negative.printTimeHPerUnit).toBe(omitted.printTimeHPerUnit)
  })
})

describe('turnaround surcharge', () => {
  it('a percent surcharge raises the subtotal proportionally to cost + setup + labor', () => {
    const base = estimatePrice(basePricing({ effectiveVolumeMm3: 8000, machineRatePerHour: 10, setupFee: 5, minOrder: 0 }))
    const rushed = estimatePrice(basePricing({ effectiveVolumeMm3: 8000, machineRatePerHour: 10, setupFee: 5, minOrder: 0, turnaroundSurchargePct: 25 }))
    expect(rushed.total).toBeCloseTo(base.total * 1.25, 1)
    expect(rushed.turnaroundAmount).toBeCloseTo(base.total * 0.25, 1)
  })

  it('a flat surcharge adds a fixed amount', () => {
    const base = estimatePrice(basePricing({ effectiveVolumeMm3: 8000, machineRatePerHour: 10, minOrder: 0 }))
    const rushed = estimatePrice(basePricing({ effectiveVolumeMm3: 8000, machineRatePerHour: 10, minOrder: 0, turnaroundSurchargeFlat: 7 }))
    expect(rushed.total).toBeCloseTo(base.total + 7, 2)
    expect(rushed.turnaroundAmount).toBeCloseTo(7, 2)
  })

  it('negative surcharges are clamped to zero', () => {
    const base = estimatePrice(basePricing({ effectiveVolumeMm3: 8000, machineRatePerHour: 10, minOrder: 0 }))
    const stillBase = estimatePrice(basePricing({ effectiveVolumeMm3: 8000, machineRatePerHour: 10, minOrder: 0, turnaroundSurchargePct: -10, turnaroundSurchargeFlat: -5 }))
    expect(stillBase.total).toBe(base.total)
  })
})

describe('minOrderApplied', () => {
  it('is true when the subtotal was raised to the minimum order', () => {
    const result = estimatePrice(basePricing({ effectiveVolumeMm3: 10, minOrder: 10 }))
    expect(result.minOrderApplied).toBe(true)
  })

  it('is false when the subtotal already clears the minimum order', () => {
    const result = estimatePrice(basePricing({ effectiveVolumeMm3: 8000, machineRatePerHour: 50, minOrder: 1 }))
    expect(result.minOrderApplied).toBe(false)
  })
})

describe('priceSample', () => {
  it('prices a 20mm calibration cube using shop defaults', () => {
    const shop = {
      wall_factor: 0.25,
      machine_rate_per_hour: 1.5,
      volumetric_flow_mm3_s: 8,
      default_infill_pct: 15,
      setup_fee: 3,
      labor_per_order: 0,
      markup_pct: 30,
      min_order: 10,
      range_spread_pct: 15,
    }
    const result = priceSample(8000, material, shop)
    expect(result.total).toBeGreaterThanOrEqual(shop.min_order)
    expect(result.low).toBeLessThanOrEqual(result.total)
    expect(result.high).toBeGreaterThanOrEqual(result.total)
  })
})
