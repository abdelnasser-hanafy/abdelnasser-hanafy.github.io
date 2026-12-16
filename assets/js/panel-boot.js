/* دخول سريع للوحة التحكم
   1) لينك فيه ?k= أو #k= بيدخّل على طول من غير كلمة سر، وبعدها المفتاح بيتشال من العنوان.
   2) كلمة السر بتفضل محفوظة على الجهاز ده، فمش بيتكتب تاني غير مرة واحدة.
   3) زرار «لينك الدخول السريع» في تاب الإعدادات بيبني اللينك وينسخه.
   الملف ده مش بيلمس كود اللوحة نفسه: بيجهّز الجلسة قبل admin.js وبيضيف الزرار في الإعدادات. */
(function () {
  "use strict";

  var PKEY = "abnh.admin.pw";
  var SKEY = "abnh.admin.session";
  var AKEY = "abnh.admin.local";   /* علامة إن الجهاز ده متسجل */

  function ls() { try { return window.localStorage; } catch (e) { return null; } }
  function ss() { try { return window.sessionStorage; } catch (e) { return null; } }
  function lget(k) { var s = ls(); try { return s ? s.getItem(k) : null; } catch (e) { return null; } }
  function lset(k, v) { var s = ls(); try { if (s) s.setItem(k, v); } catch (e) {} }
  function ldel(k) { var s = ls(); try { if (s) s.removeItem(k); } catch (e) {} }
  function sget(k) { var s = ss(); try { return s ? s.getItem(k) : null; } catch (e) { return null; } }
  function sset(k, v) { var s = ss(); try { if (s) s.setItem(k, v); } catch (e) {} }

  function keyFromUrl() {
    var k = "";
    try {
      k = new URLSearchParams(location.search).get("k") || "";
      if (!k && location.hash && location.hash.indexOf("k=") > -1) {
        k = new URLSearchParams(location.hash.replace(/^#/, "")).get("k") || "";
      }
    } catch (e) { k = ""; }
    return k || "";
  }
  function stripKey() {
    try {
      var u = new URL(location.href);
      var dirty = false, hashDirty = false;
      if (u.searchParams.has("k")) { u.searchParams.delete("k"); dirty = true; }
      var h = (u.hash || "").replace(/^#/, "");
      if (h && h.indexOf("k=") > -1) {
        var hp = new URLSearchParams(h);
        if (hp.has("k")) { hp.delete("k"); h = hp.toString(); dirty = true; hashDirty = true; }
      }
      if (!dirty) return false;
      var tail = u.pathname + (u.search || "") + (h ? "#" + h : "");
      if (hashDirty) { try { location.replace(tail || u.pathname); return true; } catch (e2) {} }
      history.replaceState(null, "", tail);
      return false;
    } catch (e) { return false; }
  }

  /* الجلسة اللي admin.js بيقراها: sessionStorage، ومصدرها الجهاز نفسه */
  function armSession(pw) {
    sset(PKEY, pw);
    lset(PKEY, pw);
    lset(AKEY, "1");
    try { if (window.Auth && window.Auth.signIn) window.Auth.signIn(); } catch (e) {}
  }

  var bootKey = keyFromUrl();
  if (bootKey) {
    /* بنتحقق من المفتاح قبل ما نفتح اللوحة */
    var go = function () {
      if (!window.REMOTE || !window.REMOTE.adminLogin) { fallback(); return; }
      window.REMOTE.adminLogin(bootKey).then(function (res) {
        if (res === "locked" || (res !== "ok" && res !== true)) { fallback(); return; }
        armSession(bootKey);
        if (!stripKey()) location.reload();
      }).catch(fallback);
    };
    var fallback = function () {
      var err = document.getElementById("login-error");
      if (err) err.textContent = "اللينك مش شغال. اكتب كلمة السر.";
      stripKey();
      var l = document.getElementById("login");
      if (l) l.hidden = false;
    };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", go);
    else go();
    return;   /* مش بنكمل باقي الشغل في نفس التحميل ده */
  }

  /* تحميل عادي: لو الجهاز متسجل، بنجهّز الجلسة قبل admin.js */
  var saved = lget(PKEY);
  if (saved) armSession(saved);

  /* خروج: نمسح اللي على الجهاز كمان */
  document.addEventListener("click", function (e) {
    var b = e.target && e.target.closest ? e.target.closest("#logout") : null;
    if (!b) return;
    ldel(PKEY);
    ldel(AKEY);
    try { if (window.Auth && window.Auth.signOut) window.Auth.signOut(); } catch (e2) {}
  }, true);

  /* زرار «لينك الدخول السريع» في تاب الإعدادات */
  function copyTxt(t) {
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(t);
    return new Promise(function (res, rej) {
      try {
        var ta = document.createElement("textarea");
        ta.value = t; ta.setAttribute("readonly", "");
        ta.style.position = "fixed"; ta.style.opacity = "0";
        document.body.appendChild(ta); ta.select();
        var ok = document.execCommand("copy");
        document.body.removeChild(ta);
        ok ? res() : rej(new Error("copy"));
      } catch (e) { rej(e); }
    });
  }
  function mount() {
    var tab = document.getElementById("tab-settings");
    if (!tab || document.getElementById("quicklink-panel")) return;
    var box = document.createElement("div");
    box.className = "panel";
    box.id = "quicklink-panel";
    box.innerHTML = '<h3>لينك الدخول السريع</h3>' +
      '<p class="em-hint">بيدخلك على اللوحة على طول من غير كلمة سر، ويفضل محفوظ على الجهاز ده. اللينك فيه كلمة سر اللوحة — متبعتهوش لحد.</p>' +
      '<button class="btn btn-line btn-block" type="button" id="ql-make">لينك الدخول السريع</button>' +
      '<input type="text" id="ql-out" readonly dir="ltr" hidden style="margin-top:8px">' +
      '<p class="em-hint" id="ql-msg"></p>';
    tab.insertBefore(box, tab.firstChild);
    box.querySelector("#ql-make").addEventListener("click", function () {
      var pw = sget(PKEY) || lget(PKEY) || "";
      var msg = box.querySelector("#ql-msg"), out = box.querySelector("#ql-out");
      if (!pw) { if (msg) msg.textContent = "لازم تدخل اللوحة الأول."; return; }
      var link = location.origin + location.pathname + "?k=" + encodeURIComponent(pw);
      if (out) { out.value = link; out.hidden = false; }
      copyTxt(link).then(function () {
        if (msg) msg.textContent = "اتنسخ ✔ اللينك ده فيه كلمة سر اللوحة — متبعتهوش لحد.";
      }).catch(function () {
        if (out) { try { out.focus(); out.select(); } catch (e) {} }
        if (msg) msg.textContent = "حدد اللينك وانسخه. اللينك ده فيه كلمة سر اللوحة — متبعتهوش لحد.";
      });
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount);
  else mount();
})();
