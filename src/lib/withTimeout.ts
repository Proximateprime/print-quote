/** Races a promise against a timeout so a hung fetch always resolves to a human error within `ms`. */
export function withTimeout<T>(promise: Promise<T>, ms: number, message = 'Timed out.'): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(message)), ms)
    promise.then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      (err) => {
        clearTimeout(timer)
        reject(err)
      },
    )
  })
}

export const FETCH_TIMEOUT_MS = 10_000
