"use strict";
const WS_URL = "wss://api.hyperliquid.xyz/ws";
const DEXES = ["", "xyz"];
const DEFAULT_ALARMS = [{ id: "seed1", market: "BTC", dir: "above", price: 100000, on: false, fired: false }];

let mids = {};
let ws = null;
let lastMsg = 0;
let alarms = null;
let firing = [];
let feedLostFired = false;
let lastBadge = 0;
let loaded = null;

function load() {
  if (!loaded) {
    loaded = chrome.storage.local.get(["alarms", "firing"]).then((s) => {
      alarms = Array.isArray(s.alarms) ? s.alarms : DEFAULT_ALARMS.slice();
      firing = Array.isArray(s.firing) ? s.firing : [];
      if (!Array.isArray(s.alarms)) chrome.storage.local.set({ alarms });
    });
  }
  return loaded;
}
function save() { return chrome.storage.local.set({ alarms, firing }); }

function connect() {
  if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) return;
  try {
    ws = new WebSocket(WS_URL);
  } catch (e) { ws = null; return; }
  const sock = ws;
  sock.onopen = () => {
    for (const dex of DEXES) {
      const sub = { type: "allMids" };
      if (dex) sub.dex = dex;
      sock.send(JSON.stringify({ method: "subscribe", subscription: sub }));
    }
  };
  sock.onmessage = async (ev) => {
    let msg;
    try { msg = JSON.parse(ev.data); } catch (e) { return; }
    if (msg.channel !== "allMids" || !msg.data || !msg.data.mids) return;
    lastMsg = Date.now();
    feedLostFired = false;
    const m = msg.data.mids;
    for (const k in m) mids[k] = parseFloat(m[k]);
    await load();
    check();
    badge();
  };
  sock.onclose = () => { if (ws === sock) ws = null; setTimeout(connect, 3000); };
  sock.onerror = () => { try { sock.close(); } catch (e) {} };
}

function resolveMarket(m) {
  if (!m || mids.hasOwnProperty(m)) return m;
  const want = String(m).toLowerCase();
  return Object.keys(mids).find((k) => k.toLowerCase() === want || k.toLowerCase() === "xyz:" + want) || m;
}
function hit(a) {
  const p = mids[a.market];
  if (p == null || isNaN(p)) return false;
  return a.dir === "above" ? p >= a.price : p <= a.price;
}
function fmt(n) {
  if (n == null || isNaN(n)) return "?";
  const d = n >= 1000 ? 1 : n >= 10 ? 3 : 5;
  return n.toLocaleString("en-US", { maximumFractionDigits: d });
}
function check() {
  let changed = false;
  for (const a of alarms) {
    if (a.on && hit(a)) {
      a.on = false; a.fired = true; changed = true;
      fire(a.market + " at " + fmt(mids[a.market]) + " (alarm " + (a.dir === "above" ? "at or above " : "at or below ") + fmt(a.price) + ")");
    }
  }
  if (changed) save();
}

async function ensureOffscreen(mode) {
  try {
    if (await chrome.offscreen.hasDocument()) await chrome.offscreen.closeDocument();
    await chrome.offscreen.createDocument({
      url: "offscreen.html#" + mode,
      reasons: ["AUDIO_PLAYBACK"],
      justification: "Plays the price alarm siren."
    });
  } catch (e) {}
}
async function closeOffscreen() {
  try { if (await chrome.offscreen.hasDocument()) await chrome.offscreen.closeDocument(); } catch (e) {}
}

function fire(text) {
  firing.push(text);
  save();
  ensureOffscreen("alarm");
  try { chrome.tts.speak(text.replace(/xyz:/g, ""), { volume: 1, enqueue: false }); } catch (e) {}
  try {
    chrome.notifications.create("price-alarm", {
      type: "basic", iconUrl: "icon128.png", title: "PRICE ALARM",
      message: firing.join("\n"), priority: 2, requireInteraction: true,
      buttons: [{ title: "Silence" }]
    });
  } catch (e) {}
  badge(true);
}
async function silence() {
  await load();
  firing = [];
  await save();
  await closeOffscreen();
  try { chrome.tts.stop(); } catch (e) {}
  try { chrome.notifications.clear("price-alarm"); } catch (e) {}
  badge(true);
}

