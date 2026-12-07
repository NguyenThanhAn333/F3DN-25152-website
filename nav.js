const siteHeader = document.getElementById("siteHeader");
const menuToggle = document.getElementById("menuToggle");
const siteNav = document.getElementById("siteNav");
const navLinks = Array.from(siteNav.querySelectorAll("a"));
const sections = Array.from(document.querySelectorAll("main section[id]"));
const langButtons = Array.from(document.querySelectorAll(".lang-toggle button[data-lang]"));

const NAV_KEY_MAP = {
  "nav.home": "home",
  "nav.about": "about",
  "nav.achievements": "achievements",
  "nav.contact": "contact",
  "nav.faq": "faq",
  "nav.community": "community",
  "nav.games": "games",
  "home.subtitle": "homeSubtitle"
};

let copyToastEl = null;
let copyToastTimer = null;

const showCopyToast = (message, anchorEl) => {
  if (!message) {
    return;
  }
  if (!copyToastEl) {
    copyToastEl = document.createElement("span");
    copyToastEl.className = "copy-toast";
    copyToastEl.setAttribute("role", "status");
    copyToastEl.setAttribute("aria-live", "polite");
  }
  const container = anchorEl?.parentElement || document.body;
  if (copyToastEl.parentElement !== container) {
    container.appendChild(copyToastEl);
  }
  copyToastEl.textContent = message;
  // Trigger smooth fade-in next to the clicked email
  requestAnimationFrame(() => {
    copyToastEl.classList.add("show");
  });
  clearTimeout(copyToastTimer);
  copyToastTimer = setTimeout(() => {
    copyToastEl.classList.remove("show");
  }, 3000);
};

const copyTextToClipboard = async (text) => {
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to execCommand fallback
    }
  }
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);
  textarea.select();
  let copied = false;
  try {
    copied = document.execCommand("copy");
  } catch {
    copied = false;
  }
  textarea.remove();
  return copied;
};

const renderParagraphs = (container, rawText) => {
  const paragraphs = String(rawText || "")
    .trim()
    .split(/\r?\n\s*\r?\n/)
    .map((p) => p.trim())
    .filter(Boolean);

  container.innerHTML = "";
  paragraphs.forEach((text) => {
    const p = document.createElement("p");
    p.textContent = text;
    container.appendChild(p);
  });
};

const normalizeMembersData = (membersData) => {
  const membersById = new Map();
  if (!Array.isArray(membersData)) {
    return membersById;
  }

  membersData.forEach((entry) => {
    if (!entry || typeof entry !== "object") {
      return;
    }
    const id = Number(entry.id);
    if (!Number.isInteger(id) || id < 1 || id > 15) {
      return;
    }
    const name = typeof entry.name === "string" ? entry.name.trim() : "";
    const role = typeof entry.role === "string" ? entry.role.trim() : "";
    if (!name || !role) {
      return;
    }
    membersById.set(id, { id, name, role });
  });

  return membersById;
};

const createMemberCard = ({ id, name, role }, onMissingData) => {
  const card = document.createElement("article");
  card.className = "member-card";
  card.dataset.memberId = String(id);

  const avatar = document.createElement("div");
  avatar.className = "member-avatar";

  const img = document.createElement("img");
  img.src = `./Images/Web%20images/About%20us%20-%20Team%20members/${id}.png`;
  img.alt = `${name} - ${role}`;
  img.loading = "lazy";
  img.addEventListener("error", () => {
    card.remove();
    if (onMissingData) {
      onMissingData();
    }
  });
  avatar.appendChild(img);

  const info = document.createElement("div");
  info.className = "member-info";

  const nameEl = document.createElement("p");
  nameEl.className = "member-name";
  nameEl.textContent = name;

  const roleEl = document.createElement("p");
  roleEl.className = "member-role";
  roleEl.textContent = role;

  info.appendChild(nameEl);
  info.appendChild(roleEl);
  card.appendChild(avatar);
  card.appendChild(info);
  return card;
};

