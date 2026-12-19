/* إشعارات الموبايل (Web Push) — منصة م. عبدالناصر حنفي */
window.PUSH = (function () {
  var VAPID_PUBLIC = "BAUHA5OgWN9mH-Vm1QRFai-gfonrOY77Uxdy5vMgQtXU8Mo8S5WMDX33K3VT1z8kPplkgMXJzGfu-WHCcVijOlA";
  var reg = null;

  function b64uToBytes(s) {
    s = String(s || "").replace(/-/g, "+").replace(/_/g, "/");
    while (s.length % 4) s += "=";
    var raw = atob(s);
    var out = new Uint8Array(raw.length);
    for (var i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
  }

  function supported() {
    return ("serviceWorker" in navigator) && ("PushManager" in window) && ("Notification" in window);
  }

  function permission() {
    if (!supported()) return "unsupported";
    return Notification.permission;
  }

  function isIOS() {
    return /iPad|iPhone|iPod/.test(navigator.userAgent);
  }

  function standalone() {
    return (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) ||
      navigator.standalone === true;
  }

  function register() {
    if (reg) return Promise.resolve(reg);
    return navigator.serviceWorker.register("/sw.js", { scope: "/" }).then(function (r) {
      reg = r;
      return r;
    });
  }

  function subJSON(sub) {
    var j = sub && sub.toJSON ? sub.toJSON() : {};
    var keys = (j && j.keys) || {};
    return { endpoint: sub.endpoint, p256dh: keys.p256dh || "", auth: keys.auth || "" };
  }

  /* opts: {role:'teacher'|'student', password, attempt} */
  function enable(opts) {
    opts = opts || {};
    if (!supported()) return Promise.resolve({ ok: false, reason: "unsupported" });
    var ask;
    try {
      ask = Notification.requestPermission();
    } catch (e) {
      ask = Promise.resolve("denied");
    }
    return ask.then(function (perm) {
      if (perm !== "granted") return { ok: false, reason: perm === "denied" ? "denied" : "dismissed" };
      return register()
        .then(function () { return navigator.serviceWorker.ready; })
        .then(function (r) {
          return r.pushManager.getSubscription().then(function (sub) {
            if (sub) return sub;
            return r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64uToBytes(VAPID_PUBLIC) });
          });
        })
        .then(function (sub) {
          var body = subJSON(sub);
          if (opts.role === "teacher") return window.REMOTE.pushSubTeacher(opts.password, body);
          if (opts.attempt) return window.REMOTE.pushSubStudent(opts.attempt, body);
          return window.REMOTE.pushSubStudentWeb(body);
        })
        .then(function (res) {
          return res && res.ok ? { ok: true } : { ok: false, reason: "server", res: res };
        })
        .catch(function (err) {
          return { ok: false, reason: "error", error: String((err && err.message) || err) };
        });
    });
  }

  function state() {
    return register().then(function () { return navigator.serviceWorker.ready; })
      .then(function (r) { return r.pushManager.getSubscription(); })
      .then(function (sub) { return { subscribed: !!sub, permission: permission() }; })
      .catch(function () { return { subscribed: false, permission: permission() }; });
  }

  return {
    supported: supported,
    permission: permission,
    isIOS: isIOS,
    standalone: standalone,
    enable: enable,
    state: state
  };
})();
