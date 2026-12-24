# Changelog

`@beliq/sdk` is on a 0.x line, so a caret range pins the minor: `^0.4.0`
resolves 0.4.x and never reaches 0.5.0. Additive spec syncs ship as patches for
that reason, and a minor is reserved for a change that needs consumers to opt in.

## 0.8.0 - unreleased

A minor, because code that reads `invoiceId` from a `GenerateResponse` stops
compiling, and a `^0.7.0` range does not reach a minor.

- The vendored `openapi.json` is document `0.39.0` of the API, up from
  `0.38.0`. What changed for this client:
  - `GenerateResponse`, the `data` of `POST /v1/generate`'s JSON answer, has no
    `invoiceId`. The API stopped sending it on 2026-12-23. It was an empty
    string on every answer and named nothing. `generate()` never read it, so
    `GenerateResult` does not change.

## 0.7.9 - 2026-12-23

- The client refuses a redirect. Before, `fetch` followed one and sent the
  request on with its `X-API-Key` header to whatever host the redirect named.
  beliq's API routes never redirect, so the refusal takes away nothing that
  worked. A refused redirect throws `fetch failed` and is retried by count, as
  any thrown error that came after the request was sent.
- The client refuses a `baseUrl` that is not https when it is constructed,
  except plain http on `localhost`, `127.0.0.1` or `[::1]`. Every request
  carries the API key, which plain http sends in clear text. The error does not
  repeat the URL, which may hold credentials. Before, any URL was taken, and
  an unparsable one failed on each request instead.
- The vendored `openapi.json` is document `0.38.0` of the API, up from
  `0.37.0`. What changed for this client:
  - `generate()`'s `invoice.seller` and `invoice.buyer` take an optional
    `registrationSchemeId`, the scheme of `registrationId` (BT-30-1 and
    BT-47-1), 1 to 10 characters.
  - The description of `POST /v1/convert` says that a conversion from CII to
    UBL or from UBL to CII is compared with its source term by term, and that
    a term the output loses or adds is a 422 `CONVERSION_LOSSY_FAILCLOSED`,
    a code the spec already listed. No method changes.

## 0.7.8 - 2026-12-16

- The package description on npm is beliq's short product sentence plus
  "Official Node.js SDK.", 180 characters. Before, it was the long sentence,
  which npm cut off at 255 characters, mid-word. No code changed.

## 0.7.7 - 2026-12-14

- The client refuses an admin API key (`blq_admin_`) when it is constructed,
  with an error that names the Management routes and asks for a data key
  (`blq_live_` or `blq_test_`). The API takes an admin key on its Management
  routes only, which this client does not call, and refuses it on every route
  the client does call, so the refusal takes away nothing that worked. Before,
  the client took an admin key as a live data key.
- The vendored `openapi.json` is document `0.37.0` of the API, up from
  `0.30.0`. What changed for this client:
  - `ApiErrorCode` gains `API_KEY_KIND_MISMATCH` (403), sent for a key of
    the wrong kind for the route, and `KEY_MANAGED_IN_DASHBOARD` (403), sent
    on the Management routes. Neither is retried.
  - Invoice lines take an optional `id` (BT-126); lines and tax summary rows
    take an optional `italy.natura`; `italy.codiceDestinatario` accepts
    upper-case letters and digits only; `businessProcessId` (BT-23) takes
    the twenty codes of AFNOR XP Z12-012; seller and buyer `city` and
    `postalCode` are optional; `spain.seller` and `spain.buyer` take
    `givenName`, `firstSurname` and `secondSurname`.
  - A finding in `errors` or `warnings` can carry `hint` (`ValidationHint`):
    the rejected value, the codes beliq suggests for it, and a sentence for a
    person.
  - The parse result gains an optional `pdfInput` object.
  - The document describes the Management routes (`/v1/org`, `/v1/setup`,
    `/v1/api-keys`), which take an admin key. The client has no method for
    them.
- The timeout comments say where the 90 s default sits against the API's own
  times. The default did not change.
