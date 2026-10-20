/**
 * Minimal 3MF parser: unzips the package, reads 3D/3dmodel.model, resolves build items and
 * (possibly nested) components with their transforms, and emits a flat triangle soup in mm.
 * Deliberately avoids CSS selector namespace pitfalls by walking with getElementsByTagName.
 */
import { strFromU8, unzipSync } from 'fflate'

/** Row-major 4x4 matrix, applied to column vectors: v' = M * v. */
type Mat4 = number[]

const IDENTITY: Mat4 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]

/**
 * 3MF "transform" attributes are 12 numbers m00 m01 m02 m10 m11 m12 m20 m21 m22 m30 m31 m32
 * describing a row-vector transform (v' = v * A + t). Converting to our column-vector Mat4
 * is a transpose of the 3x3 part with the translation placed in the last column.
 */
function mat4FromTransformAttr(attr: string | null | undefined): Mat4 {
  if (!attr) return IDENTITY
  const p = attr.trim().split(/\s+/).map(Number)
  if (p.length !== 12 || p.some((v) => Number.isNaN(v))) return IDENTITY
  const [m00, m01, m02, m10, m11, m12, m20, m21, m22, m30, m31, m32] = p
  return [m00, m10, m20, m30, m01, m11, m21, m31, m02, m12, m22, m32, 0, 0, 0, 1]
}

/** a * b — i.e. apply b first, then a. */
function multiply(a: Mat4, b: Mat4): Mat4 {
  const r = new Array(16).fill(0)
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      let sum = 0
      for (let k = 0; k < 4; k++) sum += a[row * 4 + k] * b[k * 4 + col]
      r[row * 4 + col] = sum
    }
  }
  return r
}

function applyMat4(m: Mat4, x: number, y: number, z: number): [number, number, number] {
  return [
    m[0] * x + m[1] * y + m[2] * z + m[3],
    m[4] * x + m[5] * y + m[6] * z + m[7],
    m[8] * x + m[9] * y + m[10] * z + m[11],
  ]
}

function num(el: Element, attr: string, fallback = 0): number {
  const v = el.getAttribute(attr)
  if (v == null) return fallback
  const n = Number(v)
  return Number.isNaN(n) ? fallback : n
}

export function parse3MF(buffer: ArrayBuffer): Float32Array {
  let zip: Record<string, Uint8Array>
  try {
    zip = unzipSync(new Uint8Array(buffer))
  } catch {
    throw new Error('Unable to open this file as a 3MF (zip) package.')
  }
  const modelPath = Object.keys(zip).find((p) => /(^|\/)3dmodel\.model$/i.test(p))
  if (!modelPath) throw new Error('Not a valid 3MF file: missing 3D/3dmodel.model.')

  const xmlText = strFromU8(zip[modelPath])
  const doc = new DOMParser().parseFromString(xmlText, 'application/xml')
  if (doc.getElementsByTagName('parsererror').length > 0) {
    throw new Error('Unable to parse 3MF model XML.')
  }

  const objectEls = Array.from(doc.getElementsByTagName('object'))
  const objectsById = new Map<string, Element>()
  for (const el of objectEls) {
    const id = el.getAttribute('id')
    if (id) objectsById.set(id, el)
  }

  const triangles: number[] = []

  function emitMesh(meshEl: Element, transform: Mat4) {
    const vertexEls = meshEl.getElementsByTagName('vertex')
    const verts: Array<[number, number, number]> = new Array(vertexEls.length)
    for (let i = 0; i < vertexEls.length; i++) {
      const v = vertexEls[i]
      verts[i] = [num(v, 'x'), num(v, 'y'), num(v, 'z')]
    }
    const triEls = meshEl.getElementsByTagName('triangle')
    for (let i = 0; i < triEls.length; i++) {
      const t = triEls[i]
      const indices = [num(t, 'v1'), num(t, 'v2'), num(t, 'v3')]
      for (const idx of indices) {
        const v = verts[idx]
        if (!v) return
        const [x, y, z] = applyMat4(transform, v[0], v[1], v[2])
        triangles.push(x, y, z)
      }
    }
  }

  function emitObject(objectId: string, transform: Mat4, visited: Set<string>) {
    if (visited.has(objectId)) return
    const nextVisited = new Set(visited)
    nextVisited.add(objectId)
    const objEl = objectsById.get(objectId)
    if (!objEl) return

    // Only the direct <mesh> child belongs to this object (components reference other objects).
    let meshEl: Element | null = null
    for (const child of Array.from(objEl.children)) {
      if (child.tagName.toLowerCase() === 'mesh') {
        meshEl = child
        break
      }
    }
    if (meshEl) emitMesh(meshEl, transform)

    const componentEls = objEl.getElementsByTagName('component')
    for (let i = 0; i < componentEls.length; i++) {
      const c = componentEls[i]
      const childId = c.getAttribute('objectid')
      if (!childId) continue
      const childTransform = mat4FromTransformAttr(c.getAttribute('transform'))
      emitObject(childId, multiply(transform, childTransform), nextVisited)
    }
  }

  const buildItems = Array.from(doc.getElementsByTagName('item'))
  if (buildItems.length === 0) {
    // No <build> section (unusual but seen in some exports) — emit every top-level object as-is.
    objectsById.forEach((_el, id) => emitObject(id, IDENTITY, new Set()))
  } else {
    for (const item of buildItems) {
      const objectId = item.getAttribute('objectid')
      if (!objectId) continue
      const transform = mat4FromTransformAttr(item.getAttribute('transform'))
      emitObject(objectId, transform, new Set())
    }
  }

  if (triangles.length === 0) throw new Error('3MF file contains no printable geometry.')
  return Float32Array.from(triangles)
}
