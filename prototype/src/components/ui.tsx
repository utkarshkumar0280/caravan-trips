import type { ReactNode } from 'react'
import type { Person } from '../data'

/* Small building blocks used on every screen. */

export function Avatar({ p, size = 28 }: { p: Person; size?: number }) {
  return (
    <span className="avatar" style={{ background: p.color, width: size, height: size, fontSize: size * 0.4 }} title={p.name}>
      {p.initials}
    </span>
  )
}

type ButtonProps = {
  children: ReactNode
  kind?: 'primary' | 'secondary' | 'ghost' | 'danger'
  onClick?: () => void
  icon?: ReactNode
  full?: boolean
}

export function Button({ children, kind = 'secondary', onClick, icon, full }: ButtonProps) {
  return (
    <button type="button" className={`btn btn-${kind}${full ? ' btn-full' : ''}`} onClick={onClick}>
      {icon}
      {children}
    </button>
  )
}

export function Chip({ children, onClick }: { children: ReactNode; onClick?: () => void }) {
  return (
    <button type="button" className={`chip${onClick ? '' : ' chip-static'}`} onClick={onClick}>
      {children}
    </button>
  )
}

export function Badge({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'neutral' | 'warn' | 'good' | 'info' }) {
  return <span className={`badge badge-${tone}`}>{children}</span>
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`card ${className}`}>{children}</div>
}

export function UserMsg({ children, status }: { children: ReactNode; status?: ReactNode }) {
  return (
    <div className="msg-user">
      <div className="bubble">{children}</div>
      {status && <div className="msg-status">{status}</div>}
    </div>
  )
}
