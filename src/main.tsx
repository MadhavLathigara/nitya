import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/inter/400.css'
import '@fontsource/inter/500.css'
import '@fontsource/inter/600.css'
import '@fontsource/newsreader/400.css'
import '@fontsource/newsreader/500.css'
import '@fontsource/newsreader/600.css'
import '@fontsource/newsreader/400-italic.css'
import './styles.css'
import App from './App.tsx'
import { applyTheme, normalizeTheme } from './lib/themes'

// iPhone keyboard fix: Safari does not shrink the page when the keyboard opens,
// so bottom sheets end up behind it. We track the *visible* area and size pop-ups to it.
// iPhone keyboard. Safari does not make the page smaller when the keyboard opens:
// it only shrinks the "visible area" (visualViewport). We measure it and set two values:
//   --vv-top  how far the visible area is moved down (Safari pans to the box you typed in)
//   --kb      how much of the bottom of the screen is hidden (by the keyboard)
// Pop-ups use them as inner space only; the dark cover always stays full screen.
function trackVisibleArea() {
  const vv = window.visualViewport
  const root = document.documentElement
  if (!vv) return
  const update = () => {
    const full = root.clientHeight // the page height; does not change with the keyboard
    const h = vv.height
    // Safari can report odd numbers (0 or negative after switching apps): then assume no keyboard
    const ok = h > 0 && h <= full + 1
    const top = ok ? Math.max(0, Math.min(vv.offsetTop, full - h)) : 0
    const kb = ok ? Math.max(0, Math.round(full - (top + h))) : 0
    root.style.setProperty('--vv-top', `${Math.round(top)}px`)
    root.style.setProperty('--kb', `${kb}px`)
    return [kb, top]
  }
  // Keep the box you are typing in visible inside its pop-up.
  // Box positions on iPhone are measured from the top of the visible area, elsewhere from the
  // top of the page; the full-screen cover tells us which, so this works in both cases.
  let timer = 0
  const keepFocusVisible = () => {
    window.clearTimeout(timer)
    timer = window.setTimeout(() => {
      const el = document.activeElement as HTMLElement | null
      if (!el || !/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) return
      const sheet = el.closest('.sheet') as HTMLElement | null
      const cover = el.closest('.overlay') as HTMLElement | null
      if (!sheet || !cover) return
      const vtop = parseFloat(root.style.getPropertyValue('--vv-top')) || 0
      const kb = parseFloat(root.style.getPropertyValue('--kb')) || 0
      const c = cover.getBoundingClientRect()
      const visTop = c.top + vtop + 8
      const visBottom = c.bottom - kb - 16
      const r = el.getBoundingClientRect()
      if (r.bottom > visBottom) sheet.scrollTop += Math.min(r.bottom - visBottom, r.top - visTop)
      else if (r.top < visTop) sheet.scrollTop -= visTop - r.top
    }, 120)
  }
  // Only move the pop-up right after you tap a box, or when the keyboard opens.
  // Never while you scroll it yourself (iPhone sends many resize events then).
  let lastKb = 0
  let lastTop = 0
  let lastFocus = 0
  const measure = () => {
    const [kb, top] = update()
    // keyboard opened, Safari moved the visible area, or you just tapped a box
    if (kb - lastKb > 40 || Math.abs(top - lastTop) > 40 || Date.now() - lastFocus < 1000) keepFocusVisible()
    lastKb = kb
    lastTop = top
  }
  // measure again a few times after the keyboard opens or closes (its animation is slow)
  const later = () => [60, 250, 500, 900].forEach((ms) => setTimeout(measure, ms))
  update()
  vv.addEventListener('resize', measure)
  vv.addEventListener('scroll', measure)
  window.addEventListener('resize', measure)
  window.addEventListener('orientationchange', later)
  document.addEventListener('focusin', () => {
    lastFocus = Date.now()
    later()
  })
  document.addEventListener('focusout', later)
}
trackVisibleArea()

// Show the saved colour template straight away (no flash of the light theme when you use Black).
try {
  applyTheme(normalizeTheme(localStorage.getItem('nitya-theme') ?? 'paper'))
} catch {
  /* ignore */
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
