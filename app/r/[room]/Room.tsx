'use client'

import { useParams } from 'next/navigation'
import { useState, type CSSProperties, type ReactNode } from 'react'
import {
  askerPoints,
  consensus,
  guessPoints,
  initial,
  miss,
  answerSortHelps,
  orderQuestions,
  scores as getScores,
  stance,
  type RoomState,
  type Stats,
  type Tally,
  verdict,
  writingText,
} from '@/lib/game'
import {
  clearAnswerSecret,
  getAnswerSecret,
  getMine,
  getSecret,
  newId,
  setAnswer,
  usePlayerId,
  useRoom,
} from '@/lib/useRoom'
import { JoinScreen } from './JoinScreen'
import { QrCode } from './QrCode'
import { field, focus, primary, secondary } from '@/lib/styles'

type Question = RoomState['questions'][number]
type View = { detailed: boolean; setDetailed: (on: boolean) => void }

export function Room() {
  const { room } = useParams<{ room: string }>()
  const { state, send, ping } = useRoom(room)
  const me = usePlayerId()
  const [sortBy, setSortBy] = useState<'guessing' | 'asking'>('guessing')
  // One Simple/Detailed choice for every question and room, remembered per browser
  const [detailed, setDetailed] = useState(
    () => typeof window !== 'undefined' && !!localStorage.getItem('detailed-results'),
  )
  // Unrevealed questions can be ranked by how many answers they have, remembered per browser
  const [byAnswers, setByAnswers] = useState(
    () => typeof window !== 'undefined' && !!localStorage.getItem('sort-by-answers'),
  )
  // Hide the sort toggle unless Most answered would actually reshuffle the list
  const sortHelps = !!state && answerSortHelps(state.questions)
  const { ordered, pinnedId, unpin } = useOrderedQuestions(state?.questions, byAnswers && sortHelps)
  const view = {
    detailed,
    setDetailed: (on: boolean) => {
      if (on) localStorage.setItem('detailed-results', '1')
      else localStorage.removeItem('detailed-results')
      setDetailed(on)
    },
  }
  if (!me || !state) return null
  const { names, questions, writing } = state
  const writers = writing.filter((id) => id !== me).map((id) => names[id])
  const { asking, guessing } = getScores(questions)
  const tallies = { guessing, asking }
  const latestRevealed = questions
    .filter((q) => q.reveal)
    .sort((a, b) => a.reveal!.at - b.reveal!.at)
    .at(-1)?.id
  // Rank by average, so players aren't favored for answering or asking more; unscored sink to the bottom
  const avgOf = (id: string) => {
    const t = tallies[sortBy][id]
    return t ? t.total / t.count : -1
  }
  const players = Object.entries(names).sort(([a], [b]) => avgOf(b) - avgOf(a))
  const sortHeader = (col: 'guessing' | 'asking', label: string, title: string) => (
    <th className="px-4 pt-3 pb-1 font-medium" aria-sort={sortBy === col ? 'descending' : 'none'}>
      <button
        {...{ title }}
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
      <JoinScreen
        {...{ room }}
        names={Object.values(names)}
        onJoin={(name) => send({ type: 'join', player: me, name, secret: getSecret() })}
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
          <QrCode {...{ room }} />
        </div>
        <div className="overflow-hidden rounded-2xl border border-line bg-surface text-sm backdrop-blur">
          <table className="scroll-table w-full">
            <thead className="text-left text-[11px] text-muted">
              <tr>
                <th className="px-4 pt-3 pb-1 font-medium">Player</th>
                {sortHeader('guessing', 'Guessing', 'How close your guesses land')}
                {sortHeader('asking', 'Asking', 'How much your questions fool the group')}
              </tr>
            </thead>
            <tbody className="scroll-fade max-h-76 overflow-auto">
              {players.map(([id, name]) => (
                <tr key={id} className="border-t border-line first:border-t-0">
                  <td className="px-4 py-2">
                    <span className={`flex items-center gap-2 ${id === me ? 'font-medium' : ''}`}>
                      <span
                        aria-hidden
                        className={`grid size-6 shrink-0 place-items-center rounded-full text-[11px] font-semibold uppercase ${id === me ? 'bg-accent-soft text-fg' : 'bg-subtle text-muted'}`}
                      >
                        {initial(name)}
                      </span>
                      {id === me ? (
                        <MyName
                          {...{ name }}
                          onRename={(name) =>
                            send({ type: 'join', player: me, name, secret: getSecret() })
                          }
                        />
                      ) : (
                        name
                      )}
                    </span>
                  </td>
                  <td className="px-4 py-2">
                    <Score t={guessing[id]} {...{ detailed }} />
                  </td>
                  <td className="px-4 py-2">
                    <Score t={asking[id]} {...{ detailed }} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </header>

      <form
        className="space-y-2"
        onSubmit={async (e) => {
          e.preventDefault()
          const input = e.currentTarget.elements.namedItem('text') as HTMLInputElement
          const text = input.value.trim()
          if (!text) return
          input.value = ''
          if ((await send({ type: 'question', player: me, text })) && !input.value)
            input.value = text
        }}
      >
        <div className="flex justify-between gap-3 px-1 text-sm text-muted">
          <label htmlFor="new-question" className="shrink-0 font-medium">
            New question:
          </label>
          {writers.length > 0 && (
            <span className="truncate animate-pulse">{writingText(writers)}</span>
          )}
        </div>
        <div className="flex gap-2">
          <input
            id="new-question"
            name="text"
            placeholder="Do you agree that…"
            className={field}
            onInput={(e) => e.currentTarget.value.trim() && ping(me, null)}
          />
          <button className={primary}>Ask</button>
        </div>
      </form>

      {sortHelps && (
        <div
          role="group"
          aria-label="Sort unrevealed questions"
          className="ml-auto flex w-fit rounded-full bg-subtle p-0.5 text-[11px] font-medium"
        >
          {(
            [
              ['Newest', false],
              ['Most answered', true],
            ] as const
          ).map(([label, on]) => (
            <button
              key={label}
              aria-pressed={byAnswers === on}
              className={`cursor-pointer rounded-full px-2.5 py-1 transition hover:text-fg aria-pressed:bg-accent-soft aria-pressed:text-fg ${focus}`}
              onClick={() => {
                if (on) localStorage.setItem('sort-by-answers', '1')
                else localStorage.removeItem('sort-by-answers')
                setByAnswers(on)
              }}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {ordered.map((q) => (
        <QuestionCard
          key={q.id}
          {...{ q, view, me, names }}
          stale={q.id !== latestRevealed}
          onUnpin={pinnedId === q.id ? unpin : undefined}
          onActive={() => ping(me, q.id)}
          onAnswer={(self, guess) => {
            const secret = newId(16)
            setAnswer(q.id, secret, self, guess)
            return send({ type: 'answer', player: me, qid: q.id, self, guess, secret })
          }}
          onRetractAnswer={() => {
            const secret = getAnswerSecret(q.id)
            if (!secret) return
            return send({ type: 'retract-answer', player: me, qid: q.id, secret }).then((err) => {
              if (!err) clearAnswerSecret(q.id)
            })
          }}
          onReveal={() => send({ type: 'reveal', player: me, qid: q.id })}
          onDeleteQuestion={() => send({ type: 'delete-question', player: me, qid: q.id })}
        />
      ))}
    </main>
  )
}

/*
Keep a just-revealed question in its current slot while Most answered is on, until Unpin.
Catch the reveal on this render so the card never paints in its post-sort slot first.
*/
function useOrderedQuestions(questions: Question[] | undefined, byAnswers: boolean) {
  // pin: held card + slot. seen: revealed ids last render. order: displayed ids last render
  const [track, setTrack] = useState<{
    pin: { id: string; index: number } | null
    seen: string[] | null
    order: string[]
  }>({ pin: null, seen: null, order: [] })
  const list = questions ?? []
  let pin = byAnswers ? track.pin : null
  // A question that just became revealed keeps the slot it already had
  if (questions && track.seen && byAnswers) {
    const seen = new Set(track.seen)
    const latest = list
      .filter((q) => q.stats && !seen.has(q.id))
      .sort((a, b) => (a.reveal?.at ?? 0) - (b.reveal?.at ?? 0))
      .at(-1)
    const index = latest ? track.order.indexOf(latest.id) : -1
    if (latest && index >= 0) pin = { id: latest.id, index }
  }
  if (pin && !list.some((q) => q.id === pin!.id && q.stats)) pin = null
  // Sort, leaving the pinned card in place
  const ordered = orderQuestions(list, byAnswers, pin)
  // Remember this render so the next one can spot a new reveal and its slot
  if (questions) {
    const seen = list.filter((q) => q.stats).map((q) => q.id)
    const order = ordered.map((q) => q.id)
    if (
      !track.seen ||
      track.seen.join() !== seen.join() ||
      track.order.join() !== order.join() ||
      (track.pin?.id ?? null) !== (pin?.id ?? null) ||
      track.pin?.index !== pin?.index
    )
      setTrack({ pin, seen, order })
  }
  return {
    ordered,
    pinnedId: pin?.id ?? null,
    unpin: () => setTrack((t) => ({ ...t, pin: null })),
  }
}

// Click your own name to rename. Enter or blur saves, Esc cancels
function MyName({
  name,
  onRename,
}: {
  name: string
  // Resolves to an error message, if the rename failed
  onRename: (name: string) => Promise<string | undefined>
}) {
  const [editing, setEditing] = useState(false)
  const [error, setError] = useState('')
  if (!editing)
    return (
      <button
        title="Rename"
        className={`group cursor-pointer rounded text-left ${focus}`}
        onClick={() => setEditing(true)}
      >
        {name}
        <span aria-hidden className="ml-1 text-muted opacity-0 transition group-hover:opacity-100">
          ✎
        </span>
      </button>
    )
  return (
    <>
      <input
        defaultValue={name}
        autoFocus
        maxLength={40}
        aria-label="Your name"
        onFocus={(e) => e.currentTarget.select()}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
          if (e.key === 'Escape') {
            e.currentTarget.value = name
            e.currentTarget.blur()
          }
        }}
        onBlur={async (e) => {
          const next = e.currentTarget.value.trim()
          if (next && next !== name) {
            const err = await onRename(next)
            setError(err ?? '')
            if (err) return
          }
          setEditing(false)
        }}
        className="field-sizing-content min-w-12 rounded bg-transparent font-medium outline-none ring-1 ring-line focus:ring-accent"
      />
      {error && <span className="text-xs font-normal text-red-600">{error}</span>}
    </>
  )
}

// Hidden until tapped, so a glance at the screen doesn't show private feelings
function MyAnswer({ qid }: { qid: string }) {
  const mine = getMine(qid)
  const [show, setShow] = useState(false)
  if (!mine) return null

  return (
    <>
      <button
        type="button"
        className={`ml-1 rounded px-1.5 transition cursor-pointer hover:bg-subtle hover:text-fg opacity-50 ${focus}`}
        onClick={(e) => {
          // Header sits in <summary> after reveal; don't toggle the card
          e.preventDefault()
          e.stopPropagation()
          setShow(!show)
        }}
      >
        {show ? (
          <>
            you {fmt(mine.self)}, guessed {fmt(mine.guess)}
          </>
        ) : (
          'show mine'
        )}
      </button>
    </>
  )
}

function Score({ t, detailed }: { t?: Tally; detailed: boolean }) {
  if (!t) return <span className="text-muted">–</span>
  const avg = Math.round(t.total / t.count)
  if (!detailed)
    return (
      <span className="whitespace-nowrap tabular-nums">
        <span className="font-semibold">{avg}</span> <span className="text-xs text-muted">avg</span>
      </span>
    )
  return (
    <span className="tabular-nums">
      <span className="font-semibold">{t.total}</span>{' '}
      <span className="text-xs text-muted">from {t.count}</span>
      <span className="block text-[11px] text-muted">{avg} avg</span>
    </span>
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
  onActive,
  onAnswer,
  onRetractAnswer,
  onReveal,
  onDeleteQuestion,
  onUnpin,
  stale,
  view,
}: {
  q: Question
  stale: boolean
  view: View
  me: string
  names: Record<string, string>
  onActive: () => void
  onAnswer: (self: number, guess: number) => Promise<unknown>
  onRetractAnswer: () => void
  onReveal: () => void
  onDeleteQuestion: () => void
  onUnpin?: () => void
}) {
  const answered = q.responded.includes(me)
  const [self, setSelf] = useState(0)
  const [guess, setGuess] = useState(0)
  const [sending, setSending] = useState(false)
  const card = 'rounded-3xl border border-line bg-surface p-5 shadow-card backdrop-blur-xl sm:p-6'

  const header = (
    <div className="space-y-1.5">
      {onUnpin && (
        <div className="flex items-center gap-3 text-xs text-muted mb-4">
          <span>Latest reveal</span>
          <button
            type="button"
            className={`rounded px-1.5 py-0.5 transition cursor-pointer hover:bg-subtle hover:text-fg border border-line ${focus}`}
            onClick={(e) => {
              // Header sits in <summary> after reveal; don't toggle the card
              e.preventDefault()
              e.stopPropagation()
              onUnpin()
            }}
          >
            Unpin
          </button>
        </div>
      )}
      <div className="flex items-start gap-3">
        <p className="flex-1 text-base/6 font-medium text-pretty">{q.text}</p>
        {q.stats && <Chevron className="mt-1 group-open:rotate-180" />}
        {q.by === me && !q.responded.length && (
          <button
            aria-label="Delete question"
            title="Delete question (only until someone answers)"
            className={`-mt-1 -mr-1 grid size-7 shrink-0 place-items-center rounded-full text-lg text-muted transition hover:bg-subtle hover:text-fg cursor-pointer ${focus}`}
            onClick={onDeleteQuestion}
          >
            ×
          </button>
        )}
      </div>
      <div className="text-xs text-muted">
        asked by {names[q.by]}
        <span className="ml-3.5" />
        {q.reveal?.early && (
          <>
            revealed early by {names[q.reveal.by]}
            <span className="ml-3.5" />
          </>
        )}
        {q.responded.length} answered
        {q.responded.length ? ': ' : ''}
        {q.responded.map((id, i) => (
          <span key={id}>
            {i > 0 && ', '}
            {id === me && !q.stats && getAnswerSecret(q.id) ? (
              <button
                aria-label="Take back answer"
                title="Take back answer"
                className={`rounded px-0.5 transition cursor-pointer hover:bg-subtle hover:text-fg ${focus}`}
                onClick={() => {
                  if (
                    confirm(
                      'Take back your answer? You can submit again until the question is revealed.',
                    )
                  )
                    onRetractAnswer()
                }}
              >
                {names[id]} <span className="text-(--pos)/70">×</span>
              </button>
            ) : (
              names[id]
            )}
          </span>
        ))}
        {answered && <MyAnswer qid={q.id} />}
      </div>
    </div>
  )

  /*
  Revealed questions collapse to just their header when tapped.
  They start open until another question is revealed, then collapse once: the key only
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
          <Result stats={q.stats} by={q.by} {...{ names, me, view }} />
        </div>
      </details>
    )

  return (
    <section className={`space-y-5 ${card}`}>
      {header}

      {!answered && (
        <div className="space-y-5" onChange={onActive}>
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
          <span className="mr-auto text-sm text-muted">
            Answer locked in ✓
            {q.answering > 0 && (
              <>
                {' '}
                <span className="whitespace-nowrap animate-pulse ml-3 text-xs ">
                  {q.answering} answering…
                </span>
              </>
            )}
          </span>
        ) : (
          <button
            className={`${primary} h-9 disabled:pointer-events-none disabled:animate-pulse`}
            disabled={sending}
            onClick={() => {
              setSending(true)
              onAnswer(self, guess).finally(() => setSending(false))
            }}
          >
            {!sending ? 'Submit answer' : 'Submitting…'}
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
        {...{ value }}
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
  view: { detailed, setDetailed },
}: {
  stats: Stats
  names: Record<string, string>
  me: string
  by: string
  view: View
}) {
  const pts = askerPoints(stats)
  const ranked = Object.keys(stats.guesses).sort((a, b) => miss(stats, a) - miss(stats, b))
  // Share the spotlight when guesses are equally close, even on opposite sides.
  const best = miss(stats, ranked[0])
  return (
    <div className="animate-reveal space-y-4 text-sm">
      <div className="space-y-1">
        <p className="text-base font-semibold text-pretty">
          {stance(stats)}
          {detailed && (
            <>
              :
              <span className="tabular-nums" style={{ color: tone(stats.mean) }}>
                {' '}
                {fmt(stats.mean)}
              </span>
            </>
          )}
        </p>
        <p className="text-muted">{consensus(stats.spread)}</p>
      </div>
      <div>
        <div className="relative h-5 text-xs font-medium whitespace-nowrap tabular-nums">
          <span
            className="absolute -translate-x-1/2"
            style={{ left: labelPos(stats.mean), color: tone(stats.mean) }}
          >
            Group {detailed && fmt(stats.mean)}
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
              title={detailed ? `${names[id]} guessed ${fmt(stats.guesses[id])}` : names[id]}
              className="absolute top-1/2 grid size-6 -translate-1/2 place-items-center rounded-full text-[10px] font-semibold text-bg uppercase ring-2 ring-bg"
              style={{ left: pos(stats.guesses[id]), background: tone(stats.guesses[id]) }}
            >
              {initial(names[id])}
            </span>
          ))}
        </div>
        <div className="mt-2 flex justify-between pb-2 text-[11px]/4 text-muted -mx-2">
          <span className="text-(--neg) opacity-60">{detailed ? '-50' : 'Disagree'}</span>
          <span className="text-right text-(--pos) opacity-60">{detailed ? '+50' : 'Agree'}</span>
        </div>
      </div>
      <div className="space-y-1.5 border-t border-line pt-3">
        <div className="flex justify-between text-[11px] text-muted">
          <span>Guesses</span>
          <span>Accuracy</span>
        </div>
        <ol className="scroll-fade -mr-4 max-h-55 space-y-1.5 overflow-auto pr-4">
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
              {detailed && (
                <span className="text-xs text-muted tabular-nums">
                  guessed{' '}
                  <span style={{ color: tone(stats.guesses[id]) }}>{fmt(stats.guesses[id])}</span>,
                  off by {Math.round(miss(stats, id))}
                </span>
              )}
              <span className="ml-auto font-semibold tabular-nums">{guessPoints(stats, id)}%</span>
            </li>
          ))}
        </ol>
      </div>
      <div className="flex flex-wrap items-center gap-3 border-t border-line pt-3 text-xs text-muted">
        <p className={`grow ${detailed ? 'basis-56' : ''}`}>
          {detailed ? (
            <>
              Guesses missed by {pts} on average ({verdict(stats.surprisal)}), so{' '}
              {by === me ? 'you earn' : `${names[by]} earns`}{' '}
              <strong className="text-fg">{pts} asking pts</strong>.
            </>
          ) : (
            `Guesses were ${verdict(stats.surprisal)} overall.`
          )}
        </p>
        <div
          role="group"
          aria-label="Results view"
          className="ml-auto flex shrink-0 rounded-full bg-subtle p-0.5 text-[11px] font-medium"
        >
          {(['Simple', 'Detailed'] as const).map((label) => {
            const on = label === 'Detailed'
            return (
              <button
                key={label}
                aria-pressed={detailed === on}
                className={`cursor-pointer rounded-full px-2.5 py-1 transition hover:text-fg aria-pressed:bg-accent-soft aria-pressed:text-fg ${focus}`}
                onClick={() => setDetailed(on)}
              >
                {label}
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}
