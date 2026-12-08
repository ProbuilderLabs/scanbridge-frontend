# Architecture

```mermaid
flowchart LR
  U[Browser] --> FE[scanbridge-frontend]
  FE -->|typed API client| BE[scanbridge-backend API]
  FE -->|contract bindings, passkey signing| ST[Stellar via OpenZeppelin Channels]
```

## Rules that shape this app

- **Patient identifiers never leave the browser.** Our own DICOM reader
  (`lib/dicom`) blanks identifying tags in place before upload, photos are
  redrawn without metadata, and the facility confirms PDFs and burned in text
  are clean. The facility keeps the case to patient link.
- **The reader signs a hash their own browser computed.** The report is
  hashed as canonical JSON in the browser, compared with the hash the API
  stored, and only then sent to `submit_report`. The facility's page hashes
  the text again and compares it with the contract.
- **No seed phrases, no XLM.** Users get passkey smart accounts; network fees are
  sponsored.
- **Works on a mid range Android phone over a weak connection.** Resumable
  uploads, small bundles, a performance budget in CI.
- **Contract IDs and API shapes come from packages**, never hand written:
  `@probuilderlabs/scanbridge-contracts` and the backend's OpenAPI client.

## Layout

```
app/                  routes: / , /sign-in, /facility, /reader, /verify
components/viewer/    study viewer: image stage, file list, PDF and fallback
components/report/    structured report editor
components/facility/  cases, case page, report view
components/reader/    queue, workstation
lib/dicom/            DICOM Part 10 reader shared by deidentification and viewing
lib/viewer/           rasters, window and level, zoom and pan, file loading
lib/report/           templates, canonical hash, drafts on the device
lib/chain/            contract calls signed in the user's wallet
lib/api/              typed API client and response schemas
```
