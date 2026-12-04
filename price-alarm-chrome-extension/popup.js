"use strict";
const $ = (id) => document.getElementById(id);
let alarms = [], prices = {}, gotMarkets = false, sig = "", seq = 0;

function send(msg) { return new Promise((res) => chrome.runtime.sendMessage(msg, (r) => { void chrome.runtime.lastError; res(r || {}); })); }
function uid() { return Math.random().toString(36).slice(2, 10); }
function fmt(n) {
  if (n == null || isNaN(n)) return "waiting";
  const d = n >= 1000 ? 1 : n >= 10 ? 3 : 5;
  return n.toLocaleString("en-US", { maximumFractionDigits: d });
}
async function op(o) {
  seq++;
  const r = await send({ type: "op", op: o });
  if (r.alarms) { alarms = r.alarms; sig = JSON.stringify(alarms); render(); }
  seq++;
}

async function refresh() {
  const mine = seq;
  const s = await send({ type: "state", wantMarkets: !gotMarkets });
  if (!s.alarms || mine !== seq) return;
  prices = s.prices || {};
  const pill = $("feedPill");
  pill.className = "pill " + (s.live ? "ok" : "bad");
  pill.textContent = s.live ? "Feed: live" : "Feed: connecting";
  if (s.markets && s.markets.length) {
    gotMarkets = true;
    $("mkts").innerHTML = s.markets.map((k) => '<option value="' + k.replace(/"/g, "&quot;") + '">').join("");
  }
  const firing = s.firing || [];
  $("banner").classList.toggle("show", firing.length > 0);
  $("bannerText").textContent = firing.join("  |  ");
  const newSig = JSON.stringify(s.alarms);
  const editing = document.activeElement && document.activeElement.closest && document.activeElement.closest(".row");
  if (newSig !== sig && !editing) { alarms = s.alarms; sig = newSig; render(); }
  paint();
}

function render() {
  const list = $("list");
  list.innerHTML = "";
  if (!alarms.length) { const e = document.createElement("div"); e.className = "empty"; e.textContent = "No alarms yet. Add one above."; list.appendChild(e); fit(); return; }
  for (const a of alarms) {
    const row = document.createElement("div");
    row.className = "row" + (a.on ? "" : " off") + (a.fired ? " fired" : "");
    row.dataset.id = a.id;

    const sw = document.createElement("label"); sw.className = "switch";
    const cb = document.createElement("input"); cb.type = "checkbox"; cb.checked = a.on;
    cb.setAttribute("aria-label", "Alarm on or off for " + a.market);
    cb.onchange = () => { op({ kind: "update", id: a.id, patch: { on: cb.checked } }); };
    sw.append(cb, document.createElement("span"));

    const nm = document.createElement("div"); nm.className = "mkt"; nm.textContent = a.market;
    const foot = document.createElement("div"); foot.className = "foot";
    if (a.fired) { const t = document.createElement("span"); t.className = "tag"; t.textContent = "TRIGGERED"; foot.appendChild(t); }
    const sub = document.createElement("span"); sub.className = "sub";
    foot.appendChild(sub);

    const cond = document.createElement("div"); cond.className = "cond";
    const sel = document.createElement("select"); sel.setAttribute("aria-label", "Direction for " + a.market);
    for (const [v, t] of [["above", "at or above"], ["below", "at or below"]]) { const o = document.createElement("option"); o.value = v; o.textContent = t; sel.appendChild(o); }
    sel.value = a.dir;
    sel.onchange = () => { sel.blur(); op({ kind: "update", id: a.id, patch: { dir: sel.value } }); };
    const inp = document.createElement("input"); inp.type = "number"; inp.step = "any"; inp.min = "0"; inp.value = a.price;
    inp.setAttribute("aria-label", "Alarm price for " + a.market);
    inp.onchange = () => { const v = parseFloat(inp.value); if (isNaN(v) || v <= 0) { inp.value = a.price; return; } inp.blur(); op({ kind: "update", id: a.id, patch: { price: v } }); };
    cond.append(sel, inp);

    const del = document.createElement("button"); del.className = "ghost"; del.textContent = "Delete";
    del.setAttribute("aria-label", "Delete alarm for " + a.market);
    del.onclick = () => { op({ kind: "delete", id: a.id }); };

    const line = document.createElement("div"); line.className = "line";
    line.append(sw, nm, cond, del);
    row.append(line, foot);
    list.appendChild(row);
  }
  paint();
  fit();
}
function paint() {
  for (const a of alarms) {
    const row = document.querySelector('.row[data-id="' + a.id + '"]');
    if (!row) continue;
    const p = prices[a.market], sub = row.querySelector(".sub");
    if (p == null || isNaN(p)) { sub.textContent = "Now waiting"; continue; }
    const pct = ((a.price - p) / p) * 100;
    sub.textContent = "Now " + fmt(p) + "  (" + (pct >= 0 ? "+" : "") + pct.toFixed(2) + "% to level)";
  }
}

$("addForm").addEventListener("submit", (ev) => {
  ev.preventDefault();
  const market = $("mkt").value.trim(), price = parseFloat($("px").value);
  if (!market || isNaN(price) || price <= 0) return;
  $("px").value = "";
  op({ kind: "add", alarm: { id: uid(), market, dir: $("dir").value, price } });
});
$("silence").addEventListener("click", async () => { await send({ type: "silence" }); refresh(); });
$("testBtn").addEventListener("click", () => send({ type: "test" }));

let fitQueued = false, settleTimer = 0;
function zoomNow() {
  const z = Math.max(0.45, Math.min(2.5, window.innerWidth / 440));
  document.body.style.transform = "scale(" + z + ")";
  return z;
}
const EMBED = location.search.indexOf("embed=1") !== -1;
function settle() {
  const want = Math.ceil(document.body.offsetHeight * zoomNow());
  if (EMBED) { parent.postMessage({ paHeight: want }, "*"); return; }
  if (!chrome.windows || Math.abs(window.innerHeight - want) <= 2) return;
  chrome.windows.getCurrent((w) => {
    if (w && w.type === "popup") chrome.windows.update(w.id, { height: want + (window.outerHeight - window.innerHeight) });
  });
}
function fit() {
  if (fitQueued) return;
  fitQueued = true;
  requestAnimationFrame(() => { fitQueued = false; settle(); });
}
window.addEventListener("resize", () => {
  if (EMBED) { settle(); return; }
  zoomNow();
  clearTimeout(settleTimer);
  settleTimer = setTimeout(settle, 300);
});
new ResizeObserver(fit).observe(document.body);

refresh();
setInterval(refresh, 1000);
