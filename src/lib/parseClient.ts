import type { MeshStats } from './types'

export interface ParsedModel {
  positions: Float32Array
  stats: MeshStats
}

function detectKind(fileName: string): 'stl' | '3mf' {
  return fileName.toLowerCase().endsWith('.3mf') ? '3mf' : 'stl'
}

const PARSE_TIMEOUT_MS = 60_000

/**
 * Reads a File off the main thread and hands it to the parse Web Worker so large meshes
 * (e.g. ~1M triangles) don't freeze the UI. onProgress reports a 0..1 fraction.
 */
export function parseModelFile(file: File, onProgress?: (fraction: number) => void): Promise<ParsedModel> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onprogress = (evt) => {
      if (evt.lengthComputable) onProgress?.(Math.min(0.6, (evt.loaded / evt.total) * 0.6))
    }
    reader.onerror = () => reject(new Error('Could not read the file from disk.'))
    reader.onload = () => {
      const buffer = reader.result as ArrayBuffer
      const kind = detectKind(file.name)

      let worker: Worker
      try {
        worker = new Worker(new URL('../workers/parse.worker.ts', import.meta.url), { type: 'module' })
      } catch {
        reject(new Error('Your browser does not support background file parsing.'))
        return
      }

      const id = Math.random().toString(36).slice(2)
      const timeout = setTimeout(() => {
        worker.terminate()
        reject(new Error('Parsing this file took too long. Try a smaller or simpler model.'))
      }, PARSE_TIMEOUT_MS)

      worker.onmessage = (e: MessageEvent) => {
        const msg = e.data
        if (!msg || msg.id !== id) return
        clearTimeout(timeout)
        worker.terminate()
        if (msg.type === 'error') {
          reject(new Error(msg.message))
        } else {
          onProgress?.(1)
          resolve({ positions: msg.positions, stats: msg.stats })
        }
      }
      worker.onerror = (e) => {
        clearTimeout(timeout)
        worker.terminate()
        // e.message here is the browser's own crash text (e.g. "Uncaught ReferenceError: …"); never show it.
        e.preventDefault?.()
        reject(new Error('Could not read this file. Try exporting it again as STL or 3MF.'))
      }

      onProgress?.(0.75)
      worker.postMessage({ type: 'parse', id, kind, buffer }, [buffer])
    }
    reader.readAsArrayBuffer(file)
  })
}
