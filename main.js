(() => {
  "use strict";

  // Enable progressive reveal styles after JS initializes
  document.documentElement.classList.add("js-motion");

  // Contact email reference
  const CONTACT_EMAIL = "whalerex350@gmail.com";
  const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024;
  const ALLOWED_ATTACHMENT_TYPES = new Set([
    "image/png",
    "image/jpeg",
    "image/jpg",
    "image/webp",
    "image/gif",
    "image/avif",
    "application/pdf",
  ]);

  const header = document.getElementById("site-header");
  const heroSection = document.getElementById("hero");
  const heroSticky = heroSection ? heroSection.querySelector(".hero-sticky") : null;
  const heroScrollLayer = document.getElementById("hero-scroll-layer");
  const heroParallaxLayer = document.getElementById("hero-parallax-layer");
  const cursorGlow = document.getElementById("hero-cursor-glow");
  const bridgeProgress = document.getElementById("bridge-progress");
  const charMasks = Array.from(document.querySelectorAll(".hero-char-mask"));
  const magneticButtons = Array.from(document.querySelectorAll("[data-magnetic]"));
  const revealTargets = Array.from(
    document.querySelectorAll("[data-reveal-group], [data-reveal-divider]")
  );

  const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  const finePointerQuery = window.matchMedia("(hover: hover) and (pointer: fine)");
  const canAnimatePointer = () => !reducedMotionQuery.matches && finePointerQuery.matches;

  /* ========================================================================
     1. SCROLL-TRIGGERED LINE & DIVIDER REVEALS
     ======================================================================== */
  const revealAllImmediately = () => {
    revealTargets.forEach((el) => el.classList.add("is-revealed"));
  };

  let revealObserver = null;
  if (reducedMotionQuery.matches || !("IntersectionObserver" in window)) {
    revealAllImmediately();
  } else {
    revealObserver = new IntersectionObserver(
      (entries, observer) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add("is-revealed");
          observer.unobserve(entry.target);
        });
      },
      {
        threshold: 0.12,
        rootMargin: "0px 0px -6% 0px",
      }
    );

    revealTargets.forEach((target) => revealObserver.observe(target));
  }

  /* ========================================================================
     2. CINEMATIC HERO -> INTRODUCTION SCROLL TRANSITION
     ======================================================================== */
  let scrollRafId = null;

  const updateScrollEffects = () => {
    scrollRafId = null;

    const scrollY = window.scrollY || window.pageYOffset || 0;
    if (header) {
      header.classList.toggle("is-scrolled", scrollY > 24);
    }

    if (!heroSection || !heroScrollLayer) return;

    if (reducedMotionQuery.matches) {
      heroScrollLayer.style.transform = "";
      heroScrollLayer.style.opacity = "";
      if (bridgeProgress) {
        bridgeProgress.style.transform = "scaleX(1)";
      }
      return;
    }

    const heroRect = heroSection.getBoundingClientRect();
    const heroDistance = Math.max(heroSection.offsetHeight - window.innerHeight, 1);
    const rawProgress = Math.min(Math.max(-heroRect.top / heroDistance, 0), 1);
    const eased = rawProgress * rawProgress * (3 - 2 * rawProgress);

    const scale = 1 - eased * 0.24;
    const translateY = eased * 54;
    const opacity = 1 - eased * 0.88;

    heroScrollLayer.style.transform = `translate3d(0, ${translateY.toFixed(2)}px, 0) scale(${scale.toFixed(4)})`;
    heroScrollLayer.style.opacity = opacity.toFixed(3);

    if (bridgeProgress) {
      const bridgeScale = 0.08 + eased * 0.92;
      bridgeProgress.style.transform = `scaleX(${bridgeScale.toFixed(4)})`;
    }
  };

  const onScroll = () => {
    if (scrollRafId !== null) return;
    scrollRafId = window.requestAnimationFrame(updateScrollEffects);
  };

  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll, { passive: true });
  updateScrollEffects();

  /* ========================================================================
     3. HERO POINTER PARALLAX & CURSOR-FOLLOWING TEAL LIGHT
     ======================================================================== */
  let pointerRafId = null;
  let targetGlowX = window.innerWidth * 0.5;
  let targetGlowY = window.innerHeight * 0.45;
  let currentGlowX = targetGlowX;
  let currentGlowY = targetGlowY;

  let targetNormX = 0;
  let targetNormY = 0;
  let currentNormX = 0;
  let currentNormY = 0;

  const renderPointerFrame = () => {
    pointerRafId = null;
    if (!canAnimatePointer()) return;

    const ease = 0.11;
    currentGlowX += (targetGlowX - currentGlowX) * ease;
    currentGlowY += (targetGlowY - currentGlowY) * ease;
    currentNormX += (targetNormX - currentNormX) * ease;
    currentNormY += (targetNormY - currentNormY) * ease;

    if (cursorGlow) {
      cursorGlow.style.transform = `translate3d(${currentGlowX.toFixed(1)}px, ${currentGlowY.toFixed(1)}px, 0)`;
    }

    if (heroParallaxLayer) {
      const moveX = currentNormX * 14;
      const moveY = currentNormY * 9;
      heroParallaxLayer.style.transform = `translate3d(${moveX.toFixed(2)}px, ${moveY.toFixed(2)}px, 0)`;
    }

    charMasks.forEach((mask) => {
      const charEl = mask.firstElementChild;
      const depth = Number(charEl?.dataset.depth || 1);
      const offsetX = currentNormX * 5 * (depth - 0.85);
      const offsetY = currentNormY * 4 * (depth - 0.85);
      mask.style.transform = `translate3d(${offsetX.toFixed(2)}px, ${offsetY.toFixed(2)}px, 0)`;
    });

    const settled =
      Math.abs(targetGlowX - currentGlowX) < 0.15 &&
      Math.abs(targetGlowY - currentGlowY) < 0.15 &&
      Math.abs(targetNormX - currentNormX) < 0.002 &&
      Math.abs(targetNormY - currentNormY) < 0.002;

    if (!settled) {
      pointerRafId = window.requestAnimationFrame(renderPointerFrame);
    }
  };

  const schedulePointerFrame = () => {
    if (pointerRafId !== null || !canAnimatePointer()) return;
    pointerRafId = window.requestAnimationFrame(renderPointerFrame);
  };

  const resetPointerEffects = () => {
    if (cursorGlow) cursorGlow.classList.remove("is-active");
    targetNormX = 0;
    targetNormY = 0;
    if (!canAnimatePointer()) {
      if (heroParallaxLayer) heroParallaxLayer.style.transform = "";
      charMasks.forEach((mask) => {
        mask.style.transform = "";
      });
    } else {
      schedulePointerFrame();
    }
  };

  if (heroSection) {
    heroSection.addEventListener(
      "pointermove",
      (event) => {
        if (!canAnimatePointer() || event.pointerType === "touch") return;

        const rect = (heroSticky || heroSection).getBoundingClientRect();
        targetGlowX = event.clientX - rect.left;
        targetGlowY = event.clientY - rect.top;
        targetNormX = ((event.clientX - rect.left) / Math.max(rect.width, 1) - 0.5) * 2;
        targetNormY = ((event.clientY - rect.top) / Math.max(rect.height, 1) - 0.5) * 2;
        targetNormX = Math.max(-1, Math.min(1, targetNormX));
        targetNormY = Math.max(-1, Math.min(1, targetNormY));

        if (cursorGlow) cursorGlow.classList.add("is-active");
        schedulePointerFrame();
      },
      { passive: true }
    );

    heroSection.addEventListener("pointerleave", resetPointerEffects, { passive: true });
  }

  /* ========================================================================
     4. BUTTON MICRO-INTERACTIONS (MAGNETIC POINTER OFFSET)
     ======================================================================== */
  const attachMagneticBehavior = (button) => {
    if (!button || button.dataset.magneticBound === "true") return;
    button.dataset.magneticBound = "true";

    button.addEventListener(
      "pointermove",
      (event) => {
        if (!canAnimatePointer() || event.pointerType === "touch") return;
        const rect = button.getBoundingClientRect();
        const relX = (event.clientX - (rect.left + rect.width / 2)) / (rect.width / 2);
        const relY = (event.clientY - (rect.top + rect.height / 2)) / (rect.height / 2);
        const maxShift = 5;

        button.style.setProperty("--btn-x", `${(relX * maxShift).toFixed(2)}px`);
        button.style.setProperty("--btn-y", `${(relY * maxShift).toFixed(2)}px`);
      },
      { passive: true }
    );

    const resetButton = () => {
      button.style.setProperty("--btn-x", "0px");
      button.style.setProperty("--btn-y", "0px");
    };

    button.addEventListener("pointerleave", resetButton, { passive: true });
    button.addEventListener("blur", resetButton);
  };

  magneticButtons.forEach(attachMagneticBehavior);

  /* ========================================================================
     5. MULTI-PAGE ROUTING (HISTORY API), ACTIVE NAV & MOBILE MENU
     ======================================================================== */
  const ROUTES = {
    "/": {
      key: "home",
      title: "WHALEREX — Freelance Web Developer & Digital Designer",
      desc: "WHALEREX — Freelance Web Developer & Digital Designer in Tamil Nadu, India. Custom portfolios, business websites, academy platforms, e-commerce stores, and admin dashboards.",
    },
    "/projects": {
      key: "projects",
      title: "Projects — WHALEREX Portfolio",
      desc: "Published websites, custom web platforms, and interactive digital builds by WHALEREX.",
    },
    "/services": {
      key: "services",
      title: "Services — WHALEREX Portfolio",
      desc: "Personal portfolios, business websites, academy & educational sites, e-commerce stores, admin dashboards, and custom web apps.",
    },
    "/pricing": {
      key: "pricing",
      title: "Pricing (INR) — WHALEREX Portfolio",
      desc: "Transparent INR web development packages for business websites, academies, e-commerce stores, and personal portfolios.",
    },
    "/skills": {
      key: "skills",
      title: "Skills & Technologies — WHALEREX Portfolio",
      desc: "Core programming languages, UI/UX design tools, and modern web technologies used by WHALEREX.",
    },
    "/about": {
      key: "about",
      title: "About & Process — WHALEREX Portfolio",
      desc: "About WHALEREX in Tamil Nadu, India — design philosophy, approach, and 5-step delivery process.",
    },
    "/contact": {
      key: "contact",
      title: "Contact — WHALEREX Portfolio",
      desc: "Discuss your website or web application idea via enquiry form, email, GitHub, or WhatsApp.",
    },
  };

  const pageViews = Array.from(document.querySelectorAll("[data-page-view]"));
  const navLinks = Array.from(document.querySelectorAll("[data-nav-section]"));
  const footerNavLinks = Array.from(document.querySelectorAll(".site-footer a[data-route-link]"));
  const metaDescEl = document.querySelector('meta[name="description"]');
  const menuToggle = document.getElementById("menu-toggle");
  const mobileDrawer = document.getElementById("mobile-nav-drawer");
  let currentRouteKey = "home";

  const normalizeRoutePath = (rawPath) => {
    const clean = String(rawPath || "/").split("?")[0].split("#")[0].replace(/\/+$/, "") || "/";
    if (clean.startsWith("/projects/")) return "/projects";
    return ROUTES[clean] ? clean : "/";
  };

  const setActiveNav = (routeKey) => {
    navLinks.forEach((link) => {
      link.classList.toggle("is-active", link.dataset.navSection === routeKey);
    });
    footerNavLinks.forEach((link) => {
      const targetKey = ROUTES[normalizeRoutePath(link.getAttribute("href"))]?.key;
      link.classList.toggle("is-active", targetKey === routeKey);
    });
  };

  const revealVisiblePageTargets = (container) => {
    if (!container) return;
    const targets = Array.from(container.querySelectorAll("[data-reveal-group], [data-reveal-divider]"));
    if (reducedMotionQuery.matches || !revealObserver) {
      targets.forEach((el) => el.classList.add("is-revealed"));
      return;
    }
    targets.forEach((target) => {
      const rect = target.getBoundingClientRect();
      if (rect.top < window.innerHeight * 0.95) {
        target.classList.add("is-revealed");
        revealObserver.unobserve(target);
      } else {
        revealObserver.observe(target);
      }
    });
  };

  const setMobileMenuOpen = (isOpen) => {
    if (!menuToggle || !mobileDrawer) return;
    menuToggle.setAttribute("aria-expanded", String(isOpen));
    menuToggle.setAttribute("aria-label", isOpen ? "Close navigation menu" : "Open navigation menu");
    mobileDrawer.setAttribute("aria-hidden", String(!isOpen));
    mobileDrawer.classList.toggle("is-open", isOpen);
    document.body.classList.toggle("menu-open", isOpen);
  };

  const navigateTo = (targetPath, { replace = false, hash = "" } = {}) => {
    const rawStr = String(targetPath || "/");
    const [pathPart, inlineHash] = rawStr.split("#");
    const canonicalPath = normalizeRoutePath(pathPart || "/");
    const route = ROUTES[canonicalPath] || ROUTES["/"];
    const targetHash = hash || (inlineHash ? `#${inlineHash}` : "");

    currentRouteKey = route.key;
    let activeViewEl = null;

    pageViews.forEach((view) => {
      const isMatch = view.dataset.pageView === route.key;
      view.hidden = !isMatch;
      view.classList.toggle("is-active", isMatch);
      if (isMatch) activeViewEl = view;
    });

    document.title = route.title;
    if (metaDescEl) metaDescEl.setAttribute("content", route.desc);
    setActiveNav(route.key);
    setMobileMenuOpen(false);

    if (!rawStr.startsWith("/projects/")) {
      const urlWithHash = targetHash ? `${canonicalPath}${targetHash}` : canonicalPath;
      if (replace) {
        window.history.replaceState({ routeKey: route.key }, "", urlWithHash);
      } else if (window.location.pathname !== canonicalPath || targetHash) {
        window.history.pushState({ routeKey: route.key }, "", urlWithHash);
      }
    }

    if (targetHash) {
      const anchor = document.querySelector(targetHash);
      if (anchor) {
        anchor.scrollIntoView({ behavior: reducedMotionQuery.matches ? "auto" : "smooth" });
      }
    } else {
      window.scrollTo({ top: 0, behavior: "auto" });
    }

    window.requestAnimationFrame(() => {
      revealVisiblePageTargets(activeViewEl);
      updateScrollEffects();
    });
  };

  document.addEventListener("click", (event) => {
    const routeLink = event.target.closest("a[data-route-link]");
    if (!routeLink) return;
    if (
      event.defaultPrevented ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey ||
      routeLink.target === "_blank"
    ) {
      return;
    }
    const href = routeLink.getAttribute("href");
    if (!href || href.startsWith("http") || href.startsWith("mailto:")) return;
    event.preventDefault();
    navigateTo(href);
  });

  document.querySelector(".footer-top-btn")?.addEventListener("click", (event) => {
    event.preventDefault();
    window.scrollTo({ top: 0, behavior: reducedMotionQuery.matches ? "auto" : "smooth" });
  });

  if (menuToggle && mobileDrawer) {
    menuToggle.addEventListener("click", () => {
      const currentlyOpen = menuToggle.getAttribute("aria-expanded") === "true";
      setMobileMenuOpen(!currentlyOpen);
    });

    window.addEventListener("resize", () => {
      if (window.innerWidth >= 960) {
        setMobileMenuOpen(false);
      }
    });
  }

  window.addEventListener("popstate", () => {
    const pathname = window.location.pathname;
    if (pathname.startsWith("/projects/")) {
      navigateTo("/projects", { replace: true });
      const slug = decodeURIComponent(pathname.replace(/^\/projects\//, "").replace(/\/$/, ""));
      const target = publishedProjects.find((p) => p.slug === slug);
      if (target) openProjectDetailsModal(target, false);
    } else {
      if (projectModal && !projectModal.hidden) {
        projectModal.hidden = true;
        document.body.classList.remove("modal-open");
      }
      navigateTo(pathname, { replace: true, hash: window.location.hash });
    }
  });

  // Render initial route synchronously from window.location.pathname
  navigateTo(window.location.pathname, { replace: true, hash: window.location.hash });

  /* ========================================================================
     6. CONNECTED PUBLIC PROJECTS (DATABASE-BACKED, PUBLISHED ONLY)
     ======================================================================== */
  const projectsRoot = document.getElementById("public-projects-root");
  const homeProjectsPreviewRoot = document.getElementById("home-projects-preview-root");
  const viewMoreProjectsBtn = document.getElementById("view-more-projects-btn");
  const projectModal = document.getElementById("project-modal");
  const modalCategory = document.getElementById("modal-project-category");
  const modalTitle = document.getElementById("modal-project-title");
  const modalThumb = document.getElementById("modal-project-thumb");
  const modalMeta = document.getElementById("modal-project-meta");
  const modalFullDesc = document.getElementById("modal-project-full-desc");
  const modalTechWrap = document.getElementById("modal-tech-wrap");
  const modalTechList = document.getElementById("modal-project-tech");
  const modalGalleryWrap = document.getElementById("modal-gallery-wrap");
  const modalGalleryGrid = document.getElementById("modal-project-gallery");
  const modalLiveLink = document.getElementById("modal-live-link");
  const modalGithubLink = document.getElementById("modal-github-link");
  const modalCloseBtn = document.getElementById("modal-close-btn");

  const INITIAL_VISIBLE_PROJECTS = 2;
  let publishedProjects = [];
  let showAllProjects = false;
  let lastFocusedElement = null;

  const isSafeHttpUrl = (value) => {
    if (!value) return false;
    try {
      const parsed = new URL(value, window.location.origin);
      return parsed.protocol === "http:" || parsed.protocol === "https:";
    } catch {
      return false;
    }
  };

  const escapeHtml = (str) =>
    String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");

  const openProjectDetailsModal = (project, updatePath = true) => {
    if (!project || !projectModal) return;
    lastFocusedElement = document.activeElement;

    if (modalCategory) modalCategory.textContent = project.category;
    if (modalTitle) modalTitle.textContent = project.title;

    if (modalThumb) {
      const mediaWrap = modalThumb.closest(".modal-hero-media");
      if (project.thumbnail_url) {
        modalThumb.src = project.thumbnail_url;
        modalThumb.alt = `${project.title} preview`;
        if (mediaWrap) mediaWrap.hidden = false;
      } else {
        modalThumb.src = "";
        if (mediaWrap) mediaWrap.hidden = true;
      }
    }

    if (modalMeta) {
      const parts = [];
      if (project.is_featured) parts.push("FEATURED PROJECT");
      if (project.completion_date) parts.push(`COMPLETED: ${project.completion_date}`);
      modalMeta.hidden = parts.length === 0;
      modalMeta.textContent = parts.join("  ·  ");
    }

    if (modalFullDesc) {
      modalFullDesc.textContent = project.full_description;
    }

    if (modalTechWrap && modalTechList) {
      const techs = Array.isArray(project.technologies) ? project.technologies.filter(Boolean) : [];
      modalTechWrap.hidden = techs.length === 0;
      modalTechList.innerHTML = techs
        .map((tech) => `<li class="project-tech-pill">${escapeHtml(tech)}</li>`)
        .join("");
    }

    if (modalGalleryWrap && modalGalleryGrid) {
      const gallery = Array.isArray(project.gallery_images)
        ? project.gallery_images.filter(Boolean)
        : [];
      modalGalleryWrap.hidden = gallery.length === 0;
      modalGalleryGrid.innerHTML = gallery
        .map(
          (src, idx) =>
            `<img src="${escapeHtml(src)}" alt="${escapeHtml(project.title)} screenshot ${idx + 1}" loading="lazy" />`
        )
        .join("");
    }

    if (modalLiveLink) {
      if (isSafeHttpUrl(project.live_url)) {
        modalLiveLink.href = project.live_url;
        modalLiveLink.hidden = false;
      } else {
        modalLiveLink.hidden = true;
      }
    }

    if (modalGithubLink) {
      if (isSafeHttpUrl(project.github_url)) {
        modalGithubLink.href = project.github_url;
        modalGithubLink.hidden = false;
      } else {
        modalGithubLink.hidden = true;
      }
    }

    projectModal.hidden = false;
    document.body.classList.add("modal-open");
    if (updatePath && project.slug) {
      window.history.replaceState(null, "", `/projects/${encodeURIComponent(project.slug)}`);
    }
    if (modalCloseBtn) modalCloseBtn.focus();
  };

  const closeProjectModal = () => {
    if (!projectModal || projectModal.hidden) return;
    projectModal.hidden = true;
    document.body.classList.remove("modal-open");
    if (window.location.pathname.startsWith("/projects/")) {
      window.history.replaceState(null, "", "/projects");
    }
    if (lastFocusedElement && typeof lastFocusedElement.focus === "function") {
      lastFocusedElement.focus();
    }
  };

  document.querySelectorAll("[data-close-modal]").forEach((el) => {
    el.addEventListener("click", closeProjectModal);
  });

  if (modalCloseBtn) {
    modalCloseBtn.addEventListener("click", closeProjectModal);
  }

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      closeProjectModal();
      setMobileMenuOpen(false);
    }
  });

  const renderEmptyProjectsState = (container = projectsRoot) => {
    if (!container) return;
    container.innerHTML = `
      <div class="projects-empty-state">
        <span class="empty-indicator" aria-hidden="true"></span>
        <h3 class="empty-headline">NEW PROJECTS ARE ON THE WAY.</h3>
        <p class="empty-subtext">Explore upcoming work and digital experiences.</p>
      </div>
    `;
  };

  const buildProjectCardHtml = (project, idx, animateEnter = false) => {
    const techs = Array.isArray(project.technologies) ? project.technologies.filter(Boolean) : [];
    const hasLiveUrl = isSafeHttpUrl(project.live_url);
    const enterAttr = animateEnter
      ? `style="--enter-index: ${Math.max(0, idx - INITIAL_VISIBLE_PROJECTS)};"`
      : "";
    const enterClass = animateEnter ? " project-card--entering" : "";
    const clickableClass = hasLiveUrl ? " project-card--clickable" : "";
    const liveCardAttrs = hasLiveUrl
      ? `data-live-url="${escapeHtml(project.live_url)}" tabindex="0" aria-label="Open ${escapeHtml(project.title)} live website"`
      : "";

    return `
      <article class="project-card is-revealed${enterClass}${clickableClass}" ${enterAttr} data-project-slug="${escapeHtml(project.slug)}" ${liveCardAttrs}>
        <div class="project-thumb-wrap">
          ${project.is_featured ? '<span class="project-featured-badge">Featured</span>' : ""}
          ${
            project.thumbnail_url
              ? `<img src="${escapeHtml(project.thumbnail_url)}" alt="${escapeHtml(project.title)} portrait website preview" loading="lazy" decoding="async" />`
              : `<div class="project-thumb-fallback"><span>${escapeHtml(project.title)}</span></div>`
          }
        </div>

        <div class="project-body">
          <div class="project-meta-row">
            <span class="project-index">PROJECT ${String(idx + 1).padStart(2, "0")}</span>
            <span class="project-tag">${escapeHtml(project.category)}</span>
          </div>
          <h3 class="project-title">${escapeHtml(project.title)}</h3>
          <p class="project-description">${escapeHtml(project.short_description)}</p>

          ${
            techs.length
              ? `<ul class="project-tech-list" aria-label="Technologies used">
                  ${techs.map((t) => `<li class="project-tech-pill">${escapeHtml(t)}</li>`).join("")}
                </ul>`
              : ""
          }

          <div class="project-actions">
            ${
              hasLiveUrl
                ? `<a href="${escapeHtml(project.live_url)}" target="_blank" rel="noopener noreferrer" class="btn-magnetic" data-magnetic>
                    <span class="btn-magnetic-content">
                      <span class="btn-label">View Project</span>
                      <span class="btn-arrow" aria-hidden="true">↗</span>
                    </span>
                  </a>`
                : ""
            }
            <button
              type="button"
              class="btn-magnetic ${hasLiveUrl ? "btn-magnetic--ghost" : ""}"
              data-magnetic
              data-view-details="${escapeHtml(project.slug)}"
            >
              <span class="btn-magnetic-content">
                <span class="btn-label">View Details</span>
                <span class="btn-arrow" aria-hidden="true">+</span>
              </span>
            </button>
          </div>
        </div>
      </article>
    `;
  };

  const bindProjectCardInteractions = (container) => {
    container.querySelectorAll("[data-magnetic]").forEach(attachMagneticBehavior);
    container.querySelectorAll(".project-card--clickable[data-live-url]").forEach((card) => {
      if (card.dataset.cardLinkBound === "true") return;
      card.dataset.cardLinkBound = "true";
      const openLiveSite = () => {
        const target = card.dataset.liveUrl;
        if (isSafeHttpUrl(target)) {
          window.open(target, "_blank", "noopener,noreferrer");
        }
      };
      card.addEventListener("click", (event) => {
        if (event.target.closest("a, button")) return;
        openLiveSite();
      });
      card.addEventListener("keydown", (event) => {
        if (event.target !== card) return;
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          openLiveSite();
        }
      });
    });
    container.querySelectorAll("[data-view-details]").forEach((btn) => {
      if (btn.dataset.detailsBound === "true") return;
      btn.dataset.detailsBound = "true";
      btn.addEventListener("click", () => {
        const match = publishedProjects.find((p) => p.slug === btn.dataset.viewDetails);
        if (match) openProjectDetailsModal(match);
      });
    });
  };

  const syncViewMoreButton = () => {
    if (!viewMoreProjectsBtn) return;
    const hasMore = publishedProjects.length > INITIAL_VISIBLE_PROJECTS && !showAllProjects;
    viewMoreProjectsBtn.hidden = !hasMore;
    viewMoreProjectsBtn.setAttribute("aria-expanded", String(showAllProjects));
  };

  const renderHomeProjectsPreview = () => {
    if (!homeProjectsPreviewRoot) return;
    if (!publishedProjects.length) {
      renderEmptyProjectsState(homeProjectsPreviewRoot);
      return;
    }
    const featuredFirst = [
      ...publishedProjects.filter((p) => p.is_featured),
      ...publishedProjects.filter((p) => !p.is_featured),
    ].slice(0, 2);

    const cardsHtml = featuredFirst.map((project, idx) => buildProjectCardHtml(project, idx, false)).join("");
    homeProjectsPreviewRoot.innerHTML = `<div class="projects-grid projects-grid--preview">${cardsHtml}</div>`;
    bindProjectCardInteractions(homeProjectsPreviewRoot);
  };

  const renderPublishedProjects = () => {
    renderHomeProjectsPreview();
    if (!projectsRoot) return;
    if (!publishedProjects.length) {
      syncViewMoreButton();
      renderEmptyProjectsState(projectsRoot);
      return;
    }

    // Projects page displays all published projects cleanly
    showAllProjects = true;
    syncViewMoreButton();

    const cardsHtml = publishedProjects.map((project, idx) => buildProjectCardHtml(project, idx, false)).join("");
    projectsRoot.innerHTML = `<div class="projects-grid">${cardsHtml}</div>`;
    bindProjectCardInteractions(projectsRoot);
  };

  const expandAllProjects = () => {
    if (showAllProjects || publishedProjects.length <= INITIAL_VISIBLE_PROJECTS) return;
    showAllProjects = true;
    syncViewMoreButton();

    const grid = projectsRoot?.querySelector(".projects-grid");
    if (!grid) {
      renderPublishedProjects();
      return;
    }

    const existingSlugs = new Set(
      Array.from(grid.querySelectorAll("[data-project-slug]")).map((el) => el.dataset.projectSlug)
    );

    const remainingHtml = publishedProjects
      .slice(INITIAL_VISIBLE_PROJECTS)
      .filter((p) => !existingSlugs.has(p.slug))
      .map((project, offset) => buildProjectCardHtml(project, INITIAL_VISIBLE_PROJECTS + offset, true))
      .join("");

    if (remainingHtml) {
      grid.insertAdjacentHTML("beforeend", remainingHtml);
      bindProjectCardInteractions(grid);
    }
  };

  if (viewMoreProjectsBtn) {
    viewMoreProjectsBtn.addEventListener("click", expandAllProjects);
  }

  const loadPublishedProjects = async () => {
    if (!projectsRoot) return;
    try {
      const response = await fetch("/api/projects", { cache: "no-store" });
      if (!response.ok) throw new Error("Failed to load projects");
      const data = await response.json();
      const raw = Array.isArray(data.projects) ? data.projects : [];
      publishedProjects = raw.filter((p) => p && p.status === "published");
      renderPublishedProjects();

      // Open project details modal automatically if visitor landed on /projects/:slug
      if (window.location.pathname.startsWith("/projects/")) {
        const requestedSlug = decodeURIComponent(
          window.location.pathname.replace(/^\/projects\//, "").replace(/\/$/, "")
        );
        const target = publishedProjects.find((p) => p.slug === requestedSlug);
        if (target) {
          openProjectDetailsModal(target, false);
        }
      }
    } catch {
      renderHomeProjectsPreview();
      renderEmptyProjectsState(projectsRoot);
    }
  };

  loadPublishedProjects();

  /* ========================================================================
     7. PRICING QUOTE PRE-FILL & CONTACT ENQUIRY HANDLING
     ======================================================================== */
  const enquiryForm = document.getElementById("enquiry-form");
  const nameInput = document.getElementById("enquiry-name");
  const emailInput = document.getElementById("enquiry-email");
  const mobileInput = document.getElementById("enquiry-mobile");
  const typeSelect = document.getElementById("enquiry-type");
  const messageInput = document.getElementById("enquiry-message");
  const attachmentInput = document.getElementById("enquiry-attachment");
  const attachmentInfo = document.getElementById("enquiry-attachment-info");
  const attachmentNameEl = document.getElementById("enquiry-attachment-name");
  const clearAttachmentBtn = document.getElementById("clear-attachment-btn");
  const submitEnquiryBtn = document.getElementById("submit-enquiry-btn");
  const formStatus = document.getElementById("form-status");
  const copyEmailBtn = document.getElementById("copy-email-btn");
  let isSubmittingEnquiry = false;

  document.querySelectorAll("[data-quote-select]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const selectedPackage = btn.dataset.quoteSelect;
      if (typeSelect && selectedPackage) {
        const match = Array.from(typeSelect.options).find((opt) => opt.value === selectedPackage);
        if (match) {
          typeSelect.value = selectedPackage;
        }
      }
      if (messageInput && !messageInput.value.trim()) {
        messageInput.value = `Interested in: ${selectedPackage}\n\nProject details:\n`;
      }
      navigateTo("/contact", { hash: "#enquiry-form" });
      if (nameInput) {
        setTimeout(() => nameInput.focus(), 200);
      }
    });
  });

  if (copyEmailBtn) {
    copyEmailBtn.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(CONTACT_EMAIL);
        copyEmailBtn.textContent = "Copied";
        setTimeout(() => {
          copyEmailBtn.textContent = "Copy";
        }, 2000);
      } catch {
        window.location.href = `mailto:${CONTACT_EMAIL}`;
      }
    });
  }

  const showFormStatus = (html, isError = false) => {
    if (!formStatus) return;
    formStatus.hidden = false;
    formStatus.classList.toggle("is-error", isError);
    formStatus.innerHTML = html;
  };

  const validateSelectedAttachment = (file) => {
    if (!file) return null;
    const ext = (file.name.split(".").pop() || "").toLowerCase();
    const allowedExt = ["png", "jpg", "jpeg", "webp", "gif", "avif", "pdf"].includes(ext);
    if (!ALLOWED_ATTACHMENT_TYPES.has(file.type) && !allowedExt) {
      return "Unsupported file type. Please attach a PNG, JPG, WebP, GIF, AVIF, or PDF file.";
    }
    if (file.size > MAX_ATTACHMENT_BYTES) {
      return "Attachment is too large. Maximum allowed file size is 5 MB.";
    }
    return null;
  };

  const clearAttachmentSelection = () => {
    if (attachmentInput) attachmentInput.value = "";
    if (attachmentInfo) attachmentInfo.hidden = true;
    if (attachmentNameEl) attachmentNameEl.textContent = "";
  };

  if (attachmentInput) {
    attachmentInput.addEventListener("change", () => {
      const file = attachmentInput.files?.[0];
      if (!file) {
        clearAttachmentSelection();
        return;
      }
      const err = validateSelectedAttachment(file);
      if (err) {
        clearAttachmentSelection();
        showFormStatus(escapeHtml(err), true);
        return;
      }
      if (formStatus) formStatus.hidden = true;
      if (attachmentNameEl) {
        const kb = Math.max(1, Math.round(file.size / 1024));
        attachmentNameEl.textContent = `${file.name} (${kb} KB)`;
      }
      if (attachmentInfo) attachmentInfo.hidden = false;
    });
  }

  if (clearAttachmentBtn) {
    clearAttachmentBtn.addEventListener("click", clearAttachmentSelection);
  }

  if (enquiryForm) {
    enquiryForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (isSubmittingEnquiry) return;

      const name = (nameInput?.value || "").trim();
      const email = (emailInput?.value || "").trim();
      const mobileNumber = (mobileInput?.value || "").trim();
      const projectType = (typeSelect?.value || "").trim();
      const description = (messageInput?.value || "").trim();
      const file = attachmentInput?.files?.[0] || null;

      if (!name || name.length < 2) {
        showFormStatus("Please enter your full name (at least 2 characters).", true);
        nameInput?.focus();
        return;
      }

      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        showFormStatus("Please enter a valid email address.", true);
        emailInput?.focus();
        return;
      }

      const mobileDigits = mobileNumber.replace(/\D/g, "");
      if (
        !mobileNumber ||
        !/^\+?[\d\s().-]+$/.test(mobileNumber) ||
        mobileNumber.indexOf("+", 1) !== -1 ||
        mobileDigits.length < 7 ||
        mobileDigits.length > 15
      ) {
        showFormStatus(
          "Please enter a valid mobile number (7–15 digits, optional + country code, e.g., +91 98765 43210).",
          true
        );
        mobileInput?.focus();
        return;
      }

      if (!projectType) {
        showFormStatus("Please select a Project Type.", true);
        typeSelect?.focus();
        return;
      }

      if (!description || description.length < 5) {
        showFormStatus("Please enter a brief project description.", true);
        messageInput?.focus();
        return;
      }

      if (file) {
        const fileErr = validateSelectedAttachment(file);
        if (fileErr) {
          showFormStatus(escapeHtml(fileErr), true);
          return;
        }
      }

      isSubmittingEnquiry = true;
      const btnLabel = submitEnquiryBtn?.querySelector(".btn-label");
      const originalLabel = btnLabel ? btnLabel.textContent : "Send Enquiry";
      if (submitEnquiryBtn) submitEnquiryBtn.disabled = true;
      if (btnLabel) btnLabel.textContent = "Sending Enquiry…";

      try {
        let attachmentMeta = {};
        if (file) {
          const uploadRes = await fetch("/api/enquiries/upload", {
            method: "POST",
            headers: {
              "Content-Type": file.type || "application/octet-stream",
              "X-Filename": file.name || "attachment",
            },
            body: file,
          });
          const uploadData = await uploadRes.json();
          if (!uploadRes.ok) {
            throw new Error(uploadData.error || "Failed to upload attachment.");
          }
          attachmentMeta = {
            attachment_url: uploadData.url,
            attachment_name: uploadData.originalName || file.name,
            attachment_mime: uploadData.mime || file.type,
            attachment_size: uploadData.size || file.size,
          };
        }

        const response = await fetch("/api/enquiries", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            client_name: name,
            email,
            mobile_number: mobileNumber,
            project_type: projectType,
            project_description: description,
            ...attachmentMeta,
          }),
        });

        const data = await response.json();
        if (!response.ok) {
          throw new Error(data.error || "Failed to submit enquiry.");
        }

        const emailStatus = data.emailNotification?.status;
        const suffix =
          emailStatus === "sent"
            ? ` An email notification has been sent to ${CONTACT_EMAIL}.`
            : ` Your enquiry has been saved for review.`;

        showFormStatus(
          `<strong>Enquiry submitted successfully.</strong>${escapeHtml(suffix)}`
        );
        enquiryForm.reset();
        clearAttachmentSelection();
      } catch (err) {
        showFormStatus(
          `${escapeHtml(err.message || "Unable to submit your enquiry right now.")} You can also reach me directly at <a href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a>.`,
          true
        );
      } finally {
        isSubmittingEnquiry = false;
        if (submitEnquiryBtn) submitEnquiryBtn.disabled = false;
        if (btnLabel) btnLabel.textContent = originalLabel;
      }
    });
  }

  /* ========================================================================
     8. CAPABILITY & REDUCED-MOTION CHANGE LISTENERS
     ======================================================================== */
  const handleCapabilityChange = () => {
    if (reducedMotionQuery.matches) {
      revealAllImmediately();
    }
    resetPointerEffects();
    updateScrollEffects();
  };

  reducedMotionQuery.addEventListener("change", handleCapabilityChange);
  finePointerQuery.addEventListener("change", handleCapabilityChange);
})();
