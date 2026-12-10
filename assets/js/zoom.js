/* تبديل عرض الصفحة: موبايل / كمبيوتر — للطالب */
(function () {
  "use strict";
  var KEY = "abnh.view";
  function isPhone() { return Math.min(screen.width || 0, window.innerWidth || 0) < 820; }
  function saved() { try { var v = localStorage.getItem(KEY); return (v === "mobile" || v === "desktop") ? v : null; } catch (e) { return null; } }
  var cur = saved() || (isPhone() ? "mobile" : "desktop");

  function build() {
    if (document.getElementById("view-box")) return;
    var box = document.createElement("div");
    box.className = "view-box";
    box.id = "view-box";
    box.innerHTML = '<button type="button" class="view-btn" id="view-toggle">' +
      (cur === "desktop" ? "عرض الموبايل" : "عرض الكمبيوتر") + "</button>";
    document.body.appendChild(box);
    document.documentElement.classList.toggle("view-mobile", cur === "mobile");
    document.documentElement.classList.toggle("view-desktop", cur === "desktop");
    document.documentElement.classList.toggle("phone-desktop", cur === "desktop" && isPhone());
    document.getElementById("view-toggle").addEventListener("click", function () {
      var next = cur === "desktop" ? "mobile" : "desktop";
      try { localStorage.setItem(KEY, next); } catch (e) {}
      location.reload();
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", build);
  else build();
})();
