// Answers use a -50 (max disagree) .. 50 (max agree) scale.

// Shared so the join screen can offer login when it gets this error back
export const LOCKED_NAME = 'That name belongs to a logged-in player'

// First grapheme, so emoji (incl. ZWJ sequences, flags, skin tones) aren't split mid-character
export const initial = (name = '') =>
  new Intl.Segmenter().segment(name)[Symbol.iterator]().next().value?.segment ?? ''

export type Action =
  | { type: 'join'; player: string; name: string; secret: string }
  | { type: 'question'; player: string; text: string }
  | { type: 'answer'; player: string; qid: string; self: number; guess: number; secret: string }
  | { type: 'retract-answer'; player: string; qid: string; secret: string }
  | { type: 'reveal'; player: string; qid: string }
  | { type: 'delete-question'; player: string; qid: string }
  | { type: 'active'; player: string; qid: string | null }

export type Stats = {
  n: number
  mean: number
  spread: number
  // Guesses are public once revealed, keyed by player
  guesses: Record<string, number>
  surprisal: number
}

// What the server shares with players: who answered, but never anyone's answer
export type RoomState = {
  names: Record<string, string>
  writing: string[]
  questions: {
    id: string
    by: string
    text: string
    at: number
    responded: string[]
    answering: number // How many players are in the middle of answering. A count, so no one's hesitation is singled out
    reveal: { by: string; at: number; early: boolean } | null // Null until revealed, and for older questions
    stats: Stats | null
  }[]
}

// "Sam is writing…", "Sam, Emily are writing…", "3 people are writing…"
export const writingText = (names: string[]) =>
  names.length > 2
    ? `${names.length} people are writing…`
    : `${names.join(', ')} ${names.length > 1 ? 'are' : 'is'} writing…`

const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length

/*
Surprisal = average distance between each player's guess and where the group actually is, 0..100.
Averaging each miss (not the miss of the average guess) so opposite misses can't cancel out.
ponytail: the group mean includes each guesser's own answer, so in small groups a player can
nudge the mean toward their guess. Excluding it would require linking answers to players.
*/
export function stats(selves: number[], guesses: Record<string, number>): Stats {
  const exact = avg(selves)
  const mean = Math.round(exact) // So everything adds up exactly

  const spread = Math.sqrt(avg(selves.map((x) => (x - exact) ** 2)))
  return {
    n: selves.length,
    mean,
    spread,
    guesses,
    surprisal: avg(Object.values(guesses).map((g) => Math.abs(g - mean))),
  }
}

export const miss = (s: Stats, player: string) => Math.abs(s.guesses[player] - s.mean)
// Points are 0..100 per question: guessers earn closeness, askers earn the average miss
export const guessPoints = (s: Stats, player: string) => Math.round(100 - miss(s, player))
export const askerPoints = (s: Stats) => Math.round(s.surprisal)
// Words for a miss on the 0..100 scale
export const verdict = (miss: number) =>
  miss < 10 ? 'right on' : miss < 25 ? 'close' : miss < 50 ? 'a fair bit off' : 'way off'

// The average tells us which way the group leans
export function stance({ mean, spread }: Stats) {
  const subject = spread === 0 ? 'Everyone' : 'The group'
  const strength = Math.abs(mean)
  if (strength < 2.5)
    return spread === 0 ? 'Everyone feels neutral' : 'The average response is neutral'
  const direction = mean > 0 ? 'agrees' : 'disagrees'
  const emphasis = strength < 7.5 ? 'slightly ' : strength < 25 ? '' : 'strongly '
  return `${subject} ${emphasis}${direction} with the statement`
}

// spread describes how similar the answers were, without assuming two camps.
export function consensus(spread: number) {
  if (spread === 0) return 'It’s unanimous.'
  if (spread < 12.5) return 'Opinions were fairly similar.'
  if (spread < 25) return 'Opinions varied.'
  return 'Opinions were far apart.'
}

export type Tally = { total: number; count: number }

// Newest asked first, matching the room list. `byAnswers` ranks unrevealed questions by how many
// answers they have (ties stay newest-first) and keeps revealed ones below, still newest-first.
// `pin` holds a just-revealed question in the slot it already occupied, until it is unpinned
export function orderQuestions(
  questions: RoomState['questions'],
  byAnswers: boolean,
  pin?: { id: string; index: number } | null,
) {
  if (!byAnswers) return [...questions].reverse()
  const open = questions.filter((q) => !q.stats)
  const done = questions.filter((q) => q.stats)
  open.sort((a, b) => b.responded.length - a.responded.length || b.at - a.at)
  done.sort((a, b) => b.at - a.at)
  const ordered = [...open, ...done]
  if (!pin) return ordered
  const i = ordered.findIndex((q) => q.id === pin.id)
  if (i < 0) return ordered
  const next = ordered.filter((q) => q.id !== pin.id)
  next.splice(Math.min(Math.max(pin.index, 0), next.length), 0, ordered[i])
  return next
}

// True when ranking unrevealed questions by answer count would reshuffle the newest-first list
export function answerSortHelps(questions: RoomState['questions']) {
  const newest = orderQuestions(questions, false)
  return orderQuestions(questions, true).some((q, i) => q.id !== newest[i].id)
}

// Askers earn the surprisal their questions uncover; guessers earn how close they land
export function scores(questions: RoomState['questions']) {
  const asking: Record<string, Tally> = {}
  const guessing: Record<string, Tally> = {}
  const add = (t: Record<string, Tally>, id: string, pts: number) => {
    t[id] ??= { total: 0, count: 0 }
    t[id].total += pts
    t[id].count++
  }
  for (const q of questions) {
    if (!q.stats) continue
    add(asking, q.by, askerPoints(q.stats))
    for (const p in q.stats.guesses) add(guessing, p, guessPoints(q.stats, p))
  }
  return { asking, guessing }
}
