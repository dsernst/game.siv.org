import { createClient, type Client, type Transaction } from '@libsql/client'
import { stats, type Action, type RoomState } from './game'

/*
Privacy: `responded` stores who answered (and their public guess), `answers` stores
what was privately answered. Neither has a rowid or timestamp, and answers are keyed
by a random id, so the stored data can't link an answer back to a player. The guess
must never be copied into `answers`, or matching it would reveal whose answer it is.
ponytail: this protects the stored data, not a live server, which still sees
both in the same request. One potential upgrade is encrypted answers.
*/

let client: Client | undefined
let ready: Promise<unknown> | undefined

async function db() {
  client ??= createClient({
    url: process.env.TURSO_DATABASE_URL ?? `file:${process.cwd()}/local.db`,
    authToken: process.env.TURSO_AUTH_TOKEN,
  })
  // Reset on failure so one bad cold start doesn't poison every later request
  await (ready ??= client
    .batch(
      [
        'CREATE TABLE IF NOT EXISTS players (room TEXT, id TEXT, name TEXT NOT NULL, PRIMARY KEY (room, id)) WITHOUT ROWID',
        'CREATE TABLE IF NOT EXISTS questions (id TEXT PRIMARY KEY, room TEXT NOT NULL, author TEXT NOT NULL, text TEXT NOT NULL, at INTEGER NOT NULL, revealed INTEGER NOT NULL DEFAULT 0)',
        'CREATE INDEX IF NOT EXISTS questions_room ON questions (room)',
        'CREATE TABLE IF NOT EXISTS responded (qid TEXT, player TEXT, guess INTEGER NOT NULL, PRIMARY KEY (qid, player)) WITHOUT ROWID',
        'CREATE TABLE IF NOT EXISTS answers (qid TEXT, id TEXT, self INTEGER NOT NULL, PRIMARY KEY (qid, id)) WITHOUT ROWID',
        /*
        Migrations, gated on the migrations table so each runs once. The batch is one transaction,
        so concurrent cold starts can't apply one twice. (Turso rejects PRAGMA user_version writes.)
        */
        'CREATE TABLE IF NOT EXISTS migrations (id INTEGER PRIMARY KEY)',
        // 1: scale went from -100..100 to -50..50
        'UPDATE answers SET self = self / 2.0 WHERE NOT EXISTS (SELECT 1 FROM migrations WHERE id = 1)',
        'UPDATE responded SET guess = guess / 2.0 WHERE NOT EXISTS (SELECT 1 FROM migrations WHERE id = 1)',
        'INSERT OR IGNORE INTO migrations (id) VALUES (1)',
        // 2: halving left .5s; inputs are whole numbers, so stored values should be too
        'UPDATE answers SET self = CAST(ROUND(self) AS INTEGER) WHERE NOT EXISTS (SELECT 1 FROM migrations WHERE id = 2)',
        'UPDATE responded SET guess = CAST(ROUND(guess) AS INTEGER) WHERE NOT EXISTS (SELECT 1 FROM migrations WHERE id = 2)',
        'INSERT OR IGNORE INTO migrations (id) VALUES (2)',
      ],
      'write',
    )
    .catch((e) => {
      ready = undefined
      throw e
    }))
  return client
}

export class GameError extends Error {}
export const fail = (message: string): never => {
  throw new GameError(message)
}