- CI and the release run on Node 26. `engines.node` stays `>=20.15`.

## 0.7.6 - 2026-11-17

- The vendored `openapi.json` is document `0.30.0` of the API, up from
  `0.28.3`. `AccountInfo`, what `me()` returns, gains `deliveries`: the
  organization's monthly live-delivery limit, how many it has used and has
  left, and when the window resets. It is `null` on a test key.
- `ApiErrorCode` gains `LIVE_DELIVERY_UNAVAILABLE` (403) and
  `DELIVERY_LIMIT_REACHED` (429). The API sends them only on its delivery
  routes, which this client does not call, so no retry rule changed.
- The README's `baseUrl` example shows the default, `https://api.beliq.eu`,
  instead of a staging host. No behaviour changed.

## 0.7.5 - 2026-11-16

- The README says that delivery through beliq is in development, and that
  until it is available, transmission (Peppol, plateforme agréée, SDI) and
  tax-authority reporting stay with your access point. Archiving stays with
  you, and beliq does not operate KSeF submission. Before, it said that beliq
  produces and checks the document, with transmission, archiving and
  reporting at your access point.
- The vendored `openapi.json` is document `0.28.3` of the API, up from
  `0.28.1`. Only two descriptions change: the API's own description says the
  same about delivery, and the validate operation's says that a pin whose
  source cannot be fetched can be confirmed against its mirror, when it names
  one. The generated types carry the second as a doc comment. No type and no
  behaviour changed.

## 0.7.4 - 2026-11-16

- A `429` carrying `DOCUMENT_CEILING_REACHED` is thrown at once and not
  retried, like `QUOTA_EXCEEDED`, and `retryClass` returns `none` for it,
  where it returned `count`. The API sends it when an org on usage billing
  reaches its extra-document cap, or the ceiling above its monthly quota,
  with a `Retry-After` to the end of the billing window. Raising the cap or
  the plan clears it sooner. Before, the client retried it up to
  `maxRetries` times.
- `ApiErrorCode` gains `DOCUMENT_CEILING_REACHED`, and the four admission
  codes of the API document 0.27.0: `DOCUMENT_PROFILE_NOT_ACCEPTED`,
  `FLOW_OUTSIDE_FRENCH_PERIMETER`, `RECIPIENT_ADDRESS_INVALID` and
  `SEND_CANNOT_COMPOSE_FOR_NETWORK`.
- The README and the `package.json` description open with one sentence on
  what beliq is.
- The vendored `openapi.json` is document `0.28.1` of the API, up from
  `0.26.0`.

## 0.7.3 - 2026-11-08

- `retryClass(error)` says how the client's retry loop treats a failure:
  `budget` (retried until `retryBudgetMs` is spent), `count` (up to
  `maxRetries` times) or `none`. The loop uses the same function. A caller
  that turns the client's retry off, such as a connector inside a host with a
  30-second step limit, can hand a `budget` failure to the host's own retry.
  The `RetryClass` type is exported too.
- `BeliqApiError` has `retryAfterSeconds`: the response's `Retry-After` when
  it gave whole seconds, otherwise `undefined`. The retry loop now reads the
  header the same way, as RFC 9110 delay-seconds: a value such as `1.5` or
  `0x1E` was read as a number of seconds before and is now backed off from
  like a missing header.
- Every method takes a `signal` (`generate` in a new second argument, `me`
  in a new first one, the others in their options). It ends the call at once, during an
  attempt or a wait between retries, with the signal's reason, and nothing is
  sent when it is aborted already.
- A certificate that fails verification, or one for another name, is no
  longer retried: it is thrown on the first attempt, as the Python SDK does.
  It was retried up to 3 times. An OpenSSL error (`ERR_SSL_*`) is still
  retried up to 3 times, since it can also come after the request was sent;
  the Python SDK raises one from the handshake at once.

## 0.7.2 - 2026-11-07

- `ValidationResult` has `rulesetSupersededOn`, from the API document
  0.26.0: the ISO date the authority made the successor of a ruleset the
  request selected mandatory, when that date is on or before the day of the
  verdict, and the earliest such date when there are several. Each such
  ruleset also adds a `RULESET_SUPERSEDED` warning that names it, its
  version, the successor and the date. `valid` is still the verdict of the
  version that ran. The field is optional, so no code needs to change.
- The vendored `openapi.json` is document `0.26.0` of the API, up from
  `0.24.0`. Document `0.25.0` added the `x-beliq-idempotent-replay`
  response header on `generate`, `validate`, `parse` and `convert`, which
  the client does not read. The generated types also carry the API's
  description of `subLines`: at most 64 levels deep, a limit beliq set and
  no format rule.
- The README and the option comments say that beliq does not charge a
  repeat of a charged `generate`, `validate`, `parse` or `convert` request
  again within 15 minutes of the charge, up to 10 repeats, and that every
  retry sends the same request. A `maxRetries` above 10 can be charged again,
  and so can every attempt when beliq cannot read or write its record of
  charged requests. They also say why a `504` and this client's
  own timeout stay unretried: a repeat runs the same document again from
  the start. No code changes.

## 0.7.1 - 2026-11-06

- `validate` takes a `ruleset` option, sent as the `Beliq-Ruleset` header: a
  channel (`latest` or `previous`) or comma-separated `<artifactKey>:<version>`
  pins. Unset, no header is sent, as before, so an organisation's default
  channel still applies. The new `RulesetChannel` type is the channel names the
  API reports in `rulesetChannel`.
- `BuiltRequest` from `@beliq/sdk/helpers` has an optional `headers` field, and
  `BuildParams` an optional `ruleset`.

## 0.7.0 - 2026-11-06

A minor, because a call that meets an outage can now take up to 15 minutes to
return, plus the last attempt's deadline, where 0.6 gave up after 3 retries,
and a `^0.6.0` range does not reach a minor.

- The client retries an outage by a time budget, the new option
  `retryBudgetMs`, default `DEFAULT_RETRY_BUDGET_MS` (900000, 15 minutes from
  the start of the first attempt). It covers a `503` `DATABASE_UNAVAILABLE`, a
  `502` or `503` with no beliq error code, and a connection that could not be
  opened (`ECONNREFUSED`, `ENOTFOUND`, `EAI_AGAIN`, `ENETUNREACH`,
  `EHOSTUNREACH`, `UND_ERR_CONNECT_TIMEOUT`).
  0.6 retried each of them 3 times, about 2 minutes at `Retry-After: 30`. No
  attempt starts after the budget.
- Every wait follows the server's `Retry-After` in full. 0.6 cut the header to
  30 s. A `Retry-After` longer than the budget left ends the call at once with
  that error.
- Without a `Retry-After`, no backoff wait reaches 30 s. Before, the wait
  doubled with every attempt and had no ceiling.
- `maxRetries` keeps its default of 3 for everything else that is retried: a
  `429` `RATE_LIMITED` or `ACCOUNT_THROTTLED`, a `503` `ENGINE_UNAVAILABLE` and
  any other `502` or `503` with a beliq error code, and any other thrown error.
  When you set `maxRetries`, `DEFAULT_MAX_RETRIES` included, it bounds every
  retry, the budget's included, so `maxRetries: 0` still turns retrying off.
- The README and the option comments no longer say that a retry never costs a
  second quota unit. A `DATABASE_UNAVAILABLE` after the charge is refunded only
  when the database lets it, a test key's units are never refunded, and a
  connection lost after the request was sent can mean the first request was
  charged. The README's table lists what is retried, which 0.6's README
  understated: it left out the thrown errors.

## 0.6.0 - 2026-11-03

A minor, because code can stop compiling in two places, and a `^0.5.0` range
does not reach a minor.

- `ConvertMeta.lostElements` holds the entries of `x-lost-elements` as the API
  sends them. Each is a `LostElement` with `path`, `value`, `reason`, `severity`
  and `acceptableLoss`, as
  https://docs.beliq.eu/api-reference/convert/#lostelement-schema describes.
  Past the API's 6 KB header cap the list holds one `LostElementsTruncated`
  entry, `{ truncated: true, reason? }`, instead, and `lostElementsCount` stays
  the exact count. The field was typed `string[]` and held `"[object Object]"`
  for every entry, so code that reads an entry as a string stops compiling.
  Both types are exported.
- The vendored `openapi.json` is document `0.23.0` of the API, up from
  `0.16.0`. In the generated types, `generate()`'s `invoice.spain` (Facturae)
  takes only the value the engine builds for each field: `modality` `I`,
  `invoiceIssuerType` `EM`, `invoiceDocumentType` `FC`, `invoiceClass` `OO`
  and `taxTypeCode` `01`. `invoice.poland` (KSeF) takes only `"2"` for
  `adnotacje.P_18`, `adnotacje.P_23`, `jst` and `gv`. Code that passes another
  value stops compiling. The API refuses those values.
- The error code union gains `DATABASE_UNAVAILABLE`, a 503 on every route,
  which the client retries like any 503. A `switch` over the code that
  TypeScript checks for exhaustiveness needs the new case.
- `ValidateFormat` and `ParseFormat` take `poland_ksef_fa2`.
- `LIVE_VALIDATE_FORMATS` gains `fatturapa`, `facturae`, `eslog` and
  `poland_ksef_fa3`, the four national formats `GET /v1/rulesets` lists, each
  Schema-checked. A tool that builds a validate option list from it offers the
  four. `LIVE_PARSE_FORMATS` stays `auto`, `cii` and `ubl`, because
  `POST /v1/parse` reads CII and UBL only.
- `advanced` on `validate()`, `parse()` and `convert()` is merged into the
  query. The API answers 400 `VALIDATION_ERROR` to a query key the operation
  does not declare, and `err.details.fields` names it.

## 0.5.2 - 2026-10-24

A patch: `@beliq/sdk/helpers` gains the wording for a verdict and a converted
PDF, and the vendored spec moves on two documents. No method changes.

- `verdictWord`, `checkDepth` and `DEPTH_NOT_STATED`, `franceBlockingRuleIds`,
  `franceBlockLines` and `FRANCE_CTC_BLOCKING_FINDING_RULE_ID`, `pdfInputLine`
  and `rulesetChannelLine` are the words beliq-cli and beliq-mcp printed from
  two copies of their own. Each restates a field of `ValidationResult`.
  `checkDepth` gives `verificationBadgeLabel` as it came, or
  `check depth not stated` when the API sent no label, so it never names a
  depth the API did not state.
- `CONVERT_PDF_LINE` says what a PDF that `convert()` returns for a `facturx`
  or `zugferd` target is: the PDF as sent, with only its annotation flags
  normalised for PDF/A and its container not checked, when its embedded XML
  already is the target, and otherwise that PDF re-wrapped around the converted XML and passed by
  veraPDF against PDF/A-3b. With a test key the PDF is watermarked after any
  veraPDF check, so the line never says veraPDF checked the file returned.
- The vendored `openapi.json` is document `0.16.0` of the API, up from
  `0.15.0`. Document `0.15.1` describes the PDF re-wrap in `convert()`'s
  description. Document `0.16.0` gives each `previousChannel` row of
  `GET /v1/rulesets` a `retained` list, in the generated `operations` type
  only: the SDK has no method for that route.

## 0.5.1 - 2026-10-11

A patch: the types gain two fields and two error codes. No method changes.

- The vendored `openapi.json` is document `0.15.0` of the API, up from
  `0.12.0`.
- `ValidationResult` gains `verificationBadgeLabel`, the English label of the
  badge in `verificationBadge`. It is display text: print it as it is, and
  compare `verificationBadge` in code. The API sets it only beside the badge,
  so a result with no badge has no label. The `validationResult` of a sealed
  `generate()` is the same type and carries it too.
