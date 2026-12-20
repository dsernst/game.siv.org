/*
The whole game state is an append-only event log, so any transport
(BroadcastChannel, Pusher, a DB) only has to sync a set of events by id.
Answers use a -100 (disagree) .. 100 (agree) scale.
*/
export type GameEvent =
  | { type: 'join'; id: string; by: string; at: number; name: string }
  | { type: 'question'; id: string; by: string; at: number; text: string }
  | {
      type: 'answer'
      id: string
      by: string
      at: number
      qid: string
      self: number
      guess: number
    }
  | { type: 'reveal'; id: string; by: string; at: number; qid: string }

type Answer = Extract<GameEvent, { type: 'answer' }>

export type Stats = {
  n: number
  mean: number
  spread: number
  guess: number
  surprisal: number
}

const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length

// Surprisal = distance between where the group actually is and where it guessed it was, 0..200
export function stats(answers: { self: number; guess: number }[]): Stats {
  const selves = answers.map((a) => a.self)
  const mean = avg(selves)
  const guess = avg(answers.map((a) => a.guess))
  const spread = Math.sqrt(avg(selves.map((x) => (x - mean) ** 2)))
  return {
    n: answers.length,
    mean,
    spread,
    guess,
    surprisal: Math.abs(mean - guess),
  }
}

export function derive(events: GameEvent[]) {
  const sorted = [...events].sort((a, b) => a.at - b.at)
  const names: Record<string, string> = {}
  const answers: Record<string, Record<string, Answer>> = {}
  const revealed = new Set<string>()

  for (const e of sorted) {
    if (e.type === 'join') names[e.by] = e.name
    // Latest answer per player wins, until revealed
    if (e.type === 'answer' && !revealed.has(e.qid))
      (answers[e.qid] ??= {})[e.by] = e
    if (e.type === 'reveal') revealed.add(e.qid)
  }

  const questions = sorted
    .filter((e) => e.type === 'question')
    .map((q) => {
      const qAnswers = Object.values(answers[q.id] ?? {})
      const isRevealed = revealed.has(q.id) && qAnswers.length > 0
      return {
        ...q,
        answers: qAnswers,
        revealed: isRevealed,
        stats: isRevealed ? stats(qAnswers) : null,
      }
    })

  const scores: Record<string, number> = {}
  for (const q of questions)
    if (q.stats) scores[q.by] = (scores[q.by] ?? 0) + q.stats.surprisal

  return { names, questions, scores }
}
