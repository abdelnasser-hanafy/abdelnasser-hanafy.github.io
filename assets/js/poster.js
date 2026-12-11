/* مولّد بوست الإعلان (1080×1080) — بيرسم على canvas وبيدي صورة PNG */
(function () {
  var W = 1080, H = 1080;
  var NAVY = "#0D2340", NAVY2 = "#16395F", GOLD = "#E8A33D", GOLD2 = "#F2B75C",
      WHITE = "#FFFFFF", MUTED = "#5B6B7F", INK = "#16202D";

  function rr(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function durLabel(min) {
    min = Number(min) || 0;
    if (!min) return "";
    if (min >= 60 && min % 60 === 0) {
      var h = min / 60;
      return h === 1 ? "ساعة" : h === 2 ? "ساعتين" : h + " ساعات";
    }
    if (min > 60) {
      var hh = Math.floor(min / 60), mm = min % 60;
      return (hh === 1 ? "ساعة" : hh + " ساعات") + " و" + mm + " دقيقة";
    }
    return min + " دقيقة";
  }

  function font(ctx, weight, size) { ctx.font = weight + " " + size + "px Cairo, system-ui, sans-serif"; }

  function fit(ctx, text, weight, size, maxW, minSize) {
    var s = size;
    while (s > (minSize || 16)) {
      font(ctx, weight, s);
      if (ctx.measureText(text).width <= maxW) break;
      s -= 2;
    }
    return s;
  }

  var DEFAULT_RULES = [
    "اكتب اسمك ومجموعتك زي ما هما في المدرسة",
    "الامتحان بيفتح على الشاشة الكاملة، ومتفلّش من الصفحة",
    "الوقت بيمشي من أول ما تبدأ، وبيتسلّم لوحده لما يخلص"
  ];

  function Poster() {}

  Poster.prototype.ready = function () {
    if (!document.fonts || !document.fonts.load) return Promise.resolve();
    return Promise.all([
      document.fonts.load('400 40px Cairo', 'الأحياء سهلة متصعبهاش'),
      document.fonts.load('700 40px Cairo', 'الأحياء سهلة متصعبهاش'),
      document.fonts.load('800 40px Cairo', 'الأحياء سهلة متصعبهاش')
    ]).catch(function () {});
  };

  Poster.prototype.draw = function (ctx, d) {
    d = d || {};
    var title = (d.title || "امتحان").trim();
    var dateText = (d.date || "").trim();
    var link = (d.link || "").replace(/^https?:\/\//, "");
    var fullLink = d.link || "";
    var count = d.count || 0, minutes = d.minutes || 0;
    var kind = d.kind || "اختيار من متعدد";
    var teacher = d.teacher || "م. عبدالناصر حنفي";
    var subject = d.subject || "الأحياء والجيولوجيا · الصف الثالث الثانوي";
    var slogan = d.slogan || "الأحياء سهلة… متصعبهاش";

    ctx.save();
    ctx.clearRect(0, 0, W, H);

    /* خلفية */
    var g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, NAVY);
    g.addColorStop(.55, NAVY2);
    g.addColorStop(1, "#0A1B31");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    var gl = ctx.createRadialGradient(880, 90, 10, 880, 90, 520);
    gl.addColorStop(0, "rgba(31,95,174,.55)");
    gl.addColorStop(1, "rgba(31,95,174,0)");
    ctx.fillStyle = gl;
    ctx.fillRect(0, 0, W, H);

    /* نقط خفيفة */
    ctx.fillStyle = "rgba(255,255,255,.05)";
    for (var yy = 40; yy < H; yy += 54) {
      for (var xx = 40; xx < W; xx += 54) {
        ctx.beginPath(); ctx.arc(xx, yy, 1.6, 0, Math.PI * 2); ctx.fill();
      }
    }

    /* إطار */
    ctx.strokeStyle = "rgba(232,163,61,.32)";
    ctx.lineWidth = 2;
    rr(ctx, 26, 26, W - 52, H - 52, 40); ctx.stroke();

    /* هيدر: لوجو + اسم المدرس */
    var lx = 922, ly = 74, ls = 86;
    rr(ctx, lx, ly, ls, ls, 24);
    ctx.fillStyle = "rgba(255,255,255,.06)"; ctx.fill();
    ctx.strokeStyle = "rgba(232,163,61,.55)"; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = GOLD2; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.direction = "rtl";
    font(ctx, 800, 46);
    ctx.fillText("ع", lx + ls / 2, ly + ls / 2 + 3);

    ctx.textAlign = "right"; ctx.textBaseline = "alphabetic";
    ctx.fillStyle = WHITE; font(ctx, 800, 34);
    ctx.fillText(teacher, lx - 22, ly + 36);
    ctx.fillStyle = "rgba(255,255,255,.70)"; font(ctx, 600, 23);
    ctx.fillText(subject, lx - 22, ly + 76);

    /* بادج */
    var badge = d.badge || "امتحان جديد";
    font(ctx, 800, 25);
    var bw = ctx.measureText(badge).width + 58;
    rr(ctx, (W - bw) / 2, 214, bw, 54, 27);
    ctx.fillStyle = GOLD; ctx.fill();
    ctx.fillStyle = NAVY; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(badge, W / 2, 214 + 29);

    /* عنوان */
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = "rgba(242,183,92,.95)"; font(ctx, 700, 28);
    ctx.fillText("امتحان", W / 2, 322);
    var ts = fit(ctx, title, 800, 86, 900, 48);
    font(ctx, 800, ts);
    ctx.fillStyle = WHITE;
    ctx.fillText(title, W / 2, 322 + 92);

    /* معلومات */
    var chips = [];
    if (count) chips.push(count + " سؤال");
    if (minutes) chips.push(durLabel(minutes));
    if (kind) chips.push(kind);
    font(ctx, 700, 27);
    var widths = chips.map(function (c) { return ctx.measureText(c).width + 52; });
    var total = widths.reduce(function (a, b) { return a + b; }, 0) + (chips.length - 1) * 16;
    var cx = (W - total) / 2, cy = 466;
    chips.forEach(function (c, i) {
      rr(ctx, cx, cy, widths[i], 62, 31);
      ctx.fillStyle = "rgba(255,255,255,.09)"; ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,.16)"; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.fillStyle = WHITE; font(ctx, 700, 27);
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(c, cx + widths[i] / 2, cy + 32);
      cx += widths[i] + 16;
    });

    /* الميعاد */
    var when = dateText ? "الميعاد: " + dateText : "الميعاد: هيتعلن قريبًا";
    var bandY = 562, bandH = 76, bandW = 850, bandX = (W - bandW) / 2;
    rr(ctx, bandX, bandY, bandW, bandH, 20);
    ctx.fillStyle = "rgba(232,163,61,.14)"; ctx.fill();
    ctx.strokeStyle = "rgba(232,163,61,.45)"; ctx.lineWidth = 2; ctx.stroke();
    var ws = fit(ctx, when, 700, 31, bandW - 60, 22);
    font(ctx, 700, ws);
    ctx.fillStyle = "#F6D79B"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(when, W / 2, bandY + bandH / 2 + 2);

    /* تعليمات */
    var rules = (d.rules && d.rules.length) ? d.rules : DEFAULT_RULES;
    ctx.textAlign = "right"; ctx.textBaseline = "alphabetic";
    ctx.fillStyle = "rgba(242,183,92,.95)"; font(ctx, 800, 24);
    ctx.fillText("قبل ما تبدأ", 990, 692);
    var ry = 740;
    rules.forEach(function (r) {
      ctx.fillStyle = GOLD; font(ctx, 800, 24);
      ctx.textAlign = "center";
      ctx.fillText("•", 990, ry);
      var rs = fit(ctx, r, 600, 26, 800, 19);
      font(ctx, 600, rs);
      ctx.fillStyle = "rgba(255,255,255,.88)";
      ctx.textAlign = "right";
      ctx.fillText(r, 966, ry);
      ry += 52;
    });

    /* لينك + QR */
    var bx = 90, by = 878, bw2 = 900, bh = 112;
    rr(ctx, bx, by, bw2, bh, 22);
    ctx.fillStyle = "#FFFFFF"; ctx.fill();

    var qs = 100, qx = bx + 10, qy = by + (bh - qs) / 2;
    if (fullLink && window.qrcode) {
      try {
        var qr = window.qrcode(0, "M");
        qr.addData(fullLink);
        qr.make();
        ctx.save();
        ctx.translate(qx, qy);
        qr.renderTo2dContext(ctx, qs / qr.getModuleCount());
        ctx.restore();
      } catch (e) {}
    }

    ctx.textAlign = "right"; ctx.textBaseline = "alphabetic";
    ctx.fillStyle = MUTED; font(ctx, 600, 20);
    ctx.fillText("لينك الامتحان", bx + bw2 - 26, by + 40);

    ctx.direction = "ltr";
    ctx.textAlign = "left";
    var ls2 = fit(ctx, link, 700, 29, bw2 - 28 - (qx + qs + 22) + bx, 15);
    font(ctx, 700, ls2);
    ctx.fillStyle = NAVY;
    ctx.fillText(link, qx + qs + 20, by + 84);

    /* شعار */
    ctx.direction = "rtl";
    ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
    ctx.fillStyle = "rgba(242,183,92,.92)"; font(ctx, 700, 23);
    ctx.fillText(slogan, W / 2, 1036);

    ctx.restore();
    return ctx.canvas;
  };

  Poster.prototype.toBlob = function (d) {
    var cv = document.createElement("canvas");
    cv.width = W; cv.height = H;
    var ctx = cv.getContext("2d");
    this.draw(ctx, d);
    return new Promise(function (res) {
      if (cv.toBlob) cv.toBlob(function (b) { res(b); }, "image/png", 0.95);
      else res(null);
    });
  };

  Poster.prototype.message = function (d) {
    d = d || {};
    var link = d.link || "";
    var lines = [];
    lines.push("📢 امتحان " + (d.title || "").trim());
    lines.push((d.teacher || "م. عبدالناصر حنفي") + " · " + (d.subject || "الأحياء والجيولوجيا · الصف الثالث الثانوي"));
    lines.push("");
    if ((d.date || "").trim()) lines.push("🗓 الميعاد: " + d.date.trim());
    if (d.minutes) lines.push("⏱ المدة: " + durLabel(d.minutes));
    if (d.count) lines.push("📝 عدد الأسئلة: " + d.count + " سؤال");
    lines.push("");
    lines.push("قبل ما تبدأ:");
    ((d.rules && d.rules.length) ? d.rules : DEFAULT_RULES).forEach(function (r) { lines.push("• " + r); });
    lines.push("");
    lines.push("🔗 لينك الامتحان:");
    lines.push(link);
    lines.push("");
    lines.push(d.slogan || "الأحياء سهلة… متصعبهاش");
    return lines.join("\n");
  };

  window.Poster = new Poster();
})();
