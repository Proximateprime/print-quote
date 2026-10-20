/**
 * Binary and ASCII STL parsing.
 * Output is a flat triangle soup: 9 floats per triangle (3 vertices x xyz), no indexing.
 */

const BINARY_HEADER_BYTES = 80
const BINARY_TRIANGLE_BYTES = 50

/**
 * Binary STL files can legally start with the text "solid" (some exporters do this), so the
 * only reliable test is whether the declared triangle count matches the file size exactly.
 */
export function isLikelyBinarySTL(buffer: ArrayBuffer): boolean {
  if (buffer.byteLength < BINARY_HEADER_BYTES + 4) return false
  const view = new DataView(buffer)
  const triCount = view.getUint32(BINARY_HEADER_BYTES, true)
  const expectedSize = BINARY_HEADER_BYTES + 4 + triCount * BINARY_TRIANGLE_BYTES
  return expectedSize === buffer.byteLength
}

function parseBinarySTL(buffer: ArrayBuffer): Float32Array {
  const view = new DataView(buffer)
  const triCount = view.getUint32(BINARY_HEADER_BYTES, true)
  const positions = new Float32Array(triCount * 9)
  let offset = BINARY_HEADER_BYTES + 4
  for (let i = 0; i < triCount; i++) {
    offset += 12 // skip facet normal (3 floats)
    const base = i * 9
    for (let v = 0; v < 9; v++) {
      positions[base + v] = view.getFloat32(offset, true)
      offset += 4
    }
    offset += 2 // skip attribute byte count
  }
  return positions
}

const VERTEX_RE = /vertex\s+([-+0-9.eE]+)\s+([-+0-9.eE]+)\s+([-+0-9.eE]+)/g

function parseAsciiSTL(text: string): Float32Array {
  const verts: number[] = []
  let match: RegExpExecArray | null
  VERTEX_RE.lastIndex = 0
  while ((match = VERTEX_RE.exec(text))) {
    verts.push(Number(match[1]), Number(match[2]), Number(match[3]))
  }
  if (verts.length === 0 || verts.length % 9 !== 0) {
    throw new Error('Unable to parse ASCII STL file: vertex data is incomplete.')
  }
  return Float32Array.from(verts)
}

function looksLikeAsciiSTL(text: string): boolean {
  return /^\s*solid\b/i.test(text) && /facet\s+normal/i.test(text)
}

export function parseSTL(buffer: ArrayBuffer): Float32Array {
  if (isLikelyBinarySTL(buffer)) {
    return parseBinarySTL(buffer)
  }
  const text = new TextDecoder('utf-8').decode(buffer)
  if (looksLikeAsciiSTL(text)) {
    return parseAsciiSTL(text)
  }
  // Last resort: a binary file whose header happens not to match exactly (rare/corrupt exporters).
  if (buffer.byteLength >= BINARY_HEADER_BYTES + 4) {
    try {
      return parseBinarySTL(buffer)
    } catch {
      // fall through to the error below
    }
  }
  throw new Error('Unable to parse this file as STL. It may be corrupted or an unsupported format.')
}
