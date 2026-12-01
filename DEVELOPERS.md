# Developer guide — local preview
Node.js 22+ or a modern browser on localhost/HTTPS. Import `catalog` and `execute` from `capabilities.mjs`. Run `node --test capabilities.test.mjs`. Serve the root using `python -m http.server 8080`. The local browser UI performs no network operations on user input.
```js
import { execute } from "./capabilities.mjs";
const result = await execute("invoice-check", {
  lines: [{quantity: 2, unitMinor: 1500}],
  taxMinor: 300, totalMinor: 3300
});
```
Local input size cap: 65,536 JSON characters. No hosted endpoints or remote integrations are announced. Validators indicate specific limited checks; email is not deliverability, phone is not ownership, URL does not fetch, tool schema is not full JSON Schema conformance, text comparison is line membership only. Do not treat results as professional certifications. Planned hosted API and MCP will be documented when externally verified.