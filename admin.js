(() => {
  "use strict";

  const db = window.supabase.createClient(CONFIG.supabaseUrl, CONFIG.supabaseAnonKey);
  let items = [];
  let existingMedia = [];
  let toastTimer = null;

  document.addEventListener("DOMContentLoaded", init);

  async function init() {
    const { data: { session } } = await db.auth.getSession();
    renderRoute(session);

    db.auth.onAuthStateChange((_event, nextSession) => {
      renderRoute(nextSession);
    });
  }

  function renderRoute(session) {
    const root = document.getElementById("admin-root");
    if (!root) return;
    root.replaceChildren();

    if (!session) {
      mountLogin(root);
    } else {
      mountDashboard(root);
      loadItems();
    }
  }

  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function mountLogin(root) {
    const wrap = el("main", "admin-auth-wrap");
    const card = el("div", "admin-card auth-card");

    card.append(
      el("span", "section-kicker", "Private Access"),
      el("h1", "auth-title", "Sign In"),
      el("p", "auth-sub", "Authorized owner login required.")
    );

    const form = el("form", "admin-form");

    const g1 = el("div", "form-group");
    const l1 = el("label", "", "Email");
    l1.htmlFor = "login-email";
    const i1 = el("input");
    i1.type = "email";
    i1.id = "login-email";
    i1.required = true;
    i1.autocomplete = "email";
    g1.append(l1, i1);

    const g2 = el("div", "form-group");
    const l2 = el("label", "", "Password");
    l2.htmlFor = "login-password";
    const i2 = el("input");
    i2.type = "password";
    i2.id = "login-password";
    i2.required = true;
    i2.autocomplete = "current-password";
    g2.append(l2, i2);

    const btn = el("button", "btn-ganache full-btn", "Sign In");
    btn.type = "submit";
    btn.id = "login-btn";

    form.append(g1, g2, btn);
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      btn.disabled = true;
      btn.textContent = "Verifying...";
      const { error } = await db.auth.signInWithPassword({
        email: i1.value.trim(),
        password: i2.value
      });
      if (error) {
        btn.disabled = false;
        btn.textContent = "Sign In";
        toast("Invalid credentials");
      }
    });

    card.appendChild(form);
    wrap.appendChild(card);
    root.appendChild(wrap);
  }

  function mountDashboard(root) {
    const header = el("header", "site-header");
    const hInner = el("div", "container header-inner");
    const brand = el("div");
    brand.append(
      el("h1", "dash-brand", "Bake Incare Studio"),
      el("span", "location-pill", "Live Menu Manager")
    );

    const nav = el("div", "header-nav");
    const viewLink = el("a", "nav-pill", "View Store");
    viewLink.href = "index.html";
    viewLink.target = "_blank";
    viewLink.rel = "noopener noreferrer";

    const outBtn = el("button", "nav-pill", "Sign Out");
    outBtn.type = "button";
    outBtn.addEventListener("click", async () => {
      await db.auth.signOut();
      toast("Signed out");
    });

    nav.append(viewLink, outBtn);
    hInner.append(brand, nav);
    header.appendChild(hInner);

    const main = el("main", "container admin-grid");

    // Left: Form
    const formCard = el("section", "admin-card");
    const head = el("div", "admin-card-head");
    const heading = el("h2", "", "Add New Bake");
    heading.id = "form-heading";
    const cancelBtn = el("button", "btn-text hidden", "Cancel Edit");
    cancelBtn.type = "button";
    cancelBtn.id = "cancel-edit-btn";
    cancelBtn.addEventListener("click", resetForm);
    head.append(heading, cancelBtn);

    const form = el("form", "admin-form");
    form.id = "product-form";

    const idIn = el("input");
    idIn.type = "hidden";
    idIn.id = "prod-id";

    const nameGrp = makeField("Product Name", "prod-name", "text", true, 90, "e.g. Belgian Truffle Cake (500g)");
    const row2 = el("div", "form-row-2");
    row2.append(
      makeField("Category", "prod-category", "text", true, 40, "Cakes / Bento / Brownies"),
      makeField("Price (₹)", "prod-price", "number", true, 10, "650")
    );

    const descGrp = el("div", "form-group");
    const descLbl = el("label", "", "Short Description");
    descLbl.htmlFor = "prod-desc";
    const descArea = el("textarea");
    descArea.id = "prod-desc";
    descArea.rows = 3;
    descArea.maxLength = 240;
    descGrp.append(descLbl, descArea);

    const photoGrp = el("div", "form-group");
    const photoLbl = el("label", "", "Photos & Short Videos (Auto-compressed, max 6)");
    photoLbl.htmlFor = "prod-photo";
    const photoIn = el("input");
    photoIn.type = "file";
    photoIn.id = "prod-photo";
    photoIn.accept = "image/*,video/mp4,video/webm,video/quicktime";
    photoIn.multiple = true;

    const previewGrid = el("div", "media-preview-grid");
    previewGrid.id = "media-preview-grid";
    photoIn.addEventListener("change", () => renderMediaPreviews());
    photoGrp.append(photoLbl, photoIn, previewGrid);

    const stockLbl = el("label", "toggle-row");
    const stockChk = el("input");
    stockChk.type = "checkbox";
    stockChk.id = "prod-stock";
    stockChk.checked = true;
    stockLbl.append(stockChk, el("span", "", "In Stock (visible to order)"));

    const saveBtn = el("button", "btn-ganache full-btn", "Save Product");
    saveBtn.type = "submit";
    saveBtn.id = "save-btn";

    form.append(idIn, nameGrp, row2, descGrp, photoGrp, stockLbl, saveBtn);
    form.addEventListener("submit", handleSave);
    formCard.append(head, form);

    // Right: Live List
    const listCard = el("section", "admin-card");
    const listHead = el("div", "admin-card-head");
    const listTitle = el("h2", "", "Live Menu ");
    const countSpan = el("span", "tabular", "(0)");
    countSpan.id = "admin-count";
    listTitle.appendChild(countSpan);
    listHead.appendChild(listTitle);

    const listBox = el("div", "admin-list");
    listBox.id = "admin-list";
    listBox.addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-action]");
      if (!btn) return;
      const { action, id } = btn.dataset;
      if (action === "toggle") toggleStock(id);
      if (action === "edit") startEdit(id);
      if (action === "delete") deleteItem(id);
    });

    listCard.append(listHead, listBox);
    main.append(formCard, listCard);
    root.append(header, main);
  }

  function makeField(labelText, id, type, req, maxLen, placeholder) {
    const g = el("div", "form-group");
    const l = el("label", "", labelText);
    l.htmlFor = id;
    const i = el("input");
    i.type = type;
    i.id = id;
    i.required = req;
    if (type === "number") {
      i.min = "0";
      i.step = "1";
    } else {
      i.maxLength = maxLen;
    }
    i.placeholder = placeholder;
    g.append(l, i);
    return g;
  }

  function renderMediaPreviews() {
    const grid = document.getElementById("media-preview-grid");
    if (!grid) return;
    grid.replaceChildren();

    existingMedia.forEach((m, idx) => {
      const box = el("div", "media-preview-item");
      const node = document.createElement(m.type === "video" ? "video" : "img");
      node.src = m.url;
      if (m.type === "video") node.muted = true;
      const rm = el("button", "media-remove-btn", "✕");
      rm.type = "button";
      rm.addEventListener("click", () => {
        existingMedia.splice(idx, 1);
        renderMediaPreviews();
      });
      box.append(node, rm);
      grid.appendChild(box);
    });

    const files = Array.from(document.getElementById("prod-photo")?.files || []);
    files.forEach((file) => {
      const box = el("div", "media-preview-item");
      const isVid = file.type.startsWith("video/");
      const node = document.createElement(isVid ? "video" : "img");
      node.src = URL.createObjectURL(file);
      if (isVid) node.muted = true;
      box.appendChild(node);
      grid.appendChild(box);
    });
  }

  function compressImage(file, maxDim = 1000, quality = 0.8) {
    return new Promise((resolve) => {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => {
        URL.revokeObjectURL(url);
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        canvas.getContext("2d").drawImage(img, 0, 0, width, height);
        canvas.toBlob(
          (blob) => resolve(blob || file),
          "image/webp",
          quality
        );
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        resolve(file);
      };
      img.src = url;
    });
  }

  async function loadItems() {
    const { data, error } = await db
      .from("products")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      toast("Failed to load menu");
      return;
    }
    items = data || [];
    renderList();
  }

  function renderList() {
    const list = document.getElementById("admin-list");
    if (!list) return;
    list.replaceChildren();
    document.getElementById("admin-count").textContent = `(${items.length})`;

    if (!items.length) {
      list.appendChild(el("p", "auth-sub", "No bakes yet. Add your first item on the left."));
      return;
    }

    items.forEach((item) => {
      const row = el("div", "admin-row");
      const cover =
        item.image_url ||
        (Array.isArray(item.media_urls) && item.media_urls[0]?.url) ||
        "";
      const isVid = /\.(mp4|webm|mov|m4v)(\?|$)/i.test(cover);

      const thumb = document.createElement(isVid ? "video" : "img");
      thumb.className = "admin-thumb";
      if (isVid) thumb.muted = true;
      else thumb.alt = item.name;
      if (cover) thumb.src = cover;

      const mediaCount =
        Array.isArray(item.media_urls) && item.media_urls.length
          ? item.media_urls.length
          : item.image_url
            ? 1
            : 0;

      const info = el("div", "admin-info");
      info.append(
        el("strong", "", item.name),
        el("span", "", `${item.category} • ${CONFIG.currency}${item.price} • ${mediaCount} media`)
      );

      const actions = el("div", "admin-actions");
      const sBtn = el("button", `chip-btn ${item.in_stock ? "in" : "out"}`, item.in_stock ? "In Stock" : "Sold Out");
      sBtn.type = "button";
      sBtn.dataset.action = "toggle";
      sBtn.dataset.id = item.id;

      const eBtn = el("button", "chip-btn", "Edit");
      eBtn.type = "button";
      eBtn.dataset.action = "edit";
      eBtn.dataset.id = item.id;

      const dBtn = el("button", "chip-btn danger", "Delete");
      dBtn.type = "button";
      dBtn.dataset.action = "delete";
      dBtn.dataset.id = item.id;

      actions.append(sBtn, eBtn, dBtn);
      row.append(thumb, info, actions);
      list.appendChild(row);
    });
  }

  async function uploadMediaFile(file) {
    const isImg = file.type.startsWith("image/");
    const isVid = file.type.startsWith("video/");
    if (!isImg && !isVid) throw new Error("Only images and videos are allowed.");

    const maxBytes = isVid ? 15 * 1024 * 1024 : 10 * 1024 * 1024;
    if (file.size > maxBytes) {
      throw new Error(isVid ? "Video must be under 15MB." : "Image must be under 10MB.");
    }

    let uploadBody = file;
    let ext = (file.name.split(".").pop() || (isVid ? "mp4" : "jpg")).replace(/[^a-zA-Z0-9]/g, "");
    let contentType = file.type;

    if (isImg) {
      uploadBody = await compressImage(file, 1000, 0.8);
      if (uploadBody.type === "image/webp") {
        ext = "webp";
        contentType = "image/webp";
      }
    }

    const path = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const { error } = await db.storage
      .from("product-images")
      .upload(path, uploadBody, {
        cacheControl: "31536000",
        contentType,
        upsert: false
      });

    if (error) throw error;
    return {
      url: db.storage.from("product-images").getPublicUrl(path).data.publicUrl,
      type: isVid ? "video" : "image"
    };
  }

  async function handleSave(e) {
    e.preventDefault();
    const btn = document.getElementById("save-btn");
    btn.disabled = true;
    btn.textContent = "Optimizing & Saving...";

    try {
      const id = document.getElementById("prod-id").value;
      const files = Array.from(document.getElementById("prod-photo").files || []).slice(0, 6);
      const uploaded = [];
      for (const f of files) {
        uploaded.push(await uploadMediaFile(f));
      }

      const allMedia = [...existingMedia, ...uploaded].slice(0, 6);

      const payload = {
        name: document.getElementById("prod-name").value.trim().slice(0, 90),
        category: document.getElementById("prod-category").value.trim().slice(0, 40) || "Cakes",
        price: Number(document.getElementById("prod-price").value),
        description: document.getElementById("prod-desc").value.trim().slice(0, 240),
        in_stock: document.getElementById("prod-stock").checked,
        image_url: allMedia[0] ? allMedia[0].url : "",
        media_urls: allMedia
      };

      const { error } = id
        ? await db.from("products").update(payload).eq("id", id)
        : await db.from("products").insert(payload);

      if (error) throw error;
      resetForm();
      await loadItems();
      toast(id ? "Updated" : "Added to menu");
    } catch (err) {
      toast(err.message || "Save failed");
    } finally {
      btn.disabled = false;
      btn.textContent = "Save Product";
    }
  }

  async function toggleStock(id) {
    const item = items.find((i) => i.id === id);
    if (!item) return;
    const { error } = await db.from("products").update({ in_stock: !item.in_stock }).eq("id", id);
    if (error) {
      toast("Update failed");
      return;
    }
    await loadItems();
    toast(!item.in_stock ? "Marked In Stock" : "Marked Sold Out");
  }

  function startEdit(id) {
    const item = items.find((i) => i.id === id);
    if (!item) return;

    document.getElementById("prod-id").value = item.id;
    document.getElementById("prod-name").value = item.name;
    document.getElementById("prod-category").value = item.category;
    document.getElementById("prod-price").value = item.price;
    document.getElementById("prod-desc").value = item.description || "";
    document.getElementById("prod-stock").checked = item.in_stock;
    document.getElementById("prod-photo").value = "";

    existingMedia =
      Array.isArray(item.media_urls) && item.media_urls.length
        ? [...item.media_urls]
        : item.image_url
          ? [{ url: item.image_url, type: /\.(mp4|webm|mov|m4v)(\?|$)/i.test(item.image_url) ? "video" : "image" }]
          : [];
    renderMediaPreviews();

    document.getElementById("form-heading").textContent = "Edit Bake";
    document.getElementById("cancel-edit-btn").classList.remove("hidden");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function deleteItem(id) {
    const item = items.find((i) => i.id === id);
    if (!item || !window.confirm(`Delete "${item.name}" permanently?`)) return;

    const { error } = await db.from("products").delete().eq("id", id);
    if (error) {
      toast("Delete failed");
      return;
    }

    const urls = (Array.isArray(item.media_urls) ? item.media_urls.map((m) => m.url) : []).concat(
      item.image_url ? [item.image_url] : []
    );
    const paths = [...new Set(urls)]
      .filter((u) => u && u.includes("/product-images/"))
      .map((u) => u.split("/product-images/")[1]);

    if (paths.length) {
      await db.storage.from("product-images").remove(paths);
    }

    await loadItems();
    toast("Deleted");
  }

  function resetForm() {
    const form = document.getElementById("product-form");
    if (form) form.reset();
    document.getElementById("prod-id").value = "";
    existingMedia = [];
    renderMediaPreviews();
    document.getElementById("form-heading").textContent = "Add New Bake";
    document.getElementById("cancel-edit-btn").classList.add("hidden");
  }

  function toast(msg) {
    const elNode = document.getElementById("toast");
    if (!elNode) return;
    elNode.textContent = msg;
    elNode.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => elNode.classList.remove("show"), 2200);
  }
})();