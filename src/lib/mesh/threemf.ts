/**
 * Minimal 3MF parser: unzips the package, reads the root 3D model part, resolves build items and
 * (possibly nested) components with their transforms, and emits a flat triangle soup in mm.
 *
 * It runs inside the parse Web Worker, where DOMParser does not exist, so the XML is read with a
 * small streaming tag scanner instead of a DOM. It also handles:
 * - the model's `unit` attribute (micron, millimeter, centimeter, inch, foot, meter);
 * - the 3MF Production extension, where components point at meshes in other model parts
 *   (`p:path="/3D/Objects/object_1.model"`). Bambu Studio, OrcaSlicer and PrusaSlicer project
 *   files are laid out this way.
 */
import { strFromU8, unzipSync } from 'fflate'

/** Row-major 4x4 matrix, applied to column vectors: v' = M * v. */
type Mat4 = number[]

const IDENTITY: Mat4 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]

/** Millimetres per model unit, per the 3MF core spec's unit attribute. */
const UNIT_TO_MM: Record<string, number> = {
  micron: 0.001,
  millimeter: 1,
  centimeter: 10,
  inch: 25.4,
  foot: 304.8,
  meter: 1000,
}

/** Guards against pathological files (deep or cyclic component trees). */
const MAX_COMPONENT_DEPTH = 64

/**
 * 3MF "transform" attributes are 12 numbers m00 m01 m02 m10 m11 m12 m20 m21 m22 m30 m31 m32
 * describing a row-vector transform (v' = v * A + t). Converting to our column-vector Mat4
 * is a transpose of the 3x3 part with the translation placed in the last column.
 */
