/* منطق المنصة · بدون مكتبات، كله في المتصفح */
(function () {
  "use strict";

  var ICON = {
    play: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13a1 1 0 0 0 1.53.85l10-6.5a1 1 0 0 0 0-1.7l-10-6.5A1 1 0 0 0 8 5.5z"/></svg>',
    video: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2.5" y="6" width="13" height="12" rx="2.5"/><path d="M15.5 10.5 21 8v8l-5.5-2.5"/></svg>',
    file: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="M9 14h6M9 17.5h4"/></svg>',
    exam: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 4h6a1 1 0 0 1 1 1v1H8V5a1 1 0 0 1 1-1z"/><rect x="4.5" y="6" width="15" height="15" rx="2.5"/><path d="M8.5 12.5l2 2 4.5-4.5"/></svg>',
    text: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 6h14M5 11h14M5 16h9"/></svg>',
    clock: '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 1.8"/></svg>',
    check: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    arrow: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.5 6 8.5 12l6 6"/></svg>',
    search: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/></svg>'
  };

  function esc(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function param(name, fallback) {
    var v = new URLSearchParams(window.location.search).get(name);
    return v || fallback;
  }
  function el(html) {
    var t = document.createElement("template");
    t.innerHTML = html.trim();
    return t.content.firstElementChild;
  }
  var toastTimer;
  function toast(msg) {
    var box = document.querySelector(".toast");
    if (!box) { box = el('<div class="toast" role="status" aria-live="polite"></div>'); document.body.appendChild(box); }
    box.textContent = msg;
    box.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { box.classList.remove("show"); }, 2600);
  }

  /* ---------- طبقة البيانات ----------
     المكان الوحيد اللي بيلمس التخزين. دلوقتي التخزين في المتصفح (localStorage)،
     وبعدين يتحوّل لجدولين في قاعدة بيانات (students / results) من غير تغيير في الصفحات:
       Store.results(chId, lId)  →  [{ score, total, answers, at }]
       Store.save(chId, lId, score, total, answers) */
  var Store = {
    /* كل طالب ليه سجله: abnh.records.v1:<code> */
    key: function () {
      var s = window.StudentAuth && window.StudentAuth.current();
      return "abnh.records.v1:" + (s ? s.code : "guest");
    },
    all: function () {
      try { return JSON.parse(localStorage.getItem(this.key()) || "{}"); } catch (e) { return {}; }
    },
    _id: function (chId, lId) { return chId + ":" + lId; },
    results: function (chId, lId) { return this.all()[this._id(chId, lId)] || []; },
    last: function (chId, lId) {
      var r = this.results(chId, lId);
      return r.length ? r[r.length - 1] : null;
    },
    save: function (chId, lId, score, total, answers) {
      var db = this.all(), id = this._id(chId, lId);
      db[id] = db[id] || [];
      db[id].push({ score: score, total: total, answers: answers, at: new Date().toISOString() });
      try { localStorage.setItem(this.key(), JSON.stringify(db)); } catch (e) {}
    },
    isDone: function (chId, lId) { return this.results(chId, lId).length > 0; }
  };

  function isDone(chId, lId) { return Store.isDone(chId, lId); }
  function chapterDone(ch) {
    return ch.lessons.filter(function (l) { return Store.isDone(ch.id, l.id); }).length;
  }
  function subjectDone() {
    return window.PLATFORM.flat().filter(function (x) { return Store.isDone(x.chapter.id, x.lesson.id); }).length;
  }
  function pct(a, b) { return b ? Math.round((a / b) * 100) : 0; }
  function chapterHref(ch) { return "chapter.html?chapter=" + encodeURIComponent(ch.id); }
  function lessonHref(ch, l) {
    return "lesson.html?chapter=" + encodeURIComponent(ch.id) + "&lesson=" + encodeURIComponent(l.id);
  }
  /* آخر درس فتحه الطالب (عشان يكمل من حيث وقف) */
  function lastKey() {
    var s = window.StudentAuth && window.StudentAuth.current();
    return "abnh.last.v1:" + (s ? s.code : "guest");
  }
  function rememberLesson(chId, lId) {
    try { localStorage.setItem(lastKey(), JSON.stringify({ ch: chId, l: lId, at: Date.now() })); } catch (e) {}
  }
  function lastOpened() {
    try {
      var v = JSON.parse(localStorage.getItem(lastKey()) || "null");
      if (!v || !v.ch || !v.l) return null;
      return window.PLATFORM.flat().find(function (x) { return x.chapter.id === v.ch && x.lesson.id === v.l; }) || null;
    } catch (e) { return null; }
  }

  function nextLesson() {
    var all = window.PLATFORM.flat();
    var last = lastOpened();
    if (last && !isDone(last.chapter.id, last.lesson.id)) return last;
    return all.find(function (x) { return !isDone(x.chapter.id, x.lesson.id); }) || all[all.length - 1];
  }

  /* ---------- الرئيسية: المادة وأبوابها ---------- */
  function renderHome() {
    var meta = window.PLATFORM.meta();
    var who = window.StudentAuth && window.StudentAuth.current();
    var codeEl = document.getElementById("dash-code");
    if (codeEl) codeEl.textContent = who ? who.code : "";

    var all = window.PLATFORM.flat();
    var done = subjectDone();
    var pctDone = pct(done, all.length);

    /* حلقة الإنجاز */
    var bar = document.getElementById("ring-bar");
    if (bar) {
      var C = 2 * Math.PI * 52;
      bar.style.strokeDasharray = C;
      bar.style.strokeDashoffset = C;
      setTimeout(function () { bar.style.strokeDashoffset = C * (1 - pctDone / 100); }, 120);
    }
    var ringPct = document.getElementById("ring-pct");
    if (ringPct) ringPct.textContent = pctDone + "%";

    /* الأرقام */
    var results = all.map(function (x) { return Store.last(x.chapter.id, x.lesson.id); }).filter(Boolean);
    var avg = 0;
    if (results.length) {
      var sum = results.reduce(function (a, r) { return a + (r.total ? r.score / r.total : 0); }, 0);
      avg = Math.round((sum / results.length) * 100);
    }
    var stats = document.getElementById("dash-stats");
    if (stats) {
      stats.innerHTML = [
        [done + " / " + all.length, "دروس خلصتها"],
        [results.length, "امتحانات مسلّمة"],
        [results.length ? avg + "%" : "0%", "متوسط الدرجات"]
      ].map(function (s) {
        return '<div class="dstat"><b dir="ltr">' + s[0] + "</b><span>" + s[1] + "</span></div>";
      }).join("");
    }

    /* كمّل من حيث ما وقفت */
    var n = nextLesson();
    var go = document.getElementById("hero-cta");
    if (go && n) {
      go.href = lessonHref(n.chapter, n.lesson);
      var t = document.getElementById("dn-title");
      var m = document.getElementById("dn-meta");
      if (t) t.textContent = n.chapter.title + " · " + n.lesson.title;
      if (m) m.textContent = n.lesson.minutes + " دقيقة · فيديو + شرح + ملف + امتحان";
    }

    /* آخر النتايج */
    var box = document.getElementById("dash-results");
    var row = document.getElementById("dash-results-row");
    var last = all.map(function (x) {
      var r = Store.last(x.chapter.id, x.lesson.id);
      return r ? { ch: x.chapter, l: x.lesson, r: r } : null;
    }).filter(Boolean).slice(-3).reverse();
    if (box && row && last.length) {
      box.hidden = false;
      row.innerHTML = last.map(function (x) {
        var p = pct(x.r.score, x.r.total);
        return '<a class="res-card ' + (p >= 80 ? "good" : p >= 50 ? "mid" : "low") + '" href="' + lessonHref(x.ch, x.l) + '">' +
          '<b dir="ltr">' + x.r.score + " / " + x.r.total + "</b>" +
          '<span>' + esc(x.l.title) + "</span>" +
          '<i>' + p + "%</i></a>";
      }).join("");
    }

    var note = document.getElementById("dash-last");
    if (note) {
      note.textContent = results.length
        ? "آخر امتحان: " + results[results.length - 1].score + " من " + results[results.length - 1].total + " · كمّل عشان توصل 100%"
        : "لسه مفيش امتحان اتسلم. أول امتحان بيظهر هنا.";
    }

    var list = document.getElementById("chapter-list");
    if (!list) return;
    list.innerHTML = window.PLATFORM.chapters().map(function (ch) {
      var done = chapterDone(ch), total = ch.lessons.length;
      var rows = ch.lessons.map(function (l) {
        var d = isDone(ch.id, l.id);
        return '<a class="chl-row' + (d ? " is-done" : "") + '" href="' + lessonHref(ch, l) + '">' +
          '<span class="chl-dot' + (d ? " is-done" : "") + '">' + (d ? ICON.check : "") + "</span>" +
          '<span class="chl-title">' + esc(l.title) + "</span>" +
          '<span class="chl-time">' + l.minutes + " د</span>" +
        "</a>";
      }).join("");
      return '<article class="chapter-card">' +
        '<div class="ch-head">' +
          '<span class="ch-num">' + ch.n + "</span>" +
          '<div class="ch-titles"><h3>' + esc(ch.title) + "</h3>" +
            '<p class="ch-note">' + esc(ch.note) + "</p></div>" +
          '<span class="ch-count">' + total + " دروس</span>" +
        "</div>" +
        '<div class="cp-row"><span>' + done + " من " + total + " دروس مكتملة</span><b>" + pct(done, total) + "%</b></div>" +
        '<div class="progress"><span style="width:' + pct(done, total) + '%"></span></div>' +
        '<div class="chl-list">' + rows + "</div>" +
        '<a class="ch-open" href="' + chapterHref(ch) + '">افتح ' + esc(ch.title) + " " + ICON.arrow + "</a>" +
      "</article>";
    }).join("");
  }

  /* ---------- صفحة الباب: دروسه ---------- */
  function renderChapter() {
    var ch = window.PLATFORM.chapter(param("chapter", "ch1"));
    document.title = ch.title + " · " + window.PLATFORM.subject;
    var done = chapterDone(ch), total = ch.lessons.length;
    var next = ch.lessons.find(function (l) { return !isDone(ch.id, l.id); }) || ch.lessons[total - 1];

    var head = document.getElementById("chapter-head");
    if (head) {
      head.innerHTML = '' +
        '<p class="eyebrow">' + esc(window.PLATFORM.meta().name) + " · " + esc(window.PLATFORM.meta().grade) + "</p>" +
        "<h1>" + esc(ch.title) + "</h1>" +
        '<p class="desc">' + esc(ch.note) + "</p>" +
        '<div class="chips">' +
          '<span class="chip chip-video">' + ICON.video + total + " دروس</span>" +
          '<span class="chip chip-text">' + ICON.text + "شرح مكتوب</span>" +

        "</div>" +
        '<div class="course-progress">' +
          '<div class="cp-row"><span>' + done + " من " + total + " دروس مكتملة</span><b>" + pct(done, total) + "%</b></div>" +
          '<div class="progress"><span style="width:' + pct(done, total) + '%"></span></div>' +
          '<a class="btn btn-primary btn-block" href="' + lessonHref(ch, next) + '">' +
            (done === 0 ? "ابدأ الدرس الأول" : done === total ? "راجع من الدرس الأول" : "كمّل من الدرس " + next.n) +
            " " + ICON.arrow + "</a>" +
        "</div>";
    }
    var crumb = document.getElementById("crumb-now");
    if (crumb) crumb.textContent = ch.title;

    var list = document.getElementById("lesson-list");
    if (!list) return;
    list.innerHTML = ch.lessons.map(function (l) {
      var d = isDone(ch.id, l.id);
      var current = !d && l.id === next.id;
      var state = d ? '<span class="state state-done">' + ICON.check + " مكتمل</span>"
        : current ? '<span class="state state-now">الحالي</span>'
        : '<span class="state state-next">التالي</span>';
      return '<a class="lesson-row' + (d ? " is-done" : "") + (current ? " is-current" : "") + '" href="' + lessonHref(ch, l) + '">' +
        '<span class="lr-num">' + (d ? ICON.check : l.n) + "</span>" +
        '<div class="lr-main">' +
          '<p class="lr-title">' + esc(l.title) + "</p>" +
          '<p class="lr-meta">' + ICON.clock + " " + l.minutes + " دقيقة · فيديو + شرح + ملف + امتحان</p>" +
        "</div>" +
        '<span class="lr-side">' + state + '<span class="lr-go">' + ICON.arrow + "</span></span>" +
      "</a>";
    }).join("");

    var nav = document.getElementById("chapter-nav");
    if (nav) {
      var chs = window.PLATFORM.chapters(), i = chs.indexOf(ch);
      var prev = chs[i - 1], nextCh = chs[i + 1];
      nav.innerHTML = (prev ? '<a class="btn btn-line" href="' + chapterHref(prev) + '">→ ' + esc(prev.title) + "</a>" : "") +
        (nextCh ? '<a class="btn btn-blue" href="' + chapterHref(nextCh) + '">' + esc(nextCh.title) + " ←</a>"
                : '<a class="btn btn-blue" href="index.html">رجوع للأبواب ←</a>');
    }
  }

  /* ---------- شريط "أنا فين" ---------- */
  function renderWhere(loc) {
    var box = document.getElementById("where");
    if (!box) return;
    var all = loc.all;
    var steps = all.map(function (x, i) {
      var cls = isDone(x.chapter.id, x.lesson.id) ? "step-done" : i === loc.index ? "step-now" : "step-todo";
      return '<a class="wstep ' + cls + '" href="' + lessonHref(x.chapter, x.lesson) + '" aria-label="' +
        esc(x.chapter.title + " - " + x.lesson.title) + '">' +
        (isDone(x.chapter.id, x.lesson.id) ? ICON.check : (i + 1)) + "</a>";
    }).join("");
    box.innerHTML = '' +
      '<div class="wb-top">' +
        '<a class="wb-course" href="' + chapterHref(loc.chapter) + '">' + esc(loc.chapter.title) + "</a>" +
        '<span class="wb-count">الدرس ' + loc.lesson.n + " من " + all.length + "</span>" +
      "</div>" +
      '<div class="wb-steps">' + steps + "</div>" +
      '<div class="progress"><span style="width:' + Math.round(((loc.index + 1) / all.length) * 100) + '%"></span></div>';
  }

  /* ---------- صفحة الدرس ---------- */
  function renderLesson() {
    var loc = window.PLATFORM.locate(param("chapter", "ch1"), param("lesson", ""));
    var ch = loc.chapter, l = loc.lesson, all = loc.all;
    document.title = l.title + " · " + ch.title + " | " + window.PLATFORM.subject;

    renderWhere(loc);
    rememberLesson(ch.id, l.id);

    var crumbCh = document.getElementById("crumb-chapter");
    if (crumbCh) { crumbCh.textContent = ch.title; crumbCh.href = chapterHref(ch); }
    var crumbNow = document.getElementById("crumb-now");
    if (crumbNow) crumbNow.textContent = "الدرس " + l.n;

    var head = document.getElementById("lesson-head");
    if (head) {
      head.innerHTML = '' +
        '<p class="eyebrow">' + esc(window.PLATFORM.meta().name) + " · " + esc(ch.title) + " · الدرس " + l.n + " من " + all.length + "</p>" +
        "<h1>" + esc(l.title) + "</h1>" +
        '<p class="desc">' + esc(l.summary) + "</p>" +
        '<div class="chips">' +
          '<span class="chip chip-video">' + ICON.video + l.minutes + " دقيقة</span>" +
          '<span class="chip chip-text">' + ICON.text + "شرح مكتوب</span>" +
          '<span class="chip chip-file">' + ICON.file + "ملف PDF</span>" +

        "</div>";
    }

    var frame = document.getElementById("video-frame");
    if (frame && l.video && l.video.id) {
      frame.innerHTML = '<div class="video-embed"><iframe src="https://www.youtube-nocookie.com/embed/' +
        encodeURIComponent(l.video.id) + '" title="' + esc(l.title) +
        '" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" ' +
        'allowfullscreen loading="lazy" referrerpolicy="strict-origin-when-cross-origin"></iframe></div>';
    } else {
      var play = document.getElementById("play-btn");
      if (play) play.addEventListener("click", function () {
        toast("هنا هيتحط لينك اليوتيوب (غير مدرج) للدرس، وبعدها الفيديو بيشتغل من جوه الصفحة.");
      });
    }
    var fileBtn = document.getElementById("file-btn");
    if (fileBtn) {
      if (l.file && l.file.url) {
        fileBtn.href = l.file.url;
        fileBtn.target = "_blank";
        fileBtn.rel = "noopener";
      } else {
        fileBtn.addEventListener("click", function (e) {
          e.preventDefault();
          toast("هنا هيتحمّل ملف الدرس (PDF) بعد رفعه.");
        });
      }
    }

    var body = document.getElementById("explain-body");
    if (body) body.innerHTML = l.body.map(function (p) {
      if (p.indexOf("[img]") === 0) {
        return '<figure class="les-fig"><img src="' + esc(p.slice(5)) + '" alt="شكل توضيحي" loading="lazy"></figure>';
      }
      return "<p>" + esc(p) + "</p>";
    }).join("");
    var points = document.getElementById("explain-points");
    if (points) points.innerHTML = l.points.map(function (p) { return "<li>" + esc(p) + "</li>"; }).join("");

    var badge = document.getElementById("done-badge");
    if (badge && isDone(ch.id, l.id)) { badge.className = "done-badge show"; badge.innerHTML = ICON.check + " الدرس مكتمل"; }

    if (!loc.__logged) { loc.__logged = true; logEvent("lesson_open", l.id, null, { lesson: l.title }); }
    mountExam(document.getElementById("exam-mount"), loc);

    var nav = document.getElementById("lesson-nav");
    if (nav) {
      var prev = all[loc.index - 1], next = all[loc.index + 1];
      nav.innerHTML = (prev ? '<a class="btn btn-line" href="' + lessonHref(prev.chapter, prev.lesson) + '">→ الدرس السابق</a>' : "") +
        (next ? '<a class="btn btn-blue" href="' + lessonHref(next.chapter, next.lesson) + '">الدرس التالي ←</a>'
              : '<a class="btn btn-blue" href="index.html">رجوع للأبواب ←</a>');
    }
  }

  function paintLastAttempt(loc) {
    var box = document.getElementById("last-attempt");
    if (!box) return;
    var last = Store.last(loc.chapter.id, loc.lesson.id);
    if (!last) { box.textContent = ""; box.classList.remove("show"); paintEssayStatus(loc, box); return; }
    var day;
    try { day = new Date(last.at).toLocaleDateString("ar-EG-u-nu-latn", { day: "numeric", month: "long" }); }
    catch (e) { day = new Date(last.at).toLocaleDateString("ar-EG", { day: "numeric", month: "long" }); }
    box.innerHTML = "آخر محاولة: <b>" + last.score + " من " + last.total + "</b> · " + day;
    box.classList.add("show");
    paintEssayStatus(loc, box);
  }

  /* حالة السؤال المقالي: مستني تصحيح ولا اتصحح (من السيرفر) */
  function paintEssayStatus(loc, box) {
    var host = document.getElementById("essay-status");
    if (!host) {
      host = document.createElement("p");
      host.className = "essay-status";
      host.id = "essay-status";
      host.hidden = true;
      if (box && box.parentNode) box.parentNode.insertBefore(host, box.nextSibling);
    }
    host.hidden = true;
    host.innerHTML = "";
    if (!window.REMOTE || !window.REMOTE.contentReady || !window.REMOTE.essayStatus) return;
    var tok = window.StudentAuth && window.StudentAuth.token && window.StudentAuth.token();
    if (!tok) return;
    window.REMOTE.essayStatus(tok).then(function (rows) {
      var row = (rows || []).filter(function (r) { return r.lesson === loc.lesson.id; })[0];
      if (!row) return;
      if (row.pending) {
        host.innerHTML = (ICON.clock || "") + " سؤال مقالي مستني تصحيح المعلّم · درجتك هتتحدّث لوحدها.";
        host.className = "essay-status pending";
        host.hidden = false;
      } else if (row.graded) {
        host.innerHTML = ICON.check + ' اتصحح · درجتك <b dir="ltr">' + row.score + " / " + row.total + "</b>";
        host.className = "essay-status graded";
        host.hidden = false;
      }
    }).catch(function () {});
  }

  /* ---------- سجل النشاط (بيوصل للسيرفر لو الطالب داخل بكوده) ---------- */
  function logEvent(kind, lessonId, seconds, meta) {
    try {
      if (!window.REMOTE || !window.REMOTE.logActivity || !window.REMOTE.contentReady) return;
      var tok = window.StudentAuth && window.StudentAuth.token && window.StudentAuth.token();
      if (!tok) return;
      window.REMOTE.logActivity(tok, kind, lessonId, seconds, meta).catch(function () {});
    } catch (e) {}
  }

  /* ---------- الامتحان جوّه الدرس ---------- */
  function mountExam(root, loc) {
    if (!root) return;
    var qs = (loc.lesson.questions || []).filter(function (q) {
      if (!q || !q.q) return false;
      if ((q.type || "mcq") === "essay") return true;
      return q.options && q.options.length >= 2;
    });
    var count = qs.length;
    var totalPts = qs.reduce(function (a, q) { return a + Math.max(1, q.points || 1); }, 0);
    if (!count) {
      root.innerHTML = '<div class="panel"><p>مفيش أسئلة للدرس ده لسه. المعلّم بيضيفها من لوحة التحكم.</p></div>';
      return;
    }

    root.innerHTML = '' +
      '<div class="exam-bar"><span id="exam-count">تمت الإجابة على 0 من ' + count + "</span>" +
        '<div class="progress"><span id="exam-bar"></span></div></div>' +
      '<p class="last-attempt" id="last-attempt"></p>' +
      '<div class="result" id="result" aria-live="polite">' +
        '<div class="result-top">' +
          '<div class="score-ring"><div class="inner"><span class="score-num">0/' + totalPts + '</span><span class="score-pct">0%</span></div></div>' +
          '<div class="result-copy"><p class="eyebrow" style="margin-bottom:2px">النتيجة</p>' +
            '<h3 class="result-msg">—</h3>' +
            '<p>الدرجة بتتحفظ في حسابك بكودك، والمعلّم يقدر يشوفها.</p></div>' +
        "</div>" +
        '<div id="essay-pending"></div>' +
        '<div class="review"><h4>مراجعة الإجابات</h4><div class="review-list"></div></div>' +
        '<div class="result-actions"><button class="btn btn-blue" type="button" id="retry-btn">حاول تاني</button>' +
          '<a class="btn btn-line" href="#explain">رجوع للشرح</a></div>' +
      "</div>" +
      '<div class="q-list">' + qs.map(function (q, qi) {
        var t = q.type || "mcq";
        var body;
        if (t === "essay") {
          body = '<p class="q-essay-hint">اكتب إجابتك بأسلوبك · السؤال ده بيتصحح من المعلّم بعد التسليم.</p>' +
            '<textarea class="q-essay" data-qi="' + qi + '" rows="6" maxlength="2000" placeholder="اكتب إجابتك هنا…"></textarea>' +
            '<div class="qz-essay-foot"><span dir="ltr" data-count="' + qi + '">0</span><span>من 2000 حرف</span></div>';
        } else {
          body = '<div class="opts">' + q.options.map(function (o, oi) {
            return '<label class="opt" data-oi="' + oi + '"><input type="radio" name="q' + qi + '" value="' + oi + '">' +
              '<span class="radio" aria-hidden="true"></span><span>' + esc(o) + "</span></label>";
          }).join("") + "</div>";
        }
        return '<section class="q-card' + (t === "essay" ? " is-essay" : t === "tf" ? " is-tf" : "") + '" data-q="' + qi + '">' +
          '<div class="q-head"><span class="q-num">' + (qi + 1) + '</span><p class="q-text">' + esc(q.q) + "</p>" +
            (t === "essay" ? '<span class="qz-type t-essay">مقالي</span>' :
             t === "tf" ? '<span class="qz-type t-tf">صح أو خطأ</span>' : "") +
          "</div>" + body + "</section>";
      }).join("") + "</div>" +
      '<div class="exam-actions"><button class="btn btn-primary btn-block" type="button" id="submit-btn">سلّم الامتحان</button>' +
        '<p class="exam-hint" id="exam-hint"></p></div>';

    var startedAt = Date.now();
    logEvent("exam_start", loc.lesson.id, null, { questions: count });

    var list = root.querySelector(".q-list");
    var bar = root.querySelector("#exam-bar");
    var countEl = root.querySelector("#exam-count");
    var result = root.querySelector("#result");
    var hint = root.querySelector("#exam-hint");

    function answeredNow() {
      var n = list.querySelectorAll("input:checked").length;
      Array.prototype.forEach.call(list.querySelectorAll(".q-essay"), function (t) {
        if ((t.value || "").trim()) n++;
      });
      return n;
    }
    function updateProgress() {
      var n = answeredNow();
      bar.style.width = Math.round((n / count) * 100) + "%";
      countEl.textContent = "تمت الإجابة على " + n + " من " + count;
    }
    list.addEventListener("change", function (e) {
      if (!e.target.matches("input[type=radio]")) return;
      var card = e.target.closest(".q-card");
      card.querySelectorAll(".opt").forEach(function (o) { o.classList.remove("is-checked"); });
      e.target.closest(".opt").classList.add("is-checked");
      card.classList.remove("missing");
      updateProgress();
    });
    list.addEventListener("input", function (e) {
      if (!e.target.classList || !e.target.classList.contains("q-essay")) return;
      var qi = e.target.getAttribute("data-qi");
      var c = list.querySelector('[data-count="' + qi + '"]');
      if (c) c.textContent = e.target.value.length;
      e.target.closest(".q-card").classList.remove("missing");
      updateProgress();
    });

    root.querySelector("#submit-btn").addEventListener("click", function () {
      var answers = [], essays = {}, missing = 0;
      qs.forEach(function (q, qi) {
        var t = q.type || "mcq";
        if (t === "essay") {
          var ta = list.querySelector('.q-essay[data-qi="' + qi + '"]');
          var v = ta ? (ta.value || "").trim() : "";
          answers.push(null);
          if (v) essays[String(qi)] = v;
          else { missing++; list.querySelector('[data-q="' + qi + '"]').classList.add("missing"); }
          return;
        }
        var picked = list.querySelector('input[name="q' + qi + '"]:checked');
        if (!picked) { missing++; list.querySelector('[data-q="' + qi + '"]').classList.add("missing"); }
        answers.push(picked ? Number(picked.value) : null);
      });
      if (missing > 0) {
        hint.textContent = "لسه فاضل " + missing + (missing === 1 ? " سؤال" : " أسئلة") + " من غير إجابة.";
        hint.classList.add("show");
        var fm = list.querySelector(".q-card.missing");
        if (fm) fm.scrollIntoView({ behavior: "smooth", block: "center" });
        return;
      }
      hint.classList.remove("show");

      var score = 0, autoTotal = 0, pending = 0;
      qs.forEach(function (q, qi) {
        var pts = Math.max(1, q.points || 1);
        if ((q.type || "mcq") === "essay") { pending++; return; }
        autoTotal += pts;
        if (answers[qi] === q.correct) score += pts;
      });
      var shownTotal = pending ? autoTotal : totalPts;
      var p = shownTotal ? pct(score, shownTotal) : 0;
      result.querySelector(".score-ring").style.setProperty("--p", p);
      result.querySelector(".score-num").textContent = score + "/" + (shownTotal || totalPts);
      result.querySelector(".score-pct").textContent = p + "%";
      result.querySelector(".result-msg").textContent = pending
        ? "تسليمك وصل · فاضل تصحيح " + (pending === 1 ? "سؤال مقالي." : pending + " أسئلة مقالية.")
        : p === 100 ? "تمام، كل الإجابات صح." :
          p >= 60 ? "كويس، راجع الأسئلة اللي تحت." : "محتاج ترجع للشرح تاني قبل ما تكمل.";
      var pendBox = result.querySelector("#essay-pending");
      if (pendBox) {
        pendBox.innerHTML = pending
          ? '<div class="res-pending"><span class="rp-ic">' + ICON.clock + "</span><div><b>" +
            (pending === 1 ? "سؤال مقالي واحد" : pending + " أسئلة مقالية") + " في انتظار تصحيح المعلّم</b>" +
            "<p>درجتك هتتحدّث بعد التصحيح · الأحياء سهلة… متصعبهاش</p></div></div>"
          : "";
      }
      result.querySelector(".review-list").innerHTML = qs.map(function (q, qi) {
        var t = q.type || "mcq";
        if (t === "essay") {
          var txt = essays[String(qi)] || "";
          return '<div class="review-item essay pending">' +
            '<p class="rq"><span class="rq-num">' + (qi + 1) + "</span>" + esc(q.q) + ' <span class="qz-type t-essay">مقالي</span></p>' +
            '<div class="essay-answer"><span>إجابتك:</span><p>' + esc(txt) + "</p></div>" +
            '<p class="ans essay-wait">' + ICON.clock + " في انتظار تصحيح المعلّم</p></div>";
        }
        var mine = answers[qi], ok = mine === q.correct;
        return '<div class="review-item' + (ok ? "" : " bad") + '">' +
          '<p class="rq">' + (qi + 1) + ". " + esc(q.q) + "</p>" +
          '<p class="ans">إجابتك: <b class="' + (ok ? "tag-ok" : "tag-bad") + '">' + esc(q.options[mine]) + "</b>" +
          (ok ? " ✓" : " ✕<br>الإجابة الصحيحة: <b>" + esc(q.options[q.correct]) + "</b><br>" + esc(q.why)) + "</p></div>";
      }).join("");

      Store.save(loc.chapter.id, loc.lesson.id, score, shownTotal || totalPts, answers);
      /* لو المحتوى جاي من قاعدة البيانات، النتيجة بتتسجل هناك كمان */
      if (window.REMOTE && window.REMOTE.contentReady) {
        var who = window.StudentAuth && window.StudentAuth.current();
        var tok = (window.StudentAuth && window.StudentAuth.token && window.StudentAuth.token()) || (who && who.token) || null;
        if (who) window.REMOTE.saveResult(who.code, loc.lesson.id, score, totalPts, answers, tok, essays).catch(function () {});
      }
      logEvent("exam_submit", loc.lesson.id, (Date.now() - startedAt) / 1000, { score: score, total: shownTotal, pending: pending });
      paintLastAttempt(loc);
      renderWhere(window.PLATFORM.locate(loc.chapter.id, loc.lesson.id));
      var badge = document.getElementById("done-badge");
      if (badge) { badge.className = "done-badge show"; badge.innerHTML = ICON.check + " الدرس مكتمل"; }
      result.classList.add("show");
      result.scrollIntoView({ behavior: "smooth", block: "start" });
    });

    root.querySelector("#retry-btn").addEventListener("click", function () {
      startedAt = Date.now();
      logEvent("exam_start", loc.lesson.id, null, { questions: count, retry: true });
      list.querySelectorAll("input[type=radio]").forEach(function (i) { i.checked = false; });
      list.querySelectorAll(".q-essay").forEach(function (t) { t.value = ""; });
      list.querySelectorAll(".opt").forEach(function (o) { o.classList.remove("is-checked"); });
      list.querySelectorAll(".q-card").forEach(function (x) { x.classList.remove("missing"); });
      result.classList.remove("show");
      updateProgress();
    });

    updateProgress();
    paintLastAttempt(loc);
  }

  /* اسم/كود الطالب + خروج في الهيدر */
  function paintStudentChip() {
    var s = window.StudentAuth && window.StudentAuth.current();
    var nav = document.querySelector(".nav");
    if (!s || !nav) return;
    var out = document.createElement("a");
    out.className = "nav-out";
    out.href = "login.html?out=1";
    out.textContent = "خروج";
    var chip = document.createElement("span");
    chip.className = "nav-user";
    chip.dir = "ltr";
    chip.textContent = s.code;
    nav.appendChild(chip);
    nav.appendChild(out);
  }

  /* ---------- بحث سريع في المنهج ---------- */
  function normAr(s) {
    return String(s || "").toLowerCase()
      .replace(/[أإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه")
      .replace(/[ًٌٍَُِّْـ]/g, "");
  }
  function searchIndex() {
    var out = [];
    window.PLATFORM.chapters().forEach(function (ch) {
      (ch.lessons || []).forEach(function (l) {
        out.push({
          ch: ch, l: l,
          h: normAr([l.title, l.summary, ch.title].concat(l.body || [], l.points || []).join(" "))
        });
      });
    });
    return out;
  }
  function mountSearch() {
    var nav = document.querySelector(".nav");
    if (!nav || document.querySelector(".nav-search")) return;
    var btn = el('<button class="nav-search" type="button" aria-label="بحث في المنهج">' + ICON.search + "<span>بحث</span></button>");
    nav.insertBefore(btn, nav.firstChild);

    var ov = el('<div class="search-overlay" hidden>' +
      '<div class="search-box" role="dialog" aria-label="بحث في المنهج">' +
        '<div class="search-field">' +
          '<span class="sf-icon">' + ICON.search + "</span>" +
          '<input type="text" id="sq" placeholder="دوّر على درس أو كلمة في المنهج…" autocomplete="off">' +
          '<button type="button" class="search-close" aria-label="إغلاق">×</button>' +
        "</div>" +
        '<div class="search-results" id="sres"></div>' +
      "</div></div>");
    document.body.appendChild(ov);

    var input = ov.querySelector("#sq"), res = ov.querySelector("#sres"), idx = null;
    var hint = '<p class="search-hint">اكتب كلمة من عنوان الدرس أو من الشرح.</p>';

    function open() {
      ov.hidden = false;
      document.body.classList.add("no-scroll");
      if (!idx) idx = searchIndex();
      input.value = "";
      res.innerHTML = hint;
      setTimeout(function () { try { input.focus(); } catch (e) {} }, 40);
    }
    function close() { ov.hidden = true; document.body.classList.remove("no-scroll"); }
    function paint(q) {
      var nq = normAr(q).trim();
      if (!nq) { res.innerHTML = hint; return; }
      var hits = idx.filter(function (e) { return e.h.indexOf(nq) > -1; }).slice(0, 12);
      if (!hits.length) { res.innerHTML = '<p class="search-hint">مفيش نتيجة للكلمة دي. جرّب كلمة تانية.</p>'; return; }
      res.innerHTML = hits.map(function (e) {
        return '<a class="search-hit" href="' + lessonHref(e.ch, e.l) + '">' +
          '<b>' + esc(e.l.title) + "</b>" +
          "<span>" + esc(e.ch.title) + " · " + e.l.minutes + " دقيقة</span></a>";
      }).join("");
    }
    btn.addEventListener("click", open);
    ov.querySelector(".search-close").addEventListener("click", close);
    ov.addEventListener("click", function (e) { if (e.target === ov) close(); });
    input.addEventListener("input", function () { paint(input.value); });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && !ov.hidden) close();
      if (!ov.hidden || e.metaKey || e.ctrlKey || e.altKey) return;
      var tag = (e.target.tagName || "").toLowerCase();
      if (tag === "input" || tag === "textarea") return;
      if (e.key === "/") { e.preventDefault(); open(); }
    });
  }

  /* ---------- إعلان المعلّم ---------- */
  function mountAnnouncement() {
    if (!window.REMOTE || !window.REMOTE.announcements) return;
    window.REMOTE.announcements(2).then(function (rows) {
      rows = (rows || []).filter(function (a) { return a && a.body; });
      if (!rows.length) return;
      var seen = {};
      try { seen = JSON.parse(localStorage.getItem("abnh.ann.seen") || "{}"); } catch (e) {}
      var a = rows.filter(function (x) { return !seen[x.id]; })[0];
      if (!a) return;
      var main = document.querySelector("main");
      if (!main) return;
      var bar = el('<div class="announce-bar"><div class="container">' +
        '<span class="ab-tag">إعلان</span>' +
        '<p>' + esc(a.body) + "</p>" +
        '<button type="button" class="ab-x" aria-label="إغلاق">×</button>' +
        "</div></div>");
      main.insertBefore(bar, main.firstChild);
      bar.querySelector(".ab-x").addEventListener("click", function () {
        seen[a.id] = Date.now();
        try { localStorage.setItem("abnh.ann.seen", JSON.stringify(seen)); } catch (e) {}
        bar.remove();
      });
    }).catch(function () {});
  }

  document.addEventListener("DOMContentLoaded", function () {
    var page = document.body.getAttribute("data-page");
    var studentPage = page === "home" || page === "chapter" || page === "lesson";
    if (studentPage && window.StudentAuth && !window.StudentAuth.requireLogin()) return;
    if (studentPage) paintStudentChip();
    function start() {
      if (page === "home") renderHome();
      else if (page === "chapter") renderChapter();
      else if (page === "lesson") renderLesson();
      if (studentPage) { mountSearch(); if (page === "home") mountAnnouncement(); }
    }
    if (window.REMOTE && window.REMOTE.load) window.REMOTE.load().then(start, start);
    else start();
  });
})();

/* علامة إن السكربت الأساسي اشتغل (بيستخدمها guard.js للرجوع التلقائي) */
window.__abnhBooted = true;
