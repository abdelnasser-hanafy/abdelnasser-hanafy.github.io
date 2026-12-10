/* صفحة الامتحان المفتوح
   أي حد بيفتح اللينك من غير كود، بيكتب اسمه ومجموعته، يمتحن سؤال ورا سؤال، ويشوف درجته.
   الدرجة بتتحسب على السيرفر وبتتسجل في اللوحة عند المعلّم لوحدها. */

(function () {
  "use strict";

  var mount = document.getElementById("open-mount");
  var params = new URLSearchParams(location.search);
  var lessonId = params.get("l") || params.get("lesson") || "";
  var info = null, attempt = null, questions = [], answers = [], cur = 0;
  var startedAt = 0, tick = null, submitted = false, resName = "", resGroup = "";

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
    if (m >= 60) return Math.floor(m / 60) + ":" + two(m % 60) + ":" + two(s);
    return m + ":" + two(s);
  }
  function msgBox(title, text, action) {
    mount.innerHTML = '<div class="panel open-msg">' +
      '<div class="open-msg-icon" aria-hidden="true">!</div>' +
      "<h2>" + esc(title) + "</h2><p>" + esc(text) + "</p>" +
      (action ? '<div class="open-msg-actions">' + action + "</div>" : "") + "</div>";
  }
  var ICON = {
    check: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6L9 17l-5-5"/></svg>',
    clock: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
    back: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>',
    next: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>'
  };

  if (!lessonId) {
    msgBox("اللينك ناقص", "اللينك اللي فتحته مش كامل. خد اللينك من المعلّم تاني.");
    return;
  }
  if (!window.REMOTE || !window.REMOTE.openExamGet) {
    msgBox("محتاج نت", "الصفحة محتاجة اتصال بالإنترنت عشان تجيب الامتحان. جرّب تحدّث الصفحة.");
    return;
  }

  mount.innerHTML = '<div class="panel"><p class="muted">بنجهّز الامتحان…</p></div>';

  window.REMOTE.openExamGet(lessonId).then(function (r) {
    if (!r || !r.ok) {
      var reasons = {
        closed: ["الامتحان مش مفتوح دلوقتي", "المعلّم قفل الامتحان ده. كلّمه لو محتاجه."],
        empty: ["مفيش أسئلة لسه", "الامتحان ده لسه من غير أسئلة. جرّب تاني بعد شوية."],
        missing: ["الامتحان مش موجود", "يمكن اللينك قديم. خد اللينك من المعلّم تاني."]
      };
      var m = reasons[r && r.reason] || reasons.missing;
      msgBox(m[0], m[1]);
      return;
    }
    info = r;
    if (info.ask_name === false) start("", "");
    else renderIntro();
  }).catch(function () {
    msgBox("مش عارفين نجيب الامتحان", "في مشكلة في الاتصال. حدّث الصفحة وجرّب تاني.");
  });

  /* ---------- 1) الاسم والمجموعة ---------- */
  function renderIntro() {
    mount.innerHTML = '' +
      '<div class="open-card">' +
        '<div class="open-hero">' +
          '<span class="open-badge">امتحان مفتوح · من غير كود</span>' +
          "<h1>" + esc(info.title) + "</h1>" +
          '<p class="open-sub">' + esc(info.chapter) + "</p>" +
          '<div class="open-facts">' +
            '<span class="fact"><b dir="ltr">' + info.count + "</b> سؤال</span>" +
            '<span class="fact"><b dir="ltr">' + info.minutes + "</b> دقيقة تقريبًا</span>" +
            '<span class="fact">مراجعة بعد التسليم</span>' +
          "</div>" +
        "</div>" +
        '<div class="panel open-form">' +
          '<p class="open-form-note">اكتب اسمك الثلاثي ومجموعتك عشان المعلّم يعرف نتيجتك.</p>' +
          '<label class="field"><span>الاسم الثلاثي</span><input type="text" id="f-name" autocomplete="name" placeholder="اكتب اسمك الثلاثي زي ما هو في المدرسة" maxlength="90"></label>' +
          '<label class="field"><span>المجموعة</span><input type="text" id="f-group" autocomplete="off" placeholder="مثال: مجموعة أ" maxlength="60"></label>' +
          '<p class="open-hint" id="f-hint"></p>' +
          '<button class="btn btn-primary btn-block btn-lg" type="button" id="start-btn">ابدأ الامتحان</button>' +
        "</div>" +
        '<p class="open-foot">الامتحان ده مش محتاج كود. النتيجة بتظهرلك في الآخر وبتوصل للمعلّم باسمك.</p>' +
      "</div>";

    var nameEl = document.getElementById("f-name");
    var groupEl = document.getElementById("f-group");
    var hint = document.getElementById("f-hint");
    setTimeout(function () { if (nameEl) nameEl.focus(); }, 120);

    function parts(v) {
      return (v || "").trim().split(/\s+/).filter(function (x) { return x.length > 0; }).length;
    }
    function go() {
      var n = (nameEl.value || "").trim(), g = (groupEl.value || "").trim();
      if (!n || !g || parts(n) < 3) {
        hint.textContent = !n ? "اكتب اسمك الثلاثي." :
          (parts(n) < 3 ? "الاسم لازم يكون ثلاثي: ثلاثة أسماء على الأقل." : "اكتب مجموعتك.");
        hint.classList.add("show");
        (!n || parts(n) < 3 ? nameEl : groupEl).focus();
        return;
      }
      start(n, g);
    }
    document.getElementById("start-btn").addEventListener("click", go);
    [nameEl, groupEl].forEach(function (el) {
      el.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); go(); } });
      el.addEventListener("input", function () { hint.classList.remove("show"); });
    });
  }

  /* ---------- 2) بدء المحاولة ---------- */
  function start(name, group) {
    mount.innerHTML = '<div class="panel"><p class="muted">بنفتح الأسئلة…</p></div>';
    window.REMOTE.openExamStart(lessonId, name, group).then(function (r) {
      if (!r || !r.ok) {
        msgBox("مش عارفين نبدأ", r && r.reason === "closed" ? "المعلّم قفل الامتحان ده." : "جرّب تحدّث الصفحة.");
        return;
      }
      attempt = r.attempt;
      resName = name; resGroup = group;
      questions = r.questions || [];
      answers = questions.map(function () { return null; });
      cur = 0;
      startedAt = Date.now();
      renderQuiz(name, group);
    }).catch(function () {
      msgBox("مش عارفين نبدأ", "في مشكلة في الاتصال. حدّث الصفحة وجرّب تاني.");
    });
  }

  /* ---------- 3) الأسئلة: سؤال ورا سؤال ---------- */
  var fb = [];   // تغذية راجعة لكل سؤال بعد ما الطالب يجاوب

  function renderQuiz(name, group) {
    var total = questions.length;
    fb = questions.map(function () { return null; });

    mount.innerHTML = '' +
      '<div class="open-card qz">' +
        '<div class="qz-top">' +
          '<div class="qz-id">' +
            '<span class="qz-badge"><i class="dot"></i> امتحان مفتوح</span>' +
            '<h1 class="qz-title">' + esc(info.title) + "</h1>" +
            '<p class="qz-who">' + esc(name) + (group ? " · " + esc(group) : "") + "</p>" +
          "</div>" +
          '<div class="qz-timer" id="qz-timer"><span class="qz-timer-ic">' + ICON.clock + '</span>' +
            '<span class="qz-timer-val" id="t-val" dir="ltr">0:00</span></div>' +
        "</div>" +
        '<div class="qz-progress">' +
          '<div class="qz-bar"><span id="qz-bar" style="width:0%"></span></div>' +
          '<div class="qz-count" dir="ltr"><b id="qz-now">1</b><span class="sep">/</span><span>' + total + "</span></div>" +
        "</div>" +
        '<div class="qz-stage" id="qz-stage"></div>' +
        '<div class="qz-dots" id="qz-dots">' + questions.map(function (q, i) {
          return '<button type="button" class="qz-dot" data-jump="' + i + '" aria-label="سؤال ' + (i + 1) + '"><span>' + (i + 1) + "</span></button>";
        }).join("") + "</div>" +
        '<div class="qz-actions">' +
          '<button class="btn btn-line qz-prev" type="button" id="qz-prev">' + ICON.back + " السابق</button>" +
          '<button class="btn btn-primary qz-next" type="button" id="qz-next">التالي ' + ICON.next + "</button>" +
        "</div>" +
        '<p class="qz-hint" id="qz-hint"></p>' +
      "</div>";

    var stage = document.getElementById("qz-stage");
    var bar = document.getElementById("qz-bar");
    var now = document.getElementById("qz-now");
    var dots = document.getElementById("qz-dots");
    var prev = document.getElementById("qz-prev");
    var next = document.getElementById("qz-next");
    var hint = document.getElementById("qz-hint");
    var tval = document.getElementById("t-val");
    var total = questions.length;

    tick = setInterval(function () {
      if (tval) tval.textContent = clock((Date.now() - startedAt) / 1000);
    }, 1000);

    function cardHTML() {
      var q = questions[cur], f = fb[cur], last = cur === total - 1;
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
          (!f.correct && f.answer !== null && q.options[f.answer]
            ? '<p class="qz-fb-ans">الإجابة الصح: <b>' + esc(q.options[f.answer]) + "</b></p>" : "") +
          (f.why ? '<p class="qz-fb-why">' + esc(f.why) + "</p>" : "") +
          "</div>";
      }

      return '<section class="qz-card" data-q="' + cur + '">' +
        '<div class="qz-card-head">' +
          '<span class="qz-qnum">السؤال ' + (cur + 1) + " من " + total + "</span>" +
          (last ? '<span class="qz-last">آخر سؤال</span>' : "") +
        "</div>" +
        '<h2 class="qz-q">' + esc(q.q) + "</h2>" +
        '<div class="qz-opts">' + opts + "</div>" +
        feedback +
        "</section>";
    }

    function paint(animate) {
      stage.innerHTML = cardHTML();
      var card = stage.querySelector(".qz-card");
      if (animate !== false) {
        requestAnimationFrame(function () { card.classList.add("in"); });
      } else {
        card.classList.add("in", "no-anim");
      }
      bar.style.width = Math.round(((cur + 1) / total) * 100) + "%";
      now.textContent = cur + 1;
      prev.disabled = cur === 0;
      var last = cur === total - 1;
      next.innerHTML = last ? "سلّم الامتحان" : "التالي " + ICON.next;
      next.classList.toggle("is-submit", last);
      next.disabled = false;
      hint.classList.remove("show");
      Array.prototype.forEach.call(dots.children, function (d, i) {
        d.classList.toggle("is-cur", i === cur);
        d.classList.toggle("is-done", !!fb[i]);
      });
    }

    stage.addEventListener("click", function (e) {
      var opt = e.target.closest(".qz-opt");
      if (!opt || fb[cur]) return;
      var oi = Number(opt.getAttribute("data-oi"));
      answers[cur] = oi;
      Array.prototype.forEach.call(stage.querySelectorAll(".qz-opt"), function (b) {
        b.classList.toggle("is-picked", Number(b.getAttribute("data-oi")) === oi);
      });
      if (!window.REMOTE.openExamCheck) { fb[cur] = { correct: true, answer: -1, why: "" }; return; }
      window.REMOTE.openExamCheck(attempt, cur, oi).then(function (r) {
        if (!r || !r.ok) { fb[cur] = { correct: false, answer: -1, why: "" }; paint(false); return; }
        fb[cur] = r;
        paint(false);
        var f = stage.querySelector(".qz-fb");
        if (f) f.classList.add("pop");
        if (cur < total - 1) setTimeout(function () { var nb = document.getElementById("qz-next"); if (nb && fb[cur]) nb.focus(); }, 200);
      }).catch(function () {
        fb[cur] = { correct: false, answer: -1, why: "" };
        paint(false);
      });
    });

    function goNext() {
      if (answers[cur] === null) {
        hint.textContent = "اختار إجابة الأول عشان تكمّل.";
        hint.classList.add("show");
        var card = stage.querySelector(".qz-card");
        card.classList.remove("shake"); void card.offsetWidth; card.classList.add("shake");
        return;
      }
      if (cur === total - 1) { submit(); return; }
      cur++; paint();
    }
    next.addEventListener("click", goNext);
    prev.addEventListener("click", function () { if (cur > 0) { cur--; paint(); } });
    dots.addEventListener("click", function (e) {
      var b = e.target.closest("[data-jump]");
      if (!b) return;
      var i = Number(b.getAttribute("data-jump"));
      if (i > cur && answers[cur] === null) { hint.textContent = "جاوب السؤال ده الأول."; hint.classList.add("show"); return; }
      cur = i; paint();
    });
    document.addEventListener("keydown", function (e) {
      if (submitted) return;
      if (/^[1-9]$/.test(e.key)) {
        var oi = Number(e.key) - 1;
        var b = stage.querySelector('.qz-opt[data-oi="' + oi + '"]');
        if (b && !b.disabled) b.click();
      } else if (e.key === "ArrowLeft") goNext();
      else if (e.key === "ArrowRight") prev.click();
    });

    paint();
  }

  /* ---------- 4) التسليم ---------- */
  function submit() {
    if (submitted) return;
    submitted = true;
    var next = document.getElementById("qz-next");
    next.disabled = true;
    next.innerHTML = "بنسلّم…";
    var hint = document.getElementById("qz-hint");
    window.REMOTE.openExamSubmit(attempt, answers).then(function (r) {
      if (!r || !r.ok) {
        submitted = false;
        next.disabled = false;
        next.innerHTML = "سلّم الامتحان";
        hint.textContent = r && r.reason === "closed" ? "المعلّم قفل الامتحان." : "مش عارفين نسلّم. جرّب تاني.";
        hint.classList.add("show");
        return;
      }
      renderResult(r);
    }).catch(function () {
      submitted = false;
      next.disabled = false;
      next.innerHTML = "سلّم الامتحان";
      hint.textContent = "في مشكلة في الاتصال. جرّب تسلّم تاني.";
      hint.classList.add("show");
    });
  }

  /* ---------- 5) النتيجة ---------- */
  function renderResult(r) {
    if (tick) { clearInterval(tick); tick = null; }
    var spent = Math.round((Date.now() - startedAt) / 1000);
    var p = pct(r.score, r.total);
    var wrong = r.total - r.score;
    var wrongList = (r.review || []).map(function (q, qi) {
      return { n: qi + 1, q: q.q, mine: q.mine, correct: q.correct, answer: (q.options || [])[q.correct] || "" };
    }).filter(function (x) { return x.mine !== x.correct; });
    var title = p === 100 ? "تمام، كل الإجابات صح." :
      p >= 80 ? "ممتاز، قريب جدًا من الدرجة الكاملة." :
      p >= 60 ? "كويس، راجع الأسئلة اللي تحت." : "محتاج ترجع للشرح تاني قبل ما تكمّل.";
    window.scrollTo({ top: 0, behavior: "smooth" });

    mount.innerHTML = '' +
      '<div class="open-card">' +
        '<div class="result open-result" aria-live="polite">' +
          '<div class="res-hero">' +
            '<div class="score-ring" id="ring" style="--p:0"><div class="inner">' +
              '<span class="score-num" dir="ltr" id="s-num">0/' + r.total + "</span>" +
              '<span class="score-pct" dir="ltr" id="s-pct">0%</span></div></div>' +
            '<div class="res-copy">' +
              '<p class="eyebrow">نتيجتك</p>' +
              '<h2 class="res-title">' + esc(title) + "</h2>" +
              '<p class="res-who">' + esc(resName) + (resGroup ? " · " + esc(resGroup) : "") + "</p>" +
              '<p class="res-who2">' + esc(info.title) + "</p>" +
            "</div>" +
          "</div>" +
          (wrongList.length
            ? '<div class="res-wrongs"><h4>اللي غلطت فيه (' + wrongList.length + ')</h4>' +
              wrongList.map(function (w) {
                return '<div class="wrong-item"><p class="wq">' + w.n + ". " + esc(w.q) + "</p>" +
                  '<p class="wa">الصح: <b>' + esc(w.answer) + "</b></p></div>";
              }).join("") + "</div>"
            : '<div class="res-wrongs perfect"><h4>مفيش ولا غلطة</h4><p class="wa">كل الإجابات صح.</p></div>') +
          '<div class="res-stats">' +
            '<div class="stat ok"><b dir="ltr">' + r.score + '</b><span>صح</span></div>' +
            '<div class="stat bad"><b dir="ltr">' + wrong + '</b><span>غلط</span></div>' +
            '<div class="stat"><b dir="ltr">' + clock(spent) + "</b><span>الوقت</span></div>" +
          "</div>" +
          '<div class="review"><h4>مراجعة الإجابات</h4><div class="review-list">' +
            (r.review || []).map(function (q, qi) {
              var mine = q.mine, ok = mine === q.correct;
              var mineText = (mine === null || mine === undefined || !q.options || !q.options[mine]) ? "مفيش إجابة" : q.options[mine];
              return '<div class="review-item' + (ok ? "" : " bad") + '">' +
                '<p class="rq"><span class="rq-num">' + (qi + 1) + "</span>" + esc(q.q) + "</p>" +
                '<p class="ans">إجابتك: <b class="' + (ok ? "tag-ok" : "tag-bad") + '">' + esc(mineText) + "</b>" +
                (ok ? " ✓" : " ✕<br>الإجابة الصحيحة: <b>" + esc((q.options || [])[q.correct] || "") + "</b>" +
                  (q.why ? "<br>" + esc(q.why) : "")) + "</p></div>";
            }).join("") +
          "</div></div>" +
          '<div class="result-actions"><button class="btn btn-blue" type="button" id="again-btn">امتحان تاني</button></div>' +
          '<p class="open-foot">النتيجة دي اتسجلت عند المعلّم باسمك.</p>' +
        "</div>" +
      "</div>";

    // العدّاد بيطلع لحد الدرجة
    var ring = document.getElementById("ring");
    var num = document.getElementById("s-num");
    var pctEl = document.getElementById("s-pct");
    var t0 = performance.now(), dur = 850;
    (function step(t) {
      var k = Math.min(1, (t - t0) / dur);
      var e = 1 - Math.pow(1 - k, 3);
      var shown = Math.round(r.score * e), shownP = Math.round(p * e);
      ring.style.setProperty("--p", shownP);
      num.textContent = shown + "/" + r.total;
      pctEl.textContent = shownP + "%";
      if (k < 1) requestAnimationFrame(step);
    })(t0);

    var again = document.getElementById("again-btn");
    if (again) again.addEventListener("click", function () { location.reload(); });
  }
})();
