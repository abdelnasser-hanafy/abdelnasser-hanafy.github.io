/* استيراد أسئلة من PDF أو من نص ملصوق
   - بيقرا نص الـ PDF (لو الملف نصّه مقروء) ويحوّله لأسئلة اختيار من متعدد.
   - لو الملف صور أو خطوطه مش مقروءة، بيقول للمعلم كده بوضوح بدل ما يضيف كلام مقلوب.
   - مش بيخترع إجابات: أي سؤال من غير مفتاح تصحيح بيتضاف من غير إجابة صح، والمعلم يحددها. */
(function () {
  "use strict";

  var AR_DIGITS = { "٠": "0", "١": "1", "٢": "2", "٣": "3", "٤": "4", "٥": "5", "٦": "6", "٧": "7", "٨": "8", "٩": "9" };
  var LETTERS = ["أ", "ب", "ج", "د"];
  var LAT = ["a", "b", "c", "d"];

  function norm(s) {
    s = String(s == null ? "" : s);
    s = s.replace(/[٠-٩]/g, function (c) { return AR_DIGITS[c]; });
    s = s.replace(/[\u200e\u200f\u202a-\u202e\u0640]/g, "");
    /* تصليحات شائعة لاستخراج PDF العربي (اللام-ألف بتتفك) */
    s = s.replace(/األ/g, "الأ").replace(/اإل/g, "الإ").replace(/اآل/g, "الآ");
    s = s.replace(/[ \t]+/g, " ");
    return s.trim();
  }

  function arabicRatio(s) {
    var ar = (s.match(/[\u0621-\u064A]/g) || []).length;
    var all = (s.match(/[A-Za-z\u0621-\u064A]/g) || []).length;
    return all ? ar / all : 0;
  }
  /* كلمات شائعة: لو مفيش ولا واحدة منها في النص، يبقى الخط مش مقروء آليًا */
  var COMMON = ["من", "في", "على", "إلى", "التي", "الذي", "عن", "مع", "هو", "هي", "أن", "ما", "لا", "بين", "خلال"];
  function looksReadable(text) {
    if (arabicRatio(text) < 0.4) return false;
    var hits = 0;
    COMMON.forEach(function (w) { if (text.indexOf(" " + w + " ") >= 0) hits++; });
    return hits >= 2;
  }

  function optLetter(tok) {
    tok = norm(tok).replace(/[()\[\]\-.:،]/g, "").trim();
    var i = LETTERS.indexOf(tok);
    if (i >= 0) return i;
    var j = LAT.indexOf(tok.toLowerCase());
    if (j >= 0) return j;
    if (/^[1-4]$/.test(tok)) return Number(tok) - 1;
    return -1;
  }

  /* سطر فيه أكتر من اختيار: "أ ) ... ب ) ... ج ) ... د ) ..." */
  function splitOptions(line) {
    var out = [];
    var re = /(?:^|\s)([أبجد]|[a-dA-D]|[1-4])\s*[\)\-\.]\s*/g;
    var m, marks = [];
    while ((m = re.exec(line)) !== null) marks.push({ at: m.index, len: m[0].length, idx: optLetter(m[1]) });
    if (!marks.length) return out;
    marks.forEach(function (mk, k) {
      var start = mk.at + mk.len;
      var end = k + 1 < marks.length ? marks[k + 1].at : line.length;
      var txt = norm(line.slice(start, end));
      if (txt) out.push({ idx: mk.idx, text: txt });
    });
    return out;
  }

  function parseQuestions(raw) {
    var text = String(raw || "").replace(/\r/g, "");
    var lines = text.split("\n").map(norm).filter(function (l) { return l; });
    var qs = [], cur = null, inKey = false;
    var keyMap = {};
    /* أرقام الأسئلة بتطلع بأشكال مختلفة من الـ PDF: "1)" أو ")1" أو "1 -" أو "(1)" */
    var qRe = /^(?:\(\s*(\d{1,3})\s*\)|\)\s*(\d{1,3})|(\d{1,3})\s*[\)\-\.:])\s*(.*)$/;

    for (var i = 0; i < lines.length; i++) {
      var line = lines[i];
      if (/^(مفتاح\s+التصحيح|الإجابات\s+الصحيحة|الاجابات\s+الصحيحة|نموذج\s+الإجابة|key)/i.test(line)) {
        if (cur) { qs.push(cur); cur = null; }
        inKey = true;
        continue;
      }
      if (inKey) {
        var km = line.match(/(\d{1,3})\s*[\)\-\.:،]?\s*([أبجد]|[a-dA-D]|[1-4])(?:\s|$)/);
        if (km) keyMap[Number(km[1])] = optLetter(km[2]);
        continue;
      }
      var qm = line.match(qRe);
      var optsHere = splitOptions(line);
      /* سطر رقمه كبير أوي ومفيهوش اختيارات = غالبًا رقم صفحة */
      if (qm && !(optsHere.length === 0 && line.length < 8)) {
        if (cur) qs.push(cur);
        var qnum = Number(qm[1] || qm[2] || qm[3]);
        var body = qm[4] || "";
        var inlineOpts = splitOptions(body);
        var stem = inlineOpts.length ? body.slice(0, body.search(/(?:^|\s)([أبجد]|[a-dA-D]|[1-4])\s*[\)\-\.]/)).trim() : body;
        cur = { n: qnum, q: stem, options: [], correct: -1, type: "mcq", points: 1, why: "" };
        inlineOpts.forEach(function (o) { if (o.text && o.idx >= 0) cur.options[o.idx] = o.text; });
        continue;
      }
      if (!cur) continue;
      if (optsHere.length) {
        optsHere.forEach(function (o) { if (o.idx >= 0 && o.text) cur.options[o.idx] = o.text; });
        continue;
      }
      /* سطر عادي: لو الأسئلة لسه مفيش اختيارات، يبقى تكملة نص السؤال */
      if (!cur.options.filter(Boolean).length && cur.q.length < 240) cur.q = (cur.q + " " + line).trim();
    }
    if (cur) qs.push(cur);

    var out = [];
    qs.forEach(function (q) {
      var opts = (q.options || []).map(function (o) { return (o || "").trim(); });
      while (opts.length && !opts[opts.length - 1]) opts.pop();
      if (!q.q || q.q.length < 8 || opts.filter(Boolean).length < 2) return;
      out.push({
        q: q.q, options: opts, correct: keyMap[q.n] != null ? keyMap[q.n] : -1,
        type: "mcq", points: 1, why: "", n: q.n
      });
    });
    return out;
  }

  /* ---------- قراءة نص PDF ---------- */
  function pdfText(file, onProgress) {
    if (!window.pdfjsLib) return Promise.reject(new Error("nopdf"));
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = "assets/vendor/pdf.worker.min.js?v=20261214a";
    return file.arrayBuffer().then(function (buf) {
      return window.pdfjsLib.getDocument({ data: buf }).promise;
    }).then(function (doc) {
      var pages = [], done = 0;
      function next(n) {
        if (n > doc.numPages) return Promise.resolve(pages);
        return doc.getPage(n).then(function (pg) {
          return pg.getTextContent().then(function (tc) {
            var rows = {};
            (tc.items || []).forEach(function (it) {
              if (!it.str || !it.str.trim()) return;
              var y = Math.round(it.transform[5] / 3) * 3;
              (rows[y] = rows[y] || []).push({ x: it.transform[4], s: it.str });
            });
            var ys = Object.keys(rows).map(Number).sort(function (a, b) { return b - a; });
            var txt = ys.map(function (y) {
              return rows[y].sort(function (a, b) { return b.x - a.x; }).map(function (o) { return o.s; }).join(" ");
            }).join("\n");
            pages.push(txt);
            done++;
            if (onProgress) onProgress(done, doc.numPages);
            return next(n + 1);
          });
        });
      }
      return next(1);
    }).then(function (pages) { return pages.join("\n"); });
  }

  /* ---------- الواجهة ---------- */
  function esc2(v) {
    return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function open(onDone) {
    var old = document.getElementById("imp-wrap");
    if (old) old.parentNode.removeChild(old);
    var wrap = document.createElement("div");
    wrap.id = "imp-wrap";
    wrap.className = "imp-wrap";
    wrap.innerHTML =
      '<div class="imp-card">' +
        '<div class="imp-head"><h3>استيراد أسئلة</h3>' +
          '<button type="button" class="imp-x" id="imp-close" aria-label="قفل">✕</button></div>' +
        '<p class="imp-sub">ارفع ملف PDF أسئلته نص (مش صور)، أو الصق الأسئلة هنا. الأسئلة بتيجي في صندوق المعاينة الأول، ومفيش حاجة بتتحفظ غير لما تدوس «ضيف للامتحان».</p>' +
        '<div class="imp-tabs">' +
          '<button type="button" class="imp-tab on" data-imp="pdf">ملف PDF</button>' +
          '<button type="button" class="imp-tab" data-imp="txt">لصق نص</button>' +
        "</div>" +
        '<div id="imp-pdf"><label class="field"><span>ملف الأسئلة (PDF)</span>' +
          '<input type="file" id="imp-file" accept="application/pdf,.pdf"></label>' +
          '<p class="imp-hint" id="imp-pdf-msg">بنقرا الملف هنا في المتصفح، مش بيترفع على أي سيرفر.</p></div>' +
        '<div id="imp-txt" hidden><label class="field"><span>الصق الأسئلة</span>' +
          '<textarea id="imp-text" rows="10" placeholder="1) نص السؤال\nأ) اختيار\nب) اختيار\nج) اختيار\nد) اختيار\n\n2) السؤال التاني…"></textarea></label>' +
          '<p class="imp-hint">كل سؤال يبدأ برقم، وكل اختيار بحرف (أ ب ج د). لو حطيت «مفتاح التصحيح» في الآخر بالشكل «1 ب» بيتقرا لوحده.</p></div>' +
        '<div class="imp-actions"><button type="button" class="btn btn-primary btn-block" id="imp-go" disabled>معاينة</button></div>' +
        '<div id="imp-preview"></div>' +
      "</div>";
    document.body.appendChild(wrap);

    var state = { list: [] };
    function close() { if (wrap.parentNode) wrap.parentNode.removeChild(wrap); }
    wrap.addEventListener("click", function (e) { if (e.target === wrap) close(); });
    document.getElementById("imp-close").addEventListener("click", close);

    Array.prototype.forEach.call(wrap.querySelectorAll(".imp-tab"), function (b) {
      b.addEventListener("click", function () {
        Array.prototype.forEach.call(wrap.querySelectorAll(".imp-tab"), function (x) { x.classList.remove("on"); });
        b.classList.add("on");
        var which = b.getAttribute("data-imp");
        document.getElementById("imp-pdf").hidden = which !== "pdf";
        document.getElementById("imp-txt").hidden = which !== "txt";
        document.getElementById("imp-go").disabled = false;
      });
    });
    document.getElementById("imp-file").addEventListener("change", function () { document.getElementById("imp-go").disabled = false; });

    document.getElementById("imp-go").addEventListener("click", function () {
      var go = document.getElementById("imp-go");
      var msg = document.getElementById("imp-pdf-msg");
      var isPdf = !document.getElementById("imp-pdf").hidden;
      var file = document.getElementById("imp-file").files[0];
      var prev = document.getElementById("imp-preview");
      prev.innerHTML = "";
      if (isPdf && !file) { msg.textContent = "اختار ملف PDF الأول."; return; }
      go.disabled = true;
      var read = isPdf
        ? pdfText(file, function (a, b) { msg.textContent = "بنقرا الصفحة " + a + " من " + b + "…"; })
        : Promise.resolve(document.getElementById("imp-text").value);
      read.then(function (text) {
        go.disabled = false;
        if (isPdf) msg.textContent = "اتقرا الملف.";
        if (!text || text.replace(/\s/g, "").length < 30) {
          prev.innerHTML = '<p class="imp-bad">مفيش نص مقروء في الملف ده.</p>';
          return;
        }
        var list = parseQuestions(text);
        state.list = list;
        if (!list.length) {
          prev.innerHTML = '<p class="imp-bad">مفيش أسئلة اتقريت من الملف ده. يا إما الملف صفحاته صور أو خطوطه مرسومة (مش نص)، ' +
            'يا إما الأسئلة مش بالشكل المتوقع (كل سؤال يبدأ برقم، والاختيارات بحروف أ ب ج د). ' +
            'جرّب تصدّر الأسئلة من Word كـ PDF بنص عادي، أو الصقهم في خانة «لصق نص».</p>';
          return;
        }
        var noKey = list.filter(function (q) { return q.correct < 0; }).length;
        prev.innerHTML = (looksReadable(text) ? "" :
            '<p class="imp-bad">تحذير: نص الملف شكله غريب (خطوط مرسومة أو ترتيب مقلوب). راجع الأسئلة تحت كويس قبل ما تضيفها.</p>') +
          '<div class="imp-res"><b>لقينا ' + list.length + ' سؤال</b>' +
          (noKey ? ' · <span class="imp-warn">' + noKey + ' من غير إجابة صح (هتحددها بنفسك)</span>' : ' · كلهم بإجابة صح') + "</div>" +
          '<div class="imp-list">' + list.slice(0, 12).map(function (q, i) {
            return '<div class="imp-q"><b>' + (i + 1) + ")</b> " + esc2(q.q.slice(0, 90)) +
              '<div class="imp-opts">' + q.options.map(function (o, oi) {
                return '<span class="imp-opt' + (oi === q.correct ? " ok" : "") + '">' + esc2(o.slice(0, 40)) + "</span>";
              }).join("") + "</div></div>";
          }).join("") + (list.length > 12 ? '<p class="imp-hint">… و' + (list.length - 12) + " سؤال كمان.</p>" : "") + "</div>" +
          '<button type="button" class="btn btn-primary btn-block" id="imp-add">ضيف ' + list.length + ' سؤال للامتحان</button>';
        document.getElementById("imp-add").addEventListener("click", function () {
          var add = state.list.map(function (q) {
            return { q: q.q, options: q.options, correct: q.correct, type: "mcq", points: 1, why: "", image: "" };
          });
          try { onDone(add); } catch (e) {}
          close();
        });
      }).catch(function (e) {
        go.disabled = false;
        prev.innerHTML = '<p class="imp-bad">مقدرناش نقرا الملف' + (e && e.message === "nopdf" ? " (مكتبة قراءة PDF مش محمّلة)." : ".") + "</p>";
      });
    });
  }

  window.PDFIMP = { open: open, parse: parseQuestions, readable: looksReadable };
})();
