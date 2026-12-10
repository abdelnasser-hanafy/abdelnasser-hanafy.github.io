/* التخزين: المحتوى (المعلّم بيعدّله) + جلسة الدخول
   ملاحظة: دلوقتي كله في متصفح المعلّم. بعد ربط قاعدة البيانات، الدالتين
   Content.get و Content.save هيتحوّلوا لطلبات API، والباقي في الصفحات يفضل زي ما هو. */

(function () {
  "use strict";

  var CKEY = "abnh.content.v1";   // المحتوى المعدّل
  var AKEY = "abnh.admin.v1";     // بصمة كلمة سر المعلّم
  var SKEY = "abnh.admin.session"; // جلسة الدخول (بتخلص مع قفل التاب)

  function read(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function write(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }

  window.Content = {
    key: CKEY,
    get: function () {
      var raw = read(CKEY);
      if (!raw) return window.SEED;
      try {
        var o = JSON.parse(raw);
        return (o && o.chapters && o.chapters.length) ? o : window.SEED;
      } catch (e) { return window.SEED; }
    },
    save: function (obj) { return write(CKEY, JSON.stringify(obj)); },
    reset: function () { try { localStorage.removeItem(CKEY); } catch (e) {} },
    isCustom: function () { return !!read(CKEY); },
    exportJSON: function () { return JSON.stringify(this.get(), null, 2); }
  };

  window.Auth = {
    /* بصمة كلمة السر: SHA-256 لو المتصفح بيدعمها، وإلا بديل بسيط للعرض */
    hash: function (pw) {
      var text = "abnh:" + pw;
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
    },
    hasPassword: function () { return !!read(AKEY); },
    check: function (pw) {
      var self = this, stored = read(AKEY);
      if (!stored) return Promise.resolve(pw === "abnh2026");
      return self.hash(pw).then(function (h) { return h === stored; });
    },
    setPassword: function (pw) {
      return this.hash(pw).then(function (h) { write(AKEY, h); return true; });
    },
    signedIn: function () {
      try { return sessionStorage.getItem(SKEY) === "1"; } catch (e) { return false; }
    },
    signIn: function () { try { sessionStorage.setItem(SKEY, "1"); } catch (e) {} },
    signOut: function () { try { sessionStorage.removeItem(SKEY); } catch (e) {} }
  };
})();
