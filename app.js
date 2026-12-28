(function () {
  const DATA = window.XLA_DATA;
  if (!DATA) {
    console.error("Missing window.XLA_DATA");
    return;
  }

  // Build flat searchable index & per-section linear lists for Prev/Next
  const flatBySection = { theory: [], calc: [], exams: [] };
  const allItems = [];
  const itemByKey = new Map();

  for (const grp of DATA.theory) {
    for (const item of grp.items) {
      const rec = {
        key: `theory/${item.id}`,
        section: "theory",
        id: item.id,
        title: item.title,
        subtitle: grp.title,
        breadcrumb: ["Giải bài lý thuyết", grp.shortTitle, `Câu ${item.id}`],
        keywords: `${item.id} ${item.title} ${item.keywords || ""}`.toLowerCase(),
        de: item.de,
        giai: item.giai,
        scans: [],
      };
      flatBySection.theory.push(rec);
      allItems.push(rec);
      itemByKey.set(rec.key, rec);
    }
  }

  for (const ch of DATA.calc) {
    for (const tp of ch.types) {
      for (const p of tp.problems) {
        const rec = {
          key: `calc/${p.id}`,
          section: "calc",
          chapterId: ch.id,
          id: p.id,
          title: p.title,
          subtitle: `${ch.title} — ${tp.title}`,
          breadcrumb: ["Giải bài tính toán", ch.shortTitle, tp.title, p.id],
          keywords: `${p.id} ${ch.title} ${tp.title} ${p.title} ${p.keywords || ""}`.toLowerCase(),
          de: p.de,
          giai: p.giai,
          scans: [],
        };
        flatBySection.calc.push(rec);
        allItems.push(rec);
        itemByKey.set(rec.key, rec);
      }
    }
  }

  for (const ex of DATA.exams) {
    const rec = {
      key: `exams/${ex.id}`,
      section: "exams",
      id: ex.id,
      title: ex.title,
      subtitle: ex.subtitle,
      breadcrumb: ["Giải đề thi thật", ex.title],
      keywords: `${ex.id} ${ex.title} ${ex.subtitle} ${ex.keywords || ""}`.toLowerCase(),
      de: ex.de,
      giai: ex.giai,
      scans: ex.scans || [],
    };
    flatBySection.exams.push(rec);
    allItems.push(rec);
    itemByKey.set(rec.key, rec);
  }

  // Persisted state
  const STORAGE_DONE = "xla_ptit_done_v1";
  const STORAGE_THEME = "xla_ptit_theme_v1";
  let doneSet = new Set(JSON.parse(localStorage.getItem(STORAGE_DONE) || "[]"));
  let selfTestMode = false;
  let revealedKeys = new Set();
  let currentSection = "calc";
  let currentItem = flatBySection.calc[0];
  let currentDeMode = "clean"; // 'clean' | 'scans'

  // DOM refs
  const tabBtns = document.querySelectorAll(".tab-btn");
  const sidebar = document.getElementById("sidebar");
  const sidebarTree = document.getElementById("sidebarTree");
  const drawerBackdrop = document.getElementById("drawerBackdrop");
  const progressText = document.getElementById("progressText");
  const progressFill = document.getElementById("progressFill");
  const breadcrumb = document.getElementById("breadcrumb");
  const itemTitle = document.getElementById("itemTitle");
  const itemSubtitle = document.getElementById("itemSubtitle");
  const deBlockLabel = document.getElementById("deBlockLabel");
  const giaiBlockLabel = document.getElementById("giaiBlockLabel");
  const giaiPageCount = document.getElementById("giaiPageCount");
  const examDeTabs = document.getElementById("examDeTabs");
  const deGallery = document.getElementById("deGallery");
  const giaiGallery = document.getElementById("giaiGallery");
  const solHiddenGate = document.getElementById("solHiddenGate");
  const toggleSingleSol = document.getElementById("toggleSingleSol");
  const revealSolBtn = document.getElementById("revealSolBtn");
  const markDoneBtn = document.getElementById("markDoneBtn");
  const copyLinkBtn = document.getElementById("copyLinkBtn");
  const prevBtn = document.getElementById("prevBtn");
  const nextBtn = document.getElementById("nextBtn");
  const prevTitle = document.getElementById("prevTitle");
  const nextTitle = document.getElementById("nextTitle");
  const searchInput = document.getElementById("searchInput");
  const searchResults = document.getElementById("searchResults");
  const selfTestBtn = document.getElementById("selfTestBtn");
  const themeBtn = document.getElementById("themeBtn");
  const toastEl = document.getElementById("toast");

  // Counts
  document.getElementById("cntTheory").textContent = flatBySection.theory.length;
  document.getElementById("cntCalc").textContent = flatBySection.calc.length;
  document.getElementById("cntExams").textContent = flatBySection.exams.length;

  // Theme init
  if (localStorage.getItem(STORAGE_THEME) === "dark") {
    document.body.classList.add("dark");
    themeBtn.textContent = "☀️";
  }

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.remove("hidden");
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => toastEl.classList.add("hidden"), 2200);
  }

  function updateProgress() {
    const total = allItems.length;
    const count = allItems.filter((x) => doneSet.has(x.key)).length;
    progressText.textContent = `${count} / ${total}`;
    progressFill.style.width = `${Math.round((count / Math.max(1, total)) * 100)}%`;
  }

  function openDrawer() {
    sidebar.classList.add("open");
    drawerBackdrop.classList.remove("hidden");
  }
  function closeDrawer() {
    sidebar.classList.remove("open");
    drawerBackdrop.classList.add("hidden");
  }

  function renderSidebar() {
    sidebarTree.innerHTML = "";

    if (currentSection === "theory") {
      for (const grp of DATA.theory) {
        const block = document.createElement("div");
        block.className = "group-block";
        const hdr = document.createElement("button");
        hdr.className = "group-header";
        const grpDone = grp.items.filter((it) => doneSet.has(`theory/${it.id}`)).length;
        hdr.innerHTML = `<span>${grp.shortTitle} (${grpDone}/${grp.items.length})</span><span class="chev">▾</span>`;
        hdr.onclick = () => block.classList.toggle("collapsed");
        const body = document.createElement("div");
        body.className = "group-body";
        for (const it of grp.items) {
          const key = `theory/${it.id}`;
          body.appendChild(makeNavBtn(key, it.title, ""));
        }
        block.append(hdr, body);
        sidebarTree.appendChild(block);
      }
    } else if (currentSection === "calc") {
      for (const ch of DATA.calc) {
        const block = document.createElement("div");
        block.className = "group-block";
        const chProbs = ch.types.flatMap((t) => t.problems);
        const chDone = chProbs.filter((p) => doneSet.has(`calc/${p.id}`)).length;
        // Keep current chapter expanded; collapse others only if desired? Keep all expanded for easy browsing of Dạng bài!
        const hdr = document.createElement("button");
        hdr.className = "group-header";
        hdr.innerHTML = `<span>${ch.title} (${chDone}/${chProbs.length})</span><span class="chev">▾</span>`;
        hdr.onclick = () => block.classList.toggle("collapsed");
        const body = document.createElement("div");
        body.className = "group-body";

        for (const tp of ch.types) {
          const tl = document.createElement("div");
          tl.className = "type-label";
          tl.textContent = tp.title;
          body.appendChild(tl);
          for (const p of tp.problems) {
            body.appendChild(makeNavBtn(`calc/${p.id}`, p.title, ""));
          }
        }
        block.append(hdr, body);
        sidebarTree.appendChild(block);
      }
    } else if (currentSection === "exams") {
      const block = document.createElement("div");
      block.className = "group-block";
      const hdr = document.createElement("button");
      hdr.className = "group-header";
      const exDone = DATA.exams.filter((e) => doneSet.has(`exams/${e.id}`)).length;
      hdr.innerHTML = `<span>Ngân hàng đề thi PTIT (${exDone}/${DATA.exams.length})</span><span class="chev">▾</span>`;
      hdr.onclick = () => block.classList.toggle("collapsed");
      const body = document.createElement("div");
      body.className = "group-body";
      for (const ex of DATA.exams) {
        body.appendChild(makeNavBtn(`exams/${ex.id}`, ex.title, ex.subtitle));
      }
      block.append(hdr, body);
      sidebarTree.appendChild(block);
    }

    // Scroll active item gently into view inside sidebar
    const activeEl = sidebarTree.querySelector(".nav-item.active");
    if (activeEl) {
      activeEl.scrollIntoView({ block: "nearest" });
    }
  }

  function makeNavBtn(key, label, sub) {
    const btn = document.createElement("button");
    btn.className = "nav-item";
    if (currentItem && currentItem.key === key) btn.classList.add("active");
    if (doneSet.has(key)) btn.classList.add("done");
    btn.dataset.key = key;
    btn.innerHTML = `<span class="nav-check">✓</span><span>${label}${sub ? `<span class="nav-sub">${sub}</span>` : ""}</span>`;
    btn.onclick = () => {
      selectItem(key, true);
      closeDrawer();
    };
    return btn;
  }

  // Lightbox state
  const lightbox = document.getElementById("lightbox");
  const lbImg = document.getElementById("lbImg");
  const lbImgWrap = document.getElementById("lbImgWrap");
  const lbCaption = document.getElementById("lbCaption");
  const lbCounter = document.getElementById("lbCounter");
  const lbZoomVal = document.getElementById("lbZoomVal");
  const lbDownload = document.getElementById("lbDownload");
  let lbList = [];
  let lbIndex = 0;
  let lbZoom = 100;

  function openLightbox(list, idx) {
    lbList = list;
    lbIndex = idx;
    lbZoom = 100;
    renderLightbox();
    lightbox.classList.remove("hidden");
    document.body.style.overflow = "hidden";
  }
  function closeLightbox() {
    lightbox.classList.add("hidden");
    document.body.style.overflow = "";
  }
  function renderLightbox() {
    const entry = lbList[lbIndex];
    lbImg.src = entry.src;
    lbImg.alt = entry.caption;
    lbCaption.textContent = entry.caption;
    lbCounter.textContent = `(${lbIndex + 1} / ${lbList.length})`;
    lbDownload.href = entry.src;
    lbDownload.download = entry.src.split("/").pop();
    applyLbZoom();
    document.getElementById("lbPrev").style.display = lbList.length > 1 ? "grid" : "none";
    document.getElementById("lbNext").style.display = lbList.length > 1 ? "grid" : "none";
  }
  function applyLbZoom() {
    lbZoomVal.textContent = `${lbZoom}%`;
    if (lbZoom === 100) {
      lbImg.style.width = "";
      lbImg.style.maxWidth = "100%";
    } else {
      lbImg.style.maxWidth = "none";
      lbImg.style.width = `${Math.round((lbZoom / 100) * Math.min(window.innerWidth - 120, 1080))}px`;
    }
  }

  document.getElementById("lbZoomIn").onclick = () => { lbZoom = Math.min(250, lbZoom + 25); applyLbZoom(); };
  document.getElementById("lbZoomOut").onclick = () => { lbZoom = Math.max(50, lbZoom - 25); applyLbZoom(); };
  document.getElementById("lbZoomReset").onclick = () => { lbZoom = 100; applyLbZoom(); };
  document.getElementById("lbClose").onclick = closeLightbox;
  document.getElementById("lbPrev").onclick = () => { lbIndex = (lbIndex - 1 + lbList.length) % lbList.length; renderLightbox(); };
  document.getElementById("lbNext").onclick = () => { lbIndex = (lbIndex + 1) % lbList.length; renderLightbox(); };
  lightbox.addEventListener("click", (e) => {
    if (e.target === document.getElementById("lbCanvas")) closeLightbox();
  });

  function buildCurrentGalleryList() {
    const deImgs = (currentItem.section === "exams" && currentDeMode === "scans" && currentItem.scans.length)
      ? currentItem.scans
      : currentItem.de;
    const list = [];
    deImgs.forEach((src, i) => list.push({
      src,
      caption: `${currentItem.title} — ${currentDeMode === "scans" ? "Ảnh đề gốc" : "Đề bài"}${deImgs.length > 1 ? ` (Trang ${i + 1})` : ""}`,
    }));
    const showSol = !selfTestMode || revealedKeys.has(currentItem.key);
    if (showSol) {
      currentItem.giai.forEach((src, i) => list.push({
        src,
        caption: `${currentItem.title} — Bài giải chi tiết (Trang ${i + 1}/${currentItem.giai.length})`,
      }));
    }
    return list;
  }

  function renderImgStack(container, srcs, offsetInLightbox, labelPrefix) {
    container.innerHTML = "";
    const fullList = buildCurrentGalleryList();
    srcs.forEach((src, idx) => {
      const frame = document.createElement("div");
      frame.className = "img-frame";
      const img = document.createElement("img");
      img.src = src;
      img.alt = `${currentItem.title} - ${labelPrefix} ${idx + 1}`;
      img.loading = idx === 0 ? "eager" : "lazy";
      const hint = document.createElement("span");
      hint.className = "zoom-hint";
      hint.textContent = "🔍 Nhấn để phóng to";
      frame.append(img, hint);
      frame.onclick = () => openLightbox(fullList, offsetInLightbox + idx);
      container.appendChild(frame);
    });
  }

  function renderItem() {
    const it = currentItem;
    // Update active tab
    tabBtns.forEach((b) => b.classList.toggle("active", b.dataset.section === currentSection));

    // Breadcrumb
    breadcrumb.innerHTML = it.breadcrumb
      .map((part, i) => (i === it.breadcrumb.length - 1 ? `<span class="cur">${part}</span>` : `<span>${part}</span><span class="sep">›</span>`))
      .join("");

    itemTitle.textContent = it.title;
    if (it.subtitle) {
      itemSubtitle.textContent = it.subtitle;
      itemSubtitle.classList.remove("hidden");
    } else {
      itemSubtitle.classList.add("hidden");
    }

    // Labels
    deBlockLabel.textContent = it.section === "theory" ? "CÂU HỎI LÝ THUYẾT" : (it.section === "exams" ? "ĐỀ THI" : "ĐỀ BÀI");
    giaiBlockLabel.textContent = it.section === "theory" ? "ĐÁP ÁN CỐT LÕI" : "BÀI GIẢI CHI TIẾT (ĐẦY ĐỦ TỪNG BƯỚC)";
    giaiPageCount.textContent = `${it.giai.length} trang ảnh`;

    // Exam original scan switcher
    if (it.section === "exams" && it.scans.length > 0) {
      examDeTabs.classList.remove("hidden");
      examDeTabs.querySelectorAll(".mini-tab").forEach((t) => {
        t.classList.toggle("active", t.dataset.deMode === currentDeMode);
      });
    } else {
      examDeTabs.classList.add("hidden");
      currentDeMode = "clean";
    }

    // Render De images
    const deSrcs = (it.section === "exams" && currentDeMode === "scans" && it.scans.length) ? it.scans : it.de;
    renderImgStack(deGallery, deSrcs, 0, "Đề bài");

    // Render Solution images (respecting self-test mode)
    const showSol = !selfTestMode || revealedKeys.has(it.key);
    if (showSol) {
      solHiddenGate.classList.add("hidden");
      giaiGallery.classList.remove("hidden");
      renderImgStack(giaiGallery, it.giai, deSrcs.length, "Bài giải");
      if (selfTestMode) {
        toggleSingleSol.classList.remove("hidden");
        toggleSingleSol.textContent = "Ẩn lời giải";
      } else {
        toggleSingleSol.classList.add("hidden");
      }
    } else {
      solHiddenGate.classList.remove("hidden");
      giaiGallery.classList.add("hidden");
      giaiGallery.innerHTML = "";
      toggleSingleSol.classList.add("hidden");
    }

    // Done button
    const isDone = doneSet.has(it.key);
    markDoneBtn.classList.toggle("done", isDone);
    markDoneBtn.querySelector(".btn-lbl").textContent = isDone ? "Đã ôn xong" : "Đánh dấu đã ôn";

    // Prev / Next
    const list = flatBySection[currentSection];
    const pos = list.findIndex((x) => x.key === it.key);
    const prev = pos > 0 ? list[pos - 1] : null;
    const next = pos < list.length - 1 ? list[pos + 1] : null;
    prevBtn.disabled = !prev;
    nextBtn.disabled = !next;
    prevTitle.textContent = prev ? prev.title : "Đầu danh sách";
    nextTitle.textContent = next ? next.title : "Cuối danh sách";
    prevBtn.onclick = prev ? () => selectItem(prev.key, true) : null;
    nextBtn.onclick = next ? () => selectItem(next.key, true) : null;

    renderSidebar();
    updateProgress();
  }

  function selectItem(key, updateHash = false, scrollTop = true) {
    const rec = itemByKey.get(key);
    if (!rec) return;
    currentSection = rec.section;
    currentItem = rec;
    currentDeMode = "clean";
    if (updateHash) {
      history.replaceState(null, "", `#${encodeURIComponent(key)}`);
    }
    renderItem();
    if (scrollTop) {
      document.getElementById("itemViewer").scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  function switchSection(sec) {
    currentSection = sec;
    const first = flatBySection[sec][0];
    if (first) selectItem(first.key, true, true);
  }

  // Event bindings
  tabBtns.forEach((btn) => {
    btn.onclick = () => switchSection(btn.dataset.section);
  });
  document.querySelectorAll(".zone-card").forEach((card) => {
    card.onclick = () => switchSection(card.dataset.jump);
  });
  document.getElementById("brandHome").onclick = (e) => {
    e.preventDefault();
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  document.getElementById("menuToggle").onclick = openDrawer;
  document.getElementById("closeDrawer").onclick = closeDrawer;
  drawerBackdrop.onclick = closeDrawer;

  examDeTabs.querySelectorAll(".mini-tab").forEach((btn) => {
    btn.onclick = () => {
      currentDeMode = btn.dataset.deMode;
      renderItem();
    };
  });

  revealSolBtn.onclick = () => {
    revealedKeys.add(currentItem.key);
    renderItem();
  };
  toggleSingleSol.onclick = () => {
    if (revealedKeys.has(currentItem.key)) revealedKeys.delete(currentItem.key);
    else revealedKeys.add(currentItem.key);
    renderItem();
  };

  selfTestBtn.onclick = () => {
    selfTestMode = !selfTestMode;
    revealedKeys.clear();
    selfTestBtn.classList.toggle("active", selfTestMode);
    showToast(selfTestMode ? "Đã bật Chế độ tự luyện (ẩn lời giải)" : "Đã tắt Chế độ tự luyện (hiện luôn lời giải)");
    renderItem();
  };

  markDoneBtn.onclick = () => {
    if (doneSet.has(currentItem.key)) doneSet.delete(currentItem.key);
    else doneSet.add(currentItem.key);
    localStorage.setItem(STORAGE_DONE, JSON.stringify([...doneSet]));
    renderItem();
  };

  copyLinkBtn.onclick = async () => {
    const url = `${location.origin}${location.pathname}#${encodeURIComponent(currentItem.key)}`;
    try {
      await navigator.clipboard.writeText(url);
      showToast("Đã sao chép liên kết bài học!");
    } catch {
      showToast("Đã cập nhật địa chỉ trên thanh URL!");
    }
  };

  themeBtn.onclick = () => {
    const isDark = document.body.classList.toggle("dark");
    themeBtn.textContent = isDark ? "☀️" : "🌙";
    localStorage.setItem(STORAGE_THEME, isDark ? "dark" : "light");
  };

  // Search
  function runSearch(q) {
    const clean = q.trim().toLowerCase();
    if (!clean) {
      searchResults.classList.add("hidden");
      return;
    }
    const tokens = clean.split(/\s+/);
    const hits = allItems.filter((it) => tokens.every((t) => it.keywords.includes(t))).slice(0, 14);
    searchResults.innerHTML = "";
    if (!hits.length) {
      searchResults.innerHTML = `<div class="search-empty">Không tìm thấy kết quả cho “${q}”</div>`;
    } else {
      for (const h of hits) {
        const b = document.createElement("button");
        b.className = "search-item";
        const tag = h.section === "theory" ? "Lý thuyết" : (h.section === "calc" ? "Bài tập tính toán" : "Giải đề thi");
        b.innerHTML = `<small>${tag} • ${h.breadcrumb.slice(1, -1).join(" › ") || h.id}</small><span>${h.title}</span>`;
        b.onclick = () => {
          searchResults.classList.add("hidden");
          searchInput.value = "";
          selectItem(h.key, true, true);
        };
        searchResults.appendChild(b);
      }
    }
    searchResults.classList.remove("hidden");
  }
  searchInput.addEventListener("input", () => runSearch(searchInput.value));
  searchInput.addEventListener("focus", () => { if (searchInput.value.trim()) runSearch(searchInput.value); });
  document.addEventListener("click", (e) => {
    if (!e.target.closest(".search-wrap")) searchResults.classList.add("hidden");
  });

  // Keyboard shortcuts
  document.addEventListener("keydown", (e) => {
    if (!lightbox.classList.contains("hidden")) {
      if (e.key === "Escape") closeLightbox();
      else if (e.key === "ArrowLeft" && lbList.length > 1) { lbIndex = (lbIndex - 1 + lbList.length) % lbList.length; renderLightbox(); }
      else if (e.key === "ArrowRight" && lbList.length > 1) { lbIndex = (lbIndex + 1) % lbList.length; renderLightbox(); }
      else if (e.key === "+" || e.key === "=") { lbZoom = Math.min(250, lbZoom + 25); applyLbZoom(); }
      else if (e.key === "-") { lbZoom = Math.max(50, lbZoom - 25); applyLbZoom(); }
      return;
    }
    if (document.activeElement === searchInput) {
      if (e.key === "Escape") { searchResults.classList.add("hidden"); searchInput.blur(); }
      return;
    }
    if (e.key === "/") {
      e.preventDefault();
      searchInput.focus();
    } else if (e.key === "ArrowLeft" && !prevBtn.disabled) {
      prevBtn.click();
    } else if (e.key === "ArrowRight" && !nextBtn.disabled) {
      nextBtn.click();
    }
  });

  // Load initial route from URL hash or default to calc/3.T1 (or theory/1.1)
  function initFromHash() {
    const raw = decodeURIComponent(location.hash.replace(/^#/, ""));
    if (raw && itemByKey.has(raw)) {
      selectItem(raw, false, false);
      return;
    }
    if (raw === "theory" || raw === "calc" || raw === "exams") {
      currentSection = raw;
      selectItem(flatBySection[raw][0].key, false, false);
      return;
    }
    selectItem("theory/1.1", false, false);
  }
  window.addEventListener("hashchange", initFromHash);
  initFromHash();
})();
