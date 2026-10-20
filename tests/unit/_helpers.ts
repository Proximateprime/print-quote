import { readFileSync } from 'node:fs'
import { join } from 'node:path'

export function readFixture(name: string): ArrayBuffer {
  const buf = readFileSync(join(__dirname, '..', 'fixtures', name))
  return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)
}
