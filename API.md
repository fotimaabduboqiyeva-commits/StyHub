# STYLEHUB API contract

The server (`server/`) and the web app (`src/`) are built against this file at the same time.
**If something here is unclear or wrong, do not guess: keep to the text, and write the question in your final report.**

## Setup

- One Node process (Node 24, built-in `node:sqlite`). It serves the JSON API under `/api`, a WebSocket at `/ws`
  and, when `dist/` exists, the built web app (any other GET returns `dist/index.html`).
- Default port **5191** (`PORT` overrides it). The Vite dev server (port 5190) proxies `/api` and `/ws` to it,
  so the browser always talks to its own origin: **no CORS**.
- Database: `server/data/stylehub.db` (`DB_PATH` overrides). Never committed.
- Everything is JSON (`Content-Type: application/json`). Dates are ISO 8601 UTC strings. Ids are integers.

## Conventions

- Errors: HTTP status plus `{ "error": { "code": "snake_case", "message": "English text", "fields": { "username": "…" } } }`
  (`fields` only for validation errors). The web app translates by `code`, so codes are part of the contract.
  Codes: `validation`, `unauthorized` (401), `forbidden` (403), `blocked` (403, account blocked),
  `not_found` (404), `username_taken` (409), `invalid_credentials` (401), `too_many_attempts` (429, with `Retry-After`),
  `payload_too_large` (413), `conflict` (409), `last_admin` (409), `self_action` (400), `server_error` (500).
- Session: random 32-byte token in the cookie `sh_session` (`HttpOnly; SameSite=Lax; Path=/; Max-Age=30 days`,
  `Secure` when the request is HTTPS or `COOKIE_SECURE=1`). Only a hash of the token is stored. Logging out,
  blocking, deleting an account or changing the password ends the matching sessions.
- Every request that changes data (POST/PUT/PATCH/DELETE) must have the header `Content-Type: application/json`
  when it has a body, and an `Origin` (or `Referer`) that matches the `Host`; otherwise `403 forbidden`.
- Security is not optional: passwords hashed with `crypto.scrypt` (per-user salt, constant-time compare),
  parameterised SQL only, response bodies never contain hashes, brute-force limit on login and register
  (per IP and per username), body size limits, security headers (`X-Content-Type-Options`, `Referrer-Policy`,
  `X-Frame-Options: DENY`, a sensible `Content-Security-Policy` that still allows the app's images from
  `https://images.unsplash.com` and `https://api.openverse.org` and `data:`/`blob:` images).
- Usernames are stored lower-case. Rules: `^[a-z0-9._]{3,24}$`, no leading/trailing dot, no `..`.
  Passwords: 8 to 72 characters. `displayName`: 1 to 40 characters (defaults to the username). `bio`: up to 160.
  `photo`: `null` or a `data:image/(jpeg|png|webp);base64,…` URL of at most 400,000 characters.
- Pagination: `limit` (default 20, max 50) and `offset` (default 0); lists answer `{ items-key: [...], total }`.

## Objects

```jsonc
// Self ("me")
{ "id": 1, "username": "fotima", "displayName": "Fotima", "bio": "", "photo": null, "role": "user", "createdAt": "…" }

// Public user (anything about someone else, and also about me in lists)
{ "id": 2, "username": "aziz", "displayName": "Aziz", "bio": "", "photo": null, "createdAt": "…",
  "followers": 3, "following": 1, "isFollowing": false, "followsYou": true, "online": false }

// Message
{ "id": 10, "fromMe": true, "text": "Salom", "createdAt": "…", "readAt": null, "deleted": false }
// A deleted message keeps its place: "text" is "" and "deleted" is true.
```

## Auth and account

| Method and path | Body | Answer |
|---|---|---|
| `POST /api/auth/register` | `{ username, password, displayName? }` | `201 { user: Self }` and sets the cookie |
| `POST /api/auth/login` | `{ username, password }` | `{ user: Self }` and sets the cookie. 401 `invalid_credentials` (same text for unknown user and wrong password), 403 `blocked` |
| `POST /api/auth/logout` | none | `204`, clears the cookie (also when not logged in) |
| `GET /api/auth/me` | | `{ user: Self }` or `401 unauthorized` |
| `PATCH /api/me` | any of `{ displayName, bio, photo }` | `{ user: Self }` |
| `PUT /api/me/password` | `{ current, next }` | `204`; other sessions end, this one stays |
| `DELETE /api/me` | `{ password }` | `204`: deletes the account, its follows and its messages |
| `GET /api/me/state` | | `{ state: object \| null, updatedAt: string \| null }` |
| `PUT /api/me/state` | `{ state: object }` (at most 1.5 MB of JSON) | `{ updatedAt }`. Last write wins. The web app keeps likes, saved pictures, boards and comments here, so they follow the account to other devices |
| `GET /api/me/counters` | | `{ unreadMessages: number, followers: number, following: number }` |