function badge(force) {
  const now = Date.now();
  if (!force && now - lastBadge < 2000) return;
  lastBadge = now;
  if (firing.length) {
    chrome.action.setBadgeBackgroundColor({ color: "#f0627a" });
    chrome.action.setBadgeText({ text: "!" });
    return;
  }
  const active = (alarms || []).filter((a) => a.on);
  if (!active.length) { chrome.action.setBadgeText({ text: "" }); return; }
  const p = mids[active[0].market];
  let t = "";
  if (p != null && !isNaN(p)) t = p >= 1000 ? Math.round(p / 1000) + "k" : p >= 100 ? String(Math.round(p)) : p.toFixed(1);
  chrome.action.setBadgeBackgroundColor({ color: "#2f5f57" });
  chrome.action.setBadgeText({ text: t.slice(0, 4) });
}

async function watchdog() {
  await load();
  const quiet = lastMsg ? Date.now() - lastMsg : 0;
  if (!ws || ws.readyState > 1 || quiet > 30000) {
    try { if (ws) ws.close(); } catch (e) {}
    ws = null;
    connect();
  }
  if (lastMsg && quiet > 120000 && !feedLostFired && alarms.some((a) => a.on)) {
    feedLostFired = true;
    fire("Price feed lost for 2 minutes. Alarms are blind.");
  }
}

chrome.alarms.onAlarm.addListener((a) => { if (a.name === "watchdog") watchdog(); });
function boot() {
  chrome.alarms.create("watchdog", { periodInMinutes: 0.5 });
  load().then(() => { connect(); badge(true); });
}
chrome.runtime.onInstalled.addListener(boot);
chrome.runtime.onStartup.addListener(boot);
boot();

chrome.notifications.onButtonClicked.addListener((id) => { if (id === "price-alarm") silence(); });
chrome.notifications.onClicked.addListener((id) => { if (id === "price-alarm") silence(); });

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  (async () => {
    await load();
    if (msg.type === "state") {
      const prices = {};
      for (const a of alarms) prices[a.market] = mids[a.market];
      reply({
        alarms, firing, prices,
        live: !!lastMsg && Date.now() - lastMsg < 15000,
        markets: msg.wantMarkets ? Object.keys(mids).filter((k) => k[0] !== "@").sort() : undefined
      });
    } else if (msg.type === "op") {
      // Each change names one alarm and is applied to the current list here,
      // so a panel holding an out-of-date copy can never undo another change.
      const op = msg.op;
      if (op.kind === "add" && op.alarm) {
        alarms.push(Object.assign({ on: true, fired: false }, op.alarm, { market: resolveMarket(op.alarm.market) }));
      } else if (op.kind === "update") {
        const a = alarms.find((x) => x.id === op.id);
        if (a) {
          const patch = op.patch || {};
          if ("on" in patch) a.on = !!patch.on;
          if ("dir" in patch) a.dir = patch.dir === "below" ? "below" : "above";
          if ("price" in patch && isFinite(patch.price) && patch.price > 0) a.price = Number(patch.price);
          if (a.on) a.fired = false;
        }
      } else if (op.kind === "delete") {
        alarms = alarms.filter((x) => x.id !== op.id);
      }
      await save();
      check();
      badge(true);
      reply({ ok: true, alarms });
    } else if (msg.type === "silence") {
      await silence();
      reply({ ok: true });
    } else if (msg.type === "test") {
      await ensureOffscreen("test");
      setTimeout(() => { if (!firing.length) closeOffscreen(); }, 1800);
      reply({ ok: true });
    } else {
      reply({});
    }
  })();
  return true;
});

const WIN_URL = chrome.runtime.getURL("popup.html");
async function alarmWindowId() {
  const c = await chrome.runtime.getContexts({ contextTypes: ["TAB"], documentUrls: [WIN_URL] });
  return c.length ? c[0].windowId : null;
}
chrome.action.onClicked.addListener(async () => {
  const id = await alarmWindowId();
  if (id != null) { chrome.windows.update(id, { focused: true }); return; }
  const { winPos } = await chrome.storage.local.get("winPos");
  const pos = winPos || { left: 80, top: 160 };
  chrome.windows.create({ url: "popup.html", type: "popup", width: pos.width || 440, height: 360, left: pos.left, top: pos.top, focused: true });
});
chrome.windows.onBoundsChanged.addListener(async (w) => {
  if (w.id === (await alarmWindowId())) chrome.storage.local.set({ winPos: { left: w.left, top: w.top, width: w.width } });
});
