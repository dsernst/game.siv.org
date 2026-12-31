import { createClient, type Client, type InValue, type Transaction } from '@libsql/client'
import { createHash } from 'node:crypto'
import { LOCKED_NAME, stats, type Action, type RoomState } from './game'

/*
Privacy: `responded` stores who answered (and their public guess), `answers` stores
what was privately answered. `answers` has no rowid or timestamp, and is keyed by
sha256(submission secret), so the stored data can't link an answer back to a player.
The guess must never be copied into `answers`, or matching it would reveal whose answer it is.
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
        'CREATE TABLE IF NOT EXISTS players (room TEXT, id TEXT, name TEXT NOT NULL, joined_at INTEGER, PRIMARY KEY (room, id)) WITHOUT ROWID',
        'CREATE TABLE IF NOT EXISTS questions (id TEXT PRIMARY KEY, room TEXT NOT NULL, author TEXT NOT NULL, text TEXT NOT NULL, at INTEGER NOT NULL, revealed INTEGER NOT NULL DEFAULT 0)',
        'CREATE INDEX IF NOT EXISTS questions_room ON questions (room)',
        'CREATE TABLE IF NOT EXISTS responded (qid TEXT, player TEXT, guess INTEGER NOT NULL, at INTEGER, PRIMARY KEY (qid, player)) WITHOUT ROWID',
        'CREATE TABLE IF NOT EXISTS answers (qid TEXT, id TEXT, self INTEGER NOT NULL, PRIMARY KEY (qid, id)) WITHOUT ROWID',
        // One player id per account, shared by all its devices and rooms. See design-notes/accounts.md
        'CREATE TABLE IF NOT EXISTS accounts (id TEXT PRIMARY KEY, firebase_uid TEXT UNIQUE, secret_hash TEXT, created_at INTEGER NOT NULL) WITHOUT ROWID',
        'CREATE TABLE IF NOT EXISTS renames (room TEXT NOT NULL, player TEXT NOT NULL, old TEXT NOT NULL, new TEXT NOT NULL, at INTEGER NOT NULL)',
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
    .then(() => addColumns(client!, 'players', 'active_at INTEGER', 'active_qid TEXT'))
    // Who revealed a question and when. Null for questions revealed before this was tracked
    .then(() => addColumns(client!, 'questions', 'revealed_by TEXT', 'revealed_at INTEGER'))
    .catch((e) => {
      ready = undefined
      throw e
    }))
  return client
}

/*
Adds a group of columns, e.g. live activity per player: when they last typed or moved a slider,
and on which question (null = writing a new one). SQLite has no ADD COLUMN IF NOT EXISTS, so check first.
*/
async function addColumns(c: Client, table: string, ...cols: string[]) {
  const has = `SELECT 1 FROM pragma_table_info('${table}') WHERE name = '${cols[0].split(' ')[0]}'`
  if ((await c.execute(has)).rows.length) return
  const tx = await c.transaction('write')
  try {
    // Recheck inside the transaction in case another cold start just added them
    if ((await tx.execute(has)).rows.length) return
    for (const col of cols) await tx.execute(`ALTER TABLE ${table} ADD COLUMN ${col}`)
    await tx.commit()
  } finally {
    tx.close()
  }
}

// How long a player counts as active after their last ping
const ACTIVE_MS = 15_000

export class GameError extends Error {}
export const fail = (message: string): never => {
  throw new GameError(message)
}

// Tagged SQL: interpolated values become ? params, never spliced into the string
const sql = (s: TemplateStringsArray, ...args: InValue[]) => ({ sql: s.join('?'), args })

