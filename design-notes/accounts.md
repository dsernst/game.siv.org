# Accounts

Goal: log in to one account and see _all_ the rooms you're in.

## Locked in

### Story

- **Guest mode** stays as is: type a name, play. Low friction for trying it out. Unauthenticated, anyone can claim your name. No cross-room features (no "your rooms" list for guests).
- **Account** is the upgrade, once people want to keep playing: see all your rooms, and nobody can impersonate you. Later it's also the base for notifications.

### Login

- SMS. Lower friction than email (no app switching). Passkeys were considered and may come later.
- **Firebase phone auth.** Account id is the Firebase `uid`. The client sends the ID token in a header, and the server verifies it with `jose`. No `accounts` table or session table of our own until we need one, e.g. for notification settings. Lazy-load the Firebase client (~100KB plus a reCAPTCHA) so guests don't pay for it.
- **Phone number:** only stored in Firebase, never shown to other players.
- **Where login appears:**
  - Inside a room, as a guest nudge: "You're a guest. Anyone could use your name. Log in to lock it and see all your rooms."
  - On the homepage, which shows your rooms list once you're logged in.
  - On the join screen, before picking a name.
  - On the join screen, when you click a name that's account-locked.
- **Joining a new room while logged in:** you still pick a name, pre-filled with the last one you used.

### Data model

- Add an `account` column to `players`. One account links many `(room, player id)` rows.
- Names stay per room (`players.name`), so one account can use different names with different groups.
- Player ids stay public (they're sent to everyone in a room via `getRoom`). The account session, not the player id, is what proves identity. So we _don't_ need the `id = hash(secret)` split.

### Rules

- **Your rooms:** `SELECT room, name FROM players WHERE account = <session account>`. It's gated by the session only, so a leaked player id reveals nothing.
- **No impersonation:** if a player row has an `account`, acting as that player requires the matching session. Name-reclaim on the join screen skips account-linked rows. Guest rows behave exactly as today.
- **Upgrade from guest:** on login, every guest row with this browser's `player-id` gets linked to the account. Rows already linked to a _different_ account are skipped.
- **New device:** after logging in, rooms you're already in recognize you through the account. No retyping your name.

- **Logout:** applies to the whole device and doesn't remove you from any room. Your rows stay linked to your account, and logging back in on any device brings them back. This browser stops acting as you: in your rooms it shows the join screen, with your name locked. Logout signs out of Firebase and deletes `player-id` from `localStorage`, so the next person on the device doesn't hold your id. A new id is only created if someone joins as a guest.

### Done

- Player ids are 16 bytes (128 bits), so collisions can't cause accidental claims during upgrade. Room ids stay 6 bytes. Old 48-bit player ids still work.

## Later

- Rename yourself in a room.
- Notifications.
