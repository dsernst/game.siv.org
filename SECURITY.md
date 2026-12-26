# Security constraints

Review checklist. A change is fine if every line below still holds. Narrative and non-goals: [PRIVACY.md](PRIVACY.md), [design-notes/accounts.md](design-notes/accounts.md).

1. **No individual answers leave the server.** Clients may see who answered, never anyone's `self` value.
2. **Stored answers aren't linked to players.** `answers` is keyed by `sha256(secret)`, with no player, timestamp, or rowid. The guess lives only on `responded`, or matching it would reveal whose answer it is. Retract looks up that same hash, so taking an answer back never tells the server who wrote it.
3. **Nothing is shown until reveal, and reveal needs ≥ 2 answers.** No live aggregates or guesses. After reveal, answers and guesses are frozen.
4. **Account players are locked.** Acting as (or reclaiming) a player with a `firebase_uid` needs that account's verified ID token.
5. **Linking a guest id needs login and its secret.** A public player id isn't enough to claim someone's rooms. Legacy ids with no `accounts` row stay claimable. Guest room actions otherwise stay unverified.
6. **Phone numbers stay private.** Other players never see them. Logout clears this browser's player id and secret.
7. **The server doesn't trust the client.** Parameterized SQL, bounded inputs, hashed secrets, verified Firebase tokens. `/og-preview` is 404 in production.

## Out of scope (accepted)

- The server sees player id and answer in the same request, although it stores them separately [#2 above].
- Small groups leak: with 2 answers, each player can compute the other's from the mean.
- Guest names and player ids are claimable. Anyone with the room URL can read public room state.
- Same player id in two rooms is linkable across those rooms.