- `ValidationResult` gains `pdfInput`, which the API sets when the document
  sent to `validate()` was a PDF: the name of the embedded file the verdict is
  about, how that file was found, how many candidates the PDF holds, and
  `containerChecked: false`, because nothing checked the PDF around it.
- The error code union gains `CONVERSION_OUTPUT_INVALID` and `PDFA_VIOLATION`.
  `convert()` answers 422 `CONVERSION_OUTPUT_INVALID` when the converted XML
  fails validation: the document is not returned, and the verdict is in
  `err.details.validationResult`. `generate()` answers 422 `PDFA_VIOLATION`
  when veraPDF reports a violation of its PDF/A-3b profile in a ZUGFeRD or
  Factur-X PDF it built: the PDF is not returned, and the failed rules are in
  `err.details.failedRules`. A `switch` over the code that TypeScript checks
  for exhaustiveness needs the two new cases.

## 0.5.0 - 2026-10-08

A minor, because code that reads a `parse()` result can stop compiling, and a
`^0.4.0` range does not reach a minor. Only the types of `parse()` change. No
method does.

- `ParseResult['invoice']` is the invoice `POST /v1/parse` declares for its
  answer, where it was the invoice `generate()` takes. It lists the 13 fields
  the parser returns, and only `lines` is always present:
  `result.invoice.number` was a `string` and is a `string | undefined`. Below
  the invoice nothing is required but the `id` of a `delivery.locationId`,
  which is optional itself. The 35 fields of the generate invoice that parse
  does not return, such as `allowances`, `paymentMeans` and `taxSummary`, are
  gone from the type. A line lists 7 fields where it listed 20, a party 4
  where it listed 9, and a party's address 5 where it listed 9.
- What stops compiling: a read of a field parse does not return, and
  `result.invoice` passed where an `Invoice` is expected, or a party, a line,
  an address or the delivery of it passed where that part of an `Invoice` is.
  With `strictNullChecks` on, which `strict` includes, so does a field used
  as always present, such as `result.invoice.seller.name` or a `string` taken
  from `result.invoice.number`. Check for a field before reading it.
- The types follow the API, which changed first. Since 2026-10-07
  `POST /v1/parse` returns a field only when the parser has a value for it,
  and puts nothing in the place of an absent one. `parse()` hands the answer
  on as it is, so an installed 0.4.6 gets the same answer, and its types still
  say that nine fields of the invoice are always there, and more inside a
  party, an address and a line.
  https://beliq.eu/changelog/ has the API change under that date.
  https://docs.beliq.eu/api-reference/parse/ says what an absent field means,
  and when a `PARSE_VALUE_NOT_FOUND` warning in `result.warnings` names it.
- The vendored `openapi.json` is document `0.12.0` of the API, up from
  `0.9.0`. Besides the parsed invoice one thing differs: the 14 nullable
  fields of `GET /v1/me` and `GET /v1/rulesets` are spelled with
  `nullable: true`, which is what OpenAPI 3.0 has for a nullable field, where
  each had an `anyOf` with a `"type": "null"` arm. The type generated for each
  of the 14 is the same, and two gain an `@enum` doc tag.

## 0.4.6 - 2026-10-06

- The vendored `openapi.json` carries the four fields `POST /v1/parse` answers
  with and the previous copy did not. `warnings` is always present, and empty
  when the parser read every element that holds something: `PARSE_NOT_RETURNED`
  lists what the document carries beyond the parsed `invoice`, by path and
  count, and `PARSE_VALUE_NOT_FOUND` names a field no value could be read for.
  `profileUrn` (BT-24) and `businessProcessId` (BT-23) carry what the document
  states, and the latter is not the `businessProcessId` a `generate()` invoice
  takes, which is an input limited to the three French Flux 2 codes.
  `franceCtcDetected` is true when BT-23 is one of the French cadre de
  facturation codes or BT-24 is the EXTENDED-CTC-FR URN, and absent otherwise.
