import { describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { ErrorBoundary, SafeContentScreen, SafeFailureScreen } from './ErrorBoundary'

describe('hata sınırları', () => {
  it('hata yakalandığında güvenli kurtarma ekranına geçer', () => {
    expect(ErrorBoundary.getDerivedStateFromError()).toEqual({ hasError: true })
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const boundary = new ErrorBoundary({ children: <div>ok</div> })
    boundary.componentDidCatch(new Error('kasıtlı test hatası'), { componentStack: 'Test' })
    expect(consoleSpy).toHaveBeenCalledOnce()
    consoleSpy.mockRestore()
  })

  it('SafeFailureScreen beklenen metni ve iki butonu gösterir', () => {
    const html = renderToStaticMarkup(<SafeFailureScreen />)
    expect(html).toContain('Bir şey ters gitti. Baştan başla')
    expect(html).toContain('Kaldığım yerden dene')
    expect(html).toContain('Baştan başla')
  })

  it('SafeContentScreen geçersiz kartta ana ekrana dönüş sunar', () => {
    const html = renderToStaticMarkup(<SafeContentScreen />)
    expect(html).toContain('Bu adım bulunamadı.')
    expect(html).toContain('Ana ekrana dön')
  })
})