export async function getRoom(room: string): Promise<RoomState> {
  const [players, questions, responded, answers] = await (
    await db()
  ).batch(
    [
      sql`SELECT id, name, joined_at, active_at, active_qid FROM players WHERE room = ${room}`,
      sql`SELECT id, author, text, at, revealed, revealed_by, revealed_at FROM questions WHERE room = ${room} ORDER BY at`,
      sql`SELECT r.qid, r.player, r.guess FROM responded r
        JOIN questions q ON q.id = r.qid WHERE q.room = ${room}`,
      // Answers only ever leave the server once revealed
      sql`SELECT a.qid, a.self FROM answers a
        JOIN questions q ON q.id = a.qid WHERE q.room = ${room} AND q.revealed = 1`,
    ],
    'read',
  )

  // Judged by the server's clock, since players' clocks can be off
  const active = players.rows.filter((p) => Number(p.active_at) > Date.now() - ACTIVE_MS)
  return {
    names: Object.fromEntries(players.rows.map((p) => [String(p.id), String(p.name)])),
    writing: active.filter((p) => p.active_qid === null).map((p) => String(p.id)),
    questions: questions.rows.map((q) => {
      const mine = answers.rows.filter((a) => a.qid === q.id)
      const who = responded.rows.filter((r) => r.qid === q.id)
      return {
        id: String(q.id),
        by: String(q.author),
        text: String(q.text),
        at: Number(q.at),
        responded: who.map((r) => String(r.player)),
        answering: q.revealed ? 0 : active.filter((p) => p.active_qid === q.id).length,
        reveal: q.revealed_by
          ? {
              by: String(q.revealed_by),
              at: Number(q.revealed_at),
              // Early if someone who had joined by then hadn't answered
              early:
                who.length <
                players.rows.filter((p) => Number(p.joined_at) <= Number(q.revealed_at)).length,
            }
          : null,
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

const runner =
  (tx: Transaction) =>
  (s: TemplateStringsArray, ...args: InValue[]) =>
    tx.execute(sql(s, ...args))
type Run = ReturnType<typeof runner>

const hash = (secret: string) => createHash('sha256').update(secret).digest('hex')

// One write transaction: commits if fn succeeds, otherwise rolls back
async function write<T>(fn: (run: Run) => Promise<T>) {
  const tx = await (await db()).transaction('write')
  try {
    const result = await fn(runner(tx))
    await tx.commit()
    return result
  } catch (e) {
    /*
    Await the rollback so the write lock is released before responding. tx.close() doesn't wait, and Vercel can freeze the function before the release reaches Turso.
    Ignore rollback errors so the original error still gets through.
    */
    await tx.rollback().catch(() => {})
    throw e
  }
}

export const postToRoom = (room: string, action: Action, uid?: string) =>
  write((run) => apply(run, room, action, uid))

// Moves a player's history in one room onto another id
async function movePlayer(run: Run, room: string, from: string, to: string) {
  await run`UPDATE players SET id = ${to} WHERE room = ${room} AND id = ${from}`
  await run`UPDATE questions SET author = ${to} WHERE room = ${room} AND author = ${from}`
  await run`UPDATE questions SET revealed_by = ${to} WHERE room = ${room} AND revealed_by = ${from}`
  await run`UPDATE responded SET player = ${to}
    WHERE player = ${from} AND qid IN (SELECT id FROM questions WHERE room = ${room})`
}

async function apply(run: Run, room: string, a: Action, uid?: string) {
  // Account players are locked: acting as one needs that account's login
  const owner = (await run`SELECT firebase_uid FROM accounts WHERE id = ${a.player}`).rows[0]
    ?.firebase_uid
  if (owner && owner !== uid) fail('Log in to play as this player')

  const [joined] = (await run`SELECT name FROM players WHERE room = ${room} AND id = ${a.player}`)
    .rows
  if (a.type === 'join') return join(run, room, a, joined?.name as string | undefined)
  if (!joined) fail('Join the room first')

  const setActive = (at: number | null, qid: string | null = null) =>
    run`UPDATE players SET active_at = ${at}, active_qid = ${qid} WHERE room = ${room} AND id = ${a.player}`
  if (a.type === 'active' && a.qid === null) return setActive(Date.now())

  if (a.type === 'question') {
    await setActive(null)
    return run`INSERT INTO questions (id, room, author, text, at)
      VALUES (${crypto.randomUUID()}, ${room}, ${a.player}, ${a.text}, ${Date.now()})`
  }

  const { rows } = await run`SELECT author, revealed,
    (SELECT count(*) FROM responded WHERE qid = questions.id) AS n
    FROM questions WHERE id = ${a.qid} AND room = ${room}`
  const q = rows[0] ?? fail('No such question')
  if (q.revealed) fail('Already revealed')

  // Only for typos and false starts: once anyone answers, the question stays
  if (a.type === 'delete-question') {
    if (q.author !== a.player) fail('Only the asker can delete')
    if (Number(q.n) > 0) fail('Already answered')
    return run`DELETE FROM questions WHERE id = ${a.qid}`
  }

  if (a.type === 'reveal') {
    if (Number(q.n) < 2) fail('Need at least 2 answers to reveal')
    return run`UPDATE questions SET revealed = 1, revealed_by = ${a.player}, revealed_at = ${Date.now()}
      WHERE id = ${a.qid}`
  }

  const already = await run`SELECT 1 FROM responded WHERE qid = ${a.qid} AND player = ${a.player}`

  // Take back before reveal. The secret picks the answer row without storing who wrote it
  if (a.type === 'retract-answer') {
    if (!already.rows.length) fail('Not answered')
    const hit = await run`SELECT 1 FROM answers WHERE qid = ${a.qid} AND id = ${hash(a.secret)}`
    if (!hit.rows.length) fail('Can’t take back this answer')
    await run`DELETE FROM answers WHERE qid = ${a.qid} AND id = ${hash(a.secret)}`
    return run`DELETE FROM responded WHERE qid = ${a.qid} AND player = ${a.player}`
  }

  if (already.rows.length) fail('Already answered')
  if (a.type === 'active') return setActive(Date.now(), a.qid)
  await setActive(null)
  await run`INSERT INTO responded (qid, player, guess, at)
    VALUES (${a.qid}, ${a.player}, ${a.guess}, ${Date.now()})`
  await run`INSERT INTO answers (qid, id, self) VALUES (${a.qid}, ${hash(a.secret)}, ${a.self})`
}

async function join(
  run: Run,
  room: string,
  a: Extract<Action, { type: 'join' }>,
  current?: string,
) {
  // Already joined: this is a rename, logged in `renames`
  if (current !== undefined) {
    if (current === a.name) return
    const taken = await run`SELECT 1 FROM players
      WHERE room = ${room} AND name = ${a.name} COLLATE NOCASE AND id != ${a.player}`
    if (taken.rows.length) fail('That name is taken')
    await run`INSERT INTO renames (room, player, old, new, at)
      VALUES (${room}, ${a.player}, ${current}, ${a.name}, ${Date.now()})`
    return run`UPDATE players SET name = ${a.name} WHERE room = ${room} AND id = ${a.player}`
  }

  /*
  Joining with a name already in the room reclaims that player (e.g. after incognito or cleared
  storage) by moving their history onto this browser's id.
  ponytail: anyone can claim any guest's name, and two people can't share one. Account players
  are locked instead.
  */
  const [prev] = (
    await run`SELECT id, id IN (SELECT id FROM accounts WHERE firebase_uid IS NOT NULL) AS locked
      FROM players WHERE room = ${room} AND name = ${a.name} COLLATE NOCASE`
  ).rows
  if (prev?.locked) fail(LOCKED_NAME)
  if (prev) await movePlayer(run, room, String(prev.id), a.player)
  // A guest account is created on its first join, before its id goes public
  await run`INSERT OR IGNORE INTO accounts (id, secret_hash, created_at)
    VALUES (${a.player}, ${hash(a.secret)}, ${Date.now()})`
  // Upsert keeps joined_at, including a reclaimed player's
  return run`INSERT INTO players (room, id, name, joined_at) VALUES (${room}, ${a.player}, ${a.name}, ${Date.now()})
    ON CONFLICT (room, id) DO UPDATE SET name = excluded.name`
}

/*
Called on login (and each logged-in homepage visit). Links this device's guest id to the account,
and returns the account's player id (which the device switches to) plus all its rooms.
*/
export const linkDevice = (uid: string, device: string, secret: string) =>
  write(async (run) => {
    // Ids are public, so only claim a guest id this browser created (or a legacy one without a row)
    const [row] = (await run`SELECT firebase_uid, secret_hash FROM accounts WHERE id = ${device}`)
      .rows
    const claimable = !!device && (!row || (!row.firebase_uid && row.secret_hash === hash(secret)))
    const [account] = (await run`SELECT id FROM accounts WHERE firebase_uid = ${uid}`).rows
    let player = account?.id as string | undefined

    if (!player) {
      // First login: this device's guest id becomes the account's, so its rooms link as-is
      player = claimable ? device : crypto.randomUUID()
      await run`INSERT INTO accounts (id, firebase_uid, created_at) VALUES (${player}, ${uid}, ${Date.now()})
        ON CONFLICT (id) DO UPDATE SET firebase_uid = excluded.firebase_uid`
    } else if (device !== player && claimable) {
      /*
      Another device: move its guest rooms onto the account. Rooms the account is already in are
      skipped, leaving that duplicate guest player as is rather than merging two histories.
      */
      const { rows } = await run`SELECT room FROM players
        WHERE id = ${device} AND room NOT IN (SELECT room FROM players WHERE id = ${player})`
      for (const r of rows) await movePlayer(run, String(r.room), device, player)
    }

    // Most recently active first
    const { rows } = await run`SELECT room, name,
      (SELECT json_group_array(name) FROM players o WHERE o.room = p.room AND o.id != p.id) AS others
      FROM players p WHERE id = ${player}
      ORDER BY (SELECT max(at) FROM questions WHERE room = p.room) DESC`
    return {
      player,
      rooms: rows.map((r) => ({
        room: String(r.room),
        name: String(r.name),
        others: JSON.parse(String(r.others)) as string[],
      })),
    }
  })
