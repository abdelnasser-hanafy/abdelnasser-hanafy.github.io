/* صفحة المشرف: دخول بدعوة مرة واحدة، وبعدها جلسة طويلة.
   الصلاحية: امتحانه هو بس — تعديل ومراقبة وتحميل الأكسيل. مفيش أي حاجة تانية. */
(function () {
  "use strict";

  var KEY = "abnh_sup_session";
  var S = { sess: "", name: "", exam: null, tab: "exam", analysis: null, results: [] };
  var main = document.getElementById("sup-main");
  var titleEl = document.getElementById("sup-title");
  var subEl = document.getElementById("sup-sub");
  var exitBtn = document.getElementById("sup-exit");

  function esc(s) {
    return String(s === null || s === undefined ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function get(k) { try { return localStorage.getItem(k) || ""; } catch (e) { return ""; } }
  function set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function drop(k) { try { localStorage.removeItem(k); } catch (e) {} }
  function msg(text, bad) { return '<div class="sup-msg' + (bad ? " sup-bad" : "") + '">' + esc(text) + "</div>"; }

  function params() { return new URLSearchParams(location.search); }

  function boot() {
    var tok = params().get("t") || "";
    S.sess = get(KEY);
    if (tok) { renderInvite(tok); return; }
    if (S.sess) { checkSession(); return; }
    renderCodeLogin();
  }

  /* ---------- دعوة ---------- */
  function renderInvite(tok) {
    main.innerHTML = '<div class="sup-card"><p class="muted">بنفتح الدعوة…</p></div>';
    window.REMOTE.supInviteOpen(tok).then(function (r) {
      if (!r || !r.ok) {
        var why = { missing: "الدعوة دي مش موجودة.", used: "الدعوة دي اتستخدمت قبل كده.", revoked: "الدعوة دي اتلغت.", expired: "الدعوة دي انتهت مدتها (24 ساعة)." };
        main.innerHTML = '<div class="sup-card sup-wait"><div class="big">⌛</div><h2>الدعوة مش شغالة</h2><p>' +
          esc(why[(r && r.reason) || "missing"] || "الدعوة مش شغالة.") + "<br>اطلب من المعلّم دعوة جديدة.</p></div>";
        return;
      }
      main.innerHTML =
        '<div class="sup-card"><h3>دعوة مراقبة امتحان</h3>' +
          '<p class="muted" style="font-size:13px;margin:0 0 12px">المعلّم دعاك تتابع امتحان «' + esc(r.exam_title) + '».</p>' +
          '<label class="sup-field"><span>اسمك</span><input type="text" id="sup-name" maxlength="60" placeholder="اكتب اسمك"></label>' +
          '<label class="sup-field"><span>كود احتياطي للدخول (اختياري · 4 حروف أو أكتر)</span><input type="text" id="sup-code" maxlength="40" placeholder="لو نسيت الجهاز هتدخل بيه"></label>' +
          '<button type="button" class="btn btn-primary btn-block" id="sup-accept">موافق</button>' +
          '<p class="muted" style="font-size:12px;margin-top:10px">موافقتك مش بتفتحلك الامتحان على طول. طلبك بيروح للمعلّم، وهو اللي يوافق.</p>' +
        "</div>";
      document.getElementById("sup-accept").addEventListener("click", function () {
        var nm = document.getElementById("sup-name").value.trim();
        var cd = document.getElementById("sup-code").value.trim();
        if (nm.length < 3) { alert("اكتب اسمك"); return; }
        window.REMOTE.supAccept(tok, nm, cd).then(function (res) {
          if (!res || !res.ok) { alert("مقدرناش نسجل الطلب. جرّب تاني."); return; }
          set(KEY, res.session); S.sess = res.session; S.name = res.name || nm;
          history.replaceState({}, "", "sup.html");
          renderWaiting(S.name);
        }).catch(function () { alert("في مشكلة في الاتصال. جرّب تاني."); });
      });
    }).catch(function () {
      main.innerHTML = '<div class="sup-card">' + msg("في مشكلة في الاتصال. حدّث الصفحة.", true) + "</div>";
    });
  }

  function renderWaiting(name) {
    exitBtn.style.display = "";
    main.innerHTML = '<div class="sup-card sup-wait"><div class="big">⏳</div>' +
      "<h2>طلبك اتبعت للمعلم، مستني موافقته</h2>" +
      "<p>أهلاً " + esc(name || "") + ".<br>لما المعلّم يوافق، الصفحة هتفتح لوحدها.</p>" +
      '<p class="muted" style="font-size:12px">مش محتاج تعمل حاجة.</p></div>';
    clearInterval(S.poll);
    S.poll = setInterval(function () { checkSession(true); }, 15000);
  }

  function checkSession(silent) {
    if (!S.sess) { renderCodeLogin(); return; }
    window.REMOTE.supMe(S.sess).then(function (r) {
      if (!r || !r.ok) {
        var why = (r && r.reason) || "bad_session";
        if (why === "pending") { renderWaiting((r && r.name) || S.name); return; }
        if (why === "suspended") {
          clearInterval(S.poll);
          exitBtn.style.display = "";
          main.innerHTML = '<div class="sup-card sup-wait"><div class="big">⛔</div><h2>صلاحيتك موقوفة</h2>' +
            "<p>المعلّم وقف صلاحيتك مؤقتًا.<br>كلّم المعلّم لو محتاج ترجع.</p></div>";
          return;
        }
        if (why === "rejected") {
          drop(KEY); S.sess = "";
          main.innerHTML = '<div class="sup-card sup-wait"><div class="big">✋</div><h2>المعلّم رفض الطلب</h2><p>مش معاك صلاحية على المنصة.</p></div>';
          return;
        }
        drop(KEY); S.sess = "";
        if (!silent) renderCodeLogin();
        return;
      }
      clearInterval(S.poll);
      S.name = r.name || "";
      loadExam();
    }).catch(function () { if (!silent) main.innerHTML = '<div class="sup-card">' + msg("في مشكلة في الاتصال. حدّث الصفحة.", true) + "</div>"; });
  }

  function renderCodeLogin() {
    exitBtn.style.display = "none";
    main.innerHTML = '<div class="sup-card"><h3>دخول المشرف</h3>' +
      '<label class="sup-field"><span>الكود</span><input type="text" id="sup-lcode" maxlength="40"></label>' +
      '<button type="button" class="btn btn-primary btn-block" id="sup-lbtn">دخول</button>' +
      '<p class="muted" style="font-size:12px;margin-top:10px">الكود ده للحالات اللي بتفتح فيها من جهاز جديد. الدخول العادي بيبقى محفوظ على جهازك.</p></div>';
    document.getElementById("sup-lbtn").addEventListener("click", function () {
      var c = document.getElementById("sup-lcode").value.trim();
      if (!c) return;
      window.REMOTE.supLoginCode(c).then(function (r) {
        if (!r || !r.ok) {
          var why = (r && r.reason) || "";
          main.insertAdjacentHTML("beforeend", msg(why === "suspended" ? "صلاحيتك موقوفة. كلّم المعلّم." : "الكود مش صح.", true));
          return;
        }
        set(KEY, r.session); S.sess = r.session; S.name = r.name || "";
        checkSession();
      }).catch(function () { main.insertAdjacentHTML("beforeend", msg("في مشكلة في الاتصال.", true)); });
    });
  }

  /* ---------- شاشة الامتحان ---------- */
  function loadExam() {
    window.REMOTE.supExamGet(S.sess).then(function (r) {
      if (!r || !r.ok) {
        var why = (r && r.reason) || "";
        main.innerHTML = '<div class="sup-card">' + msg(why === "suspended" ? "صلاحيتك موقوفة." : "مقدرناش نفتح الامتحان.", true) + "</div>";
        return;
      }
      S.exam = r;
      renderApp();
    }).catch(function () {
      main.innerHTML = '<div class="sup-card">' + msg("في مشكلة في الاتصال. حدّث الصفحة.", true) + "</div>";
    });
  }

  function renderApp() {
    exitBtn.style.display = "";
    var e = S.exam;
    titleEl.textContent = "امتحان: " + (e.title || "");
    subEl.textContent = S.name + " · مشرف مراقبة";
    main.innerHTML =
      '<div class="sup-card" style="display:flex;align-items:center;justify-content:space-between;gap:8px">' +
        "<div><b style='font-size:14px'>" + esc(e.title) + "</b><div class='muted' style='font-size:12px'>" +
        e.questions.length + " سؤال · " + e.duration + " دقيقة · " + (e.active ? "ظاهر للطلبة" : "مخفي") + "</div></div>" +
        "<button type='button' class='btn btn-line btn-sm' id='sup-reload'>تحديث</button>" +
      "</div>" +
      '<div class="sup-tabs">' +
        '<button type="button" data-tab="exam" class="' + (S.tab === "exam" ? "on" : "") + '">الامتحان</button>' +
        '<button type="button" data-tab="mon" class="' + (S.tab === "mon" ? "on" : "") + '">المراقبة</button>' +
        '<button type="button" data-tab="xls" class="' + (S.tab === "xls" ? "on" : "") + '">الأكسيل</button>' +
      "</div>" +
      '<div id="sup-body"></div>';
    document.getElementById("sup-reload").addEventListener("click", loadExam);
    Array.prototype.forEach.call(document.querySelectorAll(".sup-tabs [data-tab]"), function (b) {
      b.addEventListener("click", function () { S.tab = b.getAttribute("data-tab"); renderApp(); });
    });
    if (S.tab === "exam") renderExamTab();
    else if (S.tab === "mon") renderMonitor();
    else renderExcelTab();
  }

  function renderExamTab() {
    var e = S.exam;
    var lock = e.locked ? msg("الأسئلة مقفولة: فيه طالب بدأ الامتحان. تقدر تغيّر الوقت والمدة بس.", true) : "";
    var qs = e.questions.map(function (q, i) {
      var opts = (q.options || []).map(function (o, oi) {
        return '<div class="sup-opt"><input type="radio" name="ok' + i + '" data-qi="' + i + '" data-oi="' + oi + '"' +
          (Number(q.correct) === oi ? " checked" : "") + '><input type="text" data-qi="' + i + '" data-oi="' + oi + '" value="' + esc(o) + '"></div>';
      }).join("");
      return '<div class="sup-q" data-q="' + i + '"><div class="qh"><span>سؤال ' + (i + 1) + '</span>' +
        '<span>الإجابة الصح: ' + (Number(q.correct) >= 0 ? "محددة" : "مش محددة") + "</span></div>" +
        '<textarea data-qtext="' + i + '" rows="2" style="width:100%;border:1px solid #dbe3ee;border-radius:8px;padding:7px;font:inherit;font-size:13px">' + esc(q.q) + "</textarea>" +
        opts + "</div>";
    }).join("");
    document.getElementById("sup-body").innerHTML =
      '<div class="sup-card">' + lock +
        '<div class="sup-row">' +
          '<label class="sup-field"><span>اسم الامتحان</span><input type="text" id="sx-title" value="' + esc(e.title) + '"' + (e.locked ? " disabled" : "") + "></label>" +
          '<label class="sup-field"><span>المدة (دقيقة)</span><input type="number" id="sx-dur" min="1" value="' + e.duration + '"></label>' +
        "</div>" +
        '<div class="sup-row">' +
          '<label class="sup-field"><span>يفتح في</span><input type="datetime-local" id="sx-open" value="' + toLocal(e.opens_at) + '"></label>' +
          '<label class="sup-field"><span>يقفل في</span><input type="datetime-local" id="sx-close" value="' + toLocal(e.closes_at) + '"></label>' +
        "</div>" +
        '<div class="sup-row">' +
          '<label class="sup-field"><span>عدد المحاولات (0 = مفتوح)</span><input type="number" id="sx-max" min="0" value="' + (e.max_attempts || 0) + '"' + (e.locked ? " disabled" : "") + "></label>" +
          '<label class="sup-field"><span>ظهور الامتحان</span><select id="sx-active"><option value="1"' + (e.active ? " selected" : "") + '>ظاهر للطلبة</option><option value="0"' + (e.active ? "" : " selected") + '>مخفي</option></select></label>' +
        "</div>" +
        '<button type="button" class="btn btn-primary btn-block" id="sx-save">حفظ</button>' +
      "</div>" +
      (e.locked ? "" : '<div class="sup-card"><h3>الأسئلة (' + e.questions.length + ')</h3>' + qs + "</div>");
    var save = document.getElementById("sx-save");
    if (save) save.addEventListener("click", saveExam);
  }

  function toLocal(v) {
    if (!v) return "";
    try {
      var d = new Date(v);
      var pad = function (n) { return ("0" + n).slice(-2); };
      return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + "T" + pad(d.getHours()) + ":" + pad(d.getMinutes());
    } catch (e) { return ""; }
  }

  function saveExam() {
    var e = S.exam;
    var payload = {
      id: e.id,
      title: (document.getElementById("sx-title") || {}).value || e.title,
      duration: Number((document.getElementById("sx-dur") || {}).value || e.duration),
      opens_at: (document.getElementById("sx-open") || {}).value || "",
      closes_at: (document.getElementById("sx-close") || {}).value || "",
      max_attempts: Number((document.getElementById("sx-max") || {}).value || 0),
      active: (document.getElementById("sx-active") || {}).value === "1",
      access_mode: e.access_mode, ask_name: e.ask_name, show_feedback: e.show_feedback,
      questions: e.questions
    };
    if (!e.locked) {
      var qs = [];
      Array.prototype.forEach.call(document.querySelectorAll(".sup-q"), function (card) {
        var i = Number(card.getAttribute("data-q"));
        var q = { q: "", options: ["", "", "", ""], correct: -1, type: "mcq", points: 1 };
        var ta = card.querySelector("[data-qtext]");
        q.q = ta ? ta.value.trim() : "";
        Array.prototype.forEach.call(card.querySelectorAll("input[type=text]"), function (inp) {
          q.options[Number(inp.getAttribute("data-oi"))] = inp.value.trim();
        });
        var picked = card.querySelector("input[type=radio]:checked");
        if (picked) q.correct = Number(picked.getAttribute("data-oi"));
        qs.push(q);
      });
      payload.questions = qs;
    }
    window.REMOTE.supExamSave(S.sess, payload).then(function (r) {
      if (!r || !r.ok) { alert("مقدرناش نحفظ."); return; }
      if (r.blocked === "no_key") {
        alert("فيه أسئلة من غير إجابة صح: " + (r.missing || []).map(function (n) { return "س " + n; }).join("، ") + "\nالامتحان اتحول لمسودة.");
      } else if (r.locked) {
        alert("الأسئلة مقفولة لأن فيه طالب بدأ. اتحفظ الوقت بس.");
      }
      loadExam();
    }).catch(function (err) { alert(String(err && err.message || "").indexOf("forbidden") >= 0 ? "الامتحان ده مش بتاعك." : "مقدرناش نحفظ."); });
  }

  function renderMonitor() {
    document.getElementById("sup-body").innerHTML = '<div class="sup-card">' + msg("بنجيب الأرقام…") + "</div>";
    window.REMOTE.supAnalysis(S.sess).then(function (r) {
      if (!r || !r.ok) { document.getElementById("sup-body").innerHTML = '<div class="sup-card">' + msg("مقدرناش نجيب المراقبة.", true) + "</div>"; return; }
      S.analysis = r;
      return window.REMOTE.supResults(S.sess).then(function (rows) {
        S.results = Array.isArray(rows) ? rows : [];
        paintMonitor(r);
      });
    }).catch(function () {
      document.getElementById("sup-body").innerHTML = '<div class="sup-card">' + msg("في مشكلة في الاتصال.", true) + "</div>";
    });
  }

  function paintMonitor(r) {
    var subs = S.results.filter(function (a) { return a.done; }).sort(function (a, b) { return (b.score || 0) - (a.score || 0); });
    var live = S.results.filter(function (a) { return !a.done; });
    var rows = subs.slice(0, 50).map(function (a) {
      return "<tr><td>" + esc(a.name) + "</td><td>" + esc(a.code) + "</td><td>" + esc(a.group_name) + "</td><td>" + (a.score || 0) + "/" + (a.total || 0) + "</td></tr>";
    }).join("");
    document.getElementById("sup-body").innerHTML =
      '<div class="sup-card"><div class="sup-stats">' +
        '<div class="sup-stat"><b>' + (r.attempts || 0) + '</b><span>دخلوا</span></div>' +
        '<div class="sup-stat"><b>' + (r.submitted || 0) + '</b><span>سلّموا</span></div>' +
        '<div class="sup-stat"><b>' + live.length + '</b><span>لسه بيحلوا</span></div>' +
        '<div class="sup-stat"><b>' + (r.submitted ? r.avg + "/" + r.total_marks : "—") + '</b><span>المتوسط</span></div>' +
      "</div>" +
      (subs.length
        ? '<table style="width:100%;border-collapse:collapse;font-size:13px"><thead><tr style="color:#5b6b85;font-size:12px"><th align="right">الاسم</th><th align="right">الكود</th><th align="right">المجموعة</th><th align="right">الدرجة</th></tr></thead><tbody>' + rows + "</tbody></table>" +
          (subs.length > 50 ? '<p class="muted" style="font-size:12px">بيظهر أول 50 · الباقي في ملف الأكسيل</p>' : "")
        : '<p class="muted">لسه محدش سلّم.</p>') +
      "</div>";
  }

  function renderExcelTab() {
    document.getElementById("sup-body").innerHTML =
      '<div class="sup-card"><h3>ملف الأكسيل</h3>' +
        '<p class="muted" style="font-size:13px">نفس ملف المعلّم: الملخص، النتايج، الأسئلة، ما دخلوش.</p>' +
        '<button type="button" class="btn btn-primary btn-block" id="sup-xls">تحميل Excel</button></div>';
    document.getElementById("sup-xls").addEventListener("click", downloadExcel);
  }

  function downloadExcel() {
    if (!window.XLSXW) { alert("مقدرناش نجهّز الملف"); return; }
    window.REMOTE.supAnalysis(S.sess).then(function (r) {
      if (!r || !r.ok) { alert("مقدرناش نجيب البيانات"); return; }
      return window.REMOTE.supResults(S.sess).then(function (rows) { buildXlsx(r, Array.isArray(rows) ? rows : []); });
    }).catch(function () { alert("مقدرناش نجهّز الملف"); });
  }

  function buildXlsx(r, results) {
    var qs = r.questions || [], notIn = r.not_entered || [], totalMarks = r.total_marks || 0;
    var now = new Date();
    var pad = function (n) { return ("0" + n).slice(-2); };
    var stamp = now.getFullYear() + "-" + pad(now.getMonth() + 1) + "-" + pad(now.getDate());
    var when = function (v) {
      if (!v) return "";
      var d = new Date(v);
      if (isNaN(d.getTime())) return "";
      return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + " " + pad(d.getHours()) + ":" + pad(d.getMinutes());
    };
    function tally(a) {
      var right = 0, wrong = 0, blank = 0, ans = a.answers || [];
      qs.forEach(function (q, i) {
        if ((q.type || "mcq") === "essay") return;
        var v = ans[i];
        if (v === null || v === undefined) blank++;
        else if (Number(v) === Number(q.correct)) right++;
        else wrong++;
      });
      return { right: right, wrong: wrong, blank: blank };
    }
    var subs = results.filter(function (a) { return a.done; }).sort(function (a, b) { return (b.score || 0) - (a.score || 0); });
    var live = results.filter(function (a) { return !a.done; });
    var scores = subs.map(function (a) { return Number(a.score) || 0; });
    var avg = scores.length ? Math.round(scores.reduce(function (x, y) { return x + y; }, 0) * 10 / scores.length) / 10 : 0;
    var sum = [
      ["الامتحان", r.title || ""], ["تاريخ الملف", when(now.toISOString())],
      ["مدة الامتحان (دقيقة)", S.exam ? S.exam.duration : 0], ["الدرجة الكاملة", totalMarks],
      ["عدد الأسئلة", qs.length], ["دخلوا", r.attempts || 0], ["سلّموا", r.submitted || 0],
      ["لسه بيحلوا", live.length], ["ما دخلوش", notIn.length], ["متوسط الدرجة", avg],
      ["أعلى درجة", scores.length ? Math.max.apply(null, scores) : 0],
      ["أقل درجة", scores.length ? Math.min.apply(null, scores) : 0]
    ];
    var rows = [["الاسم", "الكود", "المجموعة", "الدرجة", "من كام", "النسبة %", "عدد الصح", "عدد الغلط", "عدد السايب", "الوقت (دقيقة)", "وقت التسليم", "الحالة"]];
    subs.forEach(function (a) {
      var t = tally(a);
      rows.push([String(a.name || ""), String(a.code || ""), String(a.group_name || ""), Number(a.score) || 0,
        Number(a.total) || totalMarks, totalMarks ? Math.round((Number(a.score) || 0) * 100 / totalMarks) : 0,
        t.right, t.wrong, t.blank,
        a.seconds === null || a.seconds === undefined ? "" : Math.round(a.seconds / 60), when(a.submitted_at), "سلّم"]);
    });
    live.forEach(function (a) {
      var t = tally(a);
      rows.push([String(a.name || ""), String(a.code || ""), String(a.group_name || ""), "", totalMarks, "", t.right, t.wrong, t.blank, "", when(a.started_at), "لسه"]);
    });
    var qrows = [["رقم السؤال", "السؤال", "النوع", "الدرجة", "صح", "غلط", "سايب", "نسبة الصح", "الإجابة الصح", "توزيع الاختيارات"]];
    qs.forEach(function (q) {
      var dist = q.dist || {};
      var distTxt = (q.options || []).map(function (o, oi) { return o + ": " + (dist[String(oi)] || 0); }).join(" | ");
      var ans = q.answered || 0;
      qrows.push([q.position, q.q, q.type === "essay" ? "مقالي" : "اختيار", q.points,
        q.right === null || q.right === undefined ? "" : q.right,
        q.wrong === null || q.wrong === undefined ? "" : q.wrong,
        q.blank === null || q.blank === undefined ? "" : q.blank,
        q.type === "essay" ? "" : (ans ? Math.round((q.right || 0) * 100 / ans) + "%" : "0%"),
        q.type === "essay" ? "" : ((q.options || [])[q.correct] || "مش معلَّمة"), distTxt]);
    });
    var nrows = [["الاسم", "الكود", "المجموعة"]].concat(notIn.map(function (x) { return [String(x.name || ""), String(x.code || ""), String(x.group_name || "")]; }));
    var blob = window.XLSXW.build([
      { name: "الملخص", rows: sum }, { name: "النتايج", rows: rows },
      { name: "الأسئلة", rows: qrows }, { name: "ما دخلوش", rows: nrows }
    ]);
    window.XLSXW.save((r.title || "امتحان").replace(/[\\/:*?"<>|]+/g, "-") + " - " + stamp + ".xlsx", blob);
  }

  exitBtn.addEventListener("click", function () {
    drop(KEY); S.sess = ""; clearInterval(S.poll); location.replace("sup.html");
  });

  boot();
})();