const renderMembersBoard = (boardEl, membersData) => {
  const leadersContainer = boardEl.querySelector("#teamLeaders");
  const membersContainer = boardEl.querySelector("#teamMembers");
  if (!leadersContainer || !membersContainer) {
    return;
  }

  const syncLayerVisibility = () => {
    leadersContainer.style.display = leadersContainer.children.length > 0 ? "" : "none";
    membersContainer.style.display = membersContainer.children.length > 0 ? "" : "none";
  };

  const membersById = normalizeMembersData(membersData);
  leadersContainer.innerHTML = "";
  membersContainer.innerHTML = "";

  for (let id = 1; id <= 3; id++) {
    const member = membersById.get(id);
    if (member) {
      leadersContainer.appendChild(createMemberCard(member, syncLayerVisibility));
    }
  }

  for (let id = 4; id <= 15; id++) {
    const member = membersById.get(id);
    if (member) {
      membersContainer.appendChild(createMemberCard(member, syncLayerVisibility));
    }
  }

  syncLayerVisibility();
};

const renderContactSection = (sectionEl, contactData) => {
  if (!contactData || typeof contactData !== "object") {
    return;
  }

  sectionEl.querySelectorAll("[data-contact-field]").forEach((el) => {
    const field = el.getAttribute("data-contact-field");
    const value = typeof contactData[field] === "string" ? contactData[field].trim() : "";
    el.textContent = value;
    if (field === "email" && el.tagName === "A") {
      el.href = value ? `mailto:${value}` : "#contact";
      el.dataset.copyValue = value;
      el.dataset.copyNotice =
        typeof contactData.emailCopiedNotice === "string"
          ? contactData.emailCopiedNotice.trim()
          : "";
      if (copyToastEl && copyToastEl.parentElement === el.parentElement && el.dataset.copyNotice) {
        copyToastEl.textContent = el.dataset.copyNotice;
      }
      if (!el.dataset.copyBound) {
        el.dataset.copyBound = "true";
        el.addEventListener("click", async (event) => {
          event.preventDefault();
          const emailValue = el.dataset.copyValue || "";
          if (!emailValue) {
            return;
          }
          await copyTextToClipboard(emailValue);
          showCopyToast(el.dataset.copyNotice || "Email address copied", el);
        });
      }
    }
    if (field === "address" && el.tagName === "A") {
      const mapUrl = typeof contactData.addressUrl === "string" ? contactData.addressUrl.trim() : "";
      if (mapUrl) {
        el.href = mapUrl;
      } else {
        el.removeAttribute("href");
      }
    }
  });

  sectionEl.querySelectorAll("[data-social]").forEach((linkEl) => {
    const key = linkEl.getAttribute("data-social");
    const url = typeof contactData[key] === "string" ? contactData[key].trim() : "";
    if (url) {
      linkEl.href = url;
      linkEl.style.display = "";
    } else {
      linkEl.removeAttribute("href");
      linkEl.style.display = "none";
    }
  });
};

const shuffleList = (items) => {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
};

const createBalancedRandomPicker = (pool) => {
  let bag = shuffleList(pool);
  let lastPicked = null;

  return () => {
    if (pool.length === 0) {
      return null;
    }
    if (bag.length === 0) {
      bag = shuffleList(pool);
      if (pool.length > 1 && bag[0] === lastPicked) {
        [bag[0], bag[bag.length - 1]] = [bag[bag.length - 1], bag[0]];
      }
    }
    const next = bag.shift();
    lastPicked = next;
    return next;
  };
};

const ACHIEVEMENTS_IMAGE_DIR = "./Images/Web%20images/Our%20achievements";

const achievementsState = {
  mode: "picker", // "picker" | "picked" | "list" | "list-images" | "list-detail"
  categoryId: null,
  imageIndex: 0,
  pickedFile: null,
  pickedCategoryId: null,
  data: null,
  sectionEl: null
};

const isAchievementsListModeActive = () =>
  achievementsState.mode === "list" ||
  achievementsState.mode === "list-images" ||
  achievementsState.mode === "list-detail";

const alignAchievementsToTop = () => {
  if (achievementsState.sectionEl) {
    achievementsState.sectionEl.scrollIntoView({ behavior: "smooth", block: "start" });
  }
};

const getAchievementImageUrl = (fileName) =>
  `${ACHIEVEMENTS_IMAGE_DIR}/${encodeURIComponent(fileName)}`;

