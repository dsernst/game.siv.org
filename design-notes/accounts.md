# Accounts

Goal: log in to one account and see _all_ the rooms you're in.

## Locked in

### Story

- **Guest mode** stays as is: type a name, play. Low friction for trying it out. Unauthenticated, anyone can claim your name. No cross-room features (no "your rooms" list for guests).
- **Account** is the upgrade, once people want to keep playing: see all your rooms, and nobody can impersonate you. Later it's also the base for notifications.

### Login

- SMS. Lower friction than email (no app switching). Passkeys were considered and may come later.
- **Firebase phone auth.** Account id is the Firebase `uid`. The client sends the ID token in a header, and the server verifies it with `jose`. No session table of our own. Lazy-load the Firebase client (~100KB plus a reCAPTCHA) so guests don't pay for it.
- **One Firebase project (`game-siv-org`) for dev and prod.** Its web config is public, so it's hardcoded in `lib/firebase.ts`. Dev skips reCAPTCHA and only accepts Firebase test numbers, so it never sends real texts.
- **Phone number:** only stored in Firebase, never shown to other players.
- **Where login appears:**
  - Inside a room, as a guest nudge: "You're a guest. Anyone could use your name. Log in to lock it and see all your rooms."
  - On the homepage, which shows your rooms list once you're logged in.
  - On the join screen, before picking a name.
  - On the join screen, when you click a name that's account-locked.
- **Joining a new room while logged in:** you still pick a name, pre-filled with the last one you used.

### Data model

- `accounts (id PRIMARY KEY, firebase_uid UNIQUE, secret_hash, created_at)` table: one row per player id, for facts about the id itself (later e.g. notification channels). Guest accounts have no `firebase_uid`; logged-in accounts do. Each account has **one player id, the same on every device and in every room**.
- `players` (one row per room per player) gains `joined_at`.
- Someone in two of your rooms could inspect the player_ids to tell you're the same person even under different names. That's acceptable, and we don't claim to prevent it.
- Names stay per room (`players.name`), so one account can use different names with different groups.
- Player ids stay public (they're sent to everyone in a room via `getRoom`). The account session, not the player id, is what proves identity. So we _don't_ need the `id = hash(secret)` split.

### Rules

- **Your rooms:** `SELECT room, name FROM players WHERE id = <account's player>`. It's gated by the session only, so a leaked player id reveals nothing.
- **No impersonation:** any action as a player id with a `firebase_uid` requires a matching ID token. That includes joining a new room, so a guest can't reuse your id. Name-reclaim on the join screen skips those rows. Guest rows behave exactly as today.
- **First login (upgrade from guest):** the account's player id becomes this browser's current `player-id`, so all its guest rooms are linked right away without rewriting anything.
- **Logging in on another device:** the device switches its `player-id` to the account's id, and its guest rows are rewritten to that id, the same way name-reclaim does it. If both devices had joined the same room, that room is skipped: the account keeps its player, and the device's duplicate guest player stays as is (merging two histories, e.g. both answered the same question, isn't worth the complexity). Intentional simplification: revisit if it ever becomes a problem. Rooms you're already in then recognize you, with no retyping your name. `getRoom` is unchanged.

- **Logout:** applies to the whole device and doesn't remove you from any room. Your rows stay linked to your account, and logging back in on any device brings them back. This browser stops acting as you: in your rooms it shows the join screen, with your name locked. Logout signs out of Firebase and deletes `player-id` (and `player-secret`) from `localStorage`, so the next person on the device doesn't hold your id. A new id is only created if someone joins as a guest.

### Guest secrets (claiming protection)

Player ids are public, so linking a device can't trust the guest id it sends. Otherwise any logged-in user could claim another guest's rooms.

- Each browser keeps a random `player-secret` next to its `player-id`. Joining a room sends it, and the server stores its hash in `accounts` if that id has no row yet.
- `linkDevice` only claims a guest id's rooms if the secret matches its `secret_hash`, or if the id has no `accounts` row (legacy guests from before this shipped, i.e. our beta testers, who stay claimable).
- A legacy guest who joins any room afterwards gets a row, and is protected from then on.
- Reclaiming a name moves the player onto the reclaiming browser's id (which has its own secret), and keeps the original `joined_at`.
- Hashed secret rather than an asymmetric key: the threat is public ids, which this fully covers. Hashing on the server also keeps plain-http LAN testing working (`crypto.subtle` needs https).
- Only linking checks the secret. Ordinary guest actions in a room stay unverified, as before.

### Done

- Player ids are 16 bytes (128 bits), so collisions can't cause accidental claims during upgrade. Room ids stay 6 bytes. Old 48-bit player ids still work.
- Login on the homepage, with your rooms list once logged in.
- Accounts, locking, and linking other devices (tested on desktop and phone in prod).
- Guest secrets.
- Login on the join screen, when you pick a name that's account-locked (the page reloads after login to pick up the account's id).
- `players.joined_at` and `responded.at`. Rows from before were backfilled from question times, since `responded` had no timestamps. (Only `answers` must stay unordered for privacy.)
- Migrating legacy guests needs no manual merges: log in, then open each room and click your old name to reclaim it.

## Later

- In-room guest nudge.
- Login on the join screen before picking a name.
- Pre-fill the last-used name when joining a new room.
- One account with two players in the same room (e.g. reclaiming the wrong name first). Today it needs a manual DB fix.
- Rename yourself in a room.
- Notifications.
