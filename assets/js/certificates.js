/* خانة «الشهادات» في لوحة التحكم
   بتوريك لكل طالب سلّم: درجته ونسبته، وهل يتبعتله شهادة تقدير ولا لأ،
   وتنزّل شهادة أي طالب مستحق (نفس شكل شهادة الطالب في صفحة النتيجة).
   الشرط زي صفحة الطالب بالظبط: النسبة ٨٥٪ أو أكتر + مفيش تصحيح مقالي معلّق.
   الملف ده مستقل: بيضيف التاب بنفسه، ومش بيلمس كود admin.js. */
(function () {
  "use strict";

  var MIN = 85;
  var FONT = '"Cairo","Tajawal","Noto Kufi Arabic","Noto Naskh Arabic",Tahoma,Arial,sans-serif';
  var C = { exams: [], exam: "", title: "", marks: 0, rows: [], ready: false };

  function $(s, r) { return (r || document).querySelector(s); }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function pw() {
    try { return sessionStorage.getItem("abnh.admin.pw") || localStorage.getItem("abnh.admin.pw") || ""; } catch (e) { return ""; }
  }
  function pctOf(score, total) { return total ? Math.round((Number(score || 0) / Number(total)) * 100) : 0; }
  function nf(n) { try { return Number(n).toLocaleString("ar-EG-u-nu-latn"); } catch (e) { return String(n); } }

  /* ---------- حالة الشهادة ---------- */
  function certState(row) {
    var total = Number(row.total || 0);
    var pct = pctOf(row.score, total);
    var pend = Number(row.essay_pending || 0);
    if (!total || row.score === null || row.score === undefined) {
      return { ok: false, pct: pct, why: "مفيش درجة مسجّلة" };
    }
    if (pend > 0) {
      return { ok: false, pct: pct, why: "فاضل تصحيح " + (pend === 1 ? "سؤال مقالي" : pend + " أسئلة مقالية") };
    }
    if (pct < MIN) return { ok: false, pct: pct, why: "نسبته " + pct + "٪ — أقل من ٨٥٪" };
    return { ok: true, pct: pct, why: "" };
  }

  /* ---------- رسم الشهادة (نفس شكل صفحة الطالب) ---------- */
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

    g.fillStyle = "#8a6b1f"; g.font = "700 29px " + FONT;
    g.fillText("منصة م/ عبدالناصر حنفي · الأحياء والجيولوجيا", W / 2, 186);

    g.fillStyle = "#0F2B4C"; g.font = "900 96px " + FONT;
    g.fillText("شهادة تقدير", W / 2, 330);

    g.strokeStyle = "#E8A33D"; g.lineWidth = 4;
    g.beginPath(); g.moveTo(W / 2 - 150, 372); g.lineTo(W / 2 + 150, 372); g.stroke();

    g.fillStyle = "#5b6b7f"; g.font = "600 33px " + FONT;
    g.fillText("تُمنح هذه الشهادة إلى", W / 2, 452);

    g.fillStyle = "#0F2B4C";
    var nm = fitText(g, d.name || "الطالب", W - 380, "900 82px " + FONT, "900 54px " + FONT);
    g.fillText(nm, W / 2, 566);

    g.fillStyle = "#5b6b7f"; g.font = "600 33px " + FONT;
    g.fillText("لتفوّقه في امتحان", W / 2, 656);

    g.fillStyle = "#0F2B4C";
    var ex = fitText(g, d.exam || "", W - 340, "800 48px " + FONT, "800 32px " + FONT);
    g.fillText("«" + ex + "»", W / 2, 726);

    g.fillStyle = "#b8860b"; g.font = "900 64px " + FONT;
    g.fillText(d.pct + "%", W / 2, 826);

    g.fillStyle = "#5b6b7f"; g.font = "600 28px " + FONT;
    g.fillText(d.score + " من " + d.total + " درجة · " + d.date, W / 2, 884);

    var cx = W - 400, cy = 1030, r = 84;
    g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2);
    g.fillStyle = "#FFF6E3"; g.fill();
    g.strokeStyle = "#E8A33D"; g.lineWidth = 5; g.stroke();
    g.beginPath(); g.arc(cx, cy, r - 14, 0, Math.PI * 2);
    g.strokeStyle = "rgba(232,163,61,.5)"; g.lineWidth = 2; g.stroke();
    g.fillStyle = "#b8860b"; g.font = "900 44px " + FONT;
    g.fillText("★", cx, cy + 4);
    g.font = "800 24px " + FONT;
    g.fillText("متفوق", cx, cy + 40);

    g.strokeStyle = "#0F2B4C"; g.lineWidth = 2;
    g.beginPath(); g.moveTo(250, 1052); g.lineTo(600, 1052); g.stroke();
    g.fillStyle = "#0F2B4C"; g.font = "800 30px " + FONT;
    g.fillText("م/ عبدالناصر حنفي", 425, 1036);
    g.fillStyle = "#5b6b7f"; g.font = "600 24px " + FONT;
    g.fillText("مدرّس الأحياء والجيولوجيا", 425, 1092);

    g.fillStyle = "#9aa8b8"; g.font = "600 22px " + FONT;
    g.fillText("شهادة تقدير · منصة الأحياء والجيولوجيا للصف الثالث الثانوي", W / 2, H - 108);
  }

  function certDate(d) {
    try {
      var x = d ? new Date(d) : new Date();
      return x.toLocaleDateString("ar-EG", { day: "numeric", month: "long", year: "numeric" });
    } catch (e) { return ""; }
  }

  function certFileName(row) {
    return "شهادة-تقدير-" + String(row.name || "طالب").trim().replace(/\s+/g, "-") + ".png";
  }

  function certCanvas(row) {
    var st = certState(row);
    var cv = document.createElement("canvas");
    drawCert(cv, {
      name: String(row.name || "طالب").trim(),
      exam: C.title || "",
      pct: st.pct,
      score: Number(row.score || 0),
      total: Number(row.total || 0),
      date: certDate(row.submitted_at)
    });
    return cv;
  }

  function downloadBlob(blob, name) {
    var a = document.createElement("a");
    var url = URL.createObjectURL(blob);
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 6000);
  }

  function downloadCert(row) {
    var cv = certCanvas(row);
    if (cv.toBlob) cv.toBlob(function (b) { if (b) downloadBlob(b, certFileName(row)); }, "image/png");
    else {
      var a = document.createElement("a");
      a.href = cv.toDataURL("image/png"); a.download = certFileName(row);
      document.body.appendChild(a); a.click(); a.remove();
    }
  }

  function printCert(row) {
    var cv = certCanvas(row);
    var url = cv.toDataURL("image/png");
    var w = window.open("", "_blank");
    if (!w) { alert("المتصفح منع فتح نافذة الطباعة · اسمح بالنوافذ المنبثقة"); return; }
    w.document.write('<!doctype html><html dir="rtl"><head><meta charset="utf-8"><title>شهادة تقدير</title>' +
      '<style>@page{size:A4 landscape;margin:0}html,body{margin:0;padding:0;background:#fff}img{width:100%;display:block}</style>' +
      '</head><body><img src="' + url + '" alt="شهادة تقدير"></body></html>');
    w.document.close();
    var im = w.document.querySelector("img");
    var go = function () { setTimeout(function () { try { w.focus(); w.print(); } catch (e) {} }, 300); };
    if (im && !im.complete) im.onload = go; else go();
  }

  function shareCert(row, btn) {
    var cv = certCanvas(row);
    if (!cv.toBlob) return;
    cv.toBlob(function (b) {
      if (!b) return;
      var f;
      try { f = new File([b], certFileName(row), { type: "image/png" }); } catch (e) { return; }
      if (!navigator.canShare || !navigator.canShare({ files: [f] })) { downloadCert(row); return; }
      navigator.share({ files: [f], title: "شهادة تقدير", text: "شهادة تقدير في " + (C.title || "الامتحان") }).catch(function () {});
    }, "image/png");
  }

  /* ---------- التاب ---------- */
  var box, examSel, groupSel, statsEl, listEl, bulkBtn;

  function style() {
    if (document.getElementById("certs-style")) return;
    var st = document.createElement("style");
    st.id = "certs-style";
    st.textContent = ""
      + ".ct-top{display:flex;flex-wrap:wrap;gap:10px;align-items:flex-end;margin-bottom:14px}"
      + ".ct-top label{display:block;font-size:12.5px;font-weight:700;color:#5b6b7f;margin-bottom:5px}"
      + ".ct-top select{min-width:190px;max-width:100%;padding:9px 11px;border:1px solid #d8e0ea;border-radius:10px;font:inherit;background:#fff}"
      + ".ct-note{margin:0 0 14px;font-size:13px;line-height:1.9;color:#5b6b7f;background:#FFF8EA;border:1px solid #f0dcae;border-radius:12px;padding:10px 13px}"
      + ".ct-badge{display:inline-block;padding:4px 10px;border-radius:999px;font-size:12.5px;font-weight:800;white-space:nowrap}"
      + ".ct-badge.yes{background:#e8f6ec;color:#1c7a3e;border:1px solid #b9e3c6}"
      + ".ct-badge.no{background:#f4f6f9;color:#6b7a8c;border:1px solid #dde4ec}"
      + ".ct-why{display:block;margin-top:3px;font-size:11.5px;color:#8b98a8}"
      + ".ct-acts{display:flex;flex-wrap:wrap;gap:6px}"
      + ".ct-acts .btn{padding:7px 11px;font-size:12.5px}"
      + ".ct-empty{padding:26px 10px;text-align:center;color:#6b7a8c}"
      + "@media(max-width:700px){.ct-top select{min-width:0;width:100%}}";
    document.head.appendChild(st);
  }

  function mount() {
    if (document.getElementById("tab-certs")) return true;
    var ansBtn = document.querySelector('.atab[data-tab="answers"]');
    var ansSec = document.getElementById("tab-answers");
    if (!ansBtn || !ansSec || !ansBtn.parentNode) return false;
    style();

    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "atab";
    btn.setAttribute("data-tab", "certs");
    btn.textContent = "الشهادات";
    ansBtn.parentNode.insertBefore(btn, ansBtn.nextSibling);

    var sec = document.createElement("section");
    sec.className = "tab";
    sec.id = "tab-certs";
    sec.hidden = true;
    sec.innerHTML =
      '<div class="tab-head"><div><h2>الشهادات</h2>' +
        '<p class="tab-sub">مين يتبعتله شهادة تقدير ومين لأ. اختار الامتحان (أو المجموعة) وتشوف كل طالب سلّم: درجته ونسبته وحالة الشهادة، وتنزّل شهادة أي طالب مستحق.</p>' +
      '</div></div>' +
      '<div class="panel">' +
        '<div class="ct-top">' +
          '<div><label for="ct-exam">الامتحان</label><select id="ct-exam"></select></div>' +
          '<div><label for="ct-group">المجموعة</label><select id="ct-group"><option value="">كل المجموعات</option></select></div>' +
          '<button type="button" class="btn btn-line btn-sm" id="ct-refresh">تحديث</button>' +
          '<button type="button" class="btn btn-primary btn-sm" id="ct-bulk" hidden>تنزيل شهادات المستحقين</button>' +
        '</div>' +
        '<p class="ct-note">الشهادة بتتفتح للطالب على صفحة نتيجته لوحده لما يجيب <b>٨٥٪ أو أكتر</b> و<b>مفيش تصحيح مقالي معلّق</b>. الخانة دي بتوريك نفس الحالة من غير ما تسأل الطالب.</p>' +
        '<div id="ct-stats"></div>' +
        '<div id="ct-list"><p class="muted">بنجهّز…</p></div>' +
      '</div>';
    ansSec.parentNode.insertBefore(sec, ansSec.nextSibling);

    box = document.getElementById("ct-list");
    examSel = document.getElementById("ct-exam");
    groupSel = document.getElementById("ct-group");
    statsEl = document.getElementById("ct-stats");
    listEl = box;
    bulkBtn = document.getElementById("ct-bulk");

    btn.addEventListener("click", function () {
      Array.prototype.forEach.call(document.querySelectorAll(".atab"), function (x) { x.classList.remove("on"); });
      btn.classList.add("on");
      Array.prototype.forEach.call(document.querySelectorAll(".tab"), function (s) { s.hidden = true; });
      sec.hidden = false;
      boot();
      try { window.scrollTo({ top: 0, behavior: "smooth" }); } catch (e) { window.scrollTo(0, 0); }
    });
    /* أي تاب تاني يتفتح: اخفي الخانة دي */
    document.addEventListener("click", function (e) {
      var b = e.target && e.target.closest ? e.target.closest(".atab") : null;
      if (b && b !== btn) sec.hidden = true;
    }, true);

    examSel.addEventListener("change", function () { C.exam = examSel.value || ""; load(); });
    groupSel.addEventListener("change", function () { paint(); });
    document.getElementById("ct-refresh").addEventListener("click", function () { C.exams = []; boot(); });
    bulkBtn.addEventListener("click", function () { bulkDownload(); });
    listEl.addEventListener("click", function (e) {
      var b = e.target && e.target.closest ? e.target.closest("[data-ct]") : null;
      if (!b) return;
      var row = C.rows[Number(b.getAttribute("data-i"))];
      if (!row || !certState(row).ok) return;
      var kind = b.getAttribute("data-ct");
      if (kind === "dl") downloadCert(row);
      else if (kind === "print") printCert(row);
      else if (kind === "share") shareCert(row, b);
    });
    return true;
  }

  function msg(t) { if (listEl) listEl.innerHTML = '<div class="ct-empty">' + esc(t) + "</div>"; }

  function boot() {
    if (!window.REMOTE || !window.REMOTE.adminExamAnswers) { msg("الخانة دي بتشتغل بعد ما اللوحة تتصل بالسيرفر."); return; }
    if (!pw()) { msg("سجّل دخول اللوحة الأول، وبعدها الخانة دي هتشتغل."); return; }
    msg("بنجيب الامتحانات…");
    window.REMOTE.adminExams(pw()).then(function (rows) {
      C.exams = rows || [];
      fillExams();
      load();
    }).catch(function () { msg("مقدرناش نجيب الامتحانات دلوقتي. جرّب «تحديث»."); });
  }

  function fillExams() {
    var list = C.exams.slice().sort(function (a, b) { return (b.attempts || 0) - (a.attempts || 0); });
    if (!list.length) { examSel.innerHTML = ""; msg("مفيش امتحانات لسه."); return; }
    examSel.innerHTML = list.map(function (e) {
      return '<option value="' + esc(e.id) + '">' + esc(e.title || "امتحان") +
        (e.attempts ? " · " + nf(e.attempts) + " سلّموا" : " · مفيش تسليم") + "</option>";
    }).join("");
    var has = list.some(function (e) { return e.id === C.exam; });
    if (!has) C.exam = list[0].id;
    examSel.value = C.exam;
  }

  function load() {
    if (!C.exam) { msg("اختار امتحان."); return; }
    msg("بنجيب الطلاب…");
    if (statsEl) statsEl.innerHTML = "";
    if (bulkBtn) bulkBtn.hidden = true;
    window.REMOTE.adminExamAnswers(pw(), C.exam).then(function (r) {
      if (!r || !r.ok) { msg("مقدرناش نجيب بيانات الامتحان ده."); return; }
      C.rows = r.students || [];
      C.title = r.title || "امتحان";
      C.marks = r.marks || 0;
      fillGroups();
      paint();
    }).catch(function () { msg("مقدرناش نجيب البيانات دلوقتي. جرّب «تحديث»."); });
  }

  function fillGroups() {
    if (!groupSel) return;
    var cur = groupSel.value || "";
    var gs = [];
    C.rows.forEach(function (x) {
      var g = String(x.group || "").trim() || "من غير مجموعة";
      if (gs.indexOf(g) < 0) gs.push(g);
    });
    gs.sort();
    groupSel.innerHTML = '<option value="">كل المجموعات</option>' +
      gs.map(function (g) { return '<option value="' + esc(g) + '">' + esc(g) + "</option>"; }).join("");
    if (cur && gs.indexOf(cur) >= 0) groupSel.value = cur;
  }

  function visibleRows() {
    var g = (groupSel && groupSel.value) || "";
    var rows = C.rows.filter(function (x) {
      return !g || ((String(x.group || "").trim() || "من غير مجموعة") === g);
    });
    rows.sort(function (a, b) {
      var sa = certState(a), sb = certState(b);
      if (sa.ok !== sb.ok) return sa.ok ? -1 : 1;
      return (sb.pct || 0) - (sa.pct || 0) || String(a.name || "").localeCompare(String(b.name || ""), "ar");
    });
    return rows;
  }

  function paint() {
    if (!listEl) return;
    var rows = visibleRows();
    if (!C.rows.length) {
      if (statsEl) statsEl.innerHTML = "";
      if (bulkBtn) bulkBtn.hidden = true;
      listEl.innerHTML = '<div class="ct-empty"><p>مفيش طالب سلّم الامتحان ده لسه.</p>' +
        '<p class="muted">الخانة دي بتعرض اللي سلّموا بس. اللي دخلوا وما سلّموش بيتابعوا في «المتابعة» و«الحضور».</p></div>';
      return;
    }
    var yes = rows.filter(function (x) { return certState(x).ok; });
    var pend = rows.filter(function (x) { return !certState(x).ok && Number(x.essay_pending || 0) > 0; });
    if (statsEl) {
      statsEl.innerHTML = '<div class="rp-stats">' +
        '<div class="rp-stat ok"><b dir="ltr">' + nf(rows.length) + '</b><span>سلّموا</span></div>' +
        '<div class="rp-stat gold"><b dir="ltr">' + nf(yes.length) + '</b><span>يتبعتلهم شهادة</span></div>' +
        '<div class="rp-stat"><b dir="ltr">' + nf(rows.length - yes.length) + '</b><span>متبعتلهمش</span></div>' +
        '<div class="rp-stat"><b dir="ltr">' + nf(pend.length) + '</b><span>فاضل تصحيح مقالي</span></div>' +
      '</div>';
    }
    if (bulkBtn) {
      bulkBtn.hidden = !yes.length;
      bulkBtn.textContent = "تنزيل شهادات المستحقين (" + nf(yes.length) + ")";
    }
    listEl.innerHTML = '<div class="oa-scroll"><table class="oa-table">' +
      '<thead><tr><th>الاسم</th><th>المجموعة</th><th>الدرجة</th><th>النسبة</th><th>الشهادة</th><th></th></tr></thead><tbody>' +
      rows.map(function (x, i) {
        var st = certState(x);
        var rowIdx = C.rows.indexOf(x);
        return '<tr>' +
          '<td data-label="الاسم"><b>' + esc(x.name || "—") + "</b>" +
            (x.auto ? ' <span class="tag-auto">وقت خلص</span>' : "") + "</td>" +
          '<td data-label="المجموعة">' + esc(String(x.group || "").trim() || "—") + "</td>" +
          '<td data-label="الدرجة"><b dir="ltr">' + (x.score == null ? "—" : x.score + " / " + x.total) + "</b></td>" +
          '<td data-label="النسبة"><span class="an-pct" dir="ltr">' + (x.total ? st.pct + "%" : "—") + "</span></td>" +
          '<td data-label="الشهادة">' +
            (st.ok
              ? '<span class="ct-badge yes">يتبعتله شهادة</span>'
              : '<span class="ct-badge no">متبعتلوش</span><span class="ct-why">' + esc(st.why) + "</span>") +
          "</td>" +
          '<td data-label=""><div class="ct-acts">' +
            (st.ok
              ? '<button type="button" class="btn btn-primary" data-ct="dl" data-i="' + rowIdx + '">نزّل الشهادة</button>' +
                '<button type="button" class="btn btn-line" data-ct="print" data-i="' + rowIdx + '">طباعة</button>' +
                '<button type="button" class="btn btn-line" data-ct="share" data-i="' + rowIdx + '">مشاركة</button>'
              : '<span class="muted">—</span>') +
          "</div></td>" +
        "</tr>";
      }).join("") +
      "</tbody></table></div>" +
      '<p class="muted" style="margin:12px 2px 0;font-size:12.5px">الدرجة والنسبة هنا زي اللي في «مين امتحن». حالة الشهادة بتتحدّث لوحدها أول ما تصحح أي مقالي.</p>';
  }

  function bulkDownload() {
    var rows = visibleRows().filter(function (x) { return certState(x).ok; });
    if (!rows.length) return;
    var i = 0;
    (function next() {
      if (i >= rows.length) return;
      downloadCert(rows[i++]);
      setTimeout(next, 700);
    })();
  }

  /* ---------- التشغيل ---------- */
  function start() {
    if (!mount()) {
      var tries = 0;
      var t = setInterval(function () {
        tries++;
        if (mount() || tries > 40) clearInterval(t);
      }, 250);
    }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
