/* «الدعم معاك»: زرار صغير بيفتح واتساب المستر على طول برسالة جاهزة فيها اسم الامتحان واسم الطالب.
   بيستخدمه open.js في صفحة الامتحان، وبيتكمّل لوحده في أي مكان فيه data-support-row. */
(function () {
  "use strict";
  var PHONE = "201558529716";
  var S = { exam: "", name: "" };

  function msg() {
    var t = "السلام عليكم أ/ سعيد،";
    t += S.exam ? " عندي مشكلة في امتحان " + S.exam : " عندي مشكلة في المنصة";
    if (S.name) t += " — اسمي: " + S.name;
    return t;
  }
  function href() { return "https://wa.me/" + PHONE + "?text=" + encodeURIComponent(msg()); }
  function reentryMsg() {
    var t = "السلام عليكم أ/ سعيد، محاولتي مقفولة في امتحان " + (S.exam || "");
    if (S.name) t += " — اسمي: " + S.name;
    if (S.group) t += " — مجموعتي: " + S.group;
    t += " — ممكن تدخلني؟";
    return t;
  }
  function reentryHref() { return "https://wa.me/" + PHONE + "?text=" + encodeURIComponent(reentryMsg()); }
  function attr(u) { return String(u).replace(/&/g, "&amp;").replace(/"/g, "&quot;"); }

  var ICON = '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" fill="currentColor">' +
    '<path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.6-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.1-.2 0-.4.1-.5l.5-.6c.1-.2.1-.3 0-.5l-.7-1.7c-.1-.3-.3-.3-.5-.3h-.5c-.2 0-.5.1-.7.4-.3.3-.9.9-.9 2.1 0 1.2.9 2.4 1 2.6.1.2 1.7 2.7 4.2 3.7 2.1.8 2.5.7 2.9.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.1-1.2 0-.1-.1-.1-.3-.2Z"/></svg>';

  function row() {
    return '<div class="sup-row"><a class="sup-btn" href="' + attr(href()) + '" target="_blank" rel="noopener" ' +
      'aria-label="كلّم الدعم على واتساب">' + ICON + '<span>الدعم معاك</span></a></div>';
  }
  function inline(label) {
    return '<a class="sup-link" href="' + attr(href()) + '" target="_blank" rel="noopener">' +
      (label || "كلّم الدعم") + "</a>";
  }

  window.SUPPORT = {
    href: href, row: row, inline: inline, reentryHref: reentryHref,
    setGroup: function (g) { S.group = g ? String(g) : ""; },
    setExam: function (t) { S.exam = t ? String(t) : ""; },
    setName: function (n) { S.name = n ? String(n) : ""; }
  };


  /* الستايل بيتحط هنا عشان الزرار يبان صح في أي صفحة من غير تعديل ملف الستايل */
  (function css() {
    if (document.getElementById("sup-css") || !document.head) return;
    var st = document.createElement("style");
    st.id = "sup-css";
    st.textContent =
      ".sup-row{display:flex;justify-content:center;margin:14px 0 2px}" +
      ".sup-btn{display:inline-flex;align-items:center;gap:7px;padding:9px 14px;border-radius:999px;background:#fff;" +
      "border:1px solid rgba(13,35,64,.14);color:#0d2340;text-decoration:none;font-size:12.5px;font-weight:800;" +
      "box-shadow:0 6px 16px rgba(4,16,31,.08)}" +
      ".sup-btn svg{width:15px;height:15px;flex:0 0 auto;color:#1FA855}" +
      ".sup-btn:active{background:#eef4fb}" +
      ".sup-link{color:#1f5fae;font-weight:800;text-decoration:underline;text-underline-offset:3px}";
    document.head.appendChild(st);
  })();

  function fill() {
    var slots = document.querySelectorAll("[data-support-row]");
    for (var i = 0; i < slots.length; i++) slots[i].innerHTML = row();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", fill);
  else fill();
})();
