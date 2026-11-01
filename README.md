# ScanBridge frontend

Facility portal, reader workstation, verifier console and public site for
**ScanBridge**, an open network that gets medical scans and tracings read by
verified specialists anywhere in the world, with escrow and instant payouts on
Stellar.

| Repo                                                                           | What it holds                                    |
| ------------------------------------------------------------------------------ | ------------------------------------------------ |
| [scanbridge-contracts](https://github.com/ProbuilderLabs/scanbridge-contracts) | Registry and case escrow contracts (Soroban)     |
| [scanbridge-backend](https://github.com/ProbuilderLabs/scanbridge-backend)     | API, agents, indexer                             |
| **scanbridge-frontend** (this repo)                                            | Facility portal, reader workstation, public site |

## Status

Milestone 0: Next.js app with the public landing page and placeholder routes for
each portal, CI, tests and security headers.

## Routes

| Route       | Who                                               | Milestone |
| ----------- | ------------------------------------------------- | --------- |
| `/`         | Everyone                                          | 0         |
| `/facility` | Radiographers, facility admins, doctors of record | 2         |
| `/reader`   | Verified specialists                              | 2         |
| `/verify`   | Credential verifiers                              | 3         |

## Quick start

Requirements: Node 24 or newer (CI uses `.nvmrc`), pnpm 10.

```bash
pnpm install
cp .env.example .env.local
pnpm dev        # http://localhost:3000
```

The backend API is optional for now; it becomes required in milestone 2.

## Checks

```bash
pnpm ci:check   # Biome lint and format
pnpm typecheck  # route types + TypeScript
pnpm test       # Vitest + Testing Library
pnpm build      # production build
```

## Stack

Next.js 16 (App Router), React 19, Tailwind CSS 4, zod, Vitest. Coming next:
Smart Account Kit for passkey wallets, Stellar Wallets Kit, Cornerstone3D for
DICOM viewing, dcmjs and tesseract.js for in browser deidentification.

## License

[Apache 2.0](LICENSE)
