import type { ButtonHTMLAttributes, ReactNode } from 'react'
export function Button({ variant='primary', children, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary'|'safe'|'stop'|'ghost' }) { return <button className={`button ${variant}`} {...props}>{children}</button> }
export function Card({ children, dark=false }: { children: ReactNode; dark?: boolean }) { return <section className={`card ${dark ? 'dark-card' : ''}`}>{children}</section> }
export function ProgressBar() { return <div className="progress" aria-label="İlerleme"><span /></div> }
export function Badge({ children }: { children: ReactNode }) { return <span className="badge">{children}</span> }
export function ScreenShell({ children, dark=false }: { children: ReactNode; dark?: boolean }) { return <main className={`screen ${dark ? 'theme-dark' : ''}`}>{children}</main> }
