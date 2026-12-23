'use client'

import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import type { Action, RoomState } from './game'

// Not crypto.randomUUID(): it's missing on plain-http LAN addresses (phones hitting a dev laptop)
export const newId = (bytes = 6) =>
  Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('')

const load = async (url: string): Promise<RoomState | null> => {
  const res = await fetch(url)
  return res.ok ? res.json() : null
}

/*
ponytail: transport is polling the server every 2s. Upgrade to SSE/websockets
if rooms get busy, keeping the same { state, send } shape.
*/
export function useRoom(room: string) {
  const [state, setState] = useState<RoomState | null>(null)
  const url = `/api/rooms/${room}`

  useEffect(() => {
    const refresh = () => {
      if (!document.hidden) load(url).then(setState)
    }
    refresh()
    const t = setInterval(refresh, 2000)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      clearInterval(t)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [url])

  const send = useCallback(
    async (action: Action) => {
      const res = await fetch(url, { method: 'POST', body: JSON.stringify(action) })
      if (!res.ok) alert(await res.text())
      setState(await load(url))
    },
    [url],
  )

  return { state, send }
}

// Persistent identity (per browser), so you can come back to a room later
const getPlayerId = () => {
  let me = localStorage.getItem('player-id')
  if (!me) localStorage.setItem('player-id', (me = newId(16)))
  return me
}
const noSubscribe = () => () => {}
export const usePlayerId = () => useSyncExternalStore(noSubscribe, getPlayerId, () => '')
