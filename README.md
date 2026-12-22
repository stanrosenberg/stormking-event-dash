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
