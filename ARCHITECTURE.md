# Architecture

```mermaid
flowchart LR
  U[Browser] --> FE[scanbridge-frontend]
  FE -->|typed API client| BE[scanbridge-backend API]
  FE -->|contract bindings, passkey signing| ST[Stellar via OpenZeppelin Channels]
```

## Rules that shape this app

- **Patient identifiers never leave the browser.** DICOM tags are stripped with
  dcmjs and burned in text is found with OCR in web workers, before upload. The
  facility keeps the case to patient link, encrypted with its own key.
- **No seed phrases, no XLM.** Users get passkey smart accounts; network fees are
  sponsored.
- **Works on a mid range Android phone over a weak connection.** Resumable
  uploads, small bundles, a performance budget in CI.
- **Contract IDs and API shapes come from packages**, never hand written:
  `@probuilderlabs/scanbridge-contracts` and the backend's OpenAPI client.

## Layout

```
app/          routes: / , /facility, /reader, /verify
components/   shared UI
lib/          env parsing, domain constants mirrored from the contracts
```
