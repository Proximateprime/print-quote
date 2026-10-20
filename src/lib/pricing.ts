import type { Material, PricingInput, PricingResult } from './types'
import { roundMoney } from './money'

/** Clamp a wall factor (share of solid shell) into the valid 0..1 range. */
function clampWallFactor(wallFactor: number): number {
  if (!Number.isFinite(wallFactor)) return 0
  return Math.min(1, Math.max(0, wallFactor))
}

/**
 * Effective printed volume accounts for infill: the shell (wall_factor share) always
 * prints solid, the remaining core volume is scaled by the infill fraction.
 */
export function effectiveVolumeMm3(rawVolumeMm3: number, wallFactor: number, infillPct: number): number {
  const wf = clampWallFactor(wallFactor)
  const infillFraction = Math.min(1, Math.max(0, infillPct / 100))
  return rawVolumeMm3 * (wf + (1 - wf) * infillFraction)
}

export function weightGrams(effVolumeMm3: number, densityGCm3: number): number {
  const effVolumeCm3 = effVolumeMm3 / 1000
  return effVolumeCm3 * densityGCm3
}

const SECONDS_PER_HOUR = 3600
const TRAVEL_OVERHEAD = 1.1
const WARMUP_HOURS = 0.1

export function printTimeHours(effVolumeMm3: number, volumetricFlowMm3S: number, speedMultiplier: number): number {
  const flow = volumetricFlowMm3S * speedMultiplier
  if (flow <= 0) return WARMUP_HOURS
  return (effVolumeMm3 / flow / SECONDS_PER_HOUR) * TRAVEL_OVERHEAD + WARMUP_HOURS
}

/**
 * Full per-order pricing estimate. All money figures are rounded to 2 decimals.
 * See README "How is this estimated?" for the plain-language write-up of this formula.
 */
export function estimatePrice(input: PricingInput): PricingResult {
  const {
    material,
    effectiveVolumeMm3: effVol,
    quantity,
    shippingPrice,
    machineRatePerHour,
    volumetricFlowMm3S,
    setupFee,
    laborPerOrder,
    markupPct,
    minOrder,
    rangeSpreadPct,
  } = input

  const layerHeightMultiplier = input.layerHeightMultiplier && input.layerHeightMultiplier > 0 ? input.layerHeightMultiplier : 1
  const turnaroundSurchargePct = Math.max(0, input.turnaroundSurchargePct ?? 0)
  const turnaroundSurchargeFlat = Math.max(0, input.turnaroundSurchargeFlat ?? 0)

  const weightGPerUnit = weightGrams(effVol, material.densityGCm3)
  const printTimeHPerUnit = printTimeHours(effVol, volumetricFlowMm3S, material.speedMultiplier) * layerHeightMultiplier

  const materialCostPerUnit = (weightGPerUnit / 1000) * material.pricePerKg
  const machineCostPerUnit = printTimeHPerUnit * machineRatePerHour
  const perUnitCost = materialCostPerUnit + machineCostPerUnit

  const markedUp = perUnitCost * quantity * (1 + markupPct / 100)
  const beforeTurnaround = markedUp + setupFee + laborPerOrder
  const turnaroundAmount = beforeTurnaround * (turnaroundSurchargePct / 100) + turnaroundSurchargeFlat
  const subtotal = beforeTurnaround + turnaroundAmount
  const minOrderApplied = subtotal < minOrder
  const total = Math.max(subtotal, minOrder) + shippingPrice

  const spread = Math.max(0, rangeSpreadPct) / 100
  const low = Math.max(total * (1 - spread), minOrder)
  const high = total * (1 + spread)

  return {
    weightGPerUnit: roundMoney(weightGPerUnit),
    printTimeHPerUnit: roundMoney(printTimeHPerUnit),
    perUnitCost: roundMoney(perUnitCost),
    subtotal: roundMoney(subtotal),
    total: roundMoney(total),
    low: roundMoney(low),
    high: roundMoney(high),
    minOrderApplied,
    turnaroundAmount: roundMoney(turnaroundAmount),
  }
}

/** Convenience wrapper: price a calibration part given raw (un-infilled) volume and shop settings. */
export interface SampleShopSettings {
  wall_factor: number
  machine_rate_per_hour: number
  volumetric_flow_mm3_s: number
  default_infill_pct: number
  setup_fee: number
  labor_per_order: number
  markup_pct: number
  min_order: number
  range_spread_pct: number
}

export function priceSample(
  rawVolumeMm3: number,
  material: Material,
  shop: SampleShopSettings,
  quantity = 1,
  shippingPrice = 0,
): PricingResult {
  const effVol = effectiveVolumeMm3(rawVolumeMm3, shop.wall_factor, shop.default_infill_pct)
  return estimatePrice({
    material,
    effectiveVolumeMm3: effVol,
    quantity,
    shippingPrice,
    machineRatePerHour: shop.machine_rate_per_hour,
    volumetricFlowMm3S: shop.volumetric_flow_mm3_s,
    setupFee: shop.setup_fee,
    laborPerOrder: shop.labor_per_order,
    markupPct: shop.markup_pct,
    minOrder: shop.min_order,
    rangeSpreadPct: shop.range_spread_pct,
  })
}

/** Prices a part by its already-printed weight (e.g. the "50 g part" calibration preview). */
export function priceByWeight(
  weightG: number,
  material: Material,
  shop: SampleShopSettings,
  quantity = 1,
  shippingPrice = 0,
): PricingResult {
  const effVol = (weightG / material.densityGCm3) * 1000
  return estimatePrice({
    material,
    effectiveVolumeMm3: effVol,
    quantity,
    shippingPrice,
    machineRatePerHour: shop.machine_rate_per_hour,
    volumetricFlowMm3S: shop.volumetric_flow_mm3_s,
    setupFee: shop.setup_fee,
    laborPerOrder: shop.labor_per_order,
    markupPct: shop.markup_pct,
    minOrder: shop.min_order,
    rangeSpreadPct: shop.range_spread_pct,
  })
}
