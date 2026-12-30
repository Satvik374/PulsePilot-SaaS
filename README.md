# PulsePilot SaaS

A small content planner for creators and small brands. Plan a post, set its platform and date, and move it from Draft to Scheduled to Published. A dashboard counts each status at a glance.

One Node.js app: Express API, JWT sign-in, a local JSON file for storage, and a static frontend. No database server and no build step.

## Features

- Sign up and sign in with email and password (bcrypt hashes, JWT valid for 7 days)
- Create, edit and delete your own posts
- Each post has a title, platform, schedule date and status (`Draft`, `Scheduled`, `Published`)
- Analytics summary with totals per status, scoped to the signed-in user
- Static frontend served from `public/`
- Local JSON file (`db.json`) as the store, made on first start

## Quick start

```bash
npm install
cp .env.example .env     # then set a long random JWT_SECRET in .env
npm start                # open http://localhost:3000
```

| Variable | Default | What it does |
| --- | --- | --- |
| `JWT_SECRET` | *(required, 32+ chars)* | Signs login tokens. The server refuses to start with a missing, known or short secret. Generate one with `openssl rand -hex 32`. Local-only dev may set `ALLOW_INSECURE_DEV_SECRET=true` (never in production). |
| `PORT` | `3000` | Port the server listens on. |

## API

All routes return JSON. Routes marked **auth** need the header `Authorization: Bearer <token>`, using the token that signup or login returns.

| Method | Path | Auth | What it does |
| --- | --- | --- | --- |
| `POST` | `/api/auth/signup` | no | Body `{ name, email, password }`. Makes a user and returns `{ token, user }`. `409` if the email is taken. |
| `POST` | `/api/auth/login` | no | Body `{ email, password }`. Returns `{ token, user }`. |
| `GET` | `/api/posts` | yes | Your posts, newest first. |
| `POST` | `/api/posts` | yes | Body `{ title, platform, scheduleDate?, status? }`. `title` and `platform` are required. Status defaults to `Draft`. Returns `201` with the post. |
| `PATCH` | `/api/posts/:id` | yes | Changes any of `title`, `platform`, `scheduleDate`, `status` on your own post. |
| `DELETE` | `/api/posts/:id` | yes | Deletes your own post. Returns `204`. |
| `GET` | `/api/analytics` | yes | Counts `{ total, draft, scheduled, published }` for your posts. |

## Layout

```text
server.js         backend: auth, posts, analytics, static files
public/           frontend (HTML, CSS, JS) served at /
db.json           made on first start; holds users and posts
.env.example      the two variables you can set
package.json      dependencies and the start script
```

## Tech

- Node.js and Express 4
- `jsonwebtoken` and `bcryptjs` for sign-in
- `lowdb` with a JSON file for storage
- `nanoid` for ids, `cors` for cross-origin access, `dotenv` for `.env`

## Limits

- `db.json` is a local file with no locking. That fits a demo or one small server; a real deploy should use a database.
- Tokens last 7 days. There is no refresh or logout route, so sign out by dropping the token on the client.
- No email check, password reset or rate limit yet.
- Statuses are plain strings. The UI offers `Draft`, `Scheduled` and `Published`.
- Do not commit `.env` or `db.json`.

## License

MIT.

## Security notes

- Login/signup are rate-limited (20 attempts / 15 min per IP); passwords need 8+ characters.
- CORS is same-origin only unless `CORS_ORIGINS` lists explicit origins.
- Post `status` must be `Draft`, `Scheduled` or `Published`; request bodies are size-capped.
