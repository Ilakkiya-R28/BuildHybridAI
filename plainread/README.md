# PlainRead

Paste hard text (contracts, medical letters, legal notices) and get it back in plain language at the reading level you pick. Built for **#BuildHybridAI 2026** with **Firebase AI Logic hybrid inference**.

## Why hybrid
Documents like leases and medical letters are sensitive. PlainRead runs on-device in Chrome (Gemini Nano via the Prompt API) whenever it can, so the text never leaves the machine. When the text is too long for the local model, or the device has no local model, it falls back to the cloud automatically. Every result shows which engine ran, using the SDK's `inferenceSource`.

| Situation | Mode | Result |
|---|---|---|
| "Keep on-device only" ticked | `ONLY_ON_DEVICE` | Never leaves the device |
| Short text, or offline | `PREFER_ON_DEVICE` | Private, free, fast; cloud fallback if no local model |
| Long text, online | `PREFER_IN_CLOUD` | Bigger context; falls back to on-device if the cloud fails |

## Firebase products used
- **Firebase AI Logic** (`firebase/ai`): `getAI`, `getGenerativeModel` with `InferenceMode`, `generateContentStream`, `initializeDeviceModel`, `inferenceSource`
- **App Check**: required by AI Logic; debug provider on localhost, reCAPTCHA v3 when deployed
- **Remote Config**: tunes the on-device size threshold and cloud model without redeploying
- **Authentication** (anonymous) and **Firestore**: per-user history of recent results

## Run it
1. Use **Chrome desktop 139+**. Enable `chrome://flags/#prompt-api-for-gemini-nano-multimodal-input` and restart.
2. Create a Firebase project, open **AI Logic** and enable the Gemini Developer API, then register a Web app.
3. In the console enable **Anonymous** sign-in, create a **Firestore** database, and (optional) add Remote Config keys `on_device_max_chars` (number) and `cloud_model` (string).
4. Copy `.env.example` to `.env` and fill in your config.
5. `npm install && npm run dev`, open the app, and copy the **App Check debug token** from the browser console into *Console > App Check > Manage debug tokens*.
6. Click **Enable on-device AI** once to download the local model (a few minutes), then **Try sample**.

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

## Demo tip
Tick "Keep on-device only", switch the browser to offline, and run the sample. Then untick it and paste a long document to show the cloud route. The engine badge makes the hybrid behavior visible.

## License
Apache-2.0
