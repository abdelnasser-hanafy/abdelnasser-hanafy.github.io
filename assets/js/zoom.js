/* تكبير وتصغير النص للطالب — بيشتغل على الموبايل والكمبيوتر، ويفضل محفوظ */
(function () {
  "use strict";
  var KEY = "abnh.zoom";
  var MIN = 0.9, MAX = 1.5, STEP = 0.1;
  function read() {
    try { var v = Number(localStorage.getItem(KEY)); return isFinite(v) && v ? v : 1; } catch (e) { return 1; }
  }
  function apply(z) {
    z = Math.min(MAX, Math.max(MIN, Math.round(z * 10) / 10));
    var root = document.documentElement;
    root.style.zoom = z === 1 ? "" : String(z);
    try { localStorage.setItem(KEY, String(z)); } catch (e) {}
    var lbl = document.getElementById("zoo-val");
    if (lbl) lbl.textContent = Math.round(z * 100) + "%";
    return z;
  }
  function build() {
    if (document.getElementById("zoom-box")) return;
    var box = document.createElement("div");
    box.className = "zoom-box";
    box.id = "zoom-box";
    box.innerHTML =
      '<button type="button" class="zoom-btn" id="zoo-in" aria-label="تكبير النص" title="تكبير النص">أ+</button>' +
      '<span class="zoom-val" id="zoo-val" dir="ltr"></span>' +
      '<button type="button" class="zoom-btn" id="zoo-out" aria-label="تصغير النص" title="تصغير النص">أ−</button>';
    document.body.appendChild(box);
    var z = read();
    apply(z);
    box.addEventListener("click", function (e) {
      var b = e.target.closest(".zoom-btn");
      if (!b) return;
      var cur = read();
      apply(b.id === "zoo-in" ? cur + STEP : cur - STEP);
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", build);
  else build();
})();
