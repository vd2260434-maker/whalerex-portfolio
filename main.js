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
  const REVEAL_SELECTOR =
    "[data-reveal-group], [data-reveal-divider], [data-card-reveal], .project-card, .home-service-tile, .capability-card, .price-card, .skill-item, .about-studio-media, .detail-spec-card, .detail-related-card";
  const mobileDrawerLinks = Array.from(document.querySelectorAll(".mobile-nav-link"));
  mobileDrawerLinks.forEach((link, idx) => {
    link.style.setProperty("--nav-idx", String(idx));
  });

  const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  const finePointerQuery = window.matchMedia("(hover: hover) and (pointer: fine)");
  const canAnimatePointer = () => !reducedMotionQuery.matches && finePointerQuery.matches;

  /* ========================================================================
     1. SCROLL-TRIGGERED LINE, DIVIDER & IMAGE CARD REVEALS (MOBILE + DESKTOP)
     ======================================================================== */
  const tagRevealElements = (root = document) => {
    const items = Array.from(root.querySelectorAll(REVEAL_SELECTOR));
    let stagger = 0;
    items.forEach((el) => {
      if (!el.hasAttribute("data-reveal-group") && !el.hasAttribute("data-reveal-divider")) {
        el.setAttribute("data-card-reveal", "");
        if (!el.style.getPropertyValue("--reveal-delay")) {
          el.style.setProperty("--reveal-delay", `${(stagger % 6) * 55}ms`);
          stagger += 1;
        }
      }
    });
    return items;
  };

  let revealTargets = tagRevealElements(document);

  const revealAllImmediately = () => {
    revealTargets = tagRevealElements(document);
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
        threshold: 0.06,
        rootMargin: "0px 0px -3% 0px",
      }
    );

    revealTargets.forEach((target) => revealObserver.observe(target));
  }

  const checkViewportReveals = () => {
    if (reducedMotionQuery.matches) return;
    const vh = window.innerHeight || document.documentElement.clientHeight || 800;
    const pending = document.querySelectorAll(
      "[data-page-view].is-active [data-reveal-group]:not(.is-revealed), [data-page-view].is-active [data-reveal-divider]:not(.is-revealed), [data-page-view].is-active [data-card-reveal]:not(.is-revealed)"
    );
    pending.forEach((el) => {
      const rect = el.getBoundingClientRect();
      if (rect.top <= vh * 0.96 && rect.bottom >= -40) {
        el.classList.add("is-revealed");
        if (revealObserver) revealObserver.unobserve(el);
      }
    });
  };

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
    checkViewportReveals();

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
      navKey: "home",
      title: "WHALEREX — Freelance Web Developer & Digital Designer",
      desc: "WHALEREX — Freelance Web Developer & Digital Designer in Tamil Nadu, India. Custom portfolios, business websites, academy platforms, e-commerce stores, and admin dashboards.",
    },
    "/projects": {
      key: "projects",
      navKey: "projects",
      title: "Projects — WHALEREX Portfolio",
      desc: "Published websites, custom web platforms, and interactive digital builds by WHALEREX.",
    },
    "/services": {
      key: "services",
      navKey: "services",
      title: "Services — WHALEREX Portfolio",
      desc: "Personal portfolios, business websites, academy & educational sites, e-commerce stores, admin dashboards, and custom web apps.",
    },
    "/pricing": {
      key: "pricing",
      navKey: "pricing",
      title: "Pricing (INR) — WHALEREX Portfolio",
      desc: "Transparent INR web development packages for business websites, academies, e-commerce stores, and personal portfolios.",
    },
    "/skills": {
      key: "skills",
      navKey: "skills",
      title: "Skills & Technologies — WHALEREX Portfolio",
      desc: "Core programming languages, UI/UX design tools, and modern web technologies used by WHALEREX.",
    },
    "/about": {
      key: "about",
      navKey: "about",
      title: "About & Process — WHALEREX Portfolio",
      desc: "About WHALEREX in Tamil Nadu, India — design philosophy, approach, and 5-step delivery process.",
    },
    "/contact": {
      key: "contact",
      navKey: "contact",
      title: "Contact — WHALEREX Portfolio",
      desc: "Discuss your website or web application idea via enquiry form, email, GitHub, or WhatsApp.",
    },
  };

  const SERVICES_CATALOG = [
    {
      slug: "personal-portfolio-websites",
      letter: "A",
      kicker: "Category 01",
      title: "Personal Portfolio Websites",
      summary: "Refined personal websites engineered for freelancers, developers, designers, and independent professionals.",
      image: "/assets/images/service-portfolio.jpg",
      imageAlt: "Minimalist desk workspace representing personal portfolio websites",
      idealFor: [
        "Freelancer portfolios",
        "Developer portfolios",
        "Designer portfolios",
        "Professional personal websites",
        "Personal branding websites",
      ],
      scopeNote: "Every personal portfolio is designed around layout structure, interactive direction, and your individual brand narrative.",
      pricingHref: "/pricing#pricing-portfolio",
      pricingLabel: "View Portfolio Pricing Guide",
      quoteSelect: "Personal Portfolio Website (Custom Quote)",
    },
    {
      slug: "business-websites",
      letter: "B",
      kicker: "Category 02",
      title: "Business Websites",
      summary: "Clean, credible digital storefronts for local companies, service firms, corporate teams, and growing startups.",
      image: "/assets/images/service-business.jpg",
      imageAlt: "Architectural stationery and dark monolith blocks representing corporate business websites",
      idealFor: [
        "Small business websites",
        "Company websites",
        "Corporate websites",
        "Service-based business websites",
        "Startup websites & landing pages",
      ],
      scopeNote: "Available across Basic (₹2,999), Standard (₹4,999), Professional (₹6,999), and Advanced (Starting ₹9,999+) packages.",
      pricingHref: "/pricing#pricing-business",
      pricingLabel: "View Business Packages",
      quoteSelect: "Business Website — Standard (₹4,999)",
    },
    {
      slug: "academy-educational-websites",
      letter: "C",
      kicker: "Category 03",
      title: "Academy & Educational Websites",
      summary: "Purpose-built websites and student portals for tuition centres, coaching academies, and computer training institutes.",
      image: "/assets/images/service-academy.jpg",
      imageAlt: "Structured tablet and study workspace representing academy and educational websites",
      idealFor: [
        "Tuition centre, coaching & academy websites",
        "Computer training & educational institution sites",
      ],
      possibleFeatures: [
        "Course information & student admission enquiry",
        "Teacher profiles & student information management",
        "Admin dashboard, attendance & fee records when included in the agreed package",
      ],
      scopeNote: "Available across Basic (₹4,000), Standard (₹6,000), and Premium (₹12,000). Automatic WhatsApp API integration is quoted separately.",
      pricingHref: "/pricing#pricing-academy",
      pricingLabel: "View Academy Packages",
      quoteSelect: "Tuition / Academy Website — Standard (₹6,000)",
    },
    {
      slug: "ecommerce-websites",
      letter: "D",
      kicker: "Category 04",
      title: "E-commerce Websites",
      summary: "Conversion-focused online storefronts for bakeries, clothing labels, grocery stores, and independent product brands.",
      image: "/assets/images/service-ecommerce.jpg",
      imageAlt: "Studio packaging composition representing e-commerce storefront websites",
      idealFor: [
        "Bakery, clothing & grocery store websites",
        "Product-selling websites & online shopping platforms",
      ],
      possibleFeatures: [
        "Product catalogue, categories & shopping cart",
        "Order management & customer information",
        "Online payment integration when separately configured; Cash on Delivery where required",
      ],
      scopeNote: "Starting packages at Basic (₹4,999), Professional (₹7,999), and Premium (₹11,999). Domain, hosting & payment gateway fees are separate.",
      pricingHref: "/pricing#pricing-ecommerce",
      pricingLabel: "View E-commerce Packages",
      quoteSelect: "E-commerce Website — Professional (₹7,999)",
    },
    {
      slug: "dashboard-systems",
      letter: "E",
      kicker: "Category 05",
      title: "Admin Dashboard & Management Systems",
      summary: "Protected management workspaces for managing students, teachers, courses, orders, fees, enquiries, and structured reports.",
      image: "/assets/images/service-dashboard.jpg",
      imageAlt: "Dark-mode desktop display representing admin dashboard management systems",
      idealFor: [
        "Admin login & protected operational control",
        "Student, teacher & course management",
        "Enquiry management & fee records",
        "Order management workflows",
        "Reports and multi-criteria filtering",
      ],
      scopeNote: "Scoped independently or paired with Academy, E-commerce, or Advanced Business builds depending on database requirements.",
      pricingHref: "/pricing",
      pricingLabel: "Explore All Packages",
      quoteSelect: "Admin Dashboard & Management System",
    },
    {
      slug: "custom-web-applications",
      letter: "F",
      kicker: "Category 06",
      title: "Custom Websites & Web Applications",
      summary: "Tailored digital tools engineered from scratch for booking systems, niche service platforms, and bespoke business workflows.",
      image: "/assets/images/service-custom.jpg",
      imageAlt: "Interlocking glass and titanium blocks representing custom web applications",
      idealFor: [
        "Custom business solutions",
        "Booking websites",
        "Service platforms",
        "Custom dashboards",
        "Other project-specific web applications",
      ],
      scopeNote: "Final architecture, database schema, and feature scope are planned together after reviewing your exact business workflow.",
      pricingHref: "/contact",
      pricingLabel: "Discuss Custom Requirements",
      quoteSelect: "Custom Website / Web Application",
    },
  ];

  const pageViews = Array.from(document.querySelectorAll("[data-page-view]"));
  const navLinks = Array.from(document.querySelectorAll("[data-nav-section]"));
  const footerNavLinks = Array.from(document.querySelectorAll(".site-footer a[data-route-link]"));
  const metaDescEl = document.querySelector('meta[name="description"]');
  const menuToggle = document.getElementById("menu-toggle");
  const mobileDrawer = document.getElementById("mobile-nav-drawer");
  const projectDetailRoot = document.getElementById("project-detail-root");
  const serviceDetailRoot = document.getElementById("service-detail-root");

  let activeDetailSlug = null;
  let hasLoadedProjects = false;

  const parseRoute = (rawPath) => {
    const clean = String(rawPath || "/").split("?")[0].split("#")[0].replace(/\/+$/, "") || "/";
    if (clean.startsWith("/projects/")) {
      const slug = decodeURIComponent(clean.slice("/projects/".length));
      if (slug) {
        return {
          path: `/projects/${encodeURIComponent(slug)}`,
          key: "project-detail",
          navKey: "projects",
          slug,
          title: "Project Details — WHALEREX Portfolio",
          desc: "Detailed project overview, preview imagery, and links from the WHALEREX portfolio archive.",
        };
      }
    }
    if (clean.startsWith("/services/")) {
      const slug = decodeURIComponent(clean.slice("/services/".length));
      const service = SERVICES_CATALOG.find((s) => s.slug === slug);
      if (service) {
        return {
          path: `/services/${service.slug}`,
          key: "service-detail",
          navKey: "services",
          service,
          title: `${service.title} — WHALEREX Services`,
          desc: service.summary,
        };
      }
      return { path: "/services", ...ROUTES["/services"] };
    }
    const exact = ROUTES[clean] || ROUTES["/"];
    return { path: ROUTES[clean] ? clean : "/", ...exact };
  };

  const setActiveNav = (navKey) => {
    navLinks.forEach((link) => {
      const isMatch = link.dataset.navSection === navKey;
      link.classList.toggle("is-active", isMatch);
      if (isMatch) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    });
    footerNavLinks.forEach((link) => {
      const parsed = parseRoute(link.getAttribute("href"));
      link.classList.toggle("is-active", parsed.navKey === navKey);
    });
  };

  const setupImageFallbacks = (root = document) => {
    root.querySelectorAll("img").forEach((img) => {
      if (img.dataset.fallbackBound === "true") return;
      img.dataset.fallbackBound = "true";
      img.addEventListener("error", () => {
        if (img.hasAttribute("data-fallback-hide")) {
          img.hidden = true;
          return;
        }
        const wrap = img.closest(".project-thumb-wrap, .service-tile-media, .capability-media, .detail-hero-media, .about-studio-media");
        img.hidden = true;
        if (wrap && !wrap.querySelector(".media-fallback-box")) {
          const fallback = document.createElement("div");
          fallback.className = "media-fallback-box";
          fallback.textContent = img.getAttribute("alt") || "WHALEREX";
          wrap.appendChild(fallback);
        }
      });
    });
  };

  const revealVisiblePageTargets = (container) => {
    if (!container) return;
    const targets = tagRevealElements(container);
    if (reducedMotionQuery.matches || !revealObserver) {
      targets.forEach((el) => el.classList.add("is-revealed"));
      return;
    }
    const vh = window.innerHeight || document.documentElement.clientHeight || 800;
    let visibleIdx = 0;
    targets.forEach((target) => {
      const rect = target.getBoundingClientRect();
      if (rect.top < vh * 0.96) {
        if (!target.classList.contains("is-revealed")) {
          const stepDelay = Math.min(visibleIdx * 55, 280);
          visibleIdx += 1;
          window.setTimeout(() => target.classList.add("is-revealed"), stepDelay);
        }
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
    const route = parseRoute(pathPart || "/");
    const targetHash = hash || (inlineHash ? `#${inlineHash}` : "");

    activeDetailSlug = route.key === "project-detail" ? route.slug : null;
    let activeViewEl = null;

    pageViews.forEach((view) => {
      const isMatch = view.dataset.pageView === route.key;
      view.hidden = !isMatch;
      view.classList.toggle("is-active", isMatch);
      if (isMatch) activeViewEl = view;
    });

    if (route.key === "service-detail" && route.service) {
      renderServiceDetailPage(route.service);
    } else if (route.key === "project-detail" && route.slug) {
      const matchedTitle = renderProjectDetailPage(route.slug);
      if (matchedTitle) route.title = `${matchedTitle} — WHALEREX Projects`;
    }

    document.title = route.title;
    if (metaDescEl) metaDescEl.setAttribute("content", route.desc);
    setActiveNav(route.navKey);
    setMobileMenuOpen(false);

    const urlWithHash = targetHash ? `${route.path}${targetHash}` : route.path;
    if (replace) {
      window.history.replaceState({ routeKey: route.key }, "", urlWithHash);
    } else if (window.location.pathname !== route.path || targetHash) {
      window.history.pushState({ routeKey: route.key }, "", urlWithHash);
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
      setupImageFallbacks(activeViewEl || document);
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
    if (projectModal && !projectModal.hidden) {
      projectModal.hidden = true;
      document.body.classList.remove("modal-open");
    }
    navigateTo(window.location.pathname, { replace: true, hash: window.location.hash });
  });

  setupImageFallbacks(document);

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

  const renderServiceDetailPage = (service) => {
    if (!serviceDetailRoot || !service) return;
    const related = SERVICES_CATALOG.filter((s) => s.slug !== service.slug).slice(0, 3);

    serviceDetailRoot.innerHTML = `
      <div class="editorial-divider is-revealed"></div>
      <div class="detail-hero-grid">
        <div class="detail-hero-copy">
          <div class="detail-meta-row">
            <span class="card-letter">${escapeHtml(service.letter)}</span>
            <span class="section-index">${escapeHtml(service.kicker)}</span>
          </div>
          <h1 id="service-detail-title" class="section-heading">${escapeHtml(service.title)}</h1>
          <p class="section-subtitle">${escapeHtml(service.summary)}</p>

          <div class="detail-actions">
            <button
              type="button"
              class="btn-magnetic"
              data-magnetic
              data-service-quote="${escapeHtml(service.quoteSelect)}"
            >
              <span class="btn-magnetic-content">
                <span class="btn-label">Request a Quote</span>
                <span class="btn-arrow" aria-hidden="true">→</span>
              </span>
            </button>
            <a href="${escapeHtml(service.pricingHref)}" class="btn-magnetic btn-magnetic--ghost" data-magnetic data-route-link>
              <span class="btn-magnetic-content">
                <span class="btn-label">${escapeHtml(service.pricingLabel)}</span>
                <span class="btn-arrow" aria-hidden="true">→</span>
              </span>
            </a>
          </div>
        </div>

        <figure class="detail-hero-media detail-hero-media--wide">
          <img src="${escapeHtml(service.image)}" alt="${escapeHtml(service.imageAlt)}" loading="eager" decoding="async" />
        </figure>
      </div>

      <div class="detail-spec-grid">
        <div class="detail-spec-card">
          <span class="modal-sublabel">What Can Be Built</span>
          <ul class="card-list">
            ${service.idealFor.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}
          </ul>
        </div>

        ${
          Array.isArray(service.possibleFeatures) && service.possibleFeatures.length
            ? `<div class="detail-spec-card">
                <span class="modal-sublabel">Possible Features (Scope-Dependent)</span>
                <ul class="card-list">
                  ${service.possibleFeatures.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}
                </ul>
              </div>`
            : `<div class="detail-spec-card">
                <span class="modal-sublabel">Scope &amp; Architecture</span>
                <p class="detail-spec-note">${escapeHtml(service.scopeNote)}</p>
              </div>`
        }
      </div>

      ${
        Array.isArray(service.possibleFeatures) && service.possibleFeatures.length
          ? `<div class="scope-notice">
              <span class="scope-badge">SCOPE NOTICE</span>
              <p>${escapeHtml(service.scopeNote)}</p>
            </div>`
          : ""
      }

      <div class="detail-related-section">
        <span class="section-index">OTHER SERVICES</span>
        <div class="detail-related-grid">
          ${related
            .map(
              (item) => `
              <a href="/services/${escapeHtml(item.slug)}" class="detail-related-card" data-route-link>
                <div class="detail-related-thumb">
                  <img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.imageAlt)}" loading="lazy" decoding="async" />
                </div>
                <div class="detail-related-body">
                  <span class="card-kicker">${escapeHtml(item.kicker)}</span>
                  <h3>${escapeHtml(item.title)}</h3>
                </div>
              </a>`
            )
            .join("")}
        </div>
      </div>
    `;

    serviceDetailRoot.querySelectorAll("[data-magnetic]").forEach(attachMagneticBehavior);
    setupImageFallbacks(serviceDetailRoot);
    revealVisiblePageTargets(serviceDetailRoot);
    serviceDetailRoot.querySelectorAll("[data-service-quote]").forEach((btn) => {
      btn.addEventListener("click", () => selectQuoteAndGo(btn.dataset.serviceQuote));
    });
  };

  const renderProjectDetailPage = (slug) => {
    if (!projectDetailRoot) return null;
    const project = publishedProjects.find((p) => p.slug === slug);

    if (!project) {
      if (!hasLoadedProjects) {
        projectDetailRoot.innerHTML = `
          <div class="projects-empty-state">
            <span class="empty-indicator" aria-hidden="true"></span>
            <h1 id="detail-project-title" class="empty-headline">LOADING PROJECT…</h1>
            <p class="empty-subtext">Fetching published project details from the studio archive.</p>
          </div>
        `;
        return null;
      }
      projectDetailRoot.innerHTML = `
        <div class="projects-empty-state">
          <span class="empty-indicator" aria-hidden="true"></span>
          <h1 id="detail-project-title" class="empty-headline">PROJECT NOT FOUND.</h1>
          <p class="empty-subtext">This project may have been moved or is not currently published.</p>
          <a href="/projects" class="btn-magnetic btn-magnetic--sm" data-magnetic data-route-link style="margin-top:1.25rem;">
            <span class="btn-magnetic-content"><span class="btn-label">Browse All Projects</span><span class="btn-arrow" aria-hidden="true">→</span></span>
          </a>
        </div>
      `;
      projectDetailRoot.querySelectorAll("[data-magnetic]").forEach(attachMagneticBehavior);
      return null;
    }

    const techs = Array.isArray(project.technologies) ? project.technologies.filter(Boolean) : [];
    const gallery = Array.isArray(project.gallery_images) ? project.gallery_images.filter(Boolean) : [];
    const hasLiveUrl = isSafeHttpUrl(project.live_url);
    const hasGithubUrl = isSafeHttpUrl(project.github_url);

    projectDetailRoot.innerHTML = `
      <div class="editorial-divider is-revealed"></div>
      <div class="detail-hero-grid">
        <div class="detail-hero-copy">
          <div class="detail-meta-row">
            <span class="project-tag">${escapeHtml(project.category)}</span>
            ${project.is_featured ? '<span class="scope-badge">FEATURED</span>' : ""}
            ${project.completion_date ? `<span class="card-kicker">${escapeHtml(project.completion_date)}</span>` : ""}
          </div>
          <h1 id="detail-project-title" class="section-heading">${escapeHtml(project.title)}</h1>
          <p class="section-subtitle">${escapeHtml(project.short_description)}</p>

          <div class="detail-actions">
            ${
              hasLiveUrl
                ? `<a href="${escapeHtml(project.live_url)}" target="_blank" rel="noopener noreferrer" class="btn-magnetic" data-magnetic>
                    <span class="btn-magnetic-content">
                      <span class="btn-label">Visit Live Website</span>
                      <span class="btn-arrow" aria-hidden="true">↗</span>
                    </span>
                  </a>`
                : ""
            }
            ${
              hasGithubUrl
                ? `<a href="${escapeHtml(project.github_url)}" target="_blank" rel="noopener noreferrer" class="btn-magnetic btn-magnetic--ghost" data-magnetic>
                    <span class="btn-magnetic-content">
                      <span class="btn-label">GitHub Repository</span>
                      <span class="btn-arrow" aria-hidden="true">↗</span>
                    </span>
                  </a>`
                : ""
            }
            <button
              type="button"
              class="btn-magnetic btn-magnetic--ghost"
              data-magnetic
              data-project-quote="${escapeHtml(project.category || "Custom Website / Web Application")}"
            >
              <span class="btn-magnetic-content">
                <span class="btn-label">Request Similar Build</span>
                <span class="btn-arrow" aria-hidden="true">→</span>
              </span>
            </button>
          </div>
        </div>

        <figure class="detail-hero-media detail-hero-media--portrait">
          ${
            project.thumbnail_url
              ? `<img src="${escapeHtml(project.thumbnail_url)}" alt="${escapeHtml(project.title)} website preview" loading="eager" decoding="async" />`
              : `<div class="media-fallback-box">${escapeHtml(project.title)}</div>`
          }
        </figure>
      </div>

      ${
        project.full_description
          ? `<div class="detail-spec-card">
              <span class="modal-sublabel">Project Overview</span>
              <p class="modal-full-desc">${escapeHtml(project.full_description)}</p>
            </div>`
          : ""
      }

      ${
        techs.length
          ? `<div class="detail-spec-card">
              <span class="modal-sublabel">Technologies Used</span>
              <ul class="project-tech-list">
                ${techs.map((t) => `<li class="project-tech-pill">${escapeHtml(t)}</li>`).join("")}
              </ul>
            </div>`
          : ""
      }

      ${
        gallery.length
          ? `<div class="detail-spec-card">
              <span class="modal-sublabel">Project Gallery</span>
              <div class="modal-gallery-grid">
                ${gallery
                  .map(
                    (src, idx) =>
                      `<img src="${escapeHtml(src)}" alt="${escapeHtml(project.title)} screenshot ${idx + 1}" loading="lazy" decoding="async" />`
                  )
                  .join("")}
              </div>
            </div>`
          : ""
      }
    `;

    projectDetailRoot.querySelectorAll("[data-magnetic]").forEach(attachMagneticBehavior);
    setupImageFallbacks(projectDetailRoot);
    revealVisiblePageTargets(projectDetailRoot);
    projectDetailRoot.querySelectorAll("[data-project-quote]").forEach((btn) => {
      btn.addEventListener("click", () => {
        selectQuoteAndGo(btn.dataset.projectQuote, `Similar to project: ${project.title}`);
      });
    });

    return project.title;
  };

  const buildProjectCardHtml = (project, idx, animateEnter = false) => {
    const techs = Array.isArray(project.technologies) ? project.technologies.filter(Boolean) : [];
    const hasLiveUrl = isSafeHttpUrl(project.live_url);
    const detailHref = `/projects/${encodeURIComponent(project.slug)}`;
    const enterAttr = animateEnter
      ? `style="--enter-index: ${Math.max(0, idx - INITIAL_VISIBLE_PROJECTS)};"`
      : "";
    const enterClass = animateEnter ? " project-card--entering" : "";

    return `
      <article class="project-card${enterClass} project-card--clickable" ${enterAttr} data-card-reveal data-project-slug="${escapeHtml(project.slug)}" data-detail-href="${escapeHtml(detailHref)}" tabindex="0" aria-label="Open ${escapeHtml(project.title)} details">
        <a href="${escapeHtml(detailHref)}" class="project-thumb-wrap" data-route-link aria-label="View ${escapeHtml(project.title)} details">
          ${project.is_featured ? '<span class="project-featured-badge">Featured</span>' : ""}
          ${
            project.thumbnail_url
              ? `<img src="${escapeHtml(project.thumbnail_url)}" alt="${escapeHtml(project.title)} portrait website preview" loading="lazy" decoding="async" />`
              : `<div class="project-thumb-fallback"><span>${escapeHtml(project.title)}</span></div>`
          }
        </a>

        <div class="project-body">
          <div class="project-meta-row">
            <span class="project-index">PROJECT ${String(idx + 1).padStart(2, "0")}</span>
            <span class="project-tag">${escapeHtml(project.category)}</span>
          </div>
          <h3 class="project-title">
            <a href="${escapeHtml(detailHref)}" class="project-title-link" data-route-link>${escapeHtml(project.title)}</a>
          </h3>
          <p class="project-description">${escapeHtml(project.short_description)}</p>

          ${
            techs.length
              ? `<ul class="project-tech-list" aria-label="Technologies used">
                  ${techs.map((t) => `<li class="project-tech-pill">${escapeHtml(t)}</li>`).join("")}
                </ul>`
              : ""
          }

          <div class="project-actions">
            <a href="${escapeHtml(detailHref)}" class="btn-magnetic btn-magnetic--sm" data-magnetic data-route-link>
              <span class="btn-magnetic-content">
                <span class="btn-label">View Details</span>
                <span class="btn-arrow" aria-hidden="true">→</span>
              </span>
            </a>
            ${
              hasLiveUrl
                ? `<a href="${escapeHtml(project.live_url)}" target="_blank" rel="noopener noreferrer" class="btn-magnetic btn-magnetic--sm btn-magnetic--ghost" data-magnetic>
                    <span class="btn-magnetic-content">
                      <span class="btn-label">Live Site</span>
                      <span class="btn-arrow" aria-hidden="true">↗</span>
                    </span>
                  </a>`
                : ""
            }
          </div>
        </div>
      </article>
    `;
  };

  const bindProjectCardInteractions = (container) => {
    container.querySelectorAll("[data-magnetic]").forEach(attachMagneticBehavior);
    setupImageFallbacks(container);
    revealVisiblePageTargets(container);
    container.querySelectorAll(".project-card--clickable[data-detail-href]").forEach((card) => {
      if (card.dataset.cardLinkBound === "true") return;
      card.dataset.cardLinkBound = "true";
      const openDetails = () => {
        const href = card.dataset.detailHref;
        if (href) navigateTo(href);
      };
      card.addEventListener("click", (event) => {
        if (event.target.closest("a, button")) return;
        openDetails();
      });
      card.addEventListener("keydown", (event) => {
        if (event.target !== card) return;
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          openDetails();
        }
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
    ].slice(0, 3);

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
      hasLoadedProjects = true;
      renderPublishedProjects();

      if (activeDetailSlug) {
        const matchedTitle = renderProjectDetailPage(activeDetailSlug);
        if (matchedTitle) document.title = `${matchedTitle} — WHALEREX Projects`;
      }
    } catch {
      hasLoadedProjects = true;
      renderHomeProjectsPreview();
      renderEmptyProjectsState(projectsRoot);
      if (activeDetailSlug) renderProjectDetailPage(activeDetailSlug);
    }
  };

  loadPublishedProjects();
  navigateTo(window.location.pathname, { replace: true, hash: window.location.hash });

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

  const selectQuoteAndGo = (selectedPackage, notePrefix = "") => {
    if (typeSelect && selectedPackage) {
      const exactMatch = Array.from(typeSelect.options).find((opt) => opt.value === selectedPackage);
      const fuzzyMatch = Array.from(typeSelect.options).find((opt) =>
        opt.value.toLowerCase().includes(String(selectedPackage).toLowerCase().split(" ")[0])
      );
      if (exactMatch) {
        typeSelect.value = selectedPackage;
      } else if (fuzzyMatch) {
        typeSelect.value = fuzzyMatch.value;
      }
    }
    if (messageInput && !messageInput.value.trim()) {
      const introLine = notePrefix || `Interested in: ${selectedPackage}`;
      messageInput.value = `${introLine}\n\nProject details:\n`;
    }
    navigateTo("/contact", { hash: "#enquiry-form" });
    if (nameInput) {
      setTimeout(() => nameInput.focus(), 200);
    }
  };

  document.querySelectorAll("[data-quote-select]").forEach((btn) => {
    btn.addEventListener("click", () => {
      selectQuoteAndGo(btn.dataset.quoteSelect);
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
