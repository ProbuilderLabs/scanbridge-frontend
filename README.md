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

Milestone 2 in progress. Working now:

- Public landing page with live network figures.
- Sign in with a Stellar wallet (Freighter or Albedo) by signing a one time
  challenge (SEP-10). The session stays on the device.
- Facility and reader portals behind a role guard.
- Facility cases list with escrow totals, filters and live deadlines, and a
  page per case with its money and contract history.
- New case: patient details removed in the browser, upload, and funding with
  `open_case` signed in the facility's own wallet.

- Reader queue: live offers with the facility's question, claiming in the
  reader's wallet, cases in progress and the availability switch.

The reader workstation and earnings come next.

## Routes

| Route       | Who                                               | Milestone |
| ----------- | ------------------------------------------------- | --------- |
| `/`         | Everyone                                          | 0         |
| `/sign-in`  | Everyone with a wallet                            | 2         |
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

The portals need the backend API running (see scanbridge-backend). On testnet
the RPC URL and cases contract default to the recorded deployment; set
`NEXT_PUBLIC_RPC_URL`, `NEXT_PUBLIC_CASES_CONTRACT_ID` and
`NEXT_PUBLIC_REGISTRY_CONTRACT_ID` to point elsewhere.

## Patient privacy

Nothing that identifies a patient leaves the browser.

- DICOM: identifying attributes from the DICOM PS3.15 basic profile (name,
  IDs, birth date, addresses, physicians, institution) and private vendor
  text are overwritten in place before upload, keeping the file valid. Sex,
  age and study date stay. Big endian, deflated or truncated files are
  refused rather than sent half cleaned.
- Photos of films and strips are drawn again on a canvas, which drops Exif,
  XMP and PNG text, and the facility paints over names before sending.
- PDFs, and DICOM that says text is burned into the pixels, need the facility
  to confirm they are clean, because they cannot be painted over here.
- The clinical question is sealed by the API with the study's own key.

## Checks

```bash
pnpm ci:check   # Biome lint and format
pnpm typecheck  # route types + TypeScript
pnpm test       # Vitest + Testing Library
pnpm build      # production build
```

## Stack

Next.js 16 (App Router), React 19, Tailwind CSS 4, TanStack Query, zod,
Vitest, Stellar SDK, Freighter API and Albedo. Deidentification is our own
code with no extra dependency. Coming next: Smart Account Kit for passkey
wallets and Cornerstone3D for DICOM viewing in the reader workstation.

## License

[Apache 2.0](LICENSE)
