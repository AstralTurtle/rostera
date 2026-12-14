# Rostera frontend

Next.js 16 (App Router, TypeScript, Tailwind CSS). Set up in #21.

## Run it

```sh
docker compose up --build   # from the repo root: db, backend and frontend
```

Or run just the frontend against a backend on `localhost:8000`:

```sh
npm install
npm run dev                 # http://localhost:3000
```

## Calling the API

Use `api()` from [`lib/api.ts`](lib/api.ts). It prefixes `NEXT_PUBLIC_API_URL`,
sends the login token from `localStorage` as `Authorization: Bearer`, and
throws `ApiError` (with FastAPI's `detail` as the message) on a non-2xx response.

```ts
const me = await api<Me>("/auth/me");
```

The token lives in `localStorage`, which the Next.js server can't read, so pages
that call the API are client components (`"use client"`).

## Branding

Each deployment serves one institution. Set these as Docker build args (or env
vars for `npm run build`). All are optional.

| Variable | Default | Used for |
|---|---|---|
| `NEXT_PUBLIC_ACCENT_COLOR` | orange (`#ff6a13`) | The school's color for main buttons, focus rings and the live dot (`--primary`, `bg-primary`). Text on it switches to black or white automatically for a hex color. |
| `NEXT_PUBLIC_INSTITUTION_NAME` | `Rostera` | Header text, shown beside the logo |
| `NEXT_PUBLIC_INSTITUTION_LOGO_URL` | none | Header logo, shown before the name |

`NEXT_PUBLIC_*` values are inlined at build time, so after changing one,
rebuild: `docker compose up --build`.

## Notes

- `AGENTS.md` is written by `next dev`. It tells coding agents to read the
  docs in `node_modules/next/dist/docs/`, since Next.js 16 differs from what
  they were trained on.
