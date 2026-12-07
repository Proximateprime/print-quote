import { describe, expect, it } from 'vitest'
import { analyzeMesh, hasOpenEdges, INCHES_TO_MM, scalePositions } from '../../src/lib/mesh/analyze'
import { parseSTL } from '../../src/lib/mesh/stl'
import { readFixture } from './_helpers'

describe('analyzeMesh — volume and bbox', () => {
  it('computes the volume of a 20mm cube as 8000 mm3 within 0.01%', () => {
    const stats = analyzeMesh(parseSTL(readFixture('cube20mm-binary.stl')))
    expect(stats.volumeMm3).toBeCloseTo(8000, 0)
    expect(Math.abs(stats.volumeMm3 - 8000) / 8000).toBeLessThan(0.0001)
  })

  it('computes a 20mm cube bbox of 20x20x20mm', () => {
    const stats = analyzeMesh(parseSTL(readFixture('cube20mm-binary.stl')))
    expect(stats.bboxMm).toEqual({ x: 20, y: 20, z: 20 })
    expect(stats.minMm).toEqual({ x: 0, y: 0, z: 0 })
  })

  it('computes the volume of a sphere approximation within tolerance', () => {
    const stats = analyzeMesh(parseSTL(readFixture('sphere-r10mm.stl')))
    const analytic = (4 / 3) * Math.PI * Math.pow(10, 3)
    expect(Math.abs(stats.volumeMm3 - analytic) / analytic).toBeLessThan(0.02)
  })

  it('computes the volume of a mesh with inverted normals using abs()', () => {
    const normal = analyzeMesh(parseSTL(readFixture('cube20mm-binary.stl')))
    const inverted = analyzeMesh(parseSTL(readFixture('cube20mm-inverted-normals.stl')))
    expect(inverted.volumeMm3).toBeCloseTo(normal.volumeMm3, 1)
  })

  it('does not flag a uniformly-inverted-normal closed mesh as non-manifold', () => {
    const inverted = analyzeMesh(parseSTL(readFixture('cube20mm-inverted-normals.stl')))
    expect(inverted.nonManifold).toBe(false)
  })

  it('sums the volume of two disjoint cubes', () => {
    const stats = analyzeMesh(parseSTL(readFixture('two-cubes.stl')))
    expect(stats.volumeMm3).toBeCloseTo(2000, 0)
  })

  it('computes a bbox spanning both disjoint cubes', () => {
    const stats = analyzeMesh(parseSTL(readFixture('two-cubes.stl')))
    // cubes are 10mm each, second offset by +50mm in x => bbox x spans 0..60
    expect(stats.bboxMm.x).toBeCloseTo(60, 6)
    expect(stats.bboxMm.y).toBeCloseTo(10, 6)
  })

  it('reports the correct triangle count', () => {
    const stats = analyzeMesh(parseSTL(readFixture('cube20mm-binary.stl')))
    expect(stats.triangleCount).toBe(12)
  })
})

describe('analyzeMesh — manifold / open-mesh detection', () => {
  it('does not flag a closed cube as non-manifold', () => {
    const stats = analyzeMesh(parseSTL(readFixture('cube20mm-binary.stl')))
    expect(stats.nonManifold).toBe(false)
    expect(stats.warnings).toHaveLength(0)
  })

  it('flags a cube missing a face as non-manifold / open', () => {
    const stats = analyzeMesh(parseSTL(readFixture('open-cube20mm.stl')))
    expect(stats.nonManifold).toBe(true)
    expect(stats.warnings.length).toBeGreaterThan(0)
  })
})

describe('hasOpenEdges', () => {
  it('returns false for a closed cube', () => {
    expect(hasOpenEdges(parseSTL(readFixture('cube20mm-binary.stl')))).toBe(false)
  })

  it('returns true for an open (missing-face) cube', () => {
    expect(hasOpenEdges(parseSTL(readFixture('open-cube20mm.stl')))).toBe(true)
  })

  it('returns false for a closed UV sphere (seam -0 vs 0 and degenerate pole triangles)', () => {
    expect(hasOpenEdges(parseSTL(readFixture('sphere-r10mm.stl')))).toBe(false)
  })

  it('does not warn about a closed UV sphere', () => {
    const stats = analyzeMesh(parseSTL(readFixture('sphere-r10mm.stl')))
    expect(stats.nonManifold).toBe(false)
    expect(stats.warnings).toHaveLength(0)
  })
})

describe('scalePositions / unit conversion', () => {
  it('scales mm to inches worth of mm using INCHES_TO_MM', () => {
    const positions = parseSTL(readFixture('cube20mm-binary.stl'))
    const scaled = scalePositions(positions, INCHES_TO_MM)
    const stats = analyzeMesh(scaled)
    // A "20 unit" cube interpreted as inches is 20 * 25.4 = 508mm per side.
    expect(stats.bboxMm.x).toBeCloseTo(508, 0)
  })

  it('leaves positions unchanged when scaling by 1', () => {
    const positions = parseSTL(readFixture('cube20mm-binary.stl'))
    const scaled = scalePositions(positions, 1)
    expect(Array.from(scaled)).toEqual(Array.from(positions))
  })
})

describe('analyzeMesh away from the origin', () => {
  it('does not flag a closed cube placed at the plate centre as having holes', async () => {
    const { analyzeMesh: analyze } = await import('../../src/lib/mesh/analyze')
    const v = [[0,0,0],[1,0,0],[1,1,0],[0,1,0],[0,0,1],[1,0,1],[1,1,1],[0,1,1]].map(([x, y, z]) => [x * 20 + 128, y * 20 + 128, z * 20 + 10])
    const t = [[0,2,1],[0,3,2],[4,5,6],[4,6,7],[0,1,5],[0,5,4],[1,2,6],[1,6,5],[2,3,7],[2,7,6],[3,0,4],[3,4,7]]
    const stats = analyze(Float32Array.from(t.flatMap((tri) => tri.flatMap((i) => v[i]))))
    expect(stats.volumeMm3).toBeCloseTo(8000, 0)
    expect(stats.nonManifold).toBe(false)
    expect(stats.warnings).toEqual([])
  })
})
