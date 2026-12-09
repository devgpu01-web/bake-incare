(() => {
  "use strict";

  function safeUrl(raw) {
    if (typeof raw !== "string") return "#";
    const t = raw.trim();
    if (t === "index.html" || t.startsWith("index.html#") || t.startsWith("./") || t.startsWith("/")) {
      return t;
    }
    try {
      const u = new URL(t);
      return u.protocol === "https:" ? u.href : "#";
    } catch {
      return "#";
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    const title = CONFIG.displayTitle || CONFIG.brandName;
    document.title = `${title} — Links`;
    document.getElementById("bio-name").textContent = title;
    document.getElementById("bio-tagline").textContent = CONFIG.tagline;

    const list = document.getElementById("bio-list");
    CONFIG.links.forEach((item) => {
      const href = safeUrl(item.url);
      const a = document.createElement("a");
      a.href = href;
      a.className = `bio-card${item.primary ? " primary" : ""}`;
      if (href.startsWith("https://")) {
        a.target = "_blank";
        a.rel = "noopener noreferrer";
      }

      const wrap = document.createElement("div");
      const strong = document.createElement("strong");
      strong.textContent = item.title;
      const small = document.createElement("small");
      small.textContent = item.subtitle || "";
      wrap.append(strong, small);

      const svgNS = "http://www.w3.org/2000/svg";
      const svg = document.createElementNS(svgNS, "svg");
      svg.setAttribute("width", "16");
      svg.setAttribute("height", "16");
      svg.setAttribute("viewBox", "0 0 24 24");
      svg.setAttribute("fill", "none");
      svg.setAttribute("stroke", "currentColor");
      svg.setAttribute("stroke-width", "2");
      const poly = document.createElementNS(svgNS, "polyline");
      poly.setAttribute("points", "9 18 15 12 9 6");
      svg.appendChild(poly);

      a.append(wrap, svg);
      list.appendChild(a);
    });

    if (CONFIG.showAgencyCredit) {
      const footer = document.getElementById("bio-footer");
      footer.textContent = "Crafted by ";
      const credit = document.createElement("a");
      credit.href = "https://instagram.com/zyrac__";
      credit.target = "_blank";
      credit.rel = "noopener noreferrer";
      credit.textContent = "@zyrac__";
      footer.appendChild(credit);
    }
  });
})();