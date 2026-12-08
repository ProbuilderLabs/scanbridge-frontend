# Architecture

How the ScanBridge frontend is put together: what runs in the browser, how
it talks to the API and the chain, how patient data is kept out of both, and
how it fails. The API is described in the
[backend architecture](https://github.com/ProbuilderLabs/scanbridge-backend/blob/main/ARCHITECTURE.md)
and the money rules in the
[contracts architecture](https://github.com/ProbuilderLabs/scanbridge-contracts/blob/main/ARCHITECTURE.md).

## Contents

- [System overview](#system-overview)
- [Principles](#principles)
- [App structure](#app-structure)
- [Signing in](#signing-in)
- [Contract calls](#contract-calls)
- [Sending a case](#sending-a-case)
- [Deidentification](#deidentification)
- [Viewer](#viewer)
- [Reports](#reports)
- [Data fetching and state](#data-fetching-and-state)
- [Trust model](#trust-model)
- [Failure handling](#failure-handling)
- [Testing strategy](#testing-strategy)
- [Known limits and next steps](#known-limits-and-next-steps)

## System overview

```mermaid
flowchart LR
  subgraph browser[Browser]
    UI[Next.js app] --> LIB[lib: dicom, intake, viewer, report, chain, auth, api]
    LIB --> LS[(localStorage: session, drafts, last wallet, unfinished case)]
    LIB --> IDB[(IndexedDB: cleaned files until sent)]
  end
  LIB -->|HTTPS, Bearer token| API[scanbridge-backend API]
  LIB -->|build and simulate| RPC[Stellar RPC]
  LIB -->|sign| W[Freighter or Albedo]
  W -->|signed transaction| LIB
  RPC --- C[registry and cases contracts]
```

The app is a client side Next.js app. It has no server of its own that
holds data or keys: pages render in the browser, talk to the backend API for
files, reports and fast reads, and talk to Stellar RPC directly for anything
that moves money or must be checked against the chain.

## Principles

- **Patient identifiers never leave the browser.** Files are cleaned before
  upload; the API and the chain only ever see deidentified content and
  hashes.
- **The user signs every contract call in their own wallet.** The app never
  holds a secret key and never moves funds on anyone's behalf.
- **Check, do not trust.** The report shown to a facility is hashed again in
  the browser and compared with the hash on the contract. Sign in challenges
  can be pinned to the API's signing key.
- **Validate at every edge.** zod checks every API response, stored session
  and draft; a shape the app does not expect is an error, not a guess.
- **Every screen has loading, empty and error states**, and each one is
  tested.

## App structure

| Layer         | Where                          | Responsibility                                                    |
| ------------- | ------------------------------ | ----------------------------------------------------------------- |
| Routes        | `app/`                         | Thin pages that pick a screen and wrap it in the right shell      |
| Screens       | `components/<area>/`           | One screen per route, with its queries, mutations and states      |
| Shared UI     | `components/ui`, `site/`       | Buttons, cards, status badges, layout, landing sections           |
| Portal shell  | `components/portal`            | Navigation per role, and `RequireRole` to keep each portal closed |
| Domain logic  | `lib/`                         | Plain TypeScript with no React, so it is tested on its own        |
| Configuration | `lib/network.ts`, `lib/env.ts` | Network, RPC and contract IDs, with `NEXT_PUBLIC_*` overrides     |

`RequireRole` reads the session and the account's role from `GET /v1/me`.
The API checks the role again on every request, so the guard is for the
user's sake, not for security.

## Signing in

```mermaid
sequenceDiagram
  participant U as User
  participant FE as App
  participant W as Wallet
  participant A as api
  U->>FE: choose Freighter or Albedo
  FE->>W: get the account
  FE->>A: GET /v1/auth?account=G...
  A-->>FE: SEP-10 challenge
  FE->>FE: check account, contents, expiry and the API's key
  FE->>W: sign the challenge
  FE->>A: POST /v1/auth
  A-->>FE: session token and expiry
  FE->>FE: save the session, go to the right portal
```

- `lib/auth/challenge.ts` refuses a challenge that could be submitted
  (sequence other than 0), holds anything but sign in data, is for another
  account, or never expires or already expired. With
  `NEXT_PUBLIC_AUTH_SIGNING_KEY` set it also refuses one that did not come
  from the API's key, so a spoofed API cannot get the user to sign something
  else.
- The session (token, account, expiry) is kept in `localStorage`, checked
  with zod on load, and dropped once it expires or cannot be read.
- Wallets sit behind one `WalletAdapter` interface (`lib/wallet`), so adding
  another wallet means one new adapter. The last wallet used is remembered.

## Contract calls

Every call made for a person goes through `lib/chain/send.ts`:

1. **Prepare**: build the transaction and simulate it through RPC, which
   sets the resources and fee and surfaces contract errors before anything
   is signed.
2. **Sign** in the user's wallet.
3. **Submit** to RPC.
4. **Confirm** by polling until the transaction succeeds or fails.

Each step is reported to the screen, so the user sees where a call is.
Failures come back as one `ChainError` with a kind (`declined`, `contract`,
`no_account`, `failed`, `timeout`, `network`), and each call turns a contract
error number into plain words. The user pays the network fee in XLM.

Reads that do not need a signature (a case, a reader's tier, a USDC balance)
are simulated through RPC without a wallet (`lib/chain/server.ts`,
`balance.ts`, `tiers.ts`).

## Sending a case

```mermaid
sequenceDiagram
  participant F as Facility browser
  participant A as api
  participant W as Wallet
  participant C as cases contract
  F->>F: read files, remove identifiers, paint over names
  F->>F: keep the case and cleaned files on the device
  F->>A: POST, then PATCH /v1/uploads/:id in 2 MiB chunks, per file
  F->>A: POST /v1/studies (upload ids, region, question)
  A-->>F: study id and study hash
  F->>W: sign open_case(study hash, price)
  W->>C: open_case, USDC into escrow
  C-->>F: case id
  F->>A: POST /v1/studies/:id/case
  F->>F: open the case page
```

Before anything is sent, the case and its cleaned files are kept on the
device (`lib/intake/pending.ts`): the record in `localStorage` under
`scanbridge.pending.<account>`, the files in IndexedDB. Every step that lands
is written back to the record: each upload id, each finished file, the study
id and hash, then the case id. If a step fails, or the tab closes, trying
again continues from there: it does not upload the files again or open a
second case. The form locks once sending starts, so the hash that gets paid
for is the hash of what was sent; changing it means discarding the case.

- Files go over tus resumable uploads (`lib/api/uploads.ts`). Each 2 MiB
  chunk is retried with backoff on network or server errors; a reload asks
  the API for the offset and sends only the rest. Uploads the API has
  expired (after 24 hours) are sent again from the kept copy.
- The cleaned files are deleted from the device as soon as the API has made
  the study. The record is removed once the study is linked to its case.
- The cases page shows a kept case. An unpaid one can be continued or
  discarded, which also cancels its uploads. A paid one only needs its study
  linked, which happens on its own.
- When the browser goes offline mid send, the form says so and carries on by
  itself once the connection is back.

### On a phone

Below 640 px the form shows one step per screen (details, files, pay) with
a sticky Back and Next bar. A camera button opens the back camera directly,
and the redaction editor takes pinch to zoom and two finger panning so small
print on a photographed film can be covered. Freighter has no phone browser,
so a phone without a remembered wallet signs with Albedo.

## Deidentification

All of it runs in the browser, in `lib/intake` and `lib/dicom`.

| Input                        | What happens                                                                                                           |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| DICOM                        | Identifying attributes (PS3.15 basic profile) and private vendor text are overwritten in place, keeping the file valid |
| DICOM it cannot safely clean | Big endian, deflated or truncated files are refused                                                                    |
| JPEG, PNG                    | Drawn again on a canvas, which drops Exif, XMP and text chunks; the facility paints over names                         |
| PDF                          | Sent only after the facility confirms it is clean                                                                      |
| Burned in text               | DICOM that declares burned in annotation needs the same confirmation                                                   |

File types are sniffed from their first bytes, not trusted from the name.
The API sniffs again on its side.

## Viewer

- `lib/dicom` parses DICOM Part 10 once, for both deidentification and
  viewing, with no outside dependency.
- `lib/viewer/raster.ts` turns uncompressed pixel data into an image,
  applying rescale, window and level, and invert. `viewport.ts` handles zoom
  and pan.
- Files are fetched from the API with the reader's token
  (`lib/viewer/load.ts`), only while the reader holds the case.
- Photos and PDFs open as they are. Compressed DICOM is offered as a file to
  download until a decoder is added.

## Reports

- Templates per modality live in `lib/report`. The editor checks required
  fields before the reader can sign.
- Drafts are saved on the device per reader and case, so a closed tab or a
  lost connection loses nothing. They hold clinical text, so they are
  removed once signed or after two weeks.
- On signing, the browser builds the report, saves it with
  `PUT /v1/cases/:id/report`, hashes it itself as canonical JSON (sha256)
  and compares that with the hash the API returns. Only if they match does
  it call `submit_report` with the hash.
- The facility's report page hashes the text it received and compares it
  with the hash on the contract before showing it. A mismatch shows an
  error, not the report.
- Critical findings appear in a banner on every facility page
  (`CriticalAlerts`) until the facility confirms it acted.

## Data fetching and state

- TanStack Query holds all server state. Query keys live in
  `lib/api/keys.ts`; the default stale time is 15 seconds.
- Screens that change on their own refresh on a timer: the reader's offers,
  the facility's cases, an open case every 30 seconds (stopping once it is
  closed), and earnings.
- After a contract call the related queries are invalidated, so the screen
  shows the new state once the indexer has it.
- `lib/api/http.ts` adds the token and parses every response with its zod
  schema. A 401 on `GET /v1/me` signs the user out.
- There is no global store. The only state kept on the device is the
  session, report drafts, the last wallet used and an unfinished case.

## Trust model

| If this goes wrong              | Worst case                                        | Limit                                                                                                                                     |
| ------------------------------- | ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| The API is compromised          | Wrong reads shown; a report swapped               | The report hash is checked against the chain; money moves only onchain with the user's signature                                          |
| A forged sign in challenge      | The user is asked to sign something else          | Pinning `NEXT_PUBLIC_AUTH_SIGNING_KEY` refuses it                                                                                         |
| A stolen session token          | Someone reads that user's cases for up to 8 hours | Roles are checked onchain per request; the token cannot sign transactions                                                                 |
| Deidentification misses a field | Patient data reaches the API                      | Tested against the PS3.15 profile; unknown encodings are refused, not passed                                                              |
| A shared device                 | Drafts or the session seen by the next user       | Drafts expire after two weeks; signing out clears the session; kept files are deidentified copies, kept per account and deleted once sent |
| RPC lies                        | Wrong balance or status shown                     | Transactions are still checked by the network; the wallet shows what it signs                                                             |

## Failure handling

| Situation                             | Behaviour                                                                    |
| ------------------------------------- | ---------------------------------------------------------------------------- |
| User declines in the wallet           | The step stops with "declined"; nothing was sent                             |
| Contract rejects a call in simulation | The contract error is shown in words; nothing was signed                     |
| Account not funded                    | Shown as `no_account`, asking the user to fund it with XLM first             |
| Transaction does not confirm in time  | Shown as a timeout with the transaction hash, so the user can check it       |
| Upload, payment or link fails midway  | Retry continues from the last step that landed, after a reload too           |
| Connection drops during an upload     | Chunks retry with backoff; once back online the send carries on by itself    |
| API down                              | Each screen shows its error state with a retry; the landing page still loads |
| Session expired                       | The user is sent to sign in and back to where they were                      |
| Reader wallet has no USDC trustline   | The earnings screen warns before a payout would fail                         |

## Testing strategy

| Layer        | What it covers                                                                                |
| ------------ | --------------------------------------------------------------------------------------------- |
| Domain logic | DICOM parsing and cleaning, image cleaning, rasters, report hashing, drafts, challenge checks |
| API client   | Every endpoint against its schema, error and 401 handling                                     |
| Chain        | Each contract call with a fake RPC and wallet, every failure kind                             |
| Screens      | Loading, empty, error and success states with Testing Library in jsdom                        |
| Build        | `pnpm typecheck` with route types, and a production build in CI                               |

## Known limits and next steps

- Users need Freighter or Albedo and pay fees in XLM. Passkey smart accounts
  with sponsored fees are planned for milestone 3.
- If the tab closes after the payment is signed but before the case id
  comes back, the case is paid but not saved on the device. Its study then
  has to be linked by hand.
- A browser with no IndexedDB keeps the files in memory, so a reload there
  means adding them again.
- Compressed DICOM is not decoded in the viewer yet.
- Contract IDs live in `lib/network.ts`; they move to the
  `@probuilderlabs/scanbridge-contracts` package once it is published.
- Planned: measurement tools, ECG calipers, the verifier
  console and SEP-24 top ups.
