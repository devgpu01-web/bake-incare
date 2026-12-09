(() => {
  "use strict";

  const MAX_ITEMS = 60;
  const CART_KEY = "bake_incare_cart_v1";
  const CACHE_KEY = "bake_incare_menu_cache_v1";

  let products = [];
  let cart = loadCart();
  let activeCategory = "All";
  let searchTerm = "";
  let orderRef = "";
  let activeQuickViewId = null;
  let toastTimer = null;

  document.addEventListener("DOMContentLoaded", init);

  async function init() {
    applyBrand();
    const dateInput = document.getElementById("delivery-date");
    if (dateInput) dateInput.min = new Date().toISOString().split("T")[0];
    bindEvents();

    // 1. Show cached menu immediately (0ms) or skeletons on first visit
    try {
      const cached = JSON.parse(localStorage.getItem(CACHE_KEY) || "null");
      if (Array.isArray(cached) && cached.length) {
        products = cached;
        renderAll();
      } else {
        renderSkeletons();
      }
    } catch {
      renderSkeletons();
    }

    // 2. Fetch fresh menu in the background and update silently
    const fresh = await loadCatalog();
    if (fresh.length) {
      products = fresh;
      try {
        localStorage.setItem(CACHE_KEY, JSON.stringify(fresh));
      } catch {
        // Ignore storage quota errors
      }
      renderAll();
    } else if (!products.length) {
      renderAll();
    }
  }

  function renderAll() {
    cleanCart();
    renderHeroFeature();
    renderCategories();
    renderProducts();
    renderCartBar();
  }

  function renderSkeletons() {
    const grid = document.getElementById("product-grid");
    if (!grid) return;
    grid.replaceChildren();
    const frag = document.createDocumentFragment();
    for (let i = 0; i < 4; i++) {
      const card = document.createElement("div");
      card.className = "skeleton-card";
      const img = document.createElement("div");
      img.className = "skeleton-box skeleton-img";
      const l1 = document.createElement("div");
      l1.className = "skeleton-box skeleton-line";
      const l2 = document.createElement("div");
      l2.className = "skeleton-box skeleton-line short";
      card.append(img, l1, l2);
      frag.appendChild(card);
    }
    grid.appendChild(frag);
  }

  function setText(id, text) {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
  }

  function setHref(id, href) {
    const el = document.getElementById(id);
    if (el) el.href = href;
  }

  function applyBrand() {
    const title = CONFIG.displayTitle || CONFIG.brandName || "Bake Incare";
    document.title = `${title} — ${CONFIG.locationBadge || "Ahmedabad"}`;

    setText("brand-name", title);
    setText("brand-location", CONFIG.locationBadge || "");
    setText("hero-orders-badge", CONFIG.statsBadge || "500+ Orders Completed");
    setText("hero-delivery-badge", CONFIG.deliveryNote || "All Over Ahmedabad");
    setText("brand-tagline", CONFIG.tagline || "");
    setText("upi-id-text", CONFIG.upiId || "");

    const phone = String(CONFIG.whatsappNumber || "").replace(/\D/g, "");
    const customMsg = `https://wa.me/${phone}?text=${encodeURIComponent(
      `Hi ${title} (${CONFIG.ownerName || "Bushra Patel"}), I would like to inquire about a custom cake in Ahmedabad.`
    )}`;
    setHref("header-wa-link", customMsg);
    setHref("hero-wa-link", customMsg);
    setHref("footer-wa-btn", customMsg);

    if (CONFIG.showAgencyCredit) {
      const footer = document.getElementById("site-footer");
      if (footer) {
        footer.textContent = "Crafted by ";
        const a = document.createElement("a");
        a.href = "https://instagram.com/zyrac__";
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        a.textContent = "@zyrac__";
        footer.appendChild(a);
      }
    }
  }

  function sanitizeHttpsUrl(raw) {
    if (typeof raw !== "string") return "";
    const trimmed = raw.trim();
    if (!trimmed) return "";
    if (trimmed.startsWith("./") || trimmed.startsWith("assets/")) return trimmed;
    try {
      const u = new URL(trimmed);
      return u.protocol === "https:" ? u.href : "";
    } catch {
      return "";
    }
  }

  function safeText(val, maxLen = 180) {
    return String(val ?? "").trim().replace(/^[=+\-@]+/, "").slice(0, maxLen);
  }

  function isVideoUrl(url) {
    return /\.(mp4|webm|mov|m4v)(\?|$)/i.test(url);
  }

  function normalizeMedia(rawMedia, fallbackImage) {
    const list = [];
    if (Array.isArray(rawMedia)) {
      rawMedia.forEach((m) => {
        const rawUrl = typeof m === "string" ? m : m && m.url;
        const url = sanitizeHttpsUrl(rawUrl);
        if (!url) return;
        const type =
          (typeof m === "object" && m.type === "video") || isVideoUrl(url)
            ? "video"
            : "image";
        list.push({ url, type });
      });
    }
    const cover = sanitizeHttpsUrl(fallbackImage);
    if (!list.length && cover) {
      list.push({ url: cover, type: isVideoUrl(cover) ? "video" : "image" });
    }
    return list;
  }

  function normalizeItem(raw, idx) {
    const price = Number(raw.price);
    const id = safeText(raw.id || `item_${idx}`, 64).replace(/[^a-zA-Z0-9_-]/g, "");
    const name = safeText(raw.name, 90);
    if (!id || !name || !Number.isFinite(price) || price < 0) return null;

    const inStock =
      typeof raw.inStock === "boolean"
        ? raw.inStock
        : String(raw.inStock).trim().toLowerCase() === "true";

    const media = normalizeMedia(raw.media, raw.image);

    return {
      id,
      name,
      category: safeText(raw.category || "Cakes", 40),
      price: Math.round(price * 100) / 100,
      inStock,
      description: safeText(raw.description || "", 240),
      image: media[0] ? media[0].url : "",
      media
    };
  }

  async function loadCatalog() {
    if (
      typeof CONFIG.supabaseUrl === "string" &&
      CONFIG.supabaseUrl.startsWith("https://") &&
      !CONFIG.supabaseUrl.includes("YOUR_PROJECT_ID")
    ) {
      try {
        const url =
          `${CONFIG.supabaseUrl}/rest/v1/products` +
          `?select=id,name,category,price,in_stock,description,image_url,media_urls` +
          `&order=created_at.desc&limit=${MAX_ITEMS}`;

        const res = await fetch(url, {
          headers: {
            apikey: CONFIG.supabaseAnonKey,
            Authorization: `Bearer ${CONFIG.supabaseAnonKey}`
          }
        });

        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data) && data.length > 0) {
            return data
              .map((row, idx) =>
                normalizeItem(
                  {
                    id: row.id,
                    name: row.name,
                    category: row.category,
                    price: row.price,
                    inStock: row.in_stock,
                    description: row.description,
                    image: row.image_url,
                    media: row.media_urls
                  },
                  idx
                )
              )
              .filter(Boolean);
          }
        }
      } catch {
        // Fall back to local products.json if offline
      }
    }

    try {
      const res = await fetch("products.json", { credentials: "same-origin" });
      if (!res.ok) return [];
      const data = await res.json();
      if (!Array.isArray(data)) return [];
      return data.slice(0, MAX_ITEMS).map(normalizeItem).filter(Boolean);
    } catch {
      return [];
    }
  }

  function createMediaNode(item, altText, autoplayVideo = false) {
    if (item.type === "video") {
      const vid = document.createElement("video");
      vid.src = item.url;
      vid.muted = true;
      vid.loop = true;
      vid.playsInline = true;
      vid.preload = "metadata";
      if (autoplayVideo) vid.autoplay = true;
      return vid;
    }
    const img = document.createElement("img");
    img.src = item.url;
    img.alt = altText;
    img.loading = "lazy";
    img.decoding = "async";
    img.referrerPolicy = "no-referrer";
    img.addEventListener("error", () => img.remove());
    return img;
  }

  function appendPhoto(p, wrap) {
    const media = p.media && p.media.length ? p.media : [];
    if (!media.length) {
      const fb = document.createElement("span");
      fb.className = "img-fallback";
      fb.textContent = p.name.charAt(0).toUpperCase();
      wrap.appendChild(fb);
      return;
    }

    const slides = [];
    const dots = [];
    let counter = null;
    let current = 0;
    let timer = null;

    media.forEach((m, i) => {
      const slide = document.createElement("div");
      slide.className = `media-slide${i === 0 ? " active" : ""}`;
      slide.appendChild(createMediaNode(m, p.name, false));
      wrap.appendChild(slide);
      slides.push(slide);
    });

    if (media.some((m) => m.type === "video")) {
      const vPill = document.createElement("span");
      vPill.className = "video-pill";
      vPill.textContent = "Video";
      wrap.appendChild(vPill);
    }

    if (media.length > 1) {
      counter = document.createElement("span");
      counter.className = "media-counter";
      counter.textContent = `1 / ${media.length}`;
      wrap.appendChild(counter);

      const dotBar = document.createElement("div");
      dotBar.className = "media-dots";
      media.forEach((_, i) => {
        const d = document.createElement("span");
        d.className = `media-dot${i === 0 ? " active" : ""}`;
        dotBar.appendChild(d);
        dots.push(d);
      });
      wrap.appendChild(dotBar);
    }

    const showSlide = (idx) => {
      slides.forEach((s, i) => {
        const active = i === idx;
        s.classList.toggle("active", active);
        const vid = s.querySelector("video");
        if (vid) {
          if (active) vid.play().catch(() => {});
          else {
            vid.pause();
            vid.currentTime = 0;
          }
        }
      });
      dots.forEach((d, i) => d.classList.toggle("active", i === idx));
      if (counter) counter.textContent = `${idx + 1} / ${media.length}`;
      current = idx;
    };

    wrap.addEventListener("mouseenter", () => {
      const firstVid = slides[current]?.querySelector("video");
      if (firstVid) firstVid.play().catch(() => {});
      if (media.length <= 1) return;
      clearInterval(timer);
      timer = setInterval(() => showSlide((current + 1) % media.length), 1400);
    });

    wrap.addEventListener("mouseleave", () => {
      clearInterval(timer);
      showSlide(0);
    });
  }
  function getTodaysBestProduct() {
    const inStock = products.filter((p) => p.inStock && p.media.length);
    const pool = inStock.length ? inStock : products.filter((p) => p.inStock);
    if (!pool.length) return products[0] || null;

    const now = new Date();
    const dayIndex = Math.floor(
      Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86400000
    );
    return pool[dayIndex % pool.length];
  }

  function renderHeroFeature() {
    const dateLabel = new Date()
      .toLocaleDateString("en-IN", {
        weekday: "short",
        day: "2-digit",
        month: "short"
      })
      .toUpperCase();
    setText("hero-today-date", dateLabel);

    const plate = document.getElementById("hero-feature");
    if (!plate) return;
    plate.replaceChildren();

    const featured = getTodaysBestProduct();
    if (!featured) return;

    plate.dataset.quickview = featured.id;

    const media = document.createElement("div");
    media.className = "plate-media";
    media.style.position = "relative";
    appendPhoto(featured, media);

    const meta = document.createElement("figcaption");
    meta.className = "plate-meta";

    const info = document.createElement("div");

    const kickerRow = document.createElement("div");
    kickerRow.className = "plate-kicker-row";
    if (featured.inStock) {
      const dot = document.createElement("span");
      dot.className = "plate-live-dot";
      kickerRow.appendChild(dot);
    }
    const kicker = document.createElement("span");
    kicker.className = "plate-kicker";
    kicker.textContent = featured.inStock ? "Today's Best • In Stock" : "Signature Selection";
    kickerRow.appendChild(kicker);

    const title = document.createElement("div");
    title.className = "plate-title";
    title.textContent = featured.name;

    const price = document.createElement("span");
    price.className = "plate-price tabular";
    price.textContent = `${CONFIG.currency}${featured.price}`;
    info.append(kickerRow, title, price);

    meta.append(info, makeQtyControl(featured));
    plate.append(media, meta);
  }

  function renderCategories() {
    const wrap = document.getElementById("category-tabs");
    if (!wrap) return;
    wrap.replaceChildren();

    const cats = ["All", ...new Set(products.map((p) => p.category).filter(Boolean))];
    if (!cats.includes(activeCategory)) activeCategory = "All";

    cats.forEach((c) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `tab-btn${c === activeCategory ? " active" : ""}`;
      btn.dataset.cat = c;
      btn.setAttribute("role", "tab");
      btn.setAttribute("aria-selected", String(c === activeCategory));
      btn.textContent = c;
      wrap.appendChild(btn);
    });
  }

  function renderProducts() {
    const grid = document.getElementById("product-grid");
    if (!grid) return;
    grid.replaceChildren();

    const list = products.filter((p) => {
      const okCat = activeCategory === "All" || p.category === activeCategory;
      const okSearch =
        !searchTerm ||
        p.name.toLowerCase().includes(searchTerm) ||
        p.description.toLowerCase().includes(searchTerm) ||
        p.category.toLowerCase().includes(searchTerm);
      return okCat && okSearch;
    });

    setText("item-count", `${list.length} item${list.length === 1 ? "" : "s"}`);

    if (!list.length) {
      const p = document.createElement("p");
      p.className = "empty-msg";
      p.textContent = "No bakes match your search.";
      grid.appendChild(p);
      return;
    }

    const frag = document.createDocumentFragment();
    list.forEach((item) => frag.appendChild(makeCard(item)));
    grid.appendChild(frag);
  }

  function makeCard(p) {
    const inCart = (cart[p.id] || 0) > 0;
    const card = document.createElement("article");
    card.className = `card${p.inStock ? "" : " is-soldout"}${inCart ? " in-cart" : ""}`;

    const imgWrap = document.createElement("div");
    imgWrap.className = "card-img-wrap";
    imgWrap.dataset.quickview = p.id;
    appendPhoto(p, imgWrap);

    const badge = document.createElement("span");
    badge.className = `stock-badge ${p.inStock ? "in" : "out"}`;
    badge.textContent = p.inStock ? "In Stock" : "Sold Out";
    imgWrap.appendChild(badge);

    const body = document.createElement("div");
    body.className = "card-body";

    const cat = document.createElement("span");
    cat.className = "card-cat";
    cat.textContent = p.category;

    const title = document.createElement("h3");
    title.className = "card-title";
    title.dataset.quickview = p.id;
    title.textContent = p.name;

    const desc = document.createElement("p");
    desc.className = "card-desc";
    desc.textContent = p.description;

    const footer = document.createElement("div");
    footer.className = "card-footer";

    const price = document.createElement("span");
    price.className = "price tabular";
    price.textContent = `${CONFIG.currency}${p.price}`;

    footer.append(price, makeQtyControl(p));
    body.append(cat, title, desc, footer);
    card.append(imgWrap, body);
    return card;
  }

  function makeQtyControl(p) {
    const qty = cart[p.id] || 0;
    if (!p.inStock) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn-add";
      btn.disabled = true;
      btn.textContent = "Sold Out";
      return btn;
    }

    if (qty === 0) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn-add";
      btn.dataset.action = "add";
      btn.dataset.id = p.id;
      btn.textContent = "Add +";
      return btn;
    }

    const box = document.createElement("div");
    box.className = "qty-box";

    const minus = document.createElement("button");
    minus.type = "button";
    minus.dataset.action = "dec";
    minus.dataset.id = p.id;
    minus.textContent = "−";

    const num = document.createElement("span");
    num.className = "tabular";
    num.textContent = String(qty);

    const plus = document.createElement("button");
    plus.type = "button";
    plus.dataset.action = "inc";
    plus.dataset.id = p.id;
    plus.textContent = "+";

    box.append(minus, num, plus);
    return box;
  }

  function openQuickView(id) {
    const p = products.find((item) => item.id === id);
    const modal = document.getElementById("quickview-modal");
    if (!p || !modal) return;
    activeQuickViewId = id;

    const wrap = document.getElementById("qv-img-wrap");
    const sheet = modal.querySelector(".quickview-sheet");
    const oldThumbs = sheet ? sheet.querySelector(".qv-thumbs") : null;
    if (oldThumbs) oldThumbs.remove();

    const media = p.media && p.media.length ? p.media : [];
    const renderMain = (idx) => {
      if (!wrap) return;
      wrap.replaceChildren();
      if (!media.length) {
        const fb = document.createElement("span");
        fb.className = "img-fallback";
        fb.textContent = p.name.charAt(0).toUpperCase();
        wrap.appendChild(fb);
        return;
      }
      const node = createMediaNode(media[idx], p.name, true);
      if (node.tagName === "VIDEO") node.controls = true;
      wrap.appendChild(node);
    };

    renderMain(0);

    if (wrap && media.length > 1) {
      const strip = document.createElement("div");
      strip.className = "qv-thumbs";
      media.forEach((m, i) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = `qv-thumb${i === 0 ? " active" : ""}`;
        b.appendChild(createMediaNode(m, p.name, false));
        b.addEventListener("click", () => {
          strip.querySelectorAll(".qv-thumb").forEach((t, ti) =>
            t.classList.toggle("active", ti === i)
          );
          renderMain(i);
        });
        strip.appendChild(b);
      });
      wrap.after(strip);
    }

    setText("qv-cat", p.category);
    setText("qv-title", p.name);
    setText("qv-desc", p.description);
    setText("qv-price", `${CONFIG.currency}${p.price}`);

    const actionWrap = document.getElementById("qv-action");
    if (actionWrap) actionWrap.replaceChildren(makeQtyControl(p));

    modal.classList.remove("hidden");
    document.body.style.overflow = "hidden";
  }

  function closeQuickView() {
    activeQuickViewId = null;
    const modal = document.getElementById("quickview-modal");
    if (modal) {
      modal.querySelectorAll("video").forEach((v) => v.pause());
      modal.classList.add("hidden");
    }

    const checkout = document.getElementById("checkout-modal");
    if (!checkout || checkout.classList.contains("hidden")) {
      document.body.style.overflow = "";
    }
  }

  function changeQty(id, delta, source = "grid") {
    const item = products.find((p) => p.id === id);
    if (!item || !item.inStock) return;

    const next = Math.min(25, (cart[id] || 0) + delta);
    if (next <= 0) {
      delete cart[id];
    } else {
      cart[id] = next;
      if (source !== "checkout" && delta > 0 && next === 1) {
        toast(`Added ${item.name}`);
      }
    }

    saveCart();
    renderHeroFeature();
    renderProducts();
    renderCartBar();

    if (activeQuickViewId === id) {
      const actionWrap = document.getElementById("qv-action");
      if (actionWrap) actionWrap.replaceChildren(makeQtyControl(item));
    }
    if (source === "checkout") {
      if (!getTotals().items.length) closeModal();
      else syncModal();
    }
  }

  function loadCart() {
    try {
      const parsed = JSON.parse(localStorage.getItem(CART_KEY) || "{}");
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch {
      return {};
    }
  }

  function saveCart() {
    try {
      localStorage.setItem(CART_KEY, JSON.stringify(cart));
    } catch {
      // Ignore storage quota errors
    }
  }

  function cleanCart() {
    const valid = new Set(products.filter((p) => p.inStock).map((p) => p.id));
    Object.keys(cart).forEach((id) => {
      if (!valid.has(id) || typeof cart[id] !== "number" || cart[id] <= 0) {
        delete cart[id];
      }
    });
    saveCart();
  }

  function getTotals() {
    let count = 0;
    let total = 0;
    const items = [];
    for (const [id, qty] of Object.entries(cart)) {
      const prod = products.find((p) => p.id === id);
      if (prod && prod.inStock) {
        count += qty;
        total += prod.price * qty;
        items.push({ ...prod, qty });
      }
    }
    return { count, total: Math.round(total * 100) / 100, items };
  }

  function renderCartBar() {
    const { count, total } = getTotals();
    const bar = document.getElementById("cart-bar");
    if (!bar) return;

    if (!count) {
      bar.classList.add("hidden");
      return;
    }
    bar.classList.remove("hidden");
    setText("cart-count", `${count} item${count > 1 ? "s" : ""}`);
    setText("cart-total", `${CONFIG.currency}${total}`);
  }

  function makeOrderRef() {
    const buf = new Uint16Array(1);
    crypto.getRandomValues(buf);
    return `ZY-${1000 + (buf[0] % 9000)}`;
  }

  function openModal() {
    if (!getTotals().items.length) return;
    closeQuickView();
    orderRef = makeOrderRef();
    syncModal();

    const modal = document.getElementById("checkout-modal");
    if (modal) modal.classList.remove("hidden");
    document.body.style.overflow = "hidden";
  }

  function syncModal() {
    const { total, items } = getTotals();
    setText("order-ref", `#${orderRef}`);

    const box = document.getElementById("modal-items");
    if (box) {
      box.replaceChildren();
      items.forEach((it) => {
        const row = document.createElement("div");
        row.className = "modal-row";

        const label = document.createElement("span");
        label.textContent = `${it.name} (${CONFIG.currency}${it.price})`;

        const right = document.createElement("div");
        right.className = "modal-row-right";

        const sub = document.createElement("strong");
        sub.className = "tabular";
        sub.textContent = `${CONFIG.currency}${it.price * it.qty}`;

        right.append(makeQtyControl(it), sub);
        row.append(label, right);
        box.appendChild(row);
      });
    }

    setText("modal-total", `${CONFIG.currency}${total}`);
    setText("upi-amount-label", `Pay ${CONFIG.currency}${total} via UPI`);

    const params = new URLSearchParams({
      pa: CONFIG.upiId,
      pn: CONFIG.upiMerchantName,
      am: total.toFixed(2),
      tn: `Order ${orderRef}`,
      cu: "INR"
    });
    const uri = `upi://pay?${params.toString()}`;
    setHref("upi-link", uri);

    const qr = document.getElementById("upi-qr");
    if (qr) {
      qr.src = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&margin=4&data=${encodeURIComponent(uri)}`;
    }
  }

  function closeModal() {
    const modal = document.getElementById("checkout-modal");
    if (modal) modal.classList.add("hidden");
    document.body.style.overflow = "";
  }

  function sendWhatsApp() {
    const { total, items } = getTotals();
    if (!items.length) return;

    const nameEl = document.getElementById("customer-name");
    const addrEl = document.getElementById("customer-address");
    const name = safeText(nameEl ? nameEl.value : "", 80);
    const addr = safeText(addrEl ? addrEl.value : "", 160);

    if (!name || !addr) {
      toast("Please enter your name and Ahmedabad delivery area.");
      return;
    }

    const lines = [
      `*New Order #${orderRef}*`,
      `Hi ${CONFIG.displayTitle || CONFIG.brandName}, I'd like to place an order:`,
      "",
      ...items.map((i) => `• ${i.qty}x ${i.name} — ${CONFIG.currency}${i.price * i.qty}`),
      "",
      `*Total: ${CONFIG.currency}${total}*`,
      `Name: ${name}`,
      `Delivery Area (Ahmedabad): ${addr}`
    ];

    const dateEl = document.getElementById("delivery-date");
    const notesEl = document.getElementById("order-notes");
    const date = dateEl ? dateEl.value : "";
    const notes = safeText(notesEl ? notesEl.value : "", 140);

    if (date) lines.push(`Preferred Date: ${date}`);
    if (notes) lines.push(`Note: ${notes}`);

    const phone = String(CONFIG.whatsappNumber || "").replace(/\D/g, "");
    window.open(
      `https://wa.me/${phone}?text=${encodeURIComponent(lines.join("\n"))}`,
      "_blank",
      "noopener,noreferrer"
    );
  }

  async function copyUpi() {
    try {
      await navigator.clipboard.writeText(CONFIG.upiId);
      toast("UPI ID copied");
    } catch {
      toast(CONFIG.upiId);
    }
  }

  function toast(msg) {
    const el = document.getElementById("toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 2000);
  }

  function on(id, event, handler) {
    const el = document.getElementById(id);
    if (el) el.addEventListener(event, handler);
  }

  function bindEvents() {
    on("hero-feature", "click", (e) => {
      const btn = e.target.closest("button[data-action]");
      if (btn) {
        if (btn.dataset.action === "add" || btn.dataset.action === "inc") {
          changeQty(btn.dataset.id, 1, "grid");
        } else if (btn.dataset.action === "dec") {
          changeQty(btn.dataset.id, -1, "grid");
        }
        return;
      }
      const plate = e.currentTarget;
      if (plate.dataset.quickview) openQuickView(plate.dataset.quickview);
    });

    on("product-grid", "click", (e) => {
      const btn = e.target.closest("button[data-action]");
      if (btn) {
        if (btn.dataset.action === "add" || btn.dataset.action === "inc") {
          changeQty(btn.dataset.id, 1, "grid");
        } else if (btn.dataset.action === "dec") {
          changeQty(btn.dataset.id, -1, "grid");
        }
        return;
      }
      const qv = e.target.closest("[data-quickview]");
      if (qv) openQuickView(qv.dataset.quickview);
    });

    on("qv-action", "click", (e) => {
      const btn = e.target.closest("button[data-action]");
      if (!btn) return;
      if (btn.dataset.action === "add" || btn.dataset.action === "inc") {
        changeQty(btn.dataset.id, 1, "quickview");
      } else if (btn.dataset.action === "dec") {
        changeQty(btn.dataset.id, -1, "quickview");
      }
    });

    on("modal-items", "click", (e) => {
      const btn = e.target.closest("button[data-action]");
      if (!btn) return;
      if (btn.dataset.action === "inc") changeQty(btn.dataset.id, 1, "checkout");
      if (btn.dataset.action === "dec") changeQty(btn.dataset.id, -1, "checkout");
    });

    on("open-checkout-btn", "click", openModal);
    on("close-modal-btn", "click", closeModal);
    on("close-qv-btn", "click", closeQuickView);
    on("send-wa-btn", "click", sendWhatsApp);
    on("copy-upi-btn", "click", copyUpi);

    on("checkout-modal", "click", (e) => {
      if (e.target.id === "checkout-modal") closeModal();
    });
    on("quickview-modal", "click", (e) => {
      if (e.target.id === "quickview-modal") closeQuickView();
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        closeQuickView();
        closeModal();
      }
    });

    on("search-input", "input", (e) => {
      searchTerm = e.target.value.trim().toLowerCase();
      renderProducts();
    });

    on("category-tabs", "click", (e) => {
      const btn = e.target.closest(".tab-btn");
      if (!btn) return;
      activeCategory = btn.dataset.cat;
      renderCategories();
      renderProducts();
    });
  }
})();