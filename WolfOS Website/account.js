/* ============================================
   WolfOS — account.js
   Runs only on account.html. Plain script (loaded with `defer`).
   Firebase is loaded with a DYNAMIC import wrapped in try/catch,
   so a Firebase failure shows a friendly message instead of a
   broken page.
============================================ */

(function () {
  "use strict";

  var loadingEl = document.getElementById("authLoading");
  var signedOutEl = document.getElementById("authSignedOut");
  var signedInEl = document.getElementById("authSignedIn");
  if (!loadingEl || !signedOutEl || !signedInEl) return; // not the account page

  function show(el) {
    loadingEl.style.display = el === loadingEl ? "" : "none";
    signedOutEl.style.display = el === signedOutEl ? "" : "none";
    signedInEl.style.display = el === signedInEl ? "" : "none";
  }

  /* ---------- Tabs (Sign in / Create account) ---------- */
  var tabs = document.querySelectorAll(".auth-tab");
  var panels = {
    signin: document.getElementById("panelSignin"),
    signup: document.getElementById("panelSignup"),
  };
  tabs.forEach(function (tab) {
    tab.addEventListener("click", function () {
      tabs.forEach(function (t) {
        t.classList.toggle("active", t === tab);
      });
      var which = tab.dataset.tab;
      Object.keys(panels).forEach(function (key) {
        panels[key].classList.toggle("active", key === which);
      });
      clearMessages();
    });
  });

  /* ---------- Friendly error messages ---------- */
  function friendlyError(err) {
    var code = (err && err.code) || "";
    switch (code) {
      case "auth/invalid-email":
        return "That doesn't look like a valid email address.";
      case "auth/email-already-in-use":
        return "An account already exists with that email. Try signing in.";
      case "auth/weak-password":
        return "Please choose a password of at least 6 characters.";
      case "auth/invalid-credential":
      case "auth/wrong-password":
      case "auth/user-not-found":
        return "Email or password is incorrect.";
      case "auth/too-many-requests":
        return "Too many attempts — please wait a moment and try again.";
      case "auth/network-request-failed":
        return "Network problem — check your connection and try again.";
      case "auth/popup-blocked":
        return "Your browser blocked the Google sign-in popup. Allow popups for this site and try again.";
      case "auth/account-exists-with-different-credential":
        return "An account already exists with that email. Sign in with your password instead.";
      case "auth/unauthorized-domain":
        return "This site isn't authorised for Google sign-in yet — add its domain in Firebase → Authentication → Settings.";
      case "auth/operation-not-allowed":
        return "Google sign-in isn't enabled for this project yet.";
      default:
        return "Something went wrong. Please try again.";
    }
  }

  var signinMsg = document.getElementById("signinMsg");
  var signupMsg = document.getElementById("signupMsg");
  var googleMsg = document.getElementById("googleMsg");
  function clearMessages() {
    [signinMsg, signupMsg, googleMsg].forEach(function (m) {
      if (m) {
        m.textContent = "";
        m.className = "auth-msg";
      }
    });
  }
  function setMsg(el, text, kind) {
    if (!el) return;
    el.textContent = text;
    el.className = "auth-msg" + (kind ? " " + kind : "");
  }

  function initials(name, email) {
    var src = (name || "").trim();
    if (src) {
      var parts = src.split(/\s+/);
      return (parts[0][0] + (parts[1] ? parts[1][0] : "")).toUpperCase();
    }
    return (email || "?").charAt(0).toUpperCase();
  }

  function formatDate(value) {
    try {
      var d;
      if (value && typeof value.toDate === "function") d = value.toDate();
      else if (value) d = new Date(value);
      else return "—";
      return d.toLocaleDateString(undefined, {
        year: "numeric",
        month: "long",
        day: "numeric",
      });
    } catch (e) {
      return "—";
    }
  }

  function escapeHtml(s) {
    return (s || "").toString().replace(/[&<>"']/g, function (ch) {
      return {
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      }[ch];
    });
  }

  /* ---------- Load Firebase, then wire everything up ---------- */
  import("./firebase.js")
    .then(function (fb) {
      var signinForm = document.getElementById("signinForm");
      var signupForm = document.getElementById("signupForm");

      if (signinForm) {
        signinForm.addEventListener("submit", function (e) {
          e.preventDefault();
          clearMessages();
          var email = document.getElementById("signinEmail").value.trim();
          var pass = document.getElementById("signinPassword").value;
          var btn = signinForm.querySelector("button[type=submit]");
          btn.disabled = true;
          setMsg(signinMsg, "Signing in…", "");
          fb.signIn(email, pass)
            .then(function () {
              try { fb.trackEvent("login", { method: "password" }); } catch (e) {}
            })
            .catch(function (err) {
              btn.disabled = false;
              setMsg(signinMsg, friendlyError(err), "error");
            });
        });
      }

      if (signupForm) {
        signupForm.addEventListener("submit", function (e) {
          e.preventDefault();
          clearMessages();
          var name = document.getElementById("signupName").value.trim();
          var email = document.getElementById("signupEmail").value.trim();
          var pass = document.getElementById("signupPassword").value;
          var btn = signupForm.querySelector("button[type=submit]");
          if (!name) {
            setMsg(signupMsg, "Please enter a name for your profile.", "error");
            return;
          }
          btn.disabled = true;
          setMsg(signupMsg, "Creating your account…", "");
          fb.signUp(email, pass, name)
            .then(function () {
              try { fb.trackEvent("sign_up", { method: "password" }); } catch (e) {}
            })
            .catch(function (err) {
              btn.disabled = false;
              setMsg(signupMsg, friendlyError(err), "error");
            });
        });
      }

      /* ----- Continue with Google ----- */
      var googleBtn = document.getElementById("googleBtn");
      if (googleBtn) {
        googleBtn.addEventListener("click", function () {
          clearMessages();
          setMsg(googleMsg, "Opening Google sign-in…", "");
          googleBtn.disabled = true;
          fb.signInWithGoogle()
            .then(function () {
              try { fb.trackEvent("login", { method: "google" }); } catch (e) {}
              // watchAuth will swap the page to the profile view
            })
            .catch(function (err) {
              googleBtn.disabled = false;
              var code = (err && err.code) || "";
              if (
                code === "auth/popup-closed-by-user" ||
                code === "auth/cancelled-popup-request"
              ) {
                // user simply closed the popup — clear the "opening…" note
                setMsg(googleMsg, "", "");
              } else {
                setMsg(googleMsg, friendlyError(err), "error");
              }
            });
        });
      }

      /* ----- Sign out ----- */
      var signOutBtn = document.getElementById("signOutBtn");
      if (signOutBtn) {
        signOutBtn.addEventListener("click", function () {
          fb.logOut().catch(function () { /* ignore */ });
        });
      }

      /* ----- Edit display name ----- */
      var editNameBtn = document.getElementById("editNameBtn");
      if (editNameBtn) {
        editNameBtn.addEventListener("click", function () {
          var current = document.getElementById("profileName").textContent;
          var next = window.prompt("Update your display name:", current);
          if (next == null) return;
          next = next.trim();
          if (!next) return;
          editNameBtn.disabled = true;
          fb.setDisplayName(next)
            .then(function () {
              document.getElementById("profileName").textContent = next;
              document.getElementById("profileAvatar").textContent = initials(
                next,
                document.getElementById("profileEmail").textContent
              );
              editNameBtn.disabled = false;
            })
            .catch(function () {
              editNameBtn.disabled = false;
              window.alert("Couldn't update your name right now — try again later.");
            });
        });
      }

      /* ----- Copy access code ----- */
      var copyCodeBtn = document.getElementById("profileCopyBtn");
      if (copyCodeBtn) {
        copyCodeBtn.addEventListener("click", function () {
          var code = document.getElementById("profileCode").textContent.trim();
          if (!code || code === "—") return;
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(code).then(function () {
              copyCodeBtn.textContent = "Copied!";
              setTimeout(function () {
                copyCodeBtn.textContent = "Copy code";
              }, 1800);
            });
          }
        });
      }

      /* ----- Child profiles (parental controls) ----- */
      var childLevels = fb.childLevels();
      var childList = document.getElementById("childList");
      var childAddForm = document.getElementById("childAddForm");
      var addChildBtn = document.getElementById("addChildBtn");
      var childSaveBtn = document.getElementById("childSaveBtn");
      var childCancelBtn = document.getElementById("childCancelBtn");
      var childMsg = document.getElementById("childMsg");
      var childNameInput = document.getElementById("childName");
      var childAgeSelect = document.getElementById("childAge");
      var activeUid = null;

      function renderChildren(children) {
        if (!childList) return;
        children = Array.isArray(children) ? children : [];
        if (!children.length) {
          childList.innerHTML =
            '<p class="child-empty">No child profiles yet. Add one to give a child ' +
            "a safe, limited account on WolfOS.</p>";
          return;
        }
        childList.innerHTML = children
          .map(function (c) {
            var lvl = childLevels[c.ageGroup] || childLevels.child;
            return (
              '<div class="child-item">' +
              '<div class="child-avatar">' +
              escapeHtml(initials(c.name, "?")) +
              "</div>" +
              '<div class="child-info">' +
              '<div class="child-name">' + escapeHtml(c.name) + "</div>" +
              '<div class="child-age">' + escapeHtml(lvl.label) + "</div>" +
              '<div class="child-limits">' + escapeHtml(lvl.limits) + "</div>" +
              "</div>" +
              '<button class="child-remove" type="button" data-child-id="' +
              escapeHtml(c.id) +
              '">Remove</button>' +
              "</div>"
            );
          })
          .join("");
      }

      function closeChildForm() {
        if (childAddForm) childAddForm.style.display = "none";
        if (addChildBtn) addChildBtn.style.display = "";
        if (childNameInput) childNameInput.value = "";
        if (childMsg) {
          childMsg.textContent = "";
          childMsg.className = "auth-msg";
        }
      }

      if (addChildBtn) {
        addChildBtn.addEventListener("click", function () {
          childAddForm.style.display = "";
          addChildBtn.style.display = "none";
          if (childNameInput) childNameInput.focus();
        });
      }
      if (childCancelBtn) {
        childCancelBtn.addEventListener("click", closeChildForm);
      }
      if (childSaveBtn) {
        childSaveBtn.addEventListener("click", function () {
          if (!activeUid) return;
          var name = (childNameInput.value || "").trim();
          var ageGroup = childAgeSelect.value;
          if (!name) {
            childMsg.textContent = "Please enter the child's name.";
            childMsg.className = "auth-msg error";
            return;
          }
          childSaveBtn.disabled = true;
          childMsg.textContent = "Adding…";
          childMsg.className = "auth-msg";
          fb.addChildProfile(activeUid, { name: name, ageGroup: ageGroup })
            .then(function () {
              return fb.getProfile(activeUid);
            })
            .then(function (profile) {
              renderChildren(profile && profile.children);
              childSaveBtn.disabled = false;
              closeChildForm();
            })
            .catch(function (err) {
              console.warn("[WolfOS] Could not add child profile:", err);
              childSaveBtn.disabled = false;
              childMsg.textContent = "Couldn't add that profile — try again.";
              childMsg.className = "auth-msg error";
            });
        });
      }
      if (childList) {
        childList.addEventListener("click", function (e) {
          var btn = e.target.closest(".child-remove");
          if (!btn || !activeUid) return;
          if (!window.confirm("Remove this child profile?")) return;
          btn.disabled = true;
          fb.removeChildProfile(activeUid, btn.getAttribute("data-child-id"))
            .then(function (children) {
              renderChildren(children);
            })
            .catch(function (err) {
              console.warn("[WolfOS] Could not remove child profile:", err);
              btn.disabled = false;
              window.alert("Couldn't remove that profile right now — try again later.");
            });
        });
      }

      /* ----- React to auth state ----- */
      fb.watchAuth(function (user) {
        if (!user) {
          activeUid = null;
          show(signedOutEl);
          return;
        }
        activeUid = user.uid;
        // Signed in — fill the profile
        document.getElementById("profileName").textContent =
          user.displayName || "WolfOS user";
        document.getElementById("profileEmail").textContent = user.email || "";
        document.getElementById("profileAvatar").textContent = initials(
          user.displayName,
          user.email
        );
        show(signedInEl);
        renderChildren([]); // placeholder until the profile loads

        // Pull extra details from the profile document
        fb.getProfile(user.uid)
          .then(function (profile) {
            var since = profile && profile.createdAt;
            document.getElementById("profileSince").textContent = since
              ? formatDate(since)
              : formatDate(user.metadata && user.metadata.creationTime);

            var codeEl = document.getElementById("profileCode");
            var codeBox = document.getElementById("profileCodeBox");
            var codeEmpty = document.getElementById("profileCodeEmpty");
            if (profile && profile.accessCode) {
              codeEl.textContent = profile.accessCode;
              codeBox.style.display = "";
              codeEmpty.style.display = "none";
            } else {
              codeBox.style.display = "none";
              codeEmpty.style.display = "";
            }

            renderChildren(profile && profile.children);
          })
          .catch(function () {
            document.getElementById("profileSince").textContent = formatDate(
              user.metadata && user.metadata.creationTime
            );
            renderChildren([]);
          });
      });
    })
    .catch(function (err) {
      console.warn("[WolfOS] Firebase failed to load:", err);
      var isFile = location.protocol === "file:";
      loadingEl.innerHTML =
        '<div class="auth-card" style="text-align:center;">' +
        '<p class="auth-msg error">Couldn’t load accounts.</p>' +
        '<p class="auth-foot" style="margin-top:0;">' +
        (isFile
          ? "This page is open as a local file. Accounts need Firebase, which only " +
            "loads from a web server — not <code>file://</code>."
          : "The page couldn’t reach Firebase. Make sure you’re online and the " +
            "site is served over http(s).") +
        "</p>" +
        '<p class="auth-foot" style="margin-top:10px;">Open the site through a local ' +
        "web server instead. From the website folder run:</p>" +
        '<p style="margin-top:6px;"><code>npx serve</code>' +
        '<span style="color:var(--slate-400);"> &nbsp;(or any static server)</span></p>' +
        '<p class="auth-foot" style="margin-top:6px;">then open the ' +
        "<code>http://localhost:…/account.html</code> address it prints.</p>" +
        '<p class="auth-foot" style="margin-top:10px;">' +
        "(Check the browser console for the exact error.)</p>" +
        "<p style=\"margin-top:18px;\"><a class='btn btn-outline' href='index.html'>Back to site</a></p>" +
        "</div>";
    });
})();
