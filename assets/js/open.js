/* صفحة الامتحان
   بتشتغل على نوعين: امتحان مستقل (?e=) أو امتحان درس (?l=).
   أي حد بيفتح اللينك بيكتب اسمه ومجموعته (لو الامتحان مفتوح للكل)، يمتحن سؤال ورا سؤال، ويشوف درجته.
   الدرجة بتتحسب على السيرفر. */

(function () {
  "use strict";

  var mount = document.getElementById("open-mount");
  var params = new URLSearchParams(location.search);
  var lessonId = params.get("l") || params.get("lesson") || "";
  var examId = params.get("e") || params.get("exam") || "";
  var linkTok = params.get("t") || params.get("tok") || "";
  var kind = examId ? "exam" : "";
  var previewTok = params.get("pv") || "";
  var PREVIEW = !!previewTok;
  /* لينكات امتحان الدرس القديمة (open.html?l=…) مابقيتش تفتح امتحان */
  var legacyLessonLink = !examId && !!lessonId;
  var targetId = examId;
  /* لينك بكود ثابت: بنجيب الامتحان من الكود قبل أي حاجة */
  if (linkTok && !examId) { kind = "exam"; }

  var cfg = null, attempt = null, questions = [], answers = [], fb = [], essays = {}, cur = 0;
  var reviewMode = false;

  /* ---------- حفظ محلي: إجابات الطالب على جهازه ----------
     كل إجابة بتتسجل في المتصفح لحظة اختيارها، ومعاها الوقت الفاضل ورقم السؤال.
     لو الصفحة اتعملها refresh أو الموبايل قفل أو النت قطع، كل حاجة بترجع زي ما هي. */
  var LKEY = (examId || linkTok) ? "abnh.lx." + (examId || "t:" + linkTok) : "";
  var LOCAL_TTL = 3 * 24 * 60 * 60 * 1000;
  var SYNC = { failed: false, submitting: false, timer: null, retrySave: null, pushNow: false, offline: false };
  var pushSaveRef = null;

  function lstore() { try { return window.localStorage; } catch (e) { return null; } }
  function lread() {
    if (!LKEY) return null;
    var st = lstore(); if (!st) return null;
    try {
      var raw = st.getItem(LKEY); if (!raw) return null;
      var o = JSON.parse(raw);
      if (!o || typeof o !== "object") return null;
      if (o.at && (Date.now() - o.at) > LOCAL_TTL) { try { st.removeItem(LKEY); } catch (e2) {} return null; }
      return o;
    } catch (e) { return null; }
  }
  function lwrite(o) {
    if (!LKEY || !o) return false;
    var st = lstore(); if (!st) return false;
    try { o.at = Date.now(); st.setItem(LKEY, JSON.stringify(o)); return true; } catch (e) { return false; }
  }

  /* لقطة من حالة الامتحان بتتكتب على الجهاز */
  function snapshot(state) {
    if (PREVIEW || !LKEY) return null;
    var old = lread() || {};
    var live = questions.length > 0;
    var o = {
      v: 1,
      exam: examId || old.exam || "",
      attempt: attempt || old.attempt || null,
      name: resShow || resName || old.name || "",
      group: resGroup || old.group || "",
      title: (cfg && cfg.title) || old.title || "",
      minutes: (cfg && cfg.minutes) || old.minutes || 15,
      questions: live ? questions.map(function (q, i) {
        return { q: q.q, type: q.type || "mcq", options: q.options || [], points: q.points || 1,
          image: q.image || "", media: q.media || {}, why_media: q.why_media || {}, why: q.why || "",
          slot: q.slot == null ? i : q.slot };
      }) : (old.questions || []),
      answers: live ? packAnswers() : (old.answers || []),
      essays: live ? packEssays() : (old.essays || {}),
      cur: live ? cur : (old.cur || 0),
      endsAt: endsAt || old.endsAt || 0,
      startedAt: startedAt || old.startedAt || 0,
      state: state || old.state || "active",
      subId: old.subId || "",
      payload: old.payload || null
    };
    lwrite(o);
    return o;
  }

  /* سطر صغير فوق كارت الامتحان */
  function setBar(show, text) {
    var b = document.getElementById("qz-localbar");
    if (!show) { if (b && b.parentNode) b.parentNode.removeChild(b); return; }
    if (!b) {
      b = document.createElement("div");
      b.id = "qz-localbar";
      b.className = "qz-localbar";
      var card = (mount && mount.querySelector && mount.querySelector(".open-card")) || mount;
      if (card && card.insertBefore) card.insertBefore(b, card.firstChild);
    }
    b.textContent = text || "إجاباتك محفوظة على جهازك — هتتسلّم أول ما النت يرجع";
  }
  function refreshBar() {
    var loc = lread();
    var pending = !!(loc && loc.state === "submitting");
    var off = (navigator.onLine === false) || SYNC.failed || SYNC.offline;
    setBar(pending || off);
  }

  /* ---------- التسليم في الطابور: بيتعاد لوحده لما النت يرجع ---------- */
  function queueSubmit() {
    if (PREVIEW || !LKEY) return;
    var loc = snapshot("submitting");
    if (!loc) return;
    loc.state = "submitting";
    loc.payload = { answers: packAnswers(), essays: packEssays() };
    if (!loc.subId) loc.subId = "s" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    lwrite(loc);
    refreshBar();
    scheduleRetry(2500);
  }
  function scheduleRetry(ms) {
    if (SYNC.timer) { clearTimeout(SYNC.timer); SYNC.timer = null; }
    SYNC.timer = setTimeout(tryQueued, ms || 6000);
  }
  function tryQueued() {
    SYNC.timer = null;
    var loc = lread();
    if (!loc || loc.state !== "submitting" || !loc.attempt) { refreshBar(); return; }
    if (SYNC.submitting) { scheduleRetry(4000); return; }
    if (navigator.onLine === false) { scheduleRetry(6000); return; }
    var fn = window.REMOTE && window.REMOTE.examSubmit;
    if (!fn) { scheduleRetry(8000); return; }
    SYNC.submitting = true;
    var pl = loc.payload || { answers: loc.answers || [], essays: loc.essays || {} };
    fn(loc.attempt, pl.answers || [], pl.essays || {}).then(function (r) {
      SYNC.submitting = false;
      if (r && (r.ok || r.result)) { markDone(r.result || r); return; }
      if (r && (r.reason === "done" || r.reason === "expired")) {
        loc.state = "done"; lwrite(loc); showLocalDone(loc); return;
      }
      if (r && (r.reason === "locked" || r.reason === "no_attempts" || r.reason === "bad_name")) {
        loc.state = "error"; loc.reason = r.reason; lwrite(loc); showErrorScreen(loc); return;
      }
      scheduleRetry(8000);
    }).catch(function () {
      SYNC.submitting = false;
      SYNC.failed = true;
      refreshBar();
      scheduleRetry(6000);
    });
  }
  function markDone(r) {
    if (SYNC.timer) { clearTimeout(SYNC.timer); SYNC.timer = null; }
    var loc = lread() || {};
    lwrite({ v: 1, exam: loc.exam || examId || "", attempt: loc.attempt || attempt || null,
      name: loc.name || resName || "", group: loc.group || resGroup || "",
      title: (cfg && cfg.title) || loc.title || "", state: "done",
      score: (r && r.score != null) ? r.score : null, total: (r && r.total != null) ? r.total : null });
    if (!cfg) cfg = { title: loc.title || "", minutes: loc.minutes || 15, count: 0, marks: 0, show_feedback: true };
    if (!resName) { resName = loc.name || ""; resShow = resName; }
    if (!resGroup) resGroup = loc.group || "";
    submitted = true;
    SYNC.failed = false;
    SYNC.offline = false;
    if (tick) { clearInterval(tick); tick = null; }
    if (beat) { clearInterval(beat); beat = null; }
    renderResult(r, !!(r && r.late));
    if (kind === "exam" && !PREVIEW && attempt && window.REMOTE.examReview && r && !r.review) {
      window.REMOTE.examReview(attempt).then(function (rv) {
        if (!rv || !rv.ok || !rv.allowed || !rv.review) return;
        r.review = rv.review;
        renderResult(r, !!(r && r.late));
      }).catch(function () {});
    }
  }
  function showLocalDone(loc) {
    var sc = (loc && loc.score != null && loc.total != null) ? loc.score + " / " + loc.total : "";
    msgBoxHTML("إنت سلّمت الامتحان ده",
      (sc ? 'درجتك المسجلة: <b dir="ltr">' + esc(sc) + "</b>. " : "") +
      "التسليم اتسجل عند المعلّم. لو محتاج تعيد المحاولة، " + supportA() + ".",
      '<a class="btn btn-line" href="index.html">رجوع للمنصة</a>');
  }
  function showErrorScreen(loc) {
    msgBoxHTML("التسليم ما تمّش",
      "إجاباتك محفوظة على جهازك، بس السيرفر رفض التسليم" +
      (loc && loc.reason === "locked" ? " لأن المحاولة مقفولة" : "") + ". " + supportA() + " عشان يفتحهالك.",
      '<a class="btn btn-line" href="index.html">رجوع للمنصة</a>');
  }
  function restoreLocal(loc) {
    if (!loc) return;
    cfg = cfg || { kind: "exam", id: targetId || loc.exam || "", title: loc.title || "", chapter: "",
      ask_name: true, count: (loc.questions || []).length, marks: 0, minutes: loc.minutes || 15,
      show_feedback: true, access_mode: "anyone", state: "open", random_order: false };
    if (loc.title && !cfg.title) cfg.title = loc.title;
    attempt = loc.attempt || attempt || null;
    resName = loc.name || resName || "";
    resShow = resName;
    resGroup = loc.group || resGroup || "";
    if ((loc.questions || []).length) {
      questions = loc.questions.map(function (q, i) {
        return { q: q.q, type: q.type || "mcq", options: q.options || [], points: q.points || 1,
          image: q.image || "", media: q.media || {}, why_media: q.why_media || {}, why: q.why || "",
          slot: q.slot == null ? i : q.slot };
      });
      answers = questions.map(function (q, i) {
        var v = (loc.answers || [])[q.slot == null ? i : q.slot];
        return (v === null || v === undefined) ? null : Number(v);
      });
      essays = {};
      Object.keys(loc.essays || {}).forEach(function (k) {
        var s2 = Number(k), idx = -1;
        for (var z = 0; z < questions.length; z++) { if (questions[z].slot === s2) { idx = z; break; } }
        if (idx >= 0) essays[idx] = loc.essays[k] || "";
      });
    }
    startedAt = loc.startedAt || Date.now();
    endsAt = loc.endsAt || (startedAt + (loc.minutes || 15) * 60000);
    startLeft = Math.max(0, Math.round((endsAt - Date.now()) / 1000));
    if (window.SUPPORT) { SUPPORT.setExam((cfg && cfg.title) || ""); SUPPORT.setName(resName); SUPPORT.setGroup(resGroup); }
  }
  function offlineQuiz(loc) {
    restoreLocal(loc);
    if (!questions.length) { showLocalDone(loc); return; }
    SYNC.offline = true;
    resumed = true;
    cur = Math.min(Math.max(0, Number(loc.cur) || 0), questions.length - 1);
    renderQuiz();
    bigAlert("النت مش واصل · إجاباتك بتتحفظ على جهازك وهتترفع أول ما يرجع.", "warn", 7000);
  }
  function resumePending(loc) {
    restoreLocal(loc);
    submitted = true;
    mount.innerHTML = '<div class="open-card">' +
      '<div class="panel open-msg">' +
        '<div class="open-msg-icon" aria-hidden="true">!</div>' +
        "<h2>إجاباتك محفوظة على جهازك</h2>" +
        "<p>التسليم لسه ما وصلش للسيرفر لأن النت كان قاطع. إجاباتك كلها محفوظة، وهتتسلّم لوحدها أول ما النت يرجع — من غير ما تبدأ من الأول.</p>" +
        '<div class="open-msg-actions">' +
          '<button class="btn btn-blue" type="button" id="q-retry">جرّب تسلّم دلوقتي</button>' +
          '<a class="btn btn-line" href="index.html">رجوع للمنصة</a>' +
        "</div>" +
        supportRow() +
      "</div></div>";
    setBar(true);
    var b = document.getElementById("q-retry");
    if (b) b.addEventListener("click", function () {
      b.disabled = true;
      tryQueued();
      setTimeout(function () { b.disabled = false; }, 4000);
    });
    scheduleRetry(800);
  }

  window.addEventListener("online", function () {
    SYNC.failed = false;
    var loc = lread();
    if (loc && loc.state === "submitting") { scheduleRetry(400); return; }
    if (SYNC.offline) {
      SYNC.offline = false;
      if (pushSaveRef) { try { pushSaveRef(true); } catch (e) {} }
      bigAlert("النت رجع · إجاباتك بتترفع للسيرفر.", "cheer", 5000);
    }
    refreshBar();
  });
  window.addEventListener("offline", function () { SYNC.offline = true; refreshBar(); });

  /* ترتيب الأسئلة: لو الامتحان بترتيب عشوائي، كل طالب بيشوف ترتيب مختلف.
     الإجابات بتتحفظ في مكانها الأصلي (slot) عشان التصحيح والتقارير تفضل مظبوطة. */
  function orderQuestions(list, aid, shuffle) {
    list.forEach(function (q, i) { q.slot = i; });
    if (!shuffle) return list;
    var key = "abnh.qord." + (aid || "x"), order = null;
    try { order = JSON.parse(localStorage.getItem(key) || "null"); } catch (e) { order = null; }
    var good = order && order.length === list.length && order.every(function (v) {
      return typeof v === "number" && v >= 0 && v < list.length;
    });
    if (!good) {
      order = list.map(function (q, i) { return i; });
      for (var i = order.length - 1; i > 0; i--) {
        var j = Math.floor(Math.random() * (i + 1));
        var t = order[i]; order[i] = order[j]; order[j] = t;
      }
      try { localStorage.setItem(key, JSON.stringify(order)); } catch (e) {}
    }
    return order.map(function (s2) { return list[s2]; });
  }

  function packAnswers() {
    var out = questions.map(function () { return null; });
    questions.forEach(function (q, i) { out[q.slot == null ? i : q.slot] = answers[i]; });
    return out;
  }

  function packEssays() {
    var out = {};
    questions.forEach(function (q, i) {
      var v = essays[i];
      if (v != null && String(v).trim() !== "") out[q.slot == null ? i : q.slot] = v;
    });
    return out;
  }
  var startedAt = 0, tick = null, submitted = false, resName = "", resShow = "", resGroup = "", endsAt = 0;
  var lastLeaveAt = 0;   /* آخر خروج محسوب — عشان الخروج الواحد مايتحسبش مرتين */
  var wmEl = null, guardBound = false, lockedScreen = false, lockHook = null;
  var startLeft = null, resumed = false, saveTimer = null, lastSave = 0, beat = null, pvQuestions = null;

  var SLOGAN = "الأحياء سهلة… متصعبهاش";
  var CHEERS_START = (window.CHEERS && window.CHEERS.start) || [
    "بالتوفيق يا بطل · خد نفس عميق وابدأ.",
    "إنت جاهز · اقرا السؤال مرتين وبعدين جاوب.",
    "يلا بينا · " + SLOGAN + ".",
    "هدوء وركّز · كل سؤال بخطوة.",
    "ثق في نفسك · إنت ذاكرت وعارف."
  ];
  var CHEERS_RESULT = {
    high: ["ماشاء الله · مستواك ثابت، كمّل كده.", "أداء ممتاز · خليك فاكر إن " + SLOGAN + ".", "شغل نضيف · إنت فهمان الدرس كويس."],
    mid: ["كويس · شوية مراجعة وتوصل للدرجة الكاملة.", "قريب · راجع الأسئلة اللي تحت وهتلاقي الفرق.", "مستواك في السكة · كمّل بنفس الروح."],
    low: ["متزعلش · " + SLOGAN + "، راجع الدرس وارجع تاني.", "دي بداية مش نهاية · شوف الشرح تاني وجرّب.", "كل محاولة بتعلّمك حاجة · متسيبش الموضوع."]
  };
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }

  function bigAlert(text, kind, hold) {
    var old = document.getElementById("qz-alert");
    if (old) old.remove();
    var el = document.createElement("div");
    el.id = "qz-alert";
    el.className = "qz-alert " + (kind || "info");
    el.setAttribute("role", "alert");
    el.innerHTML = '<span class="qz-alert-ic" aria-hidden="true">' +
      (kind === "cheer" ? ICON.check : "!") + "</span><span class=\"qz-alert-txt\">" + esc(text) + "</span>";
    document.body.appendChild(el);
    try { if (navigator.vibrate) navigator.vibrate(kind === "cheer" ? 25 : [80, 60, 80]); } catch (e) {}
    requestAnimationFrame(function () { el.classList.add("in"); });
    setTimeout(function () {
      el.classList.remove("in");
      setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 400);
    }, hold || 4200);
  }

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function pct(a, b) { return b ? Math.round((a / b) * 100) : 0; }
  function two(n) { return (n < 10 ? "0" : "") + n; }
  function clock(sec) {
    sec = Math.max(0, Math.floor(sec));
    var m = Math.floor(sec / 60), s = sec % 60;
    if (m >= 120) return Math.floor(m / 60) + ":" + two(m % 60) + ":" + two(s);
    return m + ":" + two(s);
  }
  function when(v) {
    if (!v) return "";
    try {
      var d = new Date(v);
      return d.toLocaleDateString("ar-EG-u-nu-latn", { day: "2-digit", month: "2-digit" }) + " · " +
        d.toLocaleTimeString("ar-EG-u-nu-latn", { hour: "2-digit", minute: "2-digit" });
    } catch (e) { return ""; }
  }
  function msgBox(title, text, action) {
    mount.innerHTML = '<div class="panel open-msg">' +
      '<div class="open-msg-icon" aria-hidden="true">!</div>' +
      "<h2>" + esc(title) + "</h2><p>" + esc(text) + "</p>" +
      (action ? '<div class="open-msg-actions">' + action + "</div>" : "") + "</div>";
  }
  function msgBoxHTML(title, html, action) {
    mount.innerHTML = '<div class="panel open-msg">' +
      '<div class="open-msg-icon" aria-hidden="true">!</div>' +
      "<h2>" + esc(title) + "</h2><p>" + html + "</p>" +
      (action ? '<div class="open-msg-actions">' + action + "</div>" : "") + "</div>";
  }
  /* ---------- «الدعم معاك»: واتساب المستر برسالة جاهزة ---------- */
  var WA_PHONE = "201558529716";
  var WA_ICON = '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" fill="currentColor">' +
    '<path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.6-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.1-.2 0-.4.1-.5l.5-.6c.1-.2.1-.3 0-.5l-.7-1.7c-.1-.3-.3-.3-.5-.3h-.5c-.2 0-.5.1-.7.4-.3.3-.9.9-.9 2.1 0 1.2.9 2.4 1 2.6.1.2 1.7 2.7 4.2 3.7 2.1.8 2.5.7 2.9.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.1-1.2 0-.1-.1-.1-.3-.2Z"/></svg>';
  function waLink(text) { return "https://wa.me/" + WA_PHONE + "?text=" + encodeURIComponent(text); }
  function supportMsg() {
    var t = "السلام عليكم م/ سعيد،";
    t += (cfg && cfg.title) ? " عندي مشكلة في امتحان " + cfg.title : " عندي مشكلة في المنصة";
    var nm = resShow || resName;
    if (nm) t += " — اسمي: " + nm;
    return t;
  }
  function supportHref() { return waLink(supportMsg()); }
  function reentryHref() {
    var t = "السلام عليكم م/ سعيد، محاولتي مقفولة في امتحان " + ((cfg && cfg.title) || "");
    var nm = resShow || resName;
    if (nm) t += " — اسمي: " + nm;
    if (resGroup) t += " — مجموعتي: " + resGroup;
    t += " — ممكن تدخلني؟";
    return waLink(t);
  }
  /* ---------- طلب إعادة دخول: بيتسجل في جدول الطلبات + واتساب ---------- */
  var REQPOLL = { timer: null, tries: 0, slow: false };
  function sbRpc(fn, body) {
    var c = window.SUPABASE || {};
    if (!c.url || !c.key) return Promise.reject(new Error("no-config"));
    return fetch(String(c.url).replace(/\/+$/, "") + "/rest/v1/rpc/" + fn, {
      method: "POST",
      headers: { apikey: c.key, Authorization: "Bearer " + c.key, "Content-Type": "application/json" },
      body: JSON.stringify(body || {})
    }).then(function (r) {
      return r.text().then(function (t) {
        if (!r.ok) { var e = new Error(t || String(r.status)); e.status = r.status; throw e; }
        try { return JSON.parse(t); } catch (e2) { return t; }
      });
    });
  }
  function reqState(txt) {
    var el = document.getElementById("qz-req-state");
    if (el) { el.textContent = txt; el.classList.add("show"); }
  }
  function stopPoll() { if (REQPOLL.timer) { clearInterval(REQPOLL.timer); REQPOLL.timer = null; } }
  function pollRequest() {
    if (!attempt) return;
    var tick = function () {
      if (REQPOLL.tries++ > 12 && !REQPOLL.slow) {
        REQPOLL.slow = true;
        if (REQPOLL.timer) { clearInterval(REQPOLL.timer); REQPOLL.timer = setInterval(tick, 60000); }
      }
      if (navigator.onLine === false) return;
      sbRpc("exam_request_status", { p_attempt: attempt }).then(function (r) {
        var st = r && r.status;
        if (st === "pending") { reqState("طلبك وصل، مستني موافقة المعلّم."); return; }
        if (st === "approved") { reqState("اتوافق عليك — دوس «جرّب تفتح تاني»."); stopPoll(); return; }
        if (st === "rejected") { reqState("طلبك اترفض — كلّم الدعم."); stopPoll(); }
      }).catch(function () {});
    };
    tick();
    if (!REQPOLL.timer) { REQPOLL.tries = 0; REQPOLL.slow = false; REQPOLL.timer = setInterval(tick, 30000); }
  }
  function openRequest() {
    if (!attempt) { reqState("مفيش محاولة مسجّلة هنا."); return; }
    reqState("بنبعت طلبك…");
    var fail = function (e) {
      var st = e && e.status;
      reqState((st === 404 || st === 400)
        ? "طلبات الدخول لسه مش متفعّلة — ابعت واتساب."
        : "مشكلة في الاتصال — الطلب مش اتبعت.");
    };
    /* لو الطلب اتراجع قبل كده متبعتش طلب جديد يلخبط حالة المدرس */
    sbRpc("exam_request_status", { p_attempt: attempt }).then(function (r0) {
      var st0 = r0 && r0.status;
      if (st0 === "approved") { reqState("اتوافق عليك — دوس «جرّب تفتح تاني»."); return; }
      if (st0 === "rejected") { reqState("طلبك اترفض — كلّم الدعم."); return; }
      sbRpc("exam_request_open", {
        p_exam: targetId || examId || "", p_attempt: attempt,
        p_name: resShow || resName || "", p_group: resGroup || ""
      }).then(function (r) {
        reqState(r && r.ok ? "طلبك وصل، مستني موافقة المعلّم." : "مقدرناش نبعت الطلب.");
        if (r && r.ok) pollRequest();
      }).catch(fail);
    }).catch(function () {
      sbRpc("exam_request_open", {
        p_exam: targetId || examId || "", p_attempt: attempt,
        p_name: resShow || resName || "", p_group: resGroup || ""
      }).then(function (r) {
        reqState(r && r.ok ? "طلبك وصل، مستني موافقة المعلّم." : "مقدرناش نبعت الطلب.");
        if (r && r.ok) pollRequest();
      }).catch(fail);
    });
  }

  function supportA(label) {
    return '<a class="sup-link" href="' + esc(supportHref()) + '" target="_blank" rel="noopener">' +
      esc(label || "كلّم الدعم") + "</a>";
  }
  function supportRow() {
    return '<div class="sup-row"><a class="sup-btn" href="' + esc(supportHref()) + '" target="_blank" rel="noopener" ' +
      'aria-label="كلّم الدعم على واتساب">' + WA_ICON + "<span>الدعم معاك</span></a></div>";
  }
  /* ستايل الزرار وسطر الحفظ (بيتحقن مرة واحدة، من غير أي تغيير في ملف الستايل الأساسي) */
  (function supportCSS() {
    if (document.getElementById("sup-css") || !document.head) return;
    var st = document.createElement("style");
    st.id = "sup-css";
    st.textContent =
      ".sup-row{display:flex;justify-content:center;margin:14px 0 2px}" +
      ".sup-btn{display:inline-flex;align-items:center;gap:7px;padding:9px 14px;border-radius:999px;background:#fff;" +
      "border:1px solid rgba(13,35,64,.14);color:#0d2340;text-decoration:none;font-size:12.5px;font-weight:800;" +
      "box-shadow:0 6px 16px rgba(4,16,31,.08)}" +
      ".sup-btn svg{width:15px;height:15px;flex:0 0 auto;color:#1FA855}" +
      ".sup-btn:active{background:#eef4fb}" +
      ".sup-link{color:#1f5fae;font-weight:800;text-decoration:underline;text-underline-offset:3px}" +
      ".qz-localbar{display:flex;align-items:center;gap:8px;margin:0 0 12px;padding:9px 13px;border-radius:12px;" +
      "background:#FFF4E5;border:1px solid #F3C98B;color:#8A5A00;font-size:12.5px;font-weight:700;line-height:1.55}" +
      ".qz-localbar::before{content:\"●\";color:#E8A33D;font-size:9px;flex:0 0 auto}";
    document.head.appendChild(st);
  })();

  var ICON = {
    check: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6L9 17l-5-5"/></svg>',
    clock: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
    back: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>',
    next: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>'
  };

  function session() {
    try { return (window.StudentAuth && window.StudentAuth.current && window.StudentAuth.current()) || null; }
    catch (e) { return null; }
  }

  if (legacyLessonLink) { renderNoExam(); return; }
  if (!kind) { renderPick(); return; }
  if (!window.REMOTE) {
    msgBox("محتاج نت", "الصفحة محتاجة اتصال بالإنترنت عشان تجيب الامتحان. جرّب تحدّث الصفحة.");
    return;
  }

  mount.innerHTML = '<div class="panel"><p class="muted">بنجهّز الامتحان…</p></div>';

  var ready;
  if (linkTok && !examId) {
    ready = window.REMOTE.examByToken(linkTok).then(function (rid) {
      if (!rid) return { ok: false, reason: "missing" };
      examId = rid; targetId = rid; kind = "exam";
      return window.REMOTE.examGet(rid);
    });
  } else {
    ready = PREVIEW
      ? window.REMOTE.previewGet(targetId, previewTok)
      : (kind === "exam" ? window.REMOTE.examGet(targetId) : window.REMOTE.openExamGet(targetId));
  }

  ready.then(function (r) {
    if (!r || !r.ok) {
      var reasons = {
        closed: ["الامتحان مقفول دلوقتي", "المعلّم قفل الامتحان ده."],
        soon: ["الامتحان لسه مفتحش", "الامتحان ده ليه ميعاد. جرّب تفتحه في وقته."],
        empty: ["مفيش أسئلة لسه", "الامتحان ده لسه من غير أسئلة."],
        missing: ["الامتحان مش موجود", "يمكن اللينك قديم. خد اللينك من المعلّم تاني."],
        need_code: ["الامتحان ده بكود", "الامتحان ده مخصوص لطلاب بكود. ادخل بكودك الأول."],
        bad_code: ["الكود مش صح", "ادخل بكودك من صفحة الدخول وجرّب تاني."],
        not_allowed: ["الامتحان ده مش لك", "الامتحان ده مخصوص لطلاب معيّنين."]
      };
      var m = reasons[r && r.reason] || reasons.missing;
      if (r && (r.reason === "closed" || r.reason === "not_allowed")) {
        msgBoxHTML(m[0], esc(m[1]) + " " + supportA() + " لو محتاج مساعدة.");
        return;
      }
      msgBox(m[0], m[1]);
      return;
    }
    if (PREVIEW) {
      pvQuestions = r.questions || [];
      cfg = {
        kind: "exam", id: targetId, title: r.title || "", chapter: "", ask_name: true,
        count: r.count || 0, marks: r.marks || 0, minutes: r.minutes || 15,
        show_feedback: true, access_mode: "anyone", state: "open"
      };
      var bar = document.createElement("div");
      bar.className = "pv-bar pv-bar-fixed";
      bar.textContent = "وضع التجربة — المحاولة دي مش بتتحفظ في نتائج الطلاب";
      document.body.appendChild(bar);
      document.body.classList.add("has-pvbar");
      renderIntro();
      return;
    }
    cfg = {
      kind: kind, id: targetId,
      title: r.title || "", chapter: r.chapter || "",
      ask_name: r.ask_name !== false,
      count: r.count || 0,
      marks: r.marks || 0,
      minutes: r.minutes || 15,
      show_feedback: r.show_feedback !== false,
      access_mode: r.access_mode || "anyone",
      state: r.state || "open",
      opens_at: r.opens_at || null,
      closes_at: r.closes_at || null,
      random_order: !!r.random_order
    };
    if (window.SUPPORT) { SUPPORT.setExam(cfg.title); SUPPORT.setName(""); }
    /* محاولة محفوظة على الجهاز من قبل (النت كان قاطع) */
    var loc0 = lread();
    if (loc0 && loc0.attempt && loc0.state === "submitting") { resumePending(loc0); return; }
    if (loc0 && loc0.attempt && loc0.state === "active" && (loc0.questions || []).length && loc0.name) {
      start(loc0.name, loc0.group || "");
      return;
    }
    if (cfg.state === "soon") { renderSoon(); return; }
    if (cfg.state === "closed") {
      reviewMode = true;
      renderIntro("الامتحان ده انتهى" + (cfg.closes_at ? " (" + when(cfg.closes_at) + ")" : "") +
        " · اكتب اسمك ومجموعتك تشوف الأسئلة اللي غلطت فيها والإجابة الصح.");
      return;
    }
    if (cfg.access_mode !== "anyone" && !session()) {
      location.replace("login.html?next=" + encodeURIComponent("open.html" + location.search));
      return;
    }
    renderIntro();
  }).catch(function () {
    /* النت قاطع: بنكمّل من اللي محفوظ على الجهاز */
    var loc = lread();
    if (loc && loc.state === "submitting" && loc.attempt) { resumePending(loc); return; }
    if (loc && loc.state === "active" && loc.attempt && (loc.questions || []).length) { offlineQuiz(loc); return; }
    if (loc && loc.state === "done") { showLocalDone(loc); return; }
    if (loc && loc.state === "error") { showErrorScreen(loc); return; }
    msgBox("مش عارفين نجيب الامتحان", "في مشكلة في الاتصال. حدّث الصفحة وجرّب تاني.");
  });

  /* ---------- مفيش امتحان محدّد: قايمة الامتحانات المتاحة ---------- */
  function renderNoExam() {
    var C = window.CHEERS || {};
    function pushCardHTML() {
      if (PREVIEW) return "";
      if (!window.PUSH || !window.PUSH.supported()) return "";
      if (window.PUSH.permission() === "granted") return "";
      return '<div class="push-card" id="push-card">' +
        '<div class="pc-top"><span class="pc-bell">🔔</span>' +
          '<div class="pc-txt"><b>عايز تعرف درجتك أول واحد؟</b>' +
          '<p>شغّل الإشعارات: أول ما درجة سؤالك المقالي تتحسب، أو امتحان جديد يفتح، هيوصلك إشعار على شاشة الموبايل.</p></div>' +
        '</div>' +
        '<div class="pc-acts"><button type="button" class="btn btn-primary" id="push-on">شغّل الإشعارات</button>' +
        '<span class="pc-note" id="push-note">دوسة واحدة، وتقدر توقفها في أي وقت من المتصفح.</span></div>' +
      '</div>';
    }

    mount.innerHTML = '' +
      '<div class="open-card">' +
        '<div class="panel cheer-empty">' +
          '<p class="ce-eyebrow">الامتحانات</p>' +
          '<p class="ce-slogan"><span>الأحياء سهلة</span><i aria-hidden="true"></i><span>متصعبهاش</span></p>' +
          '<p class="ce-line">' + esc(C.pick ? C.pick(C.idle || [""]) : "") + '</p>' +
          '<p class="ce-sub">أول ما المعلّم ينزّل امتحان، هتلاقيه هنا.</p>' +
          '<div class="ce-actions">' +
            '<button class="btn btn-blue btn-sm" type="button" id="empty-retry">حدّث الصفحة</button>' +
            '<a class="btn btn-line btn-sm" href="index.html">رجوع للمنصة</a>' +
          "</div>" +
          supportRow() +
        "</div>" +
      "</div>";
    var b = document.getElementById("empty-retry");
    if (b) b.addEventListener("click", function () { location.reload(); });
  }

  function renderPick() {
    if (!window.REMOTE) { renderNoExam(); return; }
    mount.innerHTML = '<div class="panel"><p class="muted">بنجيب الامتحانات…</p></div>';
    var free = window.REMOTE.publicExams ? window.REMOTE.publicExams() : Promise.resolve([]);
    Promise.all([free]).then(function (res) {
      var items = (res[0] || []).map(function (x) {
        return { href: "open.html?e=" + encodeURIComponent(x.exam), title: x.title,
          sub: (x.note ? x.note + " · " : "") + (x.count === 1 ? "سؤال واحد" : x.count + " أسئلة") + " · " + window.marksText(x.marks) + " · " + window.durText(x.minutes), state: x.state };
      });
      if (!items.length) { renderNoExam(); return; }
      mount.innerHTML = '' +
        '<div class="open-card">' +
          '<div class="panel open-pick">' +
            '<div class="state-badge ok">امتحانات متاحة</div>' +
            '<h1>اختار الامتحان</h1>' +
            '<p class="state-lead">الامتحانات دي مش محتاجة كود. اكتب اسمك الثلاثي ومجموعتك وابدأ.</p>' +
            '<div class="pick-list">' + items.map(function (x) {
              var soon = x.state === "soon";
              return '<a class="pick-item' + (soon ? " soon" : "") + '" href="' + esc(soon ? "#" : x.href) + '">' +
                '<span class="pick-txt"><b>' + esc(x.title) + "</b><small>" + esc(x.sub) + "</small></span>" +
                (soon ? '<span class="pick-soon">لسه مفتحش</span>' : '<span class="eol-go" aria-hidden="true">‹</span>') +
                "</a>";
            }).join("") + "</div>" +
            '<p class="state-slogan">' + esc(SLOGAN) + '</p>' +
            '<a class="btn btn-line btn-block" href="index.html">رجوع للمنصة</a>' +
            supportRow() +
          "</div>" +
        "</div>";
    }).catch(function () {
      msgBox("مش عارفين نجيب الامتحانات", "في مشكلة في الاتصال. حدّث الصفحة وجرّب تاني.");
    });
  }

  /* ---------- الامتحان لسه مفتحش: عدّاد تنازلي ---------- */
  function untilParts(ms) {
    var t = Math.max(0, Math.floor(ms / 1000));
    return {
      d: Math.floor(t / 86400),
      h: Math.floor((t % 86400) / 3600),
      m: Math.floor((t % 3600) / 60),
      s: t % 60
    };
  }
  function renderSoon() {
    var opens = cfg.opens_at ? new Date(cfg.opens_at).getTime() : 0;
    mount.innerHTML = '' +
      '<div class="open-card">' +
        '<div class="panel open-state soon">' +
          '<div class="state-badge soon">لسه مفتحش</div>' +
          "<h1>" + esc(cfg.title) + "</h1>" +
          (cfg.chapter ? '<p class="open-sub">' + esc(cfg.chapter) + "</p>" : "") +
          '<p class="state-lead">الامتحان بيفتح ' + esc(when(cfg.opens_at)) + "</p>" +
          '<div class="state-clock" id="soon-clock" dir="ltr">' +
            '<div class="u"><b id="u-d">0</b><span>يوم</span></div>' +
            '<div class="u"><b id="u-h">0</b><span>ساعة</span></div>' +
            '<div class="u"><b id="u-m">0</b><span>دقيقة</span></div>' +
            '<div class="u"><b id="u-s">0</b><span>ثانية</span></div>' +
          "</div>" +
          '<p class="state-note">سيبه مفتوح، والصفحة هتفتح الامتحان لوحدها أول ما يبدأ.</p>' +
          '<div class="open-msg-actions"><a class="btn btn-line" href="index.html">رجوع للمنصة</a>' +
            '<button class="btn btn-blue" type="button" id="soon-retry">جرّب دلوقتي</button></div>' +
          supportRow() +
        "</div>" +
      "</div>";
    document.getElementById("soon-retry").addEventListener("click", function () { location.reload(); });
    var d = document.getElementById("u-d"), h = document.getElementById("u-h"),
        m = document.getElementById("u-m"), sec = document.getElementById("u-s");
    function paint() {
      var left = opens - Date.now();
      if (left <= 0) { location.reload(); return; }
      var p = untilParts(left);
      d.textContent = p.d; h.textContent = p.h; m.textContent = p.m; sec.textContent = p.s;
    }
    paint();
    var iv = setInterval(paint, 1000);
    window.addEventListener("beforeunload", function () { clearInterval(iv); });
  }

  /* ---------- 1) الاسم والمجموعة ---------- */
  var AR_WORD = /^[\u0621-\u064A]{2,}$/;
  function nameProblem(v) {
    var s = String(v == null ? "" : v).replace(/\s+/g, " ").trim();
    if (!s) return "اكتب اسمك الثلاثي.";
    if (s.length < 6) return "الاسم قصير. اكتب اسمك الثلاثي كامل.";
    var w = s.split(" "), i, seen = {};
    for (i = 0; i < w.length; i++) {
      if (!AR_WORD.test(w[i])) return "اكتب الاسم بحروف عربية بس، من غير أرقام أو رموز.";
    }
    if (w.length < 3) return "الاسم لازم يكون ثلاثي: تلات أسماء على الأقل.";
    for (i = 0; i < w.length; i++) seen[w[i]] = 1;
    if (Object.keys(seen).length < 3) return "اكتب اسمك الحقيقي، مش كلمة مكررة.";
    return "";
  }
  function renderIntro(notice, keepName, keepGroup) {
    mount.innerHTML = '' +
      '<div class="open-card">' +
        '<div class="open-hero">' +
          '<span class="open-badge">امتحان مفتوح</span>' +
          "<h1>" + esc(cfg.title) + "</h1>" +
          '<p class="open-sub">' + esc(cfg.chapter) + "</p>" +
          '<div class="open-facts">' +
            '<span class="fact"><b dir="ltr">' + cfg.count + "</b> سؤال</span>" +
            '<span class="fact">' + window.marksText(cfg.marks) + "</span>" +
            '<span class="fact">' + window.durText(cfg.minutes) + "</span>" +
            '<span class="fact">مراجعة بعد التسليم</span>' +
          "</div>" +
        "</div>" +
        '<div class="panel open-form">' +
          '<p class="open-form-note">اكتب اسمك الثلاثي ومجموعتك عشان المعلّم يعرف نتيجتك.</p>' +
          (notice ? '<p class="open-refuse" id="f-refuse">' + esc(notice) + "</p>" : "") +
          '<label class="field" id="f-name-wrap"><span>الاسم الثلاثي</span><input type="text" id="f-name" autocomplete="name" placeholder="اكتب اسمك الثلاثي زي ما هو في المدرسة" maxlength="60" value="' + esc(keepName || "") + '"><em class="field-err" id="f-name-err"></em></label>' +
          '<label class="field" id="f-group-wrap"><span>المجموعة</span><input type="text" id="f-group" autocomplete="off" placeholder="اكتب مجموعتك" maxlength="120" value="' + esc(keepGroup || "") + '"><em class="field-err" id="f-group-err"></em></label>' +
          '<button class="btn btn-primary btn-block btn-lg" type="button" id="start-btn">' + (reviewMode ? "اعرض مراجعتي" : "متابعة") + '</button>' +
          '<p class="open-hint" id="f-hint"></p>' +
        "</div>" +
        '<p class="open-foot">الامتحان ده مش محتاج كود. النتيجة بتظهرلك في الآخر وبتوصل للمعلّم باسمك.</p>' +
        supportRow() +
      "</div>";

    var nameEl = document.getElementById("f-name");
    var nameWrap = document.getElementById("f-name-wrap");
    var nameErr = document.getElementById("f-name-err");
    var groupEl = document.getElementById("f-group");
    var groupWrap = document.getElementById("f-group-wrap");
    var groupErr = document.getElementById("f-group-err");
    var hint = document.getElementById("f-hint");

    function setErr(wrap, box, txt) {
      if (!wrap || !box) return;
      box.textContent = txt || "";
      box.classList.toggle("show", !!txt);
      wrap.classList.toggle("bad", !!txt);
    }
    if (keepName) setTimeout(function () { if (nameEl) nameEl.focus(); }, 120);

    function go() {
      var pn = nameProblem(nameEl.value);
      var pg = groupEl.value.trim().length >= 2 ? "" : "اكتب مجموعتك.";
      setErr(nameWrap, nameErr, pn);
      setErr(groupWrap, groupErr, pg);
      hint.classList.remove("show");
      var pn2 = nameEl.value.replace(/\s+/g, " ").trim();
      var pg2 = groupEl.value.replace(/\s+/g, " ").trim();
      if (reviewMode) {
        if (pn) { nameEl.focus(); return; }
        if (pg) { groupEl.focus(); return; }
        renderReview(pn2, pg2, "");
        return;
      }
      /* التحقق النهائي على السيرفر: بيفتح للكود الاستثنائي كمان */
      if (!pn2) { nameEl.focus(); return; }
      start(pn2, pg2);
    }
    document.getElementById("start-btn").addEventListener("click", go);
    nameEl.addEventListener("input", function () { setErr(nameWrap, nameErr, ""); });
    nameEl.addEventListener("blur", function () {
      var v = nameEl.value.trim();
      if (v) setErr(nameWrap, nameErr, nameProblem(v));
    });
    groupEl.addEventListener("input", function () { setErr(groupWrap, groupErr, ""); });
    [nameEl, groupEl].forEach(function (el) {
      el.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); go(); } });
    });
  }

  /* ---------- 2) صفحة الاستعداد + بدء المحاولة ---------- */
  function startFailed(r, name, group) {
    if (r && (r.reason === "bad_name" || r.reason === "bad_group")) {
      renderIntro(r.message || "اتأكد من اسمك ومجموعتك.", name, group);
      return;
    }
    if (r && r.reason === "no_attempts") { renderReview(name, group, r.message); return; }
    if (r && r.reason === "locked") {
      msgBoxHTML("الامتحان مقفول",
        "الامتحان اتقفل لأنك خرجت من الصفحة أكتر من المسموح. " + supportA() + " عشان يفتحهالك تاني.",
        '<a class="btn btn-line" href="index.html">رجوع للمنصة</a>');
      return;
    }
    if (r && r.reason === "other_device") { deviceBlocked(name, group, r && r.ident); return; }
    var txt = r && r.reason === "no_attempts" ? (r.message || "خلصت عدد المحاولات المسموح بيها في الامتحان ده.") :
      r && r.reason === "not_allowed" ? "الامتحان ده مخصوص لطلاب معيّنين." :
      r && r.reason === "need_code" ? "الامتحان ده محتاج كود. ادخل بكودك الأول." :
      r && r.reason === "bad_code" ? "كودك مش صح." :
      r && r.reason === "soon" ? "الامتحان لسه مفتحش." :
      r && r.reason === "locked" ? "الامتحان اتقفل لأنك خرجت من الصفحة أكتر من المسموح. كلّم م. عبدالناصر حنفي عشان يفتحه لك تاني." :
      r && r.reason === "closed" ? "الامتحان اتقفل." : "جرّب تحدّث الصفحة.";
    msgBox(r && r.reason === "locked" ? "الامتحان مقفول" : "مش عارفين نبدأ", txt);
  }

  /* ---------- الجهاز مربوط بجهاز تاني: طلب تغيير الجهاز ---------- */
  var DEVPOLL = { timer: null, tries: 0, done: false, blocked: false };
  var DEVTRY = 0;
  function devClient() {
    var c = "";
    try { c = (window.REMOTE && window.REMOTE.device) ? window.REMOTE.device() : ""; } catch (e) { c = ""; }
    if (!c) { try { c = localStorage.getItem("abnh.device") || ""; } catch (e2) { c = ""; } }
    return c || "";
  }
  function devKey(ident) {
    var c = devClient();
    return (c && ident) ? ("dev:" + c + "|" + ident) : "";
  }
  function devState(txt) {
    var el = document.getElementById("dev-state");
    if (el) { el.textContent = txt; el.classList.add("show"); }
  }
  function stopDevPoll() { if (DEVPOLL.timer) { clearInterval(DEVPOLL.timer); DEVPOLL.timer = null; } }
  function deviceBlocked(name, group, ident) {
    stopDevPoll();
    DEVPOLL.tries = 0;
    DEVPOLL.done = false;
    DEVPOLL.blocked = false;
    mount.innerHTML = '<div class="panel open-msg">' +
      '<div class="open-msg-icon" aria-hidden="true">!</div>' +
      "<h2>الامتحان مفتوح على جهاز تاني</h2>" +
      "<p>الامتحان ده بيتفتح من أول جهاز بدأت منه بس، وإنت دلوقتي على جهاز أو متصفح مختلف.</p>" +
      '<ul class="ready-rules" style="text-align:start;margin:10px 0 0">' +
        "<li>لو معاك الجهاز اللي بدأت منه، افتح الامتحان منه وكمّل عادي.</li>" +
        "<li>لو الجهاز باظ أو بيانات المتصفح اتمسحت، بنبعت طلب للمستر يسمح بالجهاز ده.</li>" +
      "</ul>" +
      '<p class="open-hint show" id="dev-state">بنسجّل طلبك…</p>' +
      '<div class="open-msg-actions">' +
        '<button type="button" class="btn btn-primary" id="dev-retry">جرّب تفتح تاني</button>' +
        '<a class="btn btn-line" href="index.html">رجوع للمنصة</a>' +
      "</div>" +
      supportRow() +
      "</div>";
    var btn = document.getElementById("dev-retry");
    if (btn) btn.addEventListener("click", function () {
      if (DEVPOLL.blocked) { devState("طلبك اترفض — كلّم الدعم عشان يتصرف."); return; }
      start(name, group);
    });
    pollDev(name, group, ident);
  }
  function pollDev(name, group, ident) {
    var key = devKey(ident);
    if (!key) { devState("مقدرناش نتابع الطلب — كلّم الدعم."); return; }
    var tick = function () {
      if (DEVPOLL.done) return;
      if (navigator.onLine === false) return;
      DEVPOLL.tries++;
      if (DEVPOLL.tries === 40 && DEVPOLL.timer) {
        clearInterval(DEVPOLL.timer);
        DEVPOLL.timer = setInterval(tick, 60000);
      }
      sbRpc("exam_request_status", { p_attempt: key }).then(function (r) {
        var st = r && r.status;
        if (st === "pending") { devState("طلبك وصل، مستني موافقة المستر. الصفحة هتفتح لوحدها أول ما يوافق."); return; }
        if (st === "approved") {
          DEVPOLL.done = true;
          stopDevPoll();
          if (DEVTRY < 1) { DEVTRY++; devState("اتوافق على الجهاز ده — بنفتح الامتحان…"); start(name, group); return; }
          devState("اتوافق على الطلب، بس الصفحة لسه مش عارفة تفتح. حدّث الصفحة، ولو لسه، كلّم الدعم.");
          return;
        }
        if (st === "rejected") {
          DEVPOLL.done = true;
          DEVPOLL.blocked = true;
          stopDevPoll();
          var b = document.getElementById("dev-retry");
          if (b) b.disabled = true;
          devState("طلبك اترفض — كلّم الدعم عشان يتصرف.");
          return;
        }
        devState("لسه مفيش طلب مسجّل. دوس «جرّب تفتح تاني»، أو كلّم الدعم.");
      }).catch(function () { devState("مشكلة في الاتصال — بنحاول تاني لوحدنا."); });
    };
    tick();
    if (!DEVPOLL.timer) DEVPOLL.timer = setInterval(tick, 20000);
  }

  /* مراجعة الغلطات بعد ما الامتحان يقفل (من غير أي تغيير في الدرجة) */
  function renderReview(name, group, note, options) {
    options = options || {};
    mount.innerHTML = '<div class="panel"><p class="muted">بنجهّز مراجعتك…</p></div>';
    var lastPromise = options.last ? Promise.resolve(options.last) : window.REMOTE.examLastAttempt(targetId, name, group);
    lastPromise.then(function (last) {
      if (!last || !last.ok) {
        msgBox("مفيش محاولة مسجلة", (note || "") + " مفيش محاولة مسلّمة بالاسم والمجموعة دول.");
        return;
      }
      return window.REMOTE.examReviewWrong(last.attempt).then(function (rv) {
        if (!rv || !rv.allowed) {
          var why = rv && rv.reason === "off" ? "المعلّم قافل عرض الإجابات الصح."
            : rv && rv.reason === "waiting" ? "المراجعة بتفتح بعد ما الامتحان يقفل."
            : "المراجعة مش متاحة دلوقتي.";
          /* الطالب اللي بيرجع للصفحة بعد ما سلّم لازم يشوف درجته، مش شاشة فاضية */
          var hasScore = last.score !== null && last.score !== undefined;
          var savedScore = Number(last.score || 0);
          var savedTotal = Number(last.total || 0);
          var savedPending = Number((last && last.pending) || 0);
          var savedPct = savedTotal ? pct(savedScore, savedTotal) : 0;
          resName = String(last.name || name || "").trim();
          resShow = resName;
          resGroup = last.group || group || "";
          mount.innerHTML = '<div class="panel open-msg">' +
            '<div class="open-msg-icon" aria-hidden="true">!</div>' +
            "<h2>المراجعة مش متاحة</h2><p>" + esc(why) + "</p>" +
            (hasScore
              ? '<div class="res-stats"><div class="stat ok"><b dir="ltr">' + savedScore + " / " + savedTotal +
                '</b><span>درجتك المسجلة</span></div></div>' +
                '<p class="muted">إنت سلّمت الامتحان ده بالفعل، والدرجة دي محفوظة عند المعلّم.</p>' +
                certCardHTML(savedPct, savedTotal, savedPending)
              : "") +
            '<div class="open-msg-actions">' +
              (options.canRetake && options.prepared
                ? '<button class="btn btn-primary" type="button" id="review-retake">' +
                  (options.prepared.resume ? "كمّل المحاولة المفتوحة" : "ابدأ محاولة جديدة") + '</button>'
                : "") +
              '<a class="btn btn-line" href="index.html">رجوع للمنصة</a></div></div>';
          try { if (hasScore) wireCert(savedPct, savedTotal, savedPending, last); } catch (e) {}
          var retake = document.getElementById("review-retake");
          if (retake) retake.addEventListener("click", function () {
            renderReady(options.prepared, name, group, last);
          });
          return;
        }
        var wrong = rv.review || [];
        var savedScore = Number(last.score || 0);
        var savedTotal = Number(last.total || 0);
        var savedPending = Number((last && last.pending) || 0);
        var savedPct = savedTotal ? pct(savedScore, savedTotal) : 0;
        resName = String(last.name || name || "").trim();
        resShow = resName;
        resGroup = last.group || group || "";
        var head = '<div class="open-card res"><div class="res-head">' +
          '<span class="res-badge">مراجعة</span>' +
          '<h1>' + esc(cfg.title || "امتحان") + '</h1>' +
          '<p class="res-who">' + esc(last.name || name) + (last.group ? " · " + esc(last.group) : "") + '</p>' +
          '</div>' +
          '<div class="res-stats">' +
            '<div class="stat ok"><b dir="ltr">' + (last.score || 0) + "/" + (last.total || 0) + '</b><span>درجتك</span></div>' +
            '<div class="stat bad"><b dir="ltr">' + (rv.wrong || 0) + '</b><span>غلط</span></div>' +
            '<div class="stat"><b dir="ltr">' + (rv.total_q || 0) + '</b><span>عدد الأسئلة</span></div>' +
          '</div>';
        var body = wrong.length
          ? '<div class="res-wrongs"><h4>الأسئلة اللي غلطت فيها (' + wrong.length + ')</h4>' +
            wrong.map(function (q, i) {
              var mine = q.mine;
              var mineText = (mine === null || mine === undefined || mine < 0 || !q.options || !q.options[mine]) ? "مفيش إجابة" : q.options[mine];
              if ((q.type || "mcq") === "essay") {
                return '<div class="wrong-item"><p class="wq">' + (i + 1) + ". " + esc(q.q) + '</p>' +
                  '<p class="wa">سؤال مقالي · الدرجة النهائية ' + (q.points || 0) + ' · راجع تصحيح المعلّم في نتيجتك.</p></div>';
              }
              return '<div class="wrong-item"><p class="wq">' + (i + 1) + ". " + esc(q.q) + '</p>' +
                (q.image ? '<figure class="qz-fig"><img src="' + esc(q.image) + '" alt="شكل السؤال" loading="lazy"></figure>' : "") +
                '<p class="wa">إجابتك: <b class="tag-bad">' + esc(mineText) + '</b></p>' +
                '<p class="wa">الصح: <b class="tag-ok">' + esc((q.options || [])[q.correct] || "—") + '</b></p>' +
                (q.why ? '<p class="wa muted">' + esc(q.why) + '</p>' : "") +
                '</div>';
            }).join("") + '</div>'
          : '<div class="res-wrongs perfect"><h4>مفيش ولا غلطة</h4><p class="wa">كل إجاباتك كانت صح.</p></div>';
        mount.innerHTML = head + certCardHTML(savedPct, savedTotal, savedPending) + body +
          '<div class="result-actions">' +
            (options.canRetake && options.prepared
              ? '<button class="btn btn-blue" type="button" id="review-retake">' +
                (options.prepared.resume ? "كمّل المحاولة المفتوحة" : "ابدأ محاولة جديدة") + '</button>'
              : "") +
            '<a class="btn btn-line" href="index.html">رجوع للمنصة</a></div>' +
          '<p class="open-foot">المراجعة دي للتعليم بس، ودرجتك المسجلة عند المعلّم هي ' +
            (last.score || 0) + ' من ' + (last.total || 0) + ' ومش هتتغير.</p></div>';
        try { wireCert(savedPct, savedTotal, savedPending, last); } catch (e) {}
        var retake = document.getElementById("review-retake");
        if (retake) retake.addEventListener("click", function () {
          renderReady(options.prepared, name, group, last);
        });
      });
    }).catch(function () {
      msgBox("مش عارفين نجيب المراجعة", "في مشكلة في الاتصال. جرّب تحدّث الصفحة.");
    });
  }

  function previewStart(name) {
    var qs = (pvQuestions || []).map(function (q) {
      var t = q.type || "mcq";
      return { q: q.q, image: q.image || "", options: t === "essay" ? [] : (q.options || []), type: t,
        points: Math.max(1, q.points || 1), correct: t === "essay" ? -1 : Number(q.correct),
        why: q.why || "", media: q.media || {}, why_media: q.why_media || {} };
    });
    return Promise.resolve({ ok: true, attempt: null, title: cfg.title, note: "", minutes: cfg.minutes,
      questions: qs, show_feedback: true, access_mode: "anyone", name: name,
      left: (cfg.minutes || 15) * 60, deadline: null });
  }

  function start(name, group) {
    if (PREVIEW) {
      renderReady({ ok: true, title: cfg.title, count: cfg.count, marks: cfg.marks, minutes: cfg.minutes,
        name: name, group: group, resume: false, left: null, max_attempts: 0, attempts_used: 0 }, name, group);
      return;
    }
    if (kind !== "exam" || !window.REMOTE.examPrepare) { beginAttempt(name, group); return; }
    mount.innerHTML = '<div class="panel"><p class="muted">بنجهّز الامتحان…</p></div>';
    var who = session();
    var code = who && who.code ? who.code : "";
    var lastPromise = window.REMOTE.examLastAttempt(targetId, name, group).catch(function () { return null; });
    Promise.all([
      window.REMOTE.examPrepare(targetId, name, group, code),
      lastPromise
    ]).then(function (results) {
      var r = results[0], last = results[1];
      if (!r || !r.ok) {
        if (r && r.reason === "no_attempts") {
          renderReview(name, group, r.message, { last: last });
          return;
        }
        startFailed(r, name, group);
        return;
      }
      if (r.expired && r.result) { startedAt = Date.now(); resName = r.name || name; resGroup = group; renderResult(r.result, true); return; }
      if (r.resume) {
        renderReady(r, name, group, last && last.ok ? last : null);
        return;
      }
      if (last && last.ok && last.attempt) {
        renderReview(name, group, "", { last: last, canRetake: true, prepared: r });
        return;
      }
      renderReady(r, name, group);
    }).catch(function (e) {
      try { console.error("STARTFAIL", (e && e.stack) || e); } catch (x) {}
      msgBox("مش عارفين نبدأ", "في مشكلة في الاتصال. حدّث الصفحة وجرّب تاني.");
    });
  }

  function renderReady(r, name, group, previous) {
    var leftTxt = "";
    if (r.resume && typeof r.left === "number") leftTxt = clock(r.left);
    var tries = "";
    if (r.max_attempts > 0) {
      var remaining = Math.max(0, r.max_attempts - (r.attempts_used || 0));
      tries = r.max_attempts === 1 ? "محاولة واحدة بس"
        : (remaining === r.max_attempts ? "عندك " + r.max_attempts + " محاولات"
          : "فاضلك " + remaining + " من " + r.max_attempts + " محاولات");
    }
    mount.innerHTML = '' +
      '<div class="open-card">' +
        '<div class="open-hero">' +
          '<span class="open-badge">' + (r.resume ? "محاولة مفتوحة" : "جاهز تبدأ") + "</span>" +
          "<h1>" + esc(r.title || cfg.title) + "</h1>" +
          '<p class="open-sub">' + esc(r.name || name) + (group ? " · " + esc(group) : "") + "</p>" +
          '<div class="open-facts">' +
            '<span class="fact"><b dir="ltr">' + (r.count || cfg.count) + "</b> سؤال</span>" +
            '<span class="fact">' + window.marksText(r.marks || cfg.marks) + "</span>" +
            '<span class="fact">' + window.durText(r.minutes || cfg.minutes) + "</span>" +
            (tries ? '<span class="fact">' + esc(tries) + "</span>" : "") +
          "</div>" +
        "</div>" +
        '<div class="panel open-form">' +
          '<p class="ready-note">' +
            (r.resume
              ? "عندك محاولة مفتوحة في الامتحان ده، فاضل منها <b dir=\"ltr\">" + leftTxt + "</b>. لو كمّلت هترجع لنفس الأسئلة وإجاباتك محفوظة."
              : "الأسئلة مش هتظهر غير لما تدوس «ابدأ الآن»، والعدّاد هيبدأ من اللحظة دي.") +
          "</p>" +
          '<ul class="ready-rules">' +
            "<li>الوقت بيمشي من أول ما تدوس ابدأ، ومش بيقف.</li>" +
            "<li>تقدر تتنقّل بين الأسئلة براحتك، وترجع لأي سؤال.</li>" +
            "<li>لما الوقت يخلص بيتسلّم لوحده، واللي سيبته فاضي بيتحسب غلط.</li>" +
            "<li>هيظهرلك تنبيه قبل آخر ٥ دقايق، وتنبيه تاني قبل آخر دقيقة.</li>" +
            "<li>زرار «إنهاء الامتحان» موجود في أي وقت لو خلصت بدري.</li>" +
          "</ul>" +
          '<div class="ready-warn">' +
            '<b>قبل ما تبدأ، اقرا دي كويس:</b>' +
            '<ul>' +
              "<li>الامتحان بيفتح على الشاشة الكاملة. لازم تسمح بالشاشة الكاملة عشان تبدأ.</li>" +
              "<li>متفلّش من صفحة الامتحان ومتفتحش تطبيق تاني. أول مرة تخرج من الصفحة هيظهرلك تحذير، ولو خرجت تاني الامتحان هيتقفل.</li>" +
              "<li>مينفعش تنسخ الأسئلة ولا تطبعها، والكود بتاعك بيفتح على جهاز واحد بس.</li>" +
            "</ul>" +
          "</div>" +
          '<button class="btn btn-primary btn-block btn-lg" type="button" id="ready-start">' +
            (r.resume ? "كمّل الامتحان" : "ابدأ الآن") + "</button>" +
          (previous && previous.ok
            ? '<button class="btn btn-line btn-block" type="button" id="previous-result">عرض آخر نتيجة</button>'
            : "") +
          '<a class="ready-back" href="#" id="ready-back">رجوع</a>' +
        "</div>" +
        supportRow() +
      "</div>";
    document.getElementById("ready-start").addEventListener("click", function () {
      var el = document.documentElement;
      if (el.requestFullscreen) {
        var pr;
        try { pr = el.requestFullscreen(); } catch (e) { pr = null; }
        if (pr && pr.then) {
          pr.then(function () { beginAttempt(name, group); })
            .catch(function () { fsBlocked(name, group); });
          return;
        }
      }
      beginAttempt(name, group);
    });
    document.getElementById("ready-back").addEventListener("click", function (e) {
      e.preventDefault();
      renderIntro("", name, group);
    });
    var previousBtn = document.getElementById("previous-result");
    if (previousBtn) previousBtn.addEventListener("click", function () {
      renderReview(name, group, "", { last: previous, canRetake: true, prepared: r });
    });
  }

  function fsBlocked(name, group) {
    var m = document.getElementById("fs-modal");
    if (m) m.parentNode.removeChild(m);
    m = document.createElement("div");
    m.id = "fs-modal";
    m.className = "fs-modal";
    m.innerHTML = '' +
      '<div class="fs-box" role="dialog" aria-modal="true">' +
        '<h2>لازم تشتغل الشاشة الكاملة</h2>' +
        '<p>الامتحان بيفتح على الشاشة الكاملة عشان مفيش حاجة تشتتك. لو المتصفح رفض، جرّب تاني، أو ابدأ من غيرها.</p>' +
        '<button type="button" class="btn btn-primary btn-block" id="fs-retry">جرّب تاني</button>' +
        '<button type="button" class="btn btn-line btn-block" id="fs-anyway">ابدأ من غير الشاشة الكاملة</button>' +
      "</div>";
    document.body.appendChild(m);
    document.getElementById("fs-retry").addEventListener("click", function () {
      m.parentNode.removeChild(m);
      var el = document.documentElement;
      var pr = null;
      try { pr = el.requestFullscreen ? el.requestFullscreen() : null; } catch (e) { pr = null; }
      if (pr && pr.then) pr.then(function () { beginAttempt(name, group); }).catch(function () { fsBlocked(name, group); });
      else beginAttempt(name, group);
    });
    document.getElementById("fs-anyway").addEventListener("click", function () {
      m.parentNode.removeChild(m);
      beginAttempt(name, group);
    });
  }

  function beginAttempt(name, group) {
    mount.innerHTML = '<div class="panel"><p class="muted">بنفتح الأسئلة…</p></div>';
    var who = session();
    var code = who && who.code ? who.code : "";
    var call = PREVIEW ? previewStart(name)
      : (kind === "exam"
        ? window.REMOTE.examStart(targetId, name, group, code)
        : window.REMOTE.openExamStart(targetId, name, group));
    call.then(function (r) {
      if (!r || !r.ok) { startFailed(r, name, group); return; }
      attempt = r.attempt;
      resName = name || r.name || (who && who.code) || "";
      resShow = (r && r.name && r.name !== name) ? r.name : resName;
      resGroup = group || "";
      questions = orderQuestions(r.questions || [], r.attempt || attempt, !!cfg.random_order && kind === "exam" && !PREVIEW);
      answers = questions.map(function () { return null; });
      fb = questions.map(function () { return null; });
      essays = {};
      cur = 0;
      if (r.expired && r.result) { startedAt = Date.now(); renderResult(r.result, true); return; }
      if (r.answers && r.answers.length) {
        answers = questions.map(function (q) {
          var v = r.answers[q.slot == null ? 0 : q.slot];
          return (v === null || v === undefined) ? null : Number(v);
        });
      }
      if (r.essays) {
        Object.keys(r.essays).forEach(function (k) {
          var s2 = Number(k);
          if (isNaN(s2)) return;
          var idx = -1;
          for (var z = 0; z < questions.length; z++) { if (questions[z].slot === s2) { idx = z; break; } }
          if (idx >= 0) essays[idx] = r.essays[k] || "";
        });
      }
      /* بنضم إجابات الجهاز (اللي اتحفظت والنت كان قاطع) للي على السيرفر */
      var locB = lread();
      if (locB && locB.attempt && String(locB.attempt) === String(attempt || "")) {
        var merged = false;
        questions.forEach(function (q, i) {
          var slot = q.slot == null ? i : q.slot;
          var v = (locB.answers || [])[slot];
          if (answers[i] === null && v !== null && v !== undefined && v !== "") { answers[i] = Number(v); merged = true; }
          var e = (locB.essays || {})[slot];
          if (e && String(e).trim() && !String(essays[i] || "").trim()) { essays[i] = e; merged = true; }
        });
        if (typeof locB.cur === "number" && locB.cur > 0 && locB.cur < questions.length) cur = locB.cur;
        if (merged) SYNC.pushNow = true;
      }
      if (r.resume) {
        for (var ri = 0; ri < questions.length; ri++) {
          var isE = (questions[ri].type || "mcq") === "essay";
          if (isE ? !(essays[ri] || "").trim() : answers[ri] === null) { cur = ri; break; }
        }
      }
      startLeft = (typeof r.left === "number" && r.left > 0) ? r.left : null;
      resumed = !!r.resume;
      startedAt = Date.now();
      endsAt = startedAt + (startLeft !== null ? startLeft : (cfg.minutes || 15) * 60) * 1000;
      if (cfg.closes_at) {
        var closeMs = new Date(cfg.closes_at).getTime();
        if (closeMs > startedAt && closeMs < endsAt) endsAt = closeMs;
      }
      renderQuiz();
    }).catch(function (e) {
      try { console.error("STARTFAIL", (e && e.stack) || e); } catch (x) {}
      msgBox("مش عارفين نبدأ", "في مشكلة في الاتصال. حدّث الصفحة وجرّب تاني.");
    });
  }

  /* ---------- 3) الأسئلة ---------- */
  function ytId(u) {
    var m = /(?:youtu\.be\/|[?&]v=|\/embed\/|\/shorts\/)([A-Za-z0-9_-]{11})/.exec(u || "");
    return m ? m[1] : "";
  }
  /* المرفقات بقت صور بس: صورة السؤال وصورة الشرح */
  function mediaHTML(m) {
    if (!m || !m.url || (m.kind && m.kind !== "image")) return "";
    return '<figure class="qz-fig"><img src="' + esc(m.url) + '" alt="شكل السؤال" loading="lazy"></figure>';
  }

  function renderQuiz() {
    var total = questions.length;
    mount.innerHTML = '' +
      '<div class="open-card qz">' +
        '<div class="qz-top">' +
          '<div class="qz-id">' +
            '<span class="qz-badge"><i class="dot"></i> امتحان</span>' +
            '<h1 class="qz-title">' + esc(cfg.title) + "</h1>" +
            '<p class="qz-who">' + esc(resShow || resName) + (resGroup ? " · " + esc(resGroup) : "") + "</p>" +
          "</div>" +
          '<div class="qz-timer" id="qz-timer"><span class="qz-timer-ic">' + ICON.clock + '</span>' +
            '<span class="qz-timer-val" id="t-val" dir="ltr">' + clock(startLeft !== null ? startLeft : (cfg.minutes || 15) * 60) + "</span></div>" +
        "</div>" +
        '<div class="qz-progress">' +
          '<div class="qz-bar"><span id="qz-bar" style="width:0%"></span></div>' +
          '<div class="qz-count" dir="ltr"><b id="qz-now">1</b><span class="sep">/</span><span>' + total + "</span></div>" +
        "</div>" +
        '<div class="qz-stage" id="qz-stage"></div>' +
        '<div class="qz-dots" id="qz-dots">' + questions.map(function (q, i) {
          return '<button type="button" class="qz-dot" data-jump="' + i + '" aria-label="سؤال ' + (i + 1) + '"><span>' + (i + 1) + "</span></button>";
        }).join("") + "</div>" +
        '<div class="qz-blank" id="qz-blank" hidden></div>' +
        '<div class="qz-actions">' +
          '<button class="btn btn-line qz-prev" type="button" id="qz-prev">' + ICON.back + " السابق</button>" +
          '<button class="btn btn-primary qz-next" type="button" id="qz-next">التالي ' + ICON.next + "</button>" +
          '<button class="btn btn-line qz-finish" type="button" id="qz-finish">إنهاء الامتحان</button>' +
        "</div>" +
        '<p class="qz-hint" id="qz-hint"></p>' +
        supportRow() +
      "</div>";

    var bar = document.getElementById("qz-bar");
    var now = document.getElementById("qz-now");
    var dots = document.getElementById("qz-dots");
    var stage = document.getElementById("qz-stage");
    var prev = document.getElementById("qz-prev");
    var next = document.getElementById("qz-next");
    var hint = document.getElementById("qz-hint");
    var tval = document.getElementById("t-val");
    var timerBox = document.getElementById("qz-timer");
    var prevLeft = null;

    tick = setInterval(function () {
      var left = Math.round((endsAt - Date.now()) / 1000);
      if (prevLeft === null) prevLeft = left + 1;
      if (tval) tval.textContent = clock(left);
      if (timerBox) {
        timerBox.classList.toggle("warn", left <= 300 && left > 60);
        timerBox.classList.toggle("crit", left <= 60);
      }
      if (prevLeft > 300 && left <= 300 && left > 0) {
        bigAlert("فاضل ٥ دقايق على آخر الوقت · راجع اللي جاوبته.", "warn", 7000);
      }
      if (prevLeft > 60 && left <= 60 && left > 0) {
        bigAlert("فاضل دقيقة واحدة بس · سلّم حالًا.", "danger", 12000);
      }
      prevLeft = left;
      if (left <= 0) {
        clearInterval(tick); tick = null;
        if (!submitted) submit(true);
      }
    }, 1000);

    bigAlert(pick(CHEERS_START), "cheer", 4500);
    if (resumed) bigAlert("كمّلت من حيث ما وقفت · الوقت اللي فاضل هو اللي محسوب.", "warn", 6500);

    if (kind === "exam" && !PREVIEW && attempt && !lockedScreen) installGuard();

    /* ---------- حماية: علامة مائية · خروج · منع النسخ ---------- */
    function installGuard() {
      var busy = false, wasFs = !!document.fullscreenElement;

      if (wmEl && wmEl.parentNode) wmEl.parentNode.removeChild(wmEl);
      wmEl = document.createElement("div");
      wmEl.className = "qz-wm";
      wmEl.setAttribute("aria-hidden", "true");
      document.body.appendChild(wmEl);
      function wmStamp() {
        var d = new Date();
        return (resShow || resName) + (resGroup ? " · " + resGroup : "") + " · " +
          d.toLocaleDateString("ar-EG-u-nu-latn") + " · " +
          d.toLocaleTimeString("ar-EG-u-nu-latn", { hour: "2-digit", minute: "2-digit" });
      }
      function wmPaint() {
        var t = wmStamp(), html = "";
        for (var i = 0; i < 30; i++) html += "<span>" + esc(t) + "</span>";
        wmEl.innerHTML = html;
      }
      wmPaint();
      setInterval(wmPaint, 60000);

      function blockIt(e) { e.preventDefault(); return false; }
      if (!guardBound) {
        guardBound = true;
        ["copy", "cut", "paste", "contextmenu", "selectstart", "dragstart"].forEach(function (ev) {
          document.addEventListener(ev, blockIt, true);
        });
        document.addEventListener("keydown", function (e) {
          var k = (e.key || "").toLowerCase();
          if ((e.ctrlKey || e.metaKey) && (k === "c" || k === "p" || k === "s" || k === "u" || k === "a")) {
            e.preventDefault();
          }
        }, true);
      }

      /* خروج واحد = مرة واحدة: بنتجاهل أي إشارة خروج تانية خلال ١٠ ثواني
         (المتصفح بيبلّغ مرتين: الصفحة اتخفت + الصفحة اتقفلت) */
      var LEAVE_GAP = 10000;
      function leave(kindName) {
        if (busy || lockedScreen || submitted) return;
        var nowMs = Date.now();
        if (nowMs - lastLeaveAt < LEAVE_GAP) return;
        var soft = false;
        try { soft = sessionStorage.getItem("qz.soft") === "1"; } catch (e) {}
        if (soft) { try { sessionStorage.removeItem("qz.soft"); } catch (e) {} return; }
        lastLeaveAt = nowMs;
        busy = true;
        if (!window.REMOTE || !window.REMOTE.examLeave) { busy = false; return; }
        window.REMOTE.examLeave(attempt).then(function (r) {
          busy = false;
          if (!r || !r.ok) return;
          if (r.locked) lockNow(); else warnLeave();
        }).catch(function () { busy = false; });
      }

      function warnLeave() {
        if (lockedScreen || submitted) return;
        var ov = document.getElementById("qz-guard");
        if (ov) ov.parentNode.removeChild(ov);
        ov = document.createElement("div");
        ov.className = "qz-guard";
        ov.id = "qz-guard";
        ov.innerHTML = '' +
          '<div class="qz-guard-card">' +
            '<div class="qz-guard-ic">' + ICON.clock + '</div>' +
            '<h2>خرجت من صفحة الامتحان</h2>' +
            '<p>الوقت لسه بيعدّي. لو خرجت تاني، الامتحان هيتقفل ومش هتقدر تكمّل.</p>' +
            '<p class="qz-guard-note">اقعد على صفحة الامتحان لحد ما تسلّم.</p>' +
            '<button type="button" class="btn btn-primary" id="qz-guard-back">رجعني للامتحان</button>' +
          "</div>";
        document.body.appendChild(ov);
        var back = document.getElementById("qz-guard-back");
        back.addEventListener("click", function () {
          ov.parentNode.removeChild(ov);
          var el = document.documentElement;
          if (!document.fullscreenElement && el.requestFullscreen) {
            try { var pr = el.requestFullscreen(); if (pr && pr.catch) pr.catch(function () {}); } catch (e) {}
          }
        });
      }

      lockHook = function () { lockNow(); };

      function lockNow() {
        if (lockedScreen) return;
        lockedScreen = true;
        if (tick) { clearInterval(tick); tick = null; }
        if (beat) { clearInterval(beat); beat = null; }
        if (wmEl && wmEl.parentNode) wmEl.parentNode.removeChild(wmEl);
        var ov = document.getElementById("qz-guard");
        if (ov && ov.parentNode) ov.parentNode.removeChild(ov);
        document.body.classList.add("qz-locked");
        mount.innerHTML = '' +
          '<div class="open-card qz-lock">' +
            '<div class="qz-guard-ic">' + ICON.clock + '</div>' +
            '<h1>الامتحان اتقفل</h1>' +
            '<p>خرجت من صفحة الامتحان أكتر من المسموح، فالإمتحان اتقفل ومش هينفع تكمّل.</p>' +
            '<p class="qz-guard-note">ابعت طلب للمستر وهو يفتحهالك من اللوحة.</p>' +
            '<a class="btn btn-primary" id="qz-lock-ask" href="' + esc(reentryHref()) + '" target="_blank" rel="noopener">اطلب إعادة دخول</a>' +
            '<button type="button" class="btn btn-line" id="qz-lock-retry">جرّب تفتح تاني</button>' +
            '<p class="qz-hint" id="qz-lock-hint"></p>' +
            '<p class="qz-hint" id="qz-req-state"></p>' +
            supportRow() +
          "</div>";
        var ask = document.getElementById("qz-lock-ask");
        if (ask) ask.addEventListener("click", function () { setTimeout(openRequest, 250); });
        pollRequest();
        var retry = document.getElementById("qz-lock-retry");
        retry.addEventListener("click", function () {
          retry.disabled = true;
          window.REMOTE.examStart(targetId, resName, resGroup, (session() || {}).code || "").then(function (r) {
            if (r && r.ok && r.attempt) { location.reload(); return; }
            retry.disabled = false;
            var h = document.getElementById("qz-lock-hint");
            if (h) { h.textContent = "لسه مقفول. استنى المدرس يفتحه."; h.classList.add("show"); }
          }).catch(function () {
            retry.disabled = false;
            var h = document.getElementById("qz-lock-hint");
            if (h) { h.textContent = "مش عارفين نتأكد. جرّب تاني بعد شوية."; h.classList.add("show"); }
          });
        });
      }

      document.addEventListener("visibilitychange", function () {
        if (document.hidden) leave("hidden");
      });
      window.addEventListener("pagehide", function () { leave("pagehide"); });
      window.addEventListener("blur", function () { /* لا يحتسب الخروج من غير إخفاء الصفحة */ });
      document.addEventListener("fullscreenchange", function () {
        if (document.fullscreenElement) { wasFs = true; return; }
        if (wasFs && !submitted && !lockedScreen) leave("fullscreen");
        wasFs = false;
      });
    }

    function pushSave(force) {
      if (PREVIEW || !attempt || submitted || kind !== "exam" || !window.REMOTE.examSave) return;
      snapshot();
      var t = Date.now();
      if (!force && t - lastSave < 1200) {
        if (saveTimer) clearTimeout(saveTimer);
        saveTimer = setTimeout(function () { pushSave(true); }, 1400);
        return;
      }
      lastSave = t;
      if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
      window.REMOTE.examSave(attempt, packAnswers(), packEssays()).then(function (r) {
        if (!r) return;
        if (r.reason === "locked") { if (lockHook) lockHook(); return; }
        if (r.reason === "expired" || r.reason === "done") {
          if (r.result) { submitted = true; if (tick) { clearInterval(tick); tick = null; } renderResult(r.result, true); }
          return;
        }
        if (r.ok && typeof r.left === "number" && !submitted) {
          var want = Date.now() + r.left * 1000;
          if (Math.abs(want - endsAt) > 5000) { endsAt = want; snapshot(); }
        }
        SYNC.failed = false;
        SYNC.offline = false;
        if (SYNC.retrySave) { clearTimeout(SYNC.retrySave); SYNC.retrySave = null; }
        refreshBar();
      }).catch(function () {
        SYNC.failed = true;
        refreshBar();
        /* بنحاول نرفع الإجابات تاني كل 5 ثواني لحد ما النت يرجع */
        if (!SYNC.retrySave) {
          SYNC.retrySave = setTimeout(function () {
            SYNC.retrySave = null;
            if (!submitted) pushSave(true);
          }, 5000);
        }
      });
    }
    if (kind === "exam" && !PREVIEW && attempt) {
      beat = setInterval(function () { pushSave(true); }, 20000);
      document.addEventListener("visibilitychange", function () {
        if (!document.hidden) pushSave(true);
      });
      window.addEventListener("pagehide", function () { pushSave(true); });
    }

    function cardHTML() {
      var q = questions[cur], f = fb[cur], last = cur === questions.length - 1;
      var type = q.type || "mcq";
      var head = '<div class="qz-card-head">' +
          '<span class="qz-qnum">السؤال ' + (cur + 1) + " من " + questions.length + "</span>" +
          '<span class="qz-type t-' + type + '">' +
            (type === "essay" ? "سؤال مقالي" : type === "tf" ? "صح أو خطأ" : "اختيار من متعدد") + "</span>" +
          '<span class="qz-marks" dir="ltr">' + window.marksText(q.points) + "</span>" +
          (last ? '<span class="qz-last">آخر سؤال</span>' : "") +
        "</div>";

      if (type === "essay") {
        var val = essays[cur] || "";
        return '<section class="qz-card is-essay" data-q="' + cur + '">' + head +
          '<h2 class="qz-q">' + esc(q.q) + "</h2>" +
          (q.image ? '<figure class="qz-fig"><img src="' + esc(q.image) + '" alt="شكل السؤال" loading="lazy"></figure>' : "") +
          mediaHTML(q.media) +
          '<p class="qz-essay-hint">اكتب إجابتك بأسلوبك. السؤال ده بيتصحح من المعلّم بعد التسليم.</p>' +
          '<textarea class="qz-essay" id="essay-in" rows="7" maxlength="2000" placeholder="اكتب إجابتك هنا…">' + esc(val) + "</textarea>" +
          '<div class="qz-essay-foot"><span dir="ltr" id="essay-count">' + val.length + "</span><span>من 2000 حرف</span></div>" +
          "</section>";
      }

      var opts = (q.options || []).map(function (o, oi) {
        var cls = "qz-opt";
        if (f) {
          if (oi === f.answer) cls += " is-right";
          else if (oi === answers[cur]) cls += " is-wrong";
          cls += " is-locked";
        } else if (answers[cur] === oi) cls += " is-picked";
        return '<button type="button" class="' + cls + '" data-oi="' + oi + '"' + (f ? " disabled" : "") + '>' +
          '<span class="qz-opt-key" dir="ltr">' + (oi + 1) + "</span>" +
          '<span class="qz-opt-text">' + esc(o) + "</span>" +
          '<span class="qz-opt-tick" aria-hidden="true">' + ICON.check + "</span></button>";
      }).join("");

      var feedback = "";
      if (f) {
        feedback = '<div class="qz-fb ' + (f.correct ? "good" : "bad") + '">' +
          '<div class="qz-fb-head">' + (f.correct ? ICON.check + " إجابة صح" : "✕ إجابة غلط") + "</div>" +
          (!f.correct && f.answer !== null && f.answer >= 0 && q.options[f.answer]
            ? '<p class="qz-fb-ans">الإجابة الصح: <b>' + esc(q.options[f.answer]) + "</b></p>" : "") +
          (f.why ? '<p class="qz-fb-why">' + esc(f.why) + "</p>" : "") +
          mediaHTML(q.why_media) +
          "</div>";
      }

      return '<section class="qz-card' + (type === "tf" ? " is-tf" : "") + '" data-q="' + cur + '">' + head +
        '<h2 class="qz-q">' + esc(q.q) + "</h2>" +
        (q.image ? '<figure class="qz-fig"><img src="' + esc(q.image) + '" alt="شكل السؤال" loading="lazy"></figure>' : "") +
        mediaHTML(q.media) +
        '<div class="qz-opts">' + opts + "</div>" +
        feedback +
        "</section>";
    }

    function paint(animate) {
      stage.innerHTML = cardHTML();
      var card = stage.querySelector(".qz-card");
      if (animate !== false) requestAnimationFrame(function () { card.classList.add("in"); });
      else card.classList.add("in", "no-anim");
      bar.style.width = Math.round(((cur + 1) / questions.length) * 100) + "%";
      now.textContent = cur + 1;
      prev.disabled = cur === 0;
      var last = cur === questions.length - 1;
      next.innerHTML = last ? "سلّم الامتحان" : "التالي " + ICON.next;
      next.classList.toggle("is-submit", last);
      next.disabled = false;
      hint.classList.remove("show");
      Array.prototype.forEach.call(dots.children, function (d, i) {
        d.classList.toggle("is-cur", i === cur);
        d.classList.toggle("is-done", !!fb[i] || answers[i] !== null || !!((essays[i] || "").trim()));
      });
      snapshot();
      refreshBar();
    }

    stage.addEventListener("input", function (e) {
      if (!e.target.classList || !e.target.classList.contains("qz-essay")) return;
      essays[cur] = e.target.value;
      snapshot();
      pushSave(false);
      var c = document.getElementById("essay-count");
      if (c) c.textContent = e.target.value.length;
      var d = dots.children[cur];
      if (d) d.classList.toggle("is-done", !!e.target.value.trim());
    });

    stage.addEventListener("click", function (e) {
      var opt = e.target.closest(".qz-opt");
      if (!opt || fb[cur] || submitted) return;
      var oi = Number(opt.getAttribute("data-oi"));
      answers[cur] = oi;
      snapshot();
      pushSave(true);
      Array.prototype.forEach.call(stage.querySelectorAll(".qz-opt"), function (b) {
        b.classList.toggle("is-picked", Number(b.getAttribute("data-oi")) === oi);
      });
      var check = kind === "exam" ? window.REMOTE.examCheck : window.REMOTE.openExamCheck;
      var qi = cur;
      if (!check || cfg.show_feedback === false) {
        if (qi < questions.length - 1) setTimeout(function () { if (cur === qi && answers[qi] !== null) { cur++; paint(); } }, 220);
        return;
      }
      check(attempt, (questions[qi] && questions[qi].slot != null) ? questions[qi].slot : qi, oi).then(function (r) {
        if (!r || !r.ok) {
          if (cur === qi && qi < questions.length - 1) { cur++; paint(); }
          return;
        }
        fb[qi] = r;
        if (cur === qi) {
          paint(false);
          var f = stage.querySelector(".qz-fb");
          if (f) f.classList.add("pop");
        }
      }).catch(function () {
        if (cur === qi && qi < questions.length - 1) { cur++; paint(); }
      });
    });

    function goNext() {
      var isEssay = (questions[cur].type || "mcq") === "essay";
      var skipped = isEssay ? !(essays[cur] || "").trim() : answers[cur] === null;
      if (skipped) {
        hint.textContent = "السؤال ده من غير إجابة — هيتحسب غلط لو سلّمت كده. تقدر ترجع له في أي وقت.";
        hint.classList.add("show");
      }
      if (cur === questions.length - 1) { requestSubmit(); return; }
      cur++; paint();
    }
    next.addEventListener("click", goNext);

    /* ---------- تحذير الأسئلة الفاضية (مرة واحدة وبعدها التسليم بيمشي) ---------- */
    var warnedBlanks = false;
    function blankList() {
      var out = [];
      questions.forEach(function (q, i) {
        var isE = (q.type || "mcq") === "essay";
        var empty = isE ? !(essays[i] || "").trim() : answers[i] === null;
        if (empty) out.push(i);
      });
      return out;
    }
    function paintBlankDots(list) {
      if (!dots) return;
      Array.prototype.forEach.call(dots.children, function (d, i) {
        if (!d || !d.classList) return;
        d.classList.toggle("is-blank", list.indexOf(i) >= 0);
      });
    }
    function showBlankBox(list) {
      var box = document.getElementById("qz-blank");
      if (!box) return;
      box.innerHTML = '<div class="qb-head">' +
          "<b>" + (list.length === 1 ? "فاضل سؤال واحد من غير إجابة" : "فاضل " + list.length + " أسئلة من غير إجابة") + "</b>" +
          "<span>لو سلّمت كده، الأسئلة دي بتتحسب غلط (صفر).</span></div>" +
        '<div class="qb-chips">' + list.map(function (i) {
          return '<button type="button" class="qb-chip" data-blank="' + i + '">سؤال ' + (i + 1) + "</button>";
        }).join("") + "</div>" +
        '<div class="qb-acts">' +
          '<button type="button" class="btn btn-line btn-sm" id="qb-back">رجوع للأسئلة</button>' +
          '<button type="button" class="btn btn-primary btn-sm" id="qb-send">سلّم برضه</button>' +
        "</div>";
      box.hidden = false;
      paintBlankDots(list);
      box.onclick = function (e) {
        var chip = e.target.closest("[data-blank]");
        if (chip) {
          cur = Number(chip.getAttribute("data-blank"));
          box.hidden = true;
          paint();
          return;
        }
        if (e.target.closest("#qb-send")) { box.hidden = true; submit(false); return; }
        if (e.target.closest("#qb-back")) {
          box.hidden = true;
          var first = list[0];
          if (first != null) { cur = first; paint(); }
          return;
        }
      };
      if (box.scrollIntoView) box.scrollIntoView({ block: "center", behavior: "smooth" });
    }
    function requestSubmit() {
      var blanks = blankList();
      if (blanks.length && !warnedBlanks) {
        warnedBlanks = true;
        showBlankBox(blanks);
        return;
      }
      submit(false);
    }
    var fin = document.getElementById("qz-finish");
    if (fin) fin.addEventListener("click", requestSubmit);
    prev.addEventListener("click", function () { if (cur > 0) { cur--; paint(); } });
    dots.addEventListener("click", function (e) {
      var b = e.target.closest("[data-jump]");
      if (!b) return;
      var i = Number(b.getAttribute("data-jump"));
      var isEssay = (questions[cur].type || "mcq") === "essay";
      if (i > cur && (isEssay ? !(essays[cur] || "").trim() : answers[cur] === null)) {
        hint.textContent = "جاوب السؤال ده الأول."; hint.classList.add("show"); return;
      }
      cur = i; paint();
    });
    document.addEventListener("keydown", function (e) {
      if (submitted) return;
      if (/^[1-9]$/.test(e.key)) {
        var b = stage.querySelector('.qz-opt[data-oi="' + (Number(e.key) - 1) + '"]');
        if (b && !b.disabled) b.click();
      } else if (e.key === "ArrowLeft") goNext();
      else if (e.key === "ArrowRight") prev.click();
    });

    pushSaveRef = pushSave;
    if (window.SUPPORT) { SUPPORT.setName(resShow || resName); SUPPORT.setGroup(resGroup); }
    refreshBar();
    if (SYNC.pushNow) { SYNC.pushNow = false; setTimeout(function () { pushSave(true); }, 600); }
    paint();
  }

  /* ---------- 4) التسليم ---------- */
  function submit(auto) {
    if (submitted) return;
    submitted = true;
    if (PREVIEW) {
      if (tick) { clearInterval(tick); tick = null; }
      var pvScore = 0, pvTotal = 0, pvPend = 0, pvPendMarks = 0;
      questions.forEach(function (q, i) {
        var pts = q.points || 1;
        pvTotal += pts;
        if ((q.type || "mcq") === "essay") { pvPend++; pvPendMarks += pts; }
        else if (answers[i] === q.correct) pvScore += pts;
      });
      var pvReview = questions.map(function (q, i) {
        return { q: q.q, options: q.options || [], correct: q.correct, mine: answers[i], type: q.type || "mcq", why: q.why || "" };
      });
      renderResult({ ok: true, score: pvScore, total: pvTotal, auto_total: pvTotal - pvPendMarks, pending: pvPend, essays: {}, preview: true, review: pvReview });
      return;
    }
    if (tick) { clearInterval(tick); tick = null; }
    var next = document.getElementById("qz-next");
    var hint = document.getElementById("qz-hint");
    if (next) { next.disabled = true; next.innerHTML = "بنسلّم…"; }
    if (auto && hint) {
      hint.textContent = (cfg.closes_at && new Date(cfg.closes_at).getTime() <= Date.now())
        ? "وقت الامتحان خلص، بنسلّم إجاباتك." : "الوقت خلص، بنسلّم إجاباتك.";
      hint.classList.add("show");
    }
    var call = kind === "exam" ? window.REMOTE.examSubmit : window.REMOTE.openExamSubmit;
    function failed(isNet) {
      submitted = false;
      SYNC.failed = true;
      if (next) { next.disabled = false; next.innerHTML = "سلّم الامتحان"; }
      if (kind === "exam" && !PREVIEW) {
        queueSubmit();
        if (hint) {
          hint.textContent = isNet
            ? "النت مش واصل. إجاباتك محفوظة على جهازك، وهتتسلّم لوحدها أول ما النت يرجع."
            : "مش عارفين نسلّم. إجاباتك محفوظة على جهازك وبنحاول تاني لوحدنا.";
          hint.classList.add("show");
        }
        refreshBar();
        return;
      }
      if (hint) { hint.textContent = "مش عارفين نسلّم. جرّب تاني."; hint.classList.add("show"); }
    }
    function done(r) {
      if (beat) { clearInterval(beat); beat = null; }
      if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
      renderResult(r, !!r.late || auto);
      if (kind === "exam" && !PREVIEW && attempt && window.REMOTE.examReview && !r.review) {
        window.REMOTE.examReview(attempt).then(function (rv) {
          if (!rv || !rv.ok) return;
          if (rv.allowed && rv.review) { r.review = rv.review; renderResult(r, !!r.late || auto); return; }
          if (rv.reason === "waiting") {
            var box = document.querySelector(".review-list");
            if (box) box.innerHTML = '<p class="muted">الإجابات الصح هتظهر هنا بعد ما الامتحان يقفل.</p>';
          }
        }).catch(function () {});
      }
    }
    call(attempt, packAnswers(), packEssays()).then(function (r) {
      if (!r || !r.ok) {
        if (r && (r.reason === "done" || r.reason === "expired")) {
          if (r.result) { done(r.result); return; }
          var loc = snapshot("done") || {};
          loc.state = "done";
          lwrite(loc);
          showLocalDone(loc);
          return;
        }
        failed(false);
        return;
      }
      done(r);
    }).catch(function () { failed(true); });
  }

  /* ---------- 5) النتيجة ---------- */
  function pushCardHTML() {
    if (PREVIEW) return "";
    if (!window.PUSH || !window.PUSH.supported()) return "";
    if (window.PUSH.permission() === "granted") return "";
    return '<div class="push-card" id="push-card">' +
      '<div class="pc-top"><span class="pc-bell">🔔</span>' +
        '<div class="pc-txt"><b>عايز تعرف درجتك أول واحد؟</b>' +
        '<p>شغّل الإشعارات: أول ما درجة سؤالك المقالي تتحسب، أو امتحان جديد يفتح، هيوصلك إشعار على شاشة الموبايل.</p></div>' +
      '</div>' +
      '<div class="pc-acts"><button type="button" class="btn btn-primary" id="push-on">شغّل الإشعارات</button>' +
      '<span class="pc-note" id="push-note">دوسة واحدة، وتقدر توقفها في أي وقت من المتصفح.</span></div>' +
    '</div>';
  }

  function renderResult(r, expired) {
    if (beat) { clearInterval(beat); beat = null; }
    if (tick) { clearInterval(tick); tick = null; }
    var spent = Math.round((Date.now() - startedAt) / 1000);
    var essaysMap = r.essays || {};
    var pending = r.pending || 0;
    var autoTotal = (r.auto_total === undefined || r.auto_total === null) ? r.total : r.auto_total;
    var shownTotal = r.total || autoTotal;
    var pendingMarks = Math.max(0, (r.total || 0) - (autoTotal || 0));
    var p = shownTotal ? pct(r.score, shownTotal) : 0;
    var title = pending
      ? (pending === 1 ? "تسليمك وصل · فاضل سؤال مقالي بيتصحح." : "تسليمك وصل · فاضل " + pending + " أسئلة مقالية بتتصحح.")
      : p === 100 ? "تمام، كل الإجابات صح." :
        p >= 80 ? "ممتاز، قريب جدًا من الدرجة الكاملة." :
        p >= 60 ? "كويس، راجع الأسئلة اللي تحت." : "محتاج ترجع للشرح تاني قبل ما تكمّل.";
    var cheerText = pick(pending ? CHEERS_RESULT.mid :
      p >= 80 ? CHEERS_RESULT.high : p >= 50 ? CHEERS_RESULT.mid : CHEERS_RESULT.low);
    var review = r.review || [];
    var wrongList = review.map(function (q, qi) {
      return { n: qi + 1, q: q.q, mine: q.mine, correct: q.correct, type: q.type || "mcq",
        why: q.why || "", answer: (q.options || [])[q.correct] || "" };
    }).filter(function (x) { return x.type !== "essay" && x.mine !== x.correct; });
    var essayCount = review.filter(function (q) { return (q.type || "mcq") === "essay"; }).length;
    var blankEssays = review.filter(function (q, qi) {
      if ((q.type || "mcq") !== "essay") return false;
      var e = essaysMap[String(qi)] || {};
      var graded = e.score !== null && e.score !== undefined;
      return !(e.text || "").trim() && !graded;
    }).length;
    var lostMarks = Math.max(0, (r.total || 0) - (r.score || 0));
    function bannerHtml() {
      if (wrongList.length) {
        return '<div class="res-wrongs"><h4>خطة المراجعة — راجع الأسئلة دي (' + wrongList.length + ')</h4>' +
          wrongList.map(function (w) {
            return '<div class="wrong-item"><p class="wq">' + w.n + ". " + esc(w.q) + "</p>" +
              (w.answer ? '<p class="wa">الصح: <b>' + esc(w.answer) + "</b></p>" : '<p class="wa muted">الإجابة الصح هتظهر بعد ما المعلّم يحددها.</p>') +
              (w.why ? '<p class="why">' + esc(w.why) + "</p>" : "") + "</div>";
          }).join("") +
          '<a class="wp-cta" href="practice.html"><span>تدرّب على حاجات زي دي</span><b>تدريب سريع · ' + 10 + ' أسئلة</b></a></div>';
      }
      if (pending) {
        return '<div class="res-wrongs perfect"><h4>مفيش ولا غلطة في الاختياري</h4>' +
          '<p class="wa">فاضل تصحيح ' + (pending === 1 ? "سؤال مقالي" : pending + " أسئلة مقالية") + ".</p></div>";
      }
      if (essayCount && essayCount === review.length) {
        return '<div class="res-wrongs perfect"><h4>إجاباتك وصلت</h4>' +
          '<p class="wa">الامتحان كله أسئلة مقالية، والدرجة بتظهر بعد التصحيح.</p></div>';
      }
      if (lostMarks > 0 && essayCount) {
        return '<div class="res-wrongs perfect"><h4>كل الاختيارات صح</h4>' +
          '<p class="wa">الـ' + lostMarks + ' درجة الناقصة من الأسئلة المقالية' +
          (blankEssays ? ' (' + blankEssays + ' من غير إجابة)' : "") + ".</p></div>";
      }
      if (lostMarks > 0) {
        return '<div class="res-wrongs"><h4>راجع الأسئلة اللي تحت</h4><p class="wa">فيه ' + lostMarks + ' درجة ناقصة.</p></div>';
      }
      return '<div class="res-wrongs perfect"><h4>مفيش ولا غلطة</h4><p class="wa">كل الإجابات صح.</p></div>';
    }
    window.scrollTo({ top: 0, behavior: "smooth" });

    function essayBlock(q, qi) {
      var e = essaysMap[String(qi)] || {};
      var graded = e.score !== null && e.score !== undefined;
      var pts = q.points || 1;
      return '<div class="review-item essay ' + (graded ? "graded" : "pending") + '">' +
        '<p class="rq"><span class="rq-num">' + (qi + 1) + '</span>' + esc(q.q) +
          ' <span class="qz-type t-essay">مقالي</span></p>' +
        '<div class="essay-answer"><span>إجابتك:</span><p>' + (e.text ? esc(e.text) : '<i class="muted">مفيش إجابة</i>') + "</p></div>" +
        (graded
          ? '<p class="ans essay-grade">درجة السؤال: <b class="tag-ok" dir="ltr">' + e.score + " / " + pts + "</b>" +
            (e.note ? "<br><span class=\"essay-note\">" + (/^تصحيح تلقائي/.test(e.note) ? "" : "ملاحظة المعلّم: ") + esc(e.note) + "</span>" : "") + "</p>"
          : '<p class="ans essay-wait">' + ICON.clock + " في انتظار تصحيح المعلّم</p>") +
        "</div>";
    }

    mount.innerHTML = '' +
      '<div class="open-card">' +
        '<div class="result open-result" aria-live="polite">' +
          '<div class="res-hero">' +
            '<div class="score-ring" id="ring" style="--p:0"><div class="inner">' +
              '<span class="score-num" dir="ltr" id="s-num">0/' + (shownTotal || r.total) + "</span>" +
              '<span class="score-pct" dir="ltr" id="s-pct">0%</span></div></div>' +
            '<div class="res-copy">' +
              '<p class="eyebrow">نتيجتك</p>' +
              '<h2 class="res-title">' + esc(title) + "</h2>" +
              '<p class="res-cheer">' + esc(cheerText) + "</p>" +
              '<p class="res-who">' + esc(resShow || resName || "طالب") + (resGroup ? " · " + esc(resGroup) : "") + "</p>" +
              '<p class="res-who2">' + esc(cfg.title) + "</p>" +
            "</div>" +
          "</div>" +
          pushCardHTML() +
          (expired
            ? '<div class="res-expired"><b>الوقت خلص.</b> الامتحان اتسلّم لوحده، والدرجة محسوبة على اللي جاوبته — اللي سيبته فاضي بيتحسب غلط.</div>'
            : "") +
          (pending
            ? '<div class="res-pending"><span class="rp-ic">' + ICON.clock + "</span><div>" +
              "<b>" + (pending === 1 ? "سؤال مقالي واحد" : pending + " أسئلة مقالية") + " في انتظار تصحيح المعلّم</b>" +
              "<p>درجتك دلوقتي <b dir=\"ltr\">" + r.score + "</b> من <b dir=\"ltr\">" + shownTotal + "</b>، وفاضل " +
              window.marksText(pendingMarks).replace("درجة واحدة", "درجة واحدة").replace("درجتان", "درجتين") +
              " هتتضاف بعد التصحيح.</p></div></div>"
            : "") +
          bannerHtml() +
          certCardHTML(p, shownTotal, pending, r) +
          '<div class="res-stats">' +
            '<div class="stat ok"><b dir="ltr">' + r.score + "/" + shownTotal + '</b><span>درجتك</span></div>' +
            (pending
              ? '<div class="stat wait"><b dir="ltr">' + pending + '</b><span>فاضل تصحيح</span></div>'
              : (wrongList.length
                  ? '<div class="stat bad"><b dir="ltr">' + (r.total - r.score) + '</b><span>غلط</span></div>'
                  : '<div class="stat wait"><b dir="ltr">' + (r.total - r.score) + '</b><span>ناقص · مقالي</span></div>')) +
            '<div class="stat"><b dir="ltr">' + clock(spent) + "</b><span>الوقت</span></div>" +
          "</div>" +
          '<div class="review"><h4>مراجعة الإجابات</h4><div class="review-list">' +
            review.map(function (q, qi) {
              if ((q.type || "mcq") === "essay") return essayBlock(q, qi);
              var mine = q.mine, ok = mine === q.correct;
              var mineText = (mine === null || mine === undefined || !q.options || !q.options[mine]) ? "مفيش إجابة" : q.options[mine];
              return '<div class="review-item' + (ok ? "" : " bad") + '">' +
                '<p class="rq"><span class="rq-num">' + (qi + 1) + "</span>" + esc(q.q) + "</p>" +
                '<p class="ans">إجابتك: <b class="' + (ok ? "tag-ok" : "tag-bad") + '">' + esc(mineText) + "</b>" +
                (ok ? " ✓" : " ✕" + (((q.options || [])[q.correct]
                    ? "<br>الإجابة الصحيحة: <b>" + esc(q.options[q.correct]) + "</b>" : "") +
                    (q.why ? "<br>" + esc(q.why) : ""))) + "</p></div>";
            }).join("") +
          "</div></div>" +
          '<div class="result-actions"><button class="btn btn-blue" type="button" id="again-btn">امتحان تاني</button>' +
            '<a class="btn btn-line" href="index.html">رجوع للمنصة</a></div>' +
          supportRow() +
          '<p class="open-foot">' + (pending ? "النتيجة الأولية اتسجلت عند المعلّم، والدرجة النهائية بعد التصحيح." : "النتيجة دي اتسجلت عند المعلّم.") + "</p>" +
        "</div>" +
      "</div>";

    var ring = document.getElementById("ring");
    var num = document.getElementById("s-num");
    var pctEl = document.getElementById("s-pct");
    var t0 = performance.now(), dur = 850;
    (function step(t) {
      var k = Math.min(1, (t - t0) / dur);
      var e = 1 - Math.pow(1 - k, 3);
      var shown = Math.round(r.score * e), shownP = Math.round(p * e);
      ring.style.setProperty("--p", shownP);
      num.textContent = shown + "/" + (shownTotal || r.total);
      pctEl.textContent = shownP + "%";
      if (k < 1) requestAnimationFrame(step);
    })(t0);

    var again = document.getElementById("again-btn");
    if (again) again.addEventListener("click", function () { location.reload(); });

    try { wireCert(p, shownTotal, pending, r); } catch (e) {}

    if (!PREVIEW && attempt && window.PUSH && window.PUSH.supported() && window.PUSH.permission() === "granted") {
      try { window.PUSH.enable({ role: "student", attempt: attempt }); } catch (e) {}
    }
    var pbtn = document.getElementById("push-on");
    if (pbtn) pbtn.addEventListener("click", function () {
      pbtn.disabled = true;
      pbtn.textContent = "بنجهّز…";
      window.PUSH.enable({ role: "student", attempt: attempt }).then(function (res) {
        var card = document.getElementById("push-card");
        if (res && res.ok) {
          if (card) {
            card.classList.add("done");
            card.innerHTML = '<div class="pc-top"><span class="pc-bell">✓</span>' +
              '<div class="pc-txt"><b>تمام، الإشعارات شغالة</b>' +
              '<p>هنبلّغك أول ما درجتك تتحدّث أو امتحان جديد يفتح.</p></div></div>';
          }
          return;
        }
        pbtn.disabled = false;
        pbtn.textContent = "شغّل الإشعارات";
        var note = document.getElementById("push-note");
        if (note) {
          note.textContent = (res && res.reason === "denied")
            ? "المتصفح رفض الإشعارات — تقدر تسمح بيها من إعدادات الموقع (علامة القفل جنب العنوان)."
            : "مش قادرين نشغّل الإشعارات على المتصفح ده.";
        }
      });
    });
  }
  /* ---------- شهادة تقدير للمتفوق ---------- */
  var CERT_MIN = 85;
  var CERT_FONT = '"Cairo","Tajawal","Noto Kufi Arabic","Noto Naskh Arabic",Tahoma,Arial,sans-serif';

  function certStyles() {
    if (document.getElementById("cert-style")) return;
    var st = document.createElement("style");
    st.id = "cert-style";
    st.textContent = ""
      + ".wp-cta{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:12px;"
      + "padding:13px 16px;border-radius:14px;background:#0F2B4C;color:#fff;text-decoration:none;font-size:14.5px;font-weight:800}"
      + ".wp-cta b{color:#F2B75C;font-size:13px;font-weight:800}"
      + ".res-wrongs .why{margin:4px 0 0;font-size:13.5px;line-height:1.8;color:#5b6b7f}"
      + ".cert-card{display:flex;flex-wrap:wrap;align-items:center;gap:14px;margin:16px 0;padding:16px 18px;"
      + "border-radius:16px;border:1.5px solid #E8A33D;background:linear-gradient(135deg,#FFF8EA,#FFFDF8)}"
      + ".cert-card .cc-badge{flex:0 0 auto;width:46px;height:46px;border-radius:50%;background:#0F2B4C;color:#F2B75C;"
      + "display:grid;place-items:center;font-size:22px}"
      + ".cert-card .cc-txt{flex:1 1 200px;min-width:180px}"
      + ".cert-card .cc-txt b{display:block;font-size:16.5px;color:#0F2B4C;margin-bottom:4px}"
      + ".cert-card .cc-txt p{margin:0;font-size:13.5px;line-height:1.8;color:#5b6b7f}"
      + ".cert-card .cc-actions{display:flex;flex-wrap:wrap;gap:8px;flex:0 0 auto}"
      + ".cert-card .cc-actions .btn{padding:11px 15px;font-size:14px}";
    document.head.appendChild(st);
  }

  function certCardHTML(p, total, pending) {
    if (pending || !(total > 0) || p < CERT_MIN) return "";
    return '<div class="cert-card">' +
      '<div class="cc-badge" aria-hidden="true">★</div>' +
      '<div class="cc-txt"><b>شهادة تقدير</b>' +
        "<p>جبت " + p + "% — إنجاز يستاهل. نزّل شهادة تقدير باسمك وامتحانك، تقدر تطبعها أو تبعتها لأهلك.</p></div>" +
      '<div class="cc-actions">' +
        '<button class="btn btn-primary" type="button" id="cert-get">نزّل الشهادة</button>' +
        '<button class="btn btn-line" type="button" id="cert-print">طباعة / PDF</button>' +
        '<button class="btn btn-line" type="button" id="cert-share" hidden>مشاركة</button>' +
      "</div></div>";
  }

  function fitText(g, text, maxW, bigFont, smallFont) {
    g.font = bigFont;
    if (g.measureText(text).width <= maxW) return text;
    g.font = smallFont;
    var t = text;
    while (g.measureText(t).width > maxW && t.length > 8) t = t.slice(0, -2);
    return t === text ? text : t + "…";
  }

  function drawCert(cv, d) {
    var W = 1754, H = 1240;
    cv.width = W; cv.height = H;
    var g = cv.getContext("2d");
    g.textAlign = "center";
    try { g.direction = "rtl"; } catch (e) {}
    g.fillStyle = "#0F2B4C"; g.fillRect(0, 0, W, H);
    g.strokeStyle = "#E8A33D"; g.lineWidth = 3; g.strokeRect(40, 40, W - 80, H - 80);
    g.fillStyle = "#FFFFFF"; g.fillRect(66, 66, W - 132, H - 132);
    g.strokeStyle = "rgba(232,163,61,.55)"; g.lineWidth = 2; g.strokeRect(92, 92, W - 184, H - 184);

    g.fillStyle = "#8a6b1f"; g.font = "700 29px " + CERT_FONT;
    g.fillText("منصة م/ عبدالناصر حنفي · الأحياء والجيولوجيا", W / 2, 186);

    g.fillStyle = "#0F2B4C"; g.font = "900 96px " + CERT_FONT;
    g.fillText("شهادة تقدير", W / 2, 330);

    g.strokeStyle = "#E8A33D"; g.lineWidth = 4;
    g.beginPath(); g.moveTo(W / 2 - 150, 372); g.lineTo(W / 2 + 150, 372); g.stroke();

    g.fillStyle = "#5b6b7f"; g.font = "600 33px " + CERT_FONT;
    g.fillText("تُمنح هذه الشهادة إلى", W / 2, 452);

    g.fillStyle = "#0F2B4C";
    var nm = fitText(g, d.name || "الطالب", W - 380, "900 82px " + CERT_FONT, "900 54px " + CERT_FONT);
    g.fillText(nm, W / 2, 566);

    g.fillStyle = "#5b6b7f"; g.font = "600 33px " + CERT_FONT;
    g.fillText("لتفوّقه في امتحان", W / 2, 656);

    g.fillStyle = "#0F2B4C";
    var ex = fitText(g, d.exam || "", W - 340, "800 48px " + CERT_FONT, "800 32px " + CERT_FONT);
    g.fillText("«" + ex + "»", W / 2, 726);

    g.fillStyle = "#b8860b"; g.font = "900 64px " + CERT_FONT;
    g.fillText(d.pct + "%", W / 2, 826);

    g.fillStyle = "#5b6b7f"; g.font = "600 28px " + CERT_FONT;
    g.fillText(d.score + " من " + d.total + " درجة · " + d.date, W / 2, 884);

    /* ختم */
    var cx = W - 400, cy = 1030, r = 84;
    g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2);
    g.fillStyle = "#FFF6E3"; g.fill();
    g.strokeStyle = "#E8A33D"; g.lineWidth = 5; g.stroke();
    g.beginPath(); g.arc(cx, cy, r - 14, 0, Math.PI * 2);
    g.strokeStyle = "rgba(232,163,61,.5)"; g.lineWidth = 2; g.stroke();
    g.fillStyle = "#b8860b"; g.font = "900 44px " + CERT_FONT;
    g.fillText("★", cx, cy + 4);
    g.font = "800 24px " + CERT_FONT;
    g.fillText("متفوق", cx, cy + 40);

    /* توقيع */
    g.strokeStyle = "#0F2B4C"; g.lineWidth = 2;
    g.beginPath(); g.moveTo(250, 1052); g.lineTo(600, 1052); g.stroke();
    g.fillStyle = "#0F2B4C"; g.font = "800 30px " + CERT_FONT;
    g.fillText("م/ عبدالناصر حنفي", 425, 1036);
    g.fillStyle = "#5b6b7f"; g.font = "600 24px " + CERT_FONT;
    g.fillText("مدرّس الأحياء والجيولوجيا", 425, 1092);

    g.fillStyle = "#9aa8b8"; g.font = "600 22px " + CERT_FONT;
    g.fillText("شهادة تقدير · منصة الأحياء والجيولوجيا للصف الثالث الثانوي", W / 2, H - 108);
  }

  function certDate(d) {
    try {
      return new Date(d).toLocaleDateString("ar-EG", { day: "numeric", month: "long", year: "numeric" });
    } catch (e) {
      return "";
    }
  }

  function wireCert(p, shownTotal, pending, r) {
    var get = document.getElementById("cert-get");
    if (!get) return;
    certStyles();
    var cv = document.createElement("canvas");
    /* الاسم المطبوع = نفس الاسم المسجّل مع المحاولة على السيرفر */
    var who = (r && r.name && String(r.name).trim()) ? String(r.name).trim()
      : ((resShow || resName || "").trim() || "طالب");
    drawCert(cv, {
      name: who,
      exam: cfg.title || "",
      pct: p,
      score: r.score,
      total: shownTotal || r.total || 0,
      date: certDate(r.submitted_at || Date.now())
    });

    function blobThen(cb) {
      if (cv.toBlob) cv.toBlob(cb, "image/png");
      else cb(null);
    }
    function fileName() {
      return "شهادة-تقدير-" + String(who).replace(/\s+/g, "-") + ".png";
    }

    get.addEventListener("click", function () {
      get.disabled = true;
      blobThen(function (b) {
        get.disabled = false;
        if (!b) return;
        var a = document.createElement("a");
        var url = URL.createObjectURL(b);
        a.href = url; a.download = fileName();
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 5000);
      });
    });

    var pr = document.getElementById("cert-print");
    if (pr) pr.addEventListener("click", function () {
      var url = cv.toDataURL("image/png");
      var w = window.open("", "_blank");
      if (!w) return;
      w.document.write('<!doctype html><html dir="rtl"><head><meta charset="utf-8"><title>شهادة تقدير</title>' +
        '<style>@page{size:A4 landscape;margin:0}html,body{margin:0;padding:0;background:#fff}img{width:100%;display:block}</style>' +
        '</head><body><img src="' + url + '" alt="شهادة تقدير"></body></html>');
      w.document.close();
      var im = w.document.querySelector("img");
      var go = function () { setTimeout(function () { try { w.focus(); w.print(); } catch (e) {} }, 300); };
      if (im && !im.complete) im.onload = go; else go();
    });

    var sh = document.getElementById("cert-share");
    if (sh && navigator.canShare) {
      blobThen(function (b) {
        if (!b) return;
        var file;
        try { file = new File([b], fileName(), { type: "image/png" }); } catch (e) { return; }
        if (!navigator.canShare({ files: [file] })) return;
        sh.hidden = false;
        sh.addEventListener("click", function () {
          navigator.share({ files: [file], title: "شهادة تقدير", text: "شهادة تقدير في " + (cfg.title || "الامتحان") }).catch(function () {});
        });
      });
    }
  }

  /* ---------- تكبير صورة السؤال ---------- */
  function zoomPic(url) {
    var o = document.getElementById("img-zoom");
    if (!o || !url) { if (url) window.open(url, "_blank"); return; }
    o.querySelector("img").src = url;
    o.hidden = false;
    document.documentElement.style.overflow = "hidden";
  }
  function zoomClose() {
    var o = document.getElementById("img-zoom");
    if (!o || o.hidden) return;
    o.hidden = true;
    o.classList.remove("zoomed");
    o.querySelector("img").src = "";
    document.documentElement.style.overflow = "";
  }
  document.addEventListener("click", function (e) {
    var oz = document.getElementById("img-zoom");
    if (oz && !oz.hidden) {
      if (e.target.closest("#img-zoom img")) { oz.classList.toggle("zoomed"); return; }
      if (e.target.closest("#img-zoom")) { zoomClose(); }
      return;
    }
    var im = e.target.closest(".qz-fig img, .qimg");
    if (im && im.getAttribute("src")) { zoomPic(im.getAttribute("src")); }
  }, true);
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") zoomClose(); });
})();

/* علامة إن السكربت الأساسي اشتغل (بيستخدمها guard.js للرجوع التلقائي) */
window.__abnhBooted = true;
