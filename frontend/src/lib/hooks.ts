import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError } from './api'

interface State<T> {
  data: T | null
  error: string | null
  errorDetails?: Record<string, string>
  loading: boolean
  reload: () => void
}

/** Small data-fetching hook with abort + manual reload. */
export function useApi<T>(loader: (signal: AbortSignal) => Promise<T>, deps: unknown[] = []): State<T> {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [nonce, setNonce] = useState(0)
  const loaderRef = useRef(loader)
  loaderRef.current = loader
  const [errorDetails, setErrorDetails] = useState<Record<string, string>>()

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setError(null)
    loaderRef.current(controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) {
          setData(result)
          setLoading(false)
        }
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return
        if ((err as Error).name === 'AbortError') return
        setError(err instanceof Error ? err.message : 'Something went wrong')
        if (err instanceof ApiError) setErrorDetails(err.details)
        setLoading(false)
      })
    return () => controller.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, nonce])

  const reload = useCallback(() => setNonce((n) => n + 1), [])
  return { data, error, errorDetails, loading, reload }
}

export function useInterval(callback: () => void, delay: number | null) {
  const saved = useRef(callback)
  useEffect(() => { saved.current = callback }, [callback])
  useEffect(() => {
    if (delay === null) return
    const id = setInterval(() => saved.current(), delay)
    return () => clearInterval(id)
  }, [delay])
}
