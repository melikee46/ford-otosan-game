import { useEffect, useState } from 'react'

let unlocked = false
let audioCtx: AudioContext | null = null
const listeners = new Set<(value: boolean) => void>()

function notify(): void {
  for (const listener of listeners) {
    listener(unlocked)
  }
}

function getAudioContext(): AudioContext | null {
  try {
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctor) return null
    if (!audioCtx) {
      audioCtx = new Ctor()
    }
    if (audioCtx.state === 'suspended') {
      void audioCtx.resume()
    }
    return audioCtx
  } catch {
    return null
  }
}

function playTone(frequencies: number[], durationSec = 0.08): boolean {
  if (!unlocked) return false
  const ctx = getAudioContext()
  if (!ctx) return false
  try {
    const now = ctx.currentTime
    frequencies.forEach((freq, index) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(freq, now + index * durationSec)
      gain.gain.setValueAtTime(0.001, now + index * durationSec)
      gain.gain.exponentialRampToValueAtTime(0.05, now + index * durationSec + 0.015)
      gain.gain.exponentialRampToValueAtTime(0.001, now + (index + 1) * durationSec)
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(now + index * durationSec)
      osc.stop(now + (index + 1) * durationSec + 0.01)
    })
    return true
  } catch {
    return false
  }
}

export function isAudioUnlocked(): boolean {
  return unlocked
}

export function unlockAudio(): boolean {
  unlocked = true
  getAudioContext()
  try {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.getVoices()
    }
  } catch { /* sessizce devam */ }
  playTone([440, 554], 0.06)
  notify()
  return true
}

export function getTurkishVoice(): SpeechSynthesisVoice | null {
  try {
    if (typeof window === 'undefined' || !('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') {
      return null
    }
    const voices = window.speechSynthesis.getVoices()
    return (
      voices.find((item) => item.lang.toLowerCase() === 'tr-tr') ??
      voices.find((item) => item.lang.toLowerCase().startsWith('tr')) ??
      null
    )
  } catch {
    return null
  }
}

export function speakTurkish(text: string): boolean {
  if (!unlocked) {
    unlockAudio()
  }
  const trVoice = getTurkishVoice()
  if (!trVoice) {
    return false
  }
  try {
    window.speechSynthesis.cancel()
    const utterance = new SpeechSynthesisUtterance(text)
    utterance.lang = 'tr-TR'
    utterance.voice = trVoice
    window.speechSynthesis.speak(utterance)
    return true
  } catch {
    return false
  }
}

export function triggerCautionFeedback(durationMs = 180): { vibrated: boolean; audioPlayed: boolean } {
  let vibrated = false
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      vibrated = navigator.vibrate(durationMs)
    }
  } catch {
    vibrated = false
  }
  const audioPlayed = !vibrated ? playTone([330, 262], 0.09) : false
  return { vibrated, audioPlayed }
}

export function useAudioFeedback() {
  const [isUnlocked, setIsUnlocked] = useState(unlocked)
  const [hasTrVoice, setHasTrVoice] = useState(() => getTurkishVoice() !== null)

  useEffect(() => {
    const onUnlock = (value: boolean) => setIsUnlocked(value)
    listeners.add(onUnlock)

    const refreshVoices = () => setHasTrVoice(getTurkishVoice() !== null)
    refreshVoices()

    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.addEventListener?.('voiceschanged', refreshVoices)
      }
    } catch { /* devam */ }

    return () => {
      listeners.delete(onUnlock)
      try {
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
          window.speechSynthesis.removeEventListener?.('voiceschanged', refreshVoices)
        }
      } catch { /* devam */ }
    }
  }, [])

  return { isUnlocked, hasTrVoice, unlockAudio, speakTurkish }
}
