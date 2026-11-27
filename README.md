# Coy · Discover tab

A swipe-based **Discover** tab built as a standalone app for the Coy SDE Intern assignment (Part B).
The app has a tab bar with a blank **Home** tab (standing in for Coy's existing experience) and the
**Discover** tab, where you swipe through profiles, get an "It's a match!" screen on mutual likes,
and see all your matches.

## Run it

Requires Node.js 20 or newer.

```bash
npm install
npm run dev        # http://localhost:3000  (opens the Discover tab)
npm test           # 34 tests for the feed, swipe, match and privacy rules
```

For a production build: `npm run build && npm start`.

The SQLite database is created and seeded automatically at `data/coy.db` on first request.
Set `COY_DB_PATH` to put it elsewhere. Delete the file to start from fresh seed data, or use the
**Reset demo** link on the empty state.

### Demo tips

- 32 mock profiles are seeded. 9 of them have already liked you and 5 have passed on you, so
  liking a few people will soon give you a match.
- Drag cards on mobile, click the ✕ / ♥ buttons on desktop, or use the ← → keys.
- Reload at any point: swipes and matches are saved in SQLite, and swiped profiles never come back.

## Tech stack

| Layer    | Choice                                                     |
| -------- | ---------------------------------------------------------- |
| Frontend | Next.js 16 (App Router), React 19, Framer Motion for drag and animation, plain CSS, mobile-first. Fonts: Bricolage Grotesque and Outfit (self-hosted via Fontsource) |
| Backend  | Next.js route handlers (Node runtime)                       |
| Data     | SQLite via `better-sqlite3`                                 |
| Tests    | Vitest                                                      |

## API

The endpoints live under `/api/*`. The exact paths from the brief (`/feed`, `/swipe`, `/matches`) are
rewritten to them in `next.config.mjs`, so both work. There is no auth: user `1` is always the
logged-in user.

### `GET /feed`

Profiles the user has not swiped on yet. Optional `?limit=1..100`.

```json
{ "profiles": [ { "id": 7, "name": "Meera", "age": 22, "bio": "…", "location": "Mumbai",
                  "photoUrl": "https://…", "interests": ["Dance", "Metal"] } ] }
```

### `POST /swipe`

```json
// request
{ "targetId": 7, "action": "like" }      // action: "like" | "pass"
// 201 response
{ "matched": true, "match": { "profile": { … }, "matchedAt": "2026-11-28T10:12:03.120Z" } }
{ "matched": false }
```

Errors use `{ "error": { "code", "message" } }`: `400` for a bad body or swiping on yourself,
`404` for an unknown profile, `409` if you already swiped on that profile.

### `GET /matches`

```json
{ "matches": [ { "profile": { … }, "matchedAt": "…" } ] }   // newest first
```

### `POST /api/reset`

Demo helper. Clears your own swipes and matches so you can replay the deck. Other users' likes are
kept.

## Data model

```
users   (id, name, age, bio, location, photo_url, interests JSON)
swipes  (swiper_id, target_id, action like|pass, created_at)   PK (swiper_id, target_id)
matches (user_a, user_b, created_at)                          PK (user_a, user_b), user_a < user_b
```

- The primary key on `swipes` is what guarantees a profile can only be swiped once and never
  reappears.
- A like and the match it creates are written in one transaction.
- A match is stored once per pair (smaller id first), so either side can look it up.

## Privacy: never reveal who liked you unless it's mutual

This is Coy's core promise, so it is enforced on the server rather than just hidden in the UI.

1. **Public profile shape only.** Every profile that leaves the server goes through one mapper
   (`toPublic`) with seven public fields. There is no `likedYou` flag or anything derived from it,
   and a test checks that someone who liked you looks identical to someone who didn't.
2. **Feed order doesn't leak.** The feed is sorted by a stable hash of `(viewer, profile)`, not by
   swipe data. Putting likers first (a common trick to speed up matches) would let users infer who
   liked them from card position. A test checks the likers aren't simply at the front.
3. **A pass says nothing.** `POST /swipe` with `pass` always returns `{ "matched": false }`.
4. **No probing by re-swiping.** A second swipe on the same profile is refused with `409`. Otherwise
   someone could pass, then call the API again with `like`, and learn from the response whether that
   person had liked them.
5. **Matches are mutual only.** `GET /matches` reads only from the `matches` table, which is written
   only when both likes exist.

## Project layout

```
app/
  api/feed|swipe|matches|reset/route.ts   HTTP layer (validation + status codes)
  discover/page.tsx, home/page.tsx         the two tabs
lib/
  discover.ts    feed / swipe / match logic (pure functions over a DB handle)
  db.ts          schema, seeding, connection
  seed-data.ts   32 mock profiles
components/      Discover, SwipeCard, MatchModal, MatchesList, TabBar, Avatar
tests/           logic tests (in-memory SQLite) and HTTP tests against the route handlers
```

The business logic in `lib/discover.ts` takes the database as an argument, so tests run it against
a fresh in-memory database without starting a server.

## UX details

- Styled to sit alongside Coy's existing app: the `coy•` wordmark, ink outlines with hard offset
  shadows, lavender card headers, pink accents, pill tabs (like Chats' All / Matches / Admirers /
  Crushes) and the same bottom tab bar treatment. The Matches view follows the Chats list layout.

- One card at a time, with the next card peeking behind it so its photo is already loaded.
- The card rotates as you drag, with LIKE / PASS stamps fading in. Release past 110px (or flick)
  to swipe, otherwise it springs back. The buttons and arrow keys play the same fly-out animation.
- A short toast confirms each swipe. The swipe is saved in the background; if saving fails, the card
  comes back with an error message.
- Clear empty states for "no profiles left" and "no matches yet", a loading skeleton, and an error
  state with retry.
- Profile photos are illustrated avatars bundled in `public/avatars` (DiceBear "Notionists", CC0),
  so they load on any host without a remote image service. If one still fails, the card falls back
  to the person's initial.
- Respects `prefers-reduced-motion`.

## Trade-offs and next steps

- **Single user, no auth**, as the brief allows. With real users, the viewer id would come from the
  session, never from the request body.
- **SQLite** suits a single-instance demo. In production this would be Postgres with the same
  schema and constraints.
- **Hosting:** SQLite needs a writable disk. On Vercel the app automatically uses `/tmp/coy.db`
  (the only writable path there), which keeps swipes across reloads while the server instance is
  warm but starts fresh after a cold start. For fully durable storage, run it on a host with a
  persistent disk (a VM, or Railway/Render with a volume and `COY_DB_PATH` pointing at it), or swap
  SQLite for a hosted database.
- **Not built:** undo (it would need care, since undoing a pass and then liking is the same leak as
  re-swiping), pagination of the feed, chat after a match, and rate limiting on `/swipe`.
