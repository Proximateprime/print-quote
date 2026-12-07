// @vitest-environment node
// Runs without jsdom on purpose: the parser runs in a Web Worker, where DOMParser doesn't exist.
import { strToU8, zipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { analyzeMesh } from '../../src/lib/mesh/analyze'
import { parse3MF } from '../../src/lib/mesh/threemf'
import { readFixture } from './_helpers'

/** A closed cube mesh as 3MF <vertices>/<triangles> XML, side `s`, corner at the origin. */
function cubeMeshXml(s: number, opts: { badIndex?: boolean } = {}): string {
  const v = [
    [0, 0, 0], [s, 0, 0], [s, s, 0], [0, s, 0],
    [0, 0, s], [s, 0, s], [s, s, s], [0, s, s],
  ]
  const t = [
    [0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7],
    [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5],
    [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7],
  ]
  if (opts.badIndex) t.push([0, 1, 99])
  return `<mesh><vertices>${v.map(([x, y, z]) => `<vertex x="${x}" y="${y}" z="${z}" />`).join('\n')}</vertices>` +
    `<triangles>${t.map(([a, b, c]) => `<triangle v1="${a}" v2="${b}" v3="${c}" />`).join('\n')}</triangles></mesh>`
}

const RELS = `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
 <Relationship Target="/3D/3dmodel.model" Id="rel-1" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/>
</Relationships>`

function pack(files: Record<string, string>): ArrayBuffer {
  const zipped = zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)])))
  return zipped.buffer.slice(zipped.byteOffset, zipped.byteOffset + zipped.byteLength) as ArrayBuffer
}

describe('parse3MF without DOMParser (as in the parse worker)', () => {
  it('has no DOMParser in this environment', () => {
    expect(typeof (globalThis as { DOMParser?: unknown }).DOMParser).toBe('undefined')
  })

  it('still parses the plain fixture (two cubes, 9000 mm³)', () => {
    const stats = analyzeMesh(parse3MF(readFixture('two-cubes.3mf')))
    expect(stats.volumeMm3).toBeCloseTo(9000, 0)
    expect(stats.triangleCount).toBe(24)
  })

  it('reads Bambu/Orca-style projects whose meshes live in 3D/Objects/*.model', () => {
    const root = `<?xml version="1.0" encoding="UTF-8"?>
<!-- Bambu Studio style root part -->
<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"
  xmlns:p="http://schemas.microsoft.com/3dmanufacturing/production/2015/06" requiredextensions="p">
 <metadata name="Application">BambuStudio-02.00</metadata>
 <resources>
  <object id="2" p:UUID="00000001-61cb-4c03-9d28-80fed5dfa1dc" type="model">
   <components>
    <component p:path="/3D/Objects/object_1.model" objectid="1" transform="1 0 0 0 1 0 0 0 1 0 0 0"/>
   </components>
  </object>
 </resources>
 <build p:UUID="2c7c17d8-22b5-4d84-8835-1976022ea369">
  <item objectid="2" p:UUID="00000002-b1ec-4553-aec9-835e5b724bb4" transform="1 0 0 0 1 0 0 0 1 128 128 10" printable="1"/>
 </build>
</model>`
    const objectPart = `<?xml version="1.0" encoding="UTF-8"?>
<model unit="millimeter" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">
 <resources><object id="1" type="model">${cubeMeshXml(20)}</object></resources>
 <build/>
</model>`
    const buffer = pack({
      '_rels/.rels': RELS,
      '3D/3dmodel.model': root,
      '3D/Objects/object_1.model': objectPart,
      'Metadata/plate_1.png': 'not really a png',
    })
    const stats = analyzeMesh(parse3MF(buffer))
    expect(stats.volumeMm3).toBeCloseTo(8000, 0)
    expect(stats.bboxMm.x).toBeCloseTo(20, 3)
    expect(stats.minMm.x).toBeCloseTo(128, 3)
    expect(stats.nonManifold).toBe(false)
  })

  it('converts the model unit to millimetres (inch)', () => {
    const root = `<model unit="inch" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">
 <resources><object id="1" type="model">${cubeMeshXml(1)}</object></resources>
 <build><item objectid="1" transform="1 0 0 0 1 0 0 0 1 1 0 0"/></build></model>`
    const stats = analyzeMesh(parse3MF(pack({ '_rels/.rels': RELS, '3D/3dmodel.model': root })))
    expect(stats.bboxMm.x).toBeCloseTo(25.4, 3)
    expect(stats.volumeMm3).toBeCloseTo(25.4 ** 3, 0)
    expect(stats.minMm.x).toBeCloseTo(25.4, 3)
  })

  it('skips a triangle with an out-of-range index instead of corrupting the mesh', () => {
    const root = `<model unit="millimeter"><resources><object id="1">${cubeMeshXml(10, { badIndex: true })}</object></resources>
 <build><item objectid="1"/></build></model>`
    const positions = parse3MF(pack({ '3D/3dmodel.model': root }))
    expect(positions.length % 9).toBe(0)
    expect(analyzeMesh(positions).volumeMm3).toBeCloseTo(1000, 0)
  })

  it('does not double-count component children when there is no build section', () => {
    const root = `<model unit="millimeter"><resources>
 <object id="1">${cubeMeshXml(10)}</object>
 <object id="2"><components><component objectid="1"/></components></object>
 </resources></model>`
    const stats = analyzeMesh(parse3MF(pack({ '3D/3dmodel.model': root })))
    expect(stats.volumeMm3).toBeCloseTo(1000, 0)
  })

  it('throws a clear error when the package has no model part', () => {
    expect(() => parse3MF(pack({ 'readme.txt': 'hello' }))).toThrow(/missing 3D\/3dmodel\.model/)
  })
})