const findCategoryById = (categories, id) =>
  categories.find((cat) => cat.id === id) || categories[0] || null;

const getUniqueAchievementPool = (categories) => {
  const seen = new Set();
  const pool = [];
  categories.forEach((cat) => {
    (cat.images || []).forEach((imgObj) => {
      if (!imgObj || !imgObj.file || seen.has(imgObj.file)) {
        return;
      }
      seen.add(imgObj.file);
      pool.push({
        file: imgObj.file,
        categoryId: cat.id
      });
    });
  });
  return pool;
};

const syncAchievementsView = () => {
  const { sectionEl, data, mode } = achievementsState;
  if (!sectionEl || !data) {
    return;
  }

  const categories = Array.isArray(data.categories) ? data.categories : [];
  const pickerView = sectionEl.querySelector("#achievementsPickerView");
  const pickedView = sectionEl.querySelector("#achievementsPickedView");
  const listView = sectionEl.querySelector("#achievementsListView");
  const workspaceView = sectionEl.querySelector("#achievementsWorkspaceView");
  const collageGrid = sectionEl.querySelector("#achievementsCollageGrid");
  const detailPanel = sectionEl.querySelector("#achievementsDetailPanel");

  if (pickerView) pickerView.hidden = mode !== "picker";
  if (pickedView) pickedView.hidden = mode !== "picked";
  if (listView) listView.hidden = mode !== "list";
  if (workspaceView) workspaceView.hidden = mode !== "list-images" && mode !== "list-detail";

  const isListOverlayOpen = isAchievementsListModeActive();
  document.body.style.overflow = isListOverlayOpen ? "hidden" : "";
  if (isListOverlayOpen) {
    setActiveNav("achievements");
  }

  if (mode === "picked") {
    const pickedImg = sectionEl.querySelector("#achievementsPickedImg");
    const pickedDesc = sectionEl.querySelector("#achievementsPickedDesc");
    const pickedCatLink = sectionEl.querySelector("#achievementsPickedCatLink");
    const cat = findCategoryById(categories, achievementsState.pickedCategoryId);
    const imgEntry =
      cat?.images?.find((item) => item.file === achievementsState.pickedFile) ||
      cat?.images?.[0] ||
      null;

    if (pickedImg && imgEntry) {
      pickedImg.src = getAchievementImageUrl(imgEntry.file);
      pickedImg.alt = imgEntry.description || "Achievement photo";
    }
    if (pickedDesc) {
      pickedDesc.textContent = imgEntry?.description || "Description";
    }
    if (pickedCatLink && cat) {
      pickedCatLink.textContent = `[${cat.name}]`;
    }
  }

  if (mode === "list") {
    const listMenu = sectionEl.querySelector("#achievementsListMenu");
    if (listMenu) {
      listMenu.innerHTML = "";

      const randomBtn = document.createElement("button");
      randomBtn.type = "button";
      randomBtn.className = "achievements-list-item is-random";
      randomBtn.textContent = data.randomSelectionLabel || "Random image selection";
      randomBtn.addEventListener("click", () => {
        achievementsState.mode = "picker";
        syncAchievementsView();
        alignAchievementsToTop();
      });
      listMenu.appendChild(randomBtn);

      categories.forEach((cat) => {
        const catBtn = document.createElement("button");
        catBtn.type = "button";
        catBtn.className = "achievements-list-item";
        catBtn.textContent = cat.name;
        catBtn.addEventListener("click", () => {
          achievementsState.categoryId = cat.id;
          achievementsState.mode = "list-images";
          syncAchievementsView();
        });
        listMenu.appendChild(catBtn);
      });
    }
  }

  if (mode === "list-images" || mode === "list-detail") {
    const activeCat = findCategoryById(categories, achievementsState.categoryId);
    if (activeCat) {
      achievementsState.categoryId = activeCat.id;
    }

    const sidebar = sectionEl.querySelector("#achievementsSidebar");
    if (sidebar) {
      sidebar.innerHTML = "";

      const randomBtn = document.createElement("button");
      randomBtn.type = "button";
      randomBtn.className = "achievements-sidebar-item is-random";
      randomBtn.textContent = data.randomSelectionLabel || "Random image selection";
      randomBtn.addEventListener("click", () => {
        achievementsState.mode = "picker";
        syncAchievementsView();
        alignAchievementsToTop();
      });
      sidebar.appendChild(randomBtn);

      categories.forEach((cat) => {
        const isCurrent = activeCat && cat.id === activeCat.id;
        const catBtn = document.createElement("button");
        catBtn.type = "button";
        catBtn.className = "achievements-sidebar-item";
        catBtn.textContent = isCurrent ? `> ${cat.name}` : cat.name;
        catBtn.addEventListener("click", () => {
          achievementsState.categoryId = cat.id;
          achievementsState.mode = "list-images";
          syncAchievementsView();
        });
        sidebar.appendChild(catBtn);
      });
    }

    const catImages = Array.isArray(activeCat?.images) ? activeCat.images : [];
    if (collageGrid) collageGrid.hidden = mode !== "list-images";
    if (detailPanel) detailPanel.hidden = mode !== "list-detail";

    if (mode === "list-images" && collageGrid) {
      collageGrid.innerHTML = "";
      catImages.forEach((imgEntry, index) => {
        const cardBtn = document.createElement("button");
        cardBtn.type = "button";
        cardBtn.className = "collage-card";
        cardBtn.setAttribute("aria-label", imgEntry.description || "Achievement photo");

        const img = document.createElement("img");
        img.src = getAchievementImageUrl(imgEntry.file);
        img.alt = imgEntry.description || "Achievement photo";
        img.loading = "lazy";

        cardBtn.appendChild(img);
        cardBtn.addEventListener("click", () => {
          achievementsState.imageIndex = index;
          achievementsState.mode = "list-detail";
          syncAchievementsView();
        });
        collageGrid.appendChild(cardBtn);
      });
    }

    if (mode === "list-detail" && catImages.length > 0) {
      const safeIndex =
        ((achievementsState.imageIndex % catImages.length) + catImages.length) % catImages.length;
      achievementsState.imageIndex = safeIndex;
      const currentImg = catImages[safeIndex];

      const detailImg = sectionEl.querySelector("#achievementsDetailImg");
      const detailDesc = sectionEl.querySelector("#achievementsDetailDesc");
      const detailSubDesc = sectionEl.querySelector("#achievementsDetailSubDesc");
      if (detailImg) {
        detailImg.src = getAchievementImageUrl(currentImg.file);
        detailImg.alt = currentImg.description || "Achievement photo";
      }
      if (detailDesc) {
        detailDesc.textContent = currentImg.description || "Description";
      }
      if (detailSubDesc) {
        const subText = typeof currentImg.subDescription === "string" ? currentImg.subDescription.trim() : "";
        detailSubDesc.textContent = subText;
        detailSubDesc.hidden = !subText;
      }
    }
  }

  if (typeof syncHeaderVisibility === "function") {
    syncHeaderVisibility();
  }
};

