# Studyspace Focus Blocker (Chrome)

This companion extension blocks only the domains selected in Studyspace while a focus timer is active. It does not collect browsing history. Chrome asks the user to approve the extension's website-blocking permission when it is installed.

## Load it locally

1. Open `chrome://extensions` in Chrome.
2. Turn on **Developer mode**.
3. Choose **Load unpacked** and select this `extension` folder.
4. Reload the Studyspace tab at `http://localhost:5173`.
5. Select one or more sites in Study Planner, then press **Start focus** on a scheduled session.

Keep the extension folder in place while it is loaded. When the timer ends, or the user stops it, the extension removes its temporary blocking rules.

## When the frontend is deployed

Add the deployed HTTPS origin to the `matches` list in `manifest.json` and to `ALLOWED_ORIGINS` in `focus-bridge.js` and `APP_ORIGINS` in `service-worker.js`. Reload the unpacked extension. Chrome Web Store distribution requires publishing the extension and completing its permission disclosures.
