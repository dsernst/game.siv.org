import { uidFrom } from '@/lib/auth'
import { GameError, linkDevice } from '@/lib/db'

/*
Links this device to the logged-in account, and returns the account's player id and rooms.
Called right after login, and on each logged-in homepage visit (so the rooms list stays fresh).
Sends the Firebase ID token, plus this browser's guest player id and its secret. The server then:

1. Finds the account, or creates it on first login (using this browser's guest id, so its rooms are linked and locked as-is).
2. On another device, moves that device's guest rooms onto the account's player id.
(Both only claim the guest id if its secret matches, since player ids are public.)
3. Returns the account's player id (the browser switches to it) and all its rooms.

Details in design-notes/accounts.md
*/
export async function POST(req: Request) {
  try {
    const uid = await uidFrom(req)
    if (!uid) return new Response('Log in first', { status: 401 })
    const b = await req.json().catch(() => null)
    const device = typeof b?.player === 'string' && b.player.length <= 40 ? b.player : ''
    const secret = typeof b?.secret === 'string' && b.secret.length <= 64 ? b.secret : ''
    return Response.json(await linkDevice(uid, device, secret))
  } catch (e) {
    if (e instanceof GameError) return new Response(e.message, { status: 401 })
    throw e
  }
}
