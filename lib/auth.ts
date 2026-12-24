import { createRemoteJWKSet, jwtVerify } from 'jose'
import { GameError } from './db'

// Firebase ID tokens are standard JWTs signed by Google, so no firebase-admin needed
const project = 'game-siv-org'
const jwks = createRemoteJWKSet(
  new URL(
    'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com',
  ),
)

// The logged-in Firebase uid, or undefined for guests
export async function uidFrom(req: Request) {
  const token = req.headers.get('authorization')?.replace(/^Bearer /, '')
  if (!token) return undefined
  try {
    const { payload } = await jwtVerify(token, jwks, {
      issuer: `https://securetoken.google.com/${project}`,
      audience: project,
    })
    if (payload.sub) return payload.sub
  } catch {}
  throw new GameError('Your login expired. Log in again')
}
