/* تدريب سريع — ١٠ أسئلة عشوائية بتصحيح فوري */
(function () {
  "use strict";
  var CFG = window.SUPABASE || {};
  var mount = document.getElementById("practice-mount");
  if (!mount) return;

  var N = 10;
  var items = [], idx = 0, answers = [], picked = null, busy = false;

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function rpc(name, body) {
    return fetch(CFG.url + "/rest/v1/rpc/" + name, {
      method: "POST",
      headers: {
        apikey: CFG.key,
        Authorization: "Bearer " + CFG.key,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(body || {})
    }).then(function (r) {
      if (!r.ok) throw new Error("http " + r.status);
      return r.json();
    });
  }
  function fig(m) {
    var url = m && (m.url || m.src);
    if (!url) return "";
    return '<figure class="pr-fig"><img src="' + esc(url) + '" alt="شكل السؤال" loading="lazy"></figure>';
  }

  function intro() {
    mount.innerHTML =
      '<div class="pr-card">' +
        '<p class="pr-eyebrow">قبل الامتحان</p>' +
        '<h1 class="pr-title">تدريب سريع</h1>' +
        '<p class="pr-sub">' + N + ' أسئلة عشوائية من المنهج. بتعرف إجابتك صح ولا غلط على طول، ومعاها الشرح. مفيش درجة بتتسجل ومفيش وقت.</p>' +
        '<ul class="pr-list">' +
          '<li><i>١</i><span>اختار الإجابة اللي تشوفها صح.</span></li>' +
          '<li><i>٢</i><span>هتعرف فورًا لو غلطت، وإيه الإجابة الصح وليه.</span></li>' +
          '<li><i>٣</i><span>في الآخر بتشوف الأسئلة اللي محتاجة مراجعة.</span></li>' +
        '</ul>' +
        '<button class="pr-btn primary" type="button" id="pr-start">يلا نبدأ</button>' +
      '</div>';
    document.getElementById("pr-start").addEventListener("click", function () {
      this.disabled = true;
      this.textContent = "بنجهّز الأسئلة…";
      load();
    });
  }

  function empty(msg) {
    mount.innerHTML =
      '<div class="pr-card pr-empty">' +
        '<div class="ic">🌱</div>' +
        '<h1 class="pr-title">' + esc(msg || "التدريب مش متاح دلوقتي") + "</h1>" +
        '<p class="pr-sub">جرّب تاني بعد شوية، أو ادخل على المنصة تذاكر درس جديد.</p>' +
        '<a class="pr-btn line" href="index.html" style="display:inline-flex">رجوع للمنصة</a>' +
      "</div>";
  }

  function load() {
    rpc("practice_draw", { p_n: N }).then(function (res) {
      items = (res && res.items) || [];
      if (!items.length) { empty("لسه مفيش أسئلة تدريب"); return; }
      idx = 0; answers = [];
      question();
    }).catch(function () { empty("مش قادرين نحمّل الأسئلة"); });
  }

  function question() {
    var q = items[idx];
    picked = null;
    var letters = ["أ", "ب", "ج", "د", "هـ", "و"];
    var pctDone = Math.round((idx / items.length) * 100);
    mount.innerHTML =
      '<div class="pr-card">' +
        '<div class="pr-top"><span class="pr-count">سؤال ' + (idx + 1) + " من " + items.length + "</span>" +
          '<a class="pr-count" href="index.html" style="color:#5b6b7f;text-decoration:none">خروج</a></div>' +
        '<div class="pr-bar"><span style="width:' + pctDone + '%"></span></div>' +
        '<p class="pr-q">' + esc(q.q) + "</p>" +
        fig(q.media) +
        '<div class="pr-opts" id="pr-opts">' +
          (q.options || []).map(function (o, oi) {
            return '<button class="pr-opt" type="button" data-oi="' + oi + '"><b>' + letters[oi] + "</b><span>" + esc(o) + "</span></button>";
          }).join("") +
        "</div>" +
        '<div id="pr-fb"></div>' +
        '<div class="pr-actions"><button class="pr-btn gold" type="button" id="pr-next" hidden></button></div>' +
      "</div>";

    var opts = document.getElementById("pr-opts");
    opts.addEventListener("click", function (e) {
      var b = e.target.closest("[data-oi]");
      if (!b || picked !== null) return;
      answer(parseInt(b.getAttribute("data-oi"), 10));
    });
  }

  function answer(oi) {
    if (picked !== null) return;
    picked = oi;
    var q = items[idx];
    var right = q.correct;
    var ok = oi === right;
    answers.push({ q: q, mine: oi, ok: ok });
    var buttons = document.querySelectorAll("#pr-opts .pr-opt");
    for (var i = 0; i < buttons.length; i++) {
      var bi = parseInt(buttons[i].getAttribute("data-oi"), 10);
      buttons[i].disabled = true;
      if (bi === right) buttons[i].classList.add("ok");
      else if (bi === oi) buttons[i].classList.add("bad");
    }
    var letters = ["أ", "ب", "ج", "د", "هـ", "و"];
    var fb = document.getElementById("pr-fb");
    fb.innerHTML = ok
      ? '<div class="pr-fb ok"><b>إجابة صح ✓</b>' +
          (q.why ? '<span class="pr-why">' + esc(q.why) + "</span>" : "") + "</div>"
      : '<div class="pr-fb bad"><b>الإجابة الصح: ' + letters[right] + ") " + esc((q.options || [])[right] || "") + "</b>" +
          (q.why ? '<span class="pr-why">' + esc(q.why) + "</span>" : "") + "</div>";
    var next = document.getElementById("pr-next");
    next.hidden = false;
    next.textContent = idx + 1 < items.length ? "السؤال اللي بعده" : "شوف النتيجة";
    next.addEventListener("click", function () {
      if (idx + 1 < items.length) { idx++; question(); }
      else summary();
    });
    try { next.scrollIntoView({ block: "nearest", behavior: "smooth" }); } catch (e) {}
  }

  function summary() {
    var okN = answers.filter(function (a) { return a.ok; }).length;
    var pct = Math.round((okN / answers.length) * 100);
    var wrong = answers.filter(function (a) { return !a.ok; });
    var letters = ["أ", "ب", "ج", "د", "هـ", "و"];
    var msg = pct === 100 ? "كلهم صح — جاهز للامتحان." :
      pct >= 80 ? "مستوى قوي. راجع الغلطات الصغيرة وبس." :
      pct >= 50 ? "كويس، بس فيه نقط محتاجة مراجعة." : "محتاج ترجع للشرح قبل الامتحان.";
    mount.innerHTML =
      '<div class="pr-card">' +
        '<p class="pr-eyebrow">نتيجة التدريب</p>' +
        '<div class="pr-score"><b dir="ltr">' + okN + "/" + answers.length + "</b><span>" + esc(msg) + "</span></div>" +
        (wrong.length
          ? '<h2 class="pr-title" style="font-size:18px;margin:0 0 10px">راجع دول</h2><div class="pr-wrong">' +
            wrong.map(function (a) {
              return '<div class="w"><p>' + esc(a.q.q) + "</p>" +
                '<p class="a">الصح: ' + letters[a.q.correct] + ") " + esc((a.q.options || [])[a.q.correct] || "") + "</p>" +
                (a.q.why ? '<p class="y">' + esc(a.q.why) + "</p>" : "") + "</div>";
            }).join("") + "</div>"
          : "") +
        '<div class="pr-actions">' +
          '<button class="pr-btn primary" type="button" id="pr-again">تدريب تاني</button>' +
          '<a class="pr-btn line" href="index.html">رجوع للمنصة</a>' +
        "</div>" +
      "</div>";
    var again = document.getElementById("pr-again");
    if (again) again.addEventListener("click", function () { location.reload(); });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  intro();
})();
