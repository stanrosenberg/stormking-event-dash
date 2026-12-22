# Storm King Event Dash

Google Apps Script codebase for Storm King Consulting's **Storm King Dashboard Config** (Event Dash). This repository tracks the live script: RSVP and landing pages, the internal dashboard, approvals, check-in, partner and sponsor recaps, and related automation.

The files under `src/` are the live Version 221 baseline (`clasp clone --rootDir src`): 44 `.js` files, 15 `.html` files, and `appsscript.json`. `.clasp.json` at the repo root points `clasp` at that `src/` directory.

## Safe clasp workflow

From the repository root, after `clasp login`:

```bash
clasp pull    # download the current Apps Script project into src/
clasp push    # upload src/ to the Apps Script project
```

Use only `clasp pull` and `clasp push`.

**Never run `clasp deploy`.** **Never create a new web app deployment or a new web app URL.** New deployments would replace the public and internal URLs that RSVP forms, landing pages, and the dashboard already use.

## Dual-deployment release

After `clasp push`, create a new version in the Apps Script editor, then update **both** active web app deployments under **Deploy > Manage deployments**:

| Deployment | Who can access | Deployment ID |
| --- | --- | --- |
| Public web app | Anyone | `AKfycbwHM1Pf1_iQr3YeFFrM7cj64X6i4h7sVOSodv87k915NKFWLRsL1xJg5f0_6Ksr0tdJ` |
| Internal Dashboard | Anyone within Storm King Consulting | `AKfycbzfiQd3943osRZZcztPowIb_C-RB8g1YwTv8LtuE9i5yW6r2XPxQ2yKOcAyiXDgJl-Fhw` |

Point each existing deployment at the new version. Do not add a third deployment.

## Web app access

`src/appsscript.json` keeps `"access": "ANYONE_ANONYMOUS"` so the public RSVP form and landing pages stay reachable outside the Storm King Consulting domain. Leave that setting in place. The internal dashboard stays limited to the domain through its own deployment (Anyone within Storm King Consulting), not by changing the manifest.

## Admin API for dash.stormkingconsulting.co

The Netlify front-end calls the existing public `/exec` URL with a JSON POST. Apps Script cannot read request headers, so the HMAC travels in the body:

```json
{ "api": "admin", "action": "getDashboardData", "args": [], "actor": "stan@stormkingconsulting.co", "ts": 0, "nonce": "uuid", "sig": "hex" }
```

Setup, after `clasp push` and updating both existing deployments to the new version:

1. In the Apps Script editor, run `makeAdminApiSecret()` once. Copy `ADMIN_API_SECRET` from the log into the Netlify environment. The helper returns only `saved` / `already set`.
2. Optional: set Script Property `DASH_ALLOWED_EMAILS` to a comma-separated staff list. The default is Stan, Kristen, Grace, Hannah, Evin, and events@.
3. Sign each request with HMAC-SHA256 over `ts + "\\n" + nonce + "\\n" + actor.toLowerCase() + "\\n" + action + "\\n" + sha256Hex(JSON.stringify(args || []))`.
4. Keep `ts` within ±5 minutes and use a fresh UUID nonce. Replayed nonces are rejected for 10 minutes.

`doGet` (`?api=events`, `?api=event`), DashApi, and public RSVP `doPost` stay unchanged.
