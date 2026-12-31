'use client'

import type { ConfirmationResult } from 'firebase/auth'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { field, primary } from '@/lib/styles'
import { getHint, setHint, useHint } from '@/lib/useRoom'

// Dynamic import keeps Firebase (~100KB) out of the initial bundle
const firebase = () => import('@/lib/firebase')

// US default: bare 10 digits → +1…; anything starting with + is left alone
const toE164 = (raw: string) => {
  const digits = raw.replace(/\D/g, '')
  return raw.trim().startsWith('+') || digits.length > 10 ? `+${digits}` : `+1${digits}`
}

// (555) 123-4567 as you type. International numbers starting with + are left alone
const formatUS = (raw: string) => {
  if (raw.trim().startsWith('+')) return raw
  const d = raw.replace(/\D/g, '').slice(0, 10)
  if (d.length < 4) return d
  if (d.length < 7) return `(${d.slice(0, 3)}) ${d.slice(3)}`
  return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`
}

type Room = { room: string; name: string; others: string[] }

// Last known rooms, shown instantly while fresh ones load
const ROOMS_KEY = 'cached-rooms'

// Links this device to the account (switching it to the account's player id), and lists its rooms
async function linkDevice() {
  const token = await (await firebase()).idToken()
  const res = await fetch('/api/link-device', {
    method: 'POST',
    headers: { authorization: `Bearer ${token}` },
    body: JSON.stringify({
      player: localStorage.getItem('player-id'),
      secret: localStorage.getItem('player-secret'),
    }),
  })
  if (!res.ok) throw new Error(await res.text())
  const { player, rooms }: { player: string; rooms: Room[] } = await res.json()
  localStorage.setItem('player-id', player)
  return rooms
}

const fadeIn = 'transition-opacity duration-500 starting:opacity-0' // Fade in after hydration

export function Login({ onLinked }: { onLinked?: () => void }) {
  const loggedInAs = useHint()
  const [step, setStep] = useState<'phone' | 'code'>('phone')
  const [phone, setPhone] = useState('')
  const [confirmation, setConfirmation] = useState<ConfirmationResult>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [rooms, setRooms] = useState<Room[] | undefined>(() =>
    typeof window === 'undefined'
      ? undefined
      : (JSON.parse(localStorage.getItem(ROOMS_KEY)!) ?? undefined),
  )

  useEffect(() => {
    if (!loggedInAs) return
    let unsubscribe: (() => void) | undefined
    const failed = (err: unknown) => {
      console.error(err)
      setError('Couldn’t load your rooms.')
    }
    firebase()
      .then(({ onUser }) => {
        unsubscribe = onUser((user) => {
          if (!user) {
            localStorage.removeItem(ROOMS_KEY)
            setRooms(undefined)
            return setHint(null)
          }
          linkDevice().then((rooms) => {
            if (!getHint()) return // Logged out while loading
            localStorage.setItem(ROOMS_KEY, JSON.stringify(rooms))
            setRooms(rooms)
            onLinked?.()
          }, failed)
        })
      })
      .catch(failed)
    return () => unsubscribe?.()
  }, [loggedInAs, onLinked])

  const loadingLoginState = loggedInAs === undefined

  if (!loggedInAs)
    return (
      <form
        inert={loadingLoginState}
        className={`flex max-w-sm flex-col gap-2 transition-opacity duration-500 ${loadingLoginState ? 'opacity-0' : ''}`}
        onSubmit={async (e) => {
          e.preventDefault()
          if (busy) return
          const value = (e.currentTarget.elements.namedItem('value') as HTMLInputElement).value
          setBusy(true)
          setError('')
          try {
            if (step === 'phone') {
              setConfirmation(await (await firebase()).sendCode(toE164(value)))
              setPhone(value)
              setStep('code')
            } else {
              await confirmation!.confirm(value.trim())
              setHint(phone)
            }
          } catch (err) {
            console.error(err)
            setError(step === 'phone' ? 'Couldn’t send a code. Check the number?' : 'Wrong code')
          } finally {
            setBusy(false)
          }
        }}
      >
        <p className="text-sm text-muted">
          {step === 'phone' ? (
            'Log in to see all your rooms.'
          ) : (
            <>
              Enter the code we texted to {phone}{' '}
              <button
                type="button"
                className="ml-1 cursor-pointer text-xs underline"
                onClick={() => setStep('phone')}
              >
                Change
              </button>
            </>
          )}
        </p>
        <div className="flex gap-2">
          <input
            key={step}
            name="value"
            // Not on first load: a focused phone field would make login look required
            autoFocus={step === 'code' || !!phone}
            {...(step === 'phone'
              ? {
                  type: 'tel',
                  autoComplete: 'tel',
                  placeholder: 'Phone number',
                  defaultValue: phone,
                  onChange: (e) => (e.target.value = formatUS(e.target.value)),
                }
              : {
                  inputMode: 'numeric',
                  autoComplete: 'one-time-code',
                  placeholder: '6-digit code',
                })}
            className={`${field} font-mono placeholder:font-sans`}
          />
          <button className={primary} disabled={busy}>
            {busy ? '…' : step === 'phone' ? 'Text me' : 'Log in'}
          </button>
        </div>
        {error && <p className="text-sm text-red-600">{error}</p>}
      </form>
    )

  return (
    // ponytail: min-h roughly matches the form to avoid a shift before the rooms list loads
    <div className={`min-h-18 space-y-3 ${fadeIn}`}>
      <p className="text-sm text-muted">
        Logged in as {loggedInAs}
        {/* Logout btn */}
        <button
          type="button"
          className="ml-1 cursor-pointer text-xs underline"
          onClick={async () => {
            await (await firebase()).logOut()
            setHint(null)
            localStorage.removeItem('player-id')
            localStorage.removeItem('player-secret')
            localStorage.removeItem(ROOMS_KEY)
            setRooms(undefined)
            setError('')
            setPhone('')
            setStep('phone')
          }}
        >
          Log out
        </button>
      </p>
      {rooms?.length ? (
        <ul className={`space-y-1 text-sm ${fadeIn}`}>
          {rooms.map(({ room, name, others }) => (
            <li key={room}>
              <Link href={`/r/${room}`} className="font-mono underline">
                {room}
              </Link>{' '}
              <span className="text-muted">
                {others.length ? ` w/ ${others.join(', ')}` : `as ${name}`}
              </span>
            </li>
          ))}
        </ul>
      ) : rooms ? null : error ? (
        <p className="text-sm text-red-600">{error}</p>
      ) : (
        <p role="status" className="animate-pulse text-sm text-muted">
          Loading your rooms…
        </p>
      )}
    </div>
  )
}
