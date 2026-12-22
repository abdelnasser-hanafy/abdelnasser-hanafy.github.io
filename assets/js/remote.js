/* طبقة الربط بقاعدة البيانات (Supabase)
   - المحتوى: بيتقرا من الجداول (subjects/chapters/lessons/questions).
   - دخول الطالب: student_login / student_set_password.
   - النتيجة: save_result.
   لو الجداول لسه مش موجودة أو الشبكة وقعت، بيرجع للمحتوى المحلي من غير ما الصفحة تبوظ. */

(function () {
  "use strict";

  var CFG = window.SUPABASE;
  var REMOTE = { mode: "local", ready: false, contentReady: false, reachable: false, content: null, error: null };
  /* ---------- المشرف ---------- */
  REMOTE.supInviteOpen = function (t) { return rpc("sup_invite_open", { p_token: t }); };
  REMOTE.supAccept = function (t, name, code) { return rpc("sup_accept", { p_token: t, p_name: name, p_code: code }); };
  REMOTE.supMe = function (sess) { return rpc("sup_me", { p_session: sess }); };
  REMOTE.supLoginCode = function (code) { return rpc("sup_login_code", { p_code: code }); };
  REMOTE.supExamGet = function (sess) { return rpc("sup_exam_get", { p_session: sess }); };
  REMOTE.supExamSave = function (sess, exam) { return rpc("sup_exam_save", { p_session: sess, p_exam: exam }); };
  REMOTE.supAnalysis = function (sess) { return rpc("sup_analysis", { p_session: sess }); };
  REMOTE.supResults = function (sess) { return rpc("sup_results", { p_session: sess }); };
  REMOTE.adminSupInvite = function (pw, examId) { return rpc("admin_sup_invite", { p_password: pw, p_exam: examId }); };
  REMOTE.adminSupInvites = function (pw) { return rpc("admin_sup_invites", { p_password: pw }); };
  REMOTE.adminSupRevoke = function (pw, token) { return rpc("admin_sup_revoke", { p_password: pw, p_token: token }); };
  REMOTE.adminSupPending = function (pw) { return rpc("admin_sup_pending", { p_password: pw }); };
  REMOTE.adminSupApprove = function (pw, id) { return rpc("admin_sup_approve", { p_password: pw, p_id: id }); };
  REMOTE.adminSupReject = function (pw, id) { return rpc("admin_sup_reject", { p_password: pw, p_id: id }); };
  REMOTE.adminSupList = function (pw) { return rpc("admin_sup_list", { p_password: pw }); };
  REMOTE.adminSupStatus = function (pw, id, st) { return rpc("admin_sup_status", { p_password: pw, p_id: id, p_status: st }); };
  REMOTE.adminSupRemove = function (pw, id) { return rpc("admin_sup_remove", { p_password: pw, p_id: id }); };
  REMOTE.adminSupLog = function (pw) { return rpc("admin_sup_log", { p_password: pw }); };

  window.REMOTE = REMOTE;
  if (!CFG || !CFG.url || !CFG.key) return;

  var base = CFG.url.replace(/\/+$/, "") + "/rest/v1";
  function headers() {
    return { apikey: CFG.key, Authorization: "Bearer " + CFG.key, "Content-Type": "application/json" };
  }
  function get(path) {
    return fetch(base + path, { headers: headers() }).then(function (r) {
      if (!r.ok) throw new Error("GET " + path + " -> " + r.status);
      return r.json();
    });
  }
  /* معرّف الجهاز: بيمنع إن محاولة الطالب تتكرر لو دوس مرتين أو النت قطع ورجع */
  var memDevice = "";
  function deviceId() {
    var k = "abnh.device", v = "";
    try { v = localStorage.getItem(k) || ""; } catch (e) { v = ""; }
    if (!v) {
      v = memDevice;
      if (!v) {
        v = "c" + Date.now().toString(36) + Math.random().toString(36).slice(2, 12) + Math.random().toString(36).slice(2, 12);
        memDevice = v;
        try { localStorage.setItem(k, v); } catch (e) {}
      }
    }
    return v;
  }
  REMOTE.device = deviceId;

  function ownerTok() { try { return sessionStorage.getItem("abnh.assistant.tok") || null; } catch (e) { return null; } }
  function rpc(fn, body) {
    return fetch(base + "/rpc/" + fn, { method: "POST", headers: headers(), body: JSON.stringify(body) })
      .then(function (r) {
        return r.text().then(function (t) {
          if (!r.ok) throw new Error(fn + ": " + (t || r.status));
          try { return JSON.parse(t); } catch (e) { return t; }
        });
      });
  }

  REMOTE.load = function () {
    var work = Promise.all([
      get("/subjects?select=*&limit=1"),
      get("/chapters?select=*&order=position.asc"),
      get("/lessons?select=*&order=position.asc")
    ]).then(function (res) {
      var subject = res[0][0], chs = res[1] || [], les = res[2] || [];
      REMOTE.reachable = true;            /* الجداول موجودة: الدخول والنتايج تروح للداتابيز */
      if (!subject || !chs.length) {       /* المحتوى لسه فاضي: نعرض المحتوى المحلي */
        REMOTE.contentReady = false;
        REMOTE.mode = "remote";
        return null;
      }
      REMOTE.content = {
        subject: { name: subject.name, grade: subject.grade, teacher: subject.teacher || "" },
        chapters: chs.map(function (ch) {
          return {
            id: ch.id, title: ch.title, note: ch.note || "",
            lessons: les.filter(function (l) { return l.chapter_id === ch.id; }).map(function (l) {
              return {
                id: l.id, title: l.title, minutes: l.minutes || 15,
                open: !!l.open_exam, askName: l.ask_name !== false,
                summary: l.summary || "", body: l.body || [], points: l.points || [],
                video: { provider: l.video_provider || "youtube", id: l.video_id || "" },
                file: { url: l.file_url || "" },
                /* الامتحانات بقت قسم لوحدها، مش مربوطة بدروس: مفيش أسئلة هنا */
                questions: []
              };
            })
          };
        })
      };
      REMOTE.mode = "remote";
      REMOTE.ready = true;
      REMOTE.contentReady = true;
      return REMOTE.content;
    }).catch(function (e) {
      REMOTE.error = String(e.message || e);
      REMOTE.mode = "local";
      REMOTE.ready = false;
      REMOTE.contentReady = false;
      REMOTE.reachable = false;
      return null;
    });
    /* مهلة 5 ثواني: الصفحة متستناش الشبكة أكتر من كده */
    var guard = new Promise(function (res) { setTimeout(function () { res(null); }, 5000); });
    return Promise.race([work, guard]);
  };

  /* بترجّع {ok, needs_password, code} */
  REMOTE.login = function (code, pw) {
    return rpc("student_login", { p_code: code, p_password: pw || null }).then(function (rows) {
      var r = (rows && rows[0]) || {};
      return {
        found: !!r.student_id, ok: !!r.ok, needsPassword: !!r.needs_password,
        codeUsed: !!r.code_used, expiresAt: r.expires_at || null,
        code: r.code || code, name: r.name || ""
      };
    });
  };
  REMOTE.setPassword = function (code, pw) {
    return rpc("student_set_password", { p_code: code, p_password: pw }).then(function () { return true; });
  };
  REMOTE.adminLogin = function (pw) {
    return rpc("admin_login", { p_password: pw });
  };
  REMOTE.saveContent = function (pw, content) {
    return rpc("admin_save_content", { p_password: pw, p_content: content });
  };
  REMOTE.setAdminPassword = function (oldPw, newPw) {
    return rpc("admin_set_password", { p_old: oldPw, p_new: newPw });
  };
  REMOTE.regenerateUnused = function (pw) {
    return rpc("admin_regenerate_unused", { p_password: pw });
  };
  REMOTE.regenerateOne = function (pw, studentId) {
    return rpc("admin_regenerate_one", { p_password: pw, p_student: studentId });
  };
  REMOTE.getCodeExpiry = function (pw) {
    return rpc("admin_code_expiry", { p_password: pw });
  };
  REMOTE.setCodeExpiry = function (pw, days) {
    return rpc("admin_set_code_expiry", { p_password: pw, p_days: days });
  };
  REMOTE.students = function (pw, limit, offset, filter) {
    return rpc("admin_students", { p_password: pw, p_limit: limit, p_offset: offset, p_filter: filter || null, p_token: ownerTok() });
  };
  /* ---------- الإعلانات والتصدير ---------- */
  REMOTE.announcements = function (limit) {
    return rpc("public_announcements", { p_limit: limit || 3 });
  };
  REMOTE.adminAddAnnouncement = function (pw, body) {
    return rpc("admin_add_announcement", { p_password: pw, p_body: body });
  };
  REMOTE.adminAnnouncements = function (pw) {
    return rpc("admin_announcements", { p_password: pw, p_limit: 20 });
  };
  REMOTE.adminDeleteAnnouncement = function (pw, id) {
    return rpc("admin_delete_announcement", { p_password: pw, p_id: id });
  };
  REMOTE.resultsExport = function (pw) {
    return rpc("admin_results_export", { p_password: pw });
  };
  REMOTE.activityExport = function (pw) {
    return rpc("admin_activity_export", { p_password: pw, p_limit: 20000, p_token: ownerTok() });
  };

  /* ---------- جلسة الطالب وسجل النشاط ---------- */
  REMOTE.startSession = function (code, pw) {
    return rpc("student_start_session", { p_code: code, p_password: pw });
  };
  REMOTE.logActivity = function (token, kind, lessonId, seconds, meta) {
    if (!token) return Promise.resolve(null);
    return rpc("log_activity", {
      p_token: token, p_kind: kind, p_lesson: lessonId || null,
      p_seconds: (seconds === undefined || seconds === null) ? null : Math.round(seconds),
      p_meta: meta || {}
    });
  };
  REMOTE.endSession = function (token) {
    if (!token) return Promise.resolve(null);
    return rpc("student_end_session", { p_token: token });
  };
  REMOTE.studentsActivity = function (pw, limit, offset, filter) {
    return rpc("admin_students_activity", { p_password: pw, p_limit: limit, p_offset: offset, p_filter: filter || null, p_token: ownerTok() });
  };
  REMOTE.studentLog = function (pw, code) {
    return rpc("admin_student_log", { p_password: pw, p_code: code, p_limit: 300 });
  };
  REMOTE.clearStudent = function (pw, code) {
    return rpc("admin_clear_student", { p_password: pw, p_code: code });
  };
  REMOTE.deleteStudent = function (pw, code) {
    return rpc("admin_delete_student", { p_password: pw, p_code: code });
  };
  REMOTE.saveResult = function (code, lessonId, score, total, answers, token, essays) {
    return rpc("save_result", {
      p_code: code, p_lesson: lessonId, p_score: score, p_total: total,
      p_answers: answers, p_token: token || null, p_essays: essays || {}
    });
  };

  /* ---------- الامتحان المفتوح ---------- */
  /* ---------- الامتحانات المستقلة ---------- */
  REMOTE.publicExams = function () {
    return rpc("public_exams", {}).then(function (r) { return r || []; });
  };
  REMOTE.examByToken = function (t) {
    return rpc("exam_by_token", { p_token: t }).then(function (r) { return r || null; });
  };
  REMOTE.adminExamLink = function (pw, id) { return rpc("admin_exam_link", { p_password: pw, p_id: id }); };
  REMOTE.adminExamRelink = function (pw, id) { return rpc("admin_exam_relink", { p_password: pw, p_id: id }); };
  REMOTE.adminExamResults = function (pw, id, limit) {
    return rpc("admin_exam_results", { p_password: pw, p_id: id, p_limit: limit || 3000 });
  };
  REMOTE.adminExamQr = function (pw, id, hidden) { return rpc("admin_exam_qr", { p_password: pw, p_id: id, p_hidden: !!hidden }); };
  REMOTE.examGet = function (id) {
    return rpc("exam_get", { p_exam: id }).then(function (r) { return r || {}; });
  };
  REMOTE.examPrepare = function (id, name, group, code) {
    return rpc("exam_prepare", { p_exam: id, p_name: name || "", p_group: group || "", p_code: code || null, p_client: deviceId() }).then(function (r) { return r || {}; });
  };
  REMOTE.examStart = function (id, name, group, code) {
    return rpc("exam_start", { p_exam: id, p_name: name || "", p_group: group || "", p_code: code || null, p_client: deviceId() }).then(function (r) { return r || {}; });
  };
  REMOTE.examCheck = function (attempt, index, choice) {
    return rpc("exam_check", { p_attempt: attempt, p_index: index, p_choice: choice }).then(function (r) { return r || {}; });
  };
  REMOTE.examLeave = function (attempt) {
    return rpc("exam_leave", { p_attempt: attempt }).then(function (r) { return r || {}; });
  };
  REMOTE.adminExamUnlock = function (pw, attempt) {
    return rpc("admin_exam_unlock", { p_password: pw, p_attempt: attempt });
  };
  REMOTE.examSave = function (attempt, answers, essays) {
    return rpc("exam_save", { p_attempt: attempt, p_answers: answers, p_essays: essays || {} }).then(function (r) { return r || {}; });
  };
  REMOTE.examLastAttempt = function (exam, name, group) {
    return rpc("exam_last_attempt", { p_exam: exam, p_name: name, p_group: group || "" });
  };
  REMOTE.examReviewWrong = function (attempt) {
    return rpc("exam_review", { p_attempt: attempt, p_only_wrong: true });
  };
  REMOTE.examSubmit = function (attempt, answers, essays) {
    return rpc("exam_submit", { p_attempt: attempt, p_answers: answers, p_essays: essays || {} }).then(function (r) { return r || {}; });
  };
  REMOTE.adminExams = function (pw) { return rpc("admin_exams", { p_password: pw }); };
  REMOTE.adminExamGet = function (pw, id) { return rpc("admin_exam_get", { p_password: pw, p_id: id }); };
  REMOTE.adminExamSave = function (pw, exam) { return rpc("admin_exam_save", { p_password: pw, p_exam: exam }); };
  REMOTE.adminExamSetTest = function (pw, id, test) {
    return rpc("admin_exam_set_test", { p_password: pw, p_id: id, p_test: !!test });
  };
  REMOTE.adminAttemptAddTime = function (pw, attempt, minutes) {
    return rpc("admin_attempt_add_time", { p_password: pw, p_attempt: attempt, p_minutes: minutes });
  };
  REMOTE.adminBackup = function (pw) { return rpc("admin_backup", { p_password: pw }); };
  REMOTE.adminRestore = function (pw, data) { return rpc("admin_restore", { p_password: pw, p_data: data }); };
  REMOTE.adminLiveMonitor = function (pw, exam) { return rpc("admin_live_monitor", { p_password: pw, p_exam: exam || null }); };
  REMOTE.adminAttendance = function (pw, exam) { return rpc("admin_attendance", { p_password: pw, p_exam: exam || null }); };
  REMOTE.studentHistory = function (pw, code, name, group) { return rpc("admin_student_history", { p_password: pw, p_code: code || null, p_name: name || null, p_group: group || null }); };
  REMOTE.adminAllExamResults = function (pw) {
    return rpc("admin_all_exam_results", { p_password: pw });
  };
  REMOTE.adminExamDelete = function (pw, id, keepResults) { return rpc("admin_exam_delete", { p_password: pw, p_id: id, p_keep_results: !!keepResults }); };
  REMOTE.adminExamSetActive = function (pw, id, active) { return rpc("admin_exam_set_active", { p_password: pw, p_id: id, p_active: !!active }); };
  REMOTE.adminNotifications = function (pw, limit) { return rpc("admin_notifications", { p_password: pw, p_limit: limit || 80 }).then(function (r) { return r || []; }); };
  REMOTE.adminNotificationDelete = function (pw, attempt, kind, at) {
    return rpc("admin_notification_delete", { p_password: pw, p_attempt: attempt, p_kind: kind || "", p_at: at });
  };
  REMOTE.adminNotificationsClear = function (pw) {
    return rpc("admin_notifications_clear", { p_password: pw });
  };
  REMOTE.adminExamReport = function (pw, id) { return rpc("admin_exam_report", { p_password: pw, p_id: id }); };
  REMOTE.adminExamAnswers = function (pw, exam, attempts) {
    return rpc("admin_exam_answers", { p_password: pw, p_exam: exam, p_attempts: attempts || null });
  };
  REMOTE.adminLiveLink = function (pw, exam) { return rpc("admin_live_link", { p_password: pw, p_exam: exam }); };
  REMOTE.adminLiveLinkSet = function (pw, exam, pass) { return rpc("admin_live_link_set", { p_password: pw, p_exam: exam, p_pass: pass }); };
  REMOTE.adminLiveLinkRegen = function (pw, exam) { return rpc("admin_live_link_regen", { p_password: pw, p_exam: exam }); };
  REMOTE.adminLiveLinkRevoke = function (pw, exam) { return rpc("admin_live_link_revoke", { p_password: pw, p_exam: exam }); };
  /* لينك المعلم الموحّد: لينك واحد + كلمة سر واحدة لكل الامتحانات */
  REMOTE.adminTeacherLink = function (pw) { return rpc("admin_teacher_link", { p_password: pw }); };
  REMOTE.adminTeacherLinkSet = function (pw, pass) { return rpc("admin_teacher_link_set", { p_password: pw, p_pass: pass }); };
  REMOTE.adminTeacherLinkRegen = function (pw) { return rpc("admin_teacher_link_regen", { p_password: pw }); };
  REMOTE.adminTeacherLinkRevoke = function (pw) { return rpc("admin_teacher_link_revoke", { p_password: pw }); };
  REMOTE.adminAttemptNote = function (pw, attempt, note) {
    return rpc("admin_attempt_note", { p_password: pw, p_attempt: attempt, p_note: note == null ? "" : String(note) });
  };
  REMOTE.adminExamAnalysis = function (pw, id) { return rpc("admin_exam_analysis", { p_password: pw, p_exam: id }); };
  REMOTE.examReview = function (attempt) { return rpc("exam_review", { p_attempt: attempt }); };
  REMOTE.exceptionStatus = function (pw) { return rpc("admin_exception_status", { p_password: pw }); };
  REMOTE.exceptionSet = function (pw, val) { return rpc("admin_exception_set", { p_password: pw, p_value: val }); };
  REMOTE.weeklyReport = function (pw, days) { return rpc("admin_weekly_report", { p_password: pw, p_days: days || 7 }); };
  REMOTE.adminBankList = function (pw) { return rpc("admin_bank_list", { p_password: pw }); };
  REMOTE.adminBankSave = function (pw, q) { return rpc("admin_bank_save", { p_password: pw, p_q: q }); };
  REMOTE.adminBankDelete = function (pw, id) { return rpc("admin_bank_delete", { p_password: pw, p_id: id }); };
  REMOTE.adminBankUse = function (pw, exam, ids) { return rpc("admin_bank_use", { p_password: pw, p_exam: exam, p_ids: ids }); };
  REMOTE.adminExamStudentAttemptsDelete = function (pw, id, name, group) {
    return rpc("admin_exam_student_attempts_delete", { p_password: pw, p_exam: id, p_name: name || "", p_group: group || "" });
  };
  REMOTE.adminExamAttempts = function (pw, id) { return rpc("admin_exam_attempts", { p_password: pw, p_id: id, p_limit: 300 }); };
  REMOTE.adminDeleteExamAttempt = function (pw, id) { return rpc("admin_delete_exam_attempt", { p_password: pw, p_id: id }); };
  REMOTE.previewGet = function (id, tok) { return rpc("preview_exam", { p_token: tok, p_exam: id }); };
  REMOTE.adminStudentsBrief = function (pw) { return rpc("admin_students_brief", { p_password: pw, p_token: ownerTok() }); };
  REMOTE.essayStatus = function (token) { return rpc("student_essay_status", { p_token: token || null }).then(function (r) { return r || []; }); };
  REMOTE.adminPendingEssays = function (pw, limit) { return rpc("admin_pending_essays", { p_password: pw, p_limit: limit || 300 }).then(function (r) { return r || []; }); };
  REMOTE.pushSubTeacher = function (pw, sub) { return rpc("push_subscribe_teacher", { p_password: pw, p_sub: sub }); };
  REMOTE.pushSubStudent = function (attempt, sub) { return rpc("push_subscribe_student", { p_attempt: attempt, p_sub: sub }); };
  REMOTE.pushSubStudentWeb = function (sub) { return rpc("push_subscribe_student_web", { p_sub: sub }); };
  REMOTE.pushUnsub = function (endpoint) { return rpc("push_unsub", { p_endpoint: endpoint }); };
  REMOTE.adminPushStatus = function (pw) { return rpc("admin_push_status", { p_password: pw }); };
  REMOTE.adminPushTest = function (pw) { return rpc("admin_push_test", { p_password: pw }); };
  REMOTE.adminEssayAutoList = function (pw, exam, onlyLow) {
    return rpc("admin_essay_auto_list", { p_password: pw, p_exam: exam || null, p_only_low: !!onlyLow }).then(function (r) { return r || []; });
  };
  REMOTE.adminEssayAutograde = function (pw, exam) {
    return rpc("admin_essay_autograde", { p_password: pw, p_exam: exam || null }).then(function (r) { return r || {}; });
  };
  REMOTE.adminGradeEssay = function (pw, kind, row, index, score, note) {
    return rpc("admin_grade_essay", { p_password: pw, p_kind: kind, p_row: row, p_index: index, p_score: score, p_note: note || "" });
  };
  REMOTE.publicGroups = function () {
    return rpc("public_groups", {}).then(function (r) { return r || []; });
  };
  REMOTE.adminGroups = function (pw) { return rpc("admin_groups", { p_password: pw }); };
  REMOTE.adminGroupSave = function (pw, id, name) {
    return rpc("admin_group_save", { p_password: pw, p_id: id || null, p_name: name || "" });
  };
  REMOTE.adminGroupDelete = function (pw, id) { return rpc("admin_group_delete", { p_password: pw, p_id: id }); };

  REMOTE.openExams = function () {
    return rpc("public_open_exams", {}).then(function (r) { return r || []; });
  };
  REMOTE.openExamGet = function (lessonId) {
    return rpc("open_exam_get", { p_lesson: lessonId }).then(function (r) { return r || {}; });
  };
  REMOTE.openExamStart = function (lessonId, name, group) {
    return rpc("open_exam_start", { p_lesson: lessonId, p_name: name || "", p_group: group || "", p_client: deviceId() }).then(function (r) { return r || {}; });
  };
  REMOTE.openExamCheck = function (attempt, index, choice) {
    return rpc("open_exam_check", { p_attempt: attempt, p_index: index, p_choice: choice }).then(function (r) { return r || {}; });
  };
  REMOTE.openExamSubmit = function (attempt, answers, essays) {
    return rpc("open_exam_submit", { p_attempt: attempt, p_answers: answers, p_essays: essays || {} }).then(function (r) { return r || {}; });
  };
  REMOTE.setOpenExam = function (pw, lessonId, on, askName) {
    return rpc("admin_set_open_exam", { p_password: pw, p_lesson: lessonId, p_open: !!on, p_ask_name: askName !== false });
  };
  REMOTE.openResults = function (pw, limit) {
    return rpc("admin_open_results", { p_password: pw, p_limit: limit || 200 });
  };
  REMOTE.openCounts = function (pw) {
    return rpc("admin_open_counts", { p_password: pw });
  };
  REMOTE.deleteOpenResult = function (pw, id) {
    return rpc("admin_delete_open_result", { p_password: pw, p_id: id });
  };
  REMOTE.clearOpenResults = function (pw, lessonId) {
    return rpc("admin_clear_open_results", { p_password: pw, p_lesson: lessonId || null });
  };
})();
