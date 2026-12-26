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
      // Logged-in players prove it, since account players are locked
      const token = getHint() && (await (await import('./firebase')).idToken())
      const res = await fetch(url, {
        method: 'POST',
        body: JSON.stringify(action),
        headers: token ? { authorization: `Bearer ${token}` } : {},
      })
      const error = res.ok ? undefined : await res.text()
      // Joins show their own error inline, since a locked name offers login
      if (error && action.type !== 'join') alert(error)
      setState(await load(url))
      return error
    },
    [url],
  )

  return { state, send }
}

const stored = (key: string) => {
  let v = localStorage.getItem(key)
  if (!v) localStorage.setItem(key, (v = newId(16)))
  return v
}
// Persistent identity (per browser), so you can come back to a room later
const getPlayerId = () => stored('player-id')
// Proves this browser created its player id (which is public), so logging in can claim its rooms
export const getSecret = () => stored('player-secret')
// Per-question secret so this browser can take back its own answer without the server linking them.
// self/guess stay here too, so this player can look up what they submitted.
const answerKey = (qid: string) => `answer-secret:${qid}`
type StoredAnswer = { secret: string; self?: number; guess?: number }
const parseAnswer = (qid: string): StoredAnswer | null => {
  const v = localStorage.getItem(answerKey(qid))
  if (!v) return null
  if (v[0] !== '{') return { secret: v } // Answers stored before self/guess were kept locally
  try {
    return JSON.parse(v) as StoredAnswer
  } catch {
    return { secret: v }
  }
}
export const getAnswerSecret = (qid: string) => parseAnswer(qid)?.secret ?? ''
export const getMine = (qid: string) => {
  const a = parseAnswer(qid)
  return a && Number.isInteger(a.self) && Number.isInteger(a.guess)
    ? { self: a.self as number, guess: a.guess as number }
    : null
}
export const setAnswer = (qid: string, secret: string, self: number, guess: number) =>
  localStorage.setItem(answerKey(qid), JSON.stringify({ secret, self, guess }))
export const clearAnswerSecret = (qid: string) => localStorage.removeItem(answerKey(qid))
const noSubscribe = () => () => {}
export const usePlayerId = () => useSyncExternalStore(noSubscribe, getPlayerId, () => '')

// Minimize hydration flash
export const { useHint, setHint, getHint } = (() => {
  /* Firebase keeps you logged in across reloads, but checking takes a moment. A localStorage
  hint (the logged-in phone number) shows "Logged in" instantly, and lets guests skip
  loading Firebase at all. Firebase then confirms in the background, e.g. if the session expired. */

  const HINT_KEY = 'logged-in-as'
  const listeners = new Set<() => void>()
  const getHint = () => localStorage.getItem(HINT_KEY)
  const setHint = (phone: string | null) => {
    if (phone) localStorage.setItem(HINT_KEY, phone)
    else localStorage.removeItem(HINT_KEY)
    listeners.forEach((l) => l())
  }
  const subscribe = (l: () => void) => {
    listeners.add(l)
    return () => void listeners.delete(l)
  }
  const useHint = () =>
    useSyncExternalStore(
      subscribe,
      getHint,
      // Unknown on the server, so don't guess
      () => undefined,
    )
  return { useHint, setHint, getHint }
})()
