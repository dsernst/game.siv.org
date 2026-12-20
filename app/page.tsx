'use client'

import { useRouter } from 'next/navigation'
import { newId } from '@/lib/useRoom'

export default function Home() {
  const router = useRouter()
  return (
    <main className="mx-auto max-w-xl space-y-4 p-8">
      <h1 className="text-2xl font-semibold">game.siv.org</h1>
      <p className="text-zinc-600">
        Propose statements, answer privately, and guess where the group stands. Points go to whoever
        asks the question the group most misjudged about itself.
      </p>
      <button
        className="rounded bg-black px-4 py-2 text-white"
        onClick={() => router.push(`/r/${newId()}`)}
      >
        New room
      </button>
    </main>
  )
}