function mat4FromTransformAttr(attr: string | null | undefined): Mat4 {
  if (!attr) return IDENTITY
  const p = attr.trim().split(/\s+/).map(Number)
  if (p.length !== 12 || p.some((v) => !Number.isFinite(v))) return IDENTITY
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

function scaleMat(s: number): Mat4 {
  return [s, 0, 0, 0, 0, s, 0, 0, 0, 0, s, 0, 0, 0, 0, 1]
}

/**
 * A transform's translation is in the declaring part's units, so scale it to millimetres. The
 * rotation/scale block is unit-free and stays as is.
 */
function translationToMm(m: Mat4, unitMm: number): Mat4 {
  if (unitMm === 1) return m
  const r = m.slice()
  r[3] *= unitMm
  r[7] *= unitMm
  r[11] *= unitMm
  return r
}

interface Ref {
  objectId: string
  /** Normalised part path ("3d/objects/object_1.model") when it points into another part. */
  path: string | null
  transform: Mat4
}

interface ModelObject {
  /** Flat vertex coordinates (x, y, z, x, y, z, ...) in the part's units. */
  vertices: number[]
  /** Flat vertex indices, 3 per triangle. */
  triangles: number[]
  components: Ref[]
}

interface ModelPart {
  unitMm: number
  objects: Map<string, ModelObject>
  buildItems: Ref[]
}

const TAG_RE = /<(\/?)(?:[A-Za-z_][\w.-]*:)?([A-Za-z_][\w.-]*)((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>/g
const ATTR_RE = /([A-Za-z_][\w.:-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g

function decodeEntities(value: string): string {
  if (value.indexOf('&') === -1) return value
  return value
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
}

/** Attribute map keyed by local name (namespace prefix dropped), so `p:path` reads as `path`. */
function parseAttrs(raw: string): Record<string, string> {
  const out: Record<string, string> = {}
  if (!raw) return out
  ATTR_RE.lastIndex = 0
  let m: RegExpExecArray | null
  while ((m = ATTR_RE.exec(raw))) {
    const name = m[1]
    const local = name.includes(':') ? name.slice(name.lastIndexOf(':') + 1) : name
    out[local] = decodeEntities(m[2] ?? m[3] ?? '')
  }
  return out
}

function toNum(v: string | undefined, fallback = 0): number {
  if (v == null) return fallback
  const n = Number(v)
  return Number.isFinite(n) ? n : fallback
}

function normalisePartPath(path: string): string {
  return path.replace(/\\/g, '/').replace(/^\/+/, '').toLowerCase()
}

/** Removes comments, CDATA, processing instructions and doctypes so the tag scanner never trips on them. */
function stripNonElements(xml: string): string {
  return xml
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, '')
    .replace(/<\?[\s\S]*?\?>/g, '')
    .replace(/<!DOCTYPE[^>]*>/gi, '')
}

function refFrom(attrs: Record<string, string>): Ref | null {
  if (!attrs.objectid) return null
  return {
    objectId: attrs.objectid,
    path: attrs.path ? normalisePartPath(attrs.path) : null,
    transform: mat4FromTransformAttr(attrs.transform),
  }
}

/** Streams over one model part's XML and collects objects, meshes, components and build items. */
export function parseModelPart(xmlText: string): ModelPart {
  const xml = stripNonElements(xmlText)
  const part: ModelPart = { unitMm: 1, objects: new Map(), buildItems: [] }
  let sawModel = false
  let current: ModelObject | null = null
  let inBuild = false

  TAG_RE.lastIndex = 0
  let m: RegExpExecArray | null
  while ((m = TAG_RE.exec(xml))) {
    const closing = m[1] === '/'
    const name = m[2].toLowerCase()
    const selfClosing = m[4] === '/'

    if (closing) {
      if (name === 'object') current = null
      else if (name === 'build') inBuild = false
      continue
    }

    switch (name) {
      case 'model': {
        sawModel = true
        const unit = parseAttrs(m[3]).unit?.toLowerCase()
        if (unit && UNIT_TO_MM[unit]) part.unitMm = UNIT_TO_MM[unit]
        break
      }
      case 'object': {
        const attrs = parseAttrs(m[3])
        const obj: ModelObject = { vertices: [], triangles: [], components: [] }
        if (attrs.id) part.objects.set(attrs.id, obj)
        current = selfClosing ? null : obj
        break
      }
      case 'vertex': {
        if (!current) break
        const a = parseAttrs(m[3])
        current.vertices.push(toNum(a.x), toNum(a.y), toNum(a.z))
        break
      }
      case 'triangle': {
        if (!current) break
        const a = parseAttrs(m[3])
        current.triangles.push(toNum(a.v1, -1), toNum(a.v2, -1), toNum(a.v3, -1))
        break
      }
      case 'component': {
        if (!current) break
        const ref = refFrom(parseAttrs(m[3]))
        if (ref) current.components.push(ref)
        break
      }
      case 'build':
        inBuild = !selfClosing
        break
      case 'item': {
        if (!inBuild) break
        const ref = refFrom(parseAttrs(m[3]))
        if (ref) part.buildItems.push(ref)
        break
      }
      default:
        break
    }
  }
  if (!sawModel) throw new Error('Unable to parse 3MF model XML.')
  return part
}

/** Finds the root model part: the one the package relationships point at, else 3D/3dmodel.model. */
function findRootModelPath(zip: Record<string, Uint8Array>, lowerToReal: Map<string, string>): string | null {
  const relsReal = lowerToReal.get('_rels/.rels')
  if (relsReal) {
    const rels = strFromU8(zip[relsReal])
    TAG_RE.lastIndex = 0
    let m: RegExpExecArray | null
    while ((m = TAG_RE.exec(rels))) {
      if (m[2].toLowerCase() !== 'relationship') continue
      const a = parseAttrs(m[3])
      if (a.Type && /\/3dmodel$/i.test(a.Type) && a.Target) {
        const target = lowerToReal.get(normalisePartPath(a.Target))
        if (target) return target
      }
    }
  }
  return Object.keys(zip).find((p) => /(^|\/)3dmodel\.model$/i.test(p)) ?? null
}

export function parse3MF(buffer: ArrayBuffer): Float32Array {
  let zip: Record<string, Uint8Array>
  try {
    // Only the XML parts are needed; skipping thumbnails, G-code and slicer configs saves memory.
    zip = unzipSync(new Uint8Array(buffer), {
      filter: (f) => /\.model$/i.test(f.name) || /(^|\/)_rels\/\.rels$/i.test(f.name),
    })
  } catch {
    throw new Error('Unable to open this file as a 3MF (zip) package.')
  }

  const lowerToReal = new Map<string, string>()
  for (const real of Object.keys(zip)) lowerToReal.set(normalisePartPath(real), real)

  const rootPath = findRootModelPath(zip, lowerToReal)
  if (!rootPath) throw new Error('Not a valid 3MF file: missing 3D/3dmodel.model.')
  const rootKey = normalisePartPath(rootPath)

  const parts = new Map<string, ModelPart | null>()
  function getPart(key: string): ModelPart | null {
    if (parts.has(key)) return parts.get(key)!
    const real = lowerToReal.get(key)
    const part = real ? parseModelPart(strFromU8(zip[real])) : null
    parts.set(key, part)
    return part
  }

  const root = getPart(rootKey)!
  const out: number[] = []

  function emitMesh(obj: ModelObject, t: Mat4) {
    const v = obj.vertices
    const vertexCount = v.length / 3
    for (let i = 0; i + 2 < obj.triangles.length; i += 3) {
      const a = obj.triangles[i]
      const b = obj.triangles[i + 1]
      const c = obj.triangles[i + 2]
      // Skip a triangle with a bad index rather than emitting a partial one, which would shift
      // every later vertex and corrupt the volume.
      if (!(a >= 0 && b >= 0 && c >= 0 && a < vertexCount && b < vertexCount && c < vertexCount)) continue
      for (const idx of [a, b, c]) {
        const x = v[idx * 3]
        const y = v[idx * 3 + 1]
        const z = v[idx * 3 + 2]
        out.push(
          t[0] * x + t[1] * y + t[2] * z + t[3],
          t[4] * x + t[5] * y + t[6] * z + t[7],
          t[8] * x + t[9] * y + t[10] * z + t[11],
        )
      }
    }
  }

  /** `transform` maps this object's millimetre coordinates to world millimetres. */
  function emitObject(partKey: string, objectId: string, transform: Mat4, visited: Set<string>) {
    const visitKey = `${partKey}#${objectId}`
    if (visited.has(visitKey) || visited.size >= MAX_COMPONENT_DEPTH) return
    const part = getPart(partKey)
    const obj = part?.objects.get(objectId)
    if (!part || !obj) return
    const nextVisited = new Set(visited)
    nextVisited.add(visitKey)

    // Vertices are in this part's units; scale them to millimetres.
    if (obj.triangles.length > 0) emitMesh(obj, multiply(transform, scaleMat(part.unitMm)))

    for (const c of obj.components) {
      emitObject(c.path ?? partKey, c.objectId, multiply(transform, translationToMm(c.transform, part.unitMm)), nextVisited)
    }
  }

  if (root.buildItems.length === 0) {
    // No <build> section (unusual but seen in some exports): emit every object that isn't a
    // component of another one, so parts aren't counted twice.
    const referenced = new Set<string>()
    root.objects.forEach((obj) => obj.components.forEach((c) => !c.path && referenced.add(c.objectId)))
    root.objects.forEach((_obj, id) => {
      if (!referenced.has(id)) emitObject(rootKey, id, IDENTITY, new Set())
    })
  } else {
    for (const item of root.buildItems) {
      emitObject(item.path ?? rootKey, item.objectId, translationToMm(item.transform, root.unitMm), new Set())
    }
  }

  if (out.length === 0) throw new Error('3MF file contains no printable geometry.')
  return Float32Array.from(out)
}
