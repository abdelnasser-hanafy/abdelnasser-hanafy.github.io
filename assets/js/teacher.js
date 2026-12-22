/* صفحة المعلم: لينك واحد + كلمة سر واحدة → كل الامتحانات، وكل امتحان بدرجات طلابه وإجاباتهم.
   قراءة فقط: مفيش أي دالة تعديل هنا. */
(function () {
  "use strict";
  var CFG = window.SUPABASE || {};
  var T = "";
  try { T = new URLSearchParams(location.search).get("t") || ""; } catch (e) { T = ""; }
  var KEY = "abnh.teacher.all." + T;
  var PW = "";
  try { PW = sessionStorage.getItem(KEY) || ""; } catch (e) { PW = ""; }
  var ST = { exams: [], ex: null, rows: [], title: "", marks: 0, busy: false, sheet: null, timer: null };

  function $(s, r) { return (r || document).querySelector(s); }
  function esc(s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function rpc(fn, body) {
    return fetch(CFG.url.replace(/\/+$/, "") + "/rest/v1/rpc/" + fn, {
      method: "POST",
      headers: { apikey: CFG.key, Authorization: "Bearer " + CFG.key, "Content-Type": "application/json" },
      body: JSON.stringify(body || {})
    }).then(function (r) {
      return r.text().then(function (t) {
        if (!r.ok) throw new Error(fn + ": " + t);
        try { return JSON.parse(t); } catch (e) { return t; }
      });
    });
  }
  function when(v) {
    if (!v) return "—";
    var d = new Date(v);
    return d.toLocaleDateString("ar-EG-u-nu-latn", { day: "2-digit", month: "2-digit" }) + " · " +
      d.toLocaleTimeString("ar-EG-u-nu-latn", { hour: "2-digit", minute: "2-digit" });
  }
  function day(v) {
    if (!v) return "";
    var d = new Date(v);
    return d.toLocaleDateString("ar-EG-u-nu-latn", { day: "2-digit", month: "2-digit", year: "numeric" });
  }
  function spent(a, b) {
    if (!a || !b) return "—";
    var s = Math.round((new Date(b) - new Date(a)) / 1000);
    if (!isFinite(s) || s < 0) return "—";
    var h = Math.floor(s / 3600), m = Math.round((s % 3600) / 60);
    return (h ? h + " س " : "") + m + " د";
  }
  function marks(n) {
    n = Number(n) || 1;
    if (n === 1) return "درجة واحدة";
    if (n === 2) return "درجتان";
    if (n <= 10) return n + " درجات";
    return n + " درجة";
  }
  var AR = ["أ", "ب", "ج", "د", "هـ", "و"];
  function qState(q) {
    if ((q.type || "mcq") === "essay") return "essay";
    if (q.mine == null || q.mine < 0) return "na";
    return q.mine === q.correct ? "ok" : "bad";
  }
  var STATUS = { open: "مفتوح", upcoming: "لسه جاي", closed: "مقفول", hidden: "مخفي" };
  function countTxt(n) {
    if (!n) return "مفيش امتحانات";
    if (n === 1) return "امتحان واحد";
    if (n === 2) return "امتحانين";
    if (n <= 10) return n + " امتحانات";
    return n + " امتحان";
  }

  function closed(kind) {
    var h = kind === "revoked"
      ? "<h1>اللينك ده اتقفل</h1><p>المدرس قفل صفحة النتايج. لو محتاج تشوفها تاني، اطلب منه لينك جديد.</p>"
      : "<h1>اللينك مش موجود</h1><p>اتأكد إنك فاتح اللينك اللي المدرس بعته لك بالظبط، أو اطلب منه لينك جديد.</p>";
    $("#tc-body").innerHTML = '<div class="tc-card tc-gate">' + h + "</div>";
  }

  function gate(msg) {
    if (ST.timer) { clearInterval(ST.timer); ST.timer = null; }
    $("#tc-body").innerHTML =
      '<div class="tc-card tc-gate">' +
        '<h1>نتايج الطلاب</h1>' +
        '<p>الصفحة دي للمعلم. اكتب كلمة السر اللي المدرس بعتها لك، وهتلاقي كل الامتحانات.</p>' +
        '<input id="tc-pw" type="password" autocomplete="current-password" placeholder="••••••">' +
        '<button class="btn btn-primary" id="tc-go" type="button">دخول</button>' +
        '<p class="tc-err" id="tc-err">' + esc(msg || "") + "</p>" +
      "</div>";
    $("#tc-go").addEventListener("click", function () { login($("#tc-pw").value); });
    $("#tc-pw").addEventListener("keydown", function (e) { if (e.key === "Enter") login($("#tc-pw").value); });
  }

  function login(p) {
    if (!p) return;
    var g = $("#tc-go");
    if (g) { g.disabled = true; g.textContent = "بندخل…"; }
    PW = p;
    rpc("teacher_home", { p_token: T, p_pass: PW }).then(function (r) {
      if (!r || !r.ok) {
        PW = "";
        gate("كلمة السر غلط.");
        return;
      }
      try { sessionStorage.setItem(KEY, p); } catch (e) {}
      ST.exams = r.exams || [];
      ST.ex = null;
      paintList();
    }).catch(function () {
      PW = "";
      gate("مقدرناش ندخل دلوقتي. جرّب تاني.");
    });
  }

  function loadList(quiet) {
    if (!PW) return;
    rpc("teacher_home", { p_token: T, p_pass: PW }).then(function (r) {
      if (!r || !r.ok) { PW = ""; gate(""); return; }
      ST.exams = r.exams || [];
      if (!ST.ex) paintList();
    }).catch(function () { if (!quiet) paintList(); });
  }

  function examCard(x) {
    var st = x.status || "closed";
    var meta = [];
    if (x.opens_at) meta.push("يفتح " + when(x.opens_at));
    if (x.closes_at) meta.push("يقفل " + when(x.closes_at));
    if (!x.opens_at && !x.closes_at) meta.push("اتعمل " + day(x.created_at));
    return '<button type="button" class="tc-ex" data-ex="' + esc(x.id) + '">' +
      '<span class="r1"><b>' + esc(x.title) + '</b><span class="tc-chip ' + esc(st) + '">' + esc(STATUS[st] || "") + "</span></span>" +
      '<span class="meta">' + meta.map(function (m) { return "<span>" + esc(m) + "</span>"; }).join("") +
        "<span>سلّموا: <i dir='ltr'>" + (x.submitted || 0) + "</i></span>" +
        "<span>الدرجة: <i dir='ltr'>" + (x.marks || 0) + "</i></span>" +
        (x.avg != null ? "<span>المتوسط: <i dir='ltr'>" + x.avg + "%</i></span>" : "") +
      "</span></button>";
  }

  function paintList() {
    if (ST.timer) { clearInterval(ST.timer); ST.timer = null; }
    var list = ST.exams || [];
    var html = '<div class="tc-card"><div class="tc-title"><b>كل الامتحانات</b>' +
      '<span>' + countTxt(list.length) + " · بيتحدّث لوحده</span></div>" +
      '<p class="tc-muted" style="text-align:right;padding:6px 0 0">اختار أي امتحان تشوف درجات طلابه وإجاباتهم، وتنزّل الـPDF والـExcel.</p></div>';
    if (!list.length) {
      html += '<div class="tc-card"><p class="tc-muted">مفيش امتحانات على المنصة لسه.</p></div>';
    } else {
      html += '<div id="tc-list">' + list.map(examCard).join("") + "</div>";
    }
    $("#tc-body").innerHTML = html;
    ST.timer = setInterval(function () {
      if (document.hidden || ST.ex) return;
      loadList(true);
    }, 60000);
  }

  function openExam(x) {
    ST.ex = x;
    ST.rows = [];
    ST.sheet = null;
    $("#tc-body").innerHTML = '<button type="button" class="tc-back" id="tc-back">→ كل الامتحانات</button>' +
      '<div class="tc-card"><p class="tc-muted">بنجيب نتايج «' + esc(x.title) + '»…</p></div>';
    $("#tc-back").addEventListener("click", function () { ST.ex = null; paintList(); });
    load(function (ok) {
      if (!ok) {
        $("#tc-body").innerHTML = '<button type="button" class="tc-back" id="tc-back2">→ كل الامتحانات</button>' +
          '<div class="tc-card"><p class="tc-muted">مقدرناش نجيب نتايج الامتحان ده.</p></div>';
        var b2 = $("#tc-back2");
        if (b2) b2.addEventListener("click", function () { ST.ex = null; paintList(); });
        return;
      }
      paintExam();
    });
  }

  function load(done) {
    if (!ST.ex) { if (done) done(false); return; }
    if (ST.busy) { if (done) done(true); return; }
    ST.busy = true;
    rpc("teacher_exam_view", { p_token: T, p_pass: PW, p_exam: ST.ex.id, p_attempts: null }).then(function (r) {
      ST.busy = false;
      if (!r || !r.ok) {
        if (r && r.reason === "auth") { PW = ""; gate(""); return; }
        if (done) done(false);
        return;
      }
      ST.rows = r.students || [];
      ST.title = r.title || (ST.ex && ST.ex.title) || "امتحان";
      ST.marks = r.marks || 0;
      if (done) done(true);
    }).catch(function () { ST.busy = false; if (done) done(false); });
  }

  function paintExam() {
    if (ST.timer) { clearInterval(ST.timer); ST.timer = null; }
    var x = ST.ex || {};
    var rows = ST.rows || [];
    var pcts = rows.filter(function (y) { return y.total; }).map(function (y) { return Math.round((y.score || 0) * 100 / y.total); });
    var avg = pcts.length ? Math.round(pcts.reduce(function (a, b) { return a + b; }, 0) / pcts.length) : 0;
    var wrong = rows.reduce(function (a, y) { return a + (y.wrong || 0); }, 0);
    var st = x.status || "closed";

    var html = '<button type="button" class="tc-back" id="tc-back">→ كل الامتحانات</button>' +
      '<div class="tc-card"><div class="tc-title"><b>' + esc(ST.title) + "</b>" +
        '<span class="tc-chip ' + esc(st) + '">' + esc(STATUS[st] || "") + "</span></div>" +
        '<p class="tc-muted" style="text-align:right;padding:4px 0 0">' +
          (x.opens_at ? "يفتح " + when(x.opens_at) + " · " : "") +
          (x.closes_at ? "يقفل " + when(x.closes_at) + " · " : "") +
          "المدة " + (x.duration || "—") + " دقيقة</p>" +
      '<div class="tc-stats">' +
        '<div class="tc-stat"><b dir="ltr">' + rows.length + "</b><span>سلّموا</span></div>" +
        '<div class="tc-stat g"><b dir="ltr">' + (pcts.length ? avg + "%" : "—") + "</b><span>متوسط النسبة</span></div>" +
        '<div class="tc-stat"><b dir="ltr">' + wrong + "</b><span>إجابات غلط</span></div>" +
        '<div class="tc-stat"><b dir="ltr">' + (ST.marks || 0) + "</b><span>درجة الامتحان</span></div>" +
      "</div></div>";

    html += '<div class="tc-acts">' +
      '<button class="btn btn-primary" type="button" id="tc-xlsx">تحميل النتائج (Excel)</button>' +
      '<button class="btn btn-line" type="button" id="tc-allpdf">PDF لكل الطلاب</button>' +
      '<button class="btn btn-line" type="button" id="tc-paper">PDF الامتحان</button>' +
      '<button class="btn btn-line" type="button" id="tc-refresh">تحديث</button></div>';

    if (!rows.length) {
      html += '<div class="tc-card"><p class="tc-muted">مفيش طالب سلّم الامتحان ده لسه.</p></div>';
    } else {
      html += '<div class="tc-who"><div class="tc-count"><b dir="ltr">' + rows.length + "</b><span>" +
        (rows.length === 1 ? "طالب امتحن" : "طالب امتحنوا") + "</span></div>" +
        '<div class="tc-names">' + rows.map(function (y) {
          return '<span class="tc-chip2"><b>' + esc(y.name || "—") + '</b><i dir="ltr">' +
            (y.score == null ? "—" : y.score + " / " + y.total) + "</i></span>";
        }).join("") + "</div></div>";

      html += rows.map(function (y) {
        var pct = y.total ? Math.round((y.score || 0) * 100 / y.total) : 0;
        return '<div class="tc-row"><b>' + esc(y.name || "—") + "</b>" +
          '<span class="pct" dir="ltr">' + (y.score == null ? "—" : y.score + " / " + y.total) + " · " + pct + "%</span>" +
          "<span>" + esc(y.group || "من غير مجموعة") + " · سلّم " + when(y.submitted_at) +
            " · صح " + (y.right || 0) + " · غلط " + (y.wrong || 0) + " · فاضي " + (y.blank || 0) + "</span>" +
          '<div class="btns"><button class="btn btn-line btn-sm" type="button" data-tc="view" data-att="' + esc(y.attempt) + '">إجاباته</button>' +
          '<button class="btn btn-line btn-sm" type="button" data-tc="pdf" data-att="' + esc(y.attempt) + '">PDF</button></div></div>';
      }).join("");
    }

    html += '<div id="tc-sheet"></div>';
    $("#tc-body").innerHTML = html;

    $("#tc-back").addEventListener("click", function () { ST.ex = null; paintList(); });
    $("#tc-refresh").addEventListener("click", function () { load(function () { paintExam(); }); });
    $("#tc-xlsx").addEventListener("click", function () { excel(this); });
    $("#tc-allpdf").addEventListener("click", function () { allPdf(this); });
    $("#tc-paper").addEventListener("click", function () { paperPdf(this); });

    ST.timer = setInterval(function () {
      if (document.hidden || !ST.ex) return;
      var sh = $("#tc-sheet");
      if (sh && sh.innerHTML) return;
      load(function (ok) { if (ok) paintExam(); });
    }, 20000);
  }

  function sheetOf(att, cb) {
    rpc("teacher_exam_view", { p_token: T, p_pass: PW, p_exam: ST.ex.id, p_attempts: [att] }).then(function (r) {
      cb((r && r.sheets && r.sheets[0]) || null);
    }).catch(function () { cb(null); });
  }

  function openSheet(att) {
    var box = $("#tc-sheet");
    if (!box) return;
    box.innerHTML = '<div class="tc-card"><p class="tc-muted">بنجيب إجاباته…</p></div>';
    box.scrollIntoView({ behavior: "smooth", block: "start" });
    sheetOf(att, function (s) {
      if (!s) { box.innerHTML = '<div class="tc-card"><p class="tc-muted">مقدرناش نجيب إجاباته.</p></div>'; return; }
      ST.sheet = s;
      var pct = s.total ? Math.round((s.score || 0) * 100 / s.total) : 0;
      box.innerHTML = '<div class="tc-card"><div class="tc-title"><b>' + esc(s.name || "") + "</b>" +
          '<span dir="ltr">' + (s.score == null ? "—" : s.score) + " / " + (s.total || "—") + " · " + pct + "%</span></div>" +
        '<p class="tc-muted" style="text-align:right;padding:4px 0 10px">' + esc(s.group || "") + " · سلّم " + when(s.submitted_at) +
          " · صح " + (s.right || 0) + " · غلط " + (s.wrong || 0) + " · فاضي " + (s.blank || 0) + "</p>" +
        (s.questions || []).map(function (q) {
          var st = qState(q);
          var lbl = st === "ok" ? "صح" : st === "bad" ? "غلط" : st === "na" ? "متحلش" : "مقالي";
          var head = '<div class="tc-qh"><span class="tc-n">' + q.n + '</span><span class="tc-b ' + st + '">' + lbl +
            '</span><span style="margin-inline-start:auto;font-size:10.5px;color:#8A97A8">' + marks(q.points) + "</span></div>";
          var t = '<p class="tc-t">' + esc(q.q || "") + "</p>" +
            (q.image ? '<img src="' + esc(q.image) + '" alt="" style="max-width:100%;border-radius:10px;margin-bottom:6px">' : "");
          if (st === "essay") {
            return '<div class="tc-q">' + head + t + '<div class="tc-o"><span>' + esc(q.essay || "مكتبش إجابة.") + "</span></div></div>";
          }
          var opts = (q.options || []).map(function (o, i) {
            var cls = "tc-o";
            if (i === q.correct) cls += " right";
            if (i === q.mine) cls += " mine";
            var flag = (i === q.correct && i === q.mine) ? "إجابته ✓" : (i === q.correct ? "الصح ✓" : (i === q.mine ? "إجابته ✗" : ""));
            return '<div class="' + cls + '"><em>' + AR[i] + "</em><span>" + esc(o) + "</span>" + (flag ? "<i>" + flag + "</i>" : "") + "</div>";
          }).join("");
          return '<div class="tc-q ' + st + '">' + head + t + opts +
            (st === "na" ? '<p class="tc-note">مسابش إجابة — بتتحسب غلط.</p>' : "") +
            (q.why ? '<p class="tc-note" style="color:#40566C">ليه؟ ' + esc(q.why) + "</p>" : "") + "</div>";
        }).join("") + "</div>";
    });
  }

  function printHtml(sheets, withCover) {
    var today = new Date().toLocaleDateString("ar-EG-u-nu-latn");
    var css = "body{font-family:Cairo,system-ui,sans-serif;direction:rtl;color:#16202d;margin:0}" +
      ".sheet{max-width:780px;margin:0 auto;padding:24px 20px}" +
      ".pgbrk{page-break-after:always}" +
      "h1{font-size:20px;margin:6px 0 2px}.sub{font-size:12px;color:#5b6b7f;margin:0 0 12px}" +
      ".hero{border:2px solid #0d2340;border-radius:12px;padding:10px 14px;display:flex;justify-content:space-between;align-items:center;margin-bottom:10px}" +
      ".hero b{font-size:16px}.hero span{font-size:11.5px;color:#5b6b7f}" +
      ".q{border:1px solid #e3e9f1;border-radius:10px;padding:8px 10px;margin-bottom:8px;page-break-inside:avoid}" +
      ".q.bad{border-color:#f0d0d0;background:#fffafa}" +
      ".qh{display:flex;gap:8px;align-items:center;font-size:11px;color:#5b6b7f;margin-bottom:4px}" +
      ".qn{background:#eef3fa;color:#0d2340;font-weight:800;border-radius:6px;padding:1px 7px}" +
      ".t{font-size:12.5px;font-weight:700;margin:0 0 5px}" +
      ".o{font-size:11.5px;border:1px solid #e9eef5;border-radius:8px;padding:3px 8px;margin-bottom:4px;display:flex;gap:6px}" +
      ".o.right{border-color:#b7e3c8;background:#f1fbf5;color:#14603c}" +
      ".o.wrong{border-color:#f2c9c9;background:#fdf2f2;color:#9e2b29}" +
      ".o b{margin-inline-start:auto;font-size:10px}" +
      "table{width:100%;border-collapse:collapse;font-size:12px}th{background:#0d2340;color:#fff;padding:6px;text-align:right}" +
      "td{border:1px solid #e3e9f1;padding:6px}@media print{@page{size:A4;margin:12mm}}";
    var cover = "";
    if (withCover) {
      cover = '<div class="sheet pgbrk"><h1>إجابات الطلاب · ' + esc(ST.title) + "</h1>" +
        '<p class="sub">' + sheets.length + " طالب سلّموا · " + today + "</p>" +
        "<table><thead><tr><th>الاسم</th><th>المجموعة</th><th>الدرجة</th><th>صح</th><th>غلط</th><th>فاضي</th></tr></thead><tbody>" +
        sheets.map(function (s) {
          return "<tr><td>" + esc(s.name || "") + "</td><td>" + esc(s.group || "") + "</td><td>" +
            (s.score == null ? "—" : s.score + " / " + s.total) + "</td><td>" + (s.right || 0) + "</td><td>" +
            (s.wrong || 0) + "</td><td>" + (s.blank || 0) + "</td></tr>";
        }).join("") + "</tbody></table></div>";
    }
    var pages = sheets.map(function (s, i) {
      var pct = s.total ? Math.round((s.score || 0) * 100 / s.total) : 0;
      var body = '<div class="hero"><div><b>' + esc(s.name || "") + "</b><span>" + esc(s.group || "") +
        " · سلّم " + when(s.submitted_at) + "</span></div><div><b dir='ltr'>" +
        (s.score == null ? "—" : s.score) + " / " + (s.total || "—") + "</b><span>" + pct + "%</span></div></div>" +
        (s.questions || []).map(function (q) {
          var st = qState(q);
          var lbl = st === "ok" ? "صح" : st === "bad" ? "غلط" : st === "na" ? "متحلش" : "مقالي";
          var head = '<div class="qh"><span class="qn">س ' + q.n + "</span><span>" + lbl + "</span><span style='margin-inline-start:auto'>" + marks(q.points) + "</span></div>";
          var t = '<p class="t">' + esc(q.q || "") + "</p>";
          if (st === "essay") return '<div class="q">' + head + t + '<div class="o">' + esc(q.essay || "مكتبش إجابة.") + "</div></div>";
          return '<div class="q ' + st + '">' + head + t + (q.options || []).map(function (o, oi) {
            var cls = oi === q.correct ? "right" : (oi === q.mine ? "wrong" : "");
            var flag = (oi === q.correct && oi === q.mine) ? "إجابته ✓" : (oi === q.correct ? "الصح ✓" : (oi === q.mine ? "إجابته ✗" : ""));
            return '<div class="o ' + cls + '"><span>' + AR[oi] + "</span><span>" + esc(o) + "</span>" + (flag ? "<b>" + flag + "</b>" : "") + "</div>";
          }).join("") + "</div>";
        }).join("");
      return '<div class="sheet' + (i < sheets.length - 1 ? " pgbrk" : "") + '"><h1>إجابات الطالب</h1><p class="sub">' +
        esc(ST.title) + " · " + today + "</p>" + body + "</div>";
    }).join("");
    return "<!doctype html><html lang='ar' dir='rtl'><head><meta charset='utf-8'><title>إجابات الطلاب</title><style>" + css +
      "</style></head><body>" + cover + pages + "</body></html>";
  }

  function print(html) {
    var w = window.open("", "_blank");
    if (!w) { alert("المتصفح منع فتح نافذة الطباعة"); return; }
    w.document.open(); w.document.write(html); w.document.close();
    setTimeout(function () { try { w.focus(); w.print(); } catch (e) {} }, 700);
  }

  function onePdf(att, btn) {
    var label = btn.textContent;
    btn.disabled = true; btn.textContent = "…";
    sheetOf(att, function (s) {
      btn.disabled = false; btn.textContent = label;
      if (!s) { alert("مقدرناش نجيب إجاباته"); return; }
      print(printHtml([s], false));
    });
  }

  function allPdf(btn) {
    var ids = (ST.rows || []).map(function (y) { return y.attempt; });
    if (!ids.length) return;
    var label = btn.textContent, out = [];
    btn.disabled = true; btn.textContent = "بنجهّز…";
    (function step(i) {
      if (i >= ids.length) {
        btn.disabled = false; btn.textContent = label;
        print(printHtml(out, true));
        return;
      }
      rpc("teacher_exam_view", { p_token: T, p_pass: PW, p_exam: ST.ex.id, p_attempts: ids.slice(i, i + 8) }).then(function (r) {
        ((r && r.sheets) || []).forEach(function (s) { out.push(s); });
        btn.textContent = "بنجهّز " + out.length + " من " + ids.length;
        step(i + 8);
      }).catch(function () { btn.disabled = false; btn.textContent = label; alert("مقدرناش نجهّز الملف"); });
    })(0);
  }

  function paperPdf(btn) {
    var label = btn.textContent;
    btn.disabled = true; btn.textContent = "بنجهّز…";
    rpc("teacher_exam_paper", { p_token: T, p_pass: PW, p_exam: ST.ex.id }).then(function (r) {
      btn.disabled = false; btn.textContent = label;
      if (!r || !r.ok) { alert("مقدرناش نجهّز ورقة الامتحان"); return; }
      var qs = r.questions || [];
      if (!qs.length) { alert("الامتحان ده مفيهوش أسئلة لسه"); return; }
      var today = new Date().toLocaleDateString("ar-EG-u-nu-latn");
      var css = "body{font-family:Cairo,system-ui,sans-serif;direction:rtl;color:#16202d;margin:0}" +
        ".sheet{max-width:780px;margin:0 auto;padding:24px 20px}" +
        "h1{font-size:19px;margin:4px 0 2px}.sub{font-size:12px;color:#5b6b7f;margin:0 0 14px}" +
        ".hero{border:2px solid #0d2340;border-radius:12px;padding:10px 14px;margin-bottom:14px}" +
        ".hero b{font-size:16px}.hero span{display:block;font-size:11.5px;color:#5b6b7f;margin-top:3px}" +
        ".q{border:1px solid #e3e9f1;border-radius:10px;padding:9px 11px;margin-bottom:9px;page-break-inside:avoid}" +
        ".qh{display:flex;gap:8px;align-items:center;font-size:11px;color:#5b6b7f;margin-bottom:5px}" +
        ".qn{background:#eef3fa;color:#0d2340;font-weight:800;border-radius:6px;padding:1px 7px}" +
        ".t{font-size:13px;font-weight:700;margin:0 0 6px;line-height:1.9}" +
        ".o{font-size:12px;border:1px solid #e9eef5;border-radius:8px;padding:4px 9px;margin-bottom:4px;display:flex;gap:6px}" +
        ".o em{font-style:normal;font-weight:800;color:#8a97a8}" +
        "img{max-width:100%;border-radius:8px;margin:4px 0 6px}" +
        "@media print{@page{size:A4;margin:14mm}}";
      var body = '<div class="hero"><b>' + esc(r.title || "") + "</b><span>" +
        "المدة: " + (r.duration || "—") + " دقيقة · الدرجة: " + (r.marks || 0) + " · عدد الأسئلة: " + qs.length +
        (r.note ? " · " + esc(r.note) : "") + "</span></div>" +
        qs.map(function (q, i) {
          var isEssay = (q.type || "mcq") === "essay";
          return '<div class="q"><div class="qh"><span class="qn">س ' + (i + 1) + "</span><span>" +
            (isEssay ? "مقالي" : (q.type === "tf" ? "صح/غلط" : "اختيار من متعدد")) + "</span><span style='margin-inline-start:auto'>" +
            marks(q.points) + "</span></div>" +
            '<p class="t">' + esc(q.q || "") + "</p>" +
            (q.image ? '<img src="' + esc(q.image) + '" alt="">' : "") +
            (isEssay ? "" : (q.options || []).map(function (o, oi) {
              return '<div class="o"><em>' + AR[oi] + "</em><span>" + esc(o) + "</span></div>";
            }).join("")) + "</div>";
        }).join("");
      print("<!doctype html><html lang='ar' dir='rtl'><head><meta charset='utf-8'><title>ورقة الامتحان</title><style>" + css +
        "</style></head><body><div class='sheet'><h1>ورقة الامتحان</h1><p class='sub'>" +
        "م. عبدالناصر حنفي · الأحياء والجيولوجيا · " + today + "</p>" + body + "</div></body></html>");
    }).catch(function () {
      btn.disabled = false; btn.textContent = label;
      alert("مقدرناش نجهّز ورقة الامتحان");
    });
  }

  function excel(btn) {
    if (!window.XLSXW) return;
    var head = [["الاسم", "المجموعة", "الدرجة", "من", "النسبة %", "صح", "غلط", "فاضي", "سلّم"]];
    var rows = (ST.rows || []).map(function (y) {
      var pct = y.total ? Math.round((y.score || 0) * 100 / y.total) : 0;
      return [String(y.name || ""), String(y.group || ""), y.score == null ? "" : y.score, y.total == null ? "" : y.total,
        pct, y.right || 0, y.wrong || 0, y.blank || 0, when(y.submitted_at)];
    });
    var d = new Date(), p2 = function (n) { return ("0" + n).slice(-2); };
    var name = String(ST.title || "امتحان").replace(/[\\/:*?"<>|]+/g, "-") + " - " + d.getFullYear() + "-" + p2(d.getMonth() + 1) + "-" + p2(d.getDate()) + ".xlsx";
    window.XLSXW.save(name, window.XLSXW.build([{ name: "النتايج", rows: head.concat(rows) }]));
  }

  document.addEventListener("click", function (e) {
    var ex = e.target.closest("[data-ex]");
    if (ex) {
      var id = ex.getAttribute("data-ex");
      var x = (ST.exams || []).filter(function (y) { return String(y.id) === String(id); })[0];
      if (x) openExam(x);
      return;
    }
    var b = e.target.closest("[data-tc]");
    if (!b) return;
    var att = b.getAttribute("data-att");
    if (b.getAttribute("data-tc") === "view") openSheet(att);
    else onePdf(att, b);
  });

  if (!T) {
    $("#tc-body").innerHTML = '<div class="tc-card"><p class="tc-muted">اللينك مش كامل. اطلب اللينك من المدرس تاني.</p></div>';
    return;
  }
  rpc("teacher_link_state", { p_token: T }).then(function (st) {
    if (st === "revoked" || st === "none") { closed(st); return; }
    if (PW) {
      rpc("teacher_home", { p_token: T, p_pass: PW }).then(function (r) {
        if (r && r.ok) { ST.exams = r.exams || []; paintList(); }
        else { PW = ""; gate(""); }
      }).catch(function () { gate(""); });
    } else gate("");
  }).catch(function () { gate(""); });
})();
