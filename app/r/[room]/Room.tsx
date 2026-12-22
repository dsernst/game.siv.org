'use client'

import { useParams } from 'next/navigation'
import { useState, type CSSProperties, type ReactNode } from 'react'
import {
  askerPoints,
  consensus,
  guessPoints,
  miss,
  scores as getScores,
  stance,
  type RoomState,
  type Stats,
  type Tally,
  verdict,
} from '@/lib/game'
import { usePlayerId, useRoom } from '@/lib/useRoom'
import { QrCode } from './QrCode'

type Question = RoomState['questions'][number]

const focus = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent'
const field = `h-11 min-w-0 flex-1 rounded-full border border-line bg-surface px-4 text-sm shadow-card backdrop-blur-xl transition placeholder:text-muted focus:border-accent focus:outline-none focus:ring-3 focus:ring-accent-soft`
const primary = `inline-flex h-11 shrink-0 items-center rounded-full bg-fg px-5 text-sm font-medium text-bg shadow-card transition hover:opacity-80 active:scale-[.95] cursor-pointer ${focus}`
const secondary = `inline-flex h-10 items-center rounded-full border border-line bg-surface px-4 text-sm font-medium backdrop-blur transition hover:bg-subtle disabled:pointer-events-none disabled:opacity-40  active:scale-[.95] cursor-pointer ${focus}`

