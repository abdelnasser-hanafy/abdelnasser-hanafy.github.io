/* علامة العين (إظهار/إخفاء) وزرار نسخ في أي خانة كلمة سر */
(function () {
  "use strict";
  if (window.__pwReady) return;
  window.__pwReady = true;

  var CSS = ""
    + ".pw-wrap{position:relative;display:block}"
    + ".pw-wrap>input{padding-left:74px !important}"
    + ".pw-tools{position:absolute;left:6px;top:50%;transform:translateY(-50%);display:flex;gap:2px;align-items:center;z-index:3}"
    + ".pw-btn{width:30px;height:30px;border:0;border-radius:9px;background:transparent;color:#7C8FA3;display:grid;place-items:center;cursor:pointer;padding:0;-webkit-tap-highlight-color:transparent}"
    + ".pw-btn:hover{background:rgba(29,95,168,.09);color:#1D5FA8}"
    + ".pw-btn:active{transform:scale(.94)}"
    + ".pw-btn svg{width:17px;height:17px;display:block}"
    + ".pw-btn.on{color:#1D5FA8;background:rgba(29,95,168,.10)}"
    + ".pw-btn.copied{color:#1D7A45;background:rgba(29,122,69,.12)}"
    + ".pw-tip{position:absolute;left:6px;top:-26px;background:#12263F;color:#fff;font-size:11.5px;padding:3px 8px;border-radius:8px;white-space:nowrap;opacity:0;transition:opacity .15s;pointer-events:none;z-index:4}"
    + ".pw-tip.show{opacity:1}";

  var EYE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
  var EYE_OFF = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3l18 18"/><path d="M10.6 6.2A9.7 9.7 0 0 1 12 6c6.4 0 10 6 10 6a17.6 17.6 0 0 1-3.4 3.9"/><path d="M6.2 7.9A17.4 17.4 0 0 0 2 12s3.6 6 10 6a9.9 9.9 0 0 0 4.2-.9"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>';
  var COPY = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="11" height="11" rx="2.5"/><path d="M15 6.5V5a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h1.5"/></svg>';
  var CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"/></svg>';

  function injectCss() {
    if (document.getElementById("pw-css")) return;
    var s = document.createElement("style");
    s.id = "pw-css";
    s.textContent = CSS;
    document.head.appendChild(s);
  }

  function tip(el, txt) {
    var t = el.querySelector(".pw-tip");
    if (!t) { t = document.createElement("span"); t.className = "pw-tip"; el.appendChild(t); }
    t.textContent = txt;
    t.classList.add("show");
    clearTimeout(t.__h);
    t.__h = setTimeout(function () { t.classList.remove("show"); }, 1400);
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).catch(function () { return fallback(text); });
    }
    return fallback(text);
  }
  function fallback(text) {
    return new Promise(function (resolve, reject) {
      try {
        var ta = document.createElement("textarea");
        ta.value = text;
        ta.setAttribute("readonly", "");
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        var ok = document.execCommand("copy");
        document.body.removeChild(ta);
        ok ? resolve() : reject(new Error("copy"));
      } catch (e) { reject(e); }
    });
  }

  function enhance(inp) {
    if (!inp || inp.__pw) return;
    if (inp.type !== "password" && inp.getAttribute("data-pw-kind") !== "text") return;
    inp.__pw = true;

    var wrap = document.createElement("span");
    wrap.className = "pw-wrap";
    inp.parentNode.insertBefore(wrap, inp);
    wrap.appendChild(inp);

    var tools = document.createElement("span");
    tools.className = "pw-tools";

    var eye = document.createElement("button");
    eye.type = "button";
    eye.className = "pw-btn pw-eye";
    eye.setAttribute("aria-label", "إظهار كلمة السر");
    eye.title = "إظهار / إخفاء";
    eye.innerHTML = EYE;

    var copy = document.createElement("button");
    copy.type = "button";
    copy.className = "pw-btn pw-copy";
    copy.setAttribute("aria-label", "نسخ كلمة السر");
    copy.title = "نسخ";
    copy.innerHTML = COPY;

    tools.appendChild(eye);
    tools.appendChild(copy);
    wrap.appendChild(tools);

    eye.addEventListener("click", function (e) {
      e.preventDefault();
      var show = inp.type === "password";
      inp.type = show ? "text" : "password";
      eye.innerHTML = show ? EYE_OFF : EYE;
      eye.classList.toggle("on", show);
      eye.setAttribute("aria-label", show ? "إخفاء كلمة السر" : "إظهار كلمة السر");
      try { inp.focus({ preventScroll: true }); } catch (err) { inp.focus(); }
    });

    copy.addEventListener("click", function (e) {
      e.preventDefault();
      var v = inp.value || "";
      if (!v) { tip(wrap, "اكتب كلمة السر الأول"); return; }
      copyText(v).then(function () {
        copy.innerHTML = CHECK;
        copy.classList.add("copied");
        tip(wrap, "اتنقلت");
        setTimeout(function () { copy.innerHTML = COPY; copy.classList.remove("copied"); }, 1500);
      }).catch(function () {
        inp.type = "text";
        eye.innerHTML = EYE_OFF;
        eye.classList.add("on");
        try { inp.select(); } catch (err) {}
        tip(wrap, "حددها وانسخها");
      });
    });
  }

  function scan(root) {
    var list = (root || document).querySelectorAll ? (root || document).querySelectorAll('input[type="password"]') : [];
    Array.prototype.forEach.call(list, enhance);
  }

  function start() {
    injectCss();
    scan(document);
    if (window.MutationObserver) {
      new MutationObserver(function (muts) {
        muts.forEach(function (m) {
          Array.prototype.forEach.call(m.addedNodes || [], function (n) {
            if (!n || n.nodeType !== 1) return;
            if (n.matches && n.matches('input[type="password"]')) enhance(n);
            else scan(n);
          });
        });
      }).observe(document.body, { childList: true, subtree: true });
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();

/* علامة إن السكربت الأساسي اشتغل (بيستخدمها guard.js للرجوع التلقائي) */
window.__abnhBooted = true;
