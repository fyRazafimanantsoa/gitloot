(function () {
  "use strict";

  var header = document.querySelector(".site-header");
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function updateHeader() {
    if (!header) return;
    header.classList.toggle("is-scrolled", window.scrollY > 12);
  }
  updateHeader();
  window.addEventListener("scroll", updateHeader, { passive: true });

  var revealItems = Array.prototype.slice.call(document.querySelectorAll(".reveal"));
  if (!("IntersectionObserver" in window) || reduceMotion) {
    revealItems.forEach(function (item) { item.classList.add("is-visible"); });
  } else {
    revealItems.forEach(function (item) { item.classList.add("reveal-init"); });
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        }
      });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
    revealItems.forEach(function (item) { observer.observe(item); });
  }

  // Load guides from guides.json and render the guide list.
  var list = document.getElementById("guide-list");
  if (list && typeof fetch === "function") {
    fetch("guides.json").then(function (r) { return r.json(); }).then(function (guides) {
      if (!Array.isArray(guides)) return;
      list.innerHTML = "";
      guides.forEach(function (g) {
        var article = document.createElement("article");
        article.className = "guide-item";
        var statusClass = g.status === "live" ? "status--live" : "status--soon";
        var statusText = g.status === "live" ? "Live" : "Coming soon";
        var linkHtml = g.status === "live" && g.link && g.link !== "#"
          ? '<a href="' + escapeHtml(g.link) + '">Open guide <svg class="icon" viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg></a>'
          : "";
        article.innerHTML =
          '<span class="status ' + statusClass + '">' + statusText + '</span>' +
          '<h3>' + escapeHtml(g.title) + '</h3>' +
          '<p>' + escapeHtml(g.description) + '</p>' + linkHtml;
        list.appendChild(article);
      });
    }).catch(function () { /* keep static fallback */ });
  }

  function escapeHtml(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
})();
