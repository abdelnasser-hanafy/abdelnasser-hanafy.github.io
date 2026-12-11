/* زرار ريفريش في كل صفحة */
(function () {
  "use strict";
  function build() {
    if (document.getElementById("rf-btn")) return;
    var page = document.body.getAttribute("data-page") || "";
    var b = document.createElement("button");
    b.type = "button";
    b.id = "rf-btn";
    b.className = "rf-btn";
    b.setAttribute("aria-label", "ريفريش");
    b.innerHTML = '<span class="rf-ic">↻</span><span>ريفريش</span>';
    b.addEventListener("click", function () {
      b.disabled = true;
      b.classList.add("busy");
      if (page === "open") { try { sessionStorage.setItem("qz.soft", "1"); } catch (e) {} }
      setTimeout(function () { location.reload(); }, 60);
    });
    document.body.appendChild(b);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", build);
  else build();
})();
