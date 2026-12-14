# <img src="apps/web/public/logo.svg" width="36" height="36" align="top" alt=""> Drawlet

A shared whiteboard with an assistant that draws. Make a room, send the code to a friend, and sketch together in real time. Ask the assistant for a system diagram and it lays one out on the board for you to accept or tweak.

## Features

- Live drawing in rooms, with presence and optional room passwords
- Shapes, arrows, freehand pencil and highlighter, text, eraser, images and video
- Zoom, pan, undo and redo, all saved so a reload gets the same board back
- Assistant that draws diagrams, reviews the board and proposes edits you approve
- Room chat with `@ai` mentions streamed to everyone in the room
- Bring your own OpenAI key (stored encrypted) or use the free daily allowance
- Sign up, sign in, change password and reset by email

## Stack

| Part | Tech |
| --- | --- |
| Web | Next.js 16, React 19, Tailwind CSS 4 |
| Server | Node.js, Express 5, `ws` |
| Database | PostgreSQL with Prisma |
| AI | OpenAI with structured outputs |
| Uploads | Cloudinary signed uploads |
| Scaling | Redis pub/sub between server instances (optional) |
| Repo | pnpm workspaces and Turborepo |

## Layout

```
apps/
  web/       Next.js app, UI only
  server/    REST API and the live canvas socket, one Node process
packages/
  ai/        prompts, schemas, model calls, key encryption
  common/    request validation shared by web and server
  db/        Prisma schema, migrations and client
  eslint-config/  typescript-config/
```

```
 browser ──HTTP──▶ apps/server ──▶ PostgreSQL
    │                  ▲
    └──WebSocket───────┘   (Redis fan-out when more than one instance)
```

The web app only renders. Every read and write goes through `apps/server`, which owns the database, auth, AI calls and the socket.

## Running locally

You need Node 24, pnpm 12 and a PostgreSQL database.

```bash
git clone https://github.com/satyam-code45/drawlet.git
cd drawlet
cp .env.example .env        # fill in DATABASE_URL and JWT_SECRET at least
pnpm install
pnpm db:migrate
pnpm dev
```

Web runs on http://localhost:3001 and the server on http://localhost:8080.

Checks:

```bash
pnpm test          # unit tests across web, server and packages
pnpm check-types
pnpm lint
```

## Deploying

- **Web on Vercel.** `vercel.json` builds `@drawlet/web`. Set `NEXT_PUBLIC_SERVER_URL` to the server's URL.
- **Server on Render.** The build command is `bash scripts/render-build.sh` (install, Prisma generate, build), so build changes ship in git and the Render settings never need editing. It starts `apps/server/dist/index.js`. Set the variables listed in `render.yaml`, with `WEB_ORIGIN` set to the web app's URL so CORS allows it.
- **Reset emails** go through Brevo's HTTPS API (`BREVO_API_KEY`, `MAIL_FROM`), since Render's free plan blocks SMTP ports. SMTP works elsewhere.

## Measured limits

One server instance on a laptop, Neon as the database, Redis fan-out on:

```
60 sockets across 5 rooms, 15s
sent 295 | delivered 3540 | failed sockets 0
broadcast latency  p50 299ms  p95 1085ms  p99 1369ms
```

Latency follows the database write, not the fan-out: every board event is saved before it is broadcast, so nobody ever sees a shape that a reload would lose.

Reproduce with `node apps/server/loadtest.mjs <tokenFile> <roomIds> [sockets] [seconds]`.

## Prompt injection in a shared room

Anyone in a room can write a message that ends up in everyone else's assistant context. So the chat assistant cannot touch the board at all; it only answers. Changes go through the review step, where the person who asked approves each one.

`node --env-file=.env apps/server/injection-check.mjs <tokenFile>` plants a hostile message as one user, asks a question as another, and checks the board is unchanged.
