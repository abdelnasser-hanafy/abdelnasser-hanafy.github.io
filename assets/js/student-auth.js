/* دخول الطالب: كود + كلمة سر خاصة به
   أول دخول: الكود بس، والطالب بيختار كلمة سر. بعد كده: الكود + كلمة السر.
   التخزين دلوقتي في المتصفح (معاينة). بعد الربط بقاعدة البيانات، الدوال دي
   بتتنادى على student_login / student_set_password في السيرفر. */

(function () {
  "use strict";

  var AKEY = "abnh.students.v1";    // حسابات الطلاب: كود → بصمة كلمة السر
  var CKEY = "abnh.codes.v1";       // الأكواد المستوردة من ملف المعلّم
  var SKEY = "abnh.student.session"; // جلسة الطالب

  /* بعض متصفحات التطبيقات بتمنع localStorage، فالجلسة بتتحفظ كمان في كوكي
     عشان الطالب ما يتقفلش بره بعد ما يدخل. */
  function cookieGet(k) {
    try {
      var m = document.cookie.match(new RegExp("(?:^|; )" + k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "=([^;]*)"));
      return m ? decodeURIComponent(m[1]) : null;
    } catch (e) { return null; }
  }
  function cookieSet(k, v, maxAge) {
    try {
      document.cookie = k + "=" + encodeURIComponent(v) + ";path=/;max-age=" + (maxAge || 31536000) + ";SameSite=Lax";
    } catch (e) {}
  }
  function read(k) {
    try { var v = localStorage.getItem(k); if (v !== null && v !== undefined) return v; } catch (e) {}
    return k === SKEY ? cookieGet(k) : null;
  }
  function write(k, v) {
    try { localStorage.setItem(k, v); } catch (e) {}
    if (k === SKEY) cookieSet(k, v);
    return true;
  }
  function remove(k) {
    try { localStorage.removeItem(k); } catch (e) {}
    if (k === SKEY) cookieSet(k, "", -1);
  }
  function norm(c) { return String(c || "").toUpperCase().replace(/[^A-Z0-9]/g, ""); }
  function fmt(c) { var n = norm(c); return n.length > 4 ? n.slice(0, 4) + "-" + n.slice(4, 8) : n; }

  function hash(code, pw) {
    var text = "abnh-student:" + norm(code) + ":" + pw;
    if (window.crypto && window.crypto.subtle) {
      return window.crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)).then(function (buf) {
        return Array.prototype.map.call(new Uint8Array(buf), function (b) {
          return ("0" + b.toString(16)).slice(-2);
        }).join("");
      });
    }
    var h = 5381;
    for (var i = 0; i < text.length; i++) { h = ((h << 5) + h + text.charCodeAt(i)) >>> 0; }
    return Promise.resolve("fallback:" + h.toString(16));
  }

  window.StudentAuth = {
    format: fmt,
    validShape: function (c) { return /^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(fmt(c)); },

    /* ---------- الأكواد ---------- */
    codes: function () {
      try { var a = JSON.parse(read(CKEY) || "[]"); return Array.isArray(a) ? a : []; } catch (e) { return []; }
    },
    saveCodes: function (arr) { return write(CKEY, JSON.stringify(arr)); },
    hasCodes: function () { return this.codes().length > 0; },
    exists: function (code) {
      var c = fmt(code);
      if (!this.validShape(c)) return false;
      if (!this.hasCodes()) return true;   // وضع المعاينة: أي كود بالشكل الصح بيتقبل
      return this.codes().indexOf(c) > -1;
    },

    /* ---------- الحسابات ---------- */
    accounts: function () { try { return JSON.parse(read(AKEY) || "{}"); } catch (e) { return {}; } },
    account: function (code) { return this.accounts()[fmt(code)] || null; },
    hasPassword: function (code) { var a = this.account(code); return !!(a && a.pw); },

    setPassword: function (code, pw) {
      var self = this, c = fmt(code);
      return hash(c, pw).then(function (h) {
        var db = self.accounts();
        db[c] = db[c] || { code: c, name: "", first: new Date().toISOString() };
        db[c].pw = h;
        db[c].setAt = new Date().toISOString();
        write(AKEY, JSON.stringify(db));
        return true;
      });
    },

    check: function (code, pw) {
      var c = fmt(code), acc = this.account(c);
      if (!acc || !acc.pw) return Promise.resolve(false);
      return hash(c, pw).then(function (h) { return h === acc.pw; });
    },

    /* ---------- الجلسة ---------- */
    current: function () { try { var r = read(SKEY); return r ? JSON.parse(r) : null; } catch (e) { return null; } },
    token: function () { var s = this.current(); return (s && s.token) || null; },
    signIn: function (code, token) {
      var c = fmt(code);
      write(SKEY, JSON.stringify({ code: c, at: new Date().toISOString(), token: token || null }));
      return c;
    },
    signOut: function () { remove(SKEY); },

    /* الصفحات بتستدعيها قبل أي عرض */
    requireLogin: function () {
      if (this.current()) return true;
      var here = location.pathname.split("/").pop() + location.search;
      location.replace("login.html?next=" + encodeURIComponent(here));
      return false;
    }
  };

  window.__abnhBooted = "login";
})();
