import type { MeshStats } from '../types'

const EDGE_CHECK_TRIANGLE_LIMIT = 300_000
const QUANTIZE_DECIMALS = 4

const QUANT = 10 ** QUANTIZE_DECIMALS

/** Quantizes a vertex to an integer key; `+ 0` folds -0 into 0 so seam vertices like sin(2π) ≈ -2e-16 match 0. */
function vertexKey(x: number, y: number, z: number): string {
  return `${Math.round(x * QUANT) + 0},${Math.round(y * QUANT) + 0},${Math.round(z * QUANT) + 0}`
}

function edgeKey(ka: string, kb: string): string {
  return ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`
}

/**
 * A watertight 2-manifold mesh has every edge shared by exactly two triangles. This is an
 * exact check but is skipped above EDGE_CHECK_TRIANGLE_LIMIT triangles to stay responsive;
 * the volume-ratio heuristic in analyzeMesh still runs in that case.
 */
export function hasOpenEdges(positions: Float32Array): boolean | null {
  const triCount = positions.length / 9
  if (triCount > EDGE_CHECK_TRIANGLE_LIMIT) return null
  const edgeCounts = new Map<string, number>()
  for (let i = 0; i < positions.length; i += 9) {
    const k0 = vertexKey(positions[i], positions[i + 1], positions[i + 2])
    const k1 = vertexKey(positions[i + 3], positions[i + 4], positions[i + 5])
    const k2 = vertexKey(positions[i + 6], positions[i + 7], positions[i + 8])
    // Degenerate (zero-area) triangles, e.g. at the poles of UV spheres, don't affect
    // watertightness; skip them so they don't cause false "open mesh" warnings.
    if (k0 === k1 || k1 === k2 || k0 === k2) continue
    for (const [a, b] of [[k0, k1], [k1, k2], [k2, k0]] as const) {
      const key = edgeKey(a, b)
      edgeCounts.set(key, (edgeCounts.get(key) ?? 0) + 1)
    }
  }
  for (const count of edgeCounts.values()) {
    if (count !== 2) return true
  }
  return false
}

export function analyzeMesh(positions: Float32Array): MeshStats {
  const triangleCount = positions.length / 9
  let signedVolume6 = 0
  let sumAbsVolume6 = 0
  let surfaceAreaMm2 = 0
  let minX = Infinity
  let minY = Infinity
  let minZ = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  let maxZ = -Infinity

  // Measure the tetrahedra from the model's own middle, not the file's origin. From the origin, a
  // closed model placed far away (Bambu and Orca put parts at the plate centre, 128,128) made the
  // consistency ratio below collapse and raised a false "may have holes" warning.
  let refX = 0
  let refY = 0
  let refZ = 0
  if (positions.length >= 3) {
    let lo0 = Infinity, lo1 = Infinity, lo2 = Infinity, hi0 = -Infinity, hi1 = -Infinity, hi2 = -Infinity
    for (let i = 0; i < positions.length; i += 3) {
      const x = positions[i], y = positions[i + 1], z = positions[i + 2]
      if (x < lo0) lo0 = x
      if (x > hi0) hi0 = x
      if (y < lo1) lo1 = y
      if (y > hi1) hi1 = y
      if (z < lo2) lo2 = z
      if (z > hi2) hi2 = z
    }
    refX = (lo0 + hi0) / 2
    refY = (lo1 + hi1) / 2
    refZ = (lo2 + hi2) / 2
  }

  for (let i = 0; i < positions.length; i += 9) {
    const ax = positions[i]
    const ay = positions[i + 1]
    const az = positions[i + 2]
    const bx = positions[i + 3]
    const by = positions[i + 4]
    const bz = positions[i + 5]
    const cx = positions[i + 6]
    const cy = positions[i + 7]
    const cz = positions[i + 8]

    if (ax < minX) minX = ax
    if (bx < minX) minX = bx
    if (cx < minX) minX = cx
    if (ax > maxX) maxX = ax
    if (bx > maxX) maxX = bx
    if (cx > maxX) maxX = cx
    if (ay < minY) minY = ay
    if (by < minY) minY = by
    if (cy < minY) minY = cy
    if (ay > maxY) maxY = ay
    if (by > maxY) maxY = by
    if (cy > maxY) maxY = cy
    if (az < minZ) minZ = az
    if (bz < minZ) minZ = bz
    if (cz < minZ) minZ = cz
    if (az > maxZ) maxZ = az
    if (bz > maxZ) maxZ = bz
    if (cz > maxZ) maxZ = cz

    // Signed volume of the tetrahedron (ref, a, b, c) = dot(a', cross(b', c')) / 6, with p' = p - ref.
    const rax = ax - refX, ray = ay - refY, raz = az - refZ
    const rbx = bx - refX, rby = by - refY, rbz = bz - refZ
    const rcx = cx - refX, rcy = cy - refY, rcz = cz - refZ
    const crossX = rby * rcz - rbz * rcy
    const crossY = rbz * rcx - rbx * rcz
    const crossZ = rbx * rcy - rby * rcx
    const vol6 = rax * crossX + ray * crossY + raz * crossZ
    signedVolume6 += vol6
    sumAbsVolume6 += Math.abs(vol6)

    // Triangle area = 0.5 * |cross(b-a, c-a)|.
    const abx = bx - ax
    const aby = by - ay
    const abz = bz - az
    const acx = cx - ax
    const acy = cy - ay
    const acz = cz - az
    const nx = aby * acz - abz * acy
    const ny = abz * acx - abx * acz
    const nz = abx * acy - aby * acx
    surfaceAreaMm2 += 0.5 * Math.sqrt(nx * nx + ny * ny + nz * nz)
  }

  const volumeMm3 = Math.abs(signedVolume6) / 6
  // Ratio close to 1 => consistent outward normals (closed mesh, possibly globally inverted).
  // Ratio well below 1 => triangles cancel out, i.e. inconsistent normals / open geometry.
  const consistencyRatio = sumAbsVolume6 > 0 ? Math.abs(signedVolume6) / sumAbsVolume6 : 1
  const edgesOpen = triangleCount > 0 ? hasOpenEdges(positions) : false

  const warnings: string[] = []
  let nonManifold = false
  if (triangleCount === 0) {
    warnings.push('No triangles were found in this file.')
  } else {
    if (edgesOpen === true) {
      nonManifold = true
      warnings.push('This model may have holes or non-manifold edges — the estimate could be off.')
    } else if (edgesOpen === null && consistencyRatio < 0.8) {
      nonManifold = true
      warnings.push('This model is very large and looks like it may have inconsistent surfaces — the estimate could be off.')
    } else if (consistencyRatio < 0.8) {
      nonManifold = true
      warnings.push('This model may have holes or non-manifold edges — the estimate could be off.')
    }
  }

  const bboxMm = {
    x: Number.isFinite(maxX - minX) ? maxX - minX : 0,
    y: Number.isFinite(maxY - minY) ? maxY - minY : 0,
    z: Number.isFinite(maxZ - minZ) ? maxZ - minZ : 0,
  }
  const minMm = {
    x: Number.isFinite(minX) ? minX : 0,
    y: Number.isFinite(minY) ? minY : 0,
    z: Number.isFinite(minZ) ? minZ : 0,
  }

  return {
    volumeMm3,
    volumeCm3: volumeMm3 / 1000,
    surfaceAreaMm2,
    bboxMm,
    minMm,
    triangleCount,
    nonManifold,
    warnings,
  }
}

/** Scale a triangle soup in place by a uniform factor (used for the mm/inch unit toggle). */
export function scalePositions(positions: Float32Array, factor: number): Float32Array {
  const out = new Float32Array(positions.length)
  for (let i = 0; i < positions.length; i++) out[i] = positions[i] * factor
  return out
}

export const INCHES_TO_MM = 25.4

/**
 * Throws a plain-language error for meshes that would otherwise turn into an empty viewer or a
 * NaN price: no triangles at all, or coordinates that aren't real numbers (corrupt exports).
 */
export function assertUsableMesh(positions: Float32Array): void {
  if (positions.length === 0) {
    throw new Error('This file has no 3D shape in it. Check that you exported the model, not an empty scene.')
  }
  for (let i = 0; i < positions.length; i++) {
    if (!Number.isFinite(positions[i])) {
      throw new Error('This file has damaged coordinates and can’t be measured. Try exporting it again.')
    }
  }
}
