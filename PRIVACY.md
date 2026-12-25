# Answer privacy

Each round, every player privately answers a statement (-100 disagree .. 100 agree) and guesses where the group stands. Players should only ever learn the **group aggregate**, never an individual's answer.

**Guesses are public.** Each player's guess is shown, by name, after reveal, since players are scored on how close it lands. A guess can loosely hint at someone's own view (people tend to assume others feel like they do), but it's never their answer.

## What's guaranteed

1. **Answers never leave the server individually.** The room API (`GET /api/rooms/[room]`) returns, per question, only:
   - _who_ has answered (so the group knows who it's waiting on)
   - after reveal: the aggregate `{ n, mean, spread, surprisal }`, plus each player's public guess

   Raw answers are never sent to any client, before or after reveal.

2. **The database doesn't link an answer to who gave it.** Submitting writes two rows to two separate tables:

   | Table       | Columns                                         |
   | ----------- | ----------------------------------------------- |
   | `responded` | `qid`, `player`, `guess`                        |
   | `answers`   | `qid`, `id` = sha256(submission secret), `self` |

   The guess lives only on `responded`, never in `answers`, or matching it would reveal whose answer is whose. `answers` has no player column, no timestamp, and no rowid (`WITHOUT ROWID`, keyed by sha256 of a secret only the submitter holds). So rows sit in hash order, not insertion order, and can't be matched back to `responded`.

3. **No differencing over time.** Aggregates are only shown once, at reveal. Nobody can watch the average move as each person answers. Before reveal, a player can take back their own answer (and guess) with the submission secret, then submit again. After reveal, answers stay frozen.

4. **Reveal requires ≥ 2 answers.**

## What's _not_ guaranteed (yet)

- **A malicious server.** The server sees your player id and your answer in the same request, so a corrupted one could spy on individual answers. An honest one works without keeping any privacy-compromising logs. One potential upgrade is encrypted answers, so the server can't read them at all. This moves trust to the client.
- **Small groups.** Aggregates leak math. With 2 players, each can compute the other's exact answer from the mean. With 3, each learns the sum of the other two. That's inherent to sharing any aggregate, so it's known and intentional. Ideally players know this going in, but for now it's just informal common knowledge, not an in-app disclaimer.
- **Player IDs aren't authenticated.** Player ids are random strings in the browser's localStorage. Someone who obtained yours could act as you, but they still couldn't read your past answers.

## Verify it yourself

All of the logic is in two short files:

- [`lib/db.ts`](lib/db.ts): schema, `getRoom` (what's returned), `postToRoom` (what's stored)
- [`app/api/rooms/[room]/route.ts`](app/api/rooms/[room]/route.ts): input validation

[`lib/db.test.ts`](lib/db.test.ts) checks these rules end to end: no aggregate before reveal, no second answer without taking the first back, take-back needs the secret, no reveal with fewer than 2 answers, and no answers or take-backs after reveal.


## Taking back an answer

Before reveal, a player can take back their answer and submit again, without the stored data linking an answer to its author:

- On submit, the client makes a random secret, keeps it in `localStorage` keyed by question id, and the server stores `answers.id = sha256(secret)`.
- To take back, the client sends the secret; the server matches `WHERE qid = ? AND id = sha256(?)` and deletes that `answers` row plus the player's `responded` row (and guess) in the same request. Hashed so a DB leak can't be used to retract.
- Same trust model as submit: the request is authenticated as the player, so an honest server just doesn't log the pairing.
- Blocked after reveal (already enforced by the `revealed` check). Guesses should always only be before reveals.
- Lost `localStorage` / other device / name-reclaim = that answer can't be taken back. Answers submitted before this shipped have a random id and stay locked. Acceptable.