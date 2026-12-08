# ScanBridge frontend

[![CI](https://github.com/ProbuilderLabs/scanbridge-frontend/actions/workflows/ci.yml/badge.svg)](https://github.com/ProbuilderLabs/scanbridge-frontend/actions/workflows/ci.yml)
[![Live demo](https://img.shields.io/badge/demo-live-0F766E.svg)](https://scanbridge-frontend.vercel.app)
[![License: Apache 2.0](https://img.shields.io/badge/license-Apache%202.0-blue.svg)](LICENSE)
[![Stellar testnet](https://img.shields.io/badge/Stellar-testnet-7D00FF.svg)](https://github.com/ProbuilderLabs/scanbridge-contracts#deployments)
[![Next.js 16](https://img.shields.io/badge/Next.js-16-000000.svg)](https://nextjs.org)
[![React 19](https://img.shields.io/badge/React-19-61DAFB.svg)](https://react.dev)

Facility portal, reader workstation and public site for **ScanBridge**, an
open network that gets medical scans and tracings read by verified
specialists anywhere in the world, with escrow and instant USDC payouts on
Stellar.

**Live demo:** [scanbridge-frontend.vercel.app](https://scanbridge-frontend.vercel.app)
on Stellar testnet, backed by the API at
[scanbridge-api.onrender.com](https://scanbridge-api.onrender.com/readyz).

| Repo                                                                           | What it holds                                    |
| ------------------------------------------------------------------------------ | ------------------------------------------------ |
| [scanbridge-contracts](https://github.com/ProbuilderLabs/scanbridge-contracts) | Registry and case escrow contracts (Soroban)     |
| [scanbridge-backend](https://github.com/ProbuilderLabs/scanbridge-backend)     | API, indexer and the agents that run the network |
| **scanbridge-frontend** (this repo)                                            | Facility portal, reader workstation, public site |

## Contents

- [Why ScanBridge](#why-scanbridge)
- [Who it is for](#who-it-is-for)
- [Features](#features)
- [How it works](#how-it-works)
- [Routes](#routes)
- [Patient privacy](#patient-privacy)
- [Tech stack](#tech-stack)
- [Repository layout](#repository-layout)
- [Getting started](#getting-started)
- [Configuration](#configuration)
- [Testing](#testing)
- [Documentation](#documentation)
- [Roadmap](#roadmap)
- [Contributing](#contributing)
- [Security](#security)
- [License](#license)

## Why ScanBridge

Hospitals and diagnostic centres across Nigeria and the rest of Africa now
own X-ray, ECG and ultrasound machines, but the specialists who read the
results are scarce, and many have moved abroad. A chest X-ray can wait days
for a report while the patient waits too. Thousands of radiologists and
cardiologists abroad could read it in minutes, but a facility has no way to
know who is qualified, no guarantee the work gets done, and no cheap way to
pay a few dollars across a border.

ScanBridge connects the two, and this repo is where people do it:

- A radiographer sends a scan from a desk or a phone, often on a weak
  connection. Patient details are removed in the browser before anything
  leaves the device, and the fee goes into escrow from the facility's own
  wallet.
- A verified specialist anywhere sees the offer, reads the study in the
  browser, signs a structured report and is paid in USDC seconds after it is
  accepted.
- The facility gets the signed report, checked against the hash on the
  contract, and a refund if nobody reads it in time.

## Who it is for

| User                         | What they do here                                                                     |
| ---------------------------- | ------------------------------------------------------------------------------------- |
| Radiographers and facilities | Send a scan for a specialist read, fund it in USDC, follow it, read the signed report |
| Specialists (readers)        | Take offered cases, read the study, sign a structured report, get paid                |
| Credential verifiers         | Review licences and verify specialists (milestone 3)                                  |
| Everyone                     | See how the network works and its live figures                                        |

## Features

**Facility portal**

- New case: patient details are removed in the browser, the facility paints
  over names on photos, and the case is funded with `open_case` signed in its
  own wallet. A failed step retries without uploading or paying twice.
- Phone upload: one step per screen, a camera button, pinch to zoom while
  covering names, and Albedo for signing. Files go over resumable uploads, so
  a dropped signal or a closed tab carries on from the last chunk.
- Cases list with escrow totals, filters and live deadlines, and a page per
  case with its money and contract history.
- The signed report, checked against the hash on the contract before it is
  shown.
- Critical findings shown above every facility page until someone confirms
  they acted.

**Reader workstation**

- Queue of live offers with the facility's clinical question, claiming in
  the reader's wallet, cases in progress and an availability switch.
- Study viewer: uncompressed DICOM drawn in the browser with window and
  level, zoom, pan and invert; photos and PDFs open too.
- Measurements: length, angle and ECG calipers (ms with heart rate, and mV).
  Millimetres come from the file's pixel spacing; for a phone photo the
  reader sets the scale by drawing across a known length, such as five large
  ECG boxes. Measurements stay on the device per image, and a click adds one
  to a finding in the report.
- Structured report templates. Drafts stay on the device, and signing puts
  the report hash onchain with `submit_report`.
- Earnings: wallet USDC balance, paid this month, the share still in review,
  and every payout with a link to its transaction. A wallet without a USDC
  trustline is flagged, since payouts to it would fail.

**Everyone**

- Sign in with Freighter or Albedo by signing a one time SEP-10 challenge.
- Sign up: a new wallet registers itself as a facility or a specialist with
  one registry signature. Only a hash of the profile goes onchain; the API
  checks the profile against it. On the testnet demo the API approves new
  records straight away, then the page offers the USDC trustline, the faucet
  and, for specialists, going available.
- Public landing page with live network figures.

## How it works

```mermaid
flowchart LR
  U[Facility or reader] --> FE[scanbridge-frontend]
  FE -->|sign in, uploads, reports, reads| API[scanbridge-backend API]
  FE -->|transactions signed in the user's wallet| W[Freighter or Albedo]
  W --> RPC[Stellar RPC]
  FE -->|simulated reads: balances, cases| RPC
  RPC --- C[registry and cases contracts]
```

The app never holds keys or funds. Every contract call (`register_facility`,
`register_reader`, `open_case`, `claim`, `submit_report`, `accept`,
`set_availability`) is built in the browser,
simulated, then signed and sent by the user's own wallet. The API serves
sealed files and fast reads; the contracts decide everything about money.
[ARCHITECTURE.md](ARCHITECTURE.md) explains the design.

## Routes

| Route                  | Who                                      | Status      |
| ---------------------- | ---------------------------------------- | ----------- |
| `/`                    | Everyone                                 | Live        |
| `/sign-in`             | Everyone with a wallet                   | Live        |
| `/register`            | A signed in wallet with no record yet    | Live        |
| `/facility`            | Facilities: cases list                   | Live        |
| `/facility/new`        | Facilities: send a new case              | Live        |
| `/facility/cases/[id]` | Facilities: one case and its report      | Live        |
| `/reader`              | Verified specialists: queue              | Live        |
| `/reader/cases/[id]`   | The reader holding the case: workstation | Live        |
| `/reader/earnings`     | Verified specialists                     | Live        |
| `/verify`              | Credential verifiers                     | Milestone 3 |

## Patient privacy

Nothing that identifies a patient leaves the browser.

- **DICOM**: identifying attributes from the DICOM PS3.15 basic profile
  (name, IDs, birth date, addresses, physicians, institution) and private
  vendor text are overwritten in place before upload, keeping the file
  valid. Sex, age and study date stay. Big endian, deflated or truncated
  files are refused rather than sent half cleaned.
- **Photos** of films and strips are drawn again on a canvas, which drops
  Exif, XMP and PNG text, and the facility paints over names before sending.
- **PDFs**, and DICOM that says text is burned into the pixels, need the
  facility to confirm they are clean, because they cannot be painted over
  here.
- The clinical question and the report are sealed by the API with the
  study's own key. Report drafts stay on the reader's device and are removed
  once signed or after two weeks.

## Tech stack

| Area      | Choice                                                             |
| --------- | ------------------------------------------------------------------ |
| Framework | Next.js 16 (App Router), React 19                                  |
| Styling   | Tailwind CSS 4 with a small set of shared components               |
| Data      | TanStack Query 5, zod 4 schemas for every API response             |
| Stellar   | `@stellar/stellar-sdk` 17, Freighter API, Albedo                   |
| Imaging   | Our own DICOM reader, deidentifier and viewer, no extra dependency |
| Tooling   | pnpm 10, TypeScript 7, Biome 2, Vitest 5 with Testing Library      |

## Repository layout

```
app/                  routes: /, /sign-in, /facility, /reader, /verify
components/
  facility/           cases list, case page, report view, critical alerts
  intake/             new case form, file list, redaction editor
  reader/             queue, workstation, earnings
  viewer/             study viewer: image stage, measurements, file list, PDF and fallback
  report/             structured report editor
  portal/, auth/, site/, ui/   shells, role guard, sign in, landing, shared parts
lib/
  dicom/              DICOM Part 10 reader shared by deidentification and viewing
  intake/             deidentification, image cleaning, upload preparation
  viewer/             rasters, window and level, zoom and pan, measurements, file loading
  report/             templates, canonical hash, drafts on the device
  chain/              contract calls signed in the user's wallet, balance reads
  wallet/             Freighter and Albedo adapters
  auth/               SEP-10 sign in and the session on the device
  api/                typed API client and response schemas
```

## Getting started

### Prerequisites

- Node 24 or newer (CI uses `.nvmrc`) and pnpm 10
- The [backend](https://github.com/ProbuilderLabs/scanbridge-backend) API
  running, for the portals
- Freighter or Albedo with a testnet account, to sign in

### Run locally

```bash
pnpm install
cp .env.example .env.local
pnpm dev        # http://localhost:3000
```

The public site works on its own. The portals need the API on
`NEXT_PUBLIC_API_URL`, and the account you sign in with must be registered
and verified in the registry (the contracts repo's `seed-testnet.sh` sets up
demo accounts).

### Deploy on Vercel

Import the repository in Vercel; it finds Next.js and pnpm on its own. Before
the first deploy, set these for Production and Preview:

| Variable                       | Value                                              |
| ------------------------------ | -------------------------------------------------- |
| `NEXT_PUBLIC_API_URL`          | The API's public address, without a trailing slash |
| `NEXT_PUBLIC_STELLAR_NETWORK`  | `testnet`                                          |
| `NEXT_PUBLIC_AUTH_SIGNING_KEY` | Public key of the API's `AUTH_SIGNING_SECRET`      |

These are built into the pages, so redeploy after changing any of them. The API
must list the site's address in `CORS_ORIGINS` and its host in
`AUTH_HOME_DOMAIN`; the backend's
[DEPLOY.md](https://github.com/ProbuilderLabs/scanbridge-backend/blob/main/DEPLOY.md)
covers both sides.

## Configuration

| Variable                           | Purpose                                                                    |
| ---------------------------------- | -------------------------------------------------------------------------- |
| `NEXT_PUBLIC_API_URL`              | Backend API, `http://localhost:8787` by default                            |
| `NEXT_PUBLIC_STELLAR_NETWORK`      | `testnet` (default) or `local`                                             |
| `NEXT_PUBLIC_RPC_URL`              | Stellar RPC; empty uses the network's default                              |
| `NEXT_PUBLIC_CASES_CONTRACT_ID`    | Cases contract; empty on testnet uses the recorded deployment              |
| `NEXT_PUBLIC_REGISTRY_CONTRACT_ID` | Registry contract; same default                                            |
| `NEXT_PUBLIC_TOKEN_CONTRACT_ID`    | USDC contract; empty on testnet uses Circle's testnet USDC                 |
| `NEXT_PUBLIC_AUTH_SIGNING_KEY`     | Public key of the API's challenge signer, so forged challenges are refused |

## Testing

```bash
pnpm ci:check   # Biome lint and format
pnpm typecheck  # route types and TypeScript
pnpm test       # Vitest and Testing Library
pnpm build      # production build
```

CI runs all four on every push and pull request. Tests cover the DICOM
reader and deidentifier, image cleaning, report hashing, the API client,
contract calls, wallets, sign in and every screen's loading, empty and error
states.

## Documentation

| Document                                                                | What it covers                                             |
| ----------------------------------------------------------------------- | ---------------------------------------------------------- |
| [ARCHITECTURE.md](ARCHITECTURE.md)                                      | How the app is built, its trust rules, data flow and state |
| [CONTRIBUTING.md](CONTRIBUTING.md)                                      | Setup and code rules                                       |
| [SECURITY.md](SECURITY.md)                                              | How to report a vulnerability                              |
| [Backend API](https://github.com/ProbuilderLabs/scanbridge-backend#api) | Every endpoint the app calls                               |

## Roadmap

| Milestone | Scope                                                                               | Status                              |
| --------- | ----------------------------------------------------------------------------------- | ----------------------------------- |
| 0         | Design system, landing page, CI                                                     | Done                                |
| 2         | Sign in, facility upload and cases, reader queue, workstation, reports, earnings    | Almost done: measurement tools left |
| 3         | Passkey smart accounts, ECG calipers and template, verifier console, SEP-24 top ups | Next                                |
| 4         | AI preread overlay, disputes in the app, public stats page                          | Planned                             |

Compressed DICOM (JPEG, JPEG 2000) is offered as a file to open elsewhere
until the viewer can decode it.

## Contributing

Contributions are welcome, including through
[Drips Wave](https://www.drips.network/wave). Read
[CONTRIBUTING.md](CONTRIBUTING.md) first; `pnpm ci:check`, `pnpm typecheck`,
`pnpm test` and `pnpm build` must pass before a pull request.

## Security

Please report vulnerabilities privately as described in
[SECURITY.md](SECURITY.md). Everything runs on testnet with test funds; never
upload real patient data.

## License

[Apache 2.0](LICENSE)
