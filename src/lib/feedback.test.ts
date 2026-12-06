import { describe, expect, it, vi } from 'vitest'
import { getTurkishVoice, speakTurkish, triggerCautionFeedback } from './feedback'

describe('ses ve titreşim dayanıklılığı', () => {
  it('speechSynthesis yoksa sessizce false döner', () => {
    vi.stubGlobal('window', {})
    expect(getTurkishVoice()).toBeNull()
    expect(speakTurkish('Test metni')).toBe(false)
  })

  it('tr-TR sesi yoksa İngilizce sese düşmez, yazılı metne bırakır', () => {
    const speakMock = vi.fn()
    vi.stubGlobal('window', {
      speechSynthesis: {
        getVoices: () => [{ lang: 'en-US', name: 'English' }],
        cancel: vi.fn(),
        speak: speakMock,
      },
    })
    vi.stubGlobal('SpeechSynthesisUtterance', function MockUtterance() {})
    expect(getTurkishVoice()).toBeNull()
    expect(speakTurkish('Test metni')).toBe(false)
    expect(speakMock).not.toHaveBeenCalled()
  })

  it('navigator.vibrate yoksa çökmez', () => {
    vi.stubGlobal('navigator', {})
    expect(triggerCautionFeedback(180)).toEqual({ vibrated: false, audioPlayed: false })
  })
})
