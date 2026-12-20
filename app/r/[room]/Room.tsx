'use client'

import { useParams } from 'next/navigation'
import { useState } from 'react'
import { scores as getScores, type RoomState, type Stats } from '@/lib/game'
import { usePlayerId, useRoom } from '@/lib/useRoom'

type Question = RoomState['questions'][number]

export function Room() {
  const { room } = useParams<{ room: string }>()
  const { state, send } = useRoom(room)
  const me = usePlayerId()

  if (!me || !state) return null
  const { names, questions } = state
  const scores = getScores(questions)
  if (!names[me]) return <JoinForm onJoin={(name) => send({ type: 'join', player: me, name })} />

  return (
    <main className="mx-auto max-w-xl space-y-6 p-6">
      <header className="space-y-1">
        <h1 className="text-xl font-semibold">Room {room}</h1>
        <p className="text-sm text-zinc-500">Share this page&apos;s URL to invite others.</p>
        <ul className="flex flex-wrap gap-3 text-sm">
          {Object.entries(names).map(([id, name]) => (
            <li key={id} className={id === me ? 'font-semibold' : ''}>
              {name}: {Math.round((scores[id] ?? 0) / 2)}
            </li>
          ))}
        </ul>
      </header>

      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          const input = e.currentTarget.elements.namedItem('text') as HTMLInputElement
          const text = input.value.trim()
          if (!text) return
          send({ type: 'question', player: me, text })
          input.value = ''
        }}
      >
        <input
          name="text"
          placeholder="Do you agree that…"
          className="flex-1 rounded border px-3 py-2"
        />
        <button className="rounded bg-black px-4 py-2 text-white">Ask</button>
      </form>

      {[...questions].reverse().map((q) => (
        <QuestionCard
          key={q.id}
          q={q}
          me={me}
          names={names}
          onAnswer={(self, guess) => send({ type: 'answer', player: me, qid: q.id, self, guess })}
          onReveal={() => send({ type: 'reveal', player: me, qid: q.id })}
        />
      ))}
    </main>
  )
}

function JoinForm({ onJoin }: { onJoin: (name: string) => void }) {
  return (
    <form
      className="mx-auto flex max-w-sm gap-2 p-8"
      onSubmit={(e) => {
        e.preventDefault()
        const name = (e.currentTarget.elements.namedItem('name') as HTMLInputElement).value.trim()
        if (name) onJoin(name)
      }}
    >
      <input
        name="name"
        placeholder="Your name"
        autoFocus
        className="flex-1 rounded border px-3 py-2"
      />
      <button className="rounded bg-black px-4 py-2 text-white">Join</button>
    </form>
  )
}

function QuestionCard({
  q,
  me,
  names,
  onAnswer,
  onReveal,
}: {
  q: Question
  me: string
  names: Record<string, string>
  onAnswer: (self: number, guess: number) => void
  onReveal: () => void
}) {
  const answered = q.responded.includes(me)
  const [self, setSelf] = useState(0)
  const [guess, setGuess] = useState(0)

  return (
    <section className="space-y-3 rounded border p-4">
      <div>
        <p className="font-medium">{q.text}</p>
        <p className="text-xs text-zinc-500">
          asked by {names[q.by]} · answered:{' '}
          {q.responded.map((id) => names[id]).join(', ') || 'nobody yet'}
        </p>
      </div>

      {q.stats ? (
        <Result stats={q.stats} />
      ) : (
        <>
          {!answered && (
            <>
              <Slider label="You" value={self} onChange={setSelf} />
              <Slider label="Your guess for the group" value={guess} onChange={setGuess} />
            </>
          )}
          <div className="flex gap-2">
            {answered ? (
              <span className="py-1 text-sm text-zinc-500">Answer locked in ✓</span>
            ) : (
              <button
                className="rounded bg-black px-3 py-1 text-white"
                onClick={() => onAnswer(self, guess)}
              >
                Submit answer
              </button>
            )}
            <button
              className="rounded border px-3 py-1 disabled:opacity-40"
              disabled={q.responded.length < 2}
              onClick={onReveal}
            >
              Reveal
            </button>
          </div>
        </>
      )}
    </section>
  )
}

function Slider({
  label,
  value,
  onChange,
}: {
  label: string
  value: number
  onChange: (v: number) => void
}) {
  return (
    <label className="block text-sm">
      {label}
      <input
        type="range"
        min={-100}
        max={100}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full"
      />
      <span className="flex justify-between text-xs text-zinc-500">
        <span>Disagree</span>
        <span>Agree</span>
      </span>
    </label>
  )
}

const pos = (v: number) => `${(Math.max(-100, Math.min(100, v)) + 100) / 2}%`

function Result({ stats }: { stats: Stats }) {
  return (
    <div className="space-y-2 text-sm">
      <div className="relative h-8 rounded bg-zinc-100">
        {/* Spread band: mean ± 1 std dev */}
        <div
          className="absolute inset-y-2 rounded bg-blue-200"
          style={{
            left: pos(stats.mean - stats.spread),
            right: `calc(100% - ${pos(stats.mean + stats.spread)})`,
          }}
        />
        <div
          className="absolute inset-y-0 w-1 bg-blue-600"
          style={{ left: pos(stats.mean) }}
          title="Actual"
        />
        <div
          className="absolute inset-y-0 w-1 bg-orange-500"
          style={{ left: pos(stats.guess) }}
          title="Guessed"
        />
      </div>
      <p>
        <span className="text-blue-600">Actual {Math.round(stats.mean)}</span> ·{' '}
        <span className="text-orange-500">Guessed {Math.round(stats.guess)}</span> · Surprisal{' '}
        <strong>{Math.round(stats.surprisal / 2)}</strong>/100 · {stats.n} answers
      </p>
    </div>
  )
}