## People and following

| Method and path | Answer |
|---|---|
| `GET /api/users?q=&limit=&offset=` | `{ users: [Public], total }`. Never the caller, never blocked users. `q` matches username or display name (case-insensitive, substring). Logged-in only |
| `GET /api/users/by-username/:username` | `{ user: Public }` (404 for blocked or unknown) |
| `POST /api/users/:id/follow` | `204`, idempotent. `400 self_action` for yourself |
| `DELETE /api/users/:id/follow` | `204`, idempotent |
| `GET /api/me/followers?limit=&offset=` | `{ users: [Public], total }`, newest first |
| `GET /api/me/following?limit=&offset=` | `{ users: [Public], total }`, newest first |
| `DELETE /api/me/followers/:id` | `204`: that person no longer follows me |
| `GET /api/users/:id/followers` and `/following` | same shape, for any non-blocked user |

`online` is true when the user has a WebSocket open or was seen in the last 2 minutes.

## Chat (one-to-one)

| Method and path | Answer |
|---|---|
| `GET /api/chats` | `{ chats: [{ user: Public, lastMessage: Message \| null, unread: number }] }` newest activity first |
| `GET /api/chats/:userId/messages?before=<messageId>&limit=` | `{ messages: [Message], hasMore }` in **ascending** time order, the newest `limit` (default 30, max 50) older than `before`. Marks the other person's messages as read |
| `POST /api/chats/:userId/messages` | body `{ text }` (1 to 2000 characters after trimming) gives `201 { message: Message }`. 400 `self_action` for yourself, 404 for blocked or unknown users. At most 30 messages per minute per user |
| `POST /api/chats/:userId/read` | `204`: marks incoming messages read |
| `DELETE /api/messages/:id` | `204`: only the author. The message becomes `deleted` for both people |

Text is stored and returned as plain text; the web app renders it as text, never as HTML.

### WebSocket `/ws`

Same cookie as the API; no cookie or a blocked user gets closed with code 4401. The server only sends (the client
may send `"ping"`, answered with `"pong"`). Every frame is JSON `{ "type": …, … }`:

- `message` `{ chatUserId, message }`: a message was sent to me or by me (from another device)
- `message_deleted` `{ chatUserId, id }`
- `read` `{ chatUserId }`: the other person read my messages
- `follow` `{ user: Public }` / `unfollow` `{ userId }`: someone (un)followed me
- `account` `{ status: "blocked" | "deleted" }`: then the server closes the socket

The web app must still work (by polling `GET /api/me/counters` and the open conversation every 5 seconds)
when the socket is down.

## Admin (role `admin` only, otherwise `403 forbidden`)

| Method and path | Answer |
|---|---|
| `GET /api/admin/stats` | see below |
| `GET /api/admin/users?q=&status=&role=&sort=&limit=&offset=` | `{ users: [AdminUser], total }`. `status`: `active` or `blocked`; `role`: `user` or `admin`; `sort`: `newest` (default), `oldest`, `name`, `seen`, `followers` |
| `PATCH /api/admin/users/:id` | `{ status?, role? }` gives `{ user: AdminUser }`. 400 `self_action` for yourself; 409 `last_admin`. Blocking ends that user's sessions and sockets |
| `POST /api/admin/users/:id/password` | `{ password }` gives `204`: sets a new password and ends their sessions |
| `DELETE /api/admin/users/:id` | `204`. 400 `self_action`; 409 `last_admin` |
| `GET /api/admin/log?limit=` | `{ entries: [{ id, at, admin: { id, username }, action, target: { id, username } \| null, details }] }` newest first. Every admin change above is logged |

