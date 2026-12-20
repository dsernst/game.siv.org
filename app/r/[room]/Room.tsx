'use client'

import { useParams } from 'next/navigation'
import { useState, type CSSProperties } from 'react'
import { scores as getScores, type RoomState, type Stats } from '@/lib/game'
import { usePlayerId, useRoom } from '@/lib/useRoom'

type Question = RoomState['questions'][number]

const focus =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent'
const field = `h-11 min-w-0 flex-1 rounded-full border border-line bg-surface px-4 text-sm shadow-card backdrop-blur-xl transition placeholder:text-muted focus:border-accent focus:outline-none focus:ring-3 focus:ring-accent-soft`
const primary = `inline-flex h-11 shrink-0 items-center rounded-full bg-fg px-5 text-sm font-medium text-bg shadow-card transition hover:opacity-90 active:scale-[.98] ${focus}`
const secondary = `inline-flex h-10 items-center rounded-full border border-line bg-surface px-4 text-sm font-medium backdrop-blur transition hover:bg-subtle disabled:pointer-events-none disabled:opacity-40 ${focus}`

export function Room() {
  const { room } = useParams<{ room: string }>()
  const { state, send } = useRoom(room)
  const me = usePlayerId()

  if (!me || !state) return null
  const { names, questions } = state
  const scores = getScores(questions)
  if (!names[me]) return <JoinForm onJoin={(name) => send({ type: 'join', player: me, name })} />

  return (
    <main className="mx-auto max-w-xl space-y-8 px-4 py-10 sm:px-6 sm:py-14">
      <header className="space-y-4">
        <div className="space-y-1">
          <h1 className="text-xl font-semibold tracking-tight">
            Room <span className="font-mono text-muted">{room}</span>
          </h1>
          <p className="text-sm text-muted">Share this page&apos;s URL to invite others.</p>
        </div>
        <ul className="flex flex-wrap gap-2 text-sm">
          {Object.entries(names).map(([id, name]) => (
            <li
              key={id}
              className={`flex items-center gap-2 rounded-full border bg-surface py-1 pr-3 pl-1 backdrop-blur ${id === me ? 'border-accent/50 font-medium' : 'border-line'}`}
            >
              <span
                aria-hidden
                className={`grid size-6 place-items-center rounded-full text-[11px] font-semibold uppercase ${id === me ? 'bg-accent-soft text-fg' : 'bg-subtle text-muted'}`}
              >
                {name.slice(0, 1)}
              </span>
              {name}
              <span className="text-muted tabular-nums">{Math.round((scores[id] ?? 0) / 2)}</span>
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
        <input name="text" placeholder="Do you agree that…" className={field} />
        <button className={primary}>Ask</button>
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
      className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-4 px-6"
      onSubmit={(e) => {
        e.preventDefault()
        const name = (e.currentTarget.elements.namedItem('name') as HTMLInputElement).value.trim()
        if (name) onJoin(name)
      }}
    >
      <h1 className="text-xl font-semibold tracking-tight">What should we call you?</h1>
      <div className="flex gap-2">
        <input name="name" placeholder="Your name" autoFocus className={field} />
        <button className={primary}>Join</button>
      </div>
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
    <section className="space-y-5 rounded-3xl border border-line bg-surface p-5 shadow-card backdrop-blur-xl sm:p-6">
      <div className="space-y-1.5">
        <p className="text-base/6 font-medium text-pretty">{q.text}</p>
        <p className="text-xs text-muted">
          asked by {names[q.by]} · answered:{' '}
          {q.responded.map((id) => names[id]).join(', ') || 'nobody yet'}
        </p>
      </div>

      {q.stats ? (
        <Result stats={q.stats} />
      ) : (
        <>
          {!answered && (
            <div className="space-y-5">
              <Slider label="You" value={self} onChange={setSelf} />
              <div className="[--fill:var(--guess)]">
                <Slider label="Your guess for the group" value={guess} onChange={setGuess} />
              </div>
            </div>
          )}
          <div className="flex items-center gap-2 border-t border-line pt-4">
            {answered ? (
              <span className="mr-auto text-sm text-muted">Answer locked in ✓</span>
            ) : (
              <button className={`${primary} h-9`} onClick={() => onAnswer(self, guess)}>
                Submit answer
              </button>
            )}
            <button className={secondary} disabled={q.responded.length < 2} onClick={onReveal}>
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
    <label className="block space-y-2 text-sm">
      <span className="flex items-baseline justify-between font-medium">
        {label}
        <span className="text-xs font-semibold text-[color:var(--fill,var(--accent))] tabular-nums">{value}</span>
      </span>
      <input
        type="range"
        min={-100}
        max={100}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="range"
        style={{ '--pct': pos(value) } as CSSProperties}
      />
      <span className="flex justify-between text-xs text-muted">
        <span>Disagree</span>
        <span>Agree</span>
      </span>
    </label>
  )
}

const pos = (v: number) => `${(Math.max(-100, Math.min(100, v)) + 100) / 2}%`

function Result({ stats }: { stats: Stats }) {
  return (
    <div className="animate-reveal space-y-4 text-sm">
      <div>
        <div className="relative h-11 overflow-hidden rounded-2xl bg-subtle">
          <div className="absolute inset-y-0 left-1/2 border-l border-dashed border-line" />
          {/* Spread band: mean ± 1 std dev */}
          <div
            className="absolute inset-y-3 rounded-full bg-accent-soft"
            style={{
              left: pos(stats.mean - stats.spread),
              right: `calc(100% - ${pos(stats.mean + stats.spread)})`,
            }}
          />
          <div
            className="absolute inset-y-1.5 w-1 -translate-x-1/2 rounded-full bg-accent"
            style={{ left: pos(stats.mean) }}
            title="Actual"
          />
          <div
            className="absolute inset-y-1.5 w-1 -translate-x-1/2 rounded-full bg-guess"
            style={{ left: pos(stats.guess) }}
            title="Guessed"
          />
        </div>
        <div className="mt-1.5 flex justify-between text-[11px] text-muted tabular-nums">
          <span>−100 Disagree</span>
          <span>0</span>
          <span>Agree 100</span>
        </div>
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        <li className="flex items-center gap-1.5">
          <span className="h-3 w-1 rounded-full bg-accent" /> Actual
        </li>
        <li className="flex items-center gap-1.5">
          <span className="h-2 w-3 rounded-full bg-accent-soft" /> Spread (±1σ)
        </li>
        <li className="flex items-center gap-1.5">
          <span className="h-3 w-1 rounded-full bg-guess" /> Guessed
        </li>
      </ul>
      <dl className="grid grid-cols-4 divide-x divide-line overflow-hidden rounded-2xl border border-line bg-subtle text-center">
        {[
          ['Actual', Math.round(stats.mean), 'text-accent'],
          ['Guessed', Math.round(stats.guess), 'text-guess'],
          ['Surprisal', `${Math.round(stats.surprisal / 2)}/100`, ''],
          ['Answers', stats.n, ''],
        ].map(([k, v, color]) => (
          <div key={k} className="px-2 py-2.5">
            <dt className="text-[11px] text-muted">{k}</dt>
            <dd className={`mt-0.5 text-base font-semibold tabular-nums ${color}`}>{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}
