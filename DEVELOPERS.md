# WorkSoda developer guide — early live preview
Base URL: https://operant.sina-kazemnezhad-ca.workers.dev

## Discover
GET /v1/capabilities returns the currently deployed deterministic operations and current trial/checkout flags. GET /health is the health endpoint. No claim that planned catalog services are available.

## Free hosted trial
POST /v1/trial with no body. It returns an account ID, private bearer key, free quota and expiry. One issuance per edge IP per UTC day and a global cap of 100 issued trial accounts per day apply. Save the key privately; the UI does not persist it. Keys expire at UTC midnight unless paid credits remain. Do not share keys or embed them in public code.

Example:
```sh
curl -X POST 'https://operant.sina-kazemnezhad-ca.workers.dev/v1/trial'
# Set OPERANT_API_KEY locally from your own response; do not print it.
curl -X POST 'https://operant.sina-kazemnezhad-ca.workers.dev/v1/execute' \
  -H "Authorization: Bearer $OPERANT_API_KEY" \
  -H 'Content-Type: application/json' \
  -d '{"id":"invoice-check","input":{"lines":[{"quantity":2,"unitMinor":1500}],"taxMinor":300,"totalMinor":3300}}'
curl 'https://operant.sina-kazemnezhad-ca.workers.dev/v1/usage' -H "Authorization: Bearer $OPERANT_API_KEY"
```
25 successful operations per UTC day; additional operations require credits. Invalid input is not charged. A 402 response means capacity exhausted; 429 means trial registration limit reached. Paid checkout is not configured in this release. No money has been collected.

## Experimental remote MCP
POST /mcp using the same bearer key. JSON-RPC initialize, tools/list and tools/call are verified against the hosted endpoint. Core tools: capabilities_search and operations_execute. Discover additional hosted tools with tools/list; enabled availability is runtime-dependent. OAuth consent and PKCE exchange were tested by a protocol client; native integrations are not yet verified; do not assume a client supports custom Authorization headers. Use REST or local JS if the client's transport cannot authenticate.

## Local preview
Node.js 22+ or modern browser on localhost/HTTPS. Import catalog and execute from capabilities.mjs. Run node --test capabilities.test.mjs. Serve the root with python -m http.server 8080. Local browser operations do not send user input to a server. Hosted requests are processed on the server; do not send sensitive data unnecessarily.

Input size cap is 65,536 JSON characters in the engine and 65,536 request bytes in the hosted API. Basic validators have limited scope: email is not deliverability; phone is not ownership; URL does not fetch; tool schema is not full JSON Schema; text comparison is line membership only. Do not treat results as professional certifications.

## SDK and CLI (public GitHub distribution)
Import `Operant` from sdk.mjs; the SDK is dependency-free. The CLI is `node cli.mjs discover`, `node cli.mjs usage`, `node cli.mjs execute json-format input.json`. Set OPERANT_API_KEY in your local process, not in source. The agent skill is skills/operant/SKILL.md. Registry and external marketplace listings are not yet claimed.
## Optional hosted extensions
Use GET /v1/capabilities and inspect extensions flags before calling. A configured flag is not a guarantee of every request succeeding. These use bounded free capacity; storage and asynchronous jobs are early preview, no binary PDF parser. Hosted input is transmitted to the service. Avoid sensitive data. JSON payload cap 64 KiB, uploaded files and job artifacts expire after 24 hours; use explicit delete. Accepted async submissions reserve free capacity even if later processing fails. No paid async capacity yet.
- POST /v1/web/inspect {url}: one public HTTPS page, no query, custom port, credentials or redirect following; bounded HTTP response, title, metadata, fingerprint, forms/link counts. Not browser rendering or checkout testing.
- POST /v1/ai/classify {text,labels}: bounded classification using Workers AI, if configured; result may be invalid and is not factual verification.
- POST /v1/files {name,input}: private JSON object input. GET/DELETE /v1/files/{id}.
- POST /v1/jobs {id,input} or {id,fileId}: queue deterministic operation. GET /v1/jobs/{id}; GET /v1/jobs/{id}/result after done. DELETE /v1/jobs/{id} for terminal jobs.
- POST /v1/monitors {url}; GET /v1/monitors; DELETE /v1/monitors/{id}. One 24-hour preview monitor per account; 12-hour cadence. No email alert service yet.
- If extensions.oauth is true, use https://operant.sina-kazemnezhad-ca.workers.dev/mcp/oauth for OAuth authorization. This is a separate scope-limited MCP resource. Browser consent requires the account's existing private OPERANT key. Native ChatGPT, Claude, Cursor and Codex compatibility must be verified separately. Legacy /mcp accepts bearer API key.

## Agent connection
Use the OAuth MCP resource at https://operant.sina-kazemnezhad-ca.workers.dev/mcp/oauth if the live discovery advertises OAuth. The consent and PKCE token exchange were verified by a protocol client. Native ChatGPT, Claude, Cursor and Codex interoperability is not yet independently verified. The execution permission covers bounded hosted services, private file/job input and results, and monitor creation; it does not allow checkout or key administration. Use tools/list to discover currently enabled operations. Do not pass secrets or sensitive personal data in input. Check actual status and use account-scoped job IDs to retrieve results. All 120 hosted operations passed live example acceptance on December 1, 2026. Confirm availability and execution via the live endpoint.

## OpenAPI
The public [OpenAPI 3.1 contract](https://github.com/Noetfield-Systems/OPERANT/blob/main/openapi.json) documents 18 HTTP operations, bearer authorization and feature-dependent routes. Checkout is intentionally omitted from the contract until configured. Do not treat schema documentation as evidence of payment or native client acceptance.


The 120-operation release passed hosted examples, OAuth/PKCE, UWEE HTTP, Workers AI, file storage, queued jobs, scheduled monitoring, and desktop/mobile acceptance. The official MCP Registry manifest and publication workflow are present; listing is not claimed until independently verified.

## Brand migration
WorkSoda is the same service formerly called OPERANT. The current HTTPS origin, API paths, OAuth issuer/audience, scope `operant:execute`, and legacy `OPERANT_API_KEY` variable remain valid. New SDK users can import `WorkSoda` (alias of `Operant`); CLI accepts `WORKSODA_API_KEY` as well. No key migration is necessary.

WorkSoda is the current public brand, previously PRAXIMORA and OPERANT. Legacy identifiers and credentials remain compatible. Start free; paid capacity is not yet configured.