export async function getRoom(room: string): Promise<RoomState> {
  const [players, questions, responded, answers] = await (
    await db()
  ).batch(
    [
      { sql: 'SELECT id, name FROM players WHERE room = ?', args: [room] },
      {
        sql: 'SELECT id, author, text, at, revealed FROM questions WHERE room = ? ORDER BY at',
        args: [room],
      },
      {
        sql: 'SELECT r.qid, r.player, r.guess FROM responded r JOIN questions q ON q.id = r.qid WHERE q.room = ?',
        args: [room],
      },
      // Answers only ever leave the server once revealed
      {
        sql: 'SELECT a.qid, a.self FROM answers a JOIN questions q ON q.id = a.qid WHERE q.room = ? AND q.revealed = 1',
        args: [room],
      },
    ],
    'read',
  )

  return {
    names: Object.fromEntries(players.rows.map((p) => [String(p.id), String(p.name)])),
    questions: questions.rows.map((q) => {
      const mine = answers.rows.filter((a) => a.qid === q.id)
      const who = responded.rows.filter((r) => r.qid === q.id)
      return {
        id: String(q.id),
        by: String(q.author),
        text: String(q.text),
        at: Number(q.at),
        responded: who.map((r) => String(r.player)),
        // Guesses stay hidden until reveal too, so they can't sway anyone still answering
        stats: q.revealed
          ? stats(
              mine.map((a) => Number(a.self)),
              Object.fromEntries(who.map((r) => [String(r.player), Number(r.guess)])),
            )
          : null,
      }
    }),
  }
}

export async function postToRoom(room: string, action: Action) {
  const tx = await (await db()).transaction('write')
  try {
    await apply(tx, room, action)
    await tx.commit()
  } finally {
    tx.close()
  }
}

async function apply(tx: Transaction, room: string, a: Action) {
  const run = (sql: string, ...args: (string | number)[]) => tx.execute({ sql, args })

  const joined = (await run('SELECT 1 FROM players WHERE room = ? AND id = ?', room, a.player)).rows
    .length

  if (a.type === 'join') {
    /*
    Joining with a name already in the room reclaims that player (e.g. after incognito or cleared
    storage) by moving their history onto this browser's id.
    ponytail: anyone can claim any name, and two people can't share one. Upgrade path is real auth.
    */
    const prev = joined
      ? undefined
      : (
          await run(
            'SELECT id FROM players WHERE room = ? AND name = ? COLLATE NOCASE',
            room,
            a.name,
          )
        ).rows[0]?.id
    if (prev) {
      const old = String(prev)
      await run('UPDATE players SET id = ? WHERE room = ? AND id = ?', a.player, room, old)
      await run(
        'UPDATE questions SET author = ? WHERE room = ? AND author = ?',
        a.player,
        room,
        old,
      )
      await run(
        'UPDATE responded SET player = ? WHERE player = ? AND qid IN (SELECT id FROM questions WHERE room = ?)',
        a.player,
        old,
        room,
      )
    }
    return run(
      'INSERT OR REPLACE INTO players (room, id, name) VALUES (?, ?, ?)',
      room,
      a.player,
      a.name,
    )
  }

  if (!joined) fail('Join the room first')

  if (a.type === 'question')
    return run(
      'INSERT INTO questions (id, room, author, text, at) VALUES (?, ?, ?, ?, ?)',
      crypto.randomUUID(),
      room,
      a.player,
      a.text,
      Date.now(),
    )

  const { rows } = await run(
    'SELECT author, revealed, (SELECT count(*) FROM responded WHERE qid = questions.id) AS n FROM questions WHERE id = ? AND room = ?',
    a.qid,
    room,
  )
  const q = rows[0] ?? fail('No such question')
  if (q.revealed) fail('Already revealed')

  // Only for typos and false starts: once anyone answers, the question stays
  if (a.type === 'delete') {
    if (q.author !== a.player) fail('Only the asker can delete')
    if (Number(q.n) > 0) fail('Already answered')
    return run('DELETE FROM questions WHERE id = ?', a.qid)
  }

  if (a.type === 'reveal') {
    if (Number(q.n) < 2) fail('Need at least 2 answers to reveal')
    return run('UPDATE questions SET revealed = 1 WHERE id = ?', a.qid)
  }

  // Answers are final for now. Edits are possible without linking, see "Editable answers" in PRIVACY.md
  const already = await run('SELECT 1 FROM responded WHERE qid = ? AND player = ?', a.qid, a.player)
  if (already.rows.length) fail('Already answered')
  await run('INSERT INTO responded (qid, player, guess) VALUES (?, ?, ?)', a.qid, a.player, a.guess)
  await run(
    'INSERT INTO answers (qid, id, self) VALUES (?, ?, ?)',
    a.qid,
    crypto.randomUUID(),
    a.self,
  )
}
