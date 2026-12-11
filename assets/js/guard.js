/* حراسة النسخة
   لو تحديث جديد كسر الصفحة (سكربت وقع قبل ما الصفحة تشتغل)، الصفحة بترجع لوحدها
   للنسخة اللي قبل التحديث، وبتقول للمعلّم إن ده حصل. من غير ما يحتاج يعمل حاجة. */
(function () {
  "use strict";
  var TRIED = "abnh.rb.tried";
  var VER = (document.querySelector('meta[name="app-version"]') || {}).content || "v";

  function prevSrc(src) {
    return String(src).replace(/([^\/?]+)\.js(\?.*)?$/, "$1.prev.js");
  }
  function targets() {
    return [].slice.call(document.querySelectorAll('script[src*="assets/js/"]')).filter(function (s) {
      var src = s.getAttribute("src") || "";
      return src.indexOf("guard.js") < 0 && src.indexOf(".prev.js") < 0;
    });
  }
  function loadPrev() {
    targets().forEach(function (s) {
      var n = document.createElement("script");
      n.src = prevSrc(s.getAttribute("src"));
      n.setAttribute("data-rollback", "1");
      document.body.appendChild(n);
    });
  }
  function banner() {
    var bar = document.createElement("div");
    bar.className = "rb-bar";
    bar.innerHTML = '<span>التحديث الأخير مش اشتغل تمام، فرجّعنا النسخة اللي قبله. لو حابب تجرّبه تاني:</span>' +
      '<button type="button" id="rb-retry">جرّب التحديث</button>' +
      '<button type="button" id="rb-ok">تمام</button>';
    document.body.appendChild(bar);
    var retry = document.getElementById("rb-retry");
    if (retry) retry.addEventListener("click", function () {
      try { sessionStorage.removeItem(TRIED); } catch (e) {}
      location.reload();
    });
    var ok = document.getElementById("rb-ok");
    if (ok) ok.addEventListener("click", function () { bar.parentNode && bar.parentNode.removeChild(bar); });
  }

  var NEED = { open: "exam", admin: "admin", login: "login", home: "app", lesson: "app", chapter: "app", sup: "sup" };
  function bootedOk() {
    var el = document.documentElement.getAttribute("data-page") ? document.documentElement : document.body;
    var page = (el && el.getAttribute("data-page")) || "";
    var need = NEED[page];
    if (!need) return !!window.__abnhBooted;
    return window.__abnhBooted === need;
  }

  function check() {
    if (bootedOk()) { try { sessionStorage.removeItem(TRIED); } catch (e) {} return; }
    if (navigator.onLine === false) return;
    var tried = "";
    try { tried = sessionStorage.getItem(TRIED) || ""; } catch (e) {}
    if (!tried) {
      try { sessionStorage.setItem(TRIED, VER); } catch (e) {}
      location.reload();
      return;
    }
    loadPrev();
    banner();
  }

  function start() { setTimeout(check, 6000); }
  if (document.readyState === "complete") start();
  else window.addEventListener("load", start);
})();
