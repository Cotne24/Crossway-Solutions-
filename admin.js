"use strict";
const $ = (id) => document.getElementById(id);
const labels = translations.en;
const states = [
  "received",
  "quoted",
  "booked",
  "pickedUp",
  "transit",
  "delivered",
  "cancelled",
];
const fields = $("edit").elements;
let records = [];
let selected = null;
let serial = 0;
for (const state of states) {
  for (const select of [$("filter"), fields.status])
    select.add(new Option(labels[state], state));
}

async function api(endpoint, body = {}) {
  const response = await fetch("api/" + endpoint, {
    method: "POST",
    headers: { "X-Crossway": "1", "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
  if (response.status === 401 && endpoint !== "login") {
    signedOut();
    throw new Error("Sign in to continue.");
  }
  if (response.status === 409)
    throw new Error("Another update was saved. Refresh before editing.");
  if (response.status === 429)
    throw new Error("Please wait a minute before trying again.");
  if (!response.ok)
    throw new Error(
      endpoint === "login"
        ? "Sign-in failed."
        : "Could not complete the request. Check the fields and connection.",
    );
  return response.json();
}

function signedOut() {
  serial++;
  selected = null;
  records = [];
  for (const id of ["workspace", "record", "logout"]) $(id).hidden = true;
  for (const id of [
    "queue",
    "history",
    "details",
    "route",
    "reference",
    "mode",
    "feedback",
    "incoming",
    "priced",
    "moving",
  ])
    $(id).replaceChildren();
  $("search").value = "";
  $("filter").value = "";
  $("edit").reset();
  $("login").hidden = false;
}

function node(tag, text) {
  const el = document.createElement(tag);
  el.textContent = text;
  return el;
}
function route({ pickup, delivery }) {
  return pickup + " → " + delivery;
}

function renderList() {
  const search = $("search").value.trim().toLowerCase();
  const filter = $("filter").value;
  const queue = $("queue");
  queue.replaceChildren();
  for (const row of records) {
    if (filter && row.status !== filter) continue;
    if (
      ![row.ref, ...Object.values(row.details)]
        .join(" ")
        .toLowerCase()
        .includes(search)
    )
      continue;
    const card = node("button", "");
    card.className = "ticket";
    card.setAttribute("aria-current", String(selected?.ref === row.ref));
    const info = node("div", "");
    info.append(
      node("span", labels[row.status]),
      node("time", new Date(row.updated).toLocaleDateString()),
    );
    card.append(
      info,
      node("strong", route(row.details)),
      node("small", row.ref),
    );
    card.onclick = () => {
      openRecord(row);
      if (innerWidth <= 860) $("record").scrollIntoView({ block: "start" });
    };
    queue.append(card);
  }
  if (!queue.childElementCount)
    queue.textContent = records.length ? "No matches." : "No inquiries yet.";
}

async function openRecord(row) {
  selected = row;
  renderList();
  $("record").hidden = !row;
  if (!row) return;
  const d = row.details;
  $("mode").textContent = (labels[d.mode] ?? "Unspecified") + " · " + d.lang.toUpperCase();
  $("route").textContent = route(d);
  $("reference").textContent = row.ref;
  $("details").replaceChildren();
  for (const [label, value] of [
    ["Contact", d.contact],
    ["Timing", d.timing || "Flexible"],
    ["Cargo", d.cargo],
  ]) {
    $("details").append(node("dt", label), node("dd", value));
  }
  fields.status.value = row.status;
  fields.amount.value = row.amount || "";
  fields.currency.value = row.currency || "GEL";
  fields.note.value = "";
  fields.status.onchange();
  $("feedback").textContent = "";
  $("history").replaceChildren();
  try {
    const data = await api("track", { ref: row.ref });
    if (row !== selected) return;
    for (const item of data.events) {
      const li = node("li", "");
      li.append(
        node("strong", labels[item.status]),
        node("time", new Date(item.at).toLocaleString()),
        node("p", item.note),
      );
      $("history").append(li);
    }
  } catch (error) {
    $("feedback").textContent = error.message;
  }
}

async function refresh(ref) {
  const request = ++serial;
  const data = await api("requests");
  if (request !== serial) return;
  records = data;
  $("login").hidden = true;
  $("logout").hidden = $("workspace").hidden = false;
  $("notice").textContent = "";
  $("incoming").textContent = data.filter(
    (row) => row.status === "received",
  ).length;
  $("priced").textContent = data.filter(
    (row) => row.status === "quoted",
  ).length;
  $("moving").textContent = data.filter((row) =>
    ["booked", "pickedUp", "transit"].includes(row.status),
  ).length;
  await openRecord(data.find((row) => row.ref === ref) || data[0]);
}
function notice(error) {
  $("notice").textContent = error.message;
}
$("login").onsubmit = async (event) => {
  event.preventDefault();
  const key = $("login").elements.key.value;
  $("login").reset();
  try {
    await api("login", { key });
    await refresh();
  } catch (error) {
    notice(error);
  }
};
$("logout").onclick = async () => {
  try {
    await api("logout");
    signedOut();
    $("notice").textContent = "Signed out.";
  } catch (error) {
    notice(error);
  }
};
$("refresh").onclick = () => refresh(selected?.ref).catch(notice);
$("filter").onchange = renderList;
$("search").oninput = renderList;
fields.status.onchange = () => {
  fields.amount.required = fields.status.value === "quoted";
};
$("edit").onsubmit = async (event) => {
  event.preventDefault();
  const { ref, version } = selected;
  const payload = Object.fromEntries(new FormData($("edit")));
  const submit = $("edit").querySelector("button");
  submit.disabled = true;
  try {
    await api("update", { ...payload, ref, version });
    await refresh(ref);
    $("feedback").textContent = "Update saved.";
  } catch (error) {
    $("feedback").textContent = error.message;
  } finally {
    submit.disabled = false;
  }
};
window.addEventListener("pageshow", (event) => {
  if (event.persisted) {
    signedOut();
    refresh().catch(notice);
  }
});
refresh().catch((error) => {
  if (error.message !== "Sign in to continue.") notice(error);
});
