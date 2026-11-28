import {
  buildModel, InferenceMode, config, loadRemoteConfig, saveResult, loadHistory, ensureUser,
} from "./firebase.js";

const $ = (id) => document.getElementById(id);
const els = {
  input: $("input"), level: $("level"), format: $("format"), priv: $("private"),
  go: $("go"), enable: $("enable"), sample: $("sample"), meter: $("meter"),
  dl: $("dl"), outCard: $("out-card"), output: $("output"), note: $("note"),
  engine: $("engine"), net: $("net"), speak: $("speak"), history: $("history"),
};

const SAMPLE = `The Lessee shall indemnify and hold harmless the Lessor, its affiliates, officers and assigns from and against any and all claims, liabilities, damages, losses and expenses, including reasonable attorneys' fees, arising out of or resulting from the Lessee's use or occupancy of the Premises, except to the extent caused by the gross negligence or willful misconduct of the Lessor. Notwithstanding the foregoing, the Lessee's obligations hereunder shall survive termination of this Agreement for a period of twenty-four (24) months. Failure to remit any installment of Rent within five (5) days of the due date shall constitute an event of default, whereupon Lessor may, at its sole discretion, accelerate all remaining installments and pursue any remedies available at law or in equity.`;

const INSTRUCTIONS = {
  summary: "Summarize the text in 3 to 5 short bullet points.",
  rewrite: "Rewrite the whole text so it is easy to understand, keeping every important fact.",
  actions: "List what the reader must do, with deadlines or amounts if any, as short numbered steps.",
};

function systemText(level, format) {
  return `You rewrite hard text in plain language at a ${level} reading level. ${INSTRUCTIONS[format]} Use short sentences and everyday words. Explain jargon in brackets the first time. Do not add facts that are not in the text. If something is unclear, say so.`;
}

// ---------- engine badge + connectivity ----------
function setEngine(source) {
  const onDevice = String(source).toUpperCase().includes("ON_DEVICE");
  els.engine.textContent = onDevice ? "ran on-device (private, free)" : "ran in cloud";
  els.engine.className = "pill " + (onDevice ? "good" : "cloud");
}
function setNet() {
  els.net.textContent = navigator.onLine ? "online" : "offline";
  els.net.className = "pill " + (navigator.onLine ? "" : "warn");
}
window.addEventListener("online", setNet);
window.addEventListener("offline", setNet);
setNet();

els.input.addEventListener("input", () => {
  const n = els.input.value.length;
  els.meter.textContent = n ? `${n} chars · routes ${route(n).label}` : "";
});

/**
 * Routing policy (the hybrid story):
 *  - "Keep on-device only"  -> ONLY_ON_DEVICE (never leaves the machine)
 *  - Offline                -> PREFER_ON_DEVICE (only option that can work)
 *  - Short text             -> PREFER_ON_DEVICE (private, free, fast)
 *  - Long text              -> PREFER_IN_CLOUD (bigger context), falls back to on-device if cloud fails
 */
function route(chars) {
  if (els.priv.checked) return { mode: InferenceMode.ONLY_ON_DEVICE, label: "on-device only" };
  if (!navigator.onLine || chars <= config.onDeviceMaxChars) {
    return { mode: InferenceMode.PREFER_ON_DEVICE, label: "on-device first" };
  }
  return { mode: InferenceMode.PREFER_IN_CLOUD, label: "cloud first" };
}
els.priv.addEventListener("change", () => els.input.dispatchEvent(new Event("input")));

// ---------- on-device model download (needs a user gesture) ----------
let primed = null;
els.enable.addEventListener("click", async () => {
  els.enable.disabled = true;
  els.dl.hidden = false;
  els.dl.removeAttribute("value"); // indeterminate until we get progress
  try {
    primed = buildModel(InferenceMode.ONLY_ON_DEVICE, systemText(els.level.value, els.format.value));
    await primed.initializeDeviceModel((p) => {
      const v = typeof p === "number" ? p : p?.loaded ?? p?.progress;
      if (typeof v === "number") els.dl.value = v;
    });
    els.enable.textContent = "On-device AI ready";
  } catch (e) {
    console.warn(e);
    els.enable.disabled = false;
    els.note.textContent = "On-device model isn't available here. The app will use the cloud instead (Chrome desktop 139+ with the Prompt API flag is needed for on-device).";
    els.outCard.hidden = false;
  } finally {
    els.dl.hidden = true;
  }
});

// ---------- main action ----------
els.sample.addEventListener("click", () => {
  els.input.value = SAMPLE;
  els.input.dispatchEvent(new Event("input"));
});

els.go.addEventListener("click", async () => {
  const text = els.input.value.trim();
  if (!text) return els.input.focus();

  const { mode, label } = route(text.length);
  els.outCard.hidden = false;
  els.output.textContent = "";
  els.note.textContent = `Routing: ${label}…`;
  els.go.disabled = true;

  try {
    const model = buildModel(mode, systemText(els.level.value, els.format.value));
    const result = await model.generateContentStream(text);

    for await (const chunk of result.stream) {
      els.output.textContent += chunk.text();
    }
    const final = await result.response;
    const source = final.inferenceSource ?? "unknown"; // "ON_DEVICE" | "IN_CLOUD" (JS SDK >= 12.5)
    setEngine(source);
    els.note.textContent = `Engine: ${source}. ${String(source).includes("ON_DEVICE") ? "Your text never left this device." : "Text was sent to the cloud model."}`;

    saveResult({
      format: els.format.value, level: els.level.value, engine: String(source),
      chars: text.length, preview: els.output.textContent.slice(0, 200),
    }).then(renderHistory);
  } catch (e) {
    console.error(e);
    els.note.textContent = els.priv.checked
      ? "On-device-only mode needs Chrome's built-in model. Click “Enable on-device AI”, or untick “Keep on-device only”."
      : `Something went wrong: ${e.message || e}`;
  } finally {
    els.go.disabled = false;
  }
});

// ---------- accessibility: read aloud ----------
els.speak.addEventListener("click", () => {
  const t = els.output.textContent.trim();
  if (!t) return;
  speechSynthesis.cancel();
  speechSynthesis.speak(new SpeechSynthesisUtterance(t));
});

// ---------- history (Firestore, anonymous auth) ----------
async function renderHistory() {
  const items = await loadHistory();
  if (!items.length) return;
  els.history.replaceChildren(...items.map((h) => {
    const li = document.createElement("li");
    const badge = document.createElement("span");
    badge.className = "pill " + (String(h.engine).includes("ON_DEVICE") ? "good" : "cloud");
    badge.textContent = String(h.engine).includes("ON_DEVICE") ? "on-device" : "cloud";
    const txt = document.createElement("span");
    txt.textContent = ` ${h.format} · ${h.preview ?? ""}`;
    li.append(badge, txt);
    return li;
  }));
}

(async function init() {
  await loadRemoteConfig();
  await ensureUser();
  renderHistory();
})();
