(() => {
  const ID = "price-alarms-panel-host";
  const old = document.getElementById(ID);
  if (old) { old.remove(); return; }

  const host = document.createElement("div");
  host.id = ID;
  const root = host.attachShadow({ mode: "closed" });
  root.innerHTML = '<style>' +
    '.p{position:fixed;z-index:2147483647;background:#0e1416;border:1px solid #2a3a40;border-radius:12px;box-shadow:0 12px 32px rgba(0,0,0,.55);overflow:hidden}' +
    '.bar{height:20px;cursor:grab;background:#162024;border-bottom:1px solid #2a3a40;display:flex;align-items:center;justify-content:center;position:relative;user-select:none;touch-action:none}' +
    '.bar:active{cursor:grabbing}' +
    '.dots{width:36px;height:4px;border-radius:2px;background:#33454b}' +
    '.x{position:absolute;right:6px;top:2px;width:16px;height:16px;border:0;background:transparent;color:#8aa0a4;font:15px/16px -apple-system,sans-serif;cursor:pointer;padding:0}' +
    '.x:hover{color:#e8f0f0}' +
    'iframe{border:0;width:100%;height:300px;display:block;background:#0e1416}' +
    '.grip{position:absolute;right:0;bottom:0;width:16px;height:16px;cursor:nwse-resize;touch-action:none}' +
    '.grip::after{content:"";position:absolute;right:3px;bottom:3px;width:7px;height:7px;border-right:2px solid #4b6066;border-bottom:2px solid #4b6066}' +
    '</style>' +
    '<div class="p"><div class="bar"><div class="dots"></div><button class="x" title="Close" aria-label="Close price alarms">×</button></div><iframe title="Price Alarms"></iframe><div class="grip" title="Drag to resize"></div></div>';

  const p = root.querySelector(".p"), bar = root.querySelector(".bar"), frame = root.querySelector("iframe"), grip = root.querySelector(".grip");
  frame.src = chrome.runtime.getURL("popup.html") + "?embed=1";

  let pos = { left: 80, top: 120, width: 440 };
  function place() {
    pos.width = Math.max(200, Math.min(1100, pos.width));
    pos.left = Math.max(0, Math.min(window.innerWidth - 80, pos.left));
    pos.top = Math.max(0, Math.min(window.innerHeight - 40, pos.top));
    p.style.left = pos.left + "px";
    p.style.top = pos.top + "px";
    p.style.width = pos.width + "px";
  }
  function save() { try { chrome.storage.local.set({ panelPos: pos }); } catch (e) {} }

  chrome.storage.local.get("panelPos", (r) => { if (r && r.panelPos) pos = Object.assign(pos, r.panelPos); place(); });
  place();

  function track(el, onMove) {
    el.addEventListener("pointerdown", (ev) => {
      if (ev.button !== 0 || ev.target.classList.contains("x")) return;
      ev.preventDefault();
      el.setPointerCapture(ev.pointerId);
      frame.style.pointerEvents = "none";
      const sx = ev.clientX, sy = ev.clientY, start = Object.assign({}, pos);
      const move = (e) => { onMove(start, e.clientX - sx, e.clientY - sy); place(); };
      const up = () => {
        el.removeEventListener("pointermove", move);
        el.removeEventListener("pointerup", up);
        el.removeEventListener("pointercancel", up);
        frame.style.pointerEvents = "";
        save();
      };
      el.addEventListener("pointermove", move);
      el.addEventListener("pointerup", up);
      el.addEventListener("pointercancel", up);
    });
  }
  track(bar, (s, dx, dy) => { pos.left = s.left + dx; pos.top = s.top + dy; });
  track(grip, (s, dx) => { pos.width = s.width + dx; });

  root.querySelector(".x").addEventListener("click", () => host.remove());
  window.addEventListener("message", (e) => {
    if (e.source === frame.contentWindow && e.data && typeof e.data.paHeight === "number") frame.style.height = e.data.paHeight + "px";
  });
  window.addEventListener("resize", place);

  document.documentElement.appendChild(host);
})();
