import { useEffect, useState } from 'react'
import './App.css'

type HelloResponse = {
  message: string
}

type Status =
  | { kind: 'loading' }
  | { kind: 'ok'; message: string }
  | { kind: 'error' }

function App() {
  const [status, setStatus] = useState<Status>({ kind: 'loading' })

  useEffect(() => {
    const controller = new AbortController()

    fetch('/api/hello', { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        return res.json() as Promise<HelloResponse>
      })
      .then((data) => setStatus({ kind: 'ok', message: data.message }))
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') return
        setStatus({ kind: 'error' })
      })

    return () => controller.abort()
  }, [])

  return (
    <main className="app">
      <h1>📚 AI 스터디 플래너</h1>
      {status.kind === 'loading' && <p className="status">불러오는 중...</p>}
      {status.kind === 'ok' && <p className="status">{status.message}</p>}
      {status.kind === 'error' && (
        <p className="status error">
          백엔드에 연결할 수 없습니다. bootRun을 확인하세요.
        </p>
      )}
    </main>
  )
}

export default App
