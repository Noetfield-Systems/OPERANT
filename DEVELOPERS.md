# Developer guide — early live preview
Base URL: https://operant.sina-kazemnezhad-ca.workers.dev

## Discover
GET /v1/capabilities returns the 12 implemented operations and current trial/checkout flags. GET /health is the health endpoint. No claim that planned catalog services are available.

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
POST /mcp using the same bearer key. JSON-RPC initialize, tools/list and tools/call are verified against the hosted endpoint. Two tools: capabilities_search and operations_execute. Client OAuth and native integrations are not yet verified; do not assume a client supports custom Authorization headers. Use REST or local JS if the client's transport cannot authenticate.

## Local preview
Node.js 22+ or modern browser on localhost/HTTPS. Import catalog and execute from capabilities.mjs. Run node --test capabilities.test.mjs. Serve the root with python -m http.server 8080. Local browser operations do not send user input to a server. Hosted requests are processed on the server; do not send sensitive data unnecessarily.

Input size cap is 65,536 JSON characters in the engine and 65,536 request bytes in the hosted API. Basic validators have limited scope: email is not deliverability; phone is not ownership; URL does not fetch; tool schema is not full JSON Schema; text comparison is line membership only. Do not treat results as professional certifications.
