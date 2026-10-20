import { describe, expect, it } from 'vitest'
import { isLikelyBinarySTL, parseSTL } from '../../src/lib/mesh/stl'
import { analyzeMesh } from '../../src/lib/mesh/analyze'
import { readFixture } from './_helpers'

describe('isLikelyBinarySTL', () => {
  it('detects a normal binary STL', () => {
    expect(isLikelyBinarySTL(readFixture('cube20mm-binary.stl'))).toBe(true)
  })

  it('detects a binary STL whose header text starts with "solid"', () => {
    const buf = readFixture('cube20mm-binary-solid-header.stl')
    const text = new TextDecoder().decode(buf.slice(0, 5))
    expect(text).toBe('solid')
    expect(isLikelyBinarySTL(buf)).toBe(true)
  })

  it('does not misclassify an ASCII STL as binary', () => {
    expect(isLikelyBinarySTL(readFixture('cube20mm-ascii.stl'))).toBe(false)
  })
})

describe('parseSTL', () => {
  it('parses a binary 20mm cube into 12 triangles', () => {
    const positions = parseSTL(readFixture('cube20mm-binary.stl'))
    expect(positions.length).toBe(12 * 9)
  })

  it('parses an ASCII 20mm cube into 12 triangles', () => {
    const positions = parseSTL(readFixture('cube20mm-ascii.stl'))
    expect(positions.length).toBe(12 * 9)
  })

  it('parses a binary STL with a misleading "solid" header correctly', () => {
    const positions = parseSTL(readFixture('cube20mm-binary-solid-header.stl'))
    const stats = analyzeMesh(positions)
    expect(stats.volumeCm3).toBeCloseTo(8.0, 2)
  })

  it('computes the same volume for binary and ASCII versions of the same cube', () => {
    const binVol = analyzeMesh(parseSTL(readFixture('cube20mm-binary.stl'))).volumeMm3
    const asciiVol = analyzeMesh(parseSTL(readFixture('cube20mm-ascii.stl'))).volumeMm3
    expect(asciiVol).toBeCloseTo(binVol, 1)
  })

  it('throws a helpful error for an unparseable file', () => {
    expect(() => parseSTL(readFixture('not-a-model.txt'))).toThrow()
  })
})
