// Answers use a -100 (disagree) .. 100 (agree) scale.

export type Action =
  | { type: 'join'; player: string; name: string }
  | { type: 'question'; player: string; text: string }
  | { type: 'answer'; player: string; qid: string; self: number; guess: number }
  | { type: 'reveal'; player: string; qid: string }

export type Stats = {
  n: number
  mean: number
  spread: number
  guess: number
  surprisal: number
}

// What the server shares with players: who answered, but never anyone's answer
export type RoomState = {
  names: Record<string, string>
  questions: {
    id: string
    by: string
    text: string
    responded: string[]
    stats: Stats | null
  }[]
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

// Askers earn the surprisal their questions uncover
export function scores(questions: RoomState['questions']) {
  const scores: Record<string, number> = {}
  for (const q of questions) if (q.stats) scores[q.by] = (scores[q.by] ?? 0) + q.stats.surprisal
  return scores
}
