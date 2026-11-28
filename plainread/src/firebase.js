// Firebase setup: App Check -> AI Logic (hybrid) -> Auth -> Firestore -> Remote Config
import { initializeApp } from "firebase/app";
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from "firebase/app-check";
import { getAI, getGenerativeModel, GoogleAIBackend, InferenceMode } from "firebase/ai";
import { getAuth, signInAnonymously } from "firebase/auth";
import {
  getFirestore, collection, addDoc, serverTimestamp,
  query, orderBy, limit, getDocs,
} from "firebase/firestore";
import { getRemoteConfig, fetchAndActivate, getValue } from "firebase/remote-config";

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

export const app = initializeApp(firebaseConfig);

// --- App Check debug token: localhost only (never set on the deployed site)
if (["localhost", "127.0.0.1"].includes(location.hostname)) {
  // Prints a debug token in the console; register it in Firebase console > App Check > Manage debug tokens.
  self.FIREBASE_APPCHECK_DEBUG_TOKEN = true;
}

// --- App Check (reCAPTCHA Enterprise site key comes from .env at build time)
initializeAppCheck(app, {
  provider: new ReCaptchaEnterpriseProvider(import.meta.env.VITE_RECAPTCHA_SITE_KEY),
  isTokenAutoRefreshEnabled: true,
});

// --- Firebase AI Logic (Gemini Developer API backend)
const ai = getAI(app, { backend: new GoogleAIBackend() });
export { InferenceMode };

// --- Remote Config: tune routing without redeploying
export const config = {
  onDeviceMaxChars: 1800,           // max chars per request handled on-device
  cloudModel: "gemini-3.5-flash-lite", // default; can be changed in Remote Config
};
export async function loadRemoteConfig() {
  try {
    const rc = getRemoteConfig(app);
    rc.settings.minimumFetchIntervalMillis = 60 * 60 * 1000;
    rc.defaultConfig = { on_device_max_chars: config.onDeviceMaxChars, cloud_model: config.cloudModel };
    await fetchAndActivate(rc);
    config.onDeviceMaxChars = Number(getValue(rc, "on_device_max_chars").asNumber()) || config.onDeviceMaxChars;
    config.cloudModel = getValue(rc, "cloud_model").asString() || config.cloudModel;
  } catch (e) {
    console.warn("Remote Config unavailable, using defaults", e);
  }
}

/**
 * Build a hybrid model.
 * PREFER_ON_DEVICE: Chrome's Gemini Nano if available, else cloud.
 * PREFER_IN_CLOUD:  cloud first, falls back to on-device (e.g. when offline).
 */
export function buildModel(mode, systemText) {
  return getGenerativeModel(ai, {
    mode,
    onDeviceParams: {
      createOptions: {
        expectedInputs: [{ type: "text", languages: ["en"] }],
        expectedOutputs: [{ type: "text", languages: ["en"] }],
        initialPrompts: [{ role: "system", content: [{ type: "text", value: systemText }] }],
      },
    },
    inCloudParams: { model: config.cloudModel },
  });
}

// --- Auth + Firestore history (optional; app works fully without it)
let uid = null;
export async function ensureUser() {
  if (uid) return uid;
  try {
    const cred = await signInAnonymously(getAuth(app));
    uid = cred.user.uid;
  } catch (e) {
    console.warn("Anonymous auth unavailable", e);
  }
  return uid;
}
const db = getFirestore(app);

export async function saveResult(entry) {
  const id = await ensureUser();
  if (!id) return;
  try {
    await addDoc(collection(db, "users", id, "results"), { ...entry, createdAt: serverTimestamp() });
  } catch (e) { console.warn("Could not save result", e); }
}

export async function loadHistory() {
  const id = await ensureUser();
  if (!id) return [];
  try {
    const q = query(collection(db, "users", id, "results"), orderBy("createdAt", "desc"), limit(10));
    return (await getDocs(q)).docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (e) { console.warn("Could not load history", e); return []; }
}
