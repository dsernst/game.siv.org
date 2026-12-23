'use client'

import { useRouter } from 'next/navigation'
import { primary } from '@/lib/styles'
import { newId } from '@/lib/useRoom'
import { Login } from './Login'

export default function Home() {
  const router = useRouter()
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center gap-6 px-6 py-16">
      <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">game.siv.org</h1>
      <p className="text-base/7 text-pretty text-muted sm:text-lg/8">
        A game about reading the room. Think you know how your group really feels? Find out.
      </p>
      <button className={`${primary} w-fit`} onClick={() => router.push(`/r/${newId()}`)}>
        New room
      </button>
      <div className="mt-4 border-t border-line pt-6">
        {/* min-h matches the login form, so the page doesn't shift when it appears */}
        <div className="min-h-18">
          <Login />
        </div>
      </div>
    </main>
  )
}
