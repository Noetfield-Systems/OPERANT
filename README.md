# OPERANT
**Specialized capabilities for humans and AI agents.**

Early live preview: https://operant.sina-kazemnezhad-ca.workers.dev

OPERANT is a digital operations laboratory. The local playground and hosted API currently expose 50 deterministic operations. Hosted free trial registration, API bearer authentication, quota, and experimental MCP JSON-RPC execution were verified on December 1, 2026. Paid checkout is not configured. Native AI-client interoperability and OAuth are not yet verified.

Start in the browser playground or POST /v1/trial to request a temporary API key. See [DEVELOPERS.md](DEVELOPERS.md) and [capabilities.json](capabilities.json). The live capability endpoint is https://operant.sina-kazemnezhad-ca.workers.dev/v1/capabilities.

## Local development
Serve the repository root using python -m http.server 8080; use Node.js 22+ and run node --test capabilities.test.mjs. Local operations do not transmit input. Keep API keys private. No private strategy, credentials or customer data belong here. All rights reserved unless a specific component declares otherwise.

## v0.2 live release
All 50 hosted examples and desktop/mobile browser acceptance passed on December 1, 2026. The source includes a public SDK, CLI and agent skill. Hosted extension flags from live discovery determine whether optional features are configured. No external registry listing or paid settlement is claimed.
