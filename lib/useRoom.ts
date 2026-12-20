'use client'

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { GameEvent } from './game'

type Msg = { kind: 'events'; events: GameEvent[] } | { kind: 'hello' }

export const newId = () => crypto.randomUUID().slice(0, 8)

/*
ponytail: transport is BroadcastChannel + localStorage, so "multiplayer" only spans
tabs of one browser. It's the play-testing stand-in for a real backend: swap this
hook's internals (e.g. Pusher relay or a persistent DB for async play) and keep the
same { events, send } shape.
*/
export function useRoom(room: string) {
  const [events, setEvents] = useState<GameEvent[]>([])
  const byId = useRef(new Map<string, GameEvent>())
  const channel = useRef<BroadcastChannel>(null)
  const key = `game-room:${room}`

  const merge = useCallback(
    (incoming: GameEvent[]) => {
      let changed = false
      for (const e of incoming) {
        if (byId.current.has(e.id)) continue
        byId.current.set(e.id, e)
        changed = true
      }
      if (!changed) return
      const all = [...byId.current.values()]
      localStorage.setItem(key, JSON.stringify(all))
      setEvents(all)
    },
    [key],
  )

  useEffect(() => {
    byId.current = new Map()
    merge(JSON.parse(localStorage.getItem(key) ?? '[]'))

    const ch = new BroadcastChannel(key)
    channel.current = ch
    ch.onmessage = ({ data }: MessageEvent<Msg>) => {
      if (data.kind === 'events') merge(data.events)
      if (data.kind === 'hello')
        ch.postMessage({
          kind: 'events',
          events: [...byId.current.values()],
        } satisfies Msg)
    }
    ch.postMessage({ kind: 'hello' } satisfies Msg)
    return () => ch.close()
  }, [key, merge])

  const send = useCallback(
    (e: GameEvent) => {
      merge([e])
      channel.current?.postMessage({
        kind: 'events',
        events: [e],
      } satisfies Msg)
    },
    [merge],
  )

  return { events, send }
}

// Per-tab identity, so multiple tabs can play as different people
const getPlayerId = () => {
  let me = sessionStorage.getItem('player-id')
  if (!me) sessionStorage.setItem('player-id', (me = newId()))
  return me
}
const noSubscribe = () => () => {}
export const usePlayerId = () => useSyncExternalStore(noSubscribe, getPlayerId, () => '')
