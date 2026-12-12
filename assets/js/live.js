/* صفحة المعلم: إجابات الطلاب — قراءة فقط، بكلمة سر خاصة باللينك.
   كل اللي بتعمله: تقرا من الدوال المسموحة للمعلم (teacher_exam_answers) وبتنزّل ملفات.
   مفيش أي دالة تعديل هنا، وأي محاولة تعديل محتاجة كلمة سر اللوحة اللي مش مع المعلم. */
(function () {
  "use strict";
  var CFG = window.SUPABASE || {};
  var T = "";
  try { T = new URLSearchParams(location.search).get("t") || ""; } catch (e) { T = ""; }
  var KEY = "abnh.teacher." + T;
  var PW = "";
  try { PW = sessionStorage.getItem(KEY) || ""; } catch (e) { PW = ""; }
  var ST = { rows: [], title: "", marks: 0, sheet: null, busy: false };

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

  function closed(kind) {
    var h = kind === "revoked"
      ? "<h1>اللينك ده اتقفل</h1><p>المدرس قفل لينكات النتايج بعد ما الامتحان خلص. لو محتاج تشوف النتايج تاني، اطلب منه لينك جديد.</p>"
      : "<h1>اللينك مش موجود</h1><p>اتأكد إنك فاتح اللينك اللي المدرس بعته لك بالظبط، أو اطلب منه لينك جديد.</p>";
    $("#lv-body").innerHTML = '<div class="lv-card lv-gate">' + h + "</div>";
  }

  function gate(msg) {
    $("#lv-body").innerHTML =
      '<div class="lv-card lv-gate">' +
        '<h1>إجابات الطلاب</h1>' +
        '<p>الصفحة دي للمعلم. اكتب كلمة السر اللي المدرس بعتها لك.</p>' +
        '<input id="lv-pw" type="password" autocomplete="current-password" placeholder="••••••">' +
        '<button class="btn btn-primary" id="lv-go" type="button">دخول</button>' +
        '<p class="lv-err" id="lv-err">' + esc(msg || "") + "</p>" +
      "</div>";
    $("#lv-go").addEventListener("click", function () { login($("#lv-pw").value); });
    $("#lv-pw").addEventListener("keydown", function (e) { if (e.key === "Enter") login($("#lv-pw").value); });
  }

  function login(p) {
    if (!p) return;
    $("#lv-go").disabled = true;
    PW = p;
    load(function (ok) {
      var g = $("#lv-go");
      if (g) g.disabled = false;
      if (!ok) { PW = ""; gate("كلمة السر غلط."); return; }
      try { sessionStorage.setItem(KEY, p); } catch (e) {}
      paint();
    });
  }

  function load(done) {
    if (ST.busy) { if (done) done(true); return; }
    ST.busy = true;
    rpc("teacher_exam_answers", { p_token: T, p_pass: PW, p_attempts: null }).then(function (r) {
      ST.busy = false;
      if (!r || !r.ok) { if (done) done(false); return; }
      ST.rows = r.students || [];
      ST.title = r.title || "امتحان";
      ST.marks = r.marks || 0;
      if (done) done(true);
    }).catch(function () { ST.busy = false; if (done) done(false); });
  }

  function paint() {
    var rows = ST.rows;
    var pcts = rows.filter(function (x) { return x.total; }).map(function (x) { return Math.round((x.score || 0) * 100 / x.total); });
    var avg = pcts.length ? Math.round(pcts.reduce(function (a, b) { return a + b; }, 0) / pcts.length) : 0;
    var wrong = rows.reduce(function (a, x) { return a + (x.wrong || 0); }, 0);
    var html = '<div class="lv-card"><div class="lv-title"><b>' + esc(ST.title) + "</b>" +
        "<span>بيتحدّث لوحده · " + new Date().toLocaleTimeString("ar-EG-u-nu-latn") + "</span></div>" +
      '<div class="lv-stats">' +
        '<div class="lv-stat"><b dir="ltr">' + rows.length + "</b><span>سلّموا</span></div>" +
        '<div class="lv-stat g"><b dir="ltr">' + (pcts.length ? avg + "%" : "—") + "</b><span>متوسط النسبة</span></div>" +
        '<div class="lv-stat"><b dir="ltr">' + wrong + "</b><span>إجابات غلط</span></div>" +
        '<div class="lv-stat"><b dir="ltr">' + (ST.marks || 0) + "</b><span>درجة الامتحان</span></div>" +
      "</div></div>";

    if (!rows.length) {
      html += '<div class="lv-card"><p class="lv-muted">مفيش طالب سلّم الامتحان ده لسه.</p></div>';
      $("#lv-body").innerHTML = html;
      return;
    }

    html += '<div class="lv-who"><div class="lv-count"><b dir="ltr">' + rows.length + "</b><span>" +
      (rows.length === 1 ? "طالب امتحن" : "طالب امتحنوا") + "</span></div>" +
      '<div class="lv-names">' + rows.map(function (x) {
        return '<span class="lv-chip"><b>' + esc(x.name || "—") + '</b><i dir="ltr">' +
          (x.score == null ? "—" : x.score + " / " + x.total) + "</i></span>";
      }).join("") + "</div></div>";

    html += '<div class="lv-acts">' +
      '<button class="btn btn-primary" type="button" id="lv-xlsx">تحميل النتائج (Excel)</button>' +
      '<button class="btn btn-line" type="button" id="lv-allpdf">PDF لكل الطلاب</button>' +
      '<button class="btn btn-line" type="button" id="lv-refresh">تحديث</button></div>';

    html += rows.map(function (x) {
      var pct = x.total ? Math.round((x.score || 0) * 100 / x.total) : 0;
      return '<div class="lv-row"><b>' + esc(x.name || "—") + "</b>" +
        '<span class="pct" dir="ltr">' + (x.score == null ? "—" : x.score + " / " + x.total) + " · " + pct + "%</span>" +
        "<span>" + esc(x.group || "من غير مجموعة") + " · سلّم " + when(x.submitted_at) +
          " · صح " + (x.right || 0) + " · غلط " + (x.wrong || 0) + " · فاضي " + (x.blank || 0) + "</span>" +
        '<div class="btns"><button class="btn btn-line btn-sm" type="button" data-lv="view" data-att="' + esc(x.attempt) + '">إجاباته</button>' +
        '<button class="btn btn-line btn-sm" type="button" data-lv="pdf" data-att="' + esc(x.attempt) + '">PDF</button></div></div>';
    }).join("");

    html += '<div id="lv-sheet"></div>';
    $("#lv-body").innerHTML = html;

    $("#lv-refresh").addEventListener("click", function () { load(function () { paint(); }); });
    $("#lv-xlsx").addEventListener("click", function () { excel(this); });
    $("#lv-allpdf").addEventListener("click", function () { allPdf(this); });
    $("#lv-body").addEventListener("click", function (e) {
      var b = e.target.closest("[data-lv]");
      if (!b) return;
      var att = b.getAttribute("data-att");
      if (b.getAttribute("data-lv") === "view") openSheet(att);
      else onePdf(att, b);
    });
  }

  function sheetOf(att, cb) {
    rpc("teacher_exam_answers", { p_token: T, p_pass: PW, p_attempts: [att] }).then(function (r) {
      cb((r && r.sheets && r.sheets[0]) || null);
    }).catch(function () { cb(null); });
  }

  function openSheet(att) {
    var box = $("#lv-sheet");
    if (!box) return;
    box.innerHTML = '<div class="lv-card"><p class="lv-muted">بنجيب إجاباته…</p></div>';
    box.scrollIntoView({ behavior: "smooth", block: "start" });
    sheetOf(att, function (s) {
      if (!s) { box.innerHTML = '<div class="lv-card"><p class="lv-muted">مقدرناش نجيب إجاباته.</p></div>'; return; }
      ST.sheet = s;
      var pct = s.total ? Math.round((s.score || 0) * 100 / s.total) : 0;
      box.innerHTML = '<div class="lv-card"><div class="lv-title"><b>' + esc(s.name || "") + "</b>" +
          '<span dir="ltr">' + (s.score == null ? "—" : s.score) + " / " + (s.total || "—") + " · " + pct + "%</span></div>" +
        '<p class="lv-muted" style="text-align:right;padding:4px 0 10px">' + esc(s.group || "") + " · سلّم " + when(s.submitted_at) +
          " · صح " + (s.right || 0) + " · غلط " + (s.wrong || 0) + " · فاضي " + (s.blank || 0) + "</p>" +
        (s.questions || []).map(function (q) {
          var st = qState(q);
          var lbl = st === "ok" ? "صح" : st === "bad" ? "غلط" : st === "na" ? "متحلش" : "مقالي";
          var head = '<div class="lv-qh"><span class="lv-n">' + q.n + '</span><span class="lv-b ' + st + '">' + lbl +
            '</span><span style="margin-inline-start:auto;font-size:10.5px;color:#8A97A8">' + marks(q.points) + "</span></div>";
          var t = '<p class="lv-t">' + esc(q.q || "") + "</p>" +
            (q.image ? '<img src="' + esc(q.image) + '" alt="" style="max-width:100%;border-radius:10px;margin-bottom:6px">' : "");
          if (st === "essay") {
            return '<div class="lv-q">' + head + t + '<div class="lv-o"><span>' + esc(q.essay || "مكتبش إجابة.") + "</span></div></div>";
          }
          var opts = (q.options || []).map(function (o, i) {
            var cls = "lv-o";
            if (i === q.correct) cls += " right";
            if (i === q.mine) cls += " mine";
            var flag = (i === q.correct && i === q.mine) ? "إجابته ✓" : (i === q.correct ? "الصح ✓" : (i === q.mine ? "إجابته ✗" : ""));
            return '<div class="' + cls + '"><em>' + AR[i] + "</em><span>" + esc(o) + "</span>" + (flag ? "<i>" + flag + "</i>" : "") + "</div>";
          }).join("");
          return '<div class="lv-q ' + st + '">' + head + t + opts +
            (st === "na" ? '<p class="lv-note">مسابش إجابة — بتتحسب غلط.</p>' : "") +
            (q.why ? '<p class="lv-note" style="color:#40566C">ليه؟ ' + esc(q.why) + "</p>" : "") + "</div>";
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
    var ids = ST.rows.map(function (x) { return x.attempt; });
    if (!ids.length) return;
    var label = btn.textContent, out = [];
    btn.disabled = true; btn.textContent = "بنجهّز…";
    (function step(i) {
      if (i >= ids.length) {
        btn.disabled = false; btn.textContent = label;
        print(printHtml(out, true));
        return;
      }
      rpc("teacher_exam_answers", { p_token: T, p_pass: PW, p_attempts: ids.slice(i, i + 8) }).then(function (r) {
        ((r && r.sheets) || []).forEach(function (s) { out.push(s); });
        btn.textContent = "بنجهّز " + out.length + " من " + ids.length;
        step(i + 8);
      }).catch(function () { btn.disabled = false; btn.textContent = label; alert("مقدرناش نجهّز الملف"); });
    })(0);
  }

  function excel(btn) {
    if (!window.XLSXW) return;
    var head = [["الاسم", "المجموعة", "الدرجة", "من", "النسبة %", "صح", "غلط", "فاضي", "سلّم"]];
    var rows = ST.rows.map(function (x) {
      var pct = x.total ? Math.round((x.score || 0) * 100 / x.total) : 0;
      return [String(x.name || ""), String(x.group || ""), x.score == null ? "" : x.score, x.total == null ? "" : x.total,
        pct, x.right || 0, x.wrong || 0, x.blank || 0, when(x.submitted_at)];
    });
    var d = new Date(), p2 = function (n) { return ("0" + n).slice(-2); };
    var name = String(ST.title || "امتحان").replace(/[\\/:*?"<>|]+/g, "-") + " - " + d.getFullYear() + "-" + p2(d.getMonth() + 1) + "-" + p2(d.getDate()) + ".xlsx";
    window.XLSXW.save(name, window.XLSXW.build([{ name: "النتايج", rows: head.concat(rows) }]));
  }

  if (!T) { $("#lv-body").innerHTML = '<div class="lv-card"><p class="lv-muted">اللينك مش كامل. اطلب اللينك من المدرس تاني.</p></div>'; return; }
  function start() {
    if (PW) {
      load(function (ok) { if (ok) paint(); else { PW = ""; gate(""); } });
    } else gate("");
  }
  rpc("live_link_state", { p_token: T }).then(function (st) {
    if (st === "revoked" || st === "none") { closed(st); return; }
    start();
  }).catch(function () { start(); });
  setInterval(function () {
    if (document.hidden || !PW) return;
    load(function (ok) { var sh = $("#lv-sheet"); if (ok && sh && !sh.innerHTML) paint(); });
  }, 20000);
})();
