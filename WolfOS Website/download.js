/* ============================================
   WolfOS — download.js
   Runs only on download.html. Plain script (loaded with `defer`).
   Firebase is loaded with a DYNAMIC import wrapped in try/catch,
   so even a total Firebase failure can never blank the page —
   the ISO download still starts and a local access code is shown.

   Access codes:
   - signed in  → code is created in Firestore AND linked to the
     account (users/{uid}.accessCode), so it follows the profile.
   - signed out → code is still registered in Firestore so it works
     in WolfOS; a tip invites the user to link it to an account.
============================================ */

(function () {
  "use strict";

  // Root-relative so it works once deployed. On Cloudflare Pages, the
  // 8.4 GB ISO can't be hosted on Pages itself — uncomment the matching
  // entry in `_redirects` to 302 this path to your real ISO host.
  var ISO_PATH = "/WolfOS-1.2.iso";
  var ISO_NAME = "WolfOS-1.2.iso";
  var CHARSET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no ambiguous chars

  var codeEl = document.getElementById("accessCode");
  if (!codeEl) return; // not the download page
  var noteEl = document.getElementById("codeNote");

  /* ---------- Helpers ---------- */
  // 12 characters from CHARSET, formatted as XXXX-XXXX-XXXX
  function localCode() {
    var raw = "";
    var max = CHARSET.length;
    if (window.crypto && window.crypto.getRandomValues) {
      var buf = new Uint32Array(12);
      window.crypto.getRandomValues(buf);
      for (var i = 0; i < 12; i++) raw += CHARSET[buf[i] % max];
    } else {
      for (var j = 0; j < 12; j++) raw += CHARSET[Math.floor(Math.random() * max)];
    }
    return raw.slice(0, 4) + "-" + raw.slice(4, 8) + "-" + raw.slice(8, 12);
  }

  function triggerIsoDownload() {
    var a = document.createElement("a");
    a.href = ISO_PATH;
    a.download = ISO_NAME;
    a.rel = "noopener";
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  function copyText(text, labelEl, defaultLabel, successLabel) {
    var done = function () {
      if (!labelEl) return;
      labelEl.textContent = successLabel;
      setTimeout(function () {
        labelEl.textContent = defaultLabel;
      }, 1800);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(function () {
        fallbackCopy(text, done);
      });
    } else {
      fallbackCopy(text, done);
    }
  }

  function fallbackCopy(text, done) {
    var ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand("copy");
      done();
    } catch (e) {
      /* noop */
    }
    document.body.removeChild(ta);
  }

  // mode: "linked" | "synced" | "local"
  function showCode(code, mode) {
    codeEl.textContent = code;
    if (!noteEl) return;
    if (mode === "linked") {
      noteEl.textContent = "✓ Registered & linked to your account";
      noteEl.className = "code-note synced";
    } else if (mode === "synced") {
      noteEl.textContent = "✓ Registered — this code works in WolfOS";
      noteEl.className = "code-note synced";
    } else {
      noteEl.textContent = "Saved on this device (offline — not yet registered)";
      noteEl.className = "code-note";
    }
  }

  function showAccountTip(signedIn) {
    var card = document.querySelector(".access-card");
    if (!card || document.getElementById("codeTip")) return;
    var p = document.createElement("p");
    p.id = "codeTip";
    p.className = "code-tip";
    if (signedIn) {
      p.innerHTML = "This code is saved to your WolfOS account.";
    } else {
      p.innerHTML =
        'Want this code saved to your profile? ' +
        '<a href="account.html">Create a free WolfOS account</a> ' +
        "and it follows you everywhere.";
    }
    card.appendChild(p);
  }

  /* ---------- 1) Start the ISO download ---------- */
  triggerIsoDownload();
  var manual = document.getElementById("manualDownload");
  if (manual) {
    manual.addEventListener("click", function (e) {
      e.preventDefault();
      triggerIsoDownload();
    });
  }

  /* ---------- Shared state ---------- */
  var state = { code: null };
  var fb = null; // Firebase module, once (if) loaded

  var record = null;
  try {
    record = JSON.parse(localStorage.getItem("wolfos_license") || "null");
  } catch (e) {
    record = null;
  }

  // Drop any cached code that doesn't match the current XXXX-XXXX-XXXX
  // format (e.g. older 19-char "WOLF-" codes) so we generate a fresh one.
  if (record && record.code && record.code.length !== 14) {
    record = null;
    try { localStorage.removeItem("wolfos_license"); } catch (e) { /* ignore */ }
  }

  function persist(code, synced) {
    record = { code: code, synced: synced, ts: Date.now() };
    try {
      localStorage.setItem("wolfos_license", JSON.stringify(record));
    } catch (e) {
      /* localStorage unavailable — still fine, code is on screen */
    }
  }

  function finish(code, mode) {
    state.code = code;
    showCode(code, mode);
  }

  function useLocalCode() {
    if (record && record.code) {
      finish(record.code, record.synced ? "synced" : "local");
      return;
    }
    var code = localCode();
    persist(code, false);
    finish(code, "local");
  }

  /* ---------- Buttons (work with or without Firebase) ---------- */
  function wireButtons() {
    var copyBtn = document.getElementById("copyCodeBtn");
    var copyLabel = document.getElementById("copyLabel");
    if (copyBtn && !copyBtn.dataset.wired) {
      copyBtn.dataset.wired = "1";
      copyBtn.addEventListener("click", function () {
        copyText(state.code, copyLabel, "Copy code", "Copied!");
      });
    }

    var shareUrl = "https://wolfos.org";
    var shareData = {
      title: "WolfOS Core 1.2",
      text: "Check out WolfOS Core 1.2 — a fast, secure, free and open-source operating system.",
      url: shareUrl,
    };

    var shareBtn = document.getElementById("shareBtn");
    var shareLabel = document.getElementById("shareLabel");
    if (shareBtn && !shareBtn.dataset.wired) {
      shareBtn.dataset.wired = "1";
      shareBtn.addEventListener("click", function () {
        if (navigator.share) {
          navigator.share(shareData).catch(function () {
            /* cancelled */
          });
        } else {
          copyText(
            shareData.text + " " + shareUrl,
            shareLabel,
            "Share WolfOS",
            "Copied to clipboard!"
          );
        }
      });
    }

    var copyLinkBtn = document.getElementById("copyLinkBtn");
    var copyLinkLabel = document.getElementById("copyLinkLabel");
    if (copyLinkBtn && !copyLinkBtn.dataset.wired) {
      copyLinkBtn.dataset.wired = "1";
      copyLinkBtn.addEventListener("click", function () {
        copyText(shareUrl, copyLinkLabel, "Copy link", "Link copied!");
      });
    }

    var verifyForm = document.getElementById("verifyForm");
    if (verifyForm && !verifyForm.dataset.wired) {
      verifyForm.dataset.wired = "1";
      var input = document.getElementById("verifyInput");
      var result = document.getElementById("verifyResult");
      verifyForm.addEventListener("submit", function (e) {
        e.preventDefault();
        var value = (input.value || "").trim().toUpperCase();
        result.className = "verify-result";
        if (!fb) {
          result.textContent = "The license server is offline right now — try again later.";
          result.classList.add("bad");
          return;
        }
        result.textContent = "Checking…";
        fb.verifyAccessCode(value)
          .then(function (res) {
            result.className = "verify-result";
            if (res.valid) {
              result.textContent = "✓ Valid — this is an active WolfOS access code.";
              result.classList.add("ok");
            } else if (res.reason === "format") {
              result.textContent = "✗ A code looks like XXXX-XXXX-XXXX (letters and numbers).";
              result.classList.add("bad");
            } else if (res.reason === "not_found") {
              result.textContent = "✗ We couldn’t find that code.";
              result.classList.add("bad");
            } else {
              result.textContent = "✗ That code is no longer active.";
              result.classList.add("bad");
            }
          })
          .catch(function (err) {
            console.warn("[WolfOS] Verify failed:", err);
            result.className = "verify-result bad";
            result.textContent = "Couldn’t reach the license server — try again later.";
          });
      });
    }
  }

  /* ---------- Create a code for a signed-in user ---------- */
  function createForUser(user) {
    fb.createAccessCode({
      uid: user.uid,
      email: user.email,
      edition: "Core",
      version: "1.2",
    })
      .then(function (code) {
        persist(code, true);
        finish(code, "linked");
        wireButtons();
        showAccountTip(true);
        try {
          fb.trackEvent("access_code_created", { edition: "Core", linked: true });
        } catch (e) {}
      })
      .catch(function (err) {
        console.warn("[WolfOS] Could not register code — using a local code:", err);
        useLocalCode();
        wireButtons();
        showAccountTip(true);
      });
  }

  /* ---------- Decide which code to show ---------- */
  function run(user) {
    if (user) {
      // Signed in — reuse the account's code, or make + link a new one
      fb.getProfile(user.uid)
        .then(function (profile) {
          if (profile && profile.accessCode) {
            persist(profile.accessCode, true);
            finish(profile.accessCode, "linked");
            wireButtons();
            showAccountTip(true);
          } else {
            createForUser(user);
          }
        })
        .catch(function () {
          createForUser(user);
        });
    } else {
      // Signed out — reuse this browser's code, or register a new one
      if (record && record.code) {
        finish(record.code, record.synced ? "synced" : "local");
        wireButtons();
        showAccountTip(false);
        return;
      }
      fb.createAccessCode({ edition: "Core", version: "1.2" })
        .then(function (code) {
          persist(code, true);
          finish(code, "synced");
          wireButtons();
          showAccountTip(false);
          try {
            fb.trackEvent("access_code_created", { edition: "Core", linked: false });
          } catch (e) {}
        })
        .catch(function (err) {
          console.warn("[WolfOS] Firestore write failed — using a local code:", err);
          useLocalCode();
          wireButtons();
          showAccountTip(false);
        });
    }
  }

  /* ---------- Boot: load Firebase, fall back gracefully ---------- */
  if (noteEl) noteEl.textContent = "Preparing your access code…";
  codeEl.textContent = "••••-••••-••••";

  import("./firebase.js")
    .then(function (mod) {
      fb = mod;
      try {
        fb.trackEvent("download_started", { file: ISO_NAME, edition: "Core" });
      } catch (e) {
        /* analytics is best-effort */
      }

      // watchAuth fires once immediately with the restored user (or null)
      var handled = false;
      fb.watchAuth(function (user) {
        if (handled) return;
        handled = true;
        run(user);
      });
    })
    .catch(function (err) {
      console.warn("[WolfOS] Firebase failed to load — using a local code:", err);
      useLocalCode();
      wireButtons();
      showAccountTip(false);
    });
})();