const renderAchievementsSection = (sectionEl, data) => {
  if (!data || typeof data !== "object") {
    return;
  }

  achievementsState.sectionEl = sectionEl;
  achievementsState.data = data;

  sectionEl.querySelectorAll("[data-achievements-field]").forEach((el) => {
    const field = el.getAttribute("data-achievements-field");
    if (typeof data[field] === "string") {
      el.textContent = data[field];
    }
  });

  const hereLink = sectionEl.querySelector("#achievementsHereLink");
  if (hereLink && !hereLink.dataset.bound) {
    hereLink.dataset.bound = "true";
    hereLink.addEventListener("click", (event) => {
      event.preventDefault();
      alignAchievementsToTop();
      achievementsState.mode = "list";
      syncAchievementsView();
    });
  }

  const pickedCatLink = sectionEl.querySelector("#achievementsPickedCatLink");
  if (pickedCatLink && !pickedCatLink.dataset.bound) {
    pickedCatLink.dataset.bound = "true";
    pickedCatLink.addEventListener("click", () => {
      alignAchievementsToTop();
      achievementsState.categoryId = achievementsState.pickedCategoryId;
      achievementsState.mode = "list-images";
      syncAchievementsView();
    });
  }

  const pickedBackLink = sectionEl.querySelector("#achievementsPickedBackLink");
  if (pickedBackLink && !pickedBackLink.dataset.bound) {
    pickedBackLink.dataset.bound = "true";
    pickedBackLink.addEventListener("click", () => {
      achievementsState.mode = "picker";
      syncAchievementsView();
      alignAchievementsToTop();
    });
  }

  const prevBtn = sectionEl.querySelector("#achievementsPrevBtn");
  if (prevBtn && !prevBtn.dataset.bound) {
    prevBtn.dataset.bound = "true";
    prevBtn.addEventListener("click", () => {
      achievementsState.imageIndex -= 1;
      syncAchievementsView();
    });
  }

  const nextBtn = sectionEl.querySelector("#achievementsNextBtn");
  if (nextBtn && !nextBtn.dataset.bound) {
    nextBtn.dataset.bound = "true";
    nextBtn.addEventListener("click", () => {
      achievementsState.imageIndex += 1;
      syncAchievementsView();
    });
  }

  const marqueeEl = sectionEl.querySelector("#achievementsMarquee");
  const categories = Array.isArray(data.categories) ? data.categories : [];
  if (marqueeEl && marqueeEl.dataset.initialized !== "true") {
    const pool = getUniqueAchievementPool(categories);
    if (pool.length > 0) {
      marqueeEl.dataset.initialized = "true";
      marqueeEl.innerHTML = "";

      const nextEntry = createBalancedRandomPicker(pool);
      const rowConfigs = [
        { dir: "dir-left", duration: "32s", count: 6 },
        { dir: "dir-right", duration: "36s", count: 6 },
        { dir: "dir-left", duration: "34s", count: 6 }
      ];

      rowConfigs.forEach(({ dir, duration, count }) => {
        const rowEl = document.createElement("div");
        rowEl.className = `pick-row ${dir}`;

        const trackEl = document.createElement("div");
        trackEl.className = "pick-track";
        trackEl.style.setProperty("--marquee-duration", duration);

        const rowEntries = Array.from({ length: count }, () => nextEntry()).filter(Boolean);
        const loopedEntries = [...rowEntries, ...rowEntries];

        loopedEntries.forEach((entry) => {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "pick-card";
          btn.setAttribute("aria-label", "Pick achievement photo");

          const img = document.createElement("img");
          img.src = getAchievementImageUrl(entry.file);
          img.alt = "Achievement photo";
          img.loading = "lazy";

          btn.appendChild(img);
          btn.addEventListener("click", () => {
            achievementsState.pickedFile = entry.file;
            achievementsState.pickedCategoryId = entry.categoryId;
            achievementsState.mode = "picked";
            syncAchievementsView();
            alignAchievementsToTop();
          });
          trackEl.appendChild(btn);
        });

        rowEl.appendChild(trackEl);
        marqueeEl.appendChild(rowEl);
      });
    }
  }

  syncAchievementsView();
};

