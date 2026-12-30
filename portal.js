const trackDialog = document.querySelector("#tracking");
const trackForm = document.querySelector("#track-form");
const result = document.querySelector("#result");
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
  const tooLong = message.length > 1850;
  const warning = section.querySelector('[data-copy="waLong"]');
  if (warning) warning.hidden = !tooLong;
  for (const link of section.querySelectorAll("[data-chat]")) {
    link.href =
      "https://wa.me/" +
      link.dataset.chat +
      (tooLong ? "" : "?text=" + message);
  }
}

function refreshPortal() {
  setChatLinks(
    document.querySelector(".wa-contact"),
    activeTranslation.message,
  );
  sendButton.textContent = pending
    ? activeTranslation.sending
    : activeTranslation.send;
  receipt.querySelector("[role=status]").textContent = "";
  if (!ready) formStatus.textContent = activeTranslation.unavailable;
  result.replaceChildren();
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
  shipmentForm.hidden = false;
  shipmentForm.elements.pickup.focus();
};

for (const button of document.querySelectorAll("[data-track]")) {
  button.onclick = () => {
    closeSectionMenus();
    trackDialog.showModal();
    trackForm.elements.ref.value = codeBox.value;
    if (codeBox.value) trackForm.requestSubmit();
    else trackForm.elements.ref.focus();
  };
}
trackDialog.querySelector(".dismiss").onclick = () => trackDialog.close();
let lookupVersion = 0;
function clearLookup() {
  lookupVersion++;
  result.replaceChildren();
}
trackDialog.addEventListener("close", () => {
  clearLookup();
  trackForm.reset();
});
trackForm.oninput = clearLookup;
trackForm.onsubmit = async (event) => {
  event.preventDefault();
  const version = ++lookupVersion;
  result.textContent = "…";
  try {
    const data = await post("track", {
      ref: trackForm.elements.ref.value.trim(),
    });
    if (version !== lookupVersion) return;
    const timeline = document.createElement("ol");
    for (const update of data.events) {
      const li = document.createElement("li");
      const title = document.createElement("strong");
      title.textContent = activeTranslation[update.status];
      const date = document.createElement("time");
      date.dateTime = update.at;
      date.textContent = new Date(update.at).toLocaleString(
        document.documentElement.lang,
        { dateStyle: "medium", timeStyle: "short" },
      );
      li.append(title, date);
      if (update.note) {
        const note = document.createElement("p");
        note.textContent = update.note;
        li.append(note);
      }
      timeline.append(li);
    }
    result.replaceChildren();
    if (data.amount) {
      const price = document.createElement("h3");
      price.textContent =
        activeTranslation.price + " · " + data.amount + " " + data.currency;
      result.append(price);
    }
    result.append(timeline);
  } catch (error) {
    if (version === lookupVersion)
      result.textContent =
        error.status === 404 && ready
          ? activeTranslation.missing
          : activeTranslation.unavailable;
  }
};
