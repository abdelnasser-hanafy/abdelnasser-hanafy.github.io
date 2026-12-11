/* سطر إعلان الصفحة الرئيسية · بيتجدد لوحده */
(function () {
  "use strict";
  var box = null;
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function build() {
    if (document.getElementById("ann-bar")) { box = document.getElementById("ann-bar"); return; }
    var main = document.querySelector("main");
    var host = main ? main.parentNode : document.body;
    box = document.createElement("div");
    box.id = "ann-bar";
    box.className = "ann-bar";
    box.hidden = true;
    if (main) host.insertBefore(box, main);
    else {
      var hdr = document.querySelector("header");
      if (hdr && hdr.parentNode) hdr.parentNode.insertBefore(box, hdr.nextSibling);
      else host.insertBefore(box, host.firstChild);
    }
  }
  function paint() {
    if (!box || !window.REMOTE || !window.REMOTE.announcements) return;
    window.REMOTE.announcements(1).then(function (r) {
      var list = Array.isArray(r) ? r : (r && (r.rows || r.items || r.announcements)) || [];
      var a = list[0];
      var txt = a && (a.body || a.text || "");
      if (!txt) { box.hidden = true; return; }
      box.innerHTML = '<div class="container ann-in"><span class="ann-dot" aria-hidden="true"></span>' +
        '<b>إعلان</b><span class="ann-txt">' + esc(txt) + "</span></div>";
      box.hidden = false;
    }).catch(function () { box.hidden = true; });
  }
  function start() { build(); paint(); setInterval(paint, 60000); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
