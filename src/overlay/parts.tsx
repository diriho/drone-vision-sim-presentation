/** Shared presentation furniture: chips, readouts, meters, pipeline nodes. */

import type { CSSProperties, ReactNode } from 'react'
import { STATUS_LABEL, type Status } from '../show/facts'
import { C } from '../ui/theme'
import { clamp } from '../lib/math'

export function Chip({ status, children }: { status: Status; children?: ReactNode }) {
  return (
    <span className={`chip ${status}`}>
      {children ?? STATUS_LABEL[status]}
    </span>
  )
}

export function Kicker({
  children,
  tone = 'neutral',
  style,
}: {
  children: ReactNode
  tone?: 'neutral' | 'perception' | 'control'
  style?: CSSProperties
}) {
  return (
    <div className={`kicker ${tone === 'neutral' ? '' : tone}`} style={style}>
      {children}
    </div>
  )
}

export function Readout({
  rows,
}: {
  rows: Array<[string, string | number, string?]>
}) {
  return (
    <dl className="readout">
      {rows.map(([k, v, color]) => (
        <div key={k} style={{ display: 'contents' }}>
          <dt>{k}</dt>
          <dd style={color ? { color } : undefined}>{v}</dd>
        </div>
      ))}
    </dl>
  )
}

export function Meter({
  value,
  max = 1,
  threshold,
  tone = 'perception',
}: {
  value: number
  max?: number
  threshold?: number
  tone?: 'perception' | 'control'
}) {
  return (
    <div className="meter">
      <i className={tone === 'control' ? 'control' : ''} style={{ width: `${clamp(value / max) * 100}%` }} />
      {threshold !== undefined && <span className="thresh" style={{ left: `${clamp(threshold / max) * 100}%` }} />}
    </div>
  )
}

/** One box in an animated pipeline. */
export function Node({
  label,
  sub,
  tone,
  state,
  width,
  subLines = 2,
}: {
  label: string
  sub?: string
  tone: 'perception' | 'control' | 'neutral'
  /** 0 = waiting, 1 = active, 2 = done */
  state: 0 | 1 | 2
  width?: number
  /** Lines of height every sub-label reserves, so a row of boxes stays even. */
  subLines?: number
}) {
  const accent = tone === 'perception' ? C.yellow : tone === 'control' ? C.blue : C.g400
  const active = state === 1
  const done = state === 2
  return (
    <div
      style={{
        position: 'relative',
        minWidth: width ?? 0,
        padding: '13px 14px 14px',
        background: active ? (tone === 'perception' ? 'rgba(255,200,61,0.16)' : 'rgba(23,105,170,0.1)') : 'rgba(255,255,255,0.86)',
        boxShadow: `inset 0 0 0 ${active ? 2 : 1}px ${active ? accent : done ? 'rgba(58,63,73,0.3)' : 'rgba(216,219,224,1)'}`,
        borderRadius: 2,
        transition: 'all 0.45s cubic-bezier(0.22,1,0.36,1)',
        opacity: state === 0 ? 0.42 : 1,
      }}
    >
      <div
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          bottom: 0,
          width: 3,
          background: accent,
          opacity: active ? 1 : done ? 0.5 : 0.22,
          transition: 'opacity 0.45s',
        }}
      />
      <div
        style={{
          fontFamily: 'var(--mono)',
          fontSize: 'clamp(15px, 1.25vw, 19px)',
          fontWeight: 700,
          letterSpacing: '0.03em',
          color: C.black,
          lineHeight: 1.2,
          whiteSpace: 'nowrap',
        }}
      >
        {label}
      </div>
      {sub && (
        <div
          style={{
            minHeight: `${1.3 * subLines}em`, // the same lines in every box, so the rows stay even
            fontFamily: 'var(--mono)',
            fontSize: 'clamp(13px, 1.05vw, 16px)',
            color: C.g500,
            marginTop: 4,
            letterSpacing: '0.02em',
            lineHeight: 1.3,
          }}
        >
          {sub}
        </div>
      )}
    </div>
  )
}

/** A connector between pipeline nodes that fills as the signal passes. */
export function Flow({
  vertical,
  progress,
  tone = 'neutral',
  length = 24,
}: {
  vertical?: boolean
  progress: number
  tone?: 'perception' | 'control' | 'neutral'
  length?: number
}) {
  const accent = tone === 'perception' ? C.yellow : tone === 'control' ? C.blue : C.g400
  const k = clamp(progress)
  return (
    <div
      style={{
        position: 'relative',
        width: vertical ? 2 : length,
        height: vertical ? length : 2,
        background: C.g200,
        flex: '0 0 auto',
        alignSelf: 'center',
      }}
    >
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background: accent,
          transformOrigin: vertical ? 'top' : 'left',
          transform: vertical ? `scaleY(${k})` : `scaleX(${k})`,
        }}
      />
      {k > 0.02 && k < 0.999 && (
        <div
          style={{
            position: 'absolute',
            left: vertical ? -2 : `calc(${k * 100}% - 3px)`,
            top: vertical ? `calc(${k * 100}% - 3px)` : -2,
            width: 6,
            height: 6,
            borderRadius: 3,
            background: accent,
            boxShadow: `0 0 8px ${accent}`,
          }}
        />
      )}
    </div>
  )
}

/** A short, neutral note explaining how a claim is grounded. */
export function Source({ children }: { children: ReactNode }) {
  return (
    <div
      style={{
        fontFamily: 'var(--mono)',
        fontSize: 15,
        lineHeight: 1.45,
        color: C.g400,
        letterSpacing: '0.02em',
      }}
    >
      {children}
    </div>
  )
}

/** Big numeric callout. */
export function Stat({
  value,
  unit,
  label,
  tone = 'neutral',
}: {
  value: string
  unit?: string
  label: string
  tone?: 'perception' | 'control' | 'neutral'
}) {
  const color = tone === 'perception' ? C.amber : tone === 'control' ? C.blue : C.black
  return (
    <div>
      <div
        className="mono"
        style={{ fontSize: 42, fontWeight: 700, letterSpacing: '-0.03em', color, lineHeight: 1 }}
      >
        {value}
        {unit && <span style={{ fontSize: 21, marginLeft: 4, color: C.g500 }}>{unit}</span>}
      </div>
      <div className="tiny" style={{ marginTop: 6 }}>
        {label}
      </div>
    </div>
  )
}