export function Room() {
  const { room } = useParams<{ room: string }>()
  const { state, send } = useRoom(room)
  const me = usePlayerId()
  const [sortBy, setSortBy] = useState<'guessing' | 'asking'>('guessing')
  if (!me || !state) return null
  const { names, questions } = state
  const { asking, guessing } = getScores(questions)
  const tallies = { guessing, asking }
  // Rank by average, so players aren't favored for answering or asking more; unscored sink to the bottom
  const avgOf = (id: string) => {
    const t = tallies[sortBy][id]
    return t ? t.total / t.count : -1
  }
  const players = Object.entries(names).sort(([a], [b]) => avgOf(b) - avgOf(a))
  const sortHeader = (col: 'guessing' | 'asking', label: string, title: string) => (
    <th className="px-4 pt-3 pb-1 font-medium" aria-sort={sortBy === col ? 'descending' : 'none'}>
      <button
        title={title}
        className={`-mx-1 rounded px-1 transition hover:text-fg ${sortBy === col ? 'text-fg' : ''} ${focus}`}
        onClick={() => setSortBy(col)}
      >
        {label}
        {sortBy === col && ' ▾'}
      </button>
    </th>
  )
  if (!names[me])
    return (
      <JoinForm
        room={room}
        names={Object.values(names)}
        onJoin={(name) => send({ type: 'join', player: me, name })}
      />
    )

  return (
    <main className="mx-auto max-w-xl space-y-8 px-4 py-10 sm:px-6 sm:py-14">
      <header className="space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <h1 className="text-xl font-semibold tracking-tight">
              Room <span className="font-mono text-muted">{room}</span>
            </h1>
            <p className="text-sm text-muted">Share this page&apos;s URL to invite others.</p>
          </div>
          <QrCode room={room} />
        </div>
        <div className="overflow-hidden rounded-2xl border border-line bg-surface text-sm backdrop-blur">
          <table className="w-full">
            <thead className="text-left text-[11px] text-muted">
              <tr>
                <th className="px-4 pt-3 pb-1 font-medium">Player</th>
                {sortHeader('guessing', 'Guessing', 'How close your guesses land')}
                {sortHeader('asking', 'Asking', 'How much your questions fool the group')}
              </tr>
            </thead>
            <tbody>
              {players.map(([id, name]) => (
                <tr key={id} className="border-t border-line first:border-t-0">
                  <td className="px-4 py-2">
                    <span className={`flex items-center gap-2 ${id === me ? 'font-medium' : ''}`}>
                      <span
                        aria-hidden
                        className={`grid size-6 shrink-0 place-items-center rounded-full text-[11px] font-semibold uppercase ${id === me ? 'bg-accent-soft text-fg' : 'bg-subtle text-muted'}`}
                      >
                        {name.slice(0, 1)}
                      </span>
                      {name}
                    </span>
                  </td>
                  <td className="px-4 py-2">
                    <Score t={guessing[id]} />
                  </td>
                  <td className="px-4 py-2">
                    <Score t={asking[id]} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </header>

      <form
        className="space-y-2"
        onSubmit={(e) => {
          e.preventDefault()
          const input = e.currentTarget.elements.namedItem('text') as HTMLInputElement
          const text = input.value.trim()
          if (!text) return
          send({ type: 'question', player: me, text })
          input.value = ''
        }}
      >
        <label htmlFor="new-question" className="block px-1 text-sm font-medium text-muted">
          New question:
        </label>
        <div className="flex gap-2">
          <input id="new-question" name="text" placeholder="Do you agree that…" className={field} />
          <button className={primary}>Ask</button>
        </div>
      </form>

      {[...questions].reverse().map((q, i) => (
        <QuestionCard
          key={q.id}
          q={q}
          stale={i > 0}
          me={me}
          names={names}
          onAnswer={(self, guess) => send({ type: 'answer', player: me, qid: q.id, self, guess })}
          onReveal={() => send({ type: 'reveal', player: me, qid: q.id })}
          onDelete={() => send({ type: 'delete', player: me, qid: q.id })}
        />
      ))}
    </main>
  )
}

function Score({ t }: { t?: Tally }) {
  if (!t) return <span className="text-muted">–</span>
  return (
    <span className="tabular-nums">
      <span className="font-semibold">{t.total}</span>{' '}
      <span className="text-xs text-muted">from {t.count}</span>
      <span className="block text-[11px] text-muted">{Math.round(t.total / t.count)} avg</span>
    </span>
  )
}

function JoinForm({
  room,
  names,
  onJoin,
}: {
  room: string
  names: string[]
  onJoin: (name: string) => void
}) {
  return (
    <form
      className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-4 px-6"
      onSubmit={(e) => {
        e.preventDefault()
        const name = (e.currentTarget.elements.namedItem('name') as HTMLInputElement).value.trim()
        if (name) onJoin(name)
      }}
    >
      <p className="mb-4 border-b border-line pb-4 text-sm/6 text-pretty text-muted">
        A game about reading the room. Think you know what this group really thinks? Find out.
      </p>
      <div className="space-y-1">
        <p className="text-sm text-muted">
          Joining room <span className="font-mono">{room}</span>
        </p>
        <h1 className="text-xl font-semibold tracking-tight">What should we call you?</h1>
      </div>
      <div className="flex gap-2">
        <input name="name" placeholder="Your name" autoFocus className={field} />
        <button className={primary}>Join</button>
      </div>
      {names.length ? (
        <div className="flex flex-wrap items-center gap-1.5 text-sm text-muted">
          Already here:
          {names.map((name, i) => (
            <span
              key={i}
              className="inline-flex items-center gap-1.5 rounded-full bg-subtle py-0.5 pr-2.5 pl-0.5 text-fg"
            >
              <span
                aria-hidden
                className="grid size-5 place-items-center rounded-full bg-accent-soft text-[10px] font-semibold uppercase"
              >
                {name.slice(0, 1)}
              </span>
              {name}
            </span>
          ))}
        </div>
      ) : (
        <p className="text-sm text-muted">No one’s here yet. You’re first!</p>
      )}
    </form>
  )
}

function Chevron({ className }: { className: string }) {
  return (
    <svg aria-hidden viewBox="0 0 16 16" className={`size-4 text-muted transition ${className}`}>
      <path
        d="m4 6 4 4 4-4"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function QuestionCard({
  q,
  me,
  names,
  onAnswer,
  onReveal,
  onDelete,
  stale,
}: {
  q: Question
  stale: boolean
  me: string
  names: Record<string, string>
  onAnswer: (self: number, guess: number) => void
  onReveal: () => void
  onDelete: () => void
}) {
  const answered = q.responded.includes(me)
  const [self, setSelf] = useState(0)
  const [guess, setGuess] = useState(0)
  const card = 'rounded-3xl border border-line bg-surface p-5 shadow-card backdrop-blur-xl sm:p-6'

  const header = (
    <div className="space-y-1.5">
      <div className="flex items-start gap-3">
        <p className="flex-1 text-base/6 font-medium text-pretty">{q.text}</p>
        {q.stats && <Chevron className="mt-1 group-open:rotate-180" />}
        {q.by === me && !q.responded.length && (
          <button
            aria-label="Delete question"
            title="Delete question (only until someone answers)"
            className={`-mt-1 -mr-1 grid size-7 shrink-0 place-items-center rounded-full text-lg text-muted transition hover:bg-subtle hover:text-fg ${focus}`}
            onClick={onDelete}
          >
            ×
          </button>
        )}
      </div>
      <p className="text-xs text-muted">
        asked by {names[q.by]} · answered:{' '}
        {q.responded.map((id) => names[id]).join(', ') || 'nobody yet'}
      </p>
    </div>
  )

  /*
  Revealed questions collapse to just their header when tapped.
  They start open until a newer question is asked, then collapse once: the key only
  changes at that moment, so any manual open/close afterward is left alone.
  */
  if (q.stats)
    return (
      <details key={String(stale)} open={!stale} className={`group ${card}`}>
        <summary
          className={`cursor-pointer list-none rounded-xl [&::-webkit-details-marker]:hidden ${focus}`}
        >
          {header}
        </summary>
        <div className="mt-4 border-t border-line pt-5">
          <Result stats={q.stats} names={names} me={me} by={q.by} />
        </div>
      </details>
    )

  return (
    <section className={`space-y-5 ${card}`}>
      {header}

      {!answered && (
        <div className="space-y-5">
          <Slider
            label={
              <span>
                Your feelings
                <span className="block text-xs font-normal text-muted">Stays private</span>
              </span>
            }
            value={self}
            onChange={setSelf}
          />
          <Slider
            label={
              <span>
                Guess the group avg
                <span className="block text-xs font-normal text-muted">Public after reveal</span>
              </span>
            }
            value={guess}
            onChange={setGuess}
          />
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
        {/* Only people who've answered can reveal, so it never sits next to Submit */}
        {answered && (
          <button
            className={secondary}
            disabled={q.responded.length < 2}
            onClick={() => {
              const total = Object.keys(names).length
              const msg = `Confirm early reveal? Only ${q.responded.length} of ${total} responded so far.\n\nNo one else will be able to answer.`
              if (q.responded.length >= total || confirm(msg)) onReveal()
            }}
          >
            Reveal
          </button>
        )}
      </div>
    </section>
  )
}

function Slider({
  label,
  value,
  onChange,
}: {
  label: ReactNode
  value: number
  onChange: (v: number) => void
}) {
  return (
    <label className="block space-y-2 text-sm">
      <span className="flex items-baseline justify-between font-medium">
        {label}
        <span className="text-xs font-semibold tabular-nums" style={{ color: tone(value) }}>
          {fmt(value)}
        </span>
      </span>
      <input
        type="range"
        min={-50}
        max={50}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="range"
        style={{ '--pct': pos(value), '--fill': tone(value) } as CSSProperties}
      />
      <span className="flex justify-between pb-2 text-[11px]/3.5 opacity-60">
        <span className="text-(--neg)">
          Max
          <br />
          disagree
        </span>
        <span className="text-right text-(--pos)">
          Max
          <br />
          agree
        </span>
      </span>
    </label>
  )
}

const pct = (v: number) => Math.max(-50, Math.min(50, v)) + 50
const pos = (v: number) => `${pct(v)}%`
// Keep marker labels from spilling past the card edges
const labelPos = (v: number) => `${Math.min(88, Math.max(12, pct(v)))}%`
// Color by strength: magenta (disagree) → accent (neutral) → teal (agree)
const tone = (v: number) =>
  `color-mix(in oklch, var(${v < 0 ? '--neg' : '--pos'}) ${Math.min(100, Math.abs(v) * 2)}%, var(--accent))`
const fmt = (v: number) =>
  Math.round(v) > 0 ? `+${Math.round(v)}` : Math.round(v) < 0 ? `−${-Math.round(v)}` : '0'
function Result({
  stats,
  names,
  me,
  by,
}: {
  stats: Stats
  names: Record<string, string>
  me: string
  by: string
}) {
  const pts = askerPoints(stats)
  const ranked = Object.keys(stats.guesses).sort((a, b) => miss(stats, a) - miss(stats, b))
  // Share the spotlight when guesses are equally close, even on opposite sides.
  const best = miss(stats, ranked[0])
  return (
    <div className="animate-reveal space-y-4 text-sm">
      <div className="space-y-1">
        <p className="text-base font-semibold text-pretty">
          {stance(stats)}:
          <span className="tabular-nums" style={{ color: tone(stats.mean) }}>
            {' '}
            {fmt(stats.mean)}
          </span>
        </p>
        <p className="text-muted">{consensus(stats.spread)}</p>
      </div>
      <div>
        <div className="relative h-5 text-xs font-medium whitespace-nowrap tabular-nums">
          <span
            className="absolute -translate-x-1/2"
            style={{ left: labelPos(stats.mean), color: tone(stats.mean) }}
          >
            Group {fmt(stats.mean)}
          </span>
        </div>
        <div className="relative h-11 rounded-2xl bg-subtle">
          <div className="absolute inset-y-0 left-1/2 border-l border-dashed border-line" />
          {/* Spread band: mean ± 1 std dev */}
          <div
            className="absolute inset-y-3 rounded-full bg-accent-soft"
            style={{
              left: pos(stats.mean - stats.spread),
              right: `calc(100% - ${pos(stats.mean + stats.spread)})`,
            }}
            title="Where most answers fell"
          />
          <div
            className="absolute inset-y-1 z-10 w-1 -translate-x-1/2 rounded-full ring-2 ring-bg"
            style={{ left: pos(stats.mean), background: tone(stats.mean) }}
          />
          {ranked.map((id) => (
            <span
              key={id}
              title={`${names[id]} guessed ${fmt(stats.guesses[id])}`}
              className="absolute top-1/2 grid size-6 -translate-1/2 place-items-center rounded-full text-[10px] font-semibold text-bg uppercase ring-2 ring-bg"
              style={{ left: pos(stats.guesses[id]), background: tone(stats.guesses[id]) }}
            >
              {names[id]?.slice(0, 1)}
            </span>
          ))}
        </div>
        <div className="mt-2 flex justify-between pb-2 text-[11px]/4 text-muted -mx-2">
          <span className="text-(--neg) opacity-60">-50</span>
          <span className="text-right text-(--pos) opacity-60">+50</span>
        </div>
      </div>
      <ol className="space-y-1.5 border-t border-line pt-3">
        <li className="flex justify-between text-[11px] text-muted">
          <span>Guesses</span>
          <span>Accuracy</span>
        </li>
        {ranked.map((id) => (
          <li key={id} className="flex items-center gap-2">
            <span className={id === me ? 'font-medium' : ''}>
              {names[id]}
              {id === me && ' (you)'}
              {miss(stats, id) === best && (
                // Crown icon
                <svg
                  role="img"
                  aria-label="Closest guess"
                  viewBox="0 0 16 16"
                  className="ml-1 inline size-4 -translate-y-px fill-accent"
                >
                  <title>Closest guess</title>
                  <path d="M2 5.5 5 8l3-4.5L11 8l3-2.5-1.25 7h-9.5z" />
                </svg>
              )}
            </span>
            <span className="text-xs text-muted tabular-nums">
              guessed{' '}
              <span style={{ color: tone(stats.guesses[id]) }}>{fmt(stats.guesses[id])}</span>, off
              by {Math.round(miss(stats, id))}
            </span>
            <span className="ml-auto font-semibold tabular-nums">{guessPoints(stats, id)}%</span>
          </li>
        ))}
      </ol>
      <p className="border-t border-line pt-3 text-xs text-muted">
        Guesses missed by {pts} on average ({verdict(stats.surprisal)}), so{' '}
        {by === me ? 'you earn' : `${names[by]} earns`}{' '}
        <strong className="text-fg">{pts} asking pts</strong>.
      </p>
    </div>
  )
}
