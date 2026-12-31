import { uidFrom } from '@/lib/auth'
import { fail, GameError, getRoom, postToRoom } from '@/lib/db'
import type { Action } from '@/lib/game'

type Ctx = RouteContext<'/api/rooms/[room]'>

export async function GET(_: Request, { params }: Ctx) {
  return Response.json(await getRoom(str((await params).room, 40)))
}

export async function POST(req: Request, { params }: Ctx) {
  try {
    const room = str((await params).room, 40)
    const action = parseAction(await req.json().catch(() => null))
    await postToRoom(room, action, await uidFrom(req))
    // The write already happened, so a failed read still has to count as success
    const state = action.type === 'active' ? null : await getRoom(room).catch(() => null)
    return state ? Response.json(state) : new Response(null, { status: 204 })
  } catch (e) {
    if (e instanceof GameError) return new Response(e.message, { status: 400 })
    throw e
  }
}

const str = (v: unknown, max: number) =>
  typeof v === 'string' && v.trim() && v.length <= max ? v.trim() : fail('Invalid input')

const score = (v: unknown) =>
  Number.isInteger(v) && Math.abs(v as number) <= 50 ? (v as number) : fail('Invalid input')

function parseAction(b: { [k: string]: unknown } | null): Action {
  if (!b) return fail('Invalid input')
  const player = str(b.player, 40)
  if (b.type === 'join')
    return { type: 'join', player, name: str(b.name, 40), secret: str(b.secret, 64) }
  if (b.type === 'question') return { type: 'question', player, text: str(b.text, 300) }
  if (b.type === 'active')
    return { type: 'active', player, qid: b.qid === null ? null : str(b.qid, 40) }
  const qid = str(b.qid, 40)
  if (b.type === 'reveal') return { type: 'reveal', player, qid }
  if (b.type === 'delete-question') return { type: 'delete-question', player, qid }
  if (b.type === 'retract-answer')
    return { type: 'retract-answer', player, qid, secret: str(b.secret, 64) }
  if (b.type === 'answer')
    return {
      type: 'answer',
      player,
      qid,
      self: score(b.self),
      guess: score(b.guess),
      secret: str(b.secret, 64),
    }
  return fail('Invalid input')
}
