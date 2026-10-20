import { describe, expect, it } from 'vitest'
import { analyzeMesh } from '../../src/lib/mesh/analyze'
import { parse3MF } from '../../src/lib/mesh/threemf'
import { readFixture } from './_helpers'

describe('parse3MF', () => {
  it('parses the fixture and applies build-item transforms (identity + 2x scale)', () => {
    const positions = parse3MF(readFixture('two-cubes.3mf'))
    const stats = analyzeMesh(positions)
    // 10mm cube (1000mm3, identity) + scaled-by-2 20mm cube (8000mm3) = 9000mm3 total.
    expect(stats.volumeMm3).toBeCloseTo(9000, 0)
  })

  it('produces 24 triangles total (12 per build item)', () => {
    const positions = parse3MF(readFixture('two-cubes.3mf'))
    expect(positions.length / 9).toBe(24)
  })

  it('throws for a non-3MF (non-zip) file', () => {
    expect(() => parse3MF(readFixture('not-a-model.txt'))).toThrow()
  })
})
