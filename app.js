(function () {
  const DATA = window.XLA_DATA;
  if (!DATA) return;

  // Build normalized lookup indexes
  const flatBySection = { theory: [], calc: [], exams: [] };
  const allItems = [];
  const itemByKey = new Map();

  for (const grp of DATA.theory) {
    for (const item of grp.items) {
      const rec = {
        key: `theory/${item.id}`,
        section: "theory",
        groupId: grp.id,
        id: item.id,
        title: item.title,
        subtitle: grp.title,
        backRoute: `theory/${grp.id}`,
        breadcrumb: ["Trang chủ", "Lý thuyết", grp.shortTitle, `Câu ${item.id}`],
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
          typeId: tp.id,
          id: p.id,
          title: p.title,
          subtitle: `${ch.title} — ${tp.title}`,
          backRoute: `calc/${ch.id}/${tp.id}`,
          breadcrumb: ["Trang chủ", "Bài tập tính toán", ch.shortTitle, tp.title, p.id],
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
      backRoute: "exams",
      breadcrumb: ["Trang chủ", "Giải đề thi thật", ex.title],
      keywords: `${ex.id} ${ex.title} ${ex.subtitle} ${ex.keywords || ""}`.toLowerCase(),
      de: ex.de,
      giai: ex.giai,
      scans: ex.scans || [],
    };
    flatBySection.exams.push(rec);
    allItems.push(rec);
    itemByKey.set(rec.key, rec);
  }

  const STORAGE_DONE = "xla_ptit_done_v1";
  const STORAGE_THEME = "xla_ptit_theme_v1";
  let doneSet = new Set(JSON.parse(localStorage.getItem(STORAGE_DONE) || "[]"));

  // Current Reader state
  let activeItem = null;
  let activeSlides = [];
  let activeSlideIdx = 0;
  let viewAllSlides = false;
  let listPage = 1;
  let lastListKey = "";
  const LIST_PAGE_SIZE = 10;

  // DOM refs
  const viewHome = document.getElementById("viewHome");
  const viewList = document.getElementById("viewList");
  const viewReader = document.getElementById("viewReader");
  const tabBtns = document.querySelectorAll(".tab-btn");
  const searchInput = document.getElementById("searchInput");
  const searchResults = document.getElementById("searchResults");
  const themeBtn = document.getElementById("themeBtn");
  const toastEl = document.getElementById("toast");

  document.getElementById("cntTheory").textContent = flatBySection.theory.length;
  document.getElementById("cntCalc").textContent = flatBySection.calc.length;
  document.getElementById("cntExams").textContent = flatBySection.exams.length;

  if (localStorage.getItem(STORAGE_THEME) === "dark") {
    document.body.classList.add("dark");
    themeBtn.textContent = "☀️";
  }

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.remove("hidden");
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => toastEl.classList.add("hidden"), 2000);
  }

  function navigate(hash, push = true) {
    const target = `#${hash}`;
    if (location.hash === target) {
      route();
      return;
    }
    if (push) location.hash = target;
    else {
      history.replaceState(null, "", target);
      route();
    }
  }

  function setActiveNavTab(sec) {
    tabBtns.forEach((b) => b.classList.toggle("active", b.dataset.route === sec));
  }

  function showOnly(viewEl) {
    viewHome.classList.add("hidden");
    viewList.classList.add("hidden");
    viewReader.classList.add("hidden");
    viewEl.classList.remove("hidden");
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function formatBreadcrumb(parts) {
    return parts
      .map((p, i) => (i === parts.length - 1 ? `<span class="cur">${p}</span>` : `<span>${p}</span><span class="sep">›</span>`))
      .join("");
  }

  // ==================== VIEW 1: HOME ====================
  function renderHome() {
    setActiveNavTab("home");
    showOnly(viewHome);
    const total = allItems.length;
    const doneTotal = allItems.filter((x) => doneSet.has(x.key)).length;
    const pct = Math.round((doneTotal / Math.max(1, total)) * 100);
    document.getElementById("homeProgressText").textContent = `${doneTotal} / ${total} mục (${pct}%)`;
    document.getElementById("homeProgressFill").style.width = `${pct}%`;

    const dTh = flatBySection.theory.filter((x) => doneSet.has(x.key)).length;
    const dCa = flatBySection.calc.filter((x) => doneSet.has(x.key)).length;
    const dEx = flatBySection.exams.filter((x) => doneSet.has(x.key)).length;
    document.getElementById("homeTheoryProg").textContent = `${dTh} / ${flatBySection.theory.length} câu`;
    document.getElementById("homeCalcProg").textContent = `${dCa} / ${flatBySection.calc.length} bài`;
    document.getElementById("homeExamsProg").textContent = `${dEx} / ${flatBySection.exams.length} đề`;
  }

  // ==================== VIEW 2: LIST / DIRECTORY ====================
  function renderPaginatedItems(items, routeForPage) {
    if (routeForPage !== lastListKey) {
      listPage = 1;
      lastListKey = routeForPage;
    }
    const listContent = document.getElementById("listContent");
    const listPagination = document.getElementById("listPagination");
    const totalPages = Math.max(1, Math.ceil(items.length / LIST_PAGE_SIZE));
    if (listPage > totalPages) listPage = totalPages;
    if (listPage < 1) listPage = 1;

    const slice = items.slice((listPage - 1) * LIST_PAGE_SIZE, listPage * LIST_PAGE_SIZE);
    const wrap = document.createElement("div");
    wrap.className = "item-cards";

    for (const rec of slice) {
      const btn = document.createElement("button");
      btn.className = "item-row-card" + (doneSet.has(rec.key) ? " done" : "");
      const pageTotal = rec.de.length + (rec.scans ? rec.scans.length : 0) + rec.giai.length;
      btn.innerHTML = `
        <div class="irc-left">
          <span class="irc-status">✓</span>
          <div class="irc-text">
            <div class="irc-title">${rec.title}</div>
            ${rec.section === "exams" ? `<div class="irc-meta">${rec.subtitle}</div>` : ""}
          </div>
        </div>
        <div class="irc-right">
          <span class="irc-pages">${pageTotal} trang</span>
          <span class="irc-arrow">→</span>
        </div>`;
      btn.onclick = () => navigate(`view/${rec.key}`);
      wrap.appendChild(btn);
    }
    listContent.innerHTML = "";
    listContent.appendChild(wrap);

    if (totalPages > 1) {
      listPagination.classList.remove("hidden");
      listPagination.innerHTML = "";
      const prev = document.createElement("button");
      prev.className = "pg-btn";
      prev.textContent = "← Trang trước";
      prev.disabled = listPage === 1;
      prev.onclick = () => { listPage--; renderPaginatedItems(items, routeForPage); window.scrollTo({ top: 0, behavior: "smooth" }); };
      listPagination.appendChild(prev);

      for (let p = 1; p <= totalPages; p++) {
        const b = document.createElement("button");
        b.className = "pg-btn" + (p === listPage ? " active" : "");
        b.textContent = `Trang ${p}`;
        b.onclick = () => { listPage = p; renderPaginatedItems(items, routeForPage); window.scrollTo({ top: 0, behavior: "smooth" }); };
        listPagination.appendChild(b);
      }

      const next = document.createElement("button");
      next.className = "pg-btn";
      next.textContent = "Trang sau →";
      next.disabled = listPage === totalPages;
      next.onclick = () => { listPage++; renderPaginatedItems(items, routeForPage); window.scrollTo({ top: 0, behavior: "smooth" }); };
      listPagination.appendChild(next);
    } else {
      listPagination.classList.add("hidden");
    }
  }

  function renderTheoryList(groupId) {
    setActiveNavTab("theory");
    showOnly(viewList);
    const grp = DATA.theory.find((g) => g.id === groupId) || DATA.theory[0];
    const items = grp.items.map((it) => itemByKey.get(`theory/${it.id}`));
    const doneCnt = items.filter((x) => doneSet.has(x.key)).length;

    document.getElementById("listBackBtn").textContent = "← Trang chủ";
    document.getElementById("listBackBtn").onclick = () => navigate("home");
    document.getElementById("listBreadcrumb").innerHTML = formatBreadcrumb(["Trang chủ", "Khu 1: Lý thuyết", grp.shortTitle]);
    document.getElementById("listTitle").textContent = "Khu 1: Giải bài lý thuyết";
    document.getElementById("listSubtitle").textContent = grp.title + " • Chọn từng câu để xem thẻ câu hỏi & đáp án cốt lõi.";
    document.getElementById("listProgressChip").textContent = `Đã ôn ${doneCnt} / ${items.length} câu`;

    const subTabs = document.getElementById("listSubTabs");
    subTabs.classList.remove("hidden");
    subTabs.innerHTML = "";
    for (const g of DATA.theory) {
      const b = document.createElement("button");
      b.className = "sub-tab-btn" + (g.id === grp.id ? " active" : "");
      b.textContent = `${g.shortTitle} (${g.items.length})`;
      b.onclick = () => { listPage = 1; navigate(`theory/${g.id}`); };
      subTabs.appendChild(b);
    }

    renderPaginatedItems(items, `theory/${grp.id}`);
  }

  function renderCalcChapters() {
    setActiveNavTab("calc");
    showOnly(viewList);
    const totalDone = flatBySection.calc.filter((x) => doneSet.has(x.key)).length;

    document.getElementById("listBackBtn").textContent = "← Trang chủ";
    document.getElementById("listBackBtn").onclick = () => navigate("home");
    document.getElementById("listBreadcrumb").innerHTML = formatBreadcrumb(["Trang chủ", "Khu 2: Bài tập tính toán"]);
    document.getElementById("listTitle").textContent = "Khu 2: Giải bài tính toán (BT Chương 3–7)";
    document.getElementById("listSubtitle").textContent = "Chọn một Chương để xem danh sách các Dạng bài và bài giải chi tiết từng bước.";
    document.getElementById("listProgressChip").textContent = `Đã ôn ${totalDone} / ${flatBySection.calc.length} bài`;

    document.getElementById("listSubTabs").classList.add("hidden");
    document.getElementById("listPagination").classList.add("hidden");

    const grid = document.createElement("div");
    grid.className = "chapter-grid";
    for (const ch of DATA.calc) {
      const probs = ch.types.flatMap((t) => t.problems);
      const done = probs.filter((p) => doneSet.has(`calc/${p.id}`)).length;
      const pct = Math.round((done / Math.max(1, probs.length)) * 100);
      const card = document.createElement("button");
      card.className = "chapter-card";
      card.innerHTML = `
        <div class="cc-top">
          <span class="cc-kicker">${ch.shortTitle} • ${ch.types.length} dạng bài</span>
          <span class="cc-stat">${done} / ${probs.length} bài</span>
        </div>
        <h3>${ch.title}</h3>
        <div class="cc-types">${ch.types.map((t) => `• ${t.title} (${t.problems.length})`).join("<br/>")}</div>
        <div class="cc-bar"><div style="width:${pct}%"></div></div>`;
      card.onclick = () => { listPage = 1; navigate(`calc/${ch.id}/${ch.types[0].id}`); };
      grid.appendChild(card);
    }
    const listContent = document.getElementById("listContent");
    listContent.innerHTML = "";
    listContent.appendChild(grid);
  }

  function renderCalcChapterDetail(chId, typeId) {
    setActiveNavTab("calc");
    showOnly(viewList);
    const ch = DATA.calc.find((c) => c.id === chId) || DATA.calc[0];
    const tp = ch.types.find((t) => t.id === typeId) || ch.types[0];
    const items = tp.problems.map((p) => itemByKey.get(`calc/${p.id}`));
    const doneCnt = items.filter((x) => doneSet.has(x.key)).length;

    document.getElementById("listBackBtn").textContent = "← Chọn chương khác";
    document.getElementById("listBackBtn").onclick = () => navigate("calc");
    document.getElementById("listBreadcrumb").innerHTML = formatBreadcrumb(["Trang chủ", "Tính toán", ch.shortTitle, tp.title]);
    document.getElementById("listTitle").textContent = ch.title;
    document.getElementById("listSubtitle").textContent = `Nguồn: ${ch.source} • Chọn Dạng bài bên dưới, sau đó bấm vào từng bài để mở trang đọc & lật trang bài giải.`;
    document.getElementById("listProgressChip").textContent = `Dạng này: ${doneCnt} / ${items.length} bài`;

    const subTabs = document.getElementById("listSubTabs");
    subTabs.classList.remove("hidden");
    subTabs.innerHTML = "";
    for (const t of ch.types) {
      const b = document.createElement("button");
      b.className = "sub-tab-btn" + (t.id === tp.id ? " active" : "");
      b.textContent = `${t.title} (${t.problems.length})`;
      b.onclick = () => { listPage = 1; navigate(`calc/${ch.id}/${t.id}`); };
      subTabs.appendChild(b);
    }

    renderPaginatedItems(items, `calc/${ch.id}/${tp.id}`);
  }

  function renderExamList() {
    setActiveNavTab("exams");
    showOnly(viewList);
    const items = flatBySection.exams;
    const doneCnt = items.filter((x) => doneSet.has(x.key)).length;

    document.getElementById("listBackBtn").textContent = "← Trang chủ";
    document.getElementById("listBackBtn").onclick = () => navigate("home");
    document.getElementById("listBreadcrumb").innerHTML = formatBreadcrumb(["Trang chủ", "Khu 3: Giải đề thi thật"]);
    document.getElementById("listTitle").textContent = "Khu 3: Giải đề thi thật PTIT (2018–2024)";
    document.getElementById("listSubtitle").textContent = "Trọn bộ 11 đề thi kết thúc học phần — bấm vào từng đề để lật trang Đề gốc, Bản rõ nét và Bài giải chi tiết.";
    document.getElementById("listProgressChip").textContent = `Đã ôn ${doneCnt} / ${items.length} đề`;

    document.getElementById("listSubTabs").classList.add("hidden");
    renderPaginatedItems(items, "exams");
  }

  // ==================== VIEW 3: PAGINATED SINGLE-ITEM READER ====================
  function buildSlidesForItem(it) {
    const slides = [];
    it.de.forEach((src, i) => {
      slides.push({
        kind: "de",
        label: it.section === "theory" ? "Câu hỏi" : (it.section === "exams" ? "Đề rõ nét" : "Đề bài"),
        src,
        caption: `${it.title} — Đề bài`,
      });
    });
    if (it.scans && it.scans.length) {
      it.scans.forEach((src, i) => {
        slides.push({
          kind: "scan",
          label: it.scans.length > 1 ? `Đề gốc (${i + 1})` : "Ảnh đề gốc",
          src,
          caption: `${it.title} — Ảnh đề thi gốc${it.scans.length > 1 ? ` (Mặt ${i + 1})` : ""}`,
        });
      });
    }
    it.giai.forEach((src, i) => {
      const lbl = it.section === "theory"
        ? "Đáp án cốt lõi"
        : (it.giai.length > 1 ? `Giải • Trang ${i + 1}` : "Bài giải chi tiết");
      slides.push({
        kind: "giai",
        label: lbl,
        src,
        caption: `${it.title} — ${lbl}`,
      });
    });
    return slides;
  }

  function renderReader(key, slideIndex = 0) {
    const it = itemByKey.get(key);
    if (!it) { navigate("home", false); return; }

    activeItem = it;
    activeSlides = buildSlidesForItem(it);
    activeSlideIdx = Math.max(0, Math.min(slideIndex, activeSlides.length - 1));
    viewAllSlides = false;

    setActiveNavTab(it.section);
    showOnly(viewReader);

    document.getElementById("readerBackBtn").onclick = () => navigate(it.backRoute);
    document.getElementById("readerBreadcrumb").innerHTML = formatBreadcrumb(it.breadcrumb);
    document.getElementById("readerTitle").textContent = it.title;
    const subEl = document.getElementById("readerSub");
    if (it.subtitle) { subEl.textContent = it.subtitle; subEl.classList.remove("hidden"); }
    else subEl.classList.add("hidden");

    const doneBtn = document.getElementById("markDoneBtn");
    const syncDone = () => {
      const isDone = doneSet.has(it.key);
      doneBtn.classList.toggle("done", isDone);
      doneBtn.querySelector(".btn-lbl").textContent = isDone ? "Đã ôn xong" : "Đánh dấu đã ôn";
    };
    syncDone();
    doneBtn.onclick = () => {
      if (doneSet.has(it.key)) doneSet.delete(it.key);
      else doneSet.add(it.key);
      localStorage.setItem(STORAGE_DONE, JSON.stringify([...doneSet]));
      syncDone();
    };

    document.getElementById("copyLinkBtn").onclick = async () => {
      const url = `${location.origin}${location.pathname}#view/${encodeURIComponent(it.key)}`;
      try { await navigator.clipboard.writeText(url); showToast("Đã sao chép liên kết bài học!"); }
      catch { showToast("Đã sẵn sàng chia sẻ từ thanh địa chỉ!"); }
    };

    // Prev / Next item within same section
    const secList = flatBySection[it.section];
    const pos = secList.findIndex((x) => x.key === it.key);
    const prevIt = pos > 0 ? secList[pos - 1] : null;
    const nextIt = pos < secList.length - 1 ? secList[pos + 1] : null;
    const prevBtn = document.getElementById("prevItemBtn");
    const nextBtn = document.getElementById("nextItemBtn");
    prevBtn.disabled = !prevIt;
    nextBtn.disabled = !nextIt;
    document.getElementById("prevItemTitle").textContent = prevIt ? prevIt.title : "Đầu danh sách";
    document.getElementById("nextItemTitle").textContent = nextIt ? nextIt.title : "Cuối danh sách";
    prevBtn.onclick = prevIt ? () => navigate(`view/${prevIt.key}`) : null;
    nextBtn.onclick = nextIt ? () => navigate(`view/${nextIt.key}`) : null;

    renderActiveSlideUI();
  }

  function renderActiveSlideUI() {
    const slideTabs = document.getElementById("slideTabs");
    const viewAllBtn = document.getElementById("viewAllToggle");
    const singleStage = document.getElementById("singleSlideStage");
    const allStage = document.getElementById("allSlidesStage");

    slideTabs.innerHTML = "";
    activeSlides.forEach((sl, idx) => {
      const b = document.createElement("button");
      b.className = `slide-tab is-${sl.kind}` + (!viewAllSlides && idx === activeSlideIdx ? " active" : "");
      b.textContent = sl.label;
      b.onclick = () => {
        viewAllSlides = false;
        activeSlideIdx = idx;
        renderActiveSlideUI();
      };
      slideTabs.appendChild(b);
    });

    viewAllBtn.classList.toggle("active", viewAllSlides);
    viewAllBtn.textContent = viewAllSlides ? "Quay về xem từng trang" : `Xem gộp ${activeSlides.length} trang`;
    viewAllBtn.onclick = () => {
      viewAllSlides = !viewAllSlides;
      renderActiveSlideUI();
    };

    if (!viewAllSlides) {
      singleStage.classList.remove("hidden");
      allStage.classList.add("hidden");

      const sl = activeSlides[activeSlideIdx];
      const img = document.getElementById("slideImg");
      img.src = sl.src;
      img.alt = sl.caption;
      // Preload adjacent slide for instant page flips
      if (activeSlideIdx + 1 < activeSlides.length) {
        const pre = new Image();
        pre.src = activeSlides[activeSlideIdx + 1].src;
      }
      document.getElementById("slideFrame").onclick = () => openLightbox(activeSlides, activeSlideIdx);
      document.getElementById("slideLabel").textContent = sl.label;
      document.getElementById("slidePos").textContent = `Trang ${activeSlideIdx + 1} / ${activeSlides.length}`;

      const sp = document.getElementById("slidePrevBtn");
      const sn = document.getElementById("slideNextBtn");
      sp.disabled = activeSlideIdx === 0;
      sn.disabled = activeSlideIdx === activeSlides.length - 1;
      sp.onclick = () => { if (activeSlideIdx > 0) { activeSlideIdx--; renderActiveSlideUI(); window.scrollTo({ top: 0, behavior: "smooth" }); } };
      sn.onclick = () => { if (activeSlideIdx < activeSlides.length - 1) { activeSlideIdx++; renderActiveSlideUI(); window.scrollTo({ top: 0, behavior: "smooth" }); } };
    } else {
      singleStage.classList.add("hidden");
      allStage.classList.remove("hidden");
      allStage.innerHTML = "";
      activeSlides.forEach((sl, idx) => {
        const box = document.createElement("div");
        const cap = document.createElement("div");
        cap.className = "all-slide-caption";
        cap.textContent = `${idx + 1}/${activeSlides.length} • ${sl.label}`;
        const frame = document.createElement("div");
        frame.className = "img-frame";
        const img = document.createElement("img");
        img.src = sl.src;
        img.alt = sl.caption;
        img.loading = idx === 0 ? "eager" : "lazy";
        const hint = document.createElement("span");
        hint.className = "zoom-hint";
        hint.textContent = "🔍 Nhấn để phóng to";
        frame.append(img, hint);
        frame.onclick = () => openLightbox(activeSlides, idx);
        box.append(cap, frame);
        allStage.appendChild(box);
      });
    }
  }

  // ==================== LIGHTBOX ====================
  const lightbox = document.getElementById("lightbox");
  const lbImg = document.getElementById("lbImg");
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

  // ==================== ROUTER ====================
  function route() {
    const raw = decodeURIComponent(location.hash.replace(/^#/, "")).trim();
    if (!raw || raw === "home") {
      renderHome();
      return;
    }
    // Support both #view/calc/6.T1 and legacy #calc/6.T1 direct links!
    if (raw.startsWith("view/")) {
      const key = raw.slice(5);
      renderReader(key, 0);
      return;
    }
    if (itemByKey.has(raw)) {
      renderReader(raw, 0);
      return;
    }
    const parts = raw.split("/");
    if (parts[0] === "theory") {
      renderTheoryList(parts[1] || DATA.theory[0].id);
      return;
    }
    if (parts[0] === "calc") {
      if (parts.length === 1) renderCalcChapters();
      else renderCalcChapterDetail(parts[1], parts[2]);
      return;
    }
    if (parts[0] === "exams") {
      renderExamList();
      return;
    }
    renderHome();
  }

  // ==================== GLOBAL EVENTS ====================
  tabBtns.forEach((b) => {
    b.onclick = () => { listPage = 1; navigate(b.dataset.route); };
  });
  document.querySelectorAll(".zone-tile").forEach((b) => {
    b.onclick = () => { listPage = 1; navigate(b.dataset.go); };
  });
  document.getElementById("brandHome").onclick = (e) => {
    e.preventDefault();
    navigate("home");
  };
  themeBtn.onclick = () => {
    const isDark = document.body.classList.toggle("dark");
    themeBtn.textContent = isDark ? "☀️" : "🌙";
    localStorage.setItem(STORAGE_THEME, isDark ? "dark" : "light");
  };

  // Search
  function runSearch(q) {
    const clean = q.trim().toLowerCase();
    if (!clean) { searchResults.classList.add("hidden"); return; }
    const tokens = clean.split(/\s+/);
    const hits = allItems.filter((it) => tokens.every((t) => it.keywords.includes(t))).slice(0, 14);
    searchResults.innerHTML = "";
    if (!hits.length) {
      searchResults.innerHTML = `<div class="search-empty">Không tìm thấy “${q}”</div>`;
    } else {
      for (const h of hits) {
        const b = document.createElement("button");
        b.className = "search-item";
        const tag = h.section === "theory" ? "Lý thuyết" : (h.section === "calc" ? "Bài tập tính toán" : "Giải đề thi");
        b.innerHTML = `<small>${tag} • ${h.breadcrumb.slice(2, -1).join(" › ") || h.id}</small><span>${h.title}</span>`;
        b.onclick = () => {
          searchResults.classList.add("hidden");
          searchInput.value = "";
          navigate(`view/${h.key}`);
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
    } else if (!viewReader.classList.contains("hidden") && !viewAllSlides) {
      if (e.key === "ArrowLeft" && activeSlideIdx > 0) { activeSlideIdx--; renderActiveSlideUI(); window.scrollTo({ top: 0, behavior: "smooth" }); }
      else if (e.key === "ArrowRight" && activeSlideIdx < activeSlides.length - 1) { activeSlideIdx++; renderActiveSlideUI(); window.scrollTo({ top: 0, behavior: "smooth" }); }
    }
  });

  window.addEventListener("hashchange", route);
  route();
})();
