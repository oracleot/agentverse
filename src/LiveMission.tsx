import { Plus, RotateCcw } from 'lucide-react'
import type { useLiveRun } from './useLiveRun'

type Live = ReturnType<typeof useLiveRun>

export type LiveTone = 'ok' | 'busy' | 'pending' | 'warn' | 'error'

/** One readiness label for the Live banner, combining the runtime connection and the current mission. */
export function liveStatus(live: Live): { label: string; tone: LiveTone } {
  if (live.connection === 'checking') return { label: 'Connecting…', tone: 'pending' }
  if (live.connection === 'setup') return { label: 'Setup required', tone: 'warn' }
  if (live.connection === 'unavailable') return { label: 'Runtime offline', tone: 'error' }
  if (live.state === 'starting' || live.state === 'running') return { label: 'Mission running', tone: 'busy' }
  if (live.state === 'disconnected') return { label: 'Disconnected', tone: 'warn' }
  return { label: 'Ready', tone: 'ok' }
}

/** Errors, recovery and the finished-trace lock shown inside the Live mission card. */
export function LiveMission({ live, locked, onNewMission }: { live: Live; locked: boolean; onNewMission: () => void }) {
  const needsReconnect = live.connection === 'unavailable' || live.state === 'disconnected'
  return <>
    {live.error && <div className="runtime-error" role="alert">{live.error}</div>}
    {needsReconnect && <div className="runtime-actions"><button className="btn outline" onClick={() => void live.reconnect()}><RotateCcw size={12}/> Reconnect</button></div>}
    {locked && !live.active && <div className="trace-lock">
      <span>Viewing mission {live.runId ? live.runId.slice(0, 8) : 'trace'} · {live.state}. The team is a snapshot of that run.</span>
      <button className="btn outline" onClick={onNewMission}><Plus size={13}/> New mission</button>
    </div>}
  </>
}