```jsonc
// AdminUser
{ "id": 2, "username": "aziz", "displayName": "Aziz", "photo": null, "role": "user", "status": "active",
  "createdAt": "…", "lastSeenAt": "…" /* or null */, "followers": 3, "following": 1, "messagesSent": 12 }

// GET /api/admin/stats
{ "generatedAt": "…",
  "totals": { "users": 10, "admins": 1, "blocked": 0, "newToday": 1, "new7d": 4, "active24h": 3, "active7d": 6,
              "online": 1, "follows": 14, "messages": 120, "messagesToday": 9,
              "likes": 55, "saved": 80, "boards": 12, "comments": 7 },   // the last four add up the users' synced state
  "registrationsByDay": [{ "date": "2026-12-01", "count": 2 }],  // last 30 days, every day present, oldest first
  "messagesByDay": [{ "date": "2026-12-01", "count": 9 }],       // same
  "topUsers": [{ "id": 2, "username": "aziz", "displayName": "Aziz", "photo": null, "followers": 3 }],  // up to 5
  // more statistics (added later)
  "topLiked": [{ "id": "1600210492486", "count": 4 }],   // picture ids by number of people who liked them, up to 30
  "topSaved": [{ "id": "1600210492486", "count": 2 }],   // the same for saves
  "engagedUsers": 5,                                      // people with at least one like, save, board or comment
  "providers": { "password": 8, "google": 2 },
  "messagesByHour": [{ "hour": 0, "count": 3 } /* ... 24 entries, UTC hours */ ],
  "system": { "uptimeSeconds": 3600, "dbBytes": 245760 /* or null */, "node": "v24.0.0" } }
```

Admins never get to read other people's messages: the API has no such endpoint on purpose.

## First administrator

There is no default account. `npm run admin:create -- <username> <password>` creates an admin or promotes an
existing user (and sets the password). Alternatively the server creates one on start when both `ADMIN_USERNAME`
and `ADMIN_PASSWORD` are set and no admin exists. Registration never produces an admin.

## Google sign-in (added later)

Optional: it only exists when the server has `GOOGLE_CLIENT_ID` (an OAuth "Web application" client id from Google Cloud
Console). `npm run server` reads an optional `stylehub/.env` file (`node --env-file-if-exists=.env`). Without a client id
nothing about Google shows up in the web app.

| Method and path | Answer |
|---|---|
| `GET /api/auth/config` | public: `{ googleClientId: string \| null }` |
| `POST /api/auth/google` | body `{ credential }` (the ID token from Google Identity Services) gives `{ user: Self, created: boolean }` and sets the session cookie. Errors: `404 google_unavailable` when not configured, `401 google_invalid` for a token that does not verify, `403 blocked`, `400 validation` |

- The server verifies the token itself with `node:crypto` (no new dependency): RS256 signature against Google's keys
  from `https://www.googleapis.com/oauth2/v3/certs` (cached by Cache-Control, refetched once for an unknown `kid`),
  `iss` is `https://accounts.google.com` or `accounts.google.com`, `aud` equals `GOOGLE_CLIENT_ID`, `exp` in the future,
  `iat` not in the future (60 s of clock skew allowed), `email_verified` is true, `sub` present. A key fetcher can be
  injected so tests run without the network.
- Accounts: looked up by Google `sub`; unknown `sub` creates an account: username derived from the e-mail's local part
  (`[a-z0-9._]`, at least 3 characters, unique by adding digits), display name from the token's `name`, no photo from
  Google (only data URLs are allowed as photos), role `user`. E-mail and `sub` are stored but **never** returned by any
  API (not in Self, Public or AdminUser).
- Schema (new migration): `users.email` and `users.google_sub` (unique, nullable), `users.password_hash` may be null.
- Self gets two more fields: `hasPassword: boolean` and `provider: "password" | "google"`; AdminUser gets `provider`.
- An account without a password cannot log in with a password (same `invalid_credentials` answer). It may set one:
  `PUT /api/me/password` with `{ next }` only (no `current`) when `hasPassword` is false. `DELETE /api/me` for such an
  account takes `{ confirm: "<its username>" }` instead of `{ password }`.
- Headers: when Google is configured the CSP also allows `https://accounts.google.com/gsi/client` for scripts,
  `https://accounts.google.com/gsi/` for connect and frames, and `https://accounts.google.com/gsi/style` for styles;
  `Cross-Origin-Opener-Policy` becomes `same-origin-allow-popups` (Google's sign-in popup needs it).
- Same rate limits as login apply to `POST /api/auth/google`.