- `ParseResult` picks all four up from the regenerated schema, and
  `ParseWarning` and `ParseWarningCode` are exported beside it, the way
  `ValidationIssue` is exported beside `ValidationResult`, so a caller can
  annotate a warning without indexing into the result type.

## 0.4.5 - 2026-10-03

- `LIVE_GENERATE_STANDARDS` carries all eight standards `POST /v1/generate`
  accepts, where it had carried four. The four added are the national XSD
  formats: `fatturapa`, `facturae`, `eslog` and `ksef`. Each is Schema-checked,
  meaning structure only and no business rules, because its authority publishes
  no machine-readable rule pack, and `GET /v1/rulesets` carries the badge.
  `LIVE_PROFILES_BY_STANDARD` gains the one profile each allows: `ordinaria`
  for `fatturapa` and `facturae`, `eracun` for `eslog`, `fa3` for `ksef`. The
  map stays narrower than the engine in one place, the Factur-X `minimum` and
  `basic` profiles, for FNFE-MPE source gating. `LIVE_GENERATE_PRESETS` is
  unchanged at five entries: it mirrors what beliq.eu's own generator offers.
- The vendored `openapi.json` carries the corrected `/v1/validate` description.
  It had said that matching a verdict's `rulesetArtifacts` rows against the
  `GET /v1/rulesets` catalog covers publicly-supported formats only, and that a
  national format's components are kept off the catalog. Both were false: the
  catalog publishes every format beliq carries and the component rows each
  ruleset is built from.

## 0.4.4 - 2026-10-02

- Invoices carry additional supporting documents (BG-24) as
  `supportingDocuments`, at most 50 of them: `id` (BT-122), which BR-52
  requires, `description` (BT-123), `externalLocation` (BT-124) and
  `attachment` (BT-125) with the file as base64 `content`, its `mimeCode` and
  its `filename`. An entry can carry a URL, a file, both or neither. Output is
  a CII `ram:AdditionalReferencedDocument` with type code 916, from the
  Factur-X EN16931 profile up, and a UBL `cac:AdditionalDocumentReference`
  with no document type code (UBL-SR-43 admits none here). Factur-X MINIMUM,
  BASIC_WL and BASIC have no slot for it and drop it after the same checks, as
  do the fatturapa, facturae, eslog and ksef targets. Content that is not
  base64, or that decodes to no bytes, is a 400. On XRechnung BR-DE-22 refuses
  two attachments sharing a `filename`, and DE-R-022 does the same on Peppol
  BIS between two German parties; both compare names as written, so names
  differing only in case pass. An attachment counts toward the 1 MiB body
  limit of `POST /v1/generate`, and base64 takes four bytes for every three of
  the file.
- The `format` query parameter of `/v1/parse` now describes itself: it is
  checked against the allowed values and otherwise ignored, because the syntax
  is always read from the document itself. `/v1/parse` shares the invoice
  shape and fills neither `supportingDocuments` nor the fields 0.4.3 added.

## 0.4.3 - 2026-09-26

Never published to npm: the release job refused the tag, because `package.json`
read 0.4.2 at the commit it pointed at. 0.4.4 is the first release that carries
the changes below.

- Invoices can name a payee (BG-10) and a tax representative (BG-11), as
  `payee` and `taxRepresentative`, and state `paidAmount` (BT-113) and
  `roundingAmount` (BT-114), from which the API derives the amount due
  (BT-115). A payee with the seller's name or registration identifier is a
  400. With a payee, UBL output writes `paymentMeans.creditorId` (BT-90) on
  the payee rather than the seller.
- `typeCode` (BT-3) sets the document type code within `documentType`, such as
  `384` for a corrected invoice. A code from the other document type's half of
  BR-CL-01 is a 400, and the fatturapa, facturae and eslog targets answer 422
  `DOCUMENT_TYPE_STANDARD_MISMATCH`.
