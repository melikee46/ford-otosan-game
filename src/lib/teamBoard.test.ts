import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createTeamBoardController } from './teamBoard'

describe('canlı takım panosu dayanıklılığı', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('realtime kopunca üstel geri çekilme ile yeniden bağlanır ve 10 sn polling yedeğini çalıştırır', async () => {
    let countValue = 3
    const fetchCount = vi.fn(async () => countValue)
    const hooks: {
      stateCb?: (connected: boolean) => void
      signalCb?: () => void
    } = {}

    const subscribeSignal = vi.fn((onSignal: () => void, onStateChange: (connected: boolean) => void) => {
      hooks.signalCb = onSignal
      hooks.stateCb = onStateChange
      return vi.fn()
    })

    const onCount = vi.fn()
    const onLiveChange = vi.fn()

    const stop = createTeamBoardController({
      fetchCount,
      subscribeSignal,
      onCount,
      onLiveChange,
      pollIntervalMs: 10_000,
      debounceMs: 1000,
    })

    // İlk yükleme
    await vi.advanceTimersByTimeAsync(0)
    expect(fetchCount).toHaveBeenCalledTimes(1)
    expect(onCount).toHaveBeenCalledWith(3)
    expect(subscribeSignal).toHaveBeenCalledTimes(1)

    // Bağlantı koptuğunda 1 sn sonra yeniden bağlanmalı
    hooks.stateCb?.(false)
    expect(onLiveChange).toHaveBeenCalledWith(false)
    await vi.advanceTimersByTimeAsync(1000)
    expect(subscribeSignal).toHaveBeenCalledTimes(2)

    // İkinci kopmada 2 sn beklemeli
    hooks.stateCb?.(false)
    await vi.advanceTimersByTimeAsync(1500)
    expect(subscribeSignal).toHaveBeenCalledTimes(2)
    await vi.advanceTimersByTimeAsync(500)
    expect(subscribeSignal).toHaveBeenCalledTimes(3)

    // Yeniden bağlandığında sayaç sıfırlanır ve 10 sn polling devam eder
    hooks.stateCb?.(true)
    expect(onLiveChange).toHaveBeenCalledWith(true)
    countValue = 7
    await vi.advanceTimersByTimeAsync(10_000)
    expect(onCount).toHaveBeenLastCalledWith(7)

    // Arka arkaya hızlı broadcast sinyalleri 1 sn'de en fazla 1 ekran güncellemesi yapar (debounce)
    countValue = 8
    hooks.signalCb?.()
    await vi.advanceTimersByTimeAsync(100)
    countValue = 9
    hooks.signalCb?.()
    await vi.advanceTimersByTimeAsync(100)
    expect(onCount).not.toHaveBeenLastCalledWith(9)
    await vi.advanceTimersByTimeAsync(1000)
    expect(onCount).toHaveBeenLastCalledWith(9)

    stop()
  })
})
