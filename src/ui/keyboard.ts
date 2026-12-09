import { useEffect } from 'react'
import { useShow } from '../show/store'
import { SCENES } from '../show/timeline'
import { activeVideo } from '../overlay/videoControl'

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
          break
        case '.':
          // Skip the rest of the beat and hold on its final frame.
          s.settle()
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
        // The footage scenes: pause or play the video, and its sound.
        case 'p':
        case 'P':
          handled = activeVideo.toggle()
          break
        case 'm':
        case 'M':
          handled = activeVideo.toggleMute()
          break
        // Side-by-side footage: shift the second clip by a tenth of a second.
        case '[':
          handled = activeVideo.nudge(-0.1)
          break
        case ']':
          handled = activeVideo.nudge(0.1)
          break
        default: {
          // 1-9 jump straight to a scene, and 0 to the tenth.
          const digit = /^Digit([0-9])$/.exec(e.code)
          if (digit) {
            const n = Number(digit[1])
            const idx = (n === 0 ? 10 : n) - 1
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
