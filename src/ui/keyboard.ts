import { useEffect } from 'react'
import { useShow } from '../show/store'
import { SCENES } from '../show/timeline'

async function toggleFullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  } catch {
    /* the browser refused; nothing useful to do */
  }
}

/**
 * Presenter keys. Browser defaults are suppressed only for the keys the show
 * uses, so the page can still be left with the usual shortcuts.
 */
export function useKeyboard() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        return
      }
      const s = useShow.getState()
      let handled = true

      switch (e.key) {
        case 'ArrowRight':
        case 'PageDown':
          s.next()
          break
        case 'ArrowLeft':
        case 'PageUp':
          s.prev()
          break
        case ' ':
        case 'Spacebar':
          s.toggle()
          break
        case 'Enter':
          s.next()
          if (!useShow.getState().playing) useShow.getState().play()
          break
        case 'Home':
          s.home()
          break
        case 'End':
          s.end()
          break
        case 'r':
        case 'R':
          s.replay()
          if (!useShow.getState().playing) useShow.getState().play()
          break
        case 'f':
        case 'F':
          void toggleFullscreen()
          break
        case 'Escape':
          if (useShow.getState().help) s.toggleHelp()
          else if (document.fullscreenElement) void document.exitFullscreen()
          else handled = false
          break
        case '?':
        case '/':
          s.toggleHelp()
          break
        case 's':
        case 'S':
          s.toggleStats()
          break
        default: {
          // 1-9 then 0 jump to a scene; shift reaches 11 and 12. e.code is
          // used rather than e.key because Shift+2 is "@" on most layouts.
          const digit = /^Digit([0-9])$/.exec(e.code)
          if (digit) {
            const n = digit[1] === '0' ? 10 : Number(digit[1])
            const idx = e.shiftKey ? n + 9 : n - 1
            if (idx >= 0 && idx < SCENES.length) s.goto(idx)
          } else {
            handled = false
          }
        }
      }

      if (handled) {
        e.preventDefault()
        e.stopPropagation()
      }
    }

    window.addEventListener('keydown', onKey, { capture: true })
    return () => window.removeEventListener('keydown', onKey, { capture: true })
  }, [])
}