- `precedingInvoiceReference` (BG-3) is written on invoices as well as credit
  notes. `/v1/parse` shares the invoice shape and fills none of the new fields.

## 0.4.2 - 2026-09-23

- Invoices carry allowances and charges at document level (BG-20, BG-21) and
  line level (BG-27, BG-28), on `/v1/generate` and `/v1/parse`, as
  `allowances` and `charges`. A document-level entry states its own VAT
  category and rate; a line-level entry inherits the line's.
- `GET /v1/rulesets` reports `previousChannel` on every ruleset: what
  `Beliq-Ruleset: previous` reaches for that format today, with
  `servingVersion`, `previousVersion` and a `fallbackReason` of `sunset`,
  `notice-period` or `superseded`.
- The publish job runs in the `release` GitHub environment, whose only
  deployment policy is the `v*.*.*` tag pattern, so an edit to the workflow
  cannot publish from another ref.

## 0.4.1 - 2026-09-21

- Invoice lines carry the item's price detail and identity: `grossPrice`
  (BT-148) with the per-unit `priceDiscount` (BT-147), `priceBaseQuantity`
  (BT-149/150), `standardItemId` (BT-157), `classifications` (BT-158),
  `originCountryCode` (BT-159) and `attributes` (BG-32). A discount needs a
  gross price and `unitPrice` must equal `grossPrice` minus `priceDiscount`, or
  the API answers 400. With a base quantity the line net (BT-131) is quantity x
  (`unitPrice` / `priceBaseQuantity`), which is what lets a caller who prices
  per 100 units pass PEPPOL-EN16931-R120. The fatturapa, facturae and eslog
  targets read none of these fields.
- The release workflow refuses a tag whose version disagrees with
  `package.json`. Tagging v0.4.1 against a manifest reading 0.4.0 used to
  publish 0.4.0 and exit green, leaving a tag naming a version that never
  shipped.

## 0.4.0 - 2026-09-19

- `GET /v1/rulesets` reports retained ruleset versions, so a caller can see
  which older rule sets are still servable rather than only the current one.
- Participant enrollment codes and the invoice delivery fields are typed.
- BT-6 (VAT accounting currency) and BT-111 (VAT amount in the accounting
  currency) are typed on the invoice.
- A scheduled ruleset change reports its capabilities.
- The README's quick-start invoice is one the API accepts as-is.
- The release workflow carries job timeouts and refuses a tag that is not on
  `main`.
- The `js-yaml` override floor is raised above GHSA-2883-xcg3-v3hh.

## 0.3.1 - 2026-09-02

- A spent monthly quota is raised, not retried. A 429 carrying
  `QUOTA_EXCEEDED` is terminal, so the SDK makes exactly one attempt; a 429
  carrying `RATE_LIMITED` or `ACCOUNT_THROTTLED` still retries. Retrying an
  exhausted quota only burned the caller's own backoff window.
- The France transmission verdict fields and pre-flight error codes are typed.
- GitHub Actions are pinned to commit SHAs.

## 0.3.0 - 2026-08-30

- A per-standard profile map: which profile each standard accepts, and which
  standards pin their own and reject one sent by the caller.
- A per-attempt deadline, and transient failures are retried.
- The transport defaults are exported from the package entry point, so a caller
  can read the timeout and retry values the SDK ships with.
- The vendored `openapi.json` is asserted byte-identical to what the API
  generates, and the drift check is directional in the code rather than only in
  its comment. Ten Peppol emit error codes, the 413 responses, the verdict
  verification tier and the `/v1/me` response shape are typed; two error codes
  the API no longer declares are dropped.
- eslint 10 and flat config.

## 0.2.0 - 2026-07-24

- Types refreshed to API 0.2.0: the generate seal, `livemode`, and the NLCIUS
  preset.

## 0.1.1 - 2026-06-30

- First published release. TypeScript/JavaScript SDK for the beliq e-invoice
  API: generate, validate, parse and convert, ESM and CommonJS with bundled
  type declarations.
