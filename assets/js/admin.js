/* لوحة التحكم — تعديل المحتوى من غير كود */
(function () {
  "use strict";

  var state = null;      // نسخة شغالة من المحتوى
  var editing = null;    // { chapterId, lessonId } أو null
  var qPick = { chapterId: null, lessonId: null };

  function esc(s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function deep(o) { return JSON.parse(JSON.stringify(o)); }
  function uid() {
    /* معرّف من نوع uuid عشان قاعدة البيانات تقبله على طول */
    if (window.crypto && window.crypto.randomUUID) return window.crypto.randomUUID();
    var h = "0123456789abcdef", s = "";
    for (var i = 0; i < 32; i++) s += h[Math.floor(Math.random() * 16)];
    return s.slice(0, 8) + "-" + s.slice(8, 12) + "-4" + s.slice(13, 16) + "-a" + s.slice(17, 20) + "-" + s.slice(20, 32);
  }
  function $(sel, root) { return (root || document).querySelector(sel); }

  /* ---------- تكبير صورة ---------- */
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
    if (!oz || oz.hidden) return;
    if (e.target.closest("#img-zoom img")) { oz.classList.toggle("zoomed"); return; }
    if (e.target.closest("#img-zoom")) zoomClose();
  }, true);
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") zoomClose(); });
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  var toastTimer;
  function toast(msg) {
    var box = $(".toast");
    if (!box) { box = document.createElement("div"); box.className = "toast"; box.setAttribute("role", "status"); document.body.appendChild(box); }
    box.textContent = msg;
    box.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { box.classList.remove("show"); }, 2400);
  }

  /* ---------- قاعدة البيانات ---------- */
  var DB = { pw: "" };
  try { DB.pw = sessionStorage.getItem("abnh.admin.pw") || ""; } catch (e) {}
  function dbOn() { return !!(window.REMOTE && window.REMOTE.reachable && DB.pw); }
  function stamp() { return new Date().toLocaleTimeString("ar-EG-u-nu-latn", { hour: "2-digit", minute: "2-digit" }); }

  function persist(msg) {
    var ok = window.Content.save(state);
    var st = $("#save-state"), dot = $("#save-dot");
    if (st) st.textContent = ok ? "محفوظ " + stamp() : "مقدرناش نحفظ في المتصفح";
    if (dot) { dot.classList.add("pulse"); setTimeout(function () { dot.classList.remove("pulse"); }, 600); }
    if (msg) toast(msg);

    /* الحفظ الحقيقي: على السيرفر، فالتعديل بيوصل لكل الطلاب */
    if (dbOn()) {
      var snapshot = deep(state);
      window.REMOTE.saveContent(DB.pw, snapshot).then(function () {
        if (st) st.textContent = "محفوظ على السيرفر · " + stamp();
      }).catch(function (e) {
        if (st) st.textContent = "مقدرناش نحفظ على السيرفر · اتحفظ في المتصفح بس";
        toast("مشكلة في الحفظ على السيرفر: " + (e && e.message ? e.message : ""));
      });
    }
  }

  function findChapter(id) { return state.chapters.find(function (c) { return c.id === id; }); }
  function findLesson(chId, lId) {
    var ch = findChapter(chId);
    return ch ? (ch.lessons || []).find(function (l) { return l.id === lId; }) : null;
  }
  function reorder(arr, i, dir) {
    var j = i + dir;
    if (j < 0 || j >= arr.length) return false;
    var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    return true;
  }

  /* ---------- الدخول ---------- */
  function boot() {
    var go = function () {
      if (window.Auth.signedIn()) { openPanel(); return; }
      $("#login").hidden = false;
      $("#pw").focus();
    };
    /* نعرف الأول إذا كانت الداتابيز متاحة، عشان الدخول والحفظ يروحوا عليها */
    if (window.REMOTE && window.REMOTE.load) window.REMOTE.load().then(go, go);
    else go();
  }
  function afterLogin(pw) {
    DB.pw = pw;
    try { sessionStorage.setItem("abnh.admin.pw", pw); } catch (e) {}
    /* نفضل مسجّلين على الجهاز ده (وقفل البصمة بيحمي الدخول بعد كده) */
    try { localStorage.setItem("abnh.admin.pw", pw); localStorage.setItem("abnh.admin.local", "1"); } catch (e) {}
    window.Auth.signIn();
    openPanel();
  }

  $("#login-form").addEventListener("submit", function (e) {
    e.preventDefault();
    var pw = $("#pw").value;
    if (window.REMOTE && window.REMOTE.reachable) {
      window.REMOTE.adminLogin(pw).then(function (res) {
        if (res === "locked") {
          $("#login-error").textContent = "محاولات كتير غلط. جرّب تاني بعد ٥ دقايق.";
          $("#pw").select();
          return;
        }
        if (res !== "ok" && res !== true) {
          $("#login-error").textContent = "كلمة السر غلط. جرّب تاني.";
          $("#pw").select();
          return;
        }
        afterLogin(pw);
      }).catch(function () {
        window.Auth.check(pw).then(function (ok) {
          if (!ok) { $("#login-error").textContent = "كلمة السر غلط. جرّب تاني."; $("#pw").select(); return; }
          afterLogin(pw);
        });
      });
      return;
    }
    window.Auth.check(pw).then(function (ok) {
      if (!ok) {
        $("#login-error").textContent = "كلمة السر غلط. جرّب تاني.";
        $("#pw").select();
        return;
      }
      afterLogin(pw);
    });
  });

  function refreshAll() {
    var btn = $("#panel-refresh");
    if (!dbOn()) { toast("محتاج اتصال بالسيرفر عشان تحدّث"); return; }
    if (btn) { btn.disabled = true; btn.textContent = "بنحدّث…"; }
    try { refreshAlertsBadge(); } catch (e) {}
    try { refreshGradeBadge(); } catch (e) {}
    try { loadAnnouncements(); } catch (e) {}
    try { loadExams(); } catch (e) {}
    try { loadAlerts(); } catch (e) {}
    try { loadStudents(true); } catch (e) {}
    try { loadGrading(); } catch (e) {}
    try { initPushCard(); } catch (e) {}
    try { mnRefreshIfOpen(); } catch (e) {}
    try { nwRefreshIfOpen(); } catch (e) {}
    try { loadGroups(); } catch (e) {}
    try { loadSupPending(); loadSupList(); loadSupInvites(); loadSupLog(); } catch (e) {}
    setTimeout(function () {
      if (btn) { btn.disabled = false; btn.textContent = "تحديث الكل"; }
      toast("اتحدّث كله");
    }, 1000);
  }

  function openPanel() {
    $("#login").hidden = true;
    $("#panel").hidden = false;
    try { loadSupPending(); } catch (e) {}
    if (!window.__supTimer) window.__supTimer = setInterval(function () { try { loadSupPending(); } catch (e) {} }, 60000);
    if (window.REMOTE && window.REMOTE.reachable) {
      window.REMOTE.load().then(function (c) {
        if (c) window.Content.save(c);
        paintPanel();
      }, paintPanel);
      return;
    }
    paintPanel();
  }

  function paintPanel() {
    state = deep(window.Content.get());
    var m = state.subject || {};
    $("#meta-name").value = m.name || "";
    $("#meta-grade").value = m.grade || "";
    $("#meta-teacher").value = m.teacher || "";
    $("#admin-sub").textContent = (m.name || "") + " · " + (m.grade || "");
    renderChapters();
    fillPickers();
    renderQuestions();
    renderSchema();
    var st = $("#save-state");
    if (st && dbOn()) st.textContent = "التعديلات بتتحفظ على السيرفر وتظهر للطلاب";
    if (dbOn()) loadAnnouncements();
    if (dbOn()) { try { nwStart(); } catch (e) {} }
    if (dbOn()) refreshGradeBadge();
    if (dbOn() && window.REMOTE.adminNotifications) {
      refreshAlertsBadge();
      if (!window.__alertsTimer) window.__alertsTimer = setInterval(function () { refreshAlertsBadge(); }, 60000);
    }
  }

  $("#logout").addEventListener("click", function () {
    window.Auth.signOut();
    location.reload();
  });

  /* ---------- التابات ---------- */
  $$(".atab").forEach(function (b) {
    b.addEventListener("click", function () {
      var curTab = document.querySelector(".atab.on");
      if (curTab && curTab !== b && curTab.getAttribute("data-tab") === "exams" &&
          !emAskDirty("فيه تعديلات في الامتحان لسه متحفظتش. تسيبها وتغيّر التاب؟")) return;
      $$(".atab").forEach(function (x) { x.classList.remove("on"); });
      b.classList.add("on");
      ["now", "content", "exams", "live", "alerts", "grade", "attend", "answers", "students", "weekly", "data", "settings"].forEach(function (t) {
        $("#tab-" + t).hidden = t !== b.getAttribute("data-tab");
      });
      if (b.getAttribute("data-tab") === "students" && dbOn()) {
        window.REMOTE.getCodeExpiry(DB.pw).then(function (d) { $("#expiry-days").value = d; }).catch(function () {});
        loadStudents(true);
        loadGroups();
      }
      if (b.getAttribute("data-tab") === "exams") loadExams();
      if (b.getAttribute("data-tab") === "live" && window.__liveStart) window.__liveStart();
      else if (window.__liveStop) window.__liveStop();
      if (b.getAttribute("data-tab") === "alerts") loadAlerts();
      if (b.getAttribute("data-tab") === "settings") { try { initSup(); } catch (e) {} }
      if (b.getAttribute("data-tab") === "settings") loadExcStatus();
      if (b.getAttribute("data-tab") === "grade") loadGrading();
      if (b.getAttribute("data-tab") === "attend") atBoot();
      if (b.getAttribute("data-tab") === "answers") mnBoot();
      if (b.getAttribute("data-tab") === "now") nwStart();
      else if (window.__nwStop) window.__nwStop();
      if (b.getAttribute("data-tab") === "weekly") loadWeekly();
      if (b.getAttribute("data-tab") === "content" && dbOn()) {
        loadAnnouncements();
      }
      if (document.body) {
        document.body.classList.toggle("em-editing",
          !!document.querySelector("#exam-editor.em-open") && !$("#tab-exams").hidden);
      }
    });
  });

  /* ---------- المجموعات ---------- */
  function groupsMsg(t, bad) {
    var el = $("#groups-error");
    if (!el) return;
    el.textContent = t || "";
    el.style.color = bad ? "var(--bad)" : "var(--ok)";
  }
  function loadGroups() {
    var box = $("#groups-list");
    if (!box || !dbOn()) return;
    box.innerHTML = '<p class="muted">بنجيب المجموعات…</p>';
    window.REMOTE.adminGroups(DB.pw).then(function (rows) {
      if (!rows || !rows.length) {
        box.innerHTML = '<p class="muted">مفيش مجموعات لسه. اكتب اسم المجموعة تحت واضغط «إضافة المجموعة».</p>';
        return;
      }
      box.innerHTML = rows.map(function (g) {
        return '<div class="grp-row" data-id="' + g.id + '">' +
          '<input type="text" class="grp-name" value="' + esc(g.name) + '" maxlength="40">' +
          '<button type="button" class="btn btn-line btn-sm" data-grp="save">حفظ</button>' +
          '<button type="button" class="btn btn-line btn-sm" data-grp="del">حذف</button>' +
        "</div>";
      }).join("");
    }).catch(function () {
      box.innerHTML = '<p class="form-error">مش عارفين نجيب المجموعات.</p>';
    });
  }
  function bindGroups() {
    var box = $("#groups-list");
    if (box) {
      box.addEventListener("click", function (e) {
        var b = e.target.closest("[data-grp]");
        if (!b) return;
        var row = b.closest(".grp-row");
        var id = row.getAttribute("data-id");
        var name = row.querySelector(".grp-name").value;
        var act = b.getAttribute("data-grp");
        if (act === "del") {
          if (!confirm("تحذف المجموعة دي؟")) return;
          window.REMOTE.adminGroupDelete(DB.pw, id).then(function () { loadGroups(); groupsMsg("اتحذفت.", false); })
            .catch(function () { groupsMsg("مش عارفين نحذف.", true); });
          return;
        }
        window.REMOTE.adminGroupSave(DB.pw, id, name).then(function (r) {
          if (r && r.ok === false) { groupsMsg(r.message || "الاسم مش مقبول.", true); return; }
          loadGroups(); groupsMsg("اتحفظت.", false);
        }).catch(function () { groupsMsg("مش عارفين نحفظ.", true); });
      });
    }
    var add = $("#group-add");
    if (add) {
      add.addEventListener("click", function () {
        var el = $("#group-new");
        var name = (el.value || "").trim();
        if (!name) { groupsMsg("اكتب اسم المجموعة الأول.", true); el.focus(); return; }
        window.REMOTE.adminGroupSave(DB.pw, null, name).then(function (r) {
          if (r && r.ok === false) { groupsMsg(r.message || "الاسم مش مقبول.", true); return; }
          el.value = ""; loadGroups(); groupsMsg("اتضافت.", false);
        }).catch(function () { groupsMsg("مش عارفين نضيف.", true); });
      });
    }
  }

  /* ---------- الأبواب والدروس ---------- */
  function renderChapters() {
    var box = $("#chapters");
    box.innerHTML = state.chapters.map(function (ch, ci) {
      var lessons = ch.lessons || [];
      return '<article class="ch-card" data-ch="' + ch.id + '">' +
        '<div class="ch-top">' +
          '<span class="ch-badge">' + (ci + 1) + "</span>" +
          '<input class="in-title" data-act="ch-title" value="' + esc(ch.title) + '" aria-label="اسم الباب">' +
          '<div class="ch-tools">' +
            '<button type="button" class="ic" data-act="ch-up" title="أعلى">↑</button>' +
            '<button type="button" class="ic" data-act="ch-down" title="لأسفل">↓</button>' +
            '<button type="button" class="ic danger" data-act="ch-del" title="حذف">✕</button>' +
          "</div>" +
        "</div>" +
        '<input class="in-note" data-act="ch-note" value="' + esc(ch.note || "") + '" placeholder="وصف الباب" aria-label="وصف الباب">' +
        '<div class="lesson-rows">' +
          lessons.map(function (l, li) {
            return '<div class="l-row" data-l="' + l.id + '">' +
              '<span class="l-num">' + (li + 1) + "</span>" +
              '<input class="in-lesson" data-act="l-title" value="' + esc(l.title) + '" aria-label="اسم الدرس">' +
              '<span class="l-meta">' + (l.minutes || 0) + " د" +
                (l.video && l.video.id ? ' · <b class="ok">فيديو</b>' : ' · <b class="miss">مفيش فيديو</b>') + "</span>" +
              '<span class="l-tools">' +
                '<button type="button" class="ic" data-act="l-up" title="أعلى">↑</button>' +
                '<button type="button" class="ic" data-act="l-down" title="لأسفل">↓</button>' +
                '<button type="button" class="ic" data-act="l-edit" title="تعديل">تعديل</button>' +
                '<button type="button" class="ic danger" data-act="l-del" title="حذف">✕</button>' +
              "</span>" +
            "</div>";
          }).join("") +
        "</div>" +
        '<button type="button" class="add-lesson" data-act="l-add">+ إضافة درس للباب</button>' +
      "</article>";
    }).join("");
  }

  $("#add-chapter").addEventListener("click", function () {
    var n = state.chapters.length + 1;
    state.chapters.push({ id: uid("ch"), title: "باب جديد " + n, note: "", lessons: [] });
    persist("اتضاف باب جديد");
    renderChapters(); fillPickers();
  });

  $("#chapters").addEventListener("click", function (e) {
    var btn = e.target.closest("[data-act]");
    if (!btn) return;
    var card = e.target.closest(".ch-card");
    var ch = findChapter(card.getAttribute("data-ch"));
    var act = btn.getAttribute("data-act");
    var row = e.target.closest(".l-row");
    var l = row ? (ch.lessons || []).find(function (x) { return x.id === row.getAttribute("data-l"); }) : null;

    if (act === "ch-up" || act === "ch-down") {
      if (reorder(state.chapters, state.chapters.indexOf(ch), act === "ch-up" ? -1 : 1)) { persist(); renderChapters(); fillPickers(); }
    } else if (act === "ch-del") {
      if (confirm("تحذف «" + ch.title + "» وكل دروسه؟")) {
        state.chapters.splice(state.chapters.indexOf(ch), 1);
        persist("اتحذف الباب"); renderChapters(); fillPickers(); renderQuestions();
      }
    } else if (act === "l-add") {
      var lesson = {
        id: uid("l"), title: "درس جديد " + ((ch.lessons || []).length + 1), minutes: 15,
        summary: "", body: [""], points: [""], video: { provider: "youtube", id: "" }, file: { url: "" }, questions: []
      };
      ch.lessons = ch.lessons || [];
      ch.lessons.push(lesson);
      persist("اتضاف درس");
      renderChapters(); fillPickers();
      openLessonEditor(ch.id, lesson.id);
    } else if (act === "l-up" || act === "l-down") {
      if (reorder(ch.lessons, ch.lessons.indexOf(l), act === "l-up" ? -1 : 1)) { persist(); renderChapters(); }
    } else if (act === "l-del") {
      if (confirm("تحذف الدرس ده؟")) {
        ch.lessons.splice(ch.lessons.indexOf(l), 1);
        persist("اتحذف الدرس"); renderChapters(); fillPickers(); renderQuestions();
      }
    } else if (act === "l-edit") {
      openLessonEditor(ch.id, l.id);
    }
  });

  $("#chapters").addEventListener("change", function (e) {
    var input = e.target.closest("[data-act]");
    if (!input) return;
    var ch = findChapter(e.target.closest(".ch-card").getAttribute("data-ch"));
    var act = input.getAttribute("data-act");
    if (act === "ch-title") ch.title = input.value;
    else if (act === "ch-note") ch.note = input.value;
    else if (act === "l-title") {
      var row = e.target.closest(".l-row");
      var l = ch.lessons.find(function (x) { return x.id === row.getAttribute("data-l"); });
      l.title = input.value;
    }
    persist();
  });

  /* ---------- محرّر الدرس ---------- */
  function openLessonEditor(chId, lId) {
    editing = { chapterId: chId, lessonId: lId };
    var l = findLesson(chId, lId);
    var box = $("#chapter-editor");
    box.innerHTML = '<form class="editor" id="lesson-form">' +
      '<div class="editor-head"><h3>تعديل الدرس</h3>' +
        '<button type="button" class="ic" id="close-editor" title="إغلاق">✕</button></div>' +
      '<div class="grid2">' +
        '<label class="field"><span>عنوان الدرس</span><input type="text" name="title" value="' + esc(l.title) + '"></label>' +
        '<label class="field"><span>المدة بالدقايق</span><input type="number" name="minutes" min="1" value="' + esc(l.minutes || 15) + '"></label>' +
      "</div>" +
      '<label class="field"><span>ملخص الدرس (سطر أو سطرين)</span><input type="text" name="summary" value="' + esc(l.summary || "") + '"></label>' +
      '<label class="field"><span>الشرح المكتوب (كل فقرة في سطر)</span><textarea name="body" rows="5">' + esc((l.body || []).join("\n")) + "</textarea></label>" +
      '<div class="les-img-row"><label class="btn btn-line btn-sm q-img-add"><input type="file" accept="image/*" data-act="les-img" hidden>+ صورة في الشرح</label>' +
      '<span class="q-img-hint">الصورة بتظهر للطالب جوه الشرح في مكانها.</span></div>' +
      '<label class="field"><span>النقاط المهمة (كل نقطة في سطر)</span><textarea name="points" rows="4">' + esc((l.points || []).join("\n")) + "</textarea></label>" +
      '<div class="grid2">' +
        '<label class="field"><span>لينك فيديو يوتيوب أو معرّفه</span>' +
          '<input type="text" name="video" dir="ltr" placeholder="https://youtu.be/… أو dQw4w9WgXcQ" value="' + esc((l.video && l.video.id) || "") + '">' +
          '<small>الفيديو يتحط على يوتيوب غير مدرج، والمنصة بتعرضه من غير ما ترفعه.</small></label>' +
        '<label class="field"><span>لينك ملف الدرس (PDF)</span>' +
          '<input type="text" name="file" dir="ltr" placeholder="https://…" value="' + esc((l.file && l.file.url) || "") + '">' +
          '<small>سيبه فاضي لو الملف لسه مش جاهز.</small></label>' +
      "</div>" +
      '<div class="editor-actions">' +
        '<button class="btn btn-primary" type="submit">حفظ الدرس</button>' +
        '<button class="btn btn-line" type="button" id="cancel-editor">إلغاء</button>' +
      "</div></form>";
    box.scrollIntoView({ behavior: "smooth", block: "start" });

    $("#close-editor").addEventListener("click", closeEditor);
    $("#cancel-editor").addEventListener("click", closeEditor);
    $("#lesson-form").addEventListener("submit", function (e) {
      e.preventDefault();
      var f = e.target;
      var vid = parseVideoId(f.video.value);
      l.title = f.title.value.trim() || "درس بدون عنوان";
      l.minutes = Math.max(1, parseInt(f.minutes.value, 10) || 15);
      l.summary = f.summary.value.trim();
      l.body = f.body.value.split("\n").map(function (x) { return x.trim(); }).filter(Boolean);
      l.points = f.points.value.split("\n").map(function (x) { return x.trim(); }).filter(Boolean);
      l.video = { provider: "youtube", id: vid };
      l.file = { url: f.file.value.trim() };
      persist("اتحفظ الدرس");
      closeEditor();
      renderChapters();
    });
  }
  function closeEditor() { editing = null; $("#chapter-editor").innerHTML = ""; }

  function parseVideoId(v) {
    v = (v || "").trim();
    if (!v) return "";
    var m = v.match(/(?:youtu\.be\/|v=|embed\/|shorts\/)([A-Za-z0-9_-]{6,})/);
    if (m) return m[1];
    return /^[A-Za-z0-9_-]{6,}$/.test(v) ? v : "";
  }

  /* ---------- الامتحانات ---------- */
  function fillPickers() {
    var cs = $("#q-chapter"), ls = $("#q-lesson");
    if (!cs) return;
    cs.innerHTML = state.chapters.map(function (c) { return '<option value="' + c.id + '">' + esc(c.title) + "</option>"; }).join("");
    var chId = qPick.chapterId && findChapter(qPick.chapterId) ? qPick.chapterId : state.chapters[0] && state.chapters[0].id;
    qPick.chapterId = chId;
    cs.value = chId;
    var ch = findChapter(chId);
    ls.innerHTML = ((ch && ch.lessons) || []).map(function (l) { return '<option value="' + l.id + '">' + esc(l.title) + "</option>"; }).join("");
    var lId = qPick.lessonId && ch && ch.lessons.some(function (x) { return x.id === qPick.lessonId; }) ? qPick.lessonId : ch && ch.lessons[0] && ch.lessons[0].id;
    qPick.lessonId = lId;
    if (lId) ls.value = lId;
  }
  if ($("#q-chapter")) $("#q-chapter").addEventListener("change", function (e) {
    qPick.chapterId = e.target.value; qPick.lessonId = null; fillPickers(); renderQuestions();
  });
  if ($("#q-lesson")) $("#q-lesson").addEventListener("change", function (e) {
    qPick.lessonId = e.target.value; renderQuestions();
  });

  /* ---------- أنواع الأسئلة ---------- */
  var QTYPES = { mcq: "اختيار من متعدد", tf: "صح أو خطأ", essay: "مقالي" };
  function qType(q) { return (q && q.type) || "mcq"; }
  function blankQ() { return { q: "", image: "", media: {}, why_media: {}, options: ["", "", "", ""], correct: 0, why: "", essay_key: [], type: "mcq", points: 1 }; }
  function setQType(q, t) {
    q.type = t;
    q.points = Math.max(1, q.points || 1);
    if (t === "tf") { q.options = ["صح", "خطأ"]; q.correct = (q.correct === 1 ? 1 : 0); }
    else if (t === "essay") { q.options = []; q.correct = -1; if (!Array.isArray(q.essay_key)) q.essay_key = []; }
    else { q.options = ["", "", "", ""]; q.correct = 0; }
  }
  var MEDIA_KINDS = [["", "بدون"], ["image", "صورة"]];
  /* أي مرفق قديم من نوع مستند أو فيديو بيتشال من السؤال نفسه، مش بيتخفي بس */
  function cleanMedia(q) {
    ["media", "why_media"].forEach(function (k) {
      var m = q[k];
      if (!m || typeof m !== "object") { q[k] = {}; return; }
      if (m.kind && m.kind !== "image") { q[k] = {}; return; }
      if (m.kind === "image" && !m.url) { q[k] = {}; }
    });
    return q;
  }
  function mediaRowHTML(q, key, label, hint) {
    var m = q[key] || {};
    var kind = m.kind === "image" ? "image" : "";
    var url = m.url || "";
    var isImg = kind === "image" && url;
    var field = isImg
      ? '<span class="q-media-thumb" data-f="m-zoom" data-m="' + key + '" title="اضغط للتكبير"><img src="' + esc(url) + '" alt=""></span>' +
        '<label class="btn btn-line btn-sm q-media-pick"><input type="file" accept="image/*" data-f="m-img" data-m="' + key + '" hidden>' +
          "تغيير الصورة</label>" +
        '<button type="button" class="ic danger" data-f="m-clear" data-m="' + key + '" title="شيل الصورة">✕</button>'
      : (kind === "image"
          ? '<label class="btn btn-line btn-sm q-media-pick"><input type="file" accept="image/*" data-f="m-img" data-m="' + key + '" hidden>ارفع صورة من جهازك</label>'
          : "");
    return '<div class="q-media">' +
      '<span class="q-media-lbl">' + label + "</span>" +
      '<select data-f="m-kind" data-m="' + key + '" aria-label="' + label + '">' +
        MEDIA_KINDS.map(function (o) {
          return '<option value="' + o[0] + '"' + (kind === o[0] ? " selected" : "") + ">" + o[1] + "</option>";
        }).join("") +
      "</select>" + field +
      '<span class="q-media-hint">' + hint + "</span></div>";
  }

  function questionCardHTML(q, qi, prefix) {
    var t = qType(q);
    var body;
    if (t === "tf") {
      body = '<p class="q-ans-hint">اضغط على الدايرة جنب الإجابة الصح</p>' +
        '<div class="opts-tf">' + ["صح", "خطأ"].map(function (o, oi) {
        return '<label class="opt-edit tf' + (q.correct === oi ? " correct" : "") + '">' +
          '<input type="radio" name="' + prefix + 'c' + qi + '" value="' + oi + '" data-f="correct"' + (q.correct === oi ? " checked" : "") + '>' +
          '<span class="tf-text">' + o + "</span>" +
          '<span class="opt-tag">' + (q.correct === oi ? "✓ الصح" : "") + "</span></label>";
      }).join("") + "</div>" +
      '<input class="in-why" data-f="why" value="' + esc(q.why || "") + '" placeholder="سبب الإجابة (اختياري · بيظهر للطالب في المراجعة)">';
    } else if (t === "essay") {
      var kpts = Array.isArray(q.essay_key) ? q.essay_key : [];
      body = '<label class="q-model"><span>الإجابة النموذجية · بتظهر لك وقت التصحيح (اختياري)</span>' +
        '<textarea class="in-why" data-f="why" rows="3" placeholder="النقاط اللي لازم تكون في إجابة الطالب">' + esc(q.why || "") + "</textarea></label>" +
        '<label class="q-model q-key"><span>نقاط التصحيح التلقائي · سطر لكل نقطة</span>' +
          '<textarea class="in-key" data-f="essay_key" rows="3" placeholder="مثال:\n٢٠٠٠٠\n٤٠٠٠٠">' + esc(kpts.join("\n")) + "</textarea></label>" +
        '<div class="q-key-acts">' +
          '<button type="button" class="btn btn-line btn-sm" data-f="key-from-why">استخرج النقاط من الإجابة النموذجية</button>' +
          '<span class="q-key-hint">' + (kpts.length ? "التصحيح التلقائي شغال · " + kpts.length + " نقطة" : "من غير نقاط: السؤال بيتصحح يدوي زي الأول") + "</span></div>" +
        '<p class="q-essay-note">الطالب بياخد جزء من الدرجة على كل نقطة يجيبها بمعناها، ودرجته بتظهر له فورًا بعد التسليم. تقدر تعدّل أي درجة من تاب «التصحيح».</p>';
    } else {
      body = '<p class="q-ans-hint">اضغط على الدايرة جنب الإجابة الصح — السؤال اللي من غير إجابة هيفضل في عدّاد فوق</p>' +
        (q.options || []).map(function (o, oi) {
        return '<label class="opt-edit' + (q.correct === oi ? " correct" : "") + '">' +
          '<input type="radio" name="' + prefix + 'c' + qi + '" value="' + oi + '" data-f="correct"' + (q.correct === oi ? " checked" : "") + '>' +
          '<input type="text" data-f="opt" data-i="' + oi + '" value="' + esc(o) + '" placeholder="اختيار ' + (oi + 1) + '">' +
          '<span class="opt-tag">' + (q.correct === oi ? "✓ الصح" : "") + "</span></label>";
      }).join("") +
      '<input class="in-why" data-f="why" value="' + esc(q.why || "") + '" placeholder="سبب الإجابة الصح (اختياري · بيظهر للطالب في المراجعة)">';
    }
    var imgBox = prefix === "ex" ? '<div class="q-img">' +
      (q.image ? '<div class="q-img-thumb"><img src="' + esc(q.image) + '" alt="" data-f="img-zoom" title="اضغط للتكبير"><button type="button" class="ic danger" data-f="img-del" title="حذف الصورة">✕</button></div>' : '') +
      '<div class="q-img-acts">' +
        '<label class="btn btn-line btn-sm q-img-add"><input type="file" accept="image/*" data-f="img-file" hidden>' + (q.image ? "تغيير الصورة" : "+ صورة للسؤال") + "</label>" +
        (q.image ? '<button type="button" class="btn btn-line btn-sm" data-f="img-zoom">تكبير</button>' : "") +
      "</div>" +
      '<span class="q-img-hint">الصورة بتظهر للطالب بعرض الشاشة، ويقدر يضغط عليها تتفتح بحجم كامل.</span></div>' : "";
    var mediaBox = prefix === "ex"
      ? mediaRowHTML(q, "media", "مرفق السؤال", "بيظهر للطالب مع السؤال") +
        mediaRowHTML(q, "why_media", "مرفق الشرح", "بيظهر في المراجعة بعد التسليم")
      : "";
    return '<article class="q-edit t-' + t + '" data-q="' + qi + '">' +
      '<div class="q-edit-head">' +
        '<span class="ch-badge">' + (qi + 1) + "</span>" +
        '<input class="in-q" data-f="q" value="' + esc(q.q) + '" placeholder="نص السؤال">' +
        '<select class="q-type" data-f="type" aria-label="نوع السؤال">' +
          ["mcq", "tf", "essay"].map(function (k) {
            return '<option value="' + k + '"' + (t === k ? " selected" : "") + ">" + QTYPES[k] + "</option>";
          }).join("") +
        "</select>" +
        '<label class="q-pts"><input type="number" min="1" max="20" data-f="points" value="' + Math.max(1, q.points || 1) + '" aria-label="درجة السؤال"><span>درجة</span></label>' +
        '<button type="button" class="ic danger" data-f="del" title="حذف">✕</button>' +
      "</div>" + imgBox + mediaBox + body + "</article>";
  }
  function qFieldApply(q, card, target) {
    var f = target.getAttribute("data-f") || (target.getAttribute("data-act") === "q-correct" ? "correct" : "");
    if (f === "correct") {
      q.correct = Number(target.value);
      var ansSel = card.querySelector("select[data-f='correct']");
      if (ansSel) ansSel.value = String(q.correct);
      $$(".opt-edit", card).forEach(function (row, i) {
        row.classList.toggle("correct", i === q.correct);
        var tag = row.querySelector(".opt-tag");
        if (tag) tag.textContent = i === q.correct ? "✓ الصح" : "";
      });
      return "correct";
    }
    if (f === "essay_key") {
      q.essay_key = String(target.value || "").split(/\n+/).map(function (x) { return x.trim(); }).filter(Boolean);
      return "essay_key";
    }
    if (f === "q") q.q = target.value;
    else if (f === "why") q.why = target.value;
    else if (f === "points") q.points = Math.max(1, Number(target.value) || 1);
    else if (f === "opt") q.options[Number(target.getAttribute("data-i"))] = target.value;
    return f;
  }

  document.addEventListener("change", function (e) {
    var inp = e.target;
    if (!inp || inp.getAttribute("data-act") !== "les-img") return;
    var file = inp.files && inp.files[0];
    var form = inp.closest("form");
    if (!file || !form) return;
    shrinkImage(file, function (dataUrl) {
      if (!dataUrl) { toast("مقدرناش نقرا الصورة"); return; }
      var ta = form.querySelector("textarea[name=body]");
      if (!ta) return;
      ta.value = (ta.value ? ta.value.replace(/\s+$/, "") + "\n" : "") + "[img]" + dataUrl;
      toast("الصورة اتضافت في آخر الشرح — احفظ الدرس");
    });
  });

  function renderQuestions() {
    var box = $("#questions");
    if (!box) return;
    var l = qPick.lessonId ? findLesson(qPick.chapterId, qPick.lessonId) : null;
    if (!l) { box.innerHTML = '<div class="panel"><p>مفيش دروس في الباب ده لسه.</p></div>'; return; }
    l.questions = l.questions || [];
    box.innerHTML = l.questions.map(function (q, qi) { return questionCardHTML(q, qi, "lq"); }).join("") +
      '<button type="button" class="add-lesson" id="add-question">+ إضافة سؤال</button>' +
      '<p class="q-type-hint">تقدر تخلط الأنواع في نفس الامتحان: اختيار من متعدد، صح أو خطأ، وسؤال مقالي بيتصحح بإيدك.</p>';

    if (!box.__bound) {
      box.__bound = true;
      box.addEventListener("change", onQuestionChange);
      box.addEventListener("click", onQuestionClick);
    }
    $("#add-question").addEventListener("click", function () {
      l.questions.push(blankQ());
      persist(); renderQuestions();
    });
    renderOpenPanel();
  }

  /* ---------- الامتحانات الحرة ---------- */
  var EM = { list: [], students: null, editing: null, data: null };
  var MODES = { anyone: "أي حد", code: "بكود", selected: "طلاب معيّنين" };

  /* ---------- حالة حفظ محرّر الامتحان ----------
     زرار «حفظ» ثابت تحت الشاشة + مؤشر «فيه تعديلات متحفظتش» + تحذير قبل الخروج. */
  var EMU = { dirty: false, saving: false, saved: 0, savedTimer: 0 };
  function emPaintState() {
    var bar = $("#em-savebar");
    if (!bar) return;
    bar.classList.remove("idle", "dirty", "ok", "busy", "err");
    var el = $("#em-save-state");
    if (EMU.saving) { bar.classList.add("busy"); if (el) el.textContent = "بنحفظ… استنى شوية"; }
    else if (EMU.dirty) { bar.classList.add("dirty"); if (el) el.textContent = "فيه تعديلات متحفظتش"; }
    else if (EMU.saved) { bar.classList.add("ok"); if (el) el.textContent = "اتحفظ ✓"; }
    else { bar.classList.add("idle"); if (el) el.textContent = "كل حاجة متحفظة"; }
  }
  function emSetDirty(v) {
    EMU.dirty = !!v;
    if (v) { EMU.saved = 0; clearTimeout(EMU.savedTimer); }
    emPaintState();
  }
  function emSetSaving(v) {
    EMU.saving = !!v;
    var a = $("#exam-save"), b = $("#exam-save-sticky");
    if (a) { a.disabled = EMU.saving; a.textContent = EMU.saving ? "بنحفظ…" : "حفظ الامتحان"; }
    if (b) { b.disabled = EMU.saving; b.textContent = EMU.saving ? "بنحفظ…" : "حفظ"; }
    emPaintState();
  }
  function emMarkSaved() {
    EMU.dirty = false;
    EMU.saved = 1;
    emSetSaving(false);
    clearTimeout(EMU.savedTimer);
    EMU.savedTimer = setTimeout(function () {
      if (!EMU.dirty) { EMU.saved = 0; emPaintState(); }
    }, 8000);
  }
  function emSetError(msg) {
    var bar = $("#em-savebar");
    EMU.saved = 0;
    EMU.saving = false;
    if (bar) {
      bar.classList.remove("idle", "dirty", "ok", "busy");
      bar.classList.add("err");
      var el = $("#em-save-state");
      if (el) el.textContent = msg || "مقدرناش نحفظ";
    }
    EMU.dirty = true;
  }
  function emAskDirty(msg) {
    if (!EMU.dirty || EMU.saving) return true;
    return window.confirm(msg || "فيه تعديلات في الامتحان لسه متحفظتش. تحب تسيبها؟");
  }
  /* بيكمّل قيم الحقول اللي الطالب/المدرس لسه بيكتب فيها (من غير ما يدوس بره الخانة) قبل الحفظ */
  function emFlushFields() {
    var box = $("#ex-q-list");
    if (!box || !EM.data || !EM.data.questions) return;
    Array.prototype.forEach.call(box.querySelectorAll(".q-edit"), function (card) {
      var q = EM.data.questions[Number(card.getAttribute("data-q"))];
      if (!q) return;
      Array.prototype.forEach.call(card.querySelectorAll("[data-f]"), function (el) {
        var f = el.getAttribute("data-f");
        if (el.type === "file") return;
        if (f === "type" || f === "m-kind" || f === "m-img" || f === "m-clear" ||
            f === "img-file" || f === "img-del" || f === "img-zoom" || f === "m-zoom") return;
        if (f === "correct" && el.type === "radio" && !el.checked) return;
        try { qFieldApply(q, card, el); } catch (e) {}
      });
    });
  }
  function closeExamEditor() {
    var box = $("#exam-editor");
    if (box) { box.hidden = true; box.innerHTML = ""; box.classList.remove("em-open"); }
    if (document.body) document.body.classList.remove("em-editing");
    EMU.dirty = false; EMU.saving = false; EMU.saved = 0;
    clearTimeout(EMU.savedTimer);
    EM.data = null;
  }
  window.addEventListener("beforeunload", function (e) {
    if (!EMU.dirty || EMU.saving) return;
    e.preventDefault();
    e.returnValue = "فيه تعديلات في الامتحان لسه متحفظتش";
    return e.returnValue;
  });

  function fmtLocal(v) {
    if (!v) return "";
    try {
      var d = new Date(v), p = function (n) { return (n < 10 ? "0" : "") + n; };
      return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + "T" + p(d.getHours()) + ":" + p(d.getMinutes());
    } catch (e) { return ""; }
  }
  function examLink(id) {
    try { return new URL("open.html?e=" + encodeURIComponent(id), location.href).href; }
    catch (e) { return "open.html?e=" + id; }
  }

  /* ---------- لينك الامتحان و QR ---------- */
  var QR = { id: "", token: "", hidden: false, url: "", title: "" };

  function qrBase() {
    try { return new URL("open.html", location.href).href.split("?")[0]; }
    catch (e) { return "open.html"; }
  }

  function openQrModal(id) {
    window.REMOTE.adminExamLink(DB.pw, id).then(function (r) {
      if (!r || !r.ok) { toast("مقدرناش نجيب اللينك"); return; }
      QR.id = id; QR.token = r.token || ""; QR.hidden = !!r.hidden; QR.title = r.title || "";
      QR.url = qrBase() + "?t=" + encodeURIComponent(QR.token);
      renderQrModal();
    }).catch(function () { toast("مقدرناش نجيب اللينك"); });
  }

  function closeQrModal() {
    var m = document.getElementById("qr-modal");
    if (m) m.remove();
  }

  function drawQr() {
    var cv = document.getElementById("qr-canvas");
    if (!cv || !window.qrcode) return;
    var q = window.qrcode(0, "M");
    q.addData(QR.url);
    q.make();
    var n = q.getModuleCount();
    var size = 720, quiet = 4;
    var scale = Math.floor(size / (n + quiet * 2));
    var off = Math.round((size - n * scale) / 2);
    var ctx = cv.getContext("2d");
    cv.width = size; cv.height = size;
    ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = "#0b1c33";
    for (var r = 0; r < n; r++) {
      for (var c = 0; c < n; c++) {
        if (q.isDark(r, c)) ctx.fillRect(off + c * scale, off + r * scale, scale, scale);
      }
    }
  }

  function renderQrModal() {
    closeQrModal();
    var wrap = document.createElement("div");
    wrap.id = "qr-modal";
    wrap.className = "qr-modal";
    wrap.innerHTML =
      '<div class="qr-box" role="dialog" aria-modal="true" aria-label="لينك الامتحان و QR">' +
        '<div class="qr-head"><b>لينك الامتحان و QR</b>' +
          '<button type="button" class="qr-x" id="qr-close" aria-label="إغلاق">×</button></div>' +
        '<p class="qr-title">' + esc(QR.title || "امتحان") + "</p>" +
        (QR.hidden
          ? '<div class="qr-off"><p>الـQR مخفي. اللينك لسه شغال.</p>' +
            '<button type="button" class="btn btn-line btn-sm" id="qr-show">إظهار الـQR</button></div>'
          : '<div class="qr-canvas-wrap"><canvas id="qr-canvas" width="720" height="720"></canvas></div>') +
        '<div class="qr-url" dir="ltr" id="qr-url">' + esc(QR.url) + "</div>" +
        '<div class="qr-actions">' +
          '<button type="button" class="btn btn-primary btn-sm" id="qr-copy">نسخ اللينك</button>' +
          (QR.hidden ? "" :
            '<button type="button" class="btn btn-line btn-sm" id="qr-dl">تحميل الصورة</button>' +
            '<button type="button" class="btn btn-line btn-sm" id="qr-copyimg">نسخ الصورة</button>' +
            '<button type="button" class="btn btn-line btn-sm" id="qr-big">تكبير للعرض</button>' +
            '<button type="button" class="btn btn-line btn-sm" id="qr-hide">إخفاء الـQR</button>') +
          '<button type="button" class="btn btn-line btn-sm danger-line" id="qr-new">لينك جديد</button>' +
        "</div>" +
        '<p class="qr-hint">اللينك بيفتح صفحة الامتحان على طول، والطالب مش محتاج حساب. «لينك جديد» بيلغي اللينك القديم في نفس اللحظة.</p>' +
      "</div>";
    document.body.appendChild(wrap);
    document.getElementById("qr-close").addEventListener("click", closeQrModal);
    wrap.addEventListener("click", function (e) { if (e.target === wrap) closeQrModal(); });
    document.getElementById("qr-copy").addEventListener("click", function () {
      var done = function () { toast("اتنسخ اللينك"); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(QR.url).then(done).catch(done);
      else done();
    });
    var dl = document.getElementById("qr-dl");
    if (dl) dl.addEventListener("click", function () {
      var cv = document.getElementById("qr-canvas");
      if (!cv) return;
      var fname = "qr-" + (QR.title || "exam").replace(/[\\/:*?"<>|]+/g, "-") + ".png";
      cv.toBlob(function (blob) {
        var u = URL.createObjectURL(blob);
        var a = document.createElement("a");
        a.href = u;
        a.setAttribute("download", fname);
        document.body.appendChild(a); a.click();
        setTimeout(function () { URL.revokeObjectURL(u); a.remove(); }, 2500);
        toast("اتنزّلت صورة الـQR");
      }, "image/png");
    });
    var ci = document.getElementById("qr-copyimg");
    if (ci) ci.addEventListener("click", function () {
      var cv = document.getElementById("qr-canvas");
      if (!cv || !navigator.clipboard || !window.ClipboardItem) { toast("الجهاز مش بيدعم نسخ الصورة · نزّلها"); return; }
      cv.toBlob(function (b) {
        navigator.clipboard.write([new ClipboardItem({ "image/png": b })]).then(function () { toast("اتنسخت صورة الـQR"); })
          .catch(function () { toast("مقدرناش ننسخ الصورة · نزّلها"); });
      });
    });
    var big = document.getElementById("qr-big");
    if (big) big.addEventListener("click", function () {
      wrap.classList.toggle("is-big");
      big.textContent = wrap.classList.contains("is-big") ? "تصغير" : "تكبير للعرض";
    });
    var hi = document.getElementById("qr-hide");
    if (hi) hi.addEventListener("click", function () { setQrHidden(true); });
    var sh = document.getElementById("qr-show");
    if (sh) sh.addEventListener("click", function () { setQrHidden(false); });
    document.getElementById("qr-new").addEventListener("click", function () {
      if (!confirm("هتعمل لينك جديد للامتحان ده؟\n\nاللينك القديم والـQR بتاعه هيبقوا مش شغالين فورًا.")) return;
      window.REMOTE.adminExamRelink(DB.pw, QR.id).then(function (r) {
        if (!r || !r.ok) { toast("مقدرناش نعمل لينك جديد"); return; }
        QR.token = r.token; QR.url = qrBase() + "?t=" + encodeURIComponent(r.token);
        renderQrModal();
        toast("لينك جديد · القديم بقى مش شغال");
      }).catch(function () { toast("مقدرناش نعمل لينك جديد"); });
    });
    if (!QR.hidden) drawQr();
  }

  function setQrHidden(h) {
    window.REMOTE.adminExamQr(DB.pw, QR.id, h).then(function (r) {
      QR.hidden = !!(r && r.hidden);
      renderQrModal();
      toast(QR.hidden ? "الـQR اتخفي" : "الـQR ظهر");
    }).catch(function () { toast("مقدرناش نغيّر الإظهار"); });
  }

  /* ---------- الإشعارات ---------- */
  var ALERT_SEEN_KEY = "abnh.alerts.seen";
  function alertsSeen() { try { return Number(localStorage.getItem(ALERT_SEEN_KEY) || 0) || 0; } catch (e) { return 0; } }
  function alertsMarkSeen(ts) { try { localStorage.setItem(ALERT_SEEN_KEY, String(ts || Date.now())); } catch (e) {} }

  function alertLine(x) {
    var who = esc(x.name || "طالب") + (x.group ? " · " + esc(x.group) : "");
    var ex = esc(x.exam || "امتحان");
    if (x.kind === "started") return { ic: "▶", cls: "in", txt: "<b>" + who + "</b> بدأ «" + ex + "»" };
    if (x.kind === "submitted") return { ic: "✓", cls: "ok", txt: "<b>" + who + "</b> سلّم «" + ex + "»" + (x.total ? ' — <b dir="ltr">' + x.score + " / " + x.total + "</b>" : "") };
    if (x.kind === "auto") return { ic: "⏱", cls: "warn", txt: "<b>" + who + "</b> وقته خلص في «" + ex + "» واتسلّم لوحده" + (x.total ? ' — <b dir="ltr">' + x.score + " / " + x.total + "</b>" : "") };
    if (x.kind === "essay") return { ic: "✎", cls: "essay", txt: "إجابة مقالية من <b>" + who + "</b> في «" + ex + "» مستنية درجة" };
    return { ic: "•", cls: "", txt: who };
  }

  function paintAlertsBadge(rows) {
    var badge = $("#alerts-badge");
    if (!badge) return;
    var seen = alertsSeen();
    var n = (rows || []).filter(function (x) { return new Date(x.at).getTime() > seen; }).length;
    badge.textContent = n > 99 ? "99+" : String(n);
    badge.hidden = n === 0;
  }

  function refreshAlertsBadge() {
    if (!dbOn() || !window.REMOTE.adminNotifications) return;
    window.REMOTE.adminNotifications(DB.pw, 60).then(paintAlertsBadge).catch(function () {});
  }

  function loadAlerts() {
    try { initPushCard(); } catch (e) {}
    var box = $("#alerts-list");
    if (!box) return;
    if (!dbOn()) { box.innerHTML = '<p class="muted">الإشعارات بتشتغل بعد ما اللوحة تتصل بالسيرفر.</p>'; return; }
    box.innerHTML = '<p class="muted">بنجيب الإشعارات…</p>';
    window.REMOTE.adminNotifications(DB.pw, 120).then(function (rows) {
      rows = rows || [];
      paintAlertsBadge(rows);
      if (!rows.length) {
        box.innerHTML = '<div class="alerts-empty"><p>مفيش إشعارات لسه.</p><p class="muted">أول ما طالب يبدأ امتحان أو يسلّمه، هتلاقي الإشعار هنا.</p></div>';
        alertsMarkSeen(Date.now());
        return;
      }
      box.innerHTML = '<div class="alerts-list">' + rows.map(function (x) {
        var l = alertLine(x);
        var fresh = new Date(x.at).getTime() > alertsSeen();
        return '<div class="alert-row ' + l.cls + (fresh ? " fresh" : "") + '">' +
          '<span class="al-ic" aria-hidden="true">' + l.ic + "</span>" +
          '<span class="al-txt">' + l.txt + "</span>" +
          '<span class="al-time">' + fmtWhen(x.at) + "</span>" +
          '<button type="button" class="al-del" data-al="del" data-att="' + esc(x.id || "") + '" data-kind="' + esc(x.kind || "") +
            '" data-at="' + esc(x.at || "") + '" title="مسح الإشعار" aria-label="مسح الإشعار">×</button></div>';
      }).join("") + "</div>";
      Array.prototype.forEach.call(box.querySelectorAll('[data-al="del"]'), function (b) {
        b.addEventListener("click", function () {
          if (b.disabled) return;
          b.disabled = true;
          b.classList.add("busy");
          window.REMOTE.adminNotificationDelete(DB.pw, b.getAttribute("data-att"), b.getAttribute("data-kind"), b.getAttribute("data-at"))
            .then(function (r) {
              if (r && r.ok) { loadAlerts(); return; }
              b.disabled = false; b.classList.remove("busy");
            })
            .catch(function () { b.disabled = false; b.classList.remove("busy"); });
        });
      });
      alertsMarkSeen(Date.now());
      setTimeout(function () { paintAlertsBadge(rows); }, 50);
    }).catch(function () { box.innerHTML = '<p class="muted">مقدرناش نجيب الإشعارات.</p>'; });
  }

  if ($("#panel-refresh")) $("#panel-refresh").addEventListener("click", refreshAll);
  if ($("#alerts-refresh")) $("#alerts-refresh").addEventListener("click", loadAlerts);
  if ($("#alerts-clear")) $("#alerts-clear").addEventListener("click", function () {
    if (!window.REMOTE.adminNotificationsClear) return;
    if (!window.confirm("هتمسح كل الإشعارات نهائي؟ مش هترجع تاني.")) return;
    var btn = this;
    btn.disabled = true;
    window.REMOTE.adminNotificationsClear(DB.pw).then(function () {
      btn.disabled = false;
      loadAlerts();
      refreshAlertsBadge();
    }).catch(function () { btn.disabled = false; });
  });

  function loadExams() {
    var box = $("#exam-list");
    if (!box) return;
    if (!dbOn()) { box.innerHTML = '<p class="muted">الامتحانات الحرة بتظهر بعد ما اللوحة تتصل بالسيرفر.</p>'; return; }
    box.innerHTML = '<p class="muted">بنجيب الامتحانات…</p>';
    window.REMOTE.adminExams(DB.pw).then(function (rows) {
      EM.list = rows || [];
      if (!EM.list.length) {
        box.innerHTML = '<div class="em-empty"><p>مفيش امتحانات حرة لسه.</p><p class="muted">اضغط «امتحان جديد» وتكتب الاسم والأسئلة، وتختار مين يفتحه.</p></div>';
        return;
      }
      box.innerHTML = EM.list.map(function (e) {
        var chips = [
          '<span class="em-chip ' + (e.access_mode === "anyone" ? "on" : "") + '">' + (MODES[e.access_mode] || e.access_mode) + "</span>",
          '<span class="em-chip">' + (e.questions === 1 ? "سؤال واحد" : e.questions + " أسئلة") + "</span>",
          '<span class="em-chip">' + window.marksText(e.marks) + "</span>",
          '<span class="em-chip">' + window.durText(e.duration) + "</span>",
          '<span class="em-chip">' + e.attempts + " نتيجة</span>"
        ].join("");
        if (e.opens_at || e.closes_at) chips += '<span class="em-chip">' + (e.opens_at ? "من " + fmtWhen(e.opens_at) : "") + (e.closes_at ? " · لـ " + fmtWhen(e.closes_at) : "") + "</span>";
        if (!e.active) chips += '<span class="em-chip off">مخفي عن الطلبة</span>';
        if (e.test) chips += '<span class="em-chip off">اختبار تجريبي</span>';
        return '<div class="em-row" data-id="' + e.id + '">' +
          '<div class="em-row-main"><b>' + esc(e.title || "امتحان من غير اسم") + "</b>" +
            '<div class="em-chips">' + chips + "</div></div>" +
          '<div class="em-row-actions">' +
            '<button type="button" class="btn btn-line btn-sm" data-em="edit">تعديل</button>' +
            '<button type="button" class="btn btn-line btn-sm" data-em="qr">QR واللينك</button>' +
            '<button type="button" class="btn btn-line btn-sm" data-em="post">الإعلان</button>' +
            '<button type="button" class="btn btn-line btn-sm" data-em="toggle">' + (e.active ? "إخفاء" : "إظهار") + '</button>' +
            '<button type="button" class="btn btn-line btn-sm danger-line" data-em="del">حذف</button>' +
          "</div></div>";
      }).join("");
    }).catch(function () {
      box.innerHTML = '<p class="muted">مقدرناش نجيب الامتحانات دلوقتي.</p>';
    });
  }

  function blankExam() {
    return { id: "", title: autoExamTitle(), note: "", lesson_id: "", access_mode: "anyone", ask_name: true,
      duration: 15, opens_at: "", closes_at: "", show_feedback: true, active: false, max_attempts: 0, random_order: false, questions: [], students: [] };
  }

  var ORD = ["الأول", "التاني", "التالت", "الرابع", "الخامس", "السادس", "السابع", "التامن", "التاسع", "العاشر",
    "الحادي عشر", "التاني عشر"];
  function ordinal(n) { return ORD[n - 1] || ("رقم " + n); }
  function autoExamTitle() { return "الامتحان " + ordinal((EM.list || []).length + 1); }

  function renderExamEditor(d) {
    EM.data = d;
    var box = $("#exam-editor");
    box.hidden = false;
    box.classList.add("em-open");
    if (document.body) document.body.classList.add("em-editing");
    EMU.dirty = false; EMU.saving = false; EMU.saved = 0;
    clearTimeout(EMU.savedTimer);
    var qs = d.questions && d.questions.length ? d.questions : [blankQ()];
    d.questions = qs;
    box.innerHTML = '<div class="em-form">' +
      '<div class="em-form-head"><h4>' + (d.id ? "تعديل امتحان" : "امتحان جديد") + "</h4>" +
        '<button type="button" class="btn btn-line btn-sm" id="exam-cancel">إلغاء</button></div>' +
      '<div class="em-sec"><h5 class="em-sec-h">الأساسيات</h5>' +
      '<label class="field"><span>اسم الامتحان</span><input type="text" id="ex-title" value="' + esc(d.title) + '" placeholder="مثال: الامتحان الأول"><i class="hint">بيتنزّل لوحده بالترتيب (الامتحان الأول، التاني…). غيّره لو عايز اسم تاني.</i></label>' +
      '<label class="field"><span>وصف قصير للطالب</span><input type="text" id="ex-note" value="' + esc(d.note) + '" placeholder="اختياري"><i class="hint">سطر بيظهر للطالب تحت اسم الامتحان. سيبها فاضية لو مش عايزه.</i></label>' +
      "</div>" +
      '<div class="em-sec"><h5 class="em-sec-h">الوقت والوصول</h5>' +
      '<div class="em-grid">' +
        '<label class="field"><span>المدة بالدقايق</span><input type="number" id="ex-duration" min="1" max="180" value="' + (d.duration || 15) + '"><i class="hint" id="ex-duration-hint"></i><i class="hint">الافتراضي 15 دقيقة · من 1 لـ 180.</i></label>' +
        '<label class="field"><span>يفتح من</span><input type="datetime-local" id="ex-opens" value="' + fmtLocal(d.opens_at) + '"><i class="hint">فاضية = مفتوح على طول.</i></label>' +
        '<label class="field"><span>يقفل في</span><input type="datetime-local" id="ex-closes" value="' + fmtLocal(d.closes_at) + '"><i class="hint">فاضية = بيدك بس.</i></label>' +
      "</div>" +
      '<label class="field"><span>مين يفتحه</span><select id="ex-mode">' +
        '<option value="anyone"' + (d.access_mode === "anyone" ? " selected" : "") + ">أي حد · من غير كود</option>" +
        '<option value="code"' + (d.access_mode === "code" ? " selected" : "") + ">أي طالب بكوده</option>" +
        '<option value="selected"' + (d.access_mode === "selected" ? " selected" : "") + ">طلاب معيّنين بس</option>" +
      '</select><i class="hint">«من غير كود» = أي طالب عنده اللينك يدخل باسمه ومجموعته.</i></label>' +
      "</div>" +
      '<div class="em-sec"><h5 class="em-sec-h">الطالب والنتايج</h5>' +
      '<label class="field"><span>عدد المحاولات المسموحة</span><select id="ex-max">' +
        [["0", "من غير حد · الطالب يعيد براحته"], ["1", "مرة واحدة بس"], ["2", "مرتين"], ["3", "3 مرات"],
         ["5", "5 مرات"], ["10", "10 مرات"]].map(function (o) {
          return '<option value="' + o[0] + '"' + (Number(d.max_attempts || 0) === Number(o[0]) ? " selected" : "") + ">" + o[1] + "</option>";
        }).join("") +
      '</select><i class="hint">الافتراضي مرة واحدة · بتتحسب المحاولات اللي الطالب سلّمها بس.</i></label>' +
      '<div id="ex-students" class="em-students"' + (d.access_mode === "selected" ? "" : " hidden") + ">" +
        '<div class="em-students-head"><span>اختار الطلاب</span><span class="cnt" id="ex-students-count" dir="ltr">' + (d.students || []).length + "</span></div>" +
        '<input type="text" id="ex-student-search" placeholder="دوّر بالكود أو الاسم">' +
        '<div id="ex-student-list" class="em-student-list"></div>' +
      "</div>" +
        '<label class="em-check"><input type="checkbox" id="ex-feedback"' + (d.show_feedback ? " checked" : "") + '><span>يورّي الإجابة الصح بعد التسليم</span></label>' +
        '<label class="em-check"><input type="checkbox" id="ex-random"' + (d.random_order ? " checked" : "") + '><span>ترتيب الأسئلة عشوائي لكل طالب</span></label>' +
        '<p class="em-hint">كل طالب بيشوف الأسئلة بترتيب مختلف عن اللي جنبه، والتصحيح بيمشي على ترتيب كل طالب لوحده.</p>' +
      "</div>" +
      '<div class="em-sec"><h5 class="em-sec-h">النشر</h5>' +
        '<label class="em-check"><input type="checkbox" id="ex-active"' + (d.active ? " checked" : "") + '><span>الامتحان ظاهر للطلبة</span></label>' +
        '<label class="em-check"><input type="checkbox" id="ex-test"' + (d.test ? " checked" : "") + '><span>امتحان تجريبي (مايتحسبش في النتايج)</span></label>' +
        '<p class="em-hint">الامتحان التجريبي بيتجرب بيه الطلبة، ونتايجه بتتسجل في تقريره بس ومش بتنزل في «كل النتايج».</p>' +
        '<p class="em-hint">الامتحان الجديد بيبدأ مخفي. علّم الخانة دي لما تخلص أسئلته وتكون جاهز ينزل للطلبة.</p>' +
      "</div>" +

      '<div class="em-questions"><div class="em-q-head"><h5>الأسئلة</h5><span class="cnt" id="ex-q-count" dir="ltr">' + qs.length + "</span>" +
        '<span class="cnt" id="ex-q-marks" dir="ltr"></span></div>' +
        '<div id="ex-q-list"></div>' +
        '<button type="button" class="add-lesson" id="ex-add-q">+ إضافة سؤال</button>' +
        '<button type="button" class="btn btn-line btn-block" id="ex-import" style="margin-top:8px">استيراد أسئلة من PDF أو نص</button>' +
        '<div class="ex-bank-wrap"><button type="button" class="btn btn-line btn-sm" id="ex-bank-open">من بنك الأسئلة</button>' +
          '<button type="button" class="btn btn-line btn-sm" id="ex-bank-put">احفظ أسئلة الامتحان في البنك</button></div>' +
        '<div id="ex-bank" class="ex-bank" hidden></div>' +
      "</div>" +
      '<div class="em-actions"><button type="button" class="btn btn-primary btn-block" id="exam-save">حفظ الامتحان</button>' +
      '<div class="em-pdf"><button type="button" class="btn btn-line btn-sm" id="exam-pdf">إصدار PDF</button>' +
        '<button type="button" class="btn btn-line btn-sm" id="exam-pdf-key">PDF بمفتاح التصحيح</button></div>' +
      '<button type="button" class="btn btn-line btn-block" id="exam-try" style="margin-top:8px">تجربة</button>' +
        '<p class="em-hint" id="exam-hint"></p></div>' +
      (d.id ? '<div class="em-analysis" id="exam-analysis"><p class="muted">بنجهّز التحليل…</p></div>' : "") +
      (d.id ? '<div class="em-report" id="exam-report"><p class="muted">بنجهّز التقرير…</p></div>' : "") +
      '<div class="em-savebar idle" id="em-savebar" role="group" aria-label="حفظ الامتحان">' +
        '<span class="em-state" id="em-save-state">كل حاجة متحفظة</span>' +
        '<button type="button" class="btn btn-primary" id="exam-save-sticky">حفظ</button>' +
      "</div>" +
    "</div>";

    renderExamQuestions();
    paintStudentPicker();
    paintDurationHint();
    emPaintState();
    $("#ex-duration").addEventListener("input", paintDurationHint);
    var stickySave = $("#exam-save-sticky");
    if (stickySave) stickySave.addEventListener("click", function () { saveExam(); });
    box.oninput = function (e) {
      if (!e.target || e.target.closest("#em-savebar")) return;
      if (e.target.id === "ex-student-search" || e.target.closest(".ex-bank")) return;
      emSetDirty(true);
    };
    box.onchange = function (e) {
      if (!e.target || e.target.closest("#em-savebar")) return;
      if (e.target.id === "ex-student-search" || e.target.closest(".ex-bank")) return;
      emSetDirty(true);
    };
    $("#exam-cancel").addEventListener("click", function () {
      if (!emAskDirty("فيه تعديلات في الامتحان لسه متحفظتش. تقفل المحرر وتسيبها؟")) return;
      closeExamEditor();
    });
    if ($("#ex-test")) $("#ex-test").addEventListener("change", function (e) {
      if (!EM.data || !EM.data.id) return;
      window.REMOTE.adminExamSetTest(DB.pw, EM.data.id, e.target.checked).then(function () {
        toast(e.target.checked ? "الامتحان بقى تجريبي · نتايجه مش بتتحسب" : "الامتحان بقى عادي");
        loadExams();
      }).catch(function () { toast("مقدرناش نحفظ"); });
    });
    if ($("#exam-pdf")) $("#exam-pdf").addEventListener("click", function () { printExam(false); });
    if ($("#exam-pdf-key")) $("#exam-pdf-key").addEventListener("click", function () { printExam(true); });
    $("#ex-mode").addEventListener("change", function (e) {
      var on = e.target.value === "selected";
      $("#ex-students").hidden = !on;
      if (on) paintStudentPicker();
    });
    var impB = $("#ex-import");
    if (impB) impB.addEventListener("click", function () {
      if (!window.PDFIMP) { toast("الاستيراد مش محمّل، حدّث الصفحة"); return; }
      window.PDFIMP.open(function (list) {
        if (!list || !list.length) return;
        EM.data.questions = (EM.data.questions || []).concat(list.map(function (q) {
          return { q: q.q, image: "", media: {}, why_media: {}, options: q.options, correct: q.correct,
            why: "", type: "mcq", points: 1 };
        }));
        renderExamQuestions();
        toast("اتضافت " + list.length + " سؤال · راجعهم واحفظ");
      });
    });
    $("#ex-add-q").addEventListener("click", function () {
      EM.data.questions.push(blankQ());
      renderExamQuestions();
    });
    var bankOpen = $("#ex-bank-open");
    if (bankOpen) bankOpen.addEventListener("click", function () { toggleBank(); });
    var bankPut = $("#ex-bank-put");
    if (bankPut) bankPut.addEventListener("click", function () { saveExamToBank(); });
    $("#exam-save").addEventListener("click", function () { saveExam(); });
    var tryBtn = $("#exam-try");
    if (tryBtn) tryBtn.addEventListener("click", function () {
      var p = saveExam({ keepOpen: true });
      if (!p) { toast("مش عارف أحفظ الامتحان"); return; }
      p.then(function (saved) {
        if (!saved || !saved.ok) { toast("مش عارف أحفظ الامتحان قبل التجربة"); return; }
        var id = saved.id || (EM.data && EM.data.id);
        if (!id) { toast("مش عارف أفتح التجربة"); return; }
        openPreview(id);
      });
    });
    function openPreview(id) {
      fetch(window.SUPABASE.url + "/rest/v1/rpc/admin_session_create", {
        method: "POST",
        headers: { apikey: window.SUPABASE.key, Authorization: "Bearer " + window.SUPABASE.key, "Content-Type": "application/json" },
        body: JSON.stringify({ p_password: DB.pw })
      }).then(function (r) { return r.json(); }).then(function (d) {
        if (!d || !d.ok) { toast("مش عارف أفتح التجربة، جرّب تاني"); return; }
        try { sessionStorage.setItem("abnh.assistant.tok", d.token); } catch (e) {}
        window.open("open.html?e=" + id + "&pv=" + d.token, "_blank");
      }).catch(function () { toast("مش عارف أفتح التجربة، جرّب تاني"); });
    }
    if (d.id) { loadExamAnalysis(d.id); loadExamReport(d.id); }
    box.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function paintDurationHint() {
    var el = $("#ex-duration"), h = $("#ex-duration-hint");
    if (!el || !h) return;
    var v = Number(el.value) || 0;
    h.textContent = v ? "= " + window.durText(v) : "";
  }

  function shrinkImage(file, cb) {
    var fr = new FileReader();
    fr.onload = function () {
      var im = new Image();
      im.onload = function () {
        var maxW = 900, w = im.width, h = im.height;
        if (w > maxW) { h = Math.round(h * maxW / w); w = maxW; }
        var c = document.createElement("canvas");
        c.width = w; c.height = h;
        c.getContext("2d").drawImage(im, 0, 0, w, h);
        var out = "";
        try { out = c.toDataURL("image/webp", 0.82); } catch (err) { out = ""; }
        if (!out || out.indexOf("data:image/webp") !== 0) out = c.toDataURL("image/jpeg", 0.82);
        cb(out);
      };
      im.onerror = function () { cb(""); };
      im.src = fr.result;
    };
    fr.onerror = function () { cb(""); };
    fr.readAsDataURL(file);
  }

  function paintMissing() {
    var el = $("#ex-q-missing");
    if (!el || !EM.data) return;
    var qs = EM.data.questions || [];
    var miss = qs.filter(function (q) { return (q.type || "mcq") !== "essay" && !(q.correct >= 0); }).length;
    el.className = "q-missing" + (miss ? "" : " ok");
    el.textContent = miss
      ? "فاضل " + miss + " سؤال من غير إجابة صح — اضغط الدايرة جنب الاختيار الصح في كل سؤال"
      : "كل الأسئلة ليها إجابة صح ✓";
  }

  function renderExamQuestions() {
    var box = $("#ex-q-list");
    if (!box) return;
    var qs = EM.data.questions;
    qs.forEach(cleanMedia);
    box.innerHTML = '<div class="q-missing" id="ex-q-missing"></div>' +
      qs.map(function (q, qi) { return questionCardHTML(q, qi, "ex"); }).join("") +
      '<p class="q-type-hint">كل سؤال تختار نوعه: اختيار من متعدد، صح أو خطأ، أو مقالي. المقالي بيتصحح من تاب «التصحيح».</p>';
    $("#ex-q-count").textContent = qs.length;
    var mk = $("#ex-q-marks");
    if (mk) {
      var totalMarks = qs.reduce(function (t, q) { return t + Math.max(1, q.points || 1); }, 0);
      mk.textContent = totalMarks + " درجة";
    }
    paintMissing();
    box.onchange = function (e) {
      var card = e.target.closest(".q-edit");
      if (!card) return;
      var q = EM.data.questions[Number(card.getAttribute("data-q"))];
      if (!q) return;
      if (e.target.getAttribute("data-f") === "img-file") {
        var file = e.target.files && e.target.files[0];
        if (file) shrinkImage(file, function (dataUrl) {
          if (!dataUrl) { toast("مقدرناش نقرا الصورة"); return; }
          q.image = dataUrl; renderExamQuestions();
        });
        return;
      }
      if (e.target.getAttribute("data-f") === "type") { setQType(q, e.target.value); renderExamQuestions(); return; }
      if (e.target.getAttribute("data-f") === "m-img") {
        var mfile = e.target.files && e.target.files[0];
        var mkey = e.target.getAttribute("data-m");
        if (mfile && mkey) {
          shrinkImage(mfile, function (dataUrl) {
            if (!dataUrl) { toast("مقدرناش نقرا الصورة"); return; }
            q[mkey] = { kind: "image", url: dataUrl, name: "" };
            renderExamQuestions();
          });
        }
        return;
      }
      if (e.target.getAttribute("data-f") === "m-clear") {
        q[e.target.getAttribute("data-m")] = {};
        renderExamQuestions();
        return;
      }
      if (e.target.getAttribute("data-f") === "m-kind") {
        var row = e.target.closest(".q-media");
        var key = e.target.getAttribute("data-m");
        if (row && key) {
          var kindV = row.querySelector('[data-f="m-kind"]').value;
          if (kindV !== "image") { q[key] = {}; renderExamQuestions(); return; }
          if (!(q[key] && q[key].url)) { q[key] = {}; renderExamQuestions(); return; }
        }
        return;
      }
      qFieldApply(q, card, e.target);
      paintMissing();
    };
    box.onclick = function (e) {
      var kf = e.target.closest("[data-f='key-from-why']");
      if (kf) {
        var cardK = kf.closest(".q-edit");
        var qK = cardK ? EM.data.questions[Number(cardK.getAttribute("data-q"))] : null;
        if (!qK) return;
        var whyEl = cardK.querySelector("[data-f='why']");
        var src = ((whyEl && whyEl.value) || qK.why || "").trim();
        var parts = src.split(/[\n.،؛]+/).map(function (x) { return x.trim(); }).filter(function (x) { return x.length > 1; });
        if (!parts.length) { toast("اكتب الإجابة النموذجية الأول أو اكتب النقاط بإيدك"); return; }
        qK.why = src;
        qK.essay_key = parts;
        renderExamQuestions();
        toast("استخرجنا " + parts.length + " نقطة — شيل اللي مش لازم");
        return;
      }
      var zm = e.target.closest("[data-f='img-zoom']");
      if (zm) {
        var cardZ = e.target.closest(".q-edit");
        var qZ = cardZ ? EM.data.questions[Number(cardZ.getAttribute("data-q"))] : null;
        if (qZ && qZ.image) zoomPic(qZ.image);
        return;
      }
      var mz = e.target.closest("[data-f='m-zoom']");
      if (mz) {
        var cardM = e.target.closest(".q-edit");
        var qM = cardM ? EM.data.questions[Number(cardM.getAttribute("data-q"))] : null;
        var kM = mz.getAttribute("data-m");
        if (qM && kM && qM[kM] && qM[kM].url) zoomPic(qM[kM].url);
        return;
      }
      var del = e.target.closest("[data-f='img-del']");
      if (del) {
        var cardD = e.target.closest(".q-edit");
        var qD = EM.data.questions[Number(cardD.getAttribute("data-q"))];
        if (qD && confirm("تحذف صورة السؤال؟")) { qD.image = ""; renderExamQuestions(); }
        return;
      }
      var b = e.target.closest("[data-f='del']");
      if (!b) return;
      var card = e.target.closest(".q-edit");
      var qi = Number(card.getAttribute("data-q"));
      if (!confirm("تحذف السؤال ده؟")) return;
      EM.data.questions.splice(qi, 1);
      renderExamQuestions();
    };
  }

  function paintStudentPicker() {
    var box = $("#ex-student-list");
    if (!box || !EM.data) return;
    var chosen = EM.data.students || [];
    var term = ($("#ex-student-search") && $("#ex-student-search").value || "").trim().toUpperCase();
    if (!EM.students) {
      box.innerHTML = '<p class="muted">بنجيب الطلاب…</p>';
      window.REMOTE.adminStudentsBrief(DB.pw).then(function (rows) {
        EM.students = rows || [];
        paintStudentPicker();
      }).catch(function () { box.innerHTML = '<p class="muted">مقدرناش نجيب الطلاب.</p>'; });
      return;
    }
    var list = EM.students.filter(function (s) {
      if (!term) return true;
      return (s.code || "").toUpperCase().indexOf(term) >= 0 || (s.name || "").indexOf(term) >= 0;
    }).slice(0, 60);
    if (!list.length) { box.innerHTML = '<p class="muted">مفيش طالب بالبحث ده.</p>'; return; }
    box.innerHTML = list.map(function (s) {
      var on = chosen.indexOf(s.id) >= 0;
      return '<label class="em-stu"><input type="checkbox" value="' + s.id + '"' + (on ? " checked" : "") + ">" +
        '<span class="em-stu-code" dir="ltr">' + esc(s.code) + "</span>" +
        "<span>" + esc(s.name || "من غير اسم") + "</span></label>";
    }).join("");
    box.onchange = function (e) {
      var id = e.target.value;
      var arr = EM.data.students || [];
      if (e.target.checked) { if (arr.indexOf(id) < 0) arr.push(id); }
      else arr = arr.filter(function (x) { return x !== id; });
      EM.data.students = arr;
      var c = $("#ex-students-count");
      if (c) c.textContent = arr.length;
    };
    var search = $("#ex-student-search");
    if (search && !search.dataset.wired) {
      search.dataset.wired = "1";
      search.addEventListener("input", function () { paintStudentPicker(); });
    }
  }

  function saveExam(opts) {
    var keep = !!(opts && opts.keepOpen);
    var d = EM.data;
    if (!d) return Promise.resolve(null);
    var hint = $("#exam-hint");
    emFlushFields();
    var title = ($("#ex-title").value || "").trim();
    if (!title) title = autoExamTitle();
    var qs = (d.questions || []).filter(function (q) {
      if (!(q.q || "").trim()) return false;
      var t = qType(q);
      if (t === "essay" || t === "tf") return true;
      return (q.options || []).filter(function (o) { return (o || "").trim(); }).length >= 2;
    }).map(function (q) {
      var t = qType(q);
      return {
        q: q.q, image: q.image || "", type: t, points: Math.max(1, q.points || 1),
        options: t === "essay" ? [] : (t === "tf" ? ["صح", "خطأ"] : q.options),
        correct: t === "essay" ? -1 : (t === "tf" ? (q.correct === 1 ? 1 : 0) : Number(q.correct) || 0),
        why: q.why || "",
        essay_key: t === "essay" ? (q.essay_key || []).map(function (x) { return String(x || "").trim(); }).filter(Boolean) : [],
        media: q.media || {}, why_media: q.why_media || {}
      };
    });
    if (!qs.length) {
      hint.textContent = "لازم سؤال واحد على الأقل.";
      hint.classList.add("show");
      emSetError("لازم سؤال واحد على الأقل — اكتب السؤال واختيارين على الأقل");
      return Promise.resolve(null);
    }
    var payload = {
      id: d.id || "", title: title, note: ($("#ex-note").value || "").trim(),
      lesson_id: "",
      access_mode: $("#ex-mode").value,
      ask_name: true,
      duration: Number($("#ex-duration").value) || 15,
      opens_at: $("#ex-opens").value || "", closes_at: $("#ex-closes").value || "",
      show_feedback: $("#ex-feedback").checked, active: $("#ex-active").checked,
      max_attempts: Number(($("#ex-max") || {}).value || 0) || 0,
      random_order: !!($("#ex-random") || {}).checked,
      position: d.position || 0,
      students: $("#ex-mode").value === "selected" ? (d.students || []) : [],
      questions: qs
    };
    if (!dbOn()) {
      hint.textContent = "محتاج اتصال بالسيرفر عشان يتحفظ."; hint.classList.add("show");
      emSetError("محتاج اتصال بالسيرفر عشان يتحفظ");
      return Promise.resolve(null);
    }
    if (EMU.saving) return Promise.resolve(null);
    hint.classList.remove("show");
    emSetSaving(true);
    return window.REMOTE.adminExamSave(DB.pw, payload).then(function (r) {
      if (!r || !r.ok) {
        hint.textContent = "مقدرناش نحفظ. جرّب تاني."; hint.classList.add("show");
        emSetError("مقدرناش نحفظ. جرّب تاني");
        return null;
      }
      if (r.blocked === "no_key") {
        hint.textContent = "اتحفظ، بس الامتحان فضل مخفي: فيه أسئلة من غير إجابة صح (" +
          (r.missing || []).map(function (n) { return "س " + n; }).join("، ") + "). علّم الإجابة الصح لكل سؤال وبعدها اظهره.";
        hint.classList.add("show");
        toast("فيه أسئلة من غير إجابة صح — الامتحان فضل مخفي");
        if (EM.data) EM.data.id = r.id;
        emMarkSaved();
        loadExams();
        return r;
      }
      toast("اتحفظ الامتحان");
      if (EM.data) EM.data.id = r.id;
      /* امتحان جديد: خانة «تجريبي» ملهاش زرار لوحدها قبل أول حفظ، فبنحفظها بعد الحفظ */
      if (!d.id && $("#ex-test") && $("#ex-test").checked && window.REMOTE.adminExamSetTest) {
        window.REMOTE.adminExamSetTest(DB.pw, r.id, true).catch(function () {});
      }
      emMarkSaved();
      if (!keep) {
        /* بنسيب المحرر لحظة عشان يبان «اتحفظ ✓» في الشريط، وبعدها يقفل زي الأول */
        setTimeout(function () {
          if (EMU.dirty) return;
          closeExamEditor();
          loadExams();
        }, 900);
      } else {
        loadExams();
      }
      return r;
    }).catch(function () {
      hint.textContent = "مقدرناش نحفظ. جرّب تاني."; hint.classList.add("show");
      emSetError("مقدرناش نحفظ. جرّب تاني");
      return null;
    });
  }

  /* ---------- تحليل الأسئلة + اللي ما دخلوش + تصدير Excel ---------- */
  var AN = { data: null, id: "" };
  function loadExamAnalysis(id) {
    var box = $("#exam-analysis");
    if (!box) return;
    AN.id = id;
    window.REMOTE.adminExamAnalysis(DB.pw, id).then(function (r) {
      if (!r || !r.ok) { box.innerHTML = ""; return; }
      AN.data = r;
      var qs = r.questions || [];
      var notIn = r.not_entered || [];
      var stats = '<div class="rp-stats">' +
        '<div class="rp-stat"><b dir="ltr">' + (r.attempts || 0) + '</b><span>دخلوا</span></div>' +
        '<div class="rp-stat ok"><b dir="ltr">' + (r.submitted || 0) + '</b><span>سلّموا</span></div>' +
        '<div class="rp-stat gold"><b dir="ltr">' + (r.submitted ? r.avg + " / " + (r.total_marks || 0) : "—") + '</b><span>متوسط الدرجة</span></div>' +
        '<div class="rp-stat bad"><b dir="ltr">' + (notIn.length || (r.access_mode === "anyone" ? "—" : 0)) + '</b><span>ما دخلوش</span></div>' +
        '</div>';
      var rows = qs.map(function (q) {
        var n = q.position;
        if (q.type === "essay") {
          return '<div class="an-q"><div class="an-q-head"><span class="an-n">س ' + n + '</span>' +
            '<p class="an-qtext">' + esc((q.q || "").slice(0, 110)) + '</p><span class="qz-type t-essay">مقالي</span></div>' +
            '<p class="an-note">اتجاوب عليه: <b dir="ltr">' + (q.answered || 0) + '</b> · بيتصحح يدوي</p></div>';
        }
        var ans = q.answered || 0;
        var pctOk = ans ? Math.round((q.right || 0) * 100 / ans) : 0;
        var cls = ans === 0 ? "na" : pctOk >= 70 ? "good" : pctOk >= 40 ? "mid" : "bad";
        var dist = q.dist || {};
        var chips = (q.options || []).map(function (o, oi) {
          var c = dist[String(oi)] || 0;
          return '<span class="an-chip' + (oi === q.correct ? " on" : "") + '">' + esc((o || "").slice(0, 24)) +
            ' <b dir="ltr">' + c + '</b></span>';
        }).join("");
        return '<div class="an-q"><div class="an-q-head"><span class="an-n">س ' + n + '</span>' +
          '<p class="an-qtext">' + esc((q.q || "").slice(0, 110)) + '</p>' +
          '<span class="an-pct" dir="ltr">' + pctOk + '%</span></div>' +
          '<div class="rp-bar"><i class="' + cls + '" style="width:' + pctOk + '%"></i></div>' +
          '<p class="an-note">صح <b dir="ltr">' + (q.right || 0) + '</b> · غلط <b dir="ltr">' + (q.wrong || 0) +
            '</b> · سايب <b dir="ltr">' + (q.blank || 0) + '</b></p>' +
          '<div class="an-chips">' + chips + '</div></div>';
      }).join("");
      var notBlock = '';
      if (r.access_mode === "anyone") {
        notBlock = '<p class="rp-note">' + esc(r.not_entered_note || "") + '</p>';
      } else if (notIn.length) {
        var shown = notIn.slice(0, 40);
        notBlock = '<div class="an-not"><h6>ما دخلوش الامتحان (' + notIn.length + ')</h6><div class="an-not-list">' +
          shown.map(function (x) {
            var nm = (x.name || "").trim();
            return nm
              ? '<span class="an-not-row">' + esc(nm) + ' <b dir="ltr">' + esc(x.code || "") + '</b></span>'
              : '<span class="an-not-row"><b dir="ltr">' + esc(x.code || "") + '</b> من غير اسم</span>';
          }).join("") +
          (notIn.length > shown.length ? '<span class="an-not-more">و ' + (notIn.length - shown.length) + ' كمان · كلهم في ملف Excel</span>' : "") +
          '</div></div>';
      } else {
        notBlock = '<p class="rp-note">كل الطلاب المطلوبين دخلوا الامتحان.</p>';
      }
      box.innerHTML = '<div class="an-head"><h5>تحليل الأسئلة</h5>' +
          '<div class="an-actions"><button type="button" class="btn btn-line btn-sm" id="an-xls">تحميل Excel</button>' +
          '<button type="button" class="btn btn-line btn-sm" id="an-refresh">تحديث</button></div></div>' +
        stats + notBlock +
        (qs.length ? '<div class="an-list">' + rows + '</div>' +
          '<p class="rp-note">الشريط نسبة اللي جاوبوا صح من اللي دخلوا السؤال. الخانة الذهبية هي الإجابة الصح.</p>'
          : '<p class="rp-note">مفيش أسئلة لسه.</p>');
      var rf = $("#an-refresh");
      if (rf) rf.addEventListener("click", function () { loadExamAnalysis(id); });
      var xl = $("#an-xls");
      if (xl) xl.addEventListener("click", function () { exportAnalysisExcel(); });
    }).catch(function () { box.innerHTML = ""; });
  }

  function exportAnalysisExcel() {
    var r = AN.data;
    if (!r || !window.XLSXW) { toast("مقدرناش نجهّز الملف"); return; }
    var done = function (rows) { buildAnalysisExcel(r, rows || []); };
    if (AN.id && window.REMOTE.adminExamResults) {
      window.REMOTE.adminExamResults(DB.pw, AN.id).then(function (rows) { done(Array.isArray(rows) ? rows : []); })
        .catch(function () { done([]); });
    } else { done([]); }
  }

  function buildAnalysisExcel(r, results) {
    var qs = r.questions || [];
    var notIn = r.not_entered || [];
    var totalMarks = r.total_marks || 0;
    var today = new Date();
    var stamp = today.getFullYear() + "-" + ("0" + (today.getMonth() + 1)).slice(-2) + "-" + ("0" + today.getDate()).slice(-2);
    var pad = function (n) { return ("0" + n).slice(-2); };
    var when = function (v) {
      if (!v) return "";
      try {
        var d = new Date(v);
        if (isNaN(d.getTime())) return "";
        return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + " " +
          pad(d.getHours()) + ":" + pad(d.getMinutes());
      } catch (e) { return ""; }
    };

    function tally(a) {
      var right = 0, wrong = 0, blank = 0;
      var ans = a.answers || [];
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
    var hi = scores.length ? Math.max.apply(null, scores) : 0;
    var lo = scores.length ? Math.min.apply(null, scores) : 0;

    var sum = [
      ["الامتحان", r.title || ""],
      ["تاريخ الملف", when(today.toISOString())],
      ["مدة الامتحان (دقيقة)", (EM.data && EM.data.duration) || 0],
      ["الدرجة الكاملة", totalMarks],
      ["عدد الأسئلة", qs.length],
      ["دخلوا", r.attempts || 0],
      ["سلّموا", r.submitted || 0],
      ["لسه بيحلوا", live.length],
      ["ما دخلوش", notIn.length],
      ["متوسط الدرجة", avg],
      ["أعلى درجة", hi],
      ["أقل درجة", lo],
      ["نسبة النجاح", r.pass_marks ? Math.round(subs.filter(function (a) { return (a.score || 0) >= r.pass_marks; }).length * 100 / (subs.length || 1)) + "%" : "مفيش درجة نجاح محددة"]
    ];

    var hdr = ["الاسم", "الكود", "المجموعة", "الدرجة", "من كام", "النسبة %", "عدد الصح", "عدد الغلط", "عدد السايب", "الوقت (دقيقة)", "وقت التسليم", "الحالة"];
    var rows = [hdr];
    subs.forEach(function (a) {
      var t = tally(a);
      var pct = totalMarks ? Math.round((Number(a.score) || 0) * 100 / totalMarks) : 0;
      rows.push([
        String(a.name || ""), String(a.code || ""), String(a.group_name || ""),
        Number(a.score) || 0, Number(a.total) || totalMarks, pct,
        t.right, t.wrong, t.blank,
        a.seconds === null || a.seconds === undefined ? "" : Math.round(a.seconds / 60),
        when(a.submitted_at), "سلّم"
      ]);
    });
    live.forEach(function (a) {
      var t = tally(a);
      rows.push([
        String(a.name || ""), String(a.code || ""), String(a.group_name || ""),
        "", totalMarks, "", t.right, t.wrong, t.blank, "", when(a.started_at), "لسه"
      ]);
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
        q.type === "essay" ? "" : (ans ? Math.round((q.right || 0) * 100 / ans) : "0%"),
        q.type === "essay" ? "" : ((q.options || [])[q.correct] || "مش معلَّمة"),
        distTxt]);
    });

    var nrows = [["الاسم", "الكود", "المجموعة"]].concat(notIn.map(function (x) {
      return [String(x.name || ""), String(x.code || ""), String(x.group_name || "")];
    }));

    var blob = window.XLSXW.build([
      { name: "الملخص", rows: sum },
      { name: "النتايج", rows: rows },
      { name: "الأسئلة", rows: qrows },
      { name: "ما دخلوش", rows: nrows }
    ]);
    var fname = (r.title || "امتحان").replace(/[\\/:*?"<>|]+/g, "-") + " - " + stamp + ".xlsx";
    window.XLSXW.save(fname, blob);
    toast("اتنزّل ملف Excel بأربع صفحات");
  }

  /* ---------- بنك الأسئلة ---------- */
  function toggleBank() {
    var box = $("#ex-bank");
    if (!box) return;
    if (!box.hidden) { box.hidden = true; return; }
    box.hidden = false;
    box.innerHTML = '<p class="muted">بنجيب البنك…</p>';
    window.REMOTE.adminBankList(DB.pw).then(function (r) {
      var items = (r && r.items) || [];
      if (!items.length) {
        box.innerHTML = '<div class="bank-head"><b>بنك الأسئلة</b></div><p class="muted">البنك فاضي. اضغط «احفظ أسئلة الامتحان في البنك» من أي امتحان، وبعدها تقدر تضيفهم هنا في أي امتحان تاني. الأسئلة اللي في البنك هي كمان اللي بتظهر للطلبة في «تدريب سريع».</p>';
        return;
      }
      box.innerHTML = '<div class="bank-head"><b>بنك الأسئلة</b><span class="cnt" dir="ltr">' + items.length + '</span></div>' +
        items.map(function (b) {
          var opts = (b.options || []).map(function (o, oi) {
            return '<span class="bank-opt' + (oi === b.correct ? " on" : "") + '">' + esc(o) + '</span>';
          }).join("");
          return '<label class="bank-row"><input type="checkbox" value="' + b.id + '">' +
            '<span class="bank-body"><span class="bank-q">' + esc((b.q || "").slice(0, 140)) + '</span>' +
            '<span class="bank-opts">' + opts + '</span></span>' +
            '<button type="button" class="ic danger" data-bank-del="' + b.id + '" title="حذف من البنك">✕</button></label>';
        }).join("") +
        '<button type="button" class="btn btn-primary btn-block btn-sm" id="bank-add">أضف المحدد للامتحان</button>';
      box.onclick = function (e) {
        var del = e.target.closest("[data-bank-del]");
        if (del) {
          e.preventDefault();
          var id = del.getAttribute("data-bank-del");
          window.REMOTE.adminBankDelete(DB.pw, id).then(function () { box.hidden = true; toggleBank(); })
            .catch(function () { toast("مقدرناش نحذف"); });
          return;
        }
        var add = e.target.closest("#bank-add");
        if (add) {
          var ids = Array.prototype.slice.call(box.querySelectorAll('input[type="checkbox"]:checked')).map(function (c) { return c.value; });
          if (!ids.length) { toast("اختار سؤال الأول"); return; }
          var picked = items.filter(function (b) { return ids.indexOf(b.id) >= 0; });
          picked.forEach(function (b) {
            EM.data.questions.push({
              q: b.q, options: (b.options || []).slice(), correct: b.correct, why: b.why || "",
              type: b.qtype || "mcq", points: b.points || 1, image: b.image || "",
              media: b.media || {}, why_media: b.why_media || {}
            });
          });
          renderExamQuestions();
          box.hidden = true;
          toast("اتضاف " + picked.length + " سؤال · اضغط «حفظ الامتحان»");
        }
      };
    }).catch(function () { box.innerHTML = '<p class="muted">مقدرناش نجيب البنك.</p>'; });
  }

  function saveExamToBank() {
    var qs = (EM.data && EM.data.questions) || [];
    var valid = qs.filter(function (q) { return (q.q || "").trim().length > 3; });
    if (!valid.length) { toast("مفيش أسئلة تتحفظ"); return; }
    var added = 0, dup = 0, failed = 0;
    valid.reduce(function (p, q) {
      return p.then(function () {
        return window.REMOTE.adminBankSave(DB.pw, q).then(function (r) {
          if (r && r.ok && r.dup) dup++; else if (r && r.ok) added++; else failed++;
        }).catch(function () { failed++; });
      });
    }, Promise.resolve()).then(function () {
      var msg = added ? "اتضاف " + added + " سؤال" : "مفيش أسئلة جديدة تتضاف";
      if (dup) msg += " · " + dup + " كانوا في البنك أصلاً";
      if (failed) msg += " · " + failed + " مش عارفين نحفظهم";
      toast(msg);
      var box = $("#ex-bank");
      if (box) { box.hidden = true; toggleBank(); }
    });
  }

  function fmtLeft(sec) {
    sec = Math.max(0, Math.floor(Number(sec) || 0));
    var h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s2 = sec % 60;
    var two = function (n) { return (n < 10 ? "0" : "") + n; };
    return h > 0 ? h + ":" + two(m) + ":" + two(s2) : m + ":" + two(s2);
  }

  function loadExamReport(id) {
    var box = $("#exam-report");
    if (!box) return;
    window.REMOTE.adminExamReport(DB.pw, id).then(function (r) {
      if (!r || !r.ok) { box.innerHTML = '<p class="muted">مقدرناش نجيب التقرير.</p>'; return; }
      var qs = (r.per_question || []).map(function (q) {
        var base = q.type === "essay" ? q.answered : q.answered;
        var pct = base ? Math.round((q.correct / base) * 100) : 0;
        var cls = base === 0 ? "na" : pct >= 70 ? "good" : pct >= 40 ? "mid" : "bad";
        return { n: q.n, pct: pct, answered: q.answered, correct: q.correct, type: q.type, cls: cls };
      });
      var hardest = qs.filter(function (q) { return q.answered > 0 && q.type !== "essay"; })
        .sort(function (a, b) { return a.pct - b.pct; }).slice(0, 3);
      var rows = (r.students || []);
      box.innerHTML = '<div class="rp-head"><h5>تقرير الامتحان</h5>' +
          '<div class="rp-head-actions">' +
            '<button type="button" class="btn btn-line btn-sm" id="rp-answers">مين امتحن</button>' +
            '<button type="button" class="btn btn-line btn-sm" id="rp-pdf">PDF للنتايج</button>' +
            '<select class="rp-group-pick" id="rp-group-pick"></select>' +
            '<button type="button" class="btn btn-line btn-sm" id="rp-pdf-groups">PDF للمجموعات</button>' +
            '<button type="button" class="btn btn-line btn-sm" id="rp-refresh">تحديث</button>' +
          '</div></div>' +
        '<div class="rp-stats">' +
          '<div class="rp-stat"><b dir="ltr">' + (r.started || 0) + '</b><span>دخلوا</span></div>' +
          '<div class="rp-stat ok"><b dir="ltr">' + (r.submitted || 0) + '</b><span>سلّموا</span></div>' +
          '<div class="rp-stat"><b dir="ltr">' + (r.open || 0) + '</b><span>لسه جوه</span></div>' +
          '<div class="rp-stat gold"><b dir="ltr">' + (r.submitted ? r.avg_pct + "%" : "—") + '</b><span>متوسط الدرجات</span></div>' +
        '</div>' +
        ((r.exc_count || 0)
          ? '<div class="rp-exc"><button type="button" class="btn btn-line btn-sm" id="rp-exc-btn">محاولات استثنائية (' + r.exc_count + ')</button>' +
            '<div class="rp-exc-list" id="rp-exc-list" hidden>' +
              (r.exc || []).map(function (x) {
                return '<div class="rp-open-row"><div class="rp-open-main"><b>' + esc(x.name || "محاولة استثنائية") + '</b>' +
                  '<span>' + esc(x.group || "من غير مجموعة") + '</span></div><div class="rp-open-meta">' +
                  '<span dir="ltr">' + (x.score == null ? "لسه جوه" : x.score + " / " + (x.total == null ? "—" : x.total)) + '</span>' +
                  '<span>' + (x.submitted_at ? fmtWhen(x.submitted_at) : "لسه جوه") + '</span>' +
                  (x.auto ? '<span class="tag-auto">وقت خلص</span>' : '') +
                  '</div></div>';
              }).join("") +
              '<p class="rp-note">المحاولات دي مش داخلة في المتوسطات ولا الترتيب ولا كشوف الـPDF ولا التقرير الأسبوعي.</p></div></div>'
          : "") +
        (hardest.length
          ? '<div class="rp-hard"><h6>أصعب 3 أسئلة</h6>' + hardest.map(function (q) {
              return '<div class="rp-q"><span class="rp-n">س ' + q.n + '</span>' +
                '<div class="rp-bar"><i class="' + q.cls + '" style="width:' + q.pct + '%"></i></div>' +
                '<span class="rp-pct" dir="ltr">' + q.pct + '%</span></div>';
            }).join("") + '<p class="rp-note">النسبة دي نسبة اللي جاوبوا صح من اللي دخلوا السؤال.</p></div>'
          : '<p class="rp-note">لسه مفيش إجابات كفاية عشان نظهر أصعب الأسئلة.</p>') +
        ((r.open_students || []).length
          ? '<div class="rp-open"><h6>لسه جوه الامتحان (' + r.open_students.length + ')</h6>' +
            r.open_students.map(function (x) {
              return '<div class="rp-open-row">' +
                '<div class="rp-open-main"><b>' + esc(x.name || "—") + '</b><span>' + esc(x.group || "") + '</span></div>' +
                '<div class="rp-open-meta">' +
                  '<span dir="ltr">' + fmtLeft(x.left) + ' فاضل</span>' +
                  (x.leaves ? '<span class="tag-warn">خرج ' + x.leaves + ' مرة</span>' : '') +
                  (x.locked ? '<span class="tag-bad">مقفول</span>' : '<span class="tag-ok">مفتوح</span>') +
                '</div>' +
                '<button type="button" class="btn btn-line btn-sm" data-rp="unlock" data-att="' + esc(x.id) + '" data-name="' + esc(x.name || "") + '">افتح المحاولة</button>' +
                '<button type="button" class="btn btn-line btn-sm" data-rp="extra" data-att="' + esc(x.id) + '" data-name="' + esc(x.name || "") + '">+ وقت</button>' +
              '</div>';
            }).join("") + '<p class="rp-note">«افتح المحاولة» بترجّع الطالب يكمل من نفس المحاولة بنفس الوقت اللي فاضل، من غير ما يبدأ من الأول.</p></div>'
          : "") +
        (rows.length
          ? '<div class="rp-table"><h6>الطلاب (' + rows.length + ')</h6><div class="oa-scroll"><table class="oa-table">' +
            '<thead><tr><th>الاسم</th><th>المجموعة</th><th>الكود</th><th>أفضل درجة</th><th>محاولات</th><th>سلّم</th><th></th></tr></thead><tbody>' +
            rows.map(function (x) {
              return '<tr data-name="' + esc(x.name || "") + '" data-group="' + esc(x.group || "") + '">' +
                '<td data-label="الاسم">' + esc(x.name || "—") + "</td>" +
                '<td data-label="المجموعة">' + esc(x.group || "—") + "</td>" +
                '<td data-label="الكود" dir="ltr">' + esc(x.code || "—") + "</td>" +
                '<td data-label="أفضل درجة"><b dir="ltr">' + (x.best == null ? "—" : x.best + " / " + x.total) + "</b></td>" +
                '<td data-label="محاولات"><span dir="ltr">' + (x.tries || 1) + "</span>" +
                  (x.auto ? ' <span class="tag-auto">وقت خلص</span>' : "") + "</td>" +
                '<td data-label="سلّم">' + (x.submitted_at ? fmtWhen(x.submitted_at) : "—") + "</td>" +
                '<td class="rp-cell-act"><button type="button" class="ic" data-rp="hist">سجله</button>' +
                  '<button type="button" class="ic" data-rp="card">كارت نتيجة</button>' +
                  '<button type="button" class="ic danger" data-rp="del">✕ حذف</button></td></tr>';
            }).join("") + "</tbody></table></div>" +
            '<p class="rp-note">«حذف» بيشيل كل محاولات الطالب ده في الامتحان ده، بعد تأكيد باسمه.</p></div>'
          : '<p class="rp-note">مفيش طالب سلّم لسه.</p>');
      var rf = $("#rp-refresh");
      if (rf) rf.addEventListener("click", function () { loadExamReport(id); });
      var ra = $("#rp-answers");
      if (ra) ra.addEventListener("click", function () { mnJumpTo(id); });
      var xb = $("#rp-exc-btn");
      if (xb) xb.addEventListener("click", function () {
        var l = $("#rp-exc-list");
        if (l) l.hidden = !l.hidden;
      });
      var rpdf = $("#rp-pdf");
      if (rpdf) rpdf.addEventListener("click", function () {
        if (!rows.length) { toast("مفيش نتايج لسه"); return; }
        openPrint(resultsListHTML(rows, r.title || "امتحان"), "جهزنا كشف النتايج");
      });
      var gpick = $("#rp-group-pick");
      if (gpick) {
        var groups = [];
        rows.forEach(function (x) {
          var g = (x.group || "").trim() || "من غير مجموعة";
          if (groups.indexOf(g) < 0) groups.push(g);
        });
        groups.sort();
        gpick.innerHTML = '<option value="">كل المجموعات</option>' +
          groups.map(function (g) { return '<option value="' + esc(g) + '">' + esc(g) + '</option>'; }).join("");
      }
      var gpdf = $("#rp-pdf-groups");
      if (gpdf) gpdf.addEventListener("click", function () {
        if (!rows.length) { toast("مفيش نتايج لسه"); return; }
        var pick = gpick ? gpick.value : "";
        var list = pick ? rows.filter(function (x) { return ((x.group || "").trim() || "من غير مجموعة") === pick; }) : rows;
        if (!list.length) { toast("مفيش طلاب في المجموعة دي"); return; }
        openPrint(groupsResultsHTML(list, r.title || "امتحان", pick), "جهزنا كشف المجموعات");
      });
      box.onclick = function (e) {
        var cb = e.target.closest("[data-rp='card']");
        if (cb) {
          var trc = cb.closest("tr");
          var nmc = trc.getAttribute("data-name") || "";
          var row = rows.filter(function (x) { return (x.name || "") === nmc; })[0];
          if (row) openPrint(resultCardHTML(row, r.title || "امتحان", (EM.data && EM.data.duration) || 0, groupStats(rows, row)), "جهزنا كارت النتيجة");
          return;
        }
        var hb = e.target.closest("[data-rp='hist']");
        if (hb) {
          var trh = hb.closest("tr");
          openLog(null, trh.getAttribute("data-name") || "", trh.getAttribute("data-group") || "");
          return;
        }
        var eb = e.target.closest("[data-rp='extra']");
        if (eb) {
          var v = prompt("تزوّد كام دقيقة لـ «" + (eb.getAttribute("data-name") || "الطالب") + "»؟", "15");
          if (v === null) return;
          var mins = parseInt(v, 10);
          if (!mins || mins <= 0) { toast("اكتب عدد دقايق صحيح"); return; }
          window.REMOTE.adminAttemptAddTime(DB.pw, eb.getAttribute("data-att"), mins).then(function (r) {
            toast(r && r.ok ? "اتزودت " + mins + " دقيقة" : "مقدرناش نزوّد الوقت");
            loadExamReport(id);
          }).catch(function () { toast("مقدرناش نزوّد الوقت"); });
          return;
        }
        var ub = e.target.closest("[data-rp='unlock']");
        if (ub) {
          var att = ub.getAttribute("data-att");
          ub.disabled = true;
          window.REMOTE.adminExamUnlock(DB.pw, att).then(function (res) {
            toast(res && res.ok ? "اتفتحت المحاولة" : "مقدرناش نفتحها");
            loadExamReport(id);
          }).catch(function () { ub.disabled = false; toast("مقدرناش نفتحها"); });
          return;
        }
        var b = e.target.closest("[data-rp='del']");
        if (!b) return;
        var tr = b.closest("tr");
        var nm = tr.getAttribute("data-name") || "الطالب";
        var gp = tr.getAttribute("data-group") || "";
        if (!confirm("هتحذف كل محاولات «" + nm + (gp ? " · " + gp : "") + "» في الامتحان ده؟ الدرجة بتتشال من التقرير نهائيًا.")) return;
        window.REMOTE.adminExamStudentAttemptsDelete(DB.pw, id, nm, gp).then(function (r) {
          toast("اتحذفت محاولات " + nm);
          loadExamReport(id);
        }).catch(function () { toast("مقدرناش نحذف"); });
      };
    }).catch(function () { box.innerHTML = '<p class="muted">مقدرناش نجيب التقرير.</p>'; });
  }

  /* ---------- PDF لنتايج الطلبة ---------- */
  function spentTxt(a, b) {
    if (!a || !b) return "—";
    var s2 = Math.round((new Date(b).getTime() - new Date(a).getTime()) / 1000);
    if (!isFinite(s2) || s2 < 0) return "—";
    var h = Math.floor(s2 / 3600), m = Math.round((s2 % 3600) / 60);
    return (h ? h + " س " : "") + m + " د";
  }

  function resultsCSS() {
    return ''
      + '.pgbrk{page-break-after:always}'
      + '.gtag{display:inline-block;background:#0d2340;color:#f2b75c;border-radius:999px;padding:4px 14px;font-size:12.5px;font-weight:800;margin:0 0 10px}'
      + '.gbox{margin:14px 0 0;border:1px solid #e3e9f1;border-radius:12px;padding:10px 12px;background:#f8fbfe}'
      + '.gbox .grow{display:flex;justify-content:space-between;gap:10px;font-size:13px;padding:3px 0}'
      + '.gbox .grow span{color:#5b6b7f}'
      + '.gbox .grow b{color:#16202d}'
      + '.gbox .grow b.up{color:#1b8a5a}'
      + '.gbox .grow b.down{color:#b3312f}'
      + '@font-face{font-family:Cairo;font-weight:400 800;src:url("' + new URL("assets/fonts/cairo-arabic.woff2", location.href).href + '") format("woff2");}'
      + '*{box-sizing:border-box}body{font-family:Cairo,system-ui,sans-serif;direction:rtl;margin:0;color:#16202d;background:#fff}'
      + '.sheet{max-width:820px;margin:0 auto;padding:26px 22px 40px}'
      + '.phead{display:flex;align-items:center;gap:12px;border-bottom:2px solid #0d2340;padding-bottom:12px;margin-bottom:14px}'
      + '.plogo{width:52px;height:52px;border-radius:14px;background:#0d2340;color:#f2b75c;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:26px}'
      + '.pwho b{display:block;font-size:17px}.pwho span{display:block;font-size:12px;color:#5b6b7f}'
      + 'h1{font-size:21px;margin:8px 0 4px}.sub{font-size:12.5px;color:#5b6b7f;margin:0 0 14px}'
      + 'table{width:100%;border-collapse:collapse;font-size:12.5px}'
      + 'th{background:#0d2340;color:#fff;padding:7px 8px;text-align:right;font-weight:700}'
      + 'td{border:1px solid #e3e9f1;padding:7px 8px}tr:nth-child(even) td{background:#f7fafd}'
      + '.num{text-align:center}.b{font-weight:800}'
      + '.card{border:2px solid #0d2340;border-radius:18px;padding:22px;margin-top:8px;text-align:center}'
      + '.card .big{font-size:46px;font-weight:800;color:#1f5fae;line-height:1.1}'
      + '.card .big small{font-size:18px;color:#5b6b7f}'
      + '.card .who{font-size:19px;font-weight:800;margin:8px 0 2px}'
      + '.card .meta{font-size:13px;color:#5b6b7f}'
      + '.card .rows{margin:16px auto 0;max-width:460px;text-align:right}'
      + '.card .rows div{display:flex;justify-content:space-between;border-bottom:1px dashed #e3e9f1;padding:7px 0;font-size:13px}'
      + '.sign{margin-top:22px;display:flex;justify-content:space-between;font-size:12px;color:#5b6b7f}'
      + '.foot{margin-top:16px;font-size:11.5px;color:#7a8798;text-align:center}'
      + '@media print{@page{size:A4;margin:12mm}}';
  }

  function resultsHead(title, sub) {
    return '<div class="phead"><div class="plogo">ع</div><div class="pwho"><b>م. عبدالناصر حنفي</b>'
      + '<span>الأحياء والجيولوجيا · الصف الثالث الثانوي</span></div></div>'
      + '<h1>' + esc(title) + '</h1><p class="sub">' + esc(sub) + '</p>';
  }

  function resultsListHTML(rows, examTitle) {
    var body = resultsHead("كشف نتايج: " + examTitle,
      "عدد الطلبة: " + rows.length + " · " + new Date().toLocaleDateString("ar-EG-u-nu-latn"))
      + '<table><thead><tr><th class="num">#</th><th>الاسم</th><th>المجموعة</th><th class="num">الدرجة</th>'
      + '<th class="num">النسبة</th><th class="num">الوقت</th><th class="num">التاريخ</th></tr></thead><tbody>';
    rows.forEach(function (x, i) {
      var pct = (x.total ? Math.round((x.score || 0) * 100 / x.total) : 0);
      body += '<tr><td class="num">' + (i + 1) + '</td><td class="b">' + esc(x.name || "") + '</td>'
        + '<td>' + esc(x.group || "") + '</td>'
        + '<td class="num b">' + (x.score == null ? "—" : x.score + " / " + x.total) + '</td>'
        + '<td class="num">' + pct + '%</td>'
        + '<td class="num">' + spentTxt(x.started_at, x.submitted_at) + '</td>'
        + '<td class="num">' + (x.submitted_at ? fmtWhen(x.submitted_at) : "—") + '</td></tr>';
    });
    body += '</tbody></table><div class="foot">م. عبدالناصر حنفي · الأحياء سهلة… متصعبهاش</div>';
    return '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>كشف النتايج</title><style>'
      + resultsCSS() + '</style></head><body><div class="sheet">' + body + '</div></body></html>';
  }

  function groupsResultsHTML(rows, examTitle, pick) {
    var map = {};
    rows.forEach(function (x) {
      var g = (x.group || "").trim() || "من غير مجموعة";
      (map[g] = map[g] || []).push(x);
    });
    var names = Object.keys(map).sort();
    function pctOf(x) { return x.total ? Math.round((x.score || 0) * 100 / x.total) : 0; }
    var summary = names.map(function (g) {
      var l = map[g].filter(function (x) { return x.total; });
      var ps = l.map(pctOf);
      return { g: g, n: l.length, avg: ps.length ? Math.round(ps.reduce(function (a, b) { return a + b; }, 0) / ps.length) : 0,
        best: ps.length ? Math.max.apply(null, ps) : 0, low: ps.length ? Math.min.apply(null, ps) : 0 };
    });
    var today = new Date().toLocaleDateString("ar-EG-u-nu-latn");

    var cover = resultsHead("كشف درجات المجموعات · " + examTitle,
      (pick ? "مجموعة واحدة · " : "كل المجموعات · ") + names.length + " مجموعة · " + rows.length + " طالب · " + today)
      + '<table><thead><tr><th class="num">#</th><th>المجموعة</th><th class="num">عدد الطلبة</th>'
      + '<th class="num">المتوسط</th><th class="num">أعلى نسبة</th><th class="num">أقل نسبة</th></tr></thead><tbody>'
      + summary.map(function (s2, i) {
          return '<tr><td class="num">' + (i + 1) + '</td><td class="b">' + esc(s2.g) + '</td>' +
            '<td class="num">' + s2.n + '</td><td class="num b">' + s2.avg + '%</td>' +
            '<td class="num">' + s2.best + '%</td><td class="num">' + s2.low + '%</td></tr>';
        }).join("")
      + '</tbody></table>'
      + '<p class="sub" style="margin-top:12px">كل مجموعة ليها صفحة لوحدها بعد الصفحة دي.</p>'
      + '<div class="foot">م. عبدالناصر حنفي · الأحياء سهلة… متصعبهاش</div>';

    var pages = names.map(function (g, gi) {
      var list = map[g].slice().sort(function (a, b) { return pctOf(b) - pctOf(a); });
      var ps = list.filter(function (x) { return x.total; }).map(pctOf);
      var avg = ps.length ? Math.round(ps.reduce(function (a, b) { return a + b; }, 0) / ps.length) : 0;
      var body = resultsHead("كشف درجات: " + g, examTitle + " · " + list.length + " طالب · متوسط المجموعة " + avg + "% · " + today)
        + '<div class="gtag">المجموعة: ' + esc(g) + '</div>'
        + '<table><thead><tr><th class="num">#</th><th>الاسم</th><th class="num">الدرجة</th>'
        + '<th class="num">النسبة</th><th class="num">الوقت</th><th class="num">التاريخ</th></tr></thead><tbody>'
        + list.map(function (x, i) {
            var pct = pctOf(x);
            return '<tr><td class="num">' + (i + 1) + '</td><td class="b">' + esc(x.name || "") + '</td>' +
              '<td class="num b">' + (x.score == null ? "—" : x.score + " / " + x.total) + '</td>' +
              '<td class="num">' + (x.total ? pct + '%' : "—") + '</td>' +
              '<td class="num">' + spentTxt(x.started_at, x.submitted_at) + '</td>' +
              '<td class="num">' + (x.submitted_at ? fmtWhen(x.submitted_at) : "—") + '</td></tr>';
          }).join("")
        + '</tbody></table><div class="foot">م. عبدالناصر حنفي · الأحياء سهلة… متصعبهاش</div>';
      return '<div class="sheet' + (gi < names.length - 1 ? ' pgbrk' : '') + '">' + body + '</div>';
    }).join("");

    return '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>كشف المجموعات</title><style>'
      + resultsCSS() + '</style></head><body><div class="sheet pgbrk">' + cover + '</div>' + pages + '</body></html>';
  }

  function groupStats(rows, x) {
    var g = (x.group || "").trim();
    var same = (rows || []).filter(function (y) {
      return y.done !== false && ((y.group || "").trim() === g) && y.score != null && y.total;
    });
    if (!same.length) return null;
    var pcts = same.map(function (y) { return Math.round((y.score || 0) * 100 / y.total); });
    var avg = Math.round(pcts.reduce(function (a, b) { return a + b; }, 0) / pcts.length);
    var mine = Math.round((x.score || 0) * 100 / (x.total || 1));
    var better = pcts.filter(function (v) { return v > mine; }).length;
    return { group: g, count: same.length, avg: avg, rank: better + 1, mine: mine,
      diff: mine - avg, best: Math.max.apply(null, pcts) };
  }

  function resultCardHTML(x, examTitle, examMinutes, gs) {
    var pct = (x.total ? Math.round((x.score || 0) * 100 / x.total) : 0);
    var body = resultsHead("كارت نتيجة", examTitle)
      + '<div class="card"><div class="big">' + (x.score == null ? "—" : x.score) + ' <small>/ ' + (x.total || "—") + '</small></div>'
      + '<div class="who">' + esc(x.name || "") + '</div>'
      + '<div class="meta">' + esc(x.group || "") + (x.code ? " · كود " + esc(x.code) : "") + '</div>'
      + '<div class="rows">'
      + '<div><span>الامتحان</span><b>' + esc(examTitle) + '</b></div>'
      + '<div><span>النسبة</span><b>' + pct + '%</b></div>'
      + '<div><span>مدة الامتحان</span><b>' + (examMinutes ? window.durText(examMinutes) : "—") + '</b></div>'
      + '<div><span>الوقت اللي أخده</span><b>' + spentTxt(x.started_at, x.submitted_at) + '</b></div>'
      + '<div><span>تاريخ التسليم</span><b>' + (x.submitted_at ? fmtWhen(x.submitted_at) : "—") + '</b></div>'
      + '</div>'
      + (gs ? '<div class="gbox">' +
          '<div class="grow"><span>متوسط مجموعته' + (gs.group ? " (" + esc(gs.group) + ")" : "") + '</span><b>' + gs.avg + '% · ' + gs.count + ' طالب</b></div>' +
          '<div class="grow"><span>ترتيبه في المجموعة</span><b>' + gs.rank + ' من ' + gs.count + '</b></div>' +
          '<div class="grow"><span>الفرق عن المتوسط</span><b class="' + (gs.diff >= 0 ? "up" : "down") + '">' +
            (gs.diff === 0 ? "زي المتوسط" : (gs.diff > 0 ? "+" + gs.diff + " نقطة مئوية" : gs.diff + " نقطة مئوية")) + '</b></div>' +
        '</div>' : "")
      + '<div class="sign"><span>توقيع المدرس: ....................</span><span>ولي الأمر: ....................</span></div>'
      + '</div><div class="foot">م. عبدالناصر حنفي · الأحياء سهلة… متصعبهاش</div>';
    return '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>كارت نتيجة</title><style>'
      + resultsCSS() + '</style></head><body><div class="sheet">' + body + '</div></body></html>';
  }

  function openPrint(html, label) {
    var w = window.open("", "_blank");
    if (!w) { toast("المتصفح منع فتح نافذة الطباعة · اسمح بالنوافذ المنبثقة"); return; }
    w.document.open(); w.document.write(html); w.document.close();
    setTimeout(function () { try { w.focus(); w.print(); } catch (e) {} }, 700);
    if (label) toast(label);
  }

  /* ---------- مين امتحن: إجابات كل طالب ---------- */
  var MN = { exams: [], exam: "", title: "", marks: 0, rows: [], sheet: null, pending: null };

  function mnBox() { return $("#an-list"); }

  function mnQState(q) {
    if ((q.type || "mcq") === "essay") return "essay";
    if (q.mine == null || q.mine < 0) return "na";
    return q.mine === q.correct ? "ok" : "bad";
  }

  function mnLetters(i) { return AR[i] || String(i + 1); }
  function mnOptText(q, i) {
    if (i == null || i < 0) return "";
    var o = (q.options || [])[i];
    return o == null ? "" : String(o);
  }

  function mnExamList(done) {
    if (MN.exams.length) { done(); return; }
    window.REMOTE.adminExams(DB.pw).then(function (rows) {
      MN.exams = rows || [];
      done();
    }).catch(function () { MN.exams = []; done(); });
  }

  function mnFillExams() {
    var sel = $("#an-exam");
    if (!sel) return;
    var list = MN.exams.slice().sort(function (a, b) { return (b.attempts || 0) - (a.attempts || 0); });
    sel.innerHTML = list.map(function (e) {
      return '<option value="' + esc(e.id) + '">' + esc(e.title || "امتحان") +
        (e.attempts ? " · " + e.attempts + " سلّموا" : " · مفيش تسليم") + "</option>";
    }).join("");
    var has = list.some(function (e) { return e.id === MN.exam; });
    if (has) sel.value = MN.exam;
    else MN.exam = sel.value || "";
  }

  function mnFillGroups() {
    var sel = $("#an-group");
    if (!sel) return;
    var cur = sel.value || "";
    var gs = [];
    MN.rows.forEach(function (x) {
      var g = (x.group || "").trim() || "من غير مجموعة";
      if (gs.indexOf(g) < 0) gs.push(g);
    });
    gs.sort();
    sel.innerHTML = '<option value="">كل المجموعات</option>' +
      gs.map(function (g) { return '<option value="' + esc(g) + '">' + esc(g) + "</option>"; }).join("");
    if (cur && gs.indexOf(cur) >= 0) sel.value = cur;
  }

  function mnRows() {
    var g = ($("#an-group") && $("#an-group").value) || "";
    var s = ($("#an-sort") && $("#an-sort").value) || "best";
    var rows = MN.rows.filter(function (x) {
      return !g || (((x.group || "").trim() || "من غير مجموعة") === g);
    });
    var byName = function (a, b) { return String(a.name || "").localeCompare(String(b.name || ""), "ar"); };
    if (s === "best") rows.sort(function (a, b) { return (b.score || 0) - (a.score || 0) || byName(a, b); });
    else if (s === "low") rows.sort(function (a, b) { return (a.score || 0) - (b.score || 0) || byName(a, b); });
    else if (s === "name") rows.sort(byName);
    else if (s === "when") rows.sort(function (a, b) {
      return new Date(b.submitted_at || 0).getTime() - new Date(a.submitted_at || 0).getTime();
    });
    return rows;
  }

  function mnBoot() {
    var box = mnBox();
    if (!box) return;
    if (!dbOn()) { box.innerHTML = '<p class="muted">الخانة دي بتشتغل بعد ما اللوحة تتصل بالسيرفر.</p>'; return; }
    box.innerHTML = '<p class="muted">بنجيب الامتحانات…</p>';
    mnExamList(function () {
      if (MN.pending) { MN.exam = MN.pending; MN.pending = null; }
      mnFillExams();
      mnLoad();
    });
  }

  function mnRefreshIfOpen() {
    var t = $("#tab-answers");
    if (t && !t.hidden) { MN.exams = []; mnBoot(); }
  }

  function mnLoad() {
    var box = mnBox(), st = $("#an-stats"), sh = $("#an-sheet");
    if (!box) return;
    MN.exam = ($("#an-exam") && $("#an-exam").value) || MN.exam;
    MN.sheet = null;
    if (sh) { sh.hidden = true; sh.innerHTML = ""; }
    if (st) st.innerHTML = "";
    if (!MN.exam) { box.innerHTML = '<p class="muted">مفيش امتحانات لسه.</p>'; return; }
    box.innerHTML = '<p class="muted">بنجيب إجابات الطلاب…</p>';
    window.REMOTE.adminExamAnswers(DB.pw, MN.exam).then(function (r) {
      if (!r || !r.ok) { box.innerHTML = '<p class="muted">مقدرناش نجيب الإجابات.</p>'; return; }
      MN.rows = r.students || [];
      MN.title = r.title || "امتحان";
      MN.marks = r.marks || 0;
      mnFillGroups();
      mnPaint();
    }).catch(function () { box.innerHTML = '<p class="muted">مقدرناش نجيب الإجابات دلوقتي.</p>'; });
  }

  function mnPaint() {
    var rows = mnRows(), st = $("#an-stats"), box = mnBox();
    if (!box) return;
    if (!MN.rows.length) {
      if (st) st.innerHTML = "";
      box.innerHTML = '<div class="an-empty"><p>مفيش طالب سلّم الامتحان ده لسه.</p>' +
        '<p class="muted">الخانة دي بتعرض اللي سلّموا بس. اللي دخلوا وما سلّموش بيتابعوا في «المتابعة» و«الإشعارات».</p></div>';
      return;
    }
    var pcts = rows.filter(function (x) { return x.total; })
      .map(function (x) { return Math.round((x.score || 0) * 100 / x.total); });
    var avg = pcts.length ? Math.round(pcts.reduce(function (a, b) { return a + b; }, 0) / pcts.length) : 0;
    var wrongAll = rows.reduce(function (a, x) { return a + (x.wrong || 0); }, 0);
    if (st) {
      st.innerHTML = '<div class="rp-stats">' +
        '<div class="rp-stat ok"><b dir="ltr">' + rows.length + '</b><span>سلّموا</span></div>' +
        '<div class="rp-stat gold"><b dir="ltr">' + (pcts.length ? avg + "%" : "—") + '</b><span>متوسط النسبة</span></div>' +
        '<div class="rp-stat"><b dir="ltr">' + wrongAll + '</b><span>إجابات غلط</span></div>' +
        '<div class="rp-stat"><b dir="ltr">' + (MN.marks || 0) + '</b><span>درجة الامتحان</span></div>' +
      '</div>';
    }
    var who = '<div class="an-who-block">' +
        '<div class="an-who-count"><b dir="ltr">' + rows.length + '</b><span>' +
          (rows.length === 1 ? "طالب امتحن" : "طالب امتحنوا") + '</span></div>' +
        '<div class="an-who-names">' +
          rows.map(function (x) {
            return '<span class="an-name-chip"><b>' + esc(x.name || "—") + "</b>" +
              '<i dir="ltr">' + (x.score == null ? "—" : x.score + " / " + x.total) + "</i></span>";
          }).join("") +
        "</div></div>";
    box.innerHTML = who + '<div class="an-list-head"><h6>الطلاب اللي سلّموا (' + rows.length + ')</h6>' +
        '<span class="an-hint">دوس «إجاباته» تشوف إجابته سؤال سؤال، أو «PDF» تنزّل ملفه لوحده.</span></div>' +
      '<div class="oa-scroll"><table class="oa-table an-table"><thead><tr>' +
        '<th>الاسم</th><th>المجموعة</th><th>الدرجة</th><th>صح / غلط / فاضي</th><th>سلّم</th><th></th>' +
      '</tr></thead><tbody>' +
      rows.map(function (x) {
        var pct = x.total ? Math.round((x.score || 0) * 100 / x.total) : 0;
        return '<tr data-att="' + esc(x.attempt) + '">' +
          '<td data-label="الاسم"><b>' + esc(x.name || "—") + "</b>" +
            (x.auto ? ' <span class="tag-auto">وقت خلص</span>' : "") +
            (x.note ? ' <span class="an-note-dot" title="فيه ملاحظة">ملاحظة</span>' : "") + "</td>" +
          '<td data-label="المجموعة">' + esc(x.group || "—") + "</td>" +
          '<td data-label="الدرجة"><b dir="ltr">' + (x.score == null ? "—" : x.score + " / " + x.total) + "</b>" +
            (x.total ? ' <span class="an-pct" dir="ltr">' + pct + "%</span>" : "") + "</td>" +
          '<td data-label="صح / غلط / فاضي"><span class="an-mini ok">' + (x.right || 0) + "</span> " +
            '<span class="an-mini bad">' + (x.wrong || 0) + "</span> " +
            '<span class="an-mini na">' + (x.blank || 0) + "</span></td>" +
          '<td data-label="سلّم">' + (x.submitted_at ? fmtWhen(x.submitted_at) : "—") + "</td>" +
          '<td class="rp-cell-act"><button type="button" class="ic" data-an="view">إجاباته</button>' +
            '<button type="button" class="ic" data-an="pdf">PDF</button></td></tr>';
      }).join("") + "</tbody></table></div>" +
      '<p class="rp-note">ملف الـPDF بيطلع من نافذة الطباعة: اختار «حفظ كـ PDF».</p>';
  }

  function mnOpenSheet(att, sel) {
    MN.sheetSel = sel || "#an-sheet";
    var box = $(MN.sheetSel);
    if (!box) return;
    box.hidden = false;
    box.innerHTML = '<div class="panel"><p class="muted">بنجيب إجاباته…</p></div>';
    try { box.scrollIntoView({ behavior: "smooth", block: "start" }); } catch (e) {}
    window.REMOTE.adminExamAnswers(DB.pw, MN.exam, [att]).then(function (r) {
      var s = (r && r.sheets && r.sheets[0]) || null;
      if (!s) { box.innerHTML = '<div class="panel"><p class="muted">مقدرناش نجيب إجاباته.</p></div>'; return; }
      MN.sheet = s;
      mnPaintSheet();
    }).catch(function () { box.innerHTML = '<div class="panel"><p class="muted">مقدرناش نجيب إجاباته دلوقتي.</p></div>'; });
  }

  function mnQCard(q) {
    var st = mnQState(q);
    var lbl = st === "ok" ? "صح" : st === "bad" ? "غلط" : st === "na" ? "متحلش" : "مقالي";
    var head = '<div class="an-q-head"><span class="an-qn">' + q.n + "</span>" +
      '<span class="an-badge ' + st + '">' + lbl + "</span>" +
      '<span class="an-qpts">' + window.marksText(q.points) + "</span></div>";
    var text = '<p class="an-q-text">' + esc(q.q || "") + "</p>" +
      (q.image ? '<img class="an-q-img" src="' + esc(q.image) + '" alt="صورة السؤال" loading="lazy">' : "");
    if (st === "essay") {
      return '<div class="an-q essay">' + head + text +
        '<div class="an-essay">' + (q.essay ? esc(q.essay) : '<span class="muted">مكتبش إجابة.</span>') + "</div>" +
        '<p class="an-essay-note">' + (q.essay_score == null ? "لسه بيتصحح" : "الدرجة: " + q.essay_score + " من " + q.points) +
          (q.essay_note ? " · " + esc(q.essay_note) : "") + "</p></div>";
    }
    var opts = (q.options || []).map(function (o, i) {
      var cls = "an-opt", flag = "";
      if (i === q.correct) { cls += " right"; flag = '<span class="an-flag ok">الصح ✓</span>'; }
      if (i === q.mine) {
        cls += " mine";
        flag = i === q.correct ? '<span class="an-flag ok">إجابته ✓</span>' : '<span class="an-flag bad">إجابته ✗</span>';
      }
      return '<div class="' + cls + '"><span class="an-l">' + mnLetters(i) + '</span><span class="an-ot">' + esc(o) + "</span>" + flag + "</div>";
    }).join("");
    var na = st === "na" ? '<p class="an-na">مسابش إجابة للسؤال ده — وبتتحسب غلط. الصح: ' +
      mnLetters(q.correct) + " · " + esc(mnOptText(q, q.correct)) + "</p>" : "";
    var why = q.why ? '<p class="an-why"><b>ليه؟</b> ' + esc(q.why) + "</p>" : "";
    return '<div class="an-q ' + st + '">' + head + text + '<div class="an-opts">' + opts + "</div>" + na + why + "</div>";
  }

  function mnPaintSheet() {
    var box = $(MN.sheetSel || "#an-sheet"), s = MN.sheet;
    if (!box || !s) return;
    var pct = s.total ? Math.round((s.score || 0) * 100 / s.total) : 0;
    var qs = s.questions || [];
    var sub = esc(s.group || "من غير مجموعة") +
      '<i>·</i> سلّم ' + (s.submitted_at ? fmtWhen(s.submitted_at) : "—") +
      '<i>·</i> قعد ' + spentTxt(s.started_at, s.submitted_at) +
      (s.code ? '<i>·</i> كود ' + esc(s.code) : "");
    box.innerHTML = '<div class="an-hero">' +
        '<div class="an-hero-top">' +
          '<div><div class="an-hero-name">' + esc(s.name || "—") + "</div>" +
            '<div class="an-hero-sub">' + sub + "</div></div>" +
          '<div class="an-hero-score">' +
            '<div class="an-hero-mark"><b dir="ltr">' + (s.score == null ? "—" : s.score) +
              " <small>/ " + (s.total || "—") + "</small></b><span>الدرجة</span></div>" +
            '<div class="an-ring" style="--p:' + pct + '"><i dir="ltr">' + pct + "%</i></div>" +
          "</div>" +
        "</div>" +
        '<div class="an-split">' +
          '<span class="an-pill ok"><i></i> صح ' + (s.right || 0) + "</span>" +
          '<span class="an-pill bad"><i></i> غلط ' + (s.wrong || 0) + "</span>" +
          '<span class="an-pill na"><i></i> فاضي ' + (s.blank || 0) + "</span>" +
        "</div>" +
      "</div>" +
      '<div class="an-tools">' +
        '<button type="button" class="btn btn-primary btn-sm" id="an-pdf-one">PDF للطالب</button>' +
        '<button type="button" class="btn btn-blue btn-sm" id="an-share-one">مشاركة الـPDF</button>' +
        '<button type="button" class="btn btn-line btn-sm" id="an-close">إغلاق</button>' +
      "</div>" +
      '<label class="field an-note-field"><span>ملاحظة المدرس (بتتحفظ مع تقرير الطالب)</span>' +
        '<textarea id="an-note" rows="2" maxlength="1000" placeholder="مثال: ضعيف في الهرمونات النباتية، محتاج مراجعة الباب التاني.">' +
        esc(s.note || "") + "</textarea></label>" +
      '<div class="an-note-row"><button type="button" class="btn btn-blue btn-sm" id="an-note-save">حفظ الملاحظة</button>' +
        '<span class="an-note-state" id="an-note-state"></span></div>' +
      '<div class="an-qs">' + (qs.length ? qs.map(mnQCard).join("") : '<p class="muted">مفيش أسئلة في الامتحان.</p>') + "</div>";
    var pb = $("#an-pdf-one");
    if (pb) pb.addEventListener("click", function () { mnPdfSheets([MN.sheet], false); });
    var sh1 = $("#an-share-one");
    if (sh1) sh1.addEventListener("click", function () { mnShare([MN.sheet], false, sh1); });
    var cl = $("#an-close");
    if (cl) cl.addEventListener("click", function () { box.hidden = true; box.innerHTML = ""; MN.sheet = null; });
    var ns = $("#an-note-save");
    if (ns) ns.addEventListener("click", function () { mnSaveNote(ns); });
  }

  function mnSaveNote(btn) {
    var ta = $("#an-note"), st = $("#an-note-state"), s = MN.sheet;
    if (!ta || !s) return;
    var val = ta.value || "";
    if (btn) { btn.disabled = true; btn.textContent = "بنحفظ…"; }
    if (st) { st.textContent = ""; st.className = "an-note-state"; }
    window.REMOTE.adminAttemptNote(DB.pw, s.attempt, val).then(function (r) {
      if (btn) { btn.disabled = false; btn.textContent = "حفظ الملاحظة"; }
      if (!r || !r.ok) { if (st) { st.textContent = "مقدرناش نحفظ"; st.className = "an-note-state bad"; } return; }
      s.note = r.note || "";
      MN.rows.forEach(function (x) { if (x.attempt === s.attempt) x.note = s.note; });
      if (st) { st.textContent = s.note ? "اتحفظت ✓" : "اتمسحت"; st.className = "an-note-state ok"; }
      toast(s.note ? "الملاحظة اتحفظت" : "الملاحظة اتمسحت");
      mnPaint();
    }).catch(function () {
      if (btn) { btn.disabled = false; btn.textContent = "حفظ الملاحظة"; }
      if (st) { st.textContent = "مقدرناش نحفظ"; st.className = "an-note-state bad"; }
    });
  }

  function mnPdfOne(att, btn) {
    var label = btn ? btn.textContent : "";
    if (btn) { btn.disabled = true; btn.textContent = "…"; }
    window.REMOTE.adminExamAnswers(DB.pw, MN.exam, [att]).then(function (r) {
      if (btn) { btn.disabled = false; btn.textContent = label; }
      var s = (r && r.sheets && r.sheets[0]) || null;
      if (!s) { toast("مقدرناش نجيب إجاباته"); return; }
      mnPdfSheets([s], false);
    }).catch(function () {
      if (btn) { btn.disabled = false; btn.textContent = label; }
      toast("مقدرناش نجيب إجاباته");
    });
  }

  function mnPdfSheets(sheets, cover) {
    if (!sheets || !sheets.length) { toast("مفيش إجابات للتحميل"); return; }
    openPrint(mnPrintHTML(sheets, MN.title || "امتحان", cover),
      sheets.length > 1 ? "جهزنا ملف إجابات " + sheets.length + " طالب" : "جهزنا PDF الطالب");
  }

  function mnFetchAll(ids, btn, label, done, fail) {
    var out = [], step = 8;
    function next(i) {
      if (i >= ids.length) { if (btn) { btn.disabled = false; btn.textContent = label; } done(out); return; }
      window.REMOTE.adminExamAnswers(DB.pw, MN.exam, ids.slice(i, i + step)).then(function (r) {
        ((r && r.sheets) || []).forEach(function (s) { out.push(s); });
        if (btn) btn.textContent = "بنجهّز " + out.length + " من " + ids.length;
        next(i + step);
      }).catch(function () {
        if (btn) { btn.disabled = false; btn.textContent = label; }
        fail(out);
      });
    }
    if (btn) { btn.disabled = true; btn.textContent = "بنجهّز…"; }
    next(0);
  }

  function mnAllPdf(btn) {
    var rows = mnRows();
    if (!rows.length) { toast("مفيش طلاب سلّموا"); return; }
    var label = btn ? btn.textContent : "";
    mnFetchAll(rows.map(function (x) { return x.attempt; }), btn, label, function (out) {
      out.sort(function (a, b) { return String(a.name || "").localeCompare(String(b.name || ""), "ar"); });
      mnPdfSheets(out, true);
    }, function (out) {
      if (out.length) { toast("جهزنا " + out.length + " طالب، والباقي مش عارفين نجيبه"); mnPdfSheets(out, true); }
      else toast("مقدرناش نجيب الإجابات");
    });
  }

  function mnShareAll(btn) {
    var rows = mnRows();
    if (!rows.length) { toast("مفيش طلاب سلّموا"); return; }
    var label = btn ? btn.textContent : "";
    mnFetchAll(rows.map(function (x) { return x.attempt; }), btn, label, function (out) {
      out.sort(function (a, b) { return String(a.name || "").localeCompare(String(b.name || ""), "ar"); });
      mnShare(out, true, btn);
    }, function (out) {
      if (out.length) mnShare(out, true, btn);
      else toast("مقدرناش نجيب الإجابات");
    });
  }

  function mnExcel(btn) {
    var rows = mnRows();
    if (!rows.length) { toast("مفيش طلاب سلّموا"); return; }
    if (!window.XLSXW) { toast("مقدرناش نجهّز الملف"); return; }
    var label = btn ? btn.textContent : "";
    mnFetchAll(rows.map(function (x) { return x.attempt; }), btn, label, function (sheets) {
      var sum = [["الاسم", "المجموعة", "الكود", "الدرجة", "من", "النسبة %", "صح", "غلط", "فاضي", "سلّم", "الوقت", "ملاحظة المدرس"]];
      var det = [["الاسم", "المجموعة", "السؤال", "نص السؤال", "إجابته", "الإجابة الصح", "النتيجة"]];
      sheets.sort(function (a, b) { return String(a.name || "").localeCompare(String(b.name || ""), "ar"); });
      sheets.forEach(function (s) {
        var pct = s.total ? Math.round((s.score || 0) * 100 / s.total) : 0;
        sum.push([String(s.name || ""), String(s.group || ""), String(s.code || ""),
          s.score == null ? "" : s.score, s.total == null ? "" : s.total, pct,
          s.right || 0, s.wrong || 0, s.blank || 0,
          s.submitted_at ? fmtWhen(s.submitted_at) : "", spentTxt(s.started_at, s.submitted_at),
          String(s.note || "")]);
        (s.questions || []).forEach(function (q) {
          var st = mnQState(q);
          var res = st === "ok" ? "صح" : st === "bad" ? "غلط" : st === "na" ? "متحلش" : "مقالي";
          var mine = st === "essay" ? (q.essay || "") :
            (st === "na" ? "—" : mnLetters(q.mine) + " · " + mnOptText(q, q.mine));
          var right = st === "essay" ? (q.essay_score == null ? "لسه بيتصحح" : "الدرجة " + q.essay_score + " من " + q.points)
            : mnLetters(q.correct) + " · " + mnOptText(q, q.correct);
          det.push([String(s.name || ""), String(s.group || ""), q.n, String(q.q || "").slice(0, 300), mine, right, res]);
        });
      });
      var d = new Date(), pad = function (n) { return ("0" + n).slice(-2); };
      var stamp = d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
      var fname = String(MN.title || "امتحان").replace(/[\\/:*?"<>|]+/g, "-") + " - إجابات - " + stamp + ".xlsx";
      window.XLSXW.save(fname, window.XLSXW.build([{ name: "الملخص", rows: sum }, { name: "الإجابات", rows: det }]));
      toast("اتنزّل ملف Excel بصفحتين");
    }, function (out) {
      toast(out.length ? "جهزنا " + out.length + " طالب بس، جرّب تاني" : "مقدرناش نجهّز الملف");
    });
  }

  function mnJumpTo(examId) {
    MN.pending = examId;
    var b = document.querySelector('.atab[data-tab="answers"]');
    if (b) b.click();
  }

  if ($("#an-list")) {
    $("#an-list").addEventListener("click", function (e) {
      var b = e.target.closest("[data-an]");
      if (!b) return;
      var tr = b.closest("tr");
      var att = tr && tr.getAttribute("data-att");
      if (!att) return;
      if (b.getAttribute("data-an") === "view") mnOpenSheet(att);
      else mnPdfOne(att, b);
    });
  }
  if ($("#an-exam")) $("#an-exam").addEventListener("change", function () { MN.exam = this.value; mnLoad(); });
  if ($("#an-group")) $("#an-group").addEventListener("change", mnPaint);
  if ($("#an-sort")) $("#an-sort").addEventListener("change", mnPaint);
  if ($("#an-refresh")) $("#an-refresh").addEventListener("click", function () { MN.exams = []; mnBoot(); });
  if ($("#an-all-pdf")) $("#an-all-pdf").addEventListener("click", function () { mnAllPdf(this); });
  if ($("#an-xlsx")) $("#an-xlsx").addEventListener("click", function () { mnExcel(this); });
  if ($("#an-share-all")) $("#an-share-all").addEventListener("click", function () { mnShareAll(this); });

  /* خطّافات للاختبار المحلي (مش بتظهر في الواجهة) */
  window.__mnFill = function (r) {
    MN.rows = r.students || []; MN.title = r.title || ""; MN.marks = r.marks || 0;
    mnFillExams(); mnFillGroups(); mnPaint();
  };
  window.__mnRenderSheet = function (sheet) { MN.sheet = sheet; mnPaintSheet(); };
  window.__mnPrintHTML = function (sheets, title, cover) { return mnPrintHTML(sheets, title, cover); };
  window.__mnPdfFile = function (sheets, cover, name) { return mnPdfFile(sheets, cover, name); };
  window.__nwPaint = function (d) { return nwPaint(d); };


  /* ---------- الحضور: كل من دخل الامتحان ---------- */
  var AT = { exams: [], exam: "", rows: [], counts: {}, title: "", q: 0, marks: 0 };

  function atBox() { return $("#at-list"); }
  function atView() { return ($("#at-view") && $("#at-view").value) || "students"; }
  function atGroupOf(x) { return (x.group || "").trim() || "من غير مجموعة"; }

  function atExamList(done) {
    if (AT.exams.length) { done(); return; }
    window.REMOTE.adminExams(DB.pw).then(function (rows) { AT.exams = rows || []; done(); })
      .catch(function () { AT.exams = []; done(); });
  }

  function atFillExams() {
    var sel = $("#at-exam");
    if (!sel) return;
    var list = AT.exams.slice().sort(function (a, b) { return (b.attempts || 0) - (a.attempts || 0); });
    sel.innerHTML = list.map(function (e) {
      return '<option value="' + esc(e.id) + '">' + esc(e.title || "امتحان") +
        (e.attempts ? " · " + e.attempts + " محاولة" : " · مفيش دخول") + "</option>";
    }).join("");
    if (list.some(function (e) { return e.id === AT.exam; })) sel.value = AT.exam;
    else AT.exam = sel.value || "";
  }

  function atBoot() {
    var box = atBox();
    if (!box) return;
    if (!dbOn()) { box.innerHTML = '<p class="muted">الخانة دي بتشتغل بعد ما اللوحة تتصل بالسيرفر.</p>'; return; }
    box.innerHTML = '<p class="muted">بنجيب الحضور…</p>';
    atExamList(function () { atFillExams(); atLoad(); });
  }

  function atLoad() {
    var box = atBox();
    if (!box) return;
    AT.exam = ($("#at-exam") && $("#at-exam").value) || AT.exam;
    if (!AT.exam) { box.innerHTML = '<p class="muted">مفيش امتحانات لسه.</p>'; return; }
    box.innerHTML = '<p class="muted">بنجيب الحضور…</p>';
    window.REMOTE.adminAttendance(DB.pw, AT.exam).then(function (r) {
      if (!r || !r.ok) { box.innerHTML = '<p class="muted">مقدرناش نجيب الحضور.</p>'; return; }
      AT.rows = r.rows || [];
      AT.counts = r.counts || {};
      AT.title = (r.exam && r.exam.title) || "امتحان";
      AT.q = (r.exam && r.exam.questions) || 0;
      AT.marks = (r.exam && r.exam.marks) || 0;
      atPaint();
    }).catch(function () { box.innerHTML = '<p class="muted">مقدرناش نجيب الحضور دلوقتي.</p>'; });
  }

  function atStateTxt(st) {
    return st === "finished" ? "أنهى الامتحان" : st === "partial" ? "دخل وحل وخرج" : "دخل وماحلش";
  }

  function atCard(x) {
    var st = x.state;
    var badge = '<span class="at-badge ' + (st === "finished" ? "ok" : st === "partial" ? "mid" : "off") + '">' +
      atStateTxt(st) + "</span>";
    var lock = x.locked ? '<span class="at-lock">اتقفل بعد ما خرج من الصفحة</span>' : "";
    var mark = st === "finished"
      ? '<span class="at-mark"><b dir="ltr">' + (x.score == null ? "—" : x.score) + "</b><span>من " +
        (x.total || AT.marks) + "</span></span>"
      : "";
    var acts = st === "finished"
      ? '<div class="at-acts"><button type="button" class="ic" data-at="view" data-att="' + esc(x.attempt) + '">إجاباته</button>' +
        '<button type="button" class="ic" data-at="pdf" data-att="' + esc(x.attempt) + '">PDF</button></div>'
      : "";
    return '<div class="at-card ' + st + '">' +
        '<div class="at-head"><div class="at-who"><b>' + esc(x.name || "—") + "</b>" +
          '<span class="at-grp">' + esc(atGroupOf(x)) + "</span></div>" + badge + "</div>" +
        '<div class="at-meta">' +
          '<span class="at-fact">دخل <b dir="ltr">' + fmtWhen(x.started_at) + "</b></span>" +
          '<span class="at-fact">اتجاوب <b dir="ltr">' + (x.answered || 0) + "</b> من <b dir=\"ltr\">" +
            (x.questions || AT.q) + "</b></span>" +
          (st === "finished" ? '<span class="at-fact">سلّم <b dir="ltr">' + fmtWhen(x.submitted_at) + "</b></span>" +
            '<span class="at-fact">قعد <b>' + spentTxt(x.started_at, x.submitted_at) + "</b></span>" : "") +
        "</div>" +
        (mark || lock ? '<div class="at-foot">' + mark + lock + "</div>" : "") +
        acts +
      "</div>";
  }

  function atGroups() {
    var map = {}, order = [];
    AT.rows.forEach(function (x) {
      var g = atGroupOf(x);
      if (!map[g]) { map[g] = { name: g, finished: [], partial: [], none: [] }; order.push(g); }
      map[g][x.state === "finished" ? "finished" : x.state === "partial" ? "partial" : "none"].push(x);
    });
    order.sort(function (a, b) { return String(a).localeCompare(String(b), "ar"); });
    return order.map(function (g) { return map[g]; });
  }

  function atGroupCard(g) {
    var fin = g.finished.slice().sort(function (a, b) { return (b.score || 0) - (a.score || 0); });
    var byName = function (a, b) { return String(a.name || "").localeCompare(String(b.name || ""), "ar"); };
    var par = g.partial.slice().sort(byName), non = g.none.slice().sort(byName);
    var total = fin.length + par.length + non.length;
    var head = '<div class="at-g-head"><div class="at-g-name"><b>' + esc(g.name) + "</b>" +
        '<span>دخلوا <b dir="ltr">' + total + "</b> · أنهوا <b dir=\"ltr\">" + fin.length +
        "</b> · خرجوا قبل التسليم <b dir=\"ltr\">" + (par.length + non.length) + "</b></span></div>" +
        '<div class="at-g-mark"><b dir="ltr">' + fin.length + "</b><span>سلّموا</span></div></div>";
    function sec(title, cls, list, render) {
      if (!list.length) return "";
      return '<div class="at-g-sec"><h6 class="' + cls + '">' + title + ' <b dir="ltr">' + list.length + "</b></h6>" +
        '<div class="at-g-rows">' + list.map(render).join("") + "</div></div>";
    }
    var h = head +
      sec("أنهوا الامتحان", "ok", fin, function (x) {
        return '<div class="at-g-row"><span class="at-g-nm">' + esc(x.name || "—") + "</span>" +
          '<span class="at-g-v ok" dir="ltr">' + (x.score == null ? "—" : x.score) + "/" + (x.total || AT.marks) + "</span>" +
          '<button type="button" class="ic" data-at="view" data-att="' + esc(x.attempt) + '">إجاباته</button></div>';
      }) +
      sec("دخلوا وحلوا وخرجوا قبل ما يسلّموا", "mid", par, function (x) {
        return '<div class="at-g-row"><span class="at-g-nm">' + esc(x.name || "—") + "</span>" +
          '<span class="at-g-v mid" dir="ltr">جاوب ' + (x.answered || 0) + " من " + (x.questions || AT.q) + "</span></div>";
      }) +
      sec("دخلوا وماحلوش حاجة", "off", non, function (x) {
        return '<div class="at-g-row"><span class="at-g-nm">' + esc(x.name || "—") + "</span>" +
          '<span class="at-g-v off">حضور بس</span></div>';
      });
    return '<div class="at-g-card">' + h + "</div>";
  }

  function atPaint() {
    var box = atBox(), st = $("#at-stats");
    if (!box) return;
    var c = AT.counts || {};
    if (st) {
      st.innerHTML = '<div class="rp-stats">' +
        '<div class="rp-stat"><b dir="ltr">' + (c.entered || 0) + "</b><span>دخلوا الامتحان</span></div>" +
        '<div class="rp-stat ok"><b dir="ltr">' + (c.finished || 0) + "</b><span>أنهوا الامتحان</span></div>" +
        '<div class="rp-stat gold"><b dir="ltr">' + (c.partial || 0) + "</b><span>حلوا وخرجوا</span></div>" +
        '<div class="rp-stat"><b dir="ltr">' + (c.none || 0) + "</b><span>دخلوا وماحلوش</span></div>" +
      "</div>";
    }
    if (!AT.rows.length) {
      box.innerHTML = '<div class="an-empty"><p>محدش دخل الامتحان ده لسه.</p>' +
        '<p class="muted">أول ما طالب يفتح الامتحان ويكتب اسمه ومجموعته هيظهر هنا على طول، حتى لو خرج من غير ما يجاوب.</p></div>';
      return;
    }
    if (atView() === "groups") {
      var gs = atGroups();
      box.innerHTML = '<div class="at-g-list">' + gs.map(atGroupCard).join("") + "</div>";
      return;
    }
    var rows = AT.rows.slice().sort(function (a, b) {
      var rank = function (x) { return x.state === "partial" ? 0 : x.state === "none" ? 1 : 2; };
      if (rank(a) !== rank(b)) return rank(a) - rank(b);
      if (a.state === "finished" && b.state === "finished") return (b.score || 0) - (a.score || 0);
      return new Date(b.started_at || 0).getTime() - new Date(a.started_at || 0).getTime();
    });
    box.innerHTML = '<div class="at-list-head"><h6>كل اللي دخلوا (' + rows.length + ")</h6>" +
      '<span class="an-hint">اللي مسلّمش بيتحسب حضور بس، ومش بيدخل في الدرجات ولا المتوسطات ولا ملفات النتايج.</span></div>' +
      '<div class="at-list">' + rows.map(atCard).join("") + "</div>";
  }

  function atExcel(btn) {
    if (!AT.rows.length) { toast("مفيش حد دخل الامتحان ده"); return; }
    if (!window.XLSXW) { toast("مقدرناش نجهّز الملف"); return; }
    var byName = function (a, b) { return String(a.name || "").localeCompare(String(b.name || ""), "ar"); };
    var det = [["المجموعة", "الاسم", "الحالة", "اتجاوب", "من إجمالي", "الدرجة", "من", "دخل", "سلّم", "قعد"]];
    var grp = [["المجموعة", "دخلوا", "أنهوا الامتحان", "حلوا وخرجوا", "دخلوا وماحلوش", "متوسط الدرجة"]];
    var gs = atGroups();
    gs.forEach(function (g) {
      var all = g.finished.concat(g.partial).concat(g.none).sort(byName);
      all.forEach(function (x) {
        det.push([g.name, String(x.name || ""), atStateTxt(x.state),
          x.answered || 0, x.questions || AT.q,
          x.state === "finished" ? (x.score == null ? "" : x.score) : "",
          x.state === "finished" ? (x.total || AT.marks) : "",
          fmtWhen(x.started_at), x.submitted_at ? fmtWhen(x.submitted_at) : "",
          x.submitted_at ? spentTxt(x.started_at, x.submitted_at) : ""]);
      });
      var scores = g.finished.map(function (x) { return x.score || 0; });
      var avg = scores.length ? Math.round(scores.reduce(function (a, b) { return a + b; }, 0) / scores.length * 10) / 10 : "";
      grp.push([g.name, all.length, g.finished.length, g.partial.length, g.none.length, avg]);
    });
    var d = new Date(), pad = function (n) { return ("0" + n).slice(-2); };
    var stamp = d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
    var fname = String(AT.title || "امتحان").replace(/[\\/:*?"<>|]+/g, "-") + " - الحضور - " + stamp + ".xlsx";
    window.XLSXW.save(fname, window.XLSXW.build([{ name: "الحضور", rows: det }, { name: "ملخص المجموعات", rows: grp }]));
    toast("اتنزّل ملف الحضور بصفحتين");
  }

  if ($("#at-exam")) $("#at-exam").addEventListener("change", function () { AT.exam = this.value; atLoad(); });
  if ($("#at-view")) $("#at-view").addEventListener("change", atPaint);
  if ($("#at-refresh")) $("#at-refresh").addEventListener("click", function () { AT.exams = []; atBoot(); });
  if ($("#at-xlsx")) $("#at-xlsx").addEventListener("click", function () { atExcel(this); });
  if ($("#at-list")) {
    $("#at-list").addEventListener("click", function (e) {
      var b = e.target.closest("[data-at]");
      if (!b) return;
      var att = b.getAttribute("data-att");
      if (!att) return;
      if (b.getAttribute("data-at") === "view") {
        MN.exam = AT.exam;
        mnOpenSheet(att, "#at-sheet");
      } else {
        MN.exam = AT.exam;
        mnPdfOne(att, b);
      }
    });
  }
  window.__atPaint = function (r) {
    AT.rows = r.rows || []; AT.counts = r.counts || {};
    AT.title = (r.exam && r.exam.title) || ""; AT.q = (r.exam && r.exam.questions) || 0;
    AT.marks = (r.exam && r.exam.marks) || 0;
    atFillExams(); atPaint();
  };

  /* ---------- PDF: إجابات الطالب ---------- */
  function answersCSS() {
    return resultsCSS()
      + '*{-webkit-print-color-adjust:exact;print-color-adjust:exact}'
      + '.ak-hero{border:2px solid #0d2340;border-radius:14px;padding:11px 14px;margin:0 0 8px;'
      + 'display:flex;align-items:center;justify-content:space-between;gap:14px;background:#f5f9fe}'
      + '.ak-hero-n{font-size:17px;font-weight:800;color:#0d2340;line-height:1.4}'
      + '.ak-hero-s{font-size:11.5px;color:#5b6b7f;margin-top:3px}'
      + '.ak-hero-s i{font-style:normal;opacity:.5;margin:0 4px}'
      + '.ak-hero-sc{text-align:center;min-width:92px;border-inline-start:1px dashed #cfdae7;padding-inline-start:12px}'
      + '.ak-hero-sc b{display:block;font-size:23px;color:#1f5fae;line-height:1.1}'
      + '.ak-hero-sc b small{font-size:12px;color:#5b6b7f}'
      + '.ak-hero-sc span{font-size:12px;color:#5b6b7f}'
      + '.ak-split{display:flex;gap:6px;flex-wrap:wrap;margin:0 0 10px}'
      + '.ak-pill{font-size:11px;font-weight:800;border-radius:999px;padding:3px 11px;background:#eef3fa;color:#0d2340}'
      + '.ak-pill.ok{background:#e7f6ee;color:#14603c}'
      + '.ak-pill.bad{background:#fdecec;color:#9e2b29}'
      + '.ak-pill.na{background:#f1f4f8;color:#5b6b7f}'
      + '.ak-note{border:1px solid #e8d9b6;background:#fffaf0;border-radius:10px;padding:7px 11px;margin:0 0 12px;font-size:12px;color:#6b5320}'
      + '.ak-note b{color:#8a6413}'
      + '.ak-q{position:relative;border:1px solid #e3e9f1;border-radius:10px;padding:8px 11px;margin:0 0 8px;'
      + 'page-break-inside:avoid;background:#fff}'
      + '.ak-q.bad{border-color:#f0d0d0;background:#fffafa}'
      + '.ak-q.na{background:#fbfcfe}'
      + '.ak-qh{display:flex;align-items:center;gap:8px;font-size:11.5px;color:#5b6b7f;margin-bottom:4px}'
      + '.ak-qn{min-width:22px;height:20px;border-radius:7px;background:#eef3fa;color:#0d2340;font-weight:800;'
      + 'font-size:11px;display:inline-block;text-align:center;line-height:20px}'
      + '.ak-b{font-size:10px;font-weight:800;border-radius:999px;padding:1px 8px;background:#eef3fa;color:#40566c}'
      + '.ak-b.ok{background:#e7f6ee;color:#14603c}.ak-b.bad{background:#fdecec;color:#9e2b29}'
      + '.ak-b.na{background:#f1f4f8;color:#5b6b7f}.ak-b.essay{background:#fff6e6;color:#b4772a}'
      + '.ak-pts{margin-inline-start:auto}'
      + '.ak-t{font-size:12.5px;font-weight:700;margin:0 0 6px;line-height:1.75;color:#22303f}'
      + '.ak-img{max-width:100%;max-height:150px;border:1px solid #e3e9f1;border-radius:8px;margin:0 0 6px}'
      + '.ak-opts{display:grid;grid-template-columns:1fr 1fr;gap:4px 8px}'
      + '.ak-opt{font-size:11.5px;border:1px solid #e9eef5;border-radius:8px;padding:3px 8px;display:flex;'
      + 'gap:6px;align-items:baseline;background:#fcfdff;color:#33455a}'
      + '.ak-opt span{color:#8a97a8;font-weight:800;flex:0 0 auto}'
      + '.ak-opt b{margin-inline-start:auto;font-size:10.5px;white-space:nowrap}'
      + '.ak-opt.right{border-color:#b7e3c8;background:#f1fbf5;color:#14603c}'
      + '.ak-opt.right span{color:#14603c}'
      + '.ak-opt.wrong{border-color:#f2c9c9;background:#fdf2f2;color:#9e2b29}'
      + '.ak-opt.wrong span{color:#9e2b29}'
      + '.ak-na{font-size:11px;color:#9e2b29;margin:4px 0 0}'
      + '.ak-why{font-size:11px;color:#40566c;margin:4px 0 0;line-height:1.7}'
      + '.ak-essay{font-size:12px;background:#fbfcfe;border:1px dashed #d7e1ec;border-radius:8px;padding:6px 9px;'
      + 'margin:0;white-space:pre-wrap}'
      + '.ak-essay-note{font-size:11px;color:#5b6b7f;margin:4px 0 0}';
  }

  function mnSheetPrint(s, examTitle, today) {
    var pct = s.total ? Math.round((s.score || 0) * 100 / s.total) : 0;
    var head = resultsHead("إجابات الطالب", examTitle + " · " + today) +
      '<div class="ak-hero"><div><div class="ak-hero-n">' + esc(s.name || "") + "</div>" +
        '<div class="ak-hero-s">' + esc(s.group || "من غير مجموعة") +
        "<i>·</i> سلّم " + (s.submitted_at ? fmtWhen(s.submitted_at) : "—") +
        "<i>·</i> قعد " + spentTxt(s.started_at, s.submitted_at) +
        (s.code ? "<i>·</i> كود " + esc(s.code) : "") + "</div></div>" +
        '<div class="ak-hero-sc"><b dir="ltr">' + (s.score == null ? "—" : s.score) +
        " <small>/ " + (s.total || "—") + '</small></b><span dir="ltr">' + pct + "%</span></div></div>" +
      '<div class="ak-split">' +
        '<span class="ak-pill ok">صح ' + (s.right || 0) + "</span>" +
        '<span class="ak-pill bad">غلط ' + (s.wrong || 0) + "</span>" +
        '<span class="ak-pill na">فاضي ' + (s.blank || 0) + "</span>" +
      "</div>" +
      (s.note ? '<div class="ak-note"><b>ملاحظة المدرس:</b> ' + esc(s.note) + "</div>" : "");
    var body = (s.questions || []).map(function (q) {
      var st = mnQState(q);
      var h = '<div class="ak-qh"><span class="ak-qn">س ' + q.n + "</span>" +
        '<span class="ak-b ' + st + '">' + (st === "ok" ? "صح" : st === "bad" ? "غلط" : st === "na" ? "متحلش" : "مقالي") + "</span>" +
        '<span class="ak-pts">' + window.marksText(q.points) + "</span></div>";
      var t = '<p class="ak-t">' + esc(q.q || "") + "</p>" +
        (q.image ? '<img class="ak-img" src="' + esc(q.image) + '" alt="صورة السؤال">' : "");
      if (st === "essay") {
        return '<div class="ak-q essay">' + h + t +
          '<p class="ak-essay">' + (q.essay ? esc(q.essay) : "مكتبش إجابة.") + "</p>" +
          '<p class="ak-essay-note">' + (q.essay_score == null ? "لسه بيتصحح" : "الدرجة " + q.essay_score + " من " + q.points) + "</p></div>";
      }
      var opts = (q.options || []).map(function (o, i) {
        var cls = i === q.correct ? "right" : (i === q.mine ? "wrong" : "");
        var mark = (i === q.correct && i === q.mine) ? "إجابته ✓"
          : (i === q.correct ? "الصح ✓" : (i === q.mine ? "إجابته ✗" : ""));
        return '<div class="ak-opt ' + cls + '"><span>' + mnLetters(i) + "</span>" + esc(o) +
          (mark ? "<b>" + mark + "</b>" : "") + "</div>";
      }).join("");
      return '<div class="ak-q ' + st + '">' + h + t + '<div class="ak-opts">' + opts + "</div>" +
        (st === "na" ? '<p class="ak-na">مسابش إجابة — بتتحسب غلط.</p>' : "") +
        (q.why ? '<p class="ak-why"><b>ليه؟</b> ' + esc(q.why) + "</p>" : "") + "</div>";
    }).join("");
    return head + body + '<div class="foot">م. عبدالناصر حنفي · الأحياء سهلة… متصعبهاش</div>';
  }

  function mnPrintHTML(sheets, examTitle, withCover) {
    var today = new Date().toLocaleDateString("ar-EG-u-nu-latn");
    var cover = "";
    if (withCover) {
      cover = '<div class="sheet pgbrk">' + resultsHead("إجابات الطلاب · " + examTitle,
          sheets.length + " طالب سلّموا · " + today) +
        '<table><thead><tr><th class="num">#</th><th>الاسم</th><th>المجموعة</th><th class="num">الدرجة</th>' +
        '<th class="num">النسبة</th><th class="num">صح</th><th class="num">غلط</th><th class="num">فاضي</th><th>ملاحظة</th></tr></thead><tbody>' +
        sheets.map(function (s, i) {
          var pct = s.total ? Math.round((s.score || 0) * 100 / s.total) : 0;
          return '<tr><td class="num">' + (i + 1) + '</td><td class="b">' + esc(s.name || "") + "</td>" +
            "<td>" + esc(s.group || "") + "</td>" +
            '<td class="num b">' + (s.score == null ? "—" : s.score + " / " + s.total) + "</td>" +
            '<td class="num">' + (s.total ? pct + "%" : "—") + "</td>" +
            '<td class="num">' + (s.right || 0) + "</td>" +
            '<td class="num">' + (s.wrong || 0) + "</td>" +
            '<td class="num">' + (s.blank || 0) + "</td>" +
            "<td>" + esc(s.note || "") + "</td></tr>";
        }).join("") +
        '</tbody></table><p class="sub" style="margin-top:12px">كل طالب ليه صفحة لوحده بعد الصفحة دي، فيها إجاباته سؤال سؤال.</p>' +
        '<div class="foot">م. عبدالناصر حنفي · الأحياء سهلة… متصعبهاش</div></div>';
    }
    var pages = sheets.map(function (s, i) {
      return '<div class="sheet' + (i < sheets.length - 1 ? " pgbrk" : "") + '">' + mnSheetPrint(s, examTitle, today) + "</div>";
    }).join("");
    return '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>' +
      esc(withCover ? "إجابات الطلاب" : "إجابات الطالب") + '</title><style>' + answersCSS() +
      "</style></head><body>" + cover + pages + "</body></html>";
  }

  /* ---------- PDF كملف حقيقي (رسم على canvas) عشان يبقى قابل للمشاركة ---------- */
  var MNP = { W: 794, H: 1123, PAD: 34, SCALE: 1.5 };

  function mnFont(w, size) { return (w ? w + " " : "") + size + "px Cairo, system-ui, sans-serif"; }
  function mnRound(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function mnWrap(ctx, text, maxW) {
    var words = String(text == null ? "" : text).split(/\s+/).filter(function (w) { return w.length; });
    var lines = [], line = "";
    for (var i = 0; i < words.length; i++) {
      var t = line ? line + " " + words[i] : words[i];
      if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = words[i]; }
      else line = t;
    }
    if (line) lines.push(line);
    return lines.length ? lines : [""];
  }

  function mnDrawSheets(sheets, withCover, examTitle) {
    var W = MNP.W, H = MNP.H, PAD = MNP.PAD, S = MNP.SCALE;
    var pages = [], ctx = null, y = 0, curName = "";

    function newPage(name) {
      var c = document.createElement("canvas");
      c.width = Math.round(W * S); c.height = Math.round(H * S);
      var x = c.getContext("2d");
      x.scale(S, S);
      x.direction = "rtl";
      x.textBaseline = "alphabetic";
      x.textAlign = "right";
      x.fillStyle = "#ffffff"; x.fillRect(0, 0, W, H);
      pages.push(c);
      ctx = x; y = PAD;
      curName = name || "";
      return x;
    }
    function endPage() {
      ctx.save();
      ctx.textAlign = "center"; ctx.font = mnFont(400, 9.5); ctx.fillStyle = "#8A97A8";
      var line = "م. عبدالناصر حنفي · الأحياء سهلة… متصعبهاش";
      if (curName) line = curName + " · " + line;
      ctx.fillText(line, W / 2, H - 20);
      ctx.restore();
    }
    function brand() {
      ctx.save();
      ctx.fillStyle = "#0D2340"; mnRound(ctx, PAD, y, 42, 42, 12); ctx.fill();
      ctx.fillStyle = "#F2B75C"; ctx.textAlign = "center"; ctx.font = mnFont(800, 21);
      ctx.fillText("ع", PAD + 21, y + 30);
      ctx.textAlign = "right";
      ctx.fillStyle = "#0D2340"; ctx.font = mnFont(800, 14.5);
      ctx.fillText("م. عبدالناصر حنفي", W - PAD, y + 13);
      ctx.fillStyle = "#5B6B7F"; ctx.font = mnFont(400, 10);
      ctx.fillText("الأحياء والجيولوجيا · الصف الثالث الثانوي", W - PAD, y + 29);
      y += 50;
      ctx.strokeStyle = "#0D2340"; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(PAD, y); ctx.lineTo(W - PAD, y); ctx.stroke();
      y += 16;
      ctx.restore();
    }
    function studentHead(s, first) {
      if (!first) {
        ctx.save();
        ctx.textAlign = "right"; ctx.font = mnFont(700, 11.5); ctx.fillStyle = "#40566C";
        ctx.fillText(esc(s.name || "") + " — تابع", W - PAD, y + 10);
        y += 20;
        ctx.restore();
      }
      ctx.save();
      var hh = 62;
      ctx.fillStyle = "#F5F9FE"; ctx.strokeStyle = "#0D2340"; ctx.lineWidth = 1.6;
      mnRound(ctx, PAD, y, W - PAD * 2, hh, 12); ctx.fill(); ctx.stroke();
      ctx.textAlign = "right"; ctx.fillStyle = "#0D2340"; ctx.font = mnFont(800, 15.5);
      ctx.fillText(esc(s.name || ""), W - PAD - 14, y + 25);
      ctx.fillStyle = "#5B6B7F"; ctx.font = mnFont(400, 10);
      ctx.fillText(esc(s.group || "من غير مجموعة") + " · سلّم " + (s.submitted_at ? fmtWhen(s.submitted_at) : "—") +
        " · قعد " + spentTxt(s.started_at, s.submitted_at), W - PAD - 14, y + 43);
      var pct = s.total ? Math.round((s.score || 0) * 100 / s.total) : 0;
      ctx.textAlign = "left"; ctx.fillStyle = "#1F5FAE"; ctx.font = mnFont(800, 20);
      ctx.fillText((s.score == null ? "—" : s.score) + " / " + (s.total || "—"), PAD + 14, y + 30);
      ctx.fillStyle = "#5B6B7F"; ctx.font = mnFont(700, 11);
      ctx.fillText(pct + "%", PAD + 14, y + 47);
      y += hh + 10;
      // pills
      var pills = [["صح " + (s.right || 0), "#E7F6EE", "#14603C"], ["غلط " + (s.wrong || 0), "#FDECEC", "#9E2B29"], ["فاضي " + (s.blank || 0), "#F1F4F8", "#5B6B7F"]];
      var px = W - PAD;
      ctx.font = mnFont(800, 10.5);
      pills.forEach(function (p) {
        var w = ctx.measureText(p[0]).width + 22;
        ctx.fillStyle = p[1]; mnRound(ctx, px - w, y, w, 20, 10); ctx.fill();
        ctx.fillStyle = p[2]; ctx.textAlign = "center"; ctx.fillText(p[0], px - w / 2, y + 14);
        px -= w + 6;
      });
      y += 26;
      if (s.note) {
        ctx.font = mnFont(400, 10.5);
        var nl = mnWrap(ctx, "ملاحظة المدرس: " + s.note, W - PAD * 2 - 24);
        var nh = nl.length * 15 + 14;
        ctx.fillStyle = "#FFFAF0"; ctx.strokeStyle = "#E8D9B6"; ctx.lineWidth = 1;
        mnRound(ctx, PAD, y, W - PAD * 2, nh, 10); ctx.fill(); ctx.stroke();
        ctx.fillStyle = "#6B5320"; ctx.textAlign = "right";
        nl.forEach(function (t, i) { ctx.fillText(t, W - PAD - 12, y + 16 + i * 15); });
        y += nh + 10;
      }
      ctx.restore();
    }

    function cardParts(q) {
      var innerW = W - PAD * 2 - 24;
      ctx.save();
      ctx.font = mnFont(700, 12);
      var ql = mnWrap(ctx, q.q, innerW);
      ctx.font = mnFont(400, 10.5);
      var halfW = (innerW - 10) / 2;
      var opts = (q.options || []).map(function (o, i) {
        var flagged = (i === q.correct || i === q.mine);
        return mnWrap(ctx, o, halfW - 34 - (flagged ? 50 : 0));
      });
      var rows = [], rowH = [];
      for (var i = 0; i < opts.length; i += 2) {
        var a = opts[i], b = opts[i + 1];
        var ha = Math.max(18, a.length * 14 + 6);
        var hb = b ? Math.max(18, b.length * 14 + 6) : 0;
        rows.push([i, b ? i + 1 : -1]); rowH.push(Math.max(ha, hb));
      }
      var el = null, wl = null;
      if ((q.type || "mcq") === "essay") { ctx.font = mnFont(400, 10.5); el = mnWrap(ctx, q.essay || "مكتبش إجابة.", innerW - 16); }
      if (q.why) { ctx.font = mnFont(400, 10); wl = mnWrap(ctx, q.why, innerW - 12); }
      ctx.restore();
      return { ql: ql, opts: opts, rows: rows, rowH: rowH, el: el, wl: wl };
    }

    function cardHeight(q) {
      var p = cardParts(q);
      var h = 8 + 18 + 4 + p.ql.length * 16 + 5;
      p.rowH.forEach(function (rh) { h += rh + 3; });
      if (p.el) h += p.el.length * 14 + 10;
      if (p.wl) h += p.wl.length * 14 + 8;
      return h + 8;
    }

    function drawCard(q) {
      var st = mnQState(q);
      var x0 = PAD, w = W - PAD * 2;
      var innerW = w - 24;
      var p = cardParts(q);
      var h = cardHeight(q);
      var col = st === "ok" ? "#2E9E6B" : st === "bad" ? "#D9534F" : st === "na" ? "#C3CDD9" : "#E8A33D";
      ctx.save();
      ctx.fillStyle = st === "bad" ? "#FFFAFA" : "#FFFFFF";
      ctx.strokeStyle = st === "bad" ? "#F0D0D0" : "#E3E9F1"; ctx.lineWidth = 1;
      mnRound(ctx, x0, y, w, h, 10); ctx.fill(); ctx.stroke();
      ctx.fillStyle = col; mnRound(ctx, x0 + w - 4, y + 9, 4, h - 18, 2); ctx.fill();

      var tx = x0 + w - 13;
      ctx.fillStyle = st === "ok" ? "#E7F6EE" : st === "bad" ? "#FDECEC" : "#F1F4F8";
      mnRound(ctx, tx - 22, y + 7, 22, 16, 5); ctx.fill();
      ctx.fillStyle = col; ctx.textAlign = "center"; ctx.font = mnFont(800, 10);
      ctx.fillText(String(q.n), tx - 11, y + 19);
      var lbl = st === "ok" ? "صح" : st === "bad" ? "غلط" : st === "na" ? "متحلش" : "مقالي";
      ctx.font = mnFont(800, 9.5);
      var bw = ctx.measureText(lbl).width + 14;
      ctx.fillStyle = st === "ok" ? "#E7F6EE" : st === "bad" ? "#FDECEC" : st === "na" ? "#F1F4F8" : "#FFF6E6";
      mnRound(ctx, tx - 27 - bw, y + 7, bw, 16, 8); ctx.fill();
      ctx.fillStyle = st === "ok" ? "#14603C" : st === "bad" ? "#9E2B29" : st === "na" ? "#5B6B7F" : "#B4772A";
      ctx.fillText(lbl, tx - 27 - bw / 2, y + 19);
      ctx.textAlign = "left"; ctx.fillStyle = "#8A97A8"; ctx.font = mnFont(600, 9);
      ctx.fillText(window.marksText(q.points), x0 + 12, y + 19);

      var cy = y + 8 + 16 + 4;
      ctx.textAlign = "right"; ctx.fillStyle = "#22303F"; ctx.font = mnFont(700, 12);
      p.ql.forEach(function (t) { ctx.fillText(t, tx, cy + 11); cy += 16; });
      cy += 5;
      var colW = (innerW - 10) / 2;
      p.rows.forEach(function (pair, ri) {
        var rh = p.rowH[ri];
        pair.forEach(function (oi, ci) {
          if (oi < 0) return;
          var o = (q.options || [])[oi];
          if (o == null) return;
          var ox = ci === 0 ? x0 + w - 12 - colW : x0 + w - 12 - colW * 2 - 10;
          var isRight = oi === q.correct, isMine = oi === q.mine;
          ctx.fillStyle = isRight ? "#F1FBF5" : (isMine ? "#FDF2F2" : "#FCFDFF");
          ctx.strokeStyle = isRight ? "#B7E3C8" : (isMine ? "#F2C9C9" : "#E9EEF5"); ctx.lineWidth = 1;
          mnRound(ctx, ox, cy, colW, rh, 7); ctx.fill(); ctx.stroke();
          ctx.fillStyle = isRight ? "#2E9E6B" : (isMine ? "#D9534F" : "#EEF3FA");
          mnRound(ctx, ox + colW - 18, cy + (rh - 16) / 2, 18, 16, 5); ctx.fill();
          ctx.fillStyle = isRight || isMine ? "#FFFFFF" : "#5B6B7F";
          ctx.textAlign = "center"; ctx.font = mnFont(800, 9);
          ctx.fillText(mnLetters(oi), ox + colW - 9, cy + (rh - 16) / 2 + 12);
          ctx.textAlign = "right"; ctx.fillStyle = isRight ? "#14603C" : (isMine ? "#9E2B29" : "#33455A");
          ctx.font = mnFont(isMine ? 700 : 400, 10.5);
          p.opts[oi].forEach(function (t, li) { ctx.fillText(t, ox + colW - 23, cy + 12 + li * 14); });
          var flag = (isRight && isMine) ? "إجابته ✓" : isRight ? "الصح ✓" : isMine ? "إجابته ✗" : "";
          if (flag) {
            ctx.font = mnFont(800, 8.5);
            var fw = ctx.measureText(flag).width + 10;
            ctx.fillStyle = isRight ? "#DDF3E6" : "#FBE0E0";
            mnRound(ctx, ox + 5, cy + (rh - 14) / 2, fw, 14, 7); ctx.fill();
            ctx.fillStyle = isRight ? "#14603C" : "#9E2B29"; ctx.textAlign = "center";
            ctx.fillText(flag, ox + 5 + fw / 2, cy + (rh - 14) / 2 + 10);
            ctx.textAlign = "right";
          }
        });
        cy += rh + 3;
      });
      if (p.el) {
        ctx.font = mnFont(400, 10.5); ctx.fillStyle = "#33455A"; ctx.textAlign = "right";
        p.el.forEach(function (t) { ctx.fillText(t, tx - 6, cy + 11); cy += 14; });
        cy += 3;
      }
      if (p.wl) {
        ctx.font = mnFont(400, 10); ctx.fillStyle = "#40566C"; ctx.textAlign = "right";
        p.wl.forEach(function (t) { ctx.fillText(t, tx - 5, cy + 10); cy += 14; });
      }
      ctx.restore();
      y += h + 6;
    }

    function coverPage() {
      newPage("");
      brand();
      ctx.save();
      ctx.textAlign = "right"; ctx.fillStyle = "#0D2340"; ctx.font = mnFont(800, 19);
      ctx.fillText("إجابات الطلاب · " + examTitle, W - PAD, y + 14);
      y += 26;
      ctx.fillStyle = "#5B6B7F"; ctx.font = mnFont(400, 10.5);
      ctx.fillText(sheets.length + " طالب سلّموا · " + new Date().toLocaleDateString("ar-EG-u-nu-latn"), W - PAD, y + 10);
      y += 26;
      var cols = [["الاسم", 0.30], ["المجموعة", 0.18], ["الدرجة", 0.13], ["النسبة", 0.10], ["صح", 0.08], ["غلط", 0.08], ["فاضي", 0.08]];
      var tw = W - PAD * 2;
      // header row
      ctx.fillStyle = "#0D2340"; ctx.fillRect(PAD, y, tw, 24);
      var cx = W - PAD;
      ctx.fillStyle = "#FFFFFF"; ctx.font = mnFont(700, 10); ctx.textAlign = "center";
      cols.forEach(function (c) {
        var cw = tw * c[1];
        ctx.fillText(c[0], cx - cw / 2, y + 16);
        cx -= cw;
      });
      y += 24;
      ctx.font = mnFont(400, 10.5);
      sheets.forEach(function (s, i) {
        if (y > H - 120) { endPage(); newPage(""); y = PAD + 10; }
        if (i % 2) { ctx.fillStyle = "#F7FAFD"; ctx.fillRect(PAD, y, tw, 22); }
        var pct = s.total ? Math.round((s.score || 0) * 100 / s.total) : 0;
        var vals = [s.name || "", s.group || "", (s.score == null ? "—" : s.score + " / " + s.total), pct + "%",
          String(s.right || 0), String(s.wrong || 0), String(s.blank || 0)];
        cx = W - PAD;
        ctx.textAlign = "center"; ctx.fillStyle = "#22303F";
        vals.forEach(function (v, ci) {
          var cw = tw * cols[ci][1];
          ctx.font = mnFont(ci === 0 ? 700 : 400, 10.5);
          ctx.fillText(String(v).slice(0, 34), cx - cw / 2, y + 15);
          cx -= cw;
        });
        y += 22;
      });
      y += 14;
      ctx.textAlign = "right"; ctx.fillStyle = "#5B6B7F"; ctx.font = mnFont(400, 10);
      ctx.fillText("كل طالب ليه صفحة لوحده بعد الصفحة دي، فيها إجاباته سؤال سؤال.", W - PAD, y + 10);
      ctx.restore();
      endPage();
    }

    if (withCover && sheets.length) coverPage();
    sheets.forEach(function (s) {
      newPage(s.name || "");
      brand();
      studentHead(s, true);
      (s.questions || []).forEach(function (q) {
        var need = cardHeight(q);
        if (y + need > H - 40) { endPage(); newPage(s.name || ""); brand(); studentHead(s, false); }
        drawCard(q);
      });
      endPage();
    });
    return pages;
  }

  function mnJpegBytes(canvas) {
    var url = canvas.toDataURL("image/jpeg", 0.8);
    var b64 = url.split(",")[1];
    var bin = atob(b64), arr = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return arr;
  }

  function mnBuildPdf(canvases) {
    var parts = [], offsets = [], len = 0;
    function put(x) {
      var b = typeof x === "string" ? new TextEncoder().encode(x) : x;
      parts.push(b); len += b.length;
    }
    function obj(n, body, stream) {
      offsets[n] = len;
      put(n + " 0 obj\n" + body + "\n");
      if (stream) { put("stream\n"); put(stream); put("\nendstream\n"); }
      put("endobj\n");
    }
    var n = canvases.length;
    put("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
    var kids = [];
    for (var i = 0; i < n; i++) kids.push((3 + i * 3) + " 0 R");
    obj(1, "<< /Type /Catalog /Pages 2 0 R >>");
    obj(2, "<< /Type /Pages /Count " + n + " /Kids [" + kids.join(" ") + "] >>");
    for (var j = 0; j < n; j++) {
      var pageId = 3 + j * 3, contId = pageId + 1, imgId = pageId + 2;
      var c = canvases[j];
      var jpg = mnJpegBytes(c);
      obj(pageId, "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] " +
        "/Resources << /XObject << /Im0 " + imgId + " 0 R >> >> /Contents " + contId + " 0 R >>");
      var stream = "q 595.28 0 0 841.89 0 0 cm /Im0 Do Q";
      obj(contId, "<< /Length " + stream.length + " >>", new TextEncoder().encode(stream));
      obj(imgId, "<< /Type /XObject /Subtype /Image /Width " + c.width + " /Height " + c.height +
        " /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length " + jpg.length + " >>", jpg);
    }
    var total = 2 + n * 3;
    var xref = len;
    var x = "xref\n0 " + (total + 1) + "\n0000000000 65535 f \n";
    for (var k = 1; k <= total; k++) {
      x += ("0000000000" + (offsets[k] || 0)).slice(-10) + " 00000 n \n";
    }
    x += "trailer\n<< /Size " + (total + 1) + " /Root 1 0 R >>\nstartxref\n" + xref + "\n%%EOF\n";
    put(x);
    return new Blob(parts, { type: "application/pdf" });
  }

  function mnPdfFile(sheets, withCover, name) {
    return document.fonts.ready.then(function () {
      var pages = mnDrawSheets(sheets, withCover, MN.title || "امتحان");
      return mnBuildPdf(pages);
    }).then(function (blob) {
      return new File([blob], name, { type: "application/pdf" });
    });
  }

  function mnShare(sheets, withCover, btn) {
    if (!sheets || !sheets.length) { toast("مفيش إجابات للمشاركة"); return; }
    var base = String(MN.title || "امتحان").replace(/[\\/:*?"<>|]+/g, "-");
    var who = withCover ? "كل الطلاب" : String(sheets[0].name || "طالب").replace(/[\\/:*?"<>|]+/g, "-");
    var name = "إجابات - " + base + " - " + who + ".pdf";
    var label = btn ? btn.textContent : "";
    if (btn) { btn.disabled = true; btn.textContent = "بنجهّز…"; }
    mnPdfFile(sheets, withCover, name).then(function (file) {
      if (btn) { btn.disabled = false; btn.textContent = label; }
      downloadBlob(file, name);
      var canFiles = false;
      try { canFiles = !!(navigator.canShare && navigator.share && navigator.canShare({ files: [file] })); } catch (e) { canFiles = false; }
      if (canFiles) {
        navigator.share({ files: [file], title: name }).catch(function () {});
        toast("الملف اتنزّل، واختار واتساب من قايمة المشاركة");
        return;
      }
      toast("الملف اتنزّل · هنفتح واتساب ترفقه في الشات اللي تختاره");
      window.open("https://wa.me/", "_blank");
    }).catch(function () {
      if (btn) { btn.disabled = false; btn.textContent = label; }
      toast("مقدرناش نجهّز ملف المشاركة");
    });
  }

  /* ---------- إصدار PDF للامتحان ---------- */
  var AR = ["أ", "ب", "ج", "د", "هـ", "و"];

  function examPrintHTML(d, withAnswers) {
    d = d || {};
    var qs = (d.questions || []).filter(function (q) { return q && String(q.q || "").trim(); });
    var total = qs.reduce(function (a, q) { return a + Math.max(1, q.points || 1); }, 0);
    var title = d.title || "امتحان";
    var css = ''
      + '@font-face{font-family:Cairo;font-weight:400 800;src:url("' + new URL("assets/fonts/cairo-arabic.woff2", location.href).href + '") format("woff2");}'
      + '*{box-sizing:border-box}'
      + 'body{font-family:Cairo,system-ui,sans-serif;direction:rtl;margin:0;color:#16202d;background:#fff}'
      + '.sheet{max-width:820px;margin:0 auto;padding:26px 22px 40px}'
      + '.phead{display:flex;align-items:center;gap:12px;border-bottom:2px solid #0d2340;padding-bottom:12px;margin-bottom:14px}'
      + '.plogo{width:52px;height:52px;border-radius:14px;background:#0d2340;color:#f2b75c;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:26px;flex:0 0 auto}'
      + '.pwho b{display:block;font-size:17px}'
      + '.pwho span{display:block;font-size:12px;color:#5b6b7f}'
      + 'h1{font-size:22px;margin:10px 0 6px}'
      + '.pfacts{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 8px}'
      + '.pfacts span{background:#f2f6fb;border:1px solid #e3e9f1;border-radius:999px;padding:4px 10px;font-size:12px;font-weight:700;color:#0d2340}'
      + '.pnote{font-size:12.5px;color:#5b6b7f;margin:0 0 14px}'
      + '.q{border:1px solid #e3e9f1;border-radius:12px;padding:12px 14px;margin:0 0 10px;page-break-inside:avoid}'
      + '.qn{font-weight:800;color:#1f5fae;font-size:13px}'
      + '.qt{font-size:14.5px;line-height:1.9;margin:4px 0 8px}'
      + '.qimg{max-width:100%;border-radius:8px;margin:6px 0}'
      + '.opts{display:grid;grid-template-columns:1fr 1fr;gap:6px 14px}'
      + '.opt{font-size:13.5px;line-height:1.8;display:flex;gap:6px}'
      + '.opt i{font-style:normal;font-weight:800;color:#7a8798;min-width:16px}'
      + '.right{background:#e7f6ee;border-radius:8px;padding:2px 8px}'
      + '.key{margin-top:16px;border-top:2px solid #0d2340;padding-top:10px}'
      + '.key h2{font-size:16px;margin:0 0 8px}'
      + '.key table{width:100%;border-collapse:collapse;font-size:13px}'
      + '.key td{border:1px solid #e3e9f1;padding:5px 7px;text-align:center}'
      + '.foot{margin-top:18px;font-size:11.5px;color:#7a8798;text-align:center}'
      + '@media print{body{background:#fff}.sheet{padding:0}@page{size:A4;margin:14mm}}';

    var body = ''
      + '<div class="sheet">'
      + '<div class="phead"><div class="plogo">ع</div><div class="pwho"><b>م. عبدالناصر حنفي</b>'
      + '<span>الأحياء والجيولوجيا · الصف الثالث الثانوي</span></div></div>'
      + '<h1>' + esc(title) + '</h1>'
      + '<div class="pfacts"><span>' + qs.length + ' سؤال</span><span>' + total + ' درجة</span>'
      + (d.duration ? '<span>' + window.durText(d.duration) + '</span>' : "")
      + (withAnswers ? '<span>نسخة المدرس · بمفتاح التصحيح</span>' : '<span>نسخة الطالب</span>') + '</div>'
      + (d.note ? '<p class="pnote">' + esc(d.note) + '</p>' : "")
      + '<p class="pnote">الاسم: ......................................... &nbsp;&nbsp; المجموعة: .........................................</p>';

    qs.forEach(function (q, i) {
      var opts = q.options || [];
      var type = q.type || "mcq";
      body += '<div class="q"><div class="qn">سؤال ' + (i + 1) + '</div>'
        + '<div class="qt">' + esc(q.q || "") + '</div>'
        + (q.image ? '<img class="qimg" src="' + q.image + '" alt="">' : "");
      if (type === "essay") {
        body += '<div class="qt" style="color:#7a8798">إجابة مقالية:</div>'
          + '<div style="border-bottom:1px solid #e3e9f1;height:22px"></div>'
          + '<div style="border-bottom:1px solid #e3e9f1;height:22px;margin-top:10px"></div>'
          + '<div style="border-bottom:1px solid #e3e9f1;height:22px;margin-top:10px"></div>';
      } else {
        body += '<div class="opts">' + opts.map(function (o, j) {
          var right = withAnswers && Number(q.correct) === j;
          return '<div class="opt' + (right ? ' right' : '') + '"><i>' + (AR[j] || (j + 1)) + ')</i><span>' + esc(o) + '</span></div>';
        }).join("") + '</div>';
      }
      body += '</div>';
    });

    if (withAnswers) {
      var rows = qs.map(function (q, i) {
        if ((q.type || "mcq") === "essay") return '<td>مقالي</td>';
        var c = Number(q.correct);
        return '<td>' + (c >= 0 ? (AR[c] || (c + 1)) : "—") + '</td>';
      });
      body += '<div class="key"><h2>مفتاح التصحيح</h2><table><tr>' +
        qs.map(function (q, i) { return '<td><b>' + (i + 1) + '</b></td>'; }).join("") + '</tr><tr>' +
        rows.join("") + '</tr></table></div>';
    }

    body += '<div class="foot">م. عبدالناصر حنفي · الأحياء سهلة… متصعبهاش</div></div>';

    return '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8">'
      + '<title>' + esc(title) + '</title><style>' + css + '</style></head><body>' + body + '</body></html>';
  }

  function printExam(withAnswers) {
    if (!EM.data || !(EM.data.questions || []).length) { toast("الامتحان مفيش فيه أسئلة"); return; }
    var w = window.open("", "_blank");
    if (!w) { toast("المتصفح منع فتح نافذة الطباعة · اسمح بالنوافذ المنبثقة"); return; }
    w.document.open();
    w.document.write(examPrintHTML(EM.data, withAnswers));
    w.document.close();
    setTimeout(function () { try { w.focus(); w.print(); } catch (e) {} }, 700);
    toast(withAnswers ? "جهزنا نسخة المدرس بمفتاح التصحيح" : "جهزنا نسخة الطالب");
  }

  /* ---------- تحميل كل النتايج (تراكمي) ---------- */
  function exportAllResults() {
    var btn = $("#exam-all-results");
    if (btn) { btn.disabled = true; btn.textContent = "بنجهّز…"; }
    window.REMOTE.adminAllExamResults(DB.pw).then(function (rows) {
      rows = rows || [];
      if (btn) { btn.disabled = false; btn.textContent = "تحميل كل النتايج"; }
      if (!rows.length) { toast("مفيش نتايج متسجلة لسه"); return; }
      var head = [["الامتحان", "الحالة", "الاسم", "المجموعة", "الكود", "الدرجة", "من", "النسبة %", "وقت التسليم", "تسليم تلقائي"]];
      var body = rows.map(function (x) {
        return [String(x.exam || ""), x.archived ? "مؤرشف" : "منشور", String(x.name || ""), String(x.group || ""),
          String(x.code || ""), x.score == null ? "" : x.score, x.total == null ? "" : x.total,
          x.pct == null ? "" : x.pct, x.at ? fmtWhen(x.at) : "", x.auto ? "وقت خلص" : ""];
      });
      var byExam = {};
      rows.forEach(function (x) {
        var k = x.exam + (x.archived ? " (مؤرشف)" : "");
        if (!byExam[k]) byExam[k] = { n: 0, sum: 0, best: null, worst: null };
        var o = byExam[k];
        o.n++;
        if (x.pct != null) {
          o.sum += x.pct;
          if (o.best === null || x.pct > o.best) o.best = x.pct;
          if (o.worst === null || x.pct < o.worst) o.worst = x.pct;
        }
      });
      var sum = [["الامتحان", "عدد اللي سلّموا", "متوسط النسبة %", "أعلى نسبة %", "أقل نسبة %"]];
      Object.keys(byExam).forEach(function (k) {
        var o = byExam[k];
        sum.push([k, o.n, o.n ? Math.round(o.sum / o.n) : "", o.best == null ? "" : o.best, o.worst == null ? "" : o.worst]);
      });
      var stamp = new Date().toLocaleDateString("ar-EG-u-nu-latn").replace(/\//g, "-");
      var blob = window.XLSXW.build([
        { name: "ملخص الامتحانات", rows: sum },
        { name: "كل النتايج", rows: head.concat(body) }
      ]);
      window.XLSXW.save("النتايج التراكمية - " + stamp + ".xlsx", blob);
      toast("اتنزّل ملف النتايج التراكمية (" + rows.length + " نتيجة)");
    }).catch(function () {
      if (btn) { btn.disabled = false; btn.textContent = "تحميل كل النتايج"; }
      toast("مقدرناش نجهّز الملف");
    });
  }

  if ($("#exam-all-results")) {
    $("#exam-all-results").addEventListener("click", exportAllResults);
  }

  if ($("#exam-new")) {
    $("#exam-new").addEventListener("click", function () { renderExamEditor(blankExam()); });
    $("#exam-list").addEventListener("click", function (e) {
      var b = e.target.closest("[data-em]");
      if (!b) return;
      var row = b.closest(".em-row");
      var id = row.getAttribute("data-id");
      var act = b.getAttribute("data-em");
      if (act === "edit") {
        window.REMOTE.adminExamGet(DB.pw, id).then(function (d) {
          if (!d || !d.ok) { toast("مقدرناش نفتح الامتحان"); return; }
          renderExamEditor(d);
        }).catch(function () { toast("مقدرناش نفتح الامتحان"); });
      } else if (act === "toggle") {
        var cur = (EM.list || []).filter(function (x) { return x.id === id; })[0] || {};
        var makeActive = !cur.active;
        window.REMOTE.adminExamSetActive(DB.pw, id, makeActive).then(function (res) {
          if (makeActive && res && res.ok === false) {
            toast(res.reason === "no_key"
              ? "فيه أسئلة من غير إجابة صح: " + (res.missing || []).map(function (n) { return "س " + n; }).join("، ")
              : "الامتحان مفيش فيه أسئلة لسه");
            loadExams();
            return;
          }
          toast(makeActive ? "الامتحان بقى ظاهر للطلبة" : "الامتحان اتخفي عن الطلبة");
          loadExams();
        }).catch(function () { toast("مقدرناش نغيّر حالة الامتحان"); });
      } else if (act === "del") {
        var row2 = (EM.list || []).filter(function (x) { return x.id === id; })[0] || {};
        var name = row2.title || "امتحان من غير اسم";
        if (!confirm("هتحذف «" + name + "» من قايمة الامتحانات.\n\nالامتحان هيتشال من قايمة الطلبة، والنتايج هتفضل محفوظة في الأرشيف.\n\nتحذف؟")) return;
        window.REMOTE.adminExamDelete(DB.pw, id, true).then(function (r) {
          toast("الامتحان اتشال من قايمة الطلبة، ونتايجه محفوظة في الأرشيف");
          loadExams();
        }).catch(function () { toast("مقدرناش نحذف"); });
      } else if (act === "qr") {
        openQrModal(id);
      } else if (act === "post") {
        openPosterModal(id);
      }
    });
  }

  /* ---------- بوست الإعلان ---------- */
  var POSTER = { id: "", data: null, blob: null };

  function openPosterModal(id) {
    var row = (EM.list || []).filter(function (x) { return x.id === id; })[0] || {};
    window.REMOTE.adminExamLink(DB.pw, id).then(function (r) {
      if (!r || !r.ok) { toast("مقدرناش نجيب لينك الامتحان"); return; }
      POSTER.id = id;
      POSTER.blob = null;
      POSTER.data = {
        title: row.title || "امتحان",
        minutes: row.duration || 0,
        count: row.questions || 0,
        date: row.opens_at ? fmtWhen(row.opens_at) : "",
        link: qrBase() + "?t=" + encodeURIComponent(r.token || "")
      };
      renderPosterModal();
    }).catch(function () { toast("مقدرناش نجيب لينك الامتحان"); });
  }

  function closePosterModal() {
    var m = document.getElementById("poster-modal");
    if (m) m.remove();
  }

  function posterMessage() {
    return window.Poster.message(POSTER.data);
  }

  function posterFileName(ext) {
    var t = (POSTER.data && POSTER.data.title ? POSTER.data.title : "امتحان").replace(/[\\/:*?"<>|]+/g, "-");
    return "اعلان-" + t + "." + ext;
  }

  function paintPoster() {
    var cv = document.getElementById("poster-cv");
    if (!cv || !window.Poster) return Promise.resolve();
    return window.Poster.ready().then(function () {
      window.Poster.draw(cv.getContext("2d"), POSTER.data);
      return new Promise(function (res) {
        cv.toBlob(function (b) { POSTER.blob = b; res(b); }, "image/png", 0.95);
      });
    });
  }

  function downloadBlob(blob, name) {
    var u = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = u; a.setAttribute("download", name);
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(u); a.remove(); }, 2500);
  }

  function renderPosterModal() {
    closePosterModal();
    var wrap = document.createElement("div");
    wrap.id = "poster-modal";
    wrap.className = "qr-modal";
    wrap.innerHTML =
      '<div class="qr-box poster-box" role="dialog" aria-modal="true" aria-label="بوست الإعلان">' +
        '<div class="qr-head"><b>بوست الإعلان</b>' +
          '<button type="button" class="qr-x" id="poster-close" aria-label="إغلاق">×</button></div>' +
        '<div class="poster-prev"><canvas id="poster-cv" width="1080" height="1080"></canvas></div>' +
        '<label class="poster-field"><span>الميعاد (زي ما هيظهر في البوست)</span>' +
          '<input type="text" id="poster-date" value="' + esc(POSTER.data.date || "") + '" placeholder="مثال: الجمعة 12 ديسمبر · 8 مساءً"></label>' +
        '<div class="qr-actions">' +
          '<button type="button" class="btn btn-primary btn-sm" id="poster-share">مشاركة</button>' +
          '<button type="button" class="btn btn-line btn-sm" id="poster-dl">تحميل الصورة</button>' +
          '<button type="button" class="btn btn-line btn-sm" id="poster-copy">نسخ النص</button>' +
          '<button type="button" class="btn btn-line btn-sm" id="poster-txt">تحميل النص</button>' +
          '<button type="button" class="btn btn-line btn-sm" id="poster-wa">واتساب</button>' +
          '<button type="button" class="btn btn-line btn-sm" id="poster-tg">تليجرام</button>' +
        "</div>" +
        '<p class="qr-hint">الصورة 1080×1080 جاهزة للواتساب والتليجرام. زرار «مشاركة» بيبعت الصورة والنص مع بعض على أي جروب. لو الجهاز مش بيدعم المشاركة، نزّل الصورة وانسخ النص.</p>' +
      "</div>";
    document.body.appendChild(wrap);
    document.getElementById("poster-close").addEventListener("click", closePosterModal);
    wrap.addEventListener("click", function (e) { if (e.target === wrap) closePosterModal(); });

    var dateIn = document.getElementById("poster-date");
    var tmr = null;
    dateIn.addEventListener("input", function () {
      POSTER.data.date = dateIn.value;
      if (tmr) clearTimeout(tmr);
      tmr = setTimeout(function () { paintPoster(); }, 350);
    });

    paintPoster();

    document.getElementById("poster-dl").addEventListener("click", function () {
      var go = function (b) { if (b) { downloadBlob(b, posterFileName("png")); toast("اتنزّلت صورة الإعلان"); } };
      if (POSTER.blob) go(POSTER.blob);
      else paintPoster().then(go);
    });

    document.getElementById("poster-copy").addEventListener("click", function () {
      var txt = posterMessage();
      var done = function () { toast("اتنسخ نص الرسالة"); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(done).catch(done);
      else done();
    });

    document.getElementById("poster-txt").addEventListener("click", function () {
      downloadBlob(new Blob([posterMessage()], { type: "text/plain;charset=utf-8" }), posterFileName("txt"));
      toast("اتنزّل نص الرسالة");
    });

    document.getElementById("poster-share").addEventListener("click", function () {
      var txt = posterMessage();
      var send = function (blob) {
        if (!blob) { window.open("https://wa.me/?text=" + encodeURIComponent(txt), "_blank"); return; }
        var file = null;
        try { file = new File([blob], posterFileName("png"), { type: "image/png" }); } catch (e) {}
        if (file && navigator.canShare && navigator.canShare({ files: [file] }) && navigator.share) {
          navigator.share({ files: [file], text: txt }).catch(function () {});
        } else if (navigator.share) {
          navigator.share({ text: txt }).catch(function () {});
        } else {
          window.open("https://wa.me/?text=" + encodeURIComponent(txt), "_blank");
        }
      };
      if (POSTER.blob) send(POSTER.blob);
      else paintPoster().then(send);
    });

    document.getElementById("poster-wa").addEventListener("click", function () {
      window.open("https://wa.me/?text=" + encodeURIComponent(posterMessage()), "_blank");
    });

    document.getElementById("poster-tg").addEventListener("click", function () {
      var link = (POSTER.data && POSTER.data.link) || "";
      window.open("https://t.me/share/url?url=" + encodeURIComponent(link) + "&text=" + encodeURIComponent(posterMessage()), "_blank");
    });
  }

  /* ---------- الامتحان المفتوح ---------- */
  function openLinkFor(lessonId) {
    try { return new URL("open.html?l=" + encodeURIComponent(lessonId), location.href).href; }
    catch (e) { return "open.html?l=" + lessonId; }
  }
  function renderOpenPanel() {
    var panel = $("#open-exam");
    if (!panel) return;
    var l = qPick.lessonId ? findLesson(qPick.chapterId, qPick.lessonId) : null;
    var toggle = $("#open-toggle"), state = $("#open-state"), row = $("#open-link-row");
    var listBox = $("#open-attempts");
    if (!l) { panel.hidden = true; return; }
    panel.hidden = false;
    toggle.checked = !!l.open;
    state.textContent = l.open ? "مفتوح" : "مقفول";
    state.classList.toggle("on", !!l.open);
    if (l.open) {
      row.hidden = false;
      $("#open-link").value = openLinkFor(l.id);
      $("#open-visit").href = openLinkFor(l.id);
    } else {
      row.hidden = true;
      $("#open-link").value = "";
    }
    if (!dbOn()) {
      listBox.innerHTML = '<p class="muted">المحاولات بتظهر بعد ما اللوحة تتصل بالسيرفر.</p>';
      return;
    }
    listBox.innerHTML = '<p class="muted">بنجيب المحاولات…</p>';
    window.REMOTE.openResults(DB.pw, 300).then(function (rows) {
      rows = (rows || []).filter(function (r) { return r.lesson_id === l.id; });
      if (!rows.length) {
        listBox.innerHTML = '<div class="open-attempts-head"><h4>نتايج الامتحان</h4>' +
          '<span class="pill-empty">مفيش نتايج لسه</span></div>' +
          '<p class="muted">أول ما حد يفتح اللينك ويحل، محاولته تظهر هنا.</p>';
        return;
      }
      var done = rows.filter(function (r) { return r.done; });
      var avg = done.length ? Math.round(done.reduce(function (a, r) { return a + (r.total ? (r.score / r.total) * 100 : 0); }, 0) / done.length) : 0;
      listBox.innerHTML = '<div class="open-attempts-head"><h4>نتايج الامتحان <span class="cnt" dir="ltr">' + rows.length + "</span></h4>" +
        (done.length ? '<span class="pill-empty">متوسط ' + avg + "% · " + done.length + " مسلّمة</span>" : "") +
        '<button class="btn btn-line btn-sm" type="button" id="open-clear">مسح نتايج الدرس</button></div>' +
        '<div class="oa-scroll"><table class="oa-table"><thead><tr>' +
          "<th>الاسم</th><th>المجموعة</th><th>الدرجة</th><th>بدأ</th><th>سلّم</th><th>المدة</th><th></th>" +
        "</tr></thead><tbody>" + rows.map(function (r) {
          var scoreCell = r.done ? '<b dir="ltr">' + r.score + " / " + r.total + "</b>" : '<span class="tag-open">ما سلّمش</span>';
          return '<tr data-id="' + r.id + '">' +
            '<td data-label="الاسم">' + esc(r.name || "—") + "</td>" +
            '<td data-label="المجموعة">' + esc(r.group_name || "—") + "</td>" +
            '<td data-label="الدرجة">' + scoreCell + "</td>" +
            '<td data-label="بدأ">' + fmtWhen(r.started_at) + "</td>" +
            '<td data-label="سلّم">' + (r.done ? fmtWhen(r.submitted_at) : "—") + "</td>" +
            '<td data-label="المدة">' + (r.seconds === null || r.seconds === undefined ? "—" : fmtDur(r.seconds)) + "</td>" +
            '<td><button type="button" class="ic danger" data-oa="del" title="حذف المحاولة">✕ حذف</button></td></tr>';
        }).join("") + "</tbody></table></div>";

      $("#open-clear").addEventListener("click", function () {
        if (!confirm("تمسح كل نتايج الامتحان للدرس ده؟")) return;
        window.REMOTE.clearOpenResults(DB.pw, l.id).then(function () { toast("اتمسحت المحاولات"); renderOpenPanel(); })
          .catch(function () { toast("مقدرناش نمسح المحاولات"); });
      });
      listBox.querySelectorAll("[data-oa='del']").forEach(function (b) {
        b.addEventListener("click", function () {
          var tr = b.closest("tr"), id = tr.getAttribute("data-id");
          if (!confirm("تحذف المحاولة دي؟")) return;
          window.REMOTE.deleteOpenResult(DB.pw, id).then(function () { tr.remove(); toast("اتحذفت المحاولة"); })
            .catch(function () { toast("مقدرناش نحذف المحاولة"); });
        });
      });
    }).catch(function () {
      listBox.innerHTML = '<p class="muted">مقدرناش نجيب المحاولات دلوقتي.</p>';
    });
  }

  if ($("#open-toggle")) {
    $("#open-toggle").addEventListener("change", function (e) {
      var l = qPick.lessonId ? findLesson(qPick.chapterId, qPick.lessonId) : null;
      if (!l) return;
      var on = e.target.checked;
      l.open = on;
      $("#open-state").textContent = on ? "مفتوح" : "مقفول";
      $("#open-state").classList.toggle("on", on);
      if (on) { $("#open-link-row").hidden = false; $("#open-link").value = openLinkFor(l.id); $("#open-visit").href = openLinkFor(l.id); }
      else { $("#open-link-row").hidden = true; $("#open-link").value = ""; }
      if (!dbOn()) { toast("محتاج اتصال بالسيرفر عشان التغيير يتحفظ"); return; }
      window.REMOTE.setOpenExam(DB.pw, l.id, on, true).then(function () {
        toast(on ? "الامتحان المفتوح اتشغّل" : "الامتحان المفتوح اتقفل");
      }).catch(function () {
        l.open = !on; e.target.checked = !on;
        $("#open-state").textContent = l.open ? "مفتوح" : "مقفول";
        $("#open-state").classList.toggle("on", !!l.open);
        $("#open-link-row").hidden = !l.open;
        toast("مقدرناش نحفظ التغيير");
      });
    });
    $("#open-copy").addEventListener("click", function () {
      var inp = $("#open-link");
      if (!inp.value) return;
      var done = function () { toast("اتنسخ اللينك"); };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(inp.value).then(done).catch(function () { inp.select(); document.execCommand("copy"); done(); });
      } else { inp.select(); document.execCommand("copy"); done(); }
    });
  }

  function onQuestionChange(e) {
    var l = findLesson(qPick.chapterId, qPick.lessonId);
    if (!l) return;
    var card = e.target.closest(".q-edit");
    if (!card) return;
    var q = l.questions[Number(card.getAttribute("data-q"))];
    if (!q) return;
    if (e.target.getAttribute("data-f") === "type") {
      setQType(q, e.target.value);
      persist();
      renderQuestions();
      return;
    }
    qFieldApply(q, card, e.target);
    persist();
  }

  function onQuestionClick(e) {
    var b = e.target.closest("[data-act='q-del'],[data-f='del']");
    if (!b) return;
    var l = findLesson(qPick.chapterId, qPick.lessonId);
    var card = e.target.closest(".q-edit");
    var qi = Number(card.getAttribute("data-q"));
    if (!confirm("تحذف السؤال ده؟")) return;
    l.questions.splice(qi, 1);
    persist("اتحذف السؤال");
    renderQuestions();
  }

  /* ---------- البيانات ---------- */
  $("#export-json").addEventListener("click", function () {
    var blob = new Blob([window.Content.exportJSON()], { type: "application/json" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "platform-content.json";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1500);
    toast("اتنزّل ملف المحتوى");
  });

  $("#import-file").addEventListener("change", function (e) {
    var file = e.target.files && e.target.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var obj = JSON.parse(reader.result);
        if (!obj || !Array.isArray(obj.chapters)) throw new Error("bad");
        state = obj;
        persist("تم استيراد المحتوى");
        openPanel();
      } catch (err) {
        toast("الملف مش صالح، لازم يكون JSON فيه chapters");
      }
      e.target.value = "";
    };
    reader.readAsText(file);
  });

  $("#reset-json").addEventListener("click", function () {
    if (!confirm("هيتمسح كل تعديل ويرجع المحتوى الأصلي. متأكد؟")) return;
    window.Content.reset();
    state = deep(window.Content.get());
    persist("رجعنا النسخة الأصلية");
    renderChapters(); fillPickers(); renderQuestions();
  });

  /* ---------- تصحيح المقالي ---------- */
  function refreshGradeBadge() {
    if (!dbOn()) return;
    window.REMOTE.adminPendingEssays(DB.pw).then(function (rows) {
      paintGradeBadge((rows || []).length);
    }).catch(function () {});
  }
  function paintGradeBadge(n) {
    var b = $("#grade-badge");
    if (!b) return;
    b.textContent = n;
    b.hidden = !n;
  }
  function loadGrading() {
    try { loadAutoGrading(); } catch (e) {}
    var box = $("#grade-list");
    if (!box) return;
    if (!dbOn()) { box.innerHTML = '<div class="panel"><p>التصحيح محتاج اتصال بالسيرفر.</p></div>'; return; }
    box.innerHTML = '<p class="muted">بنجيب الإجابات…</p>';
    window.REMOTE.adminPendingEssays(DB.pw).then(function (rows) {
      rows = rows || [];
      paintGradeBadge(rows.length);
      if (!rows.length) {
        box.innerHTML = '<div class="empty-grade"><div class="eg-ic">' + "✓" + "</div>" +
          "<h3>مفيش إجابات مستنية التصحيح</h3>" +
          "<p>أول ما طالب يسلّم سؤال مقالي، هتلاقيه هنا وبتديه درجة.</p></div>";
        return;
      }
      box.innerHTML = rows.map(function (r, i) {
        return '<article class="grade-card" data-i="' + i + '">' +
          '<div class="gc-top"><div class="gc-who"><b>' + esc(r.who) + "</b>" +
            (r.code ? ' <span class="gc-code" dir="ltr">' + esc(r.code) + "</span>" : "") +
            '<p class="gc-meta">' + esc(r.title) + " · سؤال " + (r.index + 1) + " · " + esc(fmtWhen(r.at)) + "</p></div>" +
            '<span class="gc-max" dir="ltr">' + r.points + " درجة</span></div>" +
          '<p class="gc-q">' + esc(r.question) + "</p>" +
          '<div class="gc-answer">' + esc(r.text) + "</div>" +
          '<div class="gc-form">' +
            '<label class="gc-score"><span>الدرجة من ' + r.points + "</span>" +
              '<input type="number" min="0" max="' + r.points + '" value="' + r.points + '" dir="ltr"></label>' +
            '<input type="text" class="gc-note" placeholder="ملاحظة للطالب (اختياري)">' +
            '<button type="button" class="btn btn-primary btn-sm" data-grade="save">حفظ الدرجة</button>' +
          "</div></article>";
      }).join("");
      box.onclick = function (e) {
        var b = e.target.closest("[data-grade='save']");
        if (!b) return;
        var card = b.closest(".grade-card");
        var r = rows[Number(card.getAttribute("data-i"))];
        var sc = Number(card.querySelector(".gc-score input").value) || 0;
        var note = (card.querySelector(".gc-note").value || "").trim();
        b.disabled = true; b.textContent = "بنحفظ…";
        window.REMOTE.adminGradeEssay(DB.pw, r.kind, r.row, r.index, sc, note).then(function (res) {
          if (!res || !res.ok) { b.disabled = false; b.textContent = "حفظ الدرجة"; toast("مقدرناش نحفظ"); return; }
          card.classList.add("graded");
          card.querySelector(".gc-form").innerHTML = '<p class="gc-done">' + "✓" + " اتصححت · الدرجة " +
            '<b dir="ltr">' + res.score + " / " + res.total + "</b>" +
            (res.pending ? " · فاضل " + res.pending : "") + "</p>";
          toast("اتحفظت الدرجة");
          paintGradeBadge(box.querySelectorAll(".grade-card:not(.graded)").length);
        }).catch(function () {
          b.disabled = false; b.textContent = "حفظ الدرجة"; toast("مقدرناش نحفظ");
        });
      };
    }).catch(function () { box.innerHTML = '<p class="muted">مقدرناش نجيب الإجابات.</p>'; });
  }

  /* ---------- مراجعة التصحيح التلقائي ---------- */
  function loadAutoGrading() {
    var box = $("#grade-auto-list");
    if (!box) return;
    if (!dbOn()) { box.innerHTML = ""; return; }
    box.innerHTML = '<p class="muted">بنجيب الدرجات اللي اتحسبت لوحدها…</p>';
    window.REMOTE.adminEssayAutoList(DB.pw, null, false).then(function (rows) {
      rows = rows || [];
      if (!rows.length) {
        box.innerHTML = '<div class="empty-grade"><div class="eg-ic">✓</div>' +
          "<h3>مفيش درجات تلقائية لسه</h3>" +
          "<p>أول ما طالب يسلّم سؤال مقالي معمول له نقاط تصحيح، درجته بتتحسب لوحدها وتظهر هنا للمراجعة.</p></div>";
        return;
      }
      box.innerHTML = rows.map(function (r, i) {
        var low = r.points ? (r.score / r.points) < 0.5 : false;
        return '<article class="grade-card auto' + (low ? " low" : "") + '" data-i="' + i + '">' +
          '<div class="gc-top"><div class="gc-who"><b>' + esc(r.who) + "</b>" +
            (r.group_name ? ' <span class="gc-code">' + esc(r.group_name) + "</span>" : "") +
            '<p class="gc-meta">' + esc(r.title) + " · سؤال " + (r.index + 1) + " · " + esc(fmtWhen(r.at)) + "</p></div>" +
            '<span class="gc-max" dir="ltr">' + r.score + " / " + r.points + "</span></div>" +
          '<p class="gc-q">' + esc(r.question) + "</p>" +
          '<div class="gc-answer">' + esc(r.text || "") + "</div>" +
          '<p class="gc-auto-note">' + (r.auto ? "تصحيح تلقائي" : "تصحيح يدوي") +
            (r.points_total ? " · " + (r.matched || 0) + " من " + r.points_total + " نقطة" : "") + "</p>" +
          '<div class="gc-form">' +
            '<label class="gc-score"><span>عدّل الدرجة من ' + r.points + "</span>" +
              '<input type="number" min="0" max="' + r.points + '" value="' + r.score + '" dir="ltr"></label>' +
            '<input type="text" class="gc-note" placeholder="ملاحظة للطالب (اختياري)" value="' + esc(r.note || "") + '">' +
            '<button type="button" class="btn btn-primary btn-sm" data-grade="save">حفظ الدرجة</button>' +
          "</div></article>";
      }).join("");
      box.onclick = function (e) {
        var b = e.target.closest("[data-grade='save']");
        if (!b) return;
        var card = b.closest(".grade-card");
        var r = rows[Number(card.getAttribute("data-i"))];
        var sc = Number(card.querySelector(".gc-score input").value) || 0;
        var note = (card.querySelector(".gc-note").value || "").trim();
        b.disabled = true; b.textContent = "بنحفظ…";
        window.REMOTE.adminGradeEssay(DB.pw, r.kind, r.row, r.index, sc, note).then(function (res) {
          if (!res || !res.ok) { b.disabled = false; b.textContent = "حفظ الدرجة"; toast("مقدرناش نحفظ"); return; }
          card.querySelector(".gc-max").textContent = sc + " / " + r.points;
          card.classList.remove("low");
          if (r.points && (sc / r.points) < 0.5) card.classList.add("low");
          b.disabled = false; b.textContent = "حفظ الدرجة";
          toast("اتحفظت الدرجة");
        }).catch(function () { b.disabled = false; b.textContent = "حفظ الدرجة"; toast("مقدرناش نحفظ"); });
      };
    }).catch(function () { box.innerHTML = '<p class="muted">مقدرناش نجيب الدرجات.</p>'; });
    var run = $("#grade-auto-run");
    if (run && !run.onclick) {
      run.onclick = function () {
        if (!dbOn()) { toast("محتاج اتصال بالسيرفر"); return; }
        run.disabled = true;
        window.REMOTE.adminEssayAutograde(DB.pw, null).then(function (res) {
          run.disabled = false;
          toast(res && res.graded ? "اتصحح " + res.graded + " إجابة تلقائيًا" : "مفيش حاجة مستنية التصحيح");
          loadGrading();
          try { refreshGradeBadge(); } catch (e) {}
        }).catch(function () { run.disabled = false; toast("مقدرناش نصحح"); });
      };
    }
  }

  /* ---------- إشعارات الموبايل ---------- */
  function initPushCard() {
    var box = $("#push-card");
    if (!box) return;
    var st = $("#push-state"), on = $("#push-on"), test = $("#push-test");
    function paint(ok, text) {
      if (st) { st.textContent = text; st.className = "pb-state" + (ok ? " ok" : ""); }
      var granted = window.PUSH && window.PUSH.permission() === "granted";
      if (on) on.hidden = granted;
      if (test) test.hidden = !(granted || ok);
    }
    if (!window.PUSH || !window.PUSH.supported()) {
      paint(false, "المتصفح ده مش بيدعم الإشعارات — افتح اللوحة من كروم على الموبايل.");
      if (on) on.hidden = true;
      return;
    }
    var perm = window.PUSH.permission();
    if (perm === "granted") paint(true, "الإشعارات مفعّلة على الجهاز ده.");
    else if (perm === "denied") {
      paint(false, "الإشعارات مرفوضة من إعدادات المتصفح — افتح إعدادات الموقع وفعّلها.");
      if (on) on.hidden = true;
    } else paint(false, "لسه مشغّلتهاش على الجهاز ده.");
    if (window.REMOTE && window.REMOTE.adminPushStatus && dbOn()) {
      window.REMOTE.adminPushStatus(DB.pw).then(function (r) {
        if (!r || !r.ok) return;
        if (r.teacher_subs > 0) {
          paint(true, window.PUSH.permission() === "granted"
            ? "الإشعارات مفعّلة على " + r.teacher_subs + " جهاز."
            : "الإشعارات مفعّلة على " + r.teacher_subs + " جهاز تاني — لو ده جهاز جديد دوس «شغّل الإشعارات».");
        }
      }).catch(function () {});
    }
    if (on) {
      on.onclick = function () {
        on.disabled = true;
        on.textContent = "بنشغّل…";
        window.PUSH.enable({ role: "teacher", password: DB.pw }).then(function (r) {
          on.disabled = false;
          on.textContent = "شغّل الإشعارات";
          if (r && r.ok) { paint(true, "الإشعارات مفعّلة على الجهاز ده."); toast("تمام، الإشعارات شغالة"); return; }
          if (r && r.reason === "denied") { paint(false, "لازم تسمح بالإشعارات من نافذة المتصفح."); toast("لازم تسمح بالإشعارات"); return; }
          toast("مقدرناش نشغّل الإشعارات على المتصفح ده");
        });
      };
    }
    if (test) {
      test.onclick = function () {
        test.disabled = true;
        window.REMOTE.adminPushTest(DB.pw).then(function () {
          toast("بعتناه — استنى الإشعار على الموبايل");
        }).catch(function () { toast("مقدرناش نبعت"); }).then(function () { test.disabled = false; });
      };
    }
  }

  function renderSchema() {
    var sample = {
      subject: { name: "…", grade: "…", teacher: "…" },
      chapters: [{ id: "ch1", title: "…", note: "…", lessons: [{
        id: "ch1-l1", title: "…", minutes: 14, summary: "…", body: ["…"], points: ["…"],
        video: { provider: "youtube", id: "…" }, file: { url: "…" },
        questions: [{ q: "…", options: ["…", "…", "…", "…"], correct: 0, why: "…" }]
      }] }]
    };
    $("#schema-preview").textContent = JSON.stringify(sample, null, 2);
  }

  /* ---------- الإعدادات ---------- */
  $("#meta-form").addEventListener("submit", function (e) {
    e.preventDefault();
    state.subject = state.subject || {};
    state.subject.name = $("#meta-name").value.trim();
    state.subject.grade = $("#meta-grade").value.trim();
    state.subject.teacher = $("#meta-teacher").value.trim();
    $("#admin-sub").textContent = state.subject.name + " · " + state.subject.grade;
    persist("اتحفظت بيانات المنصة");
  });

  $("#pw-form").addEventListener("submit", function (e) {
    e.preventDefault();
    var err = $("#pw-error");
    err.textContent = "";
    var oldPw = $("#pw-old").value, next = $("#pw-new").value, conf = $("#pw-confirm").value;
    if (next.length < 6) { err.textContent = "كلمة السر الجديدة لازم 6 حروف أو أكتر."; return; }
    if (next !== conf) { err.textContent = "التأكيد مش زي كلمة السر."; return; }
    var apply = function () {
      window.Auth.setPassword(next).then(function () {
        toast("اتغيرت كلمة السر");
        e.target.reset();
      });
    };
    if (window.REMOTE && window.REMOTE.reachable) {
      window.REMOTE.setAdminPassword(oldPw, next).then(function () {
        DB.pw = next;
        try { sessionStorage.setItem("abnh.admin.pw", next); } catch (err2) {}
        apply();
      }).catch(function () { err.textContent = "كلمة السر الحالية غلط."; });
      return;
    }
    window.Auth.check(oldPw).then(function (ok) {
      if (!ok) { err.textContent = "كلمة السر الحالية غلط."; return; }
      apply();
    });
  });

  /* ---------- أكواد الطلاب ---------- */
  function paintCodes() {
    var el = $("#codes-count");
    if (!el || !window.StudentAuth) return;
    var list = window.StudentAuth.codes();
    el.textContent = list.length
      ? "متستورد " + list.length + " كود · مثال: " + list[0]
      : "لسه مفيش أكواد مستوردة";
  }

  $("#codes-file").addEventListener("change", function (e) {
    var f = e.target.files && e.target.files[0];
    if (!f) return;
    var r = new FileReader();
    r.onload = function () {
      var seen = {}, out = [];
      String(r.result).split(/\r?\n/).forEach(function (line) {
        line.split(/[,;\t]/).forEach(function (cell) {
          var c = window.StudentAuth.format(cell.replace(/["\s]/g, ""));
          if (window.StudentAuth.validShape(c) && !seen[c]) { seen[c] = 1; out.push(c); }
        });
      });
      if (!out.length) { toast("الملف مفيهوش أكواد بالشكل XXXX-XXXX"); return; }
      window.StudentAuth.saveCodes(out);
      paintCodes();
      toast("اتستورد " + out.length + " كود");
    };
    r.readAsText(f);
    e.target.value = "";
  });

  $("#codes-clear").addEventListener("click", function () {
    if (!window.confirm("تمسح كل الأكواد المستوردة؟")) return;
    window.StudentAuth.saveCodes([]);
    paintCodes();
    toast("اتمسحت الأكواد");
  });

  /* ---------- الطلاب والأكواد ---------- */
  var STUDENTS = { offset: 0, rows: [], page: 50 };

  function fmtDate(v) {
    if (!v) return "—";
    try { return new Date(v).toLocaleDateString("ar-EG-u-nu-latn", { day: "2-digit", month: "2-digit", year: "numeric" }); }
    catch (e) { return "—"; }
  }

  function fmtWhen(v) {
    if (!v) return "—";
    try {
      var d = new Date(v);
      return d.toLocaleDateString("ar-EG-u-nu-latn", { day: "2-digit", month: "2-digit" }) + " · " +
        d.toLocaleTimeString("ar-EG-u-nu-latn", { hour: "2-digit", minute: "2-digit" });
    } catch (e) { return "—"; }
  }
  function fmtDur(sec) {
    var n = Math.max(0, Math.round(sec || 0));
    var m = Math.floor(n / 60), r = n % 60;
    if (m >= 60) { var h = Math.floor(m / 60); return h + " س " + (m % 60) + " د"; }
    return m ? m + " د " + r + " ث" : r + " ث";
  }
  var KIND = {
    login: "دخول", logout: "خروج", exam_start: "فتح امتحان",
    exam_submit: "تسليم امتحان", lesson_open: "فتح درس", password_set: "كلمة سر"
  };

  function loadStudents(reset) {
    if (!dbOn()) { toast("الطلاب بيظهروا بعد الدخول على السيرفر"); return; }
    var offset = reset ? 0 : STUDENTS.rows.length;
    window.REMOTE.studentsActivity(DB.pw, STUDENTS.page, offset, $("#student-q").value.trim()).then(function (rows) {
      if (reset) { STUDENTS.rows = []; STUDENTS.offset = 0; $("#students-list").innerHTML = ""; }
      STUDENTS.rows = STUDENTS.rows.concat(rows || []);
      var box = $("#students-list");
      if (!STUDENTS.rows.length) {
        box.innerHTML = '<p class="muted">مفيش طالب بالكود ده.</p>';
      } else {
        box.innerHTML = STUDENTS.rows.map(function (s) {
          return '<div class="st-row" data-st="' + s.id + '">' +
            '<span class="st-idx">' + s.idx + "</span>" +
            '<span class="st-code" dir="ltr">' + s.code + "</span>" +
            '<span class="st-state ' + (s.used ? "used" : "fresh") + '">' + (s.used ? "دخل قبل كده" : "لسه متستخدمش") + "</span>" +
            '<span class="st-when">' + (s.last_at ? fmtWhen(s.last_at) : "لسه مفتحش") + "</span>" +
            '<span class="st-counts">' + (s.logins || 0) + " دخول · " + (s.exams || 0) + " امتحان</span>" +
            '<span class="st-actions">' +
              '<button class="ic" type="button" data-log="' + s.code + '">السجل</button>' +
              '<button class="ic" type="button" data-regen="' + s.id + '">كود جديد</button>' +
            "</span>" +
          "</div>";
        }).join("");
      }
      $("#students-more").hidden = (rows || []).length < STUDENTS.page;
    }).catch(function () { toast("مقدرناش نجيب قايمة الطلاب"); });
  }


  /* ---------- الكود الاستثنائي ---------- */
  function paintExcState(set) {
    var el = $("#exc-state");
    if (!el) return;
    el.textContent = set
      ? "فيه كود استثنائي متسجّل ✓ · الكود نفسه مش بيظهر هنا، ولو عايز تغيّره اكتب كود جديد فوق."
      : "لسه مفيش كود استثنائي.";
    el.classList.toggle("on", !!set);
  }
  function loadExcStatus() {
    if (!dbOn() || !window.REMOTE.exceptionStatus) return;
    window.REMOTE.exceptionStatus(DB.pw).then(function (r) { paintExcState(!!(r && r.set)); }).catch(function () {});
  }
  (function () {
    var f = $("#exc-form");
    if (!f) return;
    f.addEventListener("submit", function (e) {
      e.preventDefault();
      var inp = $("#exc-code"), msg = $("#exc-msg");
      if (!inp) return;
      var v = (inp.value || "").trim();
      if (msg) { msg.textContent = ""; msg.classList.remove("show"); }
      if (v.length < 3) {
        if (msg) { msg.textContent = "اكتب 3 حروف على الأقل."; msg.classList.add("show"); }
        inp.focus();
        return;
      }
      window.REMOTE.exceptionSet(DB.pw, v).then(function (r) {
        if (!r || !r.ok) { toast((r && r.message) || "مقدرناش نحفظ الكود"); return; }
        inp.value = "";
        paintExcState(!!r.set);
        toast("الكود الاستثنائي اتحفظ");
      }).catch(function () { toast("مقدرناش نحفظ الكود"); });
    });
    var clearBtn = $("#exc-clear");
    if (clearBtn) clearBtn.addEventListener("click", function () {
      if (!confirm("تشيل الكود الاستثنائي؟ بعدها محدش يقدر يدخل محاولة استثنائية.")) return;
      window.REMOTE.exceptionSet(DB.pw, "").then(function (r) {
        if (!r || !r.ok) { toast("مقدرناش نشيله"); return; }
        paintExcState(false);
        toast("اتشال");
      }).catch(function () { toast("مقدرناش نشيله"); });
    });
  })();

  /* ---------- التقرير الأسبوعي ---------- */
  function wrPill(d) {
    var cls = d <= -8 ? "bad" : (d >= 8 ? "ok" : "flat");
    var sign = d > 0 ? "+" : "";
    return '<span class="wr-pill ' + cls + '" dir="ltr">' + sign + d + "</span>";
  }
  function wrStudentRow(s) {
    return '<div class="wr-row">' +
      '<span class="wr-name"><b>' + esc(s.name) + "</b>" +
        (s.group ? '<i>' + esc(s.group) + "</i>" : "") + "</span>" +
      '<span class="wr-move"><span dir="ltr">' + s.before + "%</span>" +
        '<span class="wr-arrow">←</span><b dir="ltr">' + s.now + "%</b></span>" +
      wrPill(Number(s.delta) || 0) +
    "</div>";
  }
  function loadWeekly() {
    var box = $("#wr-body");
    if (!box) return;
    if (!dbOn()) { box.innerHTML = '<div class="panel"><p>التقرير محتاج اتصال بالسيرفر.</p></div>'; return; }
    var days = Number(($("#wr-days") || {}).value || 7);
    box.innerHTML = '<p class="muted">بنجهّز التقرير…</p>';
    window.REMOTE.weeklyReport(DB.pw, days).then(function (d) {
      if (!d || !d.ok) { box.innerHTML = '<div class="panel"><p>مقدرناش نجيب التقرير.</p></div>'; return; }
      var t = d.totals || {}, exams = d.exams || [], studs = d.students || [];
      var down = studs.filter(function (s) { return Number(s.delta) <= -8; }).reverse();
      var flat = studs.filter(function (s) { return Math.abs(Number(s.delta)) < 8; }).reverse();
      var up = studs.filter(function (s) { return Number(s.delta) >= 8; }).reverse();
      var absCount = 0;
      exams.forEach(function (e) { absCount += (e.absent || []).length; });

      var html = '<div class="panel"><div class="rp-stats">' +
        '<div class="rp-stat"><b dir="ltr">' + exams.length + "</b><span>امتحان خلص</span></div>" +
        '<div class="rp-stat"><b dir="ltr">' + (t.attempts || 0) + "</b><span>تسليم</span></div>" +
        '<div class="rp-stat"><b dir="ltr">' + (t.students || 0) + "</b><span>طالب</span></div>" +
        '<div class="rp-stat gold"><b dir="ltr">' + (t.avg || 0) + "%</b><span>متوسط الدرجات</span></div>" +
      "</div>";

      html += '<div class="wr-sec"><h6>مين غاب (' + absCount + ")</h6>";
      if (!exams.length) html += '<p class="muted">مفيش امتحان خلص في الفترة دي.</p>';
      else if (!absCount) html += '<p class="muted">مفيش حد غاب عن امتحانات الفترة دي.</p>';
      else html += exams.filter(function (e) { return (e.absent || []).length; }).map(function (e) {
        return '<div class="wr-abs"><div class="wr-abs-h"><b>' + esc(e.title) + "</b>" +
          '<span class="muted" dir="ltr">' + (e.attempts || 0) + " سلّموا · " + (e.absent || []).length + " غابوا</span></div>" +
          '<div class="wr-chips">' + e.absent.map(function (a) {
            return '<span class="wr-chip">' + esc(a.name) + (a.group ? ' <i>' + esc(a.group) + "</i>" : "") + "</span>";
          }).join("") + "</div></div>";
      }).join("");

      var inact = d.inactive || [];
      html += '<div class="wr-sec"><h6>مش رجعوا تاني (' + inact.length + ")</h6>" +
        (inact.length ? inact.map(function (s) {
          return '<div class="wr-row"><span class="wr-name"><b>' + esc(s.name) + "</b>" +
            (s.group ? "<i>" + esc(s.group) + "</i>" : "") + "</span>" +
            '<span class="wr-move"><span>آخر مرة</span><b dir="ltr">' +
              esc(String(s.last_at || "").slice(0, 10)) + "</b>" +
            "<span dir=\"ltr\">" + (s.last_pct == null ? "—" : s.last_pct + "%") + "</span></span></div>";
        }).join("") : '<p class="muted">كل الطلاب اللي كانوا بيسلّموا سلّموا في الفترة دي.</p>') + "</div>";

      html += '<div class="wr-sec"><h6>درجاتهم نزلت (' + down.length + ")</h6>" +
        (down.length ? down.map(wrStudentRow).join("") : '<p class="muted">محدش نزلت درجاته في الفترة دي.</p>') + "</div>";
      html += '<div class="wr-sec"><h6>مستواهم ثابت (' + flat.length + ")</h6>" +
        (flat.length ? flat.map(wrStudentRow).join("") : '<p class="muted">مفيش طالب عنده امتحانين للمقارنة لسه.</p>') + "</div>";
      if (up.length) html += '<div class="wr-sec"><h6>تحسّنوا (' + up.length + ")</h6>" + up.map(wrStudentRow).join("") + "</div>";

      html += '<p class="rp-note">المقارنة بين متوسط درجاته في الفترة دي ومتوسطه قبلها. النزول بيتحسب من 8 درجات أو أكتر.</p></div>';
      box.innerHTML = html;
    }).catch(function () { box.innerHTML = '<div class="panel"><p>مقدرناش نجيب التقرير.</p></div>'; });
  }
  var wrBtn = $("#wr-refresh");
  if (wrBtn) wrBtn.addEventListener("click", loadWeekly);
  var wrSel = $("#wr-days");
  if (wrSel) wrSel.addEventListener("change", loadWeekly);

  /* ---------- سجل الطالب ---------- */
  var LOG = { code: null };

  function openLog(code, name, group) {
    LOG.code = code;
    $("#student-log-panel").hidden = false;
    $("#log-title").textContent = "سجل الطالب " + (name || code || "");
    $("#log-sub").textContent = name
      ? "امتحاناته ودرجاته" + (group ? " · " + group : "") + "، وكل نشاطه على المنصة."
      : "كل دخول وخروج وفتح درس وامتحان، بالتاريخ والوقت.";
    $("#log-list").innerHTML = '<p class="muted">بنجيب السجل…</p>';
    var exBox = $("#log-exams");
    if (exBox) exBox.innerHTML = '<p class="muted">بنجيب امتحاناته…</p>';
    if (exBox && window.REMOTE.studentHistory) {
      window.REMOTE.studentHistory(DB.pw, code || null, name || null, group || null).then(function (h) {
        if (!h || !h.ok) { exBox.innerHTML = ""; return; }
        var list = h.exams || [];
        if (!list.length) { exBox.innerHTML = '<p class="muted">الطالب ده لسه ما دخلش أي امتحان.</p>'; return; }
        exBox.innerHTML =
          '<div class="sh-head"><h4>امتحاناته</h4>' +
            '<span class="sh-avg" dir="ltr">' + (h.count || 0) + ' امتحان · متوسط ' + (h.avg || 0) + '%</span></div>' +
          list.map(function (x) {
            var pct = x.pct == null ? "—" : x.pct + "%";
            var cls = x.pct == null ? "" : (x.pct >= 75 ? " ok" : (x.pct >= 50 ? " mid" : " bad"));
            return '<div class="sh-row">' +
              '<div class="sh-main"><b>' + esc(x.exam || "") + '</b>' +
                '<span>' + fmtWhen(x.at) + (x.done ? "" : " · لسه جواه") + (x.archived ? " · مؤرشف" : "") + '</span></div>' +
              '<div class="sh-meta">' +
                '<span class="sh-pct' + cls + '" dir="ltr">' + pct + '</span>' +
                '<span dir="ltr">' + (x.score || 0) + " / " + (x.total || 0) + '</span>' +
              '</div></div>';
          }).join("");
      }).catch(function () { if (exBox) exBox.innerHTML = ""; });
    }
    $("#student-log-panel").scrollIntoView({ behavior: "smooth", block: "start" });
    if (!code) { $("#log-list").innerHTML = '<p class="muted">سجل النشاط التفصيلي بيظهر للطلاب اللي ليهم كود.</p>'; }
    else window.REMOTE.studentLog(DB.pw, code).then(function (rows) {
      rows = rows || [];
      if (!rows.length) { $("#log-list").innerHTML = '<p class="muted">مفيش نشاط مسجل للطالب ده لسه.</p>'; return; }
      $("#log-list").innerHTML = rows.map(function (e) {
        var extra = "";
        if (e.kind === "exam_submit" && e.meta && e.meta.total) extra = " · " + e.meta.score + " من " + e.meta.total;
        var dur = (e.seconds === null || e.seconds === undefined) ? "" : " · قعد " + fmtDur(e.seconds);
        return '<div class="log-row">' +
          '<span class="log-kind k-' + e.kind + '">' + (KIND[e.kind] || e.kind) + "</span>" +
          '<span class="log-when">' + fmtWhen(e.at) + "</span>" +
          '<span class="log-lesson">' + (e.lesson ? esc(e.lesson) : "") + extra + dur + "</span>" +
        "</div>";
      }).join("");
    }).catch(function () { $("#log-list").innerHTML = '<p class="muted">مقدرناش نجيب السجل.</p>'; });
  }

  /* ---------- الإعلانات ---------- */
  function loadAnnouncements() {
    if (!dbOn()) return;
    window.REMOTE.adminAnnouncements(DB.pw).then(function (rows) {
      rows = rows || [];
      $("#announce-list").innerHTML = rows.length ? rows.map(function (a) {
        return '<div class="announce-item">' +
          "<p>" + esc(a.body) + "</p>" +
          '<span class="announce-meta">' + fmtWhen(a.at) + "</span>" +
          '<button class="ic" type="button" data-adel="' + a.id + '">مسح</button>' +
        "</div>";
      }).join("") : '<p class="muted">مفيش إعلانات منشورة.</p>';
    }).catch(function () {});
  }

  if ($("#tab-students")) {
    bindGroups();
    $("#save-expiry").addEventListener("click", function () {
      var d = parseInt($("#expiry-days").value, 10);
      if (isNaN(d) || d < 0) { toast("اكتب عدد أيام صحيح"); return; }
      window.REMOTE.setCodeExpiry(DB.pw, d).then(function () { toast("اتحفظت مدة الصلاحية"); loadStudents(true); })
        .catch(function () { toast("مقدرناش نحفظ المدة"); });
    });

    $("#regen-all").addEventListener("click", function () {
      if (!window.confirm("هتتولد أكواد جديدة لكل الطلاب اللي لسه دخلوش. الأكواد القديمة بتاعتهم هتبقى مش شغالة. تكمل؟")) return;
      window.REMOTE.regenerateUnused(DB.pw).then(function (n) {
        toast("اتولدت أكواد جديدة لـ " + n + " طالب");
        loadStudents(true);
      }).catch(function () { toast("مقدرناش نجدد الأكواد"); });
    });

    $("#students-more").addEventListener("click", function () { loadStudents(false); });

    var qTimer;
    $("#student-q").addEventListener("input", function () {
      clearTimeout(qTimer);
      qTimer = setTimeout(function () { loadStudents(true); }, 350);
    });

    $("#students-list").addEventListener("click", function (e) {
      var logBtn = e.target.closest("[data-log]");
      if (logBtn) { openLog(logBtn.getAttribute("data-log")); return; }
      var btn = e.target.closest("[data-regen]");
      if (!btn) return;
      if (!window.confirm("كود جديد للطالب ده؟ كلمة السر القديمة هتتمسح وهو هيختار واحدة جديدة.")) return;
      window.REMOTE.regenerateOne(DB.pw, btn.getAttribute("data-regen")).then(function (code) {
        toast("الكود الجديد: " + code);
        loadStudents(true);
      }).catch(function () { toast("مقدرناش نجدد الكود"); });
    });

    $("#export-codes").addEventListener("click", function () {
      var all = [], offset = 0;
      var step = function () {
        window.REMOTE.students(DB.pw, 1000, offset, null).then(function (rows) {
          rows = rows || [];
          all = all.concat(rows.filter(function (s) { return !s.used; }));
          if (rows.length === 1000) { offset += 1000; step(); return; }
          var csv = "#,code\n" + all.map(function (s) { return s.idx + "," + s.code; }).join("\n") + "\n";
          var blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
          var a = document.createElement("a");
          a.href = URL.createObjectURL(blob);
          a.download = "student-codes.csv";
          a.click();
          toast("اتنزّل " + all.length + " كود");
        }).catch(function () { toast("مقدرناش نجيب الأكواد"); });
      };
      step();
    });
  }

  /* ---------- أزرار السجل والإعلانات والتصدير ---------- */
  if ($("#student-log-panel")) {
    $("#log-close").addEventListener("click", function () { $("#student-log-panel").hidden = true; });

    $("#log-clear").addEventListener("click", function () {
      if (!LOG.code) return;
      if (!LOG.code) { toast("الحذف متاح للطلاب اللي ليهم كود"); return; }
      if (!window.confirm("هتمسح كل سجلات الطالب " + LOG.code + " ودرجاته. الكود وكلمة السر بتاعته هيفضلوا شغالين. تكمل؟")) return;
      window.REMOTE.clearStudent(DB.pw, LOG.code).then(function () {
        toast("اتمسحت سجلات الطالب");
        openLog(LOG.code);
        loadStudents(true);
      }).catch(function () { toast("مقدرناش نمسح السجلات"); });
    });

    $("#log-delete").addEventListener("click", function () {
      if (!LOG.code) return;
      if (!window.confirm("هتحذف الطالب " + LOG.code + " بالكامل: الكود والسجل والدرجات. الكود هيرجع متاح من جديد. متأكد؟")) return;
      window.REMOTE.deleteStudent(DB.pw, LOG.code).then(function () {
        toast("اتحذف الطالب بالكامل");
        $("#student-log-panel").hidden = true;
        LOG.code = null;
        loadStudents(true);
      }).catch(function () { toast("مقدرناش نحذف الطالب"); });
    });
  }

  if ($("#announce-send")) {
    $("#announce-send").addEventListener("click", function () {
      var body = $("#announce-body").value.trim();
      if (!body) { toast("اكتب نص الإعلان الأول"); return; }
      window.REMOTE.adminAddAnnouncement(DB.pw, body).then(function (r) {
        if (r && r.ok) { $("#announce-body").value = ""; toast("الإعلان اتنشر لكل الطلاب"); loadAnnouncements(); }
        else toast("مقدرناش ننشر الإعلان");
      }).catch(function () { toast("مقدرناش ننشر الإعلان"); });
    });

    $("#announce-list").addEventListener("click", function (e) {
      var b = e.target.closest("[data-adel]");
      if (!b) return;
      if (!window.confirm("تمسح الإعلان ده من عند الطلاب؟")) return;
      window.REMOTE.adminDeleteAnnouncement(DB.pw, Number(b.getAttribute("data-adel"))).then(function () {
        toast("اتمسح الإعلان");
        loadAnnouncements();
      }).catch(function () { toast("مقدرناش نمسح الإعلان"); });
    });
  }

  if ($("#export-grades")) {
    $("#export-grades").addEventListener("click", function () {
      window.REMOTE.resultsExport(DB.pw).then(function (rows) {
        rows = rows || [];
        var data = [["م", "نوع الدخول", "الكود", "اسم الطالب", "المجموعة", "الباب", "الدرس", "الدرجة", "من", "بدأ", "سلّم", "المدة"]];
        rows.forEach(function (r) {
          data.push([data.length, "بكود", r.code, r.student || "", "", r.chapter || "", r.lesson || "",
            r.score, r.total, "", fmtWhen(r.at), ""]);
        });
        window.REMOTE.openResults(DB.pw, 2000).then(function (o) {
          (o || []).forEach(function (r) {
            data.push([data.length, "من غير كود", "", r.name || "", r.group_name || "", r.chapter || "", r.lesson || "",
              r.done ? r.score : "", r.done ? r.total : "", fmtWhen(r.started_at),
              r.done ? fmtWhen(r.submitted_at) : "ما سلّمش",
              (r.seconds === null || r.seconds === undefined) ? "" : fmtDur(r.seconds)]);
          });
          window.XLSXW.save("abnh-grades.xlsx", window.XLSXW.build([{ name: "الدرجات", rows: data }]));
          toast(rows.length || (o || []).length ? "اتنزّل ملف الدرجات" : "مفيش درجات لسه، نزّلنا ملف فاضي");
        }).catch(function () {
          window.XLSXW.save("abnh-grades.xlsx", window.XLSXW.build([{ name: "الدرجات", rows: data }]));
          toast("اتنزّل ملف الدرجات");
        });
      }).catch(function () { toast("مقدرناش ننزّل الدرجات"); });
    });

    $("#export-activity").addEventListener("click", function () {
      window.REMOTE.activityExport(DB.pw).then(function (rows) {
        rows = rows || [];
        var data = [["م", "الكود", "اسم الطالب", "النشاط", "الدرس", "المدة", "التاريخ والوقت"]];
        rows.forEach(function (r, i) {
          data.push([i + 1, r.code, r.student || "", KIND[r.kind] || r.kind, r.lesson || "",
            (r.seconds === null || r.seconds === undefined) ? "" : fmtDur(r.seconds), fmtWhen(r.at)]);
        });
        if (!rows.length) data.push(["—", "", "", "", "", "", ""]);
        window.XLSXW.save("abnh-activity.xlsx", window.XLSXW.build([{ name: "سجل النشاط", rows: data }]));
        toast(rows.length ? "اتنزّل سجل النشاط" : "مفيش نشاط لسه، نزّلنا ملف فاضي");
      }).catch(function () { toast("مقدرناش ننزّل السجل"); });
    });
  }

  boot();
  paintCodes();

  /* ---------- المشرفون ---------- */
  var SUP = { invites: [], list: [], pending: [], log: [] };

  function supBase() {
    try { return new URL("sup.html", location.href).href.split("?")[0]; }
    catch (e) { return "sup.html"; }
  }

  function supInviteText(token, examTitle) {
    return "دعوة مراقبة امتحان «" + examTitle + "» على منصة م. عبدالناصر حنفي:\n" +
      supBase() + "?t=" + token + "\n\n" +
      "اللينك شغال مرة واحدة بس ومدته 24 ساعة. افتحه واكتب اسمك واضغط «موافق»، وبعد ما المعلّم يوافق هتقدر تدخل.";
  }

  function loadSupPending() {
    var box = document.getElementById("sup-pending");
    if (!box || !DB.pw) return;
    window.REMOTE.adminSupPending(DB.pw).then(function (rows) {
      SUP.pending = Array.isArray(rows) ? rows : [];
      if (!SUP.pending.length) { box.hidden = true; box.innerHTML = ""; return; }
      box.hidden = false;
      box.innerHTML = '<div class="sup-pend">' +
        '<div class="sup-pend-head"><b>طلبات مشرفين مستنية موافقتك (' + SUP.pending.length + ')</b>' +
        '<span>مفيش حد بيدخل غير لما توافق</span></div>' +
        SUP.pending.map(function (p) {
          return '<div class="sup-pend-row" data-pid="' + p.id + '">' +
            '<div class="sup-pend-info"><b>' + esc(p.name) + '</b>' +
              '<span>بيطلب مراقبة: ' + esc(p.exam_title || "—") + '</span></div>' +
            '<div class="sup-pend-actions">' +
              '<button type="button" class="btn btn-blue btn-sm" data-sup="ok">موافق</button>' +
              '<button type="button" class="btn btn-line btn-sm" data-sup="no">رفض</button>' +
            '</div></div>';
        }).join("") + "</div>";
      Array.prototype.forEach.call(box.querySelectorAll("[data-sup]"), function (b) {
        b.addEventListener("click", function () {
          var row = b.closest("[data-pid]");
          var id = row.getAttribute("data-pid");
          var act = b.getAttribute("data-sup");
          var call = act === "ok" ? window.REMOTE.adminSupApprove : window.REMOTE.adminSupReject;
          call(DB.pw, id).then(function (r) {
            if (!r || !r.ok) { toast("مقدرناش ننفذ الطلب"); return; }
            toast(act === "ok" ? "اتوافق عليه · بقى يقدر يدخل" : "الطلب اترفض");
            loadSupPending(); loadSupList(); loadSupLog();
          }).catch(function () { toast("مقدرناش ننفذ الطلب"); });
        });
      });
    }).catch(function () {});
  }

  function loadSupList() {
    var box = document.getElementById("sup-list");
    if (!box || !DB.pw) return;
    window.REMOTE.adminSupList(DB.pw).then(function (rows) {
      SUP.list = Array.isArray(rows) ? rows : [];
      if (!SUP.list.length) { box.innerHTML = '<p class="muted" style="font-size:13px">مفيش مشرفين لسه.</p>'; return; }
      box.innerHTML = '<h4 style="margin:14px 0 8px;font-size:14px">المشرفون</h4>' +
        SUP.list.map(function (s) {
          var st = s.status === "active" ? "شغال" : s.status === "suspended" ? "موقوف" : "مستني موافقة";
          var cls = s.status === "active" ? "on" : "off";
          return '<div class="sup-row-item" data-sid="' + s.id + '">' +
            '<div class="sup-row-main"><b>' + esc(s.name) + '</b>' +
              '<span>' + esc(s.exam_title || "—") + ' · ' + st +
              (s.last_seen ? ' · آخر دخول ' + fmtWhen(s.last_seen) : '') + '</span></div>' +
            '<div class="sup-row-actions">' +
              (s.status === "active" ? '<button type="button" class="btn btn-line btn-sm" data-sact="suspend">إيقاف</button>' : '') +
              (s.status === "suspended" ? '<button type="button" class="btn btn-line btn-sm" data-sact="resume">تشغيل</button>' : '') +
              '<button type="button" class="btn btn-line btn-sm danger-line" data-sact="remove">إزالة</button>' +
            '</div></div>';
        }).join("");
      Array.prototype.forEach.call(box.querySelectorAll("[data-sact]"), function (b) {
        b.addEventListener("click", function () {
          var row = b.closest("[data-sid]");
          var id = row.getAttribute("data-sid");
          var act = b.getAttribute("data-sact");
          if (act === "remove") {
            if (!confirm("هتشيل المشرف نهائيًا وكل صلاحياته. الإجراء ده مش بيرجع. تأكد؟")) return;
            window.REMOTE.adminSupRemove(DB.pw, id).then(function (r) {
              toast(r && r.ok ? "اتشال المشرف" : "مقدرناش نشيله");
              loadSupList(); loadSupLog(); loadSupPending();
            }).catch(function () { toast("مقدرناش نشيله"); });
            return;
          }
          var st = act === "suspend" ? "suspended" : "active";
          window.REMOTE.adminSupStatus(DB.pw, id, st).then(function (r) {
            toast(r && r.ok ? (st === "suspended" ? "اتوقف · صلاحيته اتقطعت فورًا" : "اتشغّل تاني") : "مقدرناش نغيّر الحالة");
            loadSupList(); loadSupLog();
          }).catch(function () { toast("مقدرناش نغيّر الحالة"); });
        });
      });
    }).catch(function () {});
  }

  function loadSupInvites() {
    var out = document.getElementById("sup-invite-out");
    if (!out || !DB.pw) return;
    window.REMOTE.adminSupInvites(DB.pw).then(function (rows) {
      SUP.invites = Array.isArray(rows) ? rows : [];
      var live = SUP.invites.filter(function (i) { return !i.used_at && !i.revoked && !i.expired; });
      if (!live.length) { out.innerHTML = ""; return; }
      out.innerHTML = '<div class="sup-invite-live">' + live.map(function (i) {
        return '<div class="sup-inv-row" data-tok="' + esc(i.token) + '">' +
          '<span>دعوة مفتوحة · ' + esc(i.exam_title || "") + ' · تنتهي ' + fmtWhen(i.expires_at) + '</span>' +
          '<button type="button" class="btn btn-line btn-sm" data-iv="copy">نسخ</button>' +
          '<button type="button" class="btn btn-line btn-sm" data-iv="wa">واتساب</button>' +
          '<button type="button" class="btn btn-line btn-sm danger-line" data-iv="revoke">إلغاء</button>' +
        '</div>';
      }).join("") + "</div>";
      Array.prototype.forEach.call(out.querySelectorAll("[data-iv]"), function (b) {
        b.addEventListener("click", function () {
          var row = b.closest("[data-tok]");
          var tok = row.getAttribute("data-tok");
          var inv = SUP.invites.filter(function (x) { return x.token === tok; })[0] || {};
          var act = b.getAttribute("data-iv");
          var text = supInviteText(tok, inv.exam_title || "");
          if (act === "copy") {
            if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(function () { toast("اتنسخت الدعوة"); }).catch(function () { toast("مقدرناش ننسخ"); });
            return;
          }
          if (act === "wa") { window.open("https://wa.me/?text=" + encodeURIComponent(text), "_blank"); return; }
          if (act === "revoke") {
            window.REMOTE.adminSupRevoke(DB.pw, tok).then(function () {
              toast("الدعوة اتلغت"); loadSupInvites(); loadSupLog();
            }).catch(function () { toast("مقدرناش نلغي الدعوة"); });
          }
        });
      });
    }).catch(function () {});
  }

  function loadSupLog() {
    var box = document.getElementById("sup-log");
    if (!box || !DB.pw) return;
    window.REMOTE.adminSupLog(DB.pw, 30).then(function (rows) {
      SUP.log = Array.isArray(rows) ? rows : [];
      if (!SUP.log.length) { box.innerHTML = ""; return; }
      box.innerHTML = '<h4 style="margin:14px 0 8px;font-size:14px">سجل المشرفين</h4><div class="sup-log">' +
        SUP.log.map(function (l) {
          return '<div class="sup-log-row"><b>' + esc(l.name || "") + '</b> · ' + esc(l.action) +
            (l.detail ? ' · ' + esc(l.detail) : "") + ' <span dir="ltr">' + fmtWhen(l.at) + '</span></div>';
        }).join("") + "</div>";
    }).catch(function () {});
  }

  function loadSupExams() {
    var sel = document.getElementById("sup-exam-pick");
    if (!sel) return;
    window.REMOTE.adminExams(DB.pw).then(function (list) {
      var arr = Array.isArray(list) ? list : (list && list.exams) || [];
      sel.innerHTML = arr.map(function (e) {
        return '<option value="' + e.id + '">' + esc(e.title || "امتحان") + "</option>";
      }).join("") || '<option value="">مفيش امتحانات</option>';
    }).catch(function () {});
  }

  function initSup() {
    var btn = document.getElementById("sup-invite-btn");
    if (!btn) return;
    loadSupExams();
    loadSupInvites();
    loadSupList();
    loadSupLog();
    loadSupPending();
    btn.addEventListener("click", function () {
      var sel = document.getElementById("sup-exam-pick");
      var eid = sel ? sel.value : "";
      if (!eid) { toast("اختار الامتحان الأول"); return; }
      window.REMOTE.adminSupInvite(DB.pw, eid).then(function (r) {
        if (!r || !r.ok) { toast("مقدرناش نعمل الدعوة"); return; }
        loadSupInvites(); loadSupLog();
        var title = sel.options[sel.selectedIndex] ? sel.options[sel.selectedIndex].textContent : "";
        var text = supInviteText(r.token, title);
        var out = document.getElementById("sup-fresh-wrap");
        if (out) out.innerHTML = "";
        if (out) out.insertAdjacentHTML("afterbegin", '<div class="sup-invite-card" id="sup-fresh">' +
          '<b>الدعوة جاهزة</b><div class="sup-invite-text">' + esc(text).replace(/\n/g, "<br>") + "</div>" +
          '<div class="sup-row-actions" style="margin-top:8px">' +
            '<button type="button" class="btn btn-blue btn-sm" id="sup-wa">ابعت على واتساب</button>' +
            '<button type="button" class="btn btn-line btn-sm" id="sup-copy">انسخ</button>' +
            '<button type="button" class="btn btn-line btn-sm" id="sup-copylink">انسخ اللينك</button>' +
          "</div></div>");
        document.getElementById("sup-wa").addEventListener("click", function () {
          window.open("https://wa.me/?text=" + encodeURIComponent(text), "_blank");
        });
        document.getElementById("sup-copy").addEventListener("click", function () {
          if (navigator.clipboard) navigator.clipboard.writeText(text).then(function () { toast("اتنسخت"); }).catch(function () {});
        });
        document.getElementById("sup-copylink").addEventListener("click", function () {
          if (navigator.clipboard) navigator.clipboard.writeText(supBase() + "?t=" + r.token).then(function () { toast("اتنسخ لينك الدعوة"); }).catch(function () {});
        });
        toast("الدعوة اتعملت · شغالة 24 ساعة");
      }).catch(function () { toast("مقدرناش نعمل الدعوة"); });
    });
  }

  /* ---------- الامتحان دلوقتي ---------- */
  var NW = { exam: "", title: "", timer: null, busy: false };

  function nwEsc(s) { return esc(s); }

  function nwLeft(sec) {
    sec = Math.max(0, Math.floor(Number(sec) || 0));
    var h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s2 = sec % 60;
    var two = function (n) { return (n < 10 ? "0" : "") + n; };
    return h > 0 ? h + ":" + two(m) + ":" + two(s2) : m + ":" + two(s2);
  }

  function nwPaint(d) {
    var box = $("#nw-body");
    if (!box) return;
    if (!d || !d.ok) {
      box.innerHTML = '<div class="panel nw-empty"><h3>مفيش امتحان شغال دلوقتي</h3>' +
        '<p>أول ما تفتح امتحان وتظهره للطلبة، الشاشة دي هتوريك كل حاجة: مين دخل، مين سلّم، ومين لسه جوه.</p>' +
        '<button type="button" class="btn btn-primary btn-block" id="nw-go-exams">روح للامتحانات</button></div>';
      var g = $("#nw-go-exams");
      if (g) g.addEventListener("click", function () { var t = document.querySelector('.atab[data-tab="exams"]'); if (t) t.click(); });
      return;
    }
    var ex = d.exam || {}, c = d.counts || {}, rows = d.rows || [];
    NW.exam = ex.id || "";
    NW.title = ex.title || "امتحان";
    var inside = rows.filter(function (r) { return !r.submitted_at; });
    var submitted = rows.filter(function (r) { return !!r.submitted_at; });
    var link = ex.token ? ("https://abdelnasser-hanafy.github.io/open.html?t=" + ex.token) : "";

    var head = '<div class="nw-exam">' +
        '<div class="nw-exam-top"><b>' + nwEsc(ex.title || "امتحان") + "</b>" +
          '<span class="nw-badge ' + (ex.active ? "on" : "off") + '">' + (ex.active ? "ظاهر للطلبة" : "مخفي") + "</span></div>" +
        '<div class="nw-exam-meta">' +
          '<span>' + (ex.questions || 0) + " سؤال</span><i>·</i>" +
          '<span>' + window.durText(ex.minutes || 0) + "</span>" +
          (c.not_started == null ? "" : "<i>·</i><span>لسه ما دخلوش " + c.not_started + "</span>") +
        "</div></div>";

    var stats = '<div class="nw-stats">' +
        '<div class="nw-stat"><b dir="ltr">' + (c.attempts || 0) + "</b><span>دخلوا</span></div>" +
        '<div class="nw-stat ok"><b dir="ltr">' + (c.submitted || 0) + "</b><span>سلّموا</span></div>" +
        '<div class="nw-stat live"><b dir="ltr">' + (c.in || 0) + "</b><span>لسه جوه</span></div>" +
      "</div>";

    var acts = '<div class="nw-acts">' +
        '<button type="button" class="btn btn-primary" id="nw-xlsx">تحميل النتائج</button>' +
        '<button type="button" class="btn btn-line" id="nw-refresh2">تحديث</button>' +
        (ex.active ? '<button type="button" class="btn btn-line danger-line" id="nw-hide">إخفاء الامتحان</button>' : "") +
      "</div>";

    var list;
    if (!rows.length) {
      list = '<div class="nw-none"><b>محدش دخل الامتحان لسه</b><span>لينك الامتحان جاهز — ابعته للمجموعة.</span></div>';
    } else if (!inside.length) {
      list = '<div class="nw-none"><b>مفيش حد جوه دلوقتي</b><span>' +
        (submitted.length ? "آخر واحد سلّم: " + nwEsc(submitted[0].name || "—") : "") + "</span></div>";
    } else {
      list = inside.map(function (x) {
        return '<div class="nw-row' + (x.locked ? " locked" : "") + '">' +
          '<div class="nw-row-top"><b>' + nwEsc(x.name || "—") + "</b>" +
            (x.locked ? '<span class="tag-bad">مقفول</span>' : "") +
            (x.leaves ? '<span class="tag-warn">خرج ' + x.leaves + " مرة</span>" : "") +
          "</div>" +
          '<div class="nw-row-sub">' + nwEsc(x.group || "من غير مجموعة") +
            " · أجاب " + (x.answered || 0) + " من " + (ex.questions || 0) + "</div>" +
          '<div class="nw-row-time"><b dir="ltr">' + nwLeft(x.left) + '</b><span>فاضل</span></div>' +
          '<div class="nw-row-act">' +
            '<button type="button" class="btn btn-line btn-sm" data-nw="extra" data-att="' + nwEsc(x.attempt) + '" data-name="' + nwEsc(x.name || "") + '">+ وقت</button>' +
            (x.locked ? '<button type="button" class="btn btn-blue btn-sm" data-nw="unlock" data-att="' + nwEsc(x.attempt) + '" data-name="' + nwEsc(x.name || "") + '">افتح المحاولة</button>' : "") +
          "</div></div>";
      }).join("");
    }

    box.innerHTML = head + stats + acts +
      '<div class="nw-sec"><div class="nw-sec-head"><h3>مين جوه دلوقتي</h3>' +
        '<span class="nw-cnt" dir="ltr">' + inside.length + "</span></div>" + list + "</div>" +
      (submitted.length
        ? '<div class="nw-sec"><div class="nw-sec-head"><h3>آخر اللي سلّموا</h3>' +
            '<span class="nw-cnt" dir="ltr">' + submitted.length + "</span></div>" +
          submitted.slice(0, 5).map(function (x) {
            return '<div class="nw-done"><b>' + nwEsc(x.name || "—") + "</b>" +
              '<span dir="ltr">' + (x.score == null ? "—" : x.score) + " / " + (x.total == null ? "—" : x.total) + "</span>" +
              "<i>" + (x.submitted_at ? fmtWhen(x.submitted_at) : "") + "</i></div>";
          }).join("") + "</div>"
        : "") +
      (link ? '<div class="nw-link"><span>لينك الامتحان</span><input readonly dir="ltr" value="' + nwEsc(link) + '">' +
        '<button type="button" class="btn btn-line btn-sm" id="nw-copy">نسخ</button></div>' : "") +
      '<div class="panel nw-linkcard" id="nw-link"></div>';

    try { nwLinkPaint(); } catch (e) {}
    var r2 = $("#nw-refresh2");
    if (r2) r2.addEventListener("click", function () { nwLoad(false); });
    var xb = $("#nw-xlsx");
    if (xb) xb.addEventListener("click", function () { nwExcel(this); });
    var hb = $("#nw-hide");
    if (hb) hb.addEventListener("click", function () { nwHide(hb); });
    var cb = $("#nw-copy");
    if (cb) cb.addEventListener("click", function () {
      if (navigator.clipboard) navigator.clipboard.writeText(link).then(function () { toast("اتنسخ"); }).catch(function () { toast("مقدرناش ننسخ"); });
    });
    var body = $("#nw-body");
    if (body && !body.__nwBound) {
      body.__nwBound = true;
      body.addEventListener("click", function (e) {
        var eb = e.target.closest("[data-nw='extra']");
        if (eb) {
          var v = prompt("تزوّد كام دقيقة لـ «" + (eb.getAttribute("data-name") || "الطالب") + "»؟", "15");
          if (v === null) return;
          var mins = parseInt(v, 10);
          if (!mins || mins <= 0) { toast("اكتب عدد دقايق صحيح"); return; }
          window.REMOTE.adminAttemptAddTime(DB.pw, eb.getAttribute("data-att"), mins).then(function (r) {
            toast(r && r.ok ? "اتزودت " + mins + " دقيقة" : "مقدرناش نزوّد الوقت");
            nwLoad(true);
          }).catch(function () { toast("مقدرناش نزوّد الوقت"); });
          return;
        }
        var ub = e.target.closest("[data-nw='unlock']");
        if (ub) {
          ub.disabled = true;
          window.REMOTE.adminExamUnlock(DB.pw, ub.getAttribute("data-att")).then(function (res) {
            toast(res && res.ok ? "اتفتحت المحاولة" : "مقدرناش نفتحها");
            nwLoad(true);
          }).catch(function () { ub.disabled = false; toast("مقدرناش نفتحها"); });
        }
      });
    }
  }

  function nwLoad(quiet) {
    if (NW.busy || !dbOn()) return;
    NW.busy = true;
    var at = $("#nw-at");
    window.REMOTE.adminLiveMonitor(DB.pw, NW.exam || null).then(function (d) {
      NW.busy = false;
      try { nwPaint(d); } catch (e) { try { console.error("NWFAIL", e && e.message); } catch (x) {} }
      if (at) at.textContent = "بيتحدّث لوحده · آخر تحديث " + new Date().toLocaleTimeString("ar-EG-u-nu-latn");
      if (!quiet) toast("اتحدّث");
    }).catch(function () {
      NW.busy = false;
      if (!quiet) toast("مقدرناش نجيب حالة الامتحان");
    });
  }

  /* ---------- لينك المعلم (قراءة فقط) ---------- */
  function nwLinkUrl(tok) { return "https://abdelnasser-hanafy.github.io/teacher.html?t=" + tok; }

  function nwDrawQr(cv, text) {
    if (!cv || !window.qrcode) return;
    var q = window.qrcode(0, "M");
    q.addData(text);
    q.make();
    var n = q.getModuleCount(), size = 640, quiet = 4;
    var scale = Math.floor(size / (n + quiet * 2));
    var off = Math.round((size - n * scale) / 2);
    var ctx = cv.getContext("2d");
    cv.width = size; cv.height = size;
    ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = "#0b1c33";
    for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) if (q.isDark(r, c)) ctx.fillRect(off + c * scale, off + r * scale, scale, scale);
  }

  function nwLinkSet(btn) {
    var inp = $("#nw-link-pw");
    var p = (inp && inp.value || "").trim();
    if (p.length < 6) { toast("كلمة السر 6 حروف على الأقل"); return; }
    if (btn) { btn.disabled = true; btn.textContent = "بنحفظ…"; }
    window.REMOTE.adminTeacherLinkSet(DB.pw, p).then(function (r) {
      if (btn) { btn.disabled = false; btn.textContent = "حفظ"; }
      if (!r || !r.ok) { toast("مقدرناش نحفظ كلمة السر"); return; }
      toast("اتحفظت كلمة سر المعلم");
      nwLinkPaint();
    }).catch(function () { if (btn) { btn.disabled = false; } toast("مقدرناش نحفظ"); });
  }

  function nwLinkPaint() {
    var box = $("#nw-link");
    if (!box) return;
    box.innerHTML = '<p class="muted">بنجيب لينك المعلم…</p>';
    window.REMOTE.adminTeacherLink(DB.pw).then(function (r) {
      if (!r || !r.ok) { box.innerHTML = ""; return; }
      if (!r.exists) {
        box.innerHTML = '<h3>لينك المعلم</h3>' +
          '<p>لينك واحد للمعلم بكلمة سر خاصة بيه — مش محتاج تبعت له لينك لكل امتحان. يفتحه يلاقي كل الامتحانات (اللي خلص واللي جاي) بحالتها وتاريخها، يختار أي امتحان يشوف مين امتحن ودرجاتهم وإجاباتهم، وينزّل PDF وExcel وورقة الامتحان. قراءة فقط — مش بيدخل اللوحة ومش بيعدّل أي حاجة.</p>' +
          '<label class="field"><span>كلمة سر المعلم (6 حروف على الأقل)</span>' +
          '<input type="password" id="nw-link-pw" autocomplete="new-password" placeholder="••••••"></label>' +
          '<button type="button" class="btn btn-blue btn-block" id="nw-link-make">إنشاء اللينك</button>';
        var mk = $("#nw-link-make");
        if (mk) mk.addEventListener("click", function () { nwLinkSet(mk); });
        return;
      }
      var url = nwLinkUrl(r.token);
      box.innerHTML = '<h3>لينك المعلم — كل الامتحانات</h3>' +
        '<p class="rp-note" style="margin:0 0 8px">لينك واحد لكل الامتحانات. ابعت اللينك والكلمة السر للمعلم مرة واحدة.</p>' +
        '<div class="nw-link-row"><input readonly dir="ltr" id="nw-link-url" value="' + esc(url) + '">' +
        '<button type="button" class="btn btn-line btn-sm" id="nw-link-copy">نسخ</button></div>' +
        '<div class="nw-link-acts">' +
          '<button type="button" class="btn btn-line btn-sm" id="nw-link-qr">QR</button>' +
          '<button type="button" class="btn btn-line btn-sm" id="nw-link-pass">كلمة السر</button>' +
          '<button type="button" class="btn btn-line btn-sm" id="nw-link-regen">لينك جديد</button>' +
          '<button type="button" class="btn btn-line btn-sm danger-line" id="nw-link-revoke">إلغاء اللينك</button>' +
        "</div>" +
        '<div id="nw-link-passbox" hidden><label class="field"><span>كلمة السر (جديدة أو تغيير)</span>' +
        '<input type="password" id="nw-link-pw" autocomplete="new-password" placeholder="••••••"></label>' +
        '<button type="button" class="btn btn-blue btn-sm" id="nw-link-save">حفظ كلمة السر</button></div>' +
        '<div id="nw-qr-wrap" hidden><canvas id="nw-qr"></canvas><p class="rp-note">صوّر الكود وابعته للمعلم مع اللينك.</p></div>' +
        '<p class="rp-note">' + (r.has_pass ? "اللينك شغال بكلمة سر ✓" : "لسه مفيش كلمة سر — حطّها قبل ما تبعته.") +
        (r.locked ? " · مقفول مؤقتًا بعد محاولات دخول غلط" : "") + "</p>";

      var cp = $("#nw-link-copy");
      if (cp) cp.addEventListener("click", function () {
        if (navigator.clipboard) navigator.clipboard.writeText(url).then(function () { toast("اتنسخ اللينك"); }).catch(function () { toast("مقدرناش ننسخ"); });
      });
      var qb = $("#nw-link-qr");
      if (qb) qb.addEventListener("click", function () {
        var w = $("#nw-qr-wrap");
        if (!w) return;
        w.hidden = !w.hidden;
        if (!w.hidden) nwDrawQr($("#nw-qr"), url);
      });
      var pb = $("#nw-link-pass");
      if (pb) pb.addEventListener("click", function () {
        var b2 = $("#nw-link-passbox");
        if (b2) b2.hidden = !b2.hidden;
      });
      var sv = $("#nw-link-save");
      if (sv) sv.addEventListener("click", function () { nwLinkSet(sv); });
      var rg = $("#nw-link-regen");
      if (rg) rg.addEventListener("click", function () {
        if (!confirm("لينك جديد معناه إن اللينك القديم يقف على طول. تعمل لينك جديد؟")) return;
        rg.disabled = true;
        window.REMOTE.adminTeacherLinkRegen(DB.pw).then(function (res) {
          toast(res && res.ok ? "اتعمل لينك جديد" : "مقدرناش");
          nwLinkPaint();
        }).catch(function () { rg.disabled = false; toast("مقدرناش"); });
      });
      var rv = $("#nw-link-revoke");
      if (rv) rv.addEventListener("click", function () {
        if (!confirm("هتلغي لينك المعلم؟ مش هيفتح تاني لحد ما تعمل واحد جديد.")) return;
        rv.disabled = true;
        window.REMOTE.adminTeacherLinkRevoke(DB.pw).then(function () {
          toast("اللينك اتلغى");
          nwLinkPaint();
        }).catch(function () { rv.disabled = false; toast("مقدرناش"); });
      });
    }).catch(function () { box.innerHTML = ""; });
  }

  function nwExcel(btn) {
    if (!NW.exam) return;
    var label = btn ? btn.textContent : "";
    if (btn) { btn.disabled = true; btn.textContent = "بنجهّز…"; }
    window.REMOTE.adminExamResults(DB.pw, NW.exam).then(function (rows) {
      if (btn) { btn.disabled = false; btn.textContent = label; }
      rows = Array.isArray(rows) ? rows : [];
      if (!rows.length) { toast("مفيش نتايج لسه"); return; }
      var head = [["الاسم", "المجموعة", "الكود", "الحالة", "الدرجة", "من", "النسبة %", "بدأ", "سلّم", "الوقت"]];
      var body = rows.map(function (x) {
        var pct = x.total ? Math.round((x.score || 0) * 100 / x.total) : 0;
        return [String(x.name || ""), String(x.group_name || ""), String(x.code || ""),
          x.done ? "سلّم" : "لسه جوه", x.score == null ? "" : x.score, x.total == null ? "" : x.total, pct,
          x.started_at ? fmtWhen(x.started_at) : "", x.submitted_at ? fmtWhen(x.submitted_at) : "",
          x.seconds == null ? "" : spentTxt(x.started_at, x.submitted_at)];
      });
      var d = new Date(), pad = function (n) { return ("0" + n).slice(-2); };
      var stamp = d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
      var fname = String((NW.title || "امتحان")).replace(/[\\/:*?"<>|]+/g, "-") + " - نتايج - " + stamp + ".xlsx";
      window.XLSXW.save(fname, window.XLSXW.build([{ name: "النتايج", rows: head.concat(body) }]));
      toast("اتنزّل ملف النتايج");
    }).catch(function () {
      if (btn) { btn.disabled = false; btn.textContent = label; }
      toast("مقدرناش نجهّز الملف");
    });
  }

  function nwHide(btn) {
    if (!NW.exam) return;
    if (!confirm("هتخفي الامتحان من قايمة الطلبة؟ اللي جوه دلوقتي هيكمّل عادي بلينكه.")) return;
    if (btn) btn.disabled = true;
    window.REMOTE.adminExamSetActive(DB.pw, NW.exam, false).then(function (r) {
      toast(r && r.ok ? "الامتحان اتخفي من الطلبة" : "مقدرناش نخفيه");
      nwLoad(true);
    }).catch(function () { if (btn) btn.disabled = false; toast("مقدرناش نخفيه"); });
  }

  function nwStart() {
    var t = $("#tab-now");
    if (!t || t.hidden) return;
    nwLoad(true);
    if (NW.timer) clearInterval(NW.timer);
    NW.timer = setInterval(function () {
      if (document.hidden) return;
      var tab = $("#tab-now");
      if (!tab || tab.hidden) return;
      nwLoad(true);
    }, 15000);
  }
  function nwStop() { if (NW.timer) { clearInterval(NW.timer); NW.timer = null; } }
  window.__nwStop = nwStop;
  function nwRefreshIfOpen() { var t = $("#tab-now"); if (t && !t.hidden) nwLoad(true); }
  if ($("#nw-refresh")) $("#nw-refresh").addEventListener("click", function () { NW.exam = ""; nwLoad(false); });

  window.__abnhPw = function () { return DB.pw; };

})();

  /* ---------- نسخة احتياطية ---------- */
  (function () {
    var dl = document.getElementById("bk-download");
    var fi = document.getElementById("bk-file");
    var msg = document.getElementById("bk-msg");
    if (!dl) return;
    function say(t) { if (msg) msg.textContent = t || ""; }
    dl.addEventListener("click", function () {
      dl.disabled = true; say("بنجهّز النسخة…");
      window.REMOTE.adminBackup(window.__abnhPw ? window.__abnhPw() : "").then(function (data) {
        dl.disabled = false;
        if (!data || !data.app) { say("مقدرناش نجهّز النسخة"); return; }
        var txt = JSON.stringify(data, null, 2);
        var stamp = new Date().toLocaleDateString("ar-EG-u-nu-latn").replace(/\//g, "-");
        var blob = new Blob([txt], { type: "application/json;charset=utf-8" });
        var u = URL.createObjectURL(blob);
        var a = document.createElement("a");
        a.href = u; a.setAttribute("download", "نسخة-المنصة-" + stamp + ".json");
        document.body.appendChild(a); a.click();
        setTimeout(function () { URL.revokeObjectURL(u); a.remove(); }, 2500);
        var c = data.counts || {};
        say("اتنزّلت النسخة · " + (c.exams || 0) + " امتحان · " + (c.questions || 0) + " سؤال · " + (c.students || 0) + " طالب · " + (c.attempts || 0) + " نتيجة");
      }).catch(function () { dl.disabled = false; say("مقدرناش نجهّز النسخة"); });
    });
    if (fi) fi.addEventListener("change", function () {
      var f = fi.files && fi.files[0];
      if (!f) return;
      var rd = new FileReader();
      rd.onload = function () {
        var data = null;
        try { data = JSON.parse(rd.result); } catch (e) { data = null; }
        if (!data || data.app !== "abnh-platform") { say("الملف ده مش نسخة من المنصة"); fi.value = ""; return; }
        var c = data.counts || {};
        var m1 = "هستعيد النسخة دي: " + (c.exams || 0) + " امتحان · " + (c.questions || 0) + " سؤال · " + (c.students || 0) + " طالب · " + (c.attempts || 0) + " نتيجة";
        var m2 = "البيانات الحالية هتتبدل، وهنحفظ نسخة منها الأول تلقائيًا. تكمل؟";
        if (!confirm(m1 + "\n\n" + m2)) { fi.value = ""; return; }
        say("بنستعيد…");
        window.REMOTE.adminRestore(window.__abnhPw ? window.__abnhPw() : "", data).then(function (r) {
          fi.value = "";
          if (!r || !r.ok) { say(r && r.reason === "bad_file" ? "الملف مش نسخة من المنصة" : "مقدرناش نستعيد"); return; }
          var k = r.counts || {};
          var okMsg = "تمت الاستعادة · " + (k.exams || 0) + " امتحان · " + (k.questions || 0) + " سؤال · " + (k.students || 0) + " طالب · " + (k.attempts || 0) + " نتيجة";
          say(okMsg);
          try { toast("تمت الاستعادة، ونسخة البيانات القديمة محفوظة على السيرفر"); } catch (e) {}
        }).catch(function (e) { fi.value = ""; say("مقدرناش نستعيد" + (e && e.message ? " · " + String(e.message).slice(0, 60) : "")); });
      };
      rd.readAsText(f);
    });
  })();

  /* ---------- تحديث المنصة ---------- */
  (function () {
    var AUTO_SEC = 180;
    var box = document.getElementById("upd-card");
    if (!box) return;
    var mine = (document.querySelector('meta[name="app-version"]') || {}).content || "";
    function esc2(v) {
      return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) {
        return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
      });
    }

    function busy() {
      var ed = document.querySelector(".em-form");
      var editing = ed && ed.offsetParent !== null;
      var a = document.activeElement;
      var typing = a && (a.tagName === "INPUT" || a.tagName === "TEXTAREA" || a.isContentEditable);
      return !!(editing || typing);
    }

    function apply(v) {
      try { localStorage.setItem("abnh.upd.prev", mine); localStorage.setItem("abnh.upd.applied", v.version); } catch (e) {}
      location.reload();
    }

    function show(v) {
      box.hidden = false;
      var left = AUTO_SEC;
      var notes = (v.notes || []).slice(0, 2);
      box.innerHTML =
        '<div class="upd-card">' +
          '<div class="upd-head"><b>تحديث جديد في المنصة</b><span class="upd-ver" dir="ltr">' + esc2(v.version || "") + '</span></div>' +
          '<ul class="upd-notes">' + notes.map(function (n) { return "<li>" + esc2(n) + "</li>"; }).join("") + "</ul>" +
          '<div class="upd-actions">' +
            '<button type="button" class="btn btn-primary btn-sm" id="upd-go">حدّث دلوقتي</button>' +
            '<span class="upd-wait" id="upd-wait">هيتحدّث لوحده بعد ' + Math.round(AUTO_SEC / 60) + ' دقيقة لو مدستش.</span>' +
          "</div>" +
        "</div>";
      document.getElementById("upd-go").addEventListener("click", function () { apply(v); });
      var t = setInterval(function () {
        if (busy()) {
          left = AUTO_SEC;
          var w = document.getElementById("upd-wait");
          if (w) w.textContent = "هيتحدّث أول ما تخلص اللي في إيدك.";
          return;
        }
        left -= 5;
        var w2 = document.getElementById("upd-wait");
        if (left <= 0) { clearInterval(t); apply(v); return; }
        if (w2) w2.textContent = "هيتحدّث لوحده بعد " + Math.floor(left / 60) + ":" + ("0" + (left % 60)).slice(-2) + " لو مدستش.";
      }, 5000);
    }

    function check() {
      fetch("version.json?cb=" + Date.now(), { cache: "no-store" })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (v) {
          if (!v || !v.version || !mine) { box.hidden = true; return; }
          var applied = "";
          try { applied = localStorage.getItem("abnh.upd.applied") || ""; } catch (e) {}
          if (!applied) {
            try { localStorage.setItem("abnh.upd.applied", v.version); } catch (e) {}
            box.hidden = true;
            return;
          }
          if (applied === v.version) { box.hidden = true; return; }
          show(v);
        })
        .catch(function () { box.hidden = true; });
    }
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", check);
    else setTimeout(check, 800);
    /* ---------- متابعة الامتحان لايف ---------- */
  (function () {
    var pane = document.getElementById("tab-live");
    if (!pane) return;
    var sel = document.getElementById("live-exam");
    var stats = document.getElementById("live-stats");
    var rowsBox = document.getElementById("live-rows");
    var firstBox = document.getElementById("live-first");
    var atEl = document.getElementById("live-at");
    var curExam = "", timer = null, busy = false, seenFirst = "";

    function pw() { try { if (window.__abnhPw) return window.__abnhPw() || ""; } catch (e) {} try { if (typeof DB !== "undefined" && DB && DB.pw) return DB.pw; } catch (e) {} return ""; }
    function say(m) { try { if (typeof toast === "function") { say(m); return; } } catch (e) {} }

    function esc2(v) {
      return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) {
        return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
      });
    }
    function whenTxt(v) {
      if (!v) return "";
      try {
        var d = new Date(v);
        if (isNaN(d.getTime())) return "";
        var p2 = function (n) { return ("0" + n).slice(-2); };
        return d.getFullYear() + "-" + p2(d.getMonth() + 1) + "-" + p2(d.getDate()) + " " + p2(d.getHours()) + ":" + p2(d.getMinutes());
      } catch (e) { return ""; }
    }

    function shortLeft(sec) {
      sec = Math.max(0, Number(sec) || 0);
      var h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
      var p = function (n) { return ("0" + n).slice(-2); };
      return (h > 0 ? h + ":" + p(m) : m) + ":" + p(s);
    }

    function groupText(d) {
      var c = d.counts || {}, ex = d.exam || {};
      var link = ex.token ? ("https://abdelnasser-hanafy.github.io/open.html?t=" + ex.token) : "https://abdelnasser-hanafy.github.io/";
      return "امتحان «" + (ex.title || "") + "» شغال دلوقتي ✅\n" +
        "دخل " + (c.attempts || 0) + " طالب، و" + (c.submitted || 0) + " سلّموا لحد دلوقتي.\n" +
        "اللي لسه بيمتحن يكمّل براحته، ووقته محسوب من ساعة ما بدأ.\n" +
        "لينك الامتحان: " + link;
    }

    function paintFirst(d) {
      var f = d.first;
      if (!f) { firstBox.innerHTML = ""; return; }
      var key = f.attempt + "|" + f.at;
      var txt = groupText(d);
      firstBox.innerHTML =
        '<div class="lv-first">' +
          '<div class="lv-first-h"><span class="lv-dot"></span><b>أول طالب سلّم</b>' +
            '<span class="lv-time" dir="ltr">' + whenTxt(f.at) + "</span></div>" +
          '<p class="lv-first-p"><b>' + esc2(f.name || "—") + "</b>" + (f.group ? " · " + esc2(f.group) : "") +
            ' · درجة <b dir="ltr">' + (f.score == null ? "—" : f.score) + " / " + (f.total == null ? "—" : f.total) + "</b>" +
            ' · خلّص في <b dir="ltr">' + shortLeft(f.seconds || 0) + "</b></p>" +
          '<p class="lv-first-sub">التسليمات بتتسجل تمام. تقدر تبعت للمجموعة رسالة جاهزة تقول لهم إن الامتحان شغال:</p>' +
          '<div class="lv-first-msg" id="lv-msg">' + esc2(txt).replace(/\n/g, "<br>") + "</div>" +
          '<div class="lv-first-act">' +
            '<button type="button" class="btn btn-line btn-sm" id="lv-copy">انسخ الرسالة</button>' +
            '<button type="button" class="btn btn-blue btn-sm" id="lv-wa">ابعت على واتساب</button>' +
          "</div>" +
        "</div>";
      var cp = document.getElementById("lv-copy");
      if (cp) cp.addEventListener("click", function () {
        if (navigator.clipboard) navigator.clipboard.writeText(txt).then(function () { say("الرسالة اتنسخت"); }).catch(function () { say("مقدرناش ننسخ"); });
      });
      var wa = document.getElementById("lv-wa");
      if (wa) wa.addEventListener("click", function () { window.open("https://wa.me/?text=" + encodeURIComponent(txt), "_blank"); });
      if (seenFirst && seenFirst !== key) say("أول طالب سلّم: " + (f.name || ""));
      seenFirst = key;
    }

    function paint(d) {
      if (!d || !d.ok) {
        rowsBox.innerHTML = '<p class="muted">' + (d && d.reason === "no_exam" ? "مفيش امتحانات لسه." : "مقدرناش نجيب المتابعة دلوقتي.") + "</p>";
        stats.innerHTML = ""; firstBox.innerHTML = ""; return;
      }
      var c = d.counts || {}, ex = d.exam || {};
      curExam = ex.id || "";
      if (sel && sel.options.length === 0 && (d.exams || []).length) {
        sel.innerHTML = d.exams.map(function (x) {
          return '<option value="' + esc2(x.id) + '"' + (x.id === ex.id ? " selected" : "") + ">" + esc2(x.title) +
            (x.test ? " (تجريبي)" : "") + (x.active ? "" : " · مخفي") + "</option>";
        }).join("");
      } else if (sel && ex.id && sel.value !== ex.id) {
        sel.value = ex.id;
      }
      stats.innerHTML =
        '<div class="rp-stats">' +
          '<div class="rp-stat ok"><b dir="ltr">' + (c.in || 0) + "</b><span>جوه الامتحان دلوقتي</span></div>" +
          '<div class="rp-stat"><b dir="ltr">' + (c.submitted || 0) + "</b><span>سلّموا</span></div>" +
          '<div class="rp-stat gold"><b dir="ltr">' + (c.submitted ? c.avg + "%" : "—") + "</b><span>متوسط اللي سلّم</span></div>" +
          '<div class="rp-stat' + (c.locked ? " bad" : "") + '"><b dir="ltr">' + (c.locked || 0) + "</b><span>محاولات مقفولة</span></div>" +
        "</div>" +
        (c.exc ? '<p class="lv-sub lv-exc">فيه ' + c.exc + ' محاولة استثنائية شغالة أو خلصت · مش محسوبة مع الطلبة.</p>' : "") +
        '<p class="lv-sub">' + (c.not_started == null ? "امتحان مفتوح من غير كود، فمش معروف مين لسه ما دخلش."
          : "لسه ما دخلوش: " + c.not_started + " طالب") + " · عدد الأسئلة: " + (ex.questions || 0) + "</p>";
      paintFirst(d);
      var rows = d.rows || [];
      if (!rows.length) { rowsBox.innerHTML = '<p class="muted">محدش دخل الامتحان ده لسه.</p>'; return; }
      rowsBox.innerHTML = '<div class="lv-head"><h3>مين جوه دلوقتي</h3>' +
          '<span class="lv-cnt" dir="ltr">' + rows.length + "</span></div>" +
        rows.map(function (x) {
          var done = !!x.submitted_at;
          return '<div class="rp-open-row lv-row">' +
            '<div class="rp-open-main"><b>' + esc2(x.name || "—") + "</b><span>" + esc2(x.group || "") + "</span></div>" +
            '<div class="rp-open-meta">' +
              (done
                ? '<span class="tag-ok">سلّم · ' + (x.score == null ? "—" : x.score) + " / " + (x.total == null ? "—" : x.total) + "</span>"
                : '<span dir="ltr">' + shortLeft(x.left) + " فاضل</span>" +
                  '<span dir="ltr">' + (x.answered || 0) + " / " + (ex.questions || 0) + " سؤال</span>" +
                  (x.locked ? '<span class="tag-bad">مقفول</span>' : "") +
                  (x.leaves ? '<span class="tag-warn">خرج ' + x.leaves + " مرة</span>" : "") +
                  (x.exc ? '<span class="tag-exc">استثنائي</span>' : "")) +
            "</div>" +
            (done ? "" :
              '<button type="button" class="btn btn-line btn-sm" data-lv="unlock" data-att="' + esc2(x.attempt) + '" data-name="' + esc2(x.name || "") + '">افتح المحاولة</button>' +
              '<button type="button" class="btn btn-line btn-sm" data-lv="extra" data-att="' + esc2(x.attempt) + '" data-name="' + esc2(x.name || "") + '">+ وقت</button>') +
          "</div>";
        }).join("") +
        '<p class="rp-note">الوقت والفاضل بيتحدّثوا لوحدهم. الصفحة بتسأل السيرفر كل 20 ثانية.</p>';
    }

    function load(quiet) {
      if (busy) return;
      busy = true;
      var p = pw();
      if (!p) { busy = false; return; }
      window.REMOTE.adminLiveMonitor(p, curExam || null).then(function (d) {
        busy = false;
        try { paint(d); } catch (e) { try { console.error("LIVEFAIL", e && e.message); } catch (x) {} }
        if (atEl) atEl.textContent = "آخر تحديث: " + new Date().toLocaleTimeString("ar-EG-u-nu-latn");
        if (!quiet) say("اتحدّث");
      }).catch(function () {
        busy = false;
        if (!quiet) say("مقدرناش نجيب المتابعة");
      });
    }

    if (sel) sel.addEventListener("change", function () { curExam = sel.value; seenFirst = ""; load(true); });
    var rb = document.getElementById("live-refresh");
    if (rb) rb.addEventListener("click", function () { load(true); });

    pane.addEventListener("click", function (e) {
      var eb = e.target.closest("[data-lv='extra']");
      if (eb) {
        var v = prompt("تزوّد كام دقيقة لـ «" + (eb.getAttribute("data-name") || "الطالب") + "»؟", "15");
        if (v === null) return;
        var mins = parseInt(v, 10);
        if (!mins || mins <= 0) { say("اكتب عدد دقايق صحيح"); return; }
        window.REMOTE.adminAttemptAddTime(pw(), eb.getAttribute("data-att"), mins).then(function (r) {
          say(r && r.ok ? "اتزودت " + mins + " دقيقة" : "مقدرناش نزوّد الوقت");
          load(true);
        }).catch(function () { say("مقدرناش نزوّد الوقت"); });
        return;
      }
      var ub = e.target.closest("[data-lv='unlock']");
      if (ub) {
        ub.disabled = true;
        window.REMOTE.adminExamUnlock(pw(), ub.getAttribute("data-att")).then(function (res) {
          say(res && res.ok ? "اتفتحت المحاولة" : "مقدرناش نفتحها");
          load(true);
        }).catch(function () { ub.disabled = false; say("مقدرناش نفتحها"); });
      }
    });

    window.__liveStart = function () {
      load(true);
      if (timer) clearInterval(timer);
      timer = setInterval(function () {
        if (document.hidden) return;
        if (document.getElementById("tab-live").hidden) return;
        load(true);
      }, 20000);
    };
    window.__liveStop = function () { if (timer) { clearInterval(timer); timer = null; } };
  })();
})();

/* علامة إن السكربت الأساسي اشتغل (بيستخدمها guard.js للرجوع التلقائي) */
window.__abnhBooted = true;
