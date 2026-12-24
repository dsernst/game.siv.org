import { expect, test } from 'bun:test'

process.env.TURSO_DATABASE_URL = `file:/tmp/accounts-test-${Date.now()}.db`
const { linkDevice, postToRoom } = await import('./db')

test('accounts: first login, locking, and a second device', async () => {
  await postToRoom('r1', { type: 'join', player: 'laptop', name: 'Dave' })
  await postToRoom('r2', { type: 'join', player: 'phone', name: 'D' })

  // First login keeps this device's guest id, so its rooms link as-is
  expect(await linkDevice('uid1', 'laptop')).toEqual({
    player: 'laptop',
    rooms: [{ room: 'r1', name: 'Dave' }],
  })

  // Locked: acting as it needs the login, and guests can't reclaim its name
  const ask = { type: 'question', player: 'laptop', text: 'hi' } as const
  expect(postToRoom('r1', ask)).rejects.toThrow('Log in')
  expect(postToRoom('r1', ask, 'uid2')).rejects.toThrow('Log in')
  expect(postToRoom('r1', { type: 'join', player: 'x', name: 'dave' })).rejects.toThrow('belongs')
  await postToRoom('r1', ask, 'uid1')

  // Second device: its guest rooms move onto the account's id
  const { player, rooms } = await linkDevice('uid1', 'phone')
  expect(player).toBe('laptop')
  expect(rooms).toEqual([
    { room: 'r1', name: 'Dave' },
    { room: 'r2', name: 'D' },
  ])
})
