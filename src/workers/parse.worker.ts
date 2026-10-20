/// <reference lib="webworker" />
import { analyzeMesh } from '../lib/mesh/analyze'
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

self.onmessage = (event: MessageEvent<ParseRequest>) => {
  const { id, kind, buffer } = event.data
  try {
    const positions = kind === '3mf' ? parse3MF(buffer) : parseSTL(buffer)
    const stats = analyzeMesh(positions)
    const message: ParseResultMessage = { type: 'result', id, positions, stats }
    ;(self as unknown as Worker).postMessage(message, [positions.buffer])
  } catch (err) {
    const message: ParseErrorMessage = {
      type: 'error',
      id,
      message: err instanceof Error ? err.message : 'Could not parse this file.',
    }
    self.postMessage(message)
  }
}
