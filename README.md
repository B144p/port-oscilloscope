# OSCILLOSCOPE

A developer portfolio built as a CRT oscilloscope / control-panel instrument instead of a typical portfolio page. Navigation is framed as numbered "channels," content renders inside bezeled monitor units, and the whole thing runs on scanlines, a boot sequence, and a hidden terminal — inspired by the instrument-panel aesthetic of Warhammer 40,000 UIs. The interface is still evolving.

## Features

- **Channel navigation** — HOME, ABOUT, STATISTICS, PROJECTS, CONTACT, each addressed like a tuned channel rather than a route
- **Boot sequence** — a real loading state that paces itself against the actual data prefetch, so every channel switch after boot hits warm cache
- **Statistics readout** — coding stats rendered as a language radar, a gauge row, and an OS usage donut chart
- **CRT chassis** — scanline overlay, monitor bezel/tick styling, and a responsive phone shell for small screens
- **Hidden terminal** — press `` ` `` / `~` to drop into a lore-flavored subshell easter egg
- **Live data** — content (about me, education, experience, projects, contact, statistics) is fetched from a companion backend API rather than hardcoded

## Tech stack

- [Next.js](https://nextjs.org) (App Router) + React 19 + TypeScript
- Tailwind CSS v4
- [Base UI](https://base-ui.com) + [shadcn](https://ui.shadcn.com) primitives
- [TanStack Query](https://tanstack.com/query) for data fetching/caching
- [Recharts](https://recharts.org) for the statistics charts
- [Phosphor Icons](https://phosphoricons.com)

## Getting started

This app reads its content from a separate backend API — it renders nothing meaningful on its own.

1. Install dependencies:

   ```bash
   pnpm install
   ```

2. Copy the env file and point it at your API:

   ```bash
   cp .env.example .env.local
   ```

   ```
   API_URL=http://localhost:3000
   PROXY_SHARED_SECRET=
   ```

   `API_URL` is required and server-only (startup fails without it); it's
   what `lib/backend.ts` and the `app/api/graphql` route handler actually call — the browser never talks to the backend
   directly. `PROXY_SHARED_SECRET` must match the backend's, so that
   `app/api/graphql` can forward the visitor's real IP for accurate view
   counting; leave both secrets unset in development if the backend's
   `PROXY_SHARED_SECRET` is also unset.

   The visitor IP comes from `X-Forwarded-For`, which is only trusted on
   Vercel (it overwrites the header at its edge) or when
   `TRUST_FORWARDED_FOR=true` is set behind another proxy that sets it.
   Served directly, a visitor could spoof the header, so it's ignored.

3. Run the dev server (port-server also defaults to 3000, so pick another port):

   ```bash
   pnpm dev -p 3100
   ```

   Open [http://localhost:3100](http://localhost:3100).

### GraphQL types

Data comes from port-server's GraphQL API. Operation types are generated
from port-server's committed schema (`../port-server/src/schema.gql`, so
both repos must sit side by side) into `lib/graphql/generated/`, which is
committed so builds never need port-server. After a schema change, or after
editing a `features/*/*.graphql.ts` document:

```bash
pnpm codegen
```

and commit the regenerated files with the change.

`pnpm codegen` also writes `lib/graphql/generated/operations.ts`: one
hash-only constant per operation (`ProjectsOperation`, …). Client code
fetches with these and must not import a `*.graphql.ts` document, because
that puts the query text in the browser bundle. Only server code (the
Boot prefetch, the BFF route) reads the text, by hash, from
`persisted-documents.json`.

### Tests

```bash
pnpm test
```

runs the scope diagram parser and layout tests (`lib/**/*.test.ts`).

## Project structure

```
app/                      # routes (home, about, statistics, projects, contact)
components/shell/         # app chassis: header, left nav, right panel, log strip
components/sections/      # per-channel content, incl. statistics/ (charts)
components/monitor.tsx    # shared bezeled "monitor" chassis used across the shell
components/boot-sequence.tsx
components/scanlines.tsx
components/easter-egg/    # hidden terminal (`~` to toggle)
app/api/graphql/          # BFF route: forwards only operations this app ships (persisted hashes)
features/*/*.graphql.ts   # GraphQL fragment + query per section (input to `pnpm codegen`; server-only imports)
features/*/client/        # React Query hooks — fetch via this app's /api/graphql, never the backend
features/boot/            # one Boot query that prefetches every section during SSR
lib/graphql/              # generated types + hash-only operations, client fetchSection helper
lib/scope/                # ```scope diagram parser and layout (project MARKDOWN sections)
lib/backend.ts             # the only file that reads API_URL / PROXY_SHARED_SECRET
lib/query-client.ts        # React Query client (server: fresh per request, browser: singleton)
lib/site-config.ts         # channel list, hero handle/role, build metadata
```
