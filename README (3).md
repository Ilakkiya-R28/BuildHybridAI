# PlainRead

**Hard text in, plain language out. Private by default.**

Paste a contract, medical letter, legal notice or any dense text and get it back in plain language at the reading level you choose. Built for **#BuildHybridAI 2026** with **Firebase AI Logic hybrid inference**.

Live demo: https://hybrid-hackathon-app.web.app

## Why hybrid

Leases and medical letters are sensitive. PlainRead runs **on-device** in Chrome (Gemini Nano via the Prompt API) whenever it can, so the text never leaves the machine. When the text is too long for the local model, or the device has no local model, it falls back to the cloud automatically. Every result shows which engine ran, using the SDK's `inferenceSource`.

| Situation | Mode | Result |
|---|---|---|
| "Keep on-device only" ticked | `ONLY_ON_DEVICE` | Never leaves the device |
| Short text, or offline | `PREFER_ON_DEVICE` | Private, free, fast; cloud fallback if no local model |
| Long text, online | `PREFER_IN_CLOUD` | Larger context; falls back to on-device if the cloud fails |

## Features

- Reading levels: grade 5, 8 or 10
- Output styles: short summary, full plain rewrite, or "what do I need to do?"
- Engine badge and note showing whether text stayed on the device
- Streaming output
- Read aloud (accessibility)
- Per-user history of recent results (anonymous sign-in + Firestore)
- Routing threshold and cloud model adjustable via Remote Config, no redeploy

## Firebase products used

- **Firebase AI Logic** (`firebase/ai`): `getAI`, `getGenerativeModel` with `InferenceMode`, `generateContentStream`, `initializeDeviceModel`, `inferenceSource`
- **App Check** (reCAPTCHA Enterprise): protects the AI API; debug provider on localhost only
- **Remote Config**: `on_device_max_chars` and `cloud_model`
- **Authentication** (anonymous) and **Firestore**: history of recent results
- **Hosting**: serves the Vite build

## Project structure

```
index.html        page markup
src/main.js       UI, routing policy, streaming, history
src/firebase.js   Firebase init, App Check, hybrid model builder, Auth, Firestore, Remote Config
src/style.css     styles
firebase.json     Hosting config (serves dist/)
.env.example      required environment variables
```

## Run locally

1. Use **Chrome desktop 139+** and enable `chrome://flags/#prompt-api-for-gemini-nano-multimodal-input`, then restart.
2. In the Firebase console:
   - Enable **AI Logic** (Gemini Developer API) and register a **Web app**.
   - Enable **Anonymous** sign-in and create a **Firestore** database.
   - Set up **App Check** with the **reCAPTCHA Enterprise** provider and create a reCAPTCHA key (type: Website).
   - Optional: add Remote Config keys `on_device_max_chars` (number) and `cloud_model` (string).
3. Copy `.env.example` to `.env` and fill in all values:

   ```
   VITE_FIREBASE_API_KEY=AIzaSyCQljDVUla6CEUI7W22p--kdhQXc7Q0nfI
VITE_FIREBASE_AUTH_DOMAIN=hybrid-hackathon-app.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=hybrid-hackathon-app
VITE_FIREBASE_STORAGE_BUCKET=hybrid-hackathon-app.firebasestorage.app
VITE_FIREBASE_MESSAGING_SENDER_ID=1006695603890
VITE_FIREBASE_APP_ID=1:1006695603890:web:a106a3039f4a284f31f3ab


VITE_RECAPTCHA_SITE_KEY=6LcQxzQuAAAAAP4i9o6nuGgjrElvm9fk3jAyF5Qv
   ```

4. `npm install && npm run dev`
5. Open the app, copy the **App Check debug token** from the browser console into *Firebase console > App Check > Manage debug tokens*.
6. Click **Enable on-device AI** once to download the local model (a few minutes), then **Try sample**.

## Deploy

Vite reads `.env` at **build time**, so rebuild after any change to it.

```bash
npm run build
firebase deploy --only hosting
```

Before the deployed site works:

- The reCAPTCHA key in `VITE_RECAPTCHA_SITE_KEY` must be registered in *App Check > your web app > reCAPTCHA Enterprise*.
- That key's domain list (Google Cloud > reCAPTCHA) must include your `*.web.app` and `*.firebaseapp.com` domains.
- The App Check debug token is only set on `localhost`, never on the deployed site.

### Firestore rules

```
rules_version = '2';
service cloud.firestore {
  match /databases/{db}/documents {
    match /users/{uid}/results/{doc} {
      allow read, write: if request.auth != null && request.auth.uid == uid;
    }
  }
}
```

## Troubleshooting

| Error | Cause and fix |
|---|---|
| `AI/no-api-key` ("apiKey field is empty") | The build ran without `.env`. Fill it in, rebuild, redeploy, then hard-refresh. |
| `401 Firebase App Check token is invalid` | The reCAPTCHA key isn't registered in App Check, or its domain list is missing your site. |
| Model not found | Set `cloud_model` in Remote Config to a model your project supports. |
| "On-device-only mode needs Chrome's built-in model" | Use Chrome desktop 139+ with the flag on and click **Enable on-device AI**, or untick **Keep on-device only**. |

## Demo tip

Tick "Keep on-device only", switch the browser offline, and run the sample. Then untick it and paste a long document to show the cloud route. The engine badge makes the hybrid behavior visible.

## Privacy note

Text is sent to the cloud only when the on-device model can't handle it, and never when "Keep on-device only" is ticked. Saved history stores a short preview of each result, linked to an anonymous user ID.

## License

Apache-2.0
