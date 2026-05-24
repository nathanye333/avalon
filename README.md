# Avalon

Server-authoritative multiplayer implementation of *The Resistance: Avalon*.

## Stack

- **Frontend**: React 18 + TypeScript + Tailwind CSS + Vite + Zustand
- **Backend**: Node.js + Express + Socket.IO
- **Database**: Prisma + SQLite
- **Monorepo**: npm workspaces

## Layout

```
packages/
  shared/   # contract types: events, roles, rules
  server/   # Express + Socket.IO + game engine + Prisma
  web/      # React client
```

## Setup

```bash
npm install
npm run build:shared
npm run prisma:migrate -- --name init
```

## Development

In two terminals (or use `npm run dev` to run both via concurrently):

```bash
npm run dev:server    # http://localhost:4000
npm run dev:web       # http://localhost:5173
```

The web client connects to the server on port `4000` by default in split dev mode.
Override with `VITE_SERVER_URL` if needed.

## Host from your PC (friends on the internet)

**One command** — builds the app, starts a single server (web + game API on port 4000),
and prints a **public HTTPS link** via a Cloudflare quick tunnel:

```bash
npm run host:tunnel
```

Share the `https://….trycloudflare.com` link with friends. Keep the terminal open
while you play. You can open the same link on your machine to host.

**LAN only** (same Wi‑Fi, no tunnel):

```bash
npm run host
```

Then share `http://<your-LAN-IP>:4000` (find your IP with `ipconfig` on Windows or
`ip addr` on Linux).

### How it works

- `SERVE_WEB=1` serves the built React app and Socket.IO from **one port**, so you
  only tunnel **one** URL — no `VITE_SERVER_URL` or CORS setup required.
- The browser connects to Socket.IO on the same origin as the page automatically.

### Manual tunnel

If you prefer ngrok or already run `npm run host`:

```bash
cloudflared tunnel --url http://127.0.0.1:4000
# or: npx ngrok http 4000
```

## Roles supported

Configurable per room: Merlin, Percival, Mordred, Morgana, Oberon, Assassin,
plus generic Loyal Servants of Arthur and Minions of Mordred.

## Player counts

5–10 players. Mission sizes follow the standard Avalon table; mission 4 with
7+ players requires two fail cards.

## Testing

```bash
npm test
```

The engine has unit tests covering full playthroughs across every supported
player count and the major branches (vote-track exhaustion, assassin hit/miss,
Oberon visibility, Mordred hidden from Merlin).
