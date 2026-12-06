export type TeamBoardOptions = {
  fetchCount: () => Promise<number>
  subscribeSignal: (onSignal: () => void, onStateChange: (connected: boolean) => void) => () => void
  onCount: (count: number) => void
  onLiveChange: (live: boolean) => void
  pollIntervalMs?: number
  debounceMs?: number
  maxReconnectMs?: number
}

/**
 * Canlı takım panosu denetleyicisi:
 * - Realtime broadcast koparsa üstel geri çekilme ile yeniden bağlanır
 * - Her 10 sn'de bir RPC polling yedeği çalıştırır
 * - Ekrana yansıyan güncellemeleri 1 sn'de en fazla bir kez uygular (debounce)
 */
export function createTeamBoardController(options: TeamBoardOptions): () => void {
  const pollIntervalMs = options.pollIntervalMs ?? 10_000
  const debounceMs = options.debounceMs ?? 1000
  const maxReconnectMs = options.maxReconnectMs ?? 30_000

  let disposed = false
  let reconnectAttempt = 0
  let unsubscribe: (() => void) | null = null
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null
  let debounceTimer: ReturnType<typeof setTimeout> | null = null
  let lastEmitAt = 0
  let pendingCount: number | null = null

  const applyCount = (value: number) => {
    if (disposed) return
    const now = Date.now()
    const elapsed = now - lastEmitAt
    if (elapsed >= debounceMs) {
      lastEmitAt = now
      pendingCount = null
      options.onCount(value)
      return
    }
    pendingCount = value
    if (debounceTimer === null) {
      debounceTimer = setTimeout(() => {
        debounceTimer = null
        if (!disposed && pendingCount !== null) {
          lastEmitAt = Date.now()
          const next = pendingCount
          pendingCount = null
          options.onCount(next)
        }
      }, debounceMs - elapsed)
    }
  }

  const pullCount = async () => {
    if (disposed) return
    try {
      const count = await options.fetchCount()
      if (!disposed) {
        applyCount(count)
      }
    } catch {
      /* sessiz yedek */
    }
  }

  const scheduleReconnect = () => {
    if (disposed || reconnectTimer !== null) return
    reconnectAttempt += 1
    const delay = Math.min(maxReconnectMs, 1000 * 2 ** (reconnectAttempt - 1))
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null
      connectRealtime()
    }, delay)
  }

  const connectRealtime = () => {
    if (disposed) return
    if (unsubscribe) {
      unsubscribe()
      unsubscribe = null
    }
    unsubscribe = options.subscribeSignal(
      () => {
        void pullCount()
      },
      (connected) => {
        if (disposed) return
        options.onLiveChange(connected)
        if (connected) {
          reconnectAttempt = 0
        } else {
          scheduleReconnect()
        }
      },
    )
  }

  void pullCount()
  connectRealtime()
  const pollTimer = setInterval(() => {
    void pullCount()
  }, pollIntervalMs)

  return () => {
    disposed = true
    clearInterval(pollTimer)
    if (reconnectTimer !== null) clearTimeout(reconnectTimer)
    if (debounceTimer !== null) clearTimeout(debounceTimer)
    if (unsubscribe) unsubscribe()
  }
}
