# Contributing

## Setup

1. Node 24 or newer and pnpm 10 (`corepack enable`).
2. `pnpm install`
3. `pnpm ci:check && pnpm typecheck && pnpm test && pnpm build` must pass
   before a pull request.

## Code rules

- Server components by default; add `"use client"` only where interaction needs it.
- Every component with logic gets a Testing Library test.
- Validate env and API responses with zod.
- Accessibility: real buttons and labels, keyboard reachable, visible focus.
- Never put patient data in URLs, logs, analytics or local storage in clear text.
- Values in `lib/modalities.ts` mirror the contracts. Change them only together
  with `scanbridge-contracts`.

## Commits and pull requests

- Conventional Commits: `feat: add upload screen`, `fix: focus ring on buttons`.
- UI changes need a screenshot in the pull request.
- Never commit `.env` files or real patient data.
