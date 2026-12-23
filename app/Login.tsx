'use client'

import type { ConfirmationResult } from 'firebase/auth'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { field, primary } from '@/lib/styles'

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

// Minimize hydration flash
const { useHint, setHint } = (() => {
  /* Firebase keeps you logged in across reloads, but checking takes a moment. A localStorage
  hint (the logged-in phone number) shows "Logged in" instantly, and lets guests skip
  loading Firebase at all. Firebase then confirms in the background, e.g. if the session expired. */

  const HINT_KEY = 'logged-in-as'
  const listeners = new Set<() => void>()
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
      () => localStorage.getItem(HINT_KEY),
      // Unknown on the server, so don't guess
      () => undefined,
    )
  return { useHint, setHint }
})()

const fadeIn = 'transition-opacity duration-500 starting:opacity-0' // Fade in after hydration

export function Login() {
  const loggedInAs = useHint()
  const [step, setStep] = useState<'phone' | 'code'>('phone')
  const [phone, setPhone] = useState('')
  const [confirmation, setConfirmation] = useState<ConfirmationResult>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!loggedInAs) return
    let unsubscribe: (() => void) | undefined
    firebase().then(({ onUser }) => {
      unsubscribe = onUser((user) => {
        if (!user) setHint(null)
      })
    })
    return () => unsubscribe?.()
  }, [loggedInAs])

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
    // ponytail: min-h roughly matches the form to avoid a shift. Drop once the rooms list lives here
    <p className={`min-h-18 text-sm text-muted ${fadeIn}`}>
      Logged in as {loggedInAs}{' '}
      <button
        type="button"
        className="ml-1 cursor-pointer text-xs underline"
        onClick={async () => {
          await (await firebase()).logOut()
          setHint(null)
          setPhone('')
          setStep('phone')
        }}
      >
        Log out
      </button>
    </p>
  )
}
