const receipt = document.querySelector("#receipt");
const codeBox = receipt.querySelector("input");
const sendButton = document.querySelector("#send");
let lastRequest;
let ready = false;
let pending = false;

async function post(endpoint, body) {
  const response = await fetch("api/" + endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Crossway": "1" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok)
    throw Object.assign(new Error(), { status: response.status });
  return response.json();
}

function setChatLinks(section, text) {
  const message = encodeURIComponent(text);
  for (const link of section.querySelectorAll("[data-chat]")) {
    link.href = "https://wa.me/" + link.dataset.chat + "?text=" + message;
  }
}

const quoteFields = shipmentForm.elements;
const summary = document.querySelector("#request-summary");

function localToday() {
  const now = new Date();
  return [now.getFullYear(), String(now.getMonth()+1).padStart(2,"0"),
    String(now.getDate()).padStart(2,"0")].join("-");
}

function updateFreightHints() {
  const mode = quoteFields.mode.value;
  const copy = activeTranslation;
  document.querySelector("#mode-hint").textContent = copy["mode_" + mode];
  quoteFields.cargo.placeholder = mode === "ftl" ? copy.cargoHint : copy["cargo_" + mode];
  quoteFields.pickup.placeholder = quoteFields.delivery.placeholder =
    mode === "ftl" ? copy.cityHint : copy.seaHint;
  quoteFields.timing.min = localToday();
}
updateFreightHints();
quoteFields.mode.addEventListener("change", updateFreightHints);
quoteFields.timing.addEventListener("focus", () => {
  quoteFields.timing.min = localToday();
});

function refreshPortal() {
  updateFreightHints();
  setChatLinks(
    document.querySelector(".wa-contact"),
    activeTranslation.message,
  );
  sendButton.textContent = pending
    ? activeTranslation.sending
    : activeTranslation.send;
  receipt.querySelector("[role=status]").textContent = "";
  if (!ready) formStatus.textContent = activeTranslation.unavailable;
}
document.addEventListener("crosswaylanguage", refreshPortal);
setChatLinks(document.querySelector(".wa-contact"), activeTranslation.message);
fetch("api/health")
  .then((r) => r.json())
  .then((data) => {
    if (data.ready !== true) throw new Error();
    ready = true;
    sendButton.disabled = false;
    if (formStatus.textContent === activeTranslation.unavailable)
      formStatus.textContent = "";
  })
  .catch(() => {
    formStatus.textContent = activeTranslation.unavailable;
  });

async function sendRequest(details) {
  if (pending) return;
  if (!ready) {
    formStatus.textContent = activeTranslation.unavailable;
    return;
  }
  const { contact } = details;
  if (
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact) &&
    !(
      /^\+?[0-9 ()-]+$/.test(contact) &&
      /^\d{7,15}$/.test(contact.replace(/\D/g, ""))
    )
  ) {
    const field = shipmentForm.elements.contact;
    field.setCustomValidity(activeTranslation.invalid);
    field.reportValidity();
    return;
  }
  const fingerprint = JSON.stringify(details);
  if (lastRequest?.fingerprint !== fingerprint) {
    const requestId = Array.from(
      crypto.getRandomValues(new Uint8Array(16)),
      (n) => n.toString(16).padStart(2, "0"),
    ).join("");
    lastRequest = { requestId, fingerprint };
  }
  pending = true;
  formStatus.textContent = "";
  sendButton.textContent = activeTranslation.sending;
  for (const control of shipmentForm.elements) control.disabled = true;
  try {
    const { ref } = await post("quotes", {
      ...details,
      requestId: lastRequest.requestId,
    });
    if (!ref) throw new Error();
    codeBox.value = ref;
    summary.textContent = details.pickup + " → " + details.delivery + " · " + details.mode.toUpperCase();
    shipmentForm.hidden = true;
    receipt.hidden = false;
    receipt.focus();
    receipt.scrollIntoView({ block: "center" });
  } catch {
    formStatus.textContent = activeTranslation.failed;
  } finally {
    pending = false;
    for (const control of shipmentForm.elements) control.disabled = false;
    sendButton.textContent = activeTranslation.send;
  }
}

document.querySelector("#copy-code").onclick = async () => {
  const status = receipt.querySelector("[role=status]");
  try {
    await navigator.clipboard.writeText(codeBox.value);
    status.textContent = activeTranslation.codeCopied;
  } catch {
    codeBox.select();
    status.textContent = activeTranslation.manualCopy;
  }
};
document.querySelector("#new-quote").onclick = () => {
  lastRequest = null;
  codeBox.value = "";
  receipt.querySelector("[role=status]").textContent = "";
  receipt.hidden = true;
  shipmentForm.reset();
  summary.textContent = "";
  updateFreightHints();
  shipmentForm.hidden = false;
  shipmentForm.elements.pickup.focus();
};