const loadLanguageContent = (lang) => {
  const langData = window.F3DN_LANG?.[lang] || {};

  document.querySelectorAll("[data-text-key]").forEach((el) => {
    const key = el.getAttribute("data-text-key");
    renderParagraphs(el, langData[key] || "");
  });

  document.querySelectorAll("[data-members-key]").forEach((boardEl) => {
    const key = boardEl.getAttribute("data-members-key");
    renderMembersBoard(boardEl, langData[key] || []);
  });

  document.querySelectorAll("[data-achievements-key]").forEach((sectionEl) => {
    const key = sectionEl.getAttribute("data-achievements-key");
    renderAchievementsSection(sectionEl, langData[key] || {});
  });

  document.querySelectorAll("[data-contact-key]").forEach((sectionEl) => {
    const key = sectionEl.getAttribute("data-contact-key");
    renderContactSection(sectionEl, langData[key] || {});
  });
};

const applyLanguage = (lang) => {
  const safeLang = lang === "English" ? "English" : "Vietnamese";
  localStorage.setItem("f3dn_lang", safeLang);
  document.documentElement.lang = safeLang === "English" ? "en" : "vi";

  langButtons.forEach((btn) => {
    const isActive = btn.getAttribute("data-lang") === safeLang;
    btn.classList.toggle("active", isActive);
    btn.setAttribute("aria-pressed", String(isActive));
  });

  const navDict = window.F3DN_LANG?.[safeLang]?.["Navigation bar"] || {};
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const key = el.getAttribute("data-i18n");
    const mappedKey = NAV_KEY_MAP[key] || key;
    if (typeof navDict[mappedKey] === "string") {
      el.textContent = navDict[mappedKey];
    }
  });

  loadLanguageContent(safeLang);
};

langButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    applyLanguage(btn.getAttribute("data-lang"));
  });
});

menuToggle.addEventListener("click", () => {
  const isOpen = siteNav.classList.toggle("open");
  menuToggle.setAttribute("aria-expanded", String(isOpen));
});

let lockedTargetId = null;
let scrollEndTimer = null;

const setActiveNav = (id) => {
  navLinks.forEach((link) => {
    link.classList.toggle("active", link.getAttribute("href") === `#${id}`);
  });
};

navLinks.forEach((link) => {
  link.addEventListener("click", () => {
    const href = link.getAttribute("href");
    if (isAchievementsListModeActive() && href && href.startsWith("#")) {
      achievementsState.mode = "picker";
      syncAchievementsView();
    }
    if (sections.length > 0 && href && href.startsWith("#")) {
      lockedTargetId = href.slice(1);
      setActiveNav(lockedTargetId);
      clearTimeout(scrollEndTimer);
      scrollEndTimer = setTimeout(() => {
        lockedTargetId = null;
      }, 1000);
    }

    siteNav.classList.remove("open");
    menuToggle.setAttribute("aria-expanded", "false");
  });
});

const unlockScrollTarget = () => {
  lockedTargetId = null;
  clearTimeout(scrollEndTimer);
};

window.addEventListener("wheel", unlockScrollTarget, { passive: true });
window.addEventListener("touchstart", unlockScrollTarget, { passive: true });

let isHoveringTop = false;

function syncHeaderVisibility() {
  if (!siteHeader) {
    return;
  }
  const currentScrollY = Math.max(window.scrollY, 0);
  if (
    currentScrollY <= 10 ||
    isHoveringTop ||
    siteNav.classList.contains("open") ||
    isAchievementsListModeActive()
  ) {
    siteHeader.classList.remove("hidden");
  } else {
    siteHeader.classList.add("hidden");
  }
}

window.addEventListener("mousemove", (event) => {
  if (!siteHeader) {
    return;
  }

  if (event.clientY <= 72) {
    isHoveringTop = true;
    syncHeaderVisibility();
  } else {
    isHoveringTop = false;
    if (event.clientY > 96) {
      syncHeaderVisibility();
    }
  }
}, { passive: true });

const handleScroll = () => {
  const currentScrollY = Math.max(window.scrollY, 0);
  syncHeaderVisibility();

  if (isAchievementsListModeActive()) {
    setActiveNav("achievements");
    return;
  }

  if (sections.length === 0) {
    return;
  }

  if (lockedTargetId) {
    clearTimeout(scrollEndTimer);
    scrollEndTimer = setTimeout(() => {
      lockedTargetId = null;
    }, 120);
    return;
  }

  const scrollPos = currentScrollY + 140;
  let currentId = sections[0].id;
  for (const section of sections) {
    if (scrollPos >= section.offsetTop) {
      currentId = section.id;
    }
  }
  setActiveNav(currentId);
};

const brandLink = document.querySelector("header .brand");
if (brandLink) {
  brandLink.addEventListener("click", () => {
    const href = brandLink.getAttribute("href");
    if (isAchievementsListModeActive() && href && href.startsWith("#")) {
      achievementsState.mode = "picker";
      syncAchievementsView();
    }
  });
}

window.addEventListener("keydown", (event) => {
  if (achievementsState.mode !== "list-detail") {
    return;
  }
  if (event.key === "ArrowLeft") {
    event.preventDefault();
    achievementsState.imageIndex -= 1;
    syncAchievementsView();
  } else if (event.key === "ArrowRight") {
    event.preventDefault();
    achievementsState.imageIndex += 1;
    syncAchievementsView();
  }
});

window.addEventListener("scroll", handleScroll, { passive: true });
applyLanguage(localStorage.getItem("f3dn_lang") || "Vietnamese");
handleScroll();
