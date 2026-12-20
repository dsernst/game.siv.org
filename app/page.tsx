'use client'

import { useRouter } from 'next/navigation'
import { newId } from '@/lib/useRoom'

export default function Home() {
  const router = useRouter()
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center gap-6 px-6 py-16">
      <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">game.siv.org</h1>
      <p className="text-base/7 text-pretty text-muted sm:text-lg/8">
        Propose statements, answer privately, and guess where the group stands. Score points for
        reading the group well, and for asking questions the group misjudges about itself.
      </p>
      <button
        className="inline-flex h-11 w-fit items-center rounded-full bg-fg px-6 text-sm font-medium text-bg shadow-card transition hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent active:scale-[.98]"
        onClick={() => router.push(`/r/${newId()}`)}
      >
        New room
      </button>
    </main>
  )
}
