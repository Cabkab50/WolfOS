/* ============================================
   WolfOS — script.js
   Plain site UI script (NO imports, NO modules) so it can
   never fail to run. Loaded with `defer` on every page.
   Handles: mobile menu, sticky nav, scroll reveals, smooth scroll.
   The Firebase / access-code logic lives in download.js, loaded
   only on the download page.
============================================ */

(function () {
  "use strict";

  /* ---------- Mobile menu ---------- */
  var toggle = document.getElementById("navToggle");
  var menu = document.getElementById("mobileMenu");
  if (toggle && menu) {
    var closeMenu = function () {
      menu.classList.remove("open");
      toggle.classList.remove("open");
      toggle.setAttribute("aria-expanded", "false");
      document.body.classList.remove("menu-open");
    };
    toggle.addEventListener("click", function () {
      var open = menu.classList.toggle("open");
      toggle.classList.toggle("open", open);
      toggle.setAttribute("aria-expanded", String(open));
      document.body.classList.toggle("menu-open", open);
    });
    menu.querySelectorAll("a").forEach(function (a) {
      a.addEventListener("click", closeMenu);
    });
  }

  /* ---------- Sticky nav ---------- */
  var nav = document.getElementById("nav");
  if (nav) {
    var onScroll = function () {
      if (window.scrollY > 12) nav.classList.add("scrolled");
      else nav.classList.remove("scrolled");
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
  }

  /* ---------- Reveal on scroll ---------- */
  try {
    var revealEls = document.querySelectorAll(".reveal");
    if (revealEls.length) {
      if ("IntersectionObserver" in window) {
        var io = new IntersectionObserver(
          function (entries) {
            entries.forEach(function (entry) {
              if (!entry.isIntersecting) return;
              entry.target.classList.add("visible");
              io.unobserve(entry.target);
            });
          },
          { threshold: 0.12, rootMargin: "0px 0px -40px 0px" }
        );
        revealEls.forEach(function (el) {
          io.observe(el);
        });
      } else {
        // No IntersectionObserver — just show everything
        revealEls.forEach(function (el) {
          el.classList.add("visible");
        });
      }
    }
  } catch (e) {
    // Anything goes wrong — never leave content hidden
    document.querySelectorAll(".reveal").forEach(function (el) {
      el.classList.add("visible");
    });
  }

  /* ---------- Smooth in-page scrolling ---------- */
  document.querySelectorAll('a[href^="#"]').forEach(function (a) {
    a.addEventListener("click", function (e) {
      var id = a.getAttribute("href");
      if (id.length <= 1) return;
      var target = document.querySelector(id);
      if (!target) return;
      e.preventDefault();
      var y = target.getBoundingClientRect().top + window.scrollY - 80;
      window.scrollTo({ top: y, behavior: "smooth" });
    });
  });

  /* ---------- "Try" link (injected right after Home, on every page) ---------- */
  (function () {
    var isTry = document.body.dataset.page === "try";

    var navLinks = document.querySelector(".nav-links");
    if (navLinks) {
      var a = document.createElement("a");
      a.href = "try.html";
      a.textContent = "Try";
      if (isTry) a.className = "active";
      var first = navLinks.firstElementChild;
      if (first && first.nextSibling) navLinks.insertBefore(a, first.nextSibling);
      else navLinks.appendChild(a);
    }

    var mobileMenu = document.getElementById("mobileMenu");
    if (mobileMenu) {
      var m = document.createElement("a");
      m.href = "try.html";
      m.textContent = "Try";
      var firstA = mobileMenu.querySelector("a");
      if (firstA && firstA.nextSibling) mobileMenu.insertBefore(m, firstA.nextSibling);
      else mobileMenu.appendChild(m);
    }
  })();

  /* ---------- Wolf+ link (injected into the main nav on every page) ---------- */
  (function () {
    var isWolfPlus = document.body.dataset.page === "wolfplus";

    var navLinks = document.querySelector(".nav-links");
    if (navLinks) {
      var a = document.createElement("a");
      a.href = "wolfplus.html";
      a.textContent = "Wolf+";
      if (isWolfPlus) a.className = "active";
      navLinks.appendChild(a);
    }

    var mobileMenu = document.getElementById("mobileMenu");
    if (mobileMenu) {
      var m = document.createElement("a");
      m.href = "wolfplus.html";
      m.textContent = "Wolf+";
      var btn = mobileMenu.querySelector(".btn");
      if (btn) mobileMenu.insertBefore(m, btn);
      else mobileMenu.appendChild(m);
    }
  })();

  /* ---------- Account link (injected on every page) ----------
     Added with plain DOM so it always appears. The label is then
     upgraded to the signed-in user's name via a dynamic Firebase
     import — if that fails, the link simply stays as "Account". */
  (function () {
    var onAccountPage = document.body.dataset.page === "account";

    function makeLink(extraClass) {
      var a = document.createElement("a");
      a.href = "account.html";
      a.className = extraClass;
      a.textContent = "Account";
      a.setAttribute("data-account-link", "");
      if (onAccountPage) a.classList.add("active");
      return a;
    }

    var navActions = document.querySelector(".nav-actions");
    if (navActions) {
      navActions.insertBefore(makeLink("nav-link"), navActions.firstChild);
    }

    var mobileMenu = document.getElementById("mobileMenu");
    if (mobileMenu) {
      var link = makeLink("");
      var btn = mobileMenu.querySelector(".btn");
      if (btn) mobileMenu.insertBefore(link, btn);
      else mobileMenu.appendChild(link);
    }

    var accountLinks = document.querySelectorAll("[data-account-link]");
    if (!accountLinks.length) return;

    import("./firebase.js")
      .then(function (fb) {
        fb.watchAuth(function (user) {
          accountLinks.forEach(function (link) {
            if (user) {
              var name = user.displayName
                ? user.displayName.split(" ")[0]
                : "Account";
              link.textContent = name;
            } else {
              link.textContent = "Account";
            }
          });
        });
      })
      .catch(function () {
        /* Firebase unavailable — links stay as plain "Account" */
      });
  })();

  /* ---------- PWA: register the service worker ---------- */
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", function () {
      navigator.serviceWorker
        .register("service-worker.js")
        .catch(function (err) {
          console.warn("[WolfOS] Service worker failed to register:", err);
        });
    });
  }
})();
