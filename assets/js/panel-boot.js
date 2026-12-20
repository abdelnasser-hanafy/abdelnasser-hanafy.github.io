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
  var LKEY = "abnh.admin.lock";    /* قفل البصمة مفعّل */
  var CKEY = "abnh.admin.cred";    /* معرّف مفتاح الجهاز (passkey) */
  var ULKEY = "abnh.admin.unlocked"; /* اتفتح بالبصمة في الجلسة دي (sessionStorage) */

  function ls() { try { return window.localStorage; } catch (e) { return null; } }
  function ss() { try { return window.sessionStorage; } catch (e) { return null; } }
  function lget(k) { var s = ls(); try { return s ? s.getItem(k) : null; } catch (e) { return null; } }
  function lset(k, v) { var s = ls(); try { if (s) s.setItem(k, v); } catch (e) {} }
  function ldel(k) { var s = ls(); try { if (s) s.removeItem(k); } catch (e) {} }
  function sget(k) { var s = ss(); try { return s ? s.getItem(k) : null; } catch (e) { return null; } }
  function sset(k, v) { var s = ss(); try { if (s) s.setItem(k, v); } catch (e) {} }
  function sdel(k) { var s = ss(); try { if (s) s.removeItem(k); } catch (e) {} }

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

  /* تحميل عادي: لو الجهاز متسجل، بنجهّز الجلسة قبل admin.js
     — إلا لو قفل البصمة مفعّل: بنستنى البصمة الأول. */
  var saved = lget(PKEY);
  var unlockedNow = sget(ULKEY) === "1";
  var lockOn = !!saved && lget(LKEY) === "1" && !!lget(CKEY) && !unlockedNow;
  if (saved && !lockOn) armSession(saved);

  /* خروج: نمسح اللي على الجهاز كمان */
  document.addEventListener("click", function (e) {
    var b = e.target && e.target.closest ? e.target.closest("#logout") : null;
    if (!b) return;
    ldel(PKEY);
    ldel(AKEY);
    ldel(LKEY);
    ldel(CKEY);
    sdel(ULKEY);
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

  /* ---------- طلبات الدخول ---------- */
  function pwNow() { return sget(PKEY) || lget(PKEY) || ""; }
  function sbRpc(fn, body) {
    var cfg = window.SUPABASE || {};
    if (!cfg.url || !cfg.key) return Promise.reject(new Error("no-config"));
    return fetch(String(cfg.url).replace(/\/+$/, "") + "/rest/v1/rpc/" + fn, {
      method: "POST",
      headers: { apikey: cfg.key, Authorization: "Bearer " + cfg.key, "Content-Type": "application/json" },
      body: JSON.stringify(body || {})
    }).then(function (r) {
      return r.text().then(function (t) {
        if (!r.ok) { var e = new Error(t || String(r.status)); e.status = r.status; throw e; }
        try { return JSON.parse(t); } catch (e2) { return t; }
      });
    });
  }
  function whenTxt(v) {
    try {
      var d = new Date(v);
      return d.toLocaleDateString("ar-EG-u-nu-latn", { day: "2-digit", month: "2-digit" }) + " · " +
        d.toLocaleTimeString("ar-EG-u-nu-latn", { hour: "2-digit", minute: "2-digit" });
    } catch (e) { return ""; }
  }
  function esc2(v) { return String(v == null ? "" : v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }

  var REQ = { busy: false, box: null, list: null, msg: null, count: null, timer: null, note: "", noteAt: 0 };

  function reqBox() {
    if (REQ.box && document.body.contains(REQ.box)) return REQ.box;
    var tab = document.getElementById("tab-now");
    var panel = document.getElementById("panel");
    if (!tab || !panel || panel.hidden) return null;
    var box = document.createElement("div");
    box.className = "panel";
    box.id = "req-panel";
    box.innerHTML = '<h3>طلبات الدخول <span id="req-count" dir="ltr"></span></h3>' +
      '<p class="em-hint" id="req-msg">بنجيب الطلبات…</p>' +
      '<div id="req-list"></div>';
    tab.insertBefore(box, tab.firstChild);
    REQ.box = box;
    REQ.list = box.querySelector("#req-list");
    REQ.msg = box.querySelector("#req-msg");
    REQ.count = box.querySelector("#req-count");
    return box;
  }

  function isDevReq(x) { return String((x && x.attempt_id) || "").indexOf("dev:") === 0; }
  function reqRow(x) {
    var dev = isDevReq(x);
    return '<div class="rp-open-row" data-req="' + esc2(x.id) + '">' +
      '<div class="rp-open-main"><b>' + esc2(x.name || "طالب") + '</b><span>' + esc2(x.group || "من غير مجموعة") + '</span>' +
        (dev ? '<span style="align-self:flex-start;display:inline-block;margin-top:5px;padding:2px 9px;border-radius:999px;background:#FFF4E5;border:1px solid #F3C98B;color:#8A5A00;font-size:11.5px;font-weight:800">جهاز جديد — مش جهازه الأول</span>' : "") +
      '</div>' +
      '<div class="rp-open-meta"><span>' + esc2(whenTxt(x.at)) + '</span>' +
        (dev ? '<span style="display:block;color:#8A5A00">دوس «قبول» ينقل الامتحان للجهاز ده بنفس المحاولة والوقت الفاضل.</span>' : "") +
      '</div>' +
      '<button type="button" class="btn btn-blue btn-sm" data-req-ok="' + esc2(x.id) + '">قبول</button>' +
      '<button type="button" class="btn btn-line btn-sm" data-req-no="' + esc2(x.id) + '">رفض</button>' +
      '</div>';
  }

  function loadRequests(quiet) {
    if (!reqBox() || REQ.busy) return;
    var pw = pwNow();
    if (!pw) return;
    REQ.busy = true;
    sbRpc("admin_requests_list", { p_password: pw }).then(function (r) {
      REQ.busy = false;
      if (!r || r.ok === false) {
        if (REQ.msg) REQ.msg.textContent = (r && r.reason === "bad_password")
          ? "كلمة سر اللوحة مش مطابقة، فمش بنقدر نجيب الطلبات." : "مقدرناش نجيب الطلبات.";
        if (REQ.count) REQ.count.textContent = "";
        return;
      }
      var list = (r.requests || []);
      if (REQ.count) REQ.count.textContent = list.length ? "(" + list.length + ")" : "";
      var noteFresh = REQ.note && (Date.now() - (REQ.noteAt || 0) < 15000);
      REQ.dev = {};
      list.forEach(function (x) { if (isDevReq(x)) REQ.dev[String(x.id)] = true; });
      if (REQ.msg) REQ.msg.textContent = (noteFresh ? REQ.note : "") || (list.length
        ? "دوس «قبول» يفتح للطالب محاولته بنفس الوقت الفاضل أو ينقل الامتحان لجهازه الجديد، أو «رفض» يقولّه يكلّم الدعم."
        : "مفيش طلبات معلقة دلوقتي.");
      if (REQ.list) REQ.list.innerHTML = list.map(reqRow).join("");
    }).catch(function (e) {
      REQ.busy = false;
      var st = e && e.status;
      if (REQ.msg) REQ.msg.textContent = (st === 404 || st === 400)
        ? "طلبات الدخول لسه مش متفعّلة على السيرفر (الدوال مش موجودة)."
        : "مشكلة في الاتصال — بنحاول تاني لوحدنا.";
      if (REQ.count) REQ.count.textContent = "";
    });
  }

  function act(id, kind) {
    var pw = pwNow();
    if (!pw) return;
    var box = REQ.box;
    var btns = box ? box.querySelectorAll('[data-req-ok="' + id + '"], [data-req-no="' + id + '"]') : [];
    Array.prototype.forEach.call(btns, function (b) { b.disabled = true; });
    var fn = kind === "ok" ? "admin_request_approve" : "admin_request_reject";
    var wasDev = !!(REQ.dev && REQ.dev[String(id)]);
    sbRpc(fn, { p_password: pw, p_id: Number(id) }).then(function (r) {
      if (r && r.ok) {
        REQ.note = kind === "ok" ? (wasDev
            ? "اتنقل الامتحان للجهاز الجديد ✔ قول للطالب يدوس «جرّب تفتح تاني» — نفس المحاولة والوقت الفاضل زي ما هما."
            : "اتفتحت المحاولة ✔ قول للطالب يدوس «جرّب تفتح تاني» — الوقت الفاضل زي ما هو.")
          : "الطلب اترفض، والطالب هيشوف رسالة يكلّم الدعم.";
        REQ.noteAt = Date.now();
        if (REQ.msg) REQ.msg.textContent = kind === "ok"
          ? (wasDev
            ? "اتنقل الامتحان للجهاز الجديد ✔ قول للطالب يدوس «جرّب تفتح تاني» — نفس المحاولة والوقت الفاضل زي ما هما."
            : "اتفتحت المحاولة ✔ قول للطالب يدوس «جرّب تفتح تاني» — الوقت الفاضل زي ما هو.")
          : "الطلب اترفض، والطالب هيشوف رسالة يكلّم الدعم.";
      } else {
        var why = r && r.reason;
        if (REQ.msg) REQ.msg.textContent = why === "bad_password" ? "كلمة سر اللوحة مش مطابقة."
          : why === "unlock_failed" ? "مقدرناش نفتح المحاولة (يمكن رقمها مش صحيح). الطلب لسه معلّق."
          : why === "not_found" ? "الطلب مش موجود." : "مقدرناش ننفّذ الطلب.";
      }
      loadRequests(true);
    }).catch(function () {
      Array.prototype.forEach.call(btns, function (b) { b.disabled = false; });
      if (REQ.msg) REQ.msg.textContent = "مشكلة في الاتصال — جرّب تاني.";
    });
  }

  document.addEventListener("click", function (e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var ok = t.closest("[data-req-ok]"), no = t.closest("[data-req-no]");
    if (ok) { act(ok.getAttribute("data-req-ok"), "ok"); return; }
    if (no) { act(no.getAttribute("data-req-no"), "no"); return; }
  });

  function startRequests() {
    if (REQ.timer) return;
    REQ.timer = setInterval(function () {
      if (document.hidden) return;
      var panel = document.getElementById("panel");
      if (!panel || panel.hidden) return;
      var tabNow = document.getElementById("tab-now");
      if (!tabNow || tabNow.hidden) return;
      loadRequests(true);
    }, 60000);
    setTimeout(function () { loadRequests(false); }, 1500);
  }
  function watchPanel() {
    var panel = document.getElementById("panel");
    if (!panel || !window.MutationObserver) return;
    new MutationObserver(function () {
      if (!panel.hidden) { loadRequests(true); }
    }).observe(panel, { attributes: true, attributeFilter: ["hidden"] });
  }
  function bootRequests() { startRequests(); watchPanel(); setTimeout(function () { loadRequests(true); }, 2500); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bootRequests);
  else bootRequests();

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount);
  else mount();

  /* ---------- قفل البصمة (passkey) على الجهاز ---------- */
  function b64u(buf) {
    var b = new Uint8Array(buf), out = "";
    for (var i = 0; i < b.length; i++) out += String.fromCharCode(b[i]);
    return btoa(out).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  function unb64u(str) {
    var x = String(str).replace(/-/g, "+").replace(/_/g, "/");
    while (x.length % 4) x += "=";
    var raw = atob(x), out = new Uint8Array(raw.length);
    for (var i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
  }
  function rnd(n) {
    var a = new Uint8Array(n);
    try { (window.crypto || {}).getRandomValues && window.crypto.getRandomValues(a); } catch (e) {}
    return a;
  }
  function waOk() {
    return !!(window.PublicKeyCredential && navigator.credentials && navigator.credentials.create && navigator.credentials.get);
  }
  function lockEnabled() { return lget(LKEY) === "1" && !!lget(CKEY); }
  function enableLock() {
    if (!waOk()) return Promise.reject(new Error("unsupported"));
    var credId = lget(CKEY);
    var creating = !credId;
    var opts = creating ? {
      publicKey: {
        challenge: rnd(32),
        rp: { id: location.hostname, name: "منصة عبدالناصر حنفي" },
        user: { id: rnd(16), name: "teacher", displayName: "المعلّم" },
        pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }],
        authenticatorSelection: { authenticatorAttachment: "platform", userVerification: "required", residentKey: "preferred" },
        timeout: 60000,
        attestation: "none"
      }
    } : {
      publicKey: {
        challenge: rnd(32),
        allowCredentials: [{ type: "public-key", id: unb64u(credId) }],
        userVerification: "required",
        timeout: 60000
      }
    };
    return navigator.credentials[creating ? "create" : "get"](opts).then(function (c) {
      if (!c) throw new Error("cancelled");
      if (creating) lset(CKEY, b64u(c.rawId));
      lset(LKEY, "1");
      return true;
    });
  }
  function disableLock() { ldel(LKEY); ldel(CKEY); }
  function verifyLock() {
    var credId = lget(CKEY);
    if (!credId || !waOk()) return Promise.reject(new Error("no_cred"));
    return navigator.credentials.get({
      publicKey: {
        challenge: rnd(32),
        allowCredentials: [{ type: "public-key", id: unb64u(credId) }],
        userVerification: "required",
        timeout: 60000
      }
    }).then(function (c) { if (!c) throw new Error("cancelled"); return true; });
  }

  function lockOverlay() {
    if (document.getElementById("abnh-lock")) return;
    var st = document.createElement("style");
    st.textContent = ""
      + ".abnh-lock{position:fixed;inset:0;z-index:99999;background:linear-gradient(160deg,#0b2039,#14375f);display:flex;align-items:center;justify-content:center;padding:22px;font-family:inherit}"
      + ".abnh-lock .lk{width:100%;max-width:330px;background:#fff;border-radius:22px;padding:26px 22px;text-align:center;box-shadow:0 24px 60px rgba(0,0,0,.35)}"
      + ".abnh-lock .lk-ic{width:64px;height:64px;margin:0 auto 14px;border-radius:50%;background:#0f2b4c;display:flex;align-items:center;justify-content:center;font-size:28px}"
      + ".abnh-lock h2{margin:0 0 6px;font-size:19px;color:#0f2b4c}"
      + ".abnh-lock p{margin:0 0 16px;font-size:13.5px;color:#5b6b7f;line-height:1.7}"
      + ".abnh-lock .lk-btn{width:100%;border:0;border-radius:14px;padding:14px;font:inherit;font-weight:800;font-size:15px;background:#0f2b4c;color:#fff;cursor:pointer}"
      + ".abnh-lock .lk-btn[disabled]{opacity:.65}"
      + ".abnh-lock .lk-alt{margin-top:12px;background:none;border:0;color:#1d5fa8;font:inherit;font-size:13px;cursor:pointer;text-decoration:underline}"
      + ".abnh-lock .lk-msg{margin-top:10px;font-size:12.5px;color:#b4453a;min-height:16px}";
    document.head.appendChild(st);
    var d = document.createElement("div");
    d.className = "abnh-lock";
    d.id = "abnh-lock";
    d.innerHTML = '<div class="lk"><div class="lk-ic">🔒</div>'
      + "<h2>لوحة التحكم مقفولة</h2>"
      + "<p>دوس على البصمة عشان تدخل. كده لو حد فتح الموبايل، اللوحة مش هتفتح لوحدها.</p>"
      + '<button class="lk-btn" id="lk-go" type="button">ادخل بالبصمة</button>'
      + '<button class="lk-alt" id="lk-pw" type="button">الدخول بكلمة السر</button>'
      + '<p class="lk-msg" id="lk-msg"></p></div>';
    document.body.appendChild(d);
    /* نخبّي اللوحة واللوجين اللي ورا القفل */
    var pnl = document.getElementById("panel");
    if (pnl) pnl.hidden = true;
    var lgn = document.getElementById("login");
    if (lgn) lgn.hidden = true;
    var keep = setInterval(function () {
      if (!document.getElementById("abnh-lock")) { clearInterval(keep); return; }
      var p2 = document.getElementById("panel");
      if (p2 && !p2.hidden) p2.hidden = true;
      var l2 = document.getElementById("login");
      if (l2 && !l2.hidden) l2.hidden = true;
    }, 400);
    var go = d.querySelector("#lk-go");
    var alt = d.querySelector("#lk-pw");
    var msg = d.querySelector("#lk-msg");
    go.addEventListener("click", function () {
      go.disabled = true;
      go.textContent = "بيستنى البصمة…";
      verifyLock().then(function () {
        sset(ULKEY, "1");
        armSession(lget(PKEY) || "");
        location.reload();
      }).catch(function (e) {
        go.disabled = false;
        go.textContent = "ادخل بالبصمة";
        msg.textContent = (e && e.name === "NotAllowedError")
          ? "مفيش بصمة اتقبلت. جرّب تاني أو ادخل بكلمة السر."
          : "المتصفح مش قادر يفتح بالبصمة. استخدم كلمة السر.";
      });
    });
    alt.addEventListener("click", function () {
      d.remove();
      var pp = document.getElementById("panel");
      if (pp) pp.hidden = true;
      var l = document.getElementById("login");
      if (l) l.hidden = false;
    });
  }

  /* لو دخل بكلمة السر، الجلسة دي تبقى مفتوحة (لحد ما التاب يتقفل) */
  function watchUnlockByPassword() {
    var pnl = document.getElementById("panel");
    if (!pnl || !window.MutationObserver) return;
    new MutationObserver(function () {
      if (!pnl.hidden && lget(PKEY) && !document.getElementById("abnh-lock")) sset(ULKEY, "1");
    }).observe(pnl, { attributes: true, attributeFilter: ["hidden"] });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", watchUnlockByPassword);
  else watchUnlockByPassword();

  function mountLockCard() {
    var tab = document.getElementById("tab-settings");
    if (!tab || document.getElementById("lock-panel")) return;
    var box = document.createElement("div");
    box.className = "panel";
    box.id = "lock-panel";
    var on = lockEnabled();
    if (!document.getElementById("abnh-lockstyle")) {
      var st2 = document.createElement("style");
      st2.id = "abnh-lockstyle";
      st2.textContent = ""
        + "#lock-panel .lk-hint{margin:0 0 10px;font-size:12.5px;line-height:1.8;color:#5b6b7f}"
        + "#lock-panel .lk-state{margin:0 0 12px;font-size:13px;font-weight:800;color:#0f2b4c}"
        + "#lock-panel .lk-msg{margin:10px 0 0;font-size:12.5px;line-height:1.7;color:#b4453a}";
      document.head.appendChild(st2);
    }
    box.innerHTML = '<h3>الدخول بالبصمة</h3>'
      + '<p class="lk-hint">اللوحة بتفضل مفتوحة على الجهاز ده، وبصمة الإصبع بتحميها. لو حد فتح الموبايل مش هيقدر يدخل من غير بصمتك.</p>'
      + '<p class="lk-state" id="lock-state"></p>'
      + '<button class="btn btn-primary btn-block" type="button" id="lock-toggle"></button>'
      + '<p class="lk-msg" id="lock-msg"></p>';
    tab.insertBefore(box, tab.firstChild);
    var btn = box.querySelector("#lock-toggle");
    var stt = box.querySelector("#lock-state");
    var msg = box.querySelector("#lock-msg");
    function paint() {
      var isOn = lockEnabled();
      stt.textContent = isOn ? "مفعّل على الجهاز ده ✓" : "مقفول دلوقتي — أي حد يفتح الموبايل بيدخل اللوحة على طول.";
      btn.textContent = isOn ? "اقفل الدخول بالبصمة" : "فعّل الدخول بالبصمة";
      btn.className = "btn " + (isOn ? "btn-line" : "btn-primary") + " btn-block";
      if (!waOk()) { stt.textContent = "المتصفح ده مش بيدعم البصمة."; btn.hidden = true; }
    }
    paint();
    btn.addEventListener("click", function () {
      msg.textContent = "";
      if (lockEnabled()) {
        disableLock();
        paint();
        msg.textContent = "اتقفل. لو حبيت ترجع تفعّله دوس تاني.";
        return;
      }
      btn.disabled = true;
      enableLock().then(function () {
        sdel(ULKEY);
        paint();
        msg.textContent = "تمام، المرة الجاية هتدخل بالبصمة.";
      }).catch(function (e) {
        msg.textContent = (e && e.name === "NotAllowedError")
          ? "البصمة اتلغت أو الجهاز مش مسجّل بصمة."
          : "مقدرناش نفعّل البصمة على المتصفح ده.";
      }).then(function () { btn.disabled = false; });
    });
  }
  setInterval(mountLockCard, 1500);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mountLockCard);
  else mountLockCard();

  /* القفل بيظهر بس لو مفعّل ولسه ماتفتحش بالبصمة في الجلسة دي */
  if (lockOn) {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", lockOverlay);
    else lockOverlay();
  }
})();
