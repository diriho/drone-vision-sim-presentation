/** A persistent, quiet marker of where the audience is in the show. */

import { useShow } from '../show/store'
import { SCENES } from '../show/timeline'
import { C } from '../ui/theme'

export function SceneBadge() {
  const scene = useShow((s) => s.scene)
  const fg = C.black
  const dim = C.g500

  return (
    <div
      style={{
        position: 'absolute',
        top: 'clamp(20px,2.6vh,34px)',
        right: 'clamp(34px,5vw,92px)',
        textAlign: 'right',
        padding: '9px 13px 11px',
        borderRadius: 2,
        background: 'rgba(244,245,247,0.86)',
        backdropFilter: 'blur(6px)',
        WebkitBackdropFilter: 'blur(6px)',
      }}
    >
      <div
        className="mono"
        style={{ fontSize: 14, letterSpacing: '0.18em', color: dim, fontWeight: 600 }}
      >
        {String(scene.n).padStart(2, '0')} / {String(SCENES.length).padStart(2, '0')}
        {scene.appendix && <span style={{ color: C.yellow, marginLeft: 8 }}>APPENDIX</span>}
      </div>
      <div
        className="mono"
        style={{ fontSize: 13, letterSpacing: '0.1em', color: dim, marginTop: 4, textTransform: 'uppercase' }}
      >
        {scene.subtitle}
      </div>
      <div
        style={{
          width: 46,
          height: 2,
          marginLeft: 'auto',
          marginTop: 8,
          background: `linear-gradient(90deg, ${C.yellow} 0 50%, ${C.blue} 50% 100%)`,
          opacity: 0.8,
        }}
      />
      <div className="mono" style={{ fontSize: 12.5, color: dim, marginTop: 10, opacity: 0.75 }}>
        SEEK-AND-FLY · <span style={{ color: fg }}>TEAM BIRDIE</span>
      </div>
    </div>
  )
}
