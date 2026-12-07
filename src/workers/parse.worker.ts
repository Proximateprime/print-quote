/// <reference lib="webworker" />
import { analyzeMesh, assertUsableMesh } from '../lib/mesh/analyze'
import { parseSTL } from '../lib/mesh/stl'
import { parse3MF } from '../lib/mesh/threemf'
import type { MeshStats } from '../lib/types'

export interface ParseRequest {
  type: 'parse'
  id: string
  kind: 'stl' | '3mf'
  buffer: ArrayBuffer
}

export interface ParseResultMessage {
  type: 'result'
  id: string
  positions: Float32Array
  stats: MeshStats
}

export interface ParseErrorMessage {
  type: 'error'
  id: string
  message: string
}

const GENERIC_PARSE_ERROR = 'Could not read this file. Try exporting it again as STL or 3MF.'

self.onmessage = (event: MessageEvent<ParseRequest>) => {
  const { id, kind, buffer } = event.data
  try {
    const positions = kind === '3mf' ? parse3MF(buffer) : parseSTL(buffer)
    assertUsableMesh(positions)
    const stats = analyzeMesh(positions)
    const message: ParseResultMessage = { type: 'result', id, positions, stats }
    ;(self as unknown as Worker).postMessage(message, [positions.buffer])
  } catch (err) {
    const message: ParseErrorMessage = {
      type: 'error',
      id,
      // Our parsers throw plain Errors with customer-ready text. Anything else (RangeError,
      // TypeError…) is an internal failure whose message would mean nothing to a customer.
      message: err instanceof Error && err.constructor === Error ? err.message : GENERIC_PARSE_ERROR,
    }
    self.postMessage(message)
  }
}
