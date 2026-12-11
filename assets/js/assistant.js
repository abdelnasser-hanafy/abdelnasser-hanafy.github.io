/* المساعد — بوت خاص بالمعلّم ورا كلمة سر اللوحة وكود المالك */
(function () {
  "use strict";
  var CFG = window.SUPABASE || {};
  var FN = CFG.url + "/functions/v1/teacher-ai";
  var TKEY = "abnh.assistant.tok";
  var st = { tok: null, mode: "help", msgs: [], busy: false, ready: false, img: "", dayLeft: null };

  function el(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]; }); }
  function tok() { try { return st.tok || sessionStorage.getItem(TKEY) || ""; } catch (e) { return st.tok || ""; } }
  function setTok(t) { st.tok = t; try { sessionStorage.setItem(TKEY, t); } catch (e) {} }
  function clearTok() { st.tok = null; try { sessionStorage.removeItem(TKEY); } catch (e) {} }

  function rpc(fn, body) {
    return fetch(CFG.url + "/rest/v1/rpc/" + fn, {
      method: "POST",
      headers: { apikey: CFG.key, Authorization: "Bearer " + CFG.key, "Content-Type": "application/json" },
      body: JSON.stringify(body || {})
    }).then(function (r) { return r.text().then(function (t) { var d; try { d = JSON.parse(t); } catch (e) { d = t; } if (!r.ok) throw new Error(t || r.status); return d; }); });
  }

  function ensureToken() {
    if (tok()) return Promise.resolve(tok());
    var pw = "";
    try { pw = sessionStorage.getItem("abnh.admin.pw") || ""; } catch (e) {}
    if (!pw) return Promise.reject(new Error("session"));
    return rpc("admin_session_create", { p_password: pw }).then(function (d) {
      if (!d || !d.ok) throw new Error("session");
      setTok(d.token); return d.token;
    });
  }

  function panel(html) { el("asst-body").innerHTML = html; }

  function gateScreen(kind, info) {
    if (kind === "no_pass") {
      panel('<div class="panel asst-gate">' +
        "<h3>كود المالك — أول مرة</h3>" +
        "<p>ده كود خاص بيك إنت بس، غير كلمة سر اللوحة. بساعدك مش هيقبل أي أمر من غيره. اكتبه من 8 حروف أو أرقام على الأقل، واحفظه في مكان آمن.</p>" +
        '<label class="field"><span>كود المالك الجديد</span><input type="password" id="asst-new" autocomplete="new-password"></label>' +
        '<label class="field"><span>تأكيد الكود</span><input type="password" id="asst-new2" autocomplete="new-password"></label>' +
        '<p class="form-error" id="asst-err"></p>' +
        '<button class="btn btn-primary btn-block" type="button" id="asst-setup">حفظ الكود وفتح المساعد</button></div>');
      el("asst-setup").onclick = function () {
        var a = el("asst-new").value.trim(), b = el("asst-new2").value.trim();
        if (a.length < 8) return err("الكود لازم 8 حروف أو أرقام على الأقل.");
        if (a !== b) return err("الكود والتأكيد مش زي بعض.");
        el("asst-setup").disabled = true;
        rpc("assistant_owner_setup", { p_token: tok(), p_pass: a }).then(function (d) {
          if (d && d.ok) { chatScreen(); } else { el("asst-setup").disabled = false; err(d && d.reason === "exists" ? "الكود متسجل قبل كده." : "مش عارف أحفظ الكود، جرّب تاني."); }
        }).catch(function () { el("asst-setup").disabled = false; err("مش عارف أحفظ الكود، جرّب تاني."); });
      };
    } else {
      var lock = info && info.locked_until ? new Date(info.locked_until) : null;
      var msg = lock && lock > new Date()
        ? "المساعد مقفول لحد " + lock.toLocaleTimeString("ar-EG-u-nu-latn", { hour: "2-digit", minute: "2-digit" }) + " بسبب محاولات غلط."
        : "اكتب كود المالك عشان بساعدك يقبل أوامرك. الكود ده ليك إنت بس، ومحدش يقدر يدّي بساعدك أمر من غيره.";
      panel('<div class="panel asst-gate"><h3>بساعدك مقفول</h3><p>' + esc(msg) + "</p>" +
        (lock && lock > new Date() ? "" :
          '<label class="field"><span>كود المالك</span><input type="password" id="asst-pass" autocomplete="current-password"></label>' +
          '<p class="form-error" id="asst-err"></p>' +
          '<button class="btn btn-primary btn-block" type="button" id="asst-unlock">فتح المساعد</button>') + "</div>");
      if (el("asst-unlock")) el("asst-unlock").onclick = function () {
        var p = el("asst-pass").value;
        if (!p) return err("اكتب الكود.");
        el("asst-unlock").disabled = true;
        rpc("assistant_owner_verify", { p_token: tok(), p_pass: p }).then(function (d) {
          if (d && d.ok) return chatScreen();
          el("asst-unlock").disabled = false;
          if (d && d.reason === "locked") return init();
          if (d && d.reason === "wrong") return err("الكود غلط. فاضلك " + (d.fails_left == null ? 4 : d.fails_left) + " محاولات قبل القفل.");
          err("مش عارف أتحقق من الكود، جرّب تاني.");
        }).catch(function () { el("asst-unlock").disabled = false; err("مش عارف أتحقق من الكود، جرّب تاني."); });
      };
    }
  }
  function err(m) { var e = el("asst-err"); if (e) e.textContent = m; }

  var MODES = [
    { id: "help", name: "إدارة المنصة", hint: "اسألني عن أي حاجة في المنصة أو إدارة الامتحانات والطلاب." },
    { id: "exam", name: "كتابة أسئلة", hint: "اكتب الدرس أو الفكرة وأنا أطلعلك أسئلة بأربع اختيارات ودرجة مقترحة." },
    { id: "lesson", name: "شرح درس", hint: "قوللي الدرس وأنا أكتبلك شرح جاهز تنشره للطلاب." }
  ];

  function chatScreen() {
    st.ready = true;
    panel('<div class="asst-modes" id="asst-modes">' + MODES.map(function (m) {
      return '<button type="button" class="asst-mode' + (m.id === st.mode ? " on" : "") + '" data-mode="' + m.id + '">' + m.name + "</button>";
    }).join("") + "</div>" +
      '<div class="asst-log" id="asst-log"></div>' +
      '<div class="asst-attach" id="asst-attach" hidden><img id="asst-thumb" alt=""><button type="button" class="asst-x" id="asst-x" aria-label="شيل الصورة">✕</button></div>' +
      '<div class="asst-input">' +
        '<button class="asst-clip" type="button" id="asst-clip" aria-label="إرفاق صورة">📷</button>' +
        '<input type="file" id="asst-file" accept="image/*" class="asst-file" tabindex="-1">' +
        '<textarea id="asst-text" rows="2" placeholder="اكتب طلبك… أو ارفق صورة"></textarea>' +
        '<button class="btn btn-primary" type="button" id="asst-send">إرسال</button></div>' +
      '<p class="asst-foot muted" id="asst-foot">بساعدك بيشتغل بحصة مجانية يومية. اللي يكتبه للمراجعة، مش بيتنشر لوحده. الصورة بتتحسب ٣ رسايل من الحصة.</p>');
    el("asst-modes").onclick = function (e) {
      var b = e.target.closest("[data-mode]"); if (!b) return;
      st.mode = b.getAttribute("data-mode"); st.msgs = [];
      chatScreen();
    };
    el("asst-send").onclick = send;
    el("asst-clip").onclick = function () { el("asst-file").click(); };
    el("asst-file").onchange = function (e) {
      var f = e.target.files && e.target.files[0];
      e.target.value = "";
      if (!f) return;
      if (String(f.type || "").indexOf("image/") !== 0) { alert("الملف لازم يكون صورة."); return; }
      shrink(f, function (dataUrl) {
        if (!dataUrl) { alert("مش عارف أقرا الصورة دي. جرّب صورة تانية."); return; }
        st.img = dataUrl; paintAttach();
      });
    };
    el("asst-x").onclick = function () { st.img = ""; paintAttach(); };
    paintAttach();
    el("asst-text").onkeydown = function (e) { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } };
    paint();
  }

  function paintAttach() {
    var wrap = el("asst-attach"), th = el("asst-thumb");
    if (!wrap || !th) return;
    if (st.img) { th.src = st.img; wrap.hidden = false; } else { th.removeAttribute("src"); wrap.hidden = true; }
  }

  function paint() {
    var log = el("asst-log"); if (!log) return;
    var hint = MODES.filter(function (m) { return m.id === st.mode; })[0].hint;
    log.innerHTML = st.msgs.length ? st.msgs.map(function (m) {
      var pic = m.image ? '<img class="asst-pic" src="' + m.image + '" alt="">' : "";
      var txt = m.content ? esc(m.content).replace(/\*\*/g, "").replace(/^#+\s*/gm, "").replace(/\n/g, "<br>") : "";
      return '<div class="asst-msg ' + m.role + '"><div class="asst-bubble">' + pic + (txt ? '<div class="asst-txt">' + txt + "</div>" : "") + "</div></div>";
    }).join("") : '<p class="asst-hint muted">' + esc(hint) + "</p>";
    if (st.busy) log.innerHTML += '<div class="asst-msg assistant"><div class="asst-bubble typing">بيكتب…</div></div>';
    log.scrollTop = log.scrollHeight;
  }

  function send() {
    var box = el("asst-text"); if (!box) return;
    var text = box.value.trim();
    if ((!text && !st.img) || st.busy) return;
    st.msgs.push({ role: "user", content: text, image: st.img || "" });
    box.value = ""; st.img = ""; paintAttach(); st.busy = true; paint();
    callFn().then(function (d) {
      st.busy = false;
      if (d && d.text) { st.msgs.push({ role: "assistant", content: d.text }); }
      else if (d && d.error === "quota") { st.msgs.push({ role: "assistant", content: d.text || "خلصت حصة بساعدك المجانية دلوقتي." }); }
      else if (d && (d.error === "owner" || d.error === "no_pass")) { st.busy = false; clearTok(); return init(); }
      else if (d && d.error === "session") { st.busy = false; clearTok(); return init(); }
      else if (d && d.error === "minute") { st.msgs.push({ role: "assistant", content: "بسرعة شوية — بساعدك بياخد 8 رسايل في الدقيقة. استنى لحظة وجرّب." }); }
      else if (d && d.error === "day") { st.msgs.push({ role: "assistant", content: "خلصت حصة النهارده (40 رسالة). الحصة بتتجدد بكرة." }); }
      else { st.msgs.push({ role: "assistant", content: "حصلت مشكلة في الاتصال ببساعدك. جرّب تاني." }); }
      if (d && typeof d.day_left === "number") { st.dayLeft = d.day_left; }
      paintQuota();
      paint();
    }).catch(function () {
      st.busy = false; st.msgs.push({ role: "assistant", content: "مش عارف أوصل ببساعدك دلوقتي. اتأكد من النت وجرّب تاني." }); paint();
    });
  }

  function callFn() {
    return ensureToken().then(function (t) {
      return fetch(FN, {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: CFG.key, Authorization: "Bearer " + CFG.key },
        body: JSON.stringify({ token: t, mode: st.mode, messages: st.msgs })
      }).then(function (r) { return r.json(); });
    });
  }

  function paintQuota() {
    var f = el("asst-foot");
    if (!f) return;
    if (st.dayLeft === null) {
      f.textContent = "بساعدك بيشتغل بحصة مجانية يومية. اللي يكتبه للمراجعة، مش بيتنشر لوحده. الصورة بتتحسب ٣ رسايل من الحصة.";
      return;
    }
    f.textContent = "فاضل " + st.dayLeft + " من 40 رسالة النهارده · الصورة بتتحسب ٣ · اللي يكتبه للمراجعة، مش بيتنشر لوحده.";
  }

  /* تصغير الصورة قبل الإرسال: أقصى عرض 1600 بكسل وأقل من 1 ميجا، وبتفضل واضحة لصفحة كتاب */
  function shrink(file, cb) {
    var fr = new FileReader();
    fr.onload = function () {
      var im = new Image();
      im.onload = function () {
        var maxW = 1600, w = im.width, h = im.height;
        if (w > maxW) { h = Math.round(h * maxW / w); w = maxW; }
        if (h > 2200) { w = Math.round(w * 2200 / h); h = 2200; }
        var c = document.createElement("canvas");
        c.width = w; c.height = h;
        var g = c.getContext("2d");
        g.fillStyle = "#fff"; g.fillRect(0, 0, w, h);
        g.drawImage(im, 0, 0, w, h);
        var q = 0.88, out = "";
        for (var i = 0; i < 6; i++) {
          try { out = c.toDataURL("image/jpeg", q); } catch (e) { out = ""; }
          if (!out) break;
          if (out.length <= 1350000) break;
          q -= 0.12;
          if (q < 0.5) q = 0.5;
        }
        cb(out && out.indexOf("data:image/") === 0 ? out : "");
      };
      im.onerror = function () { cb(""); };
      im.src = fr.result;
    };
    fr.onerror = function () { cb(""); };
    fr.readAsDataURL(file);
  }

  function init() {
    ensureToken().then(function () { return rpc("assistant_owner_status", { p_token: tok() }); })
      .then(function (s) {
        if (!s || !s.ok) { clearTok(); throw new Error("session"); }
        if (!s.has_pass) return gateScreen("no_pass");
        if (!s.owner_ok) return gateScreen("locked", s);
        chatScreen();
      })
      .catch(function () {
        panel('<div class="panel asst-gate"><h3>محتاج تدخل اللوحة الأول</h3><p>بساعدك بيفتح جوه اللوحة وبعد كلمة سرها. سجّل خروج ودخول تاني وجرّب.</p></div>');
      });
  }

  window.ASSISTANT = { init: init };

  document.addEventListener("DOMContentLoaded", function () {
    var openBtn = el("open-asst");
    if (openBtn) openBtn.addEventListener("click", function () {
      var b = document.querySelector('.atab[data-tab="assistant"]');
      if (b) b.click();
    });
    var tabBtn = document.querySelector('.atab[data-tab="assistant"]');
    if (tabBtn) tabBtn.addEventListener("click", function () { if (!st.ready) init(); });
    var changeForm = el("asst-change-form");
    if (changeForm) changeForm.addEventListener("submit", function (e) {
      e.preventDefault();
      var out = el("asst-change-msg"); out.textContent = "";
      var oldp = el("asst-old").value, np = el("asst-newp").value;
      ensureToken().then(function () {
        return rpc("assistant_owner_change", { p_token: tok(), p_old: oldp, p_new: np });
      }).then(function (d) {
        if (d && d.ok) { out.textContent = "اتغيّر. الكود الجديد شغال من دلوقتي."; changeForm.reset(); }
        else if (d && d.reason === "wrong") out.textContent = "الكود الحالي غلط.";
        else if (d && d.reason === "weak") out.textContent = "الكود الجديد لازم 8 حروف أو أرقام على الأقل.";
        else if (d && d.reason === "locked") out.textContent = "مقفول مؤقتًا بسبب محاولات غلط. استنى شوية.";
        else out.textContent = "مش عارف أغيّره دلوقتي، جرّب تاني.";
      }).catch(function () { out.textContent = "مش عارف أغيّره دلوقتي، جرّب تاني."; });
    });
  });
})();
