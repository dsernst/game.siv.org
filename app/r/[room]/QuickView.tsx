import { miss, type Stats } from '@/lib/game'

// The average tells us which way the group leans. Both views use the same words.
export function stance({ mean, spread }: Stats) {
  const subject = spread === 0 ? 'Everyone' : 'The group'
  const strength = Math.abs(mean)
  if (strength < 5)
    return spread === 0 ? 'Everyone feels neutral' : 'The average response is neutral'
  const direction = mean > 0 ? 'agrees' : 'disagrees'
  const emphasis = strength < 15 ? 'slightly ' : strength < 50 ? '' : 'strongly '
  return `${subject} ${emphasis}${direction} with the statement`
}

// spread describes how similar the answers were, without assuming two camps.
function consensus(spread: number) {
  if (spread < 25) return 'Opinions were fairly similar.'
  if (spread < 50) return 'Opinions varied.'
  return 'Opinions were far apart.'
}

// Describe the direction of the miss when the guess was somewhere in between.
function feedback(stats: Stats, id: string, me: string) {
  const distance = miss(stats, id)
  if (distance <= 10) return 'came very close.'
  if (distance >= 80) return id === me ? 'were way off.' : 'was way off.'
  const expected = stats.guesses[id] > stats.mean ? 'agreement' : 'disagreement'
  return `expected more ${expected} than there was.`
}

export function QuickView({
  stats,
  names,
  me,
  ranked,
}: {
  stats: Stats
  names: Record<string, string>
  me: string
  ranked: string[]
}) {
  const unanimous = stats.spread === 0

  // Share the spotlight when guesses are equally close, even on opposite sides.
  const best = miss(stats, ranked[0])
  const leaders = ranked.filter((id) => miss(stats, id) === best)
  const player = (id: string) => (id === me ? 'You' : names[id])
  const winners = new Intl.ListFormat('en').format(
    leaders.map((id, i) => (i > 0 && id === me ? 'you' : player(id))),
  )

  return (
    <div className="space-y-5 wrap-anywhere">
      {/* Group opinion, with a small center-marked scale for context */}
      <div className="flex items-center justify-between gap-3 rounded-2xl bg-linear-to-r from-accent/8 to-accent/3 px-4 py-3.5">
        <div className="space-y-1">
          <p className="text-base/5 font-semibold tracking-tight">
            {unanimous ? 'It’s unanimous' : stance(stats)}.
          </p>
          <p className="text-[13px]/5 text-muted">
            {unanimous ? `${stance(stats)}.` : consensus(stats.spread)}
          </p>
        </div>
        <div
          aria-hidden
          className="relative mr-1 hidden h-1 w-20 shrink-0 rounded-full bg-accent/15 sm:block"
        >
          <span className="absolute -inset-y-1 left-1/2 w-px bg-accent/40" />
          <span
            className="absolute top-1/2 size-2.5 -translate-1/2 rounded-full bg-accent ring-4 ring-accent/10"
            style={{ left: `${(stats.mean + 100) / 2}%` }}
          />
        </div>
      </div>

      {/* Keep the initials aligned with the player list above the question. */}
      <div className="space-y-3">
        <div className="flex items-center gap-3">
          {leaders.length === 1 && (
            <span
              aria-hidden
              className="grid size-8 shrink-0 place-items-center rounded-full bg-fg text-xs font-semibold text-bg uppercase"
            >
              {names[leaders[0]].slice(0, 1)}
            </span>
          )}
          <div>
            <p className="text-base font-semibold tracking-tight">
              {winners} {leaders.length === 1 ? 'read the room best.' : 'tied for closest guess.'}
            </p>
            <p className="mt-0.5 empty:hidden text-sm text-muted">
              {best === 0 && 'Spot on.'}
              {best > 0 && best <= 10 && 'Almost spot on.'}
              {best > 10 && best <= 25 && 'Pretty close.'}
              {best >= 80 && 'Even the closest guess was way off.'}
            </p>
          </div>
        </div>

        {/* Other guesses, closest first */}
        {ranked.slice(leaders.length).map((id) => (
          <div key={id} className="flex items-center gap-3">
            <span
              aria-hidden
              className={`grid size-8 shrink-0 place-items-center rounded-full text-xs font-medium uppercase ${id === me ? 'bg-accent-soft/50 text-accent' : 'bg-subtle text-muted'}`}
            >
              {names[id].slice(0, 1)}
            </span>
            <p className="text-sm/5 text-muted">
              <strong className="font-semibold text-fg">{player(id)}</strong>{' '}
              {feedback(stats, id, me)}
            </p>
          </div>
        ))}
      </div>
    </div>
  )
}
