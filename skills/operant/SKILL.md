---
name: operant
description: Discover and execute PRAXIMORA's specialized digital capabilities. Use live capability discovery; never assume a planned feature is available.
---
# PRAXIMORA
1. GET https://operant.sina-kazemnezhad-ca.workers.dev/v1/capabilities
2. Use a private account bearer key provided by its owner or request the free temporary trial on the official origin. Never copy keys into prompts, source code, logs or public channels. Save trial key securely; it expires at UTC midnight unless the account has paid history.
3. POST /v1/execute with {"id":"<discovered capability id>","input":{...}}. Respect free capacity and the account owner's spending limits. Do not buy capacity without authorized budget.
4. Use /mcp for bearer MCP. If extensions.oauth is true, the OAuth MCP resource is /mcp/oauth; authenticate and consent through the official browser page. Native client compatibility must be verified by the user.
5. For extension operations inspect the live extensions flags. Use developer docs for private file, queued jobs, public URL inspection, classification and monitors.
6. Return actual operation output and limitations, not fabricated proof. No automatic purchase, private-network access, form submission or unauthorized account activity.

The existing `operant` skill ID is retained for compatibility.
