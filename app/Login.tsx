'use client'

import { useState } from 'react'
import { field, primary } from '@/lib/styles'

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

// ponytail: stubs so the UI can be iterated on before Firebase is wired up
const sendCode = (phone: string) => new Promise((r) => setTimeout(r, 600, phone))
const verifyCode = (code: string) =>
  new Promise((r, reject) => setTimeout(() => (code === '000000' ? reject() : r(code)), 600))

export function Login() {
  const [step, setStep] = useState<'phone' | 'code' | 'done'>('phone')
  const [phone, setPhone] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  if (step !== 'done')
    return (
      <form
        className="flex max-w-sm flex-col gap-2"
        onSubmit={async (e) => {
          e.preventDefault()
          const value = (e.currentTarget.elements.namedItem('value') as HTMLInputElement).value
          setBusy(true)
          setError('')
          try {
            if (step === 'phone') {
              await sendCode(toE164(value))
              setPhone(value)
              setStep('code')
            } else {
              await verifyCode(value.trim())
              setStep('done')
            }
          } catch {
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
    <p className="text-sm text-muted">
      Logged in as {phone}{' '}
      <button
        type="button"
        className="ml-1 cursor-pointer text-xs underline"
        onClick={() => {
          setPhone('')
          setStep('phone')
        }}
      >
        Log out
      </button>
    </p>
  )
}
