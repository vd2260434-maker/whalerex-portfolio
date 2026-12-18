(() => {
  "use strict";

  const VIEW_TITLES = {
    overview: "Overview",
    all: "All Projects",
    add: "Add New Project",
    published: "Published Projects",
    drafts: "Draft Projects",
    enquiries: "Client Enquiries",
    settings: "Settings",
  };

  const authGate = document.getElementById("admin-auth-gate");
  const adminShell = document.getElementById("admin-shell");
  const authForm = document.getElementById("admin-login-form");
  const authUsername = document.getElementById("auth-username");
  const authPassword = document.getElementById("auth-password");
  const authError = document.getElementById("auth-error");
  const authSubmitBtn = document.getElementById("auth-submit-btn");
  const adminLogoutBtn = document.getElementById("admin-logout-btn");
  const adminAccessPill = document.getElementById("admin-access-pill");

  const sidebar = document.getElementById("admin-sidebar");
  const sidebarBackdrop = document.getElementById("sidebar-backdrop");
  const mobileMenuBtn = document.getElementById("mobile-menu-btn");
  const sidebarCloseBtn = document.getElementById("sidebar-close-btn");
  const sidebarLinks = Array.from(document.querySelectorAll(".sidebar-link[data-view]"));
  const topbarTitle = document.getElementById("topbar-title");
  const topbarNewBtn = document.getElementById("topbar-new-btn");
  const storageIndicator = document.getElementById("storage-indicator");
  const toastEl = document.getElementById("admin-toast");

  const viewOverview = document.getElementById("view-overview");
  const viewProjects = document.getElementById("view-projects");
  const viewForm = document.getElementById("view-form");
  const viewEnquiries = document.getElementById("view-enquiries");
  const viewSettings = document.getElementById("view-settings");

  const statTotal = document.getElementById("stat-total");
  const statPublished = document.getElementById("stat-published");
  const statDraft = document.getElementById("stat-draft");
  const statEnquiries = document.getElementById("stat-enquiries");
  const statEnquiriesNew = document.getElementById("stat-enquiries-new");
  const navEnquiriesBadge = document.getElementById("nav-enquiries-badge");
  const overviewRecentList = document.getElementById("overview-recent-list");

  const enquirySearchInput = document.getElementById("enquiry-search");
  const enquiryFilterPills = Array.from(document.querySelectorAll(".enquiry-filter-pill[data-enquiry-filter]"));
  const adminEnquiriesList = document.getElementById("admin-enquiries-list");
  const enquiryModal = document.getElementById("enquiry-modal");
  const enquiryModalDate = document.getElementById("enquiry-modal-date");
  const enquiryModalTitle = document.getElementById("enquiry-modal-title");
  const enquiryModalEmail = document.getElementById("enquiry-modal-email");
  const enquiryModalMobile = document.getElementById("enquiry-modal-mobile");
  const copyEnquiryMobileBtn = document.getElementById("copy-enquiry-mobile-btn");
  const enquiryModalType = document.getElementById("enquiry-modal-type");
  const enquiryModalNotify = document.getElementById("enquiry-modal-notify");
  const enquiryModalDesc = document.getElementById("enquiry-modal-desc");
  const enquiryModalAttachmentWrap = document.getElementById("enquiry-modal-attachment-wrap");
  const enquiryModalAttachmentPreview = document.getElementById("enquiry-modal-attachment-preview");
  const enquiryModalStatus = document.getElementById("enquiry-modal-status");
  const enquiryModalDeleteBtn = document.getElementById("enquiry-modal-delete-btn");
  const closeEnquiryModalBtn = document.getElementById("close-enquiry-modal-btn");

  const searchInput = document.getElementById("project-search");
  const filterPills = Array.from(document.querySelectorAll(".filter-pill[data-filter]"));
  const projectsListEl = document.getElementById("admin-projects-list");

  // Form elements
  const projectForm = document.getElementById("project-form");
  const formHeading = document.getElementById("form-heading");
  const fieldId = document.getElementById("field-id");
  const fieldTitle = document.getElementById("field-title");
  const fieldSlug = document.getElementById("field-slug");
  const fieldShortDesc = document.getElementById("field-short-desc");
  const fieldFullDesc = document.getElementById("field-full-desc");
  const fieldCategory = document.getElementById("field-category");
  const fieldCompletionDate = document.getElementById("field-completion-date");
  const fieldThumbFile = document.getElementById("field-thumb-file");
  const fieldThumbUrl = document.getElementById("field-thumb-url");
  const thumbSpinner = document.getElementById("thumb-spinner");
  const thumbUploadStatus = document.getElementById("thumb-upload-status");
  const thumbErrorBox = document.getElementById("thumb-error-box");
  const thumbErrorText = document.getElementById("thumb-error-text");
  const retryScreenshotBtn = document.getElementById("retry-screenshot-btn");
  const captureScreenshotBtn = document.getElementById("capture-screenshot-btn");
  const regenScreenshotBtn = document.getElementById("regen-screenshot-btn");
  const thumbPreviewWrap = document.getElementById("thumb-preview-wrap");
  const thumbPreviewImg = document.getElementById("thumb-preview-img");
  const removeThumbBtn = document.getElementById("remove-thumb-btn");
  const fieldGalleryFiles = document.getElementById("field-gallery-files");
  const galleryUploadStatus = document.getElementById("gallery-upload-status");
  const galleryPreviewGrid = document.getElementById("gallery-preview-grid");
  const fieldLiveUrl = document.getElementById("field-live-url");
  const fieldGithubUrl = document.getElementById("field-github-url");
  const fieldTechnologies = document.getElementById("field-technologies");
  const fieldOrder = document.getElementById("field-order");
  const fieldFeatured = document.getElementById("field-featured");
  const fieldStatus = document.getElementById("field-status");
  const saveDraftBtn = document.getElementById("save-draft-btn");
  const publishProjectBtn = document.getElementById("publish-project-btn");
  const cancelFormBtn = document.getElementById("cancel-form-btn");
  const cancelFormTop = document.getElementById("form-cancel-top");

  // Delete modal
  const deleteModal = document.getElementById("delete-modal");
  const deleteModalMsg = document.getElementById("delete-modal-message");
  const confirmDeleteBtn = document.getElementById("confirm-delete-btn");
  const settingsInfoGrid = document.getElementById("settings-info-grid");

  let activeFilter = "all";
  let allProjects = [];
  let allEnquiries = [];
  let activeEnquiryFilter = "all";
  let activeEnquiryModalId = null;
  let pendingDeleteType = "project";
  let galleryUrls = [];
  let slugManuallyEdited = false;
  let pendingDeleteId = null;
  let toastTimer = null;

  // Track automatic screenshot state
  let manualThumbUploaded = false;
  let lastAutoCapturedUrl = "";
  let inFlightScreenshotPromise = null;
  let liveUrlDebounceTimer = null;

  const escapeHtml = (str) =>
    String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");

  const slugify = (text) =>
    String(text || "")
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9\s-]/g, "")
      .replace(/[\s_]+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "");

  const isValidHttpUrl = (value) => {
    try {
      const parsed = new URL(String(value || "").trim());
      return parsed.protocol === "http:" || parsed.protocol === "https:";
    } catch {
      return false;
    }
  };

  const showToast = (message, isError = false) => {
    if (!toastEl) return;
    toastEl.hidden = false;
    toastEl.classList.toggle("is-error", isError);
    toastEl.textContent = message;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.hidden = true;
    }, 5000);
  };

  /* ========================================================================
     SIDEBAR & VIEW SWITCHING
     ======================================================================== */
  const setSidebarOpen = (open) => {
    if (!sidebar || !sidebarBackdrop) return;
    sidebar.classList.toggle("is-open", open);
    sidebarBackdrop.hidden = !open;
    document.body.classList.toggle("drawer-open", open);
  };

  if (mobileMenuBtn) mobileMenuBtn.addEventListener("click", () => setSidebarOpen(true));
  if (sidebarCloseBtn) sidebarCloseBtn.addEventListener("click", () => setSidebarOpen(false));
  if (sidebarBackdrop) sidebarBackdrop.addEventListener("click", () => setSidebarOpen(false));

  const switchView = (view) => {
    sidebarLinks.forEach((btn) => btn.classList.toggle("is-active", btn.dataset.view === view));
    if (topbarTitle) topbarTitle.textContent = VIEW_TITLES[view] || "Admin";

    viewOverview.hidden = view !== "overview";
    viewProjects.hidden = !(view === "all" || view === "published" || view === "drafts");
    viewForm.hidden = view !== "add";
    viewEnquiries.hidden = view !== "enquiries";
    viewSettings.hidden = view !== "settings";

    if (view === "enquiries") {
      loadEnquiries();
    }

    if (view === "published") {
      setFilter("published");
    } else if (view === "drafts") {
      setFilter("draft");
    } else if (view === "all") {
      setFilter("all");
    }

    setSidebarOpen(false);
  };

  sidebarLinks.forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = btn.dataset.view;
      if (target === "add") {
        resetForm();
      }
      switchView(target);
    });
  });

  document.querySelectorAll("[data-jump-view]").forEach((btn) => {
    btn.addEventListener("click", () => switchView(btn.dataset.jumpView));
  });

  if (topbarNewBtn) {
    topbarNewBtn.addEventListener("click", () => {
      resetForm();
      switchView("add");
    });
  }

  /* ========================================================================
     HEALTH / STORAGE STATUS
     ======================================================================== */
  const loadHealth = async () => {
    try {
      const res = await fetch("/api/health", { cache: "no-store" });
      const data = await res.json();
      const modeText =
        data.storageMode === "supabase"
          ? "Supabase Cloud"
          : data.storageMode === "sqlite"
            ? "SQLite + Local Uploads"
            : "Unconfigured (Set Supabase Env)";
      const shotText = data.screenshotAvailable ? "Active (Headless Browser)" : "Manual Upload (or SCREENSHOT_API_URL)";
      const emailText = data.emailConfigured
        ? `Configured (${data.emailProvider}) → ${data.notificationTarget}`
        : `Not configured (${data.notificationTarget})`;
      const accessText = data.authRequired ? "Protected (Session Login)" : "Temporary Dev (Open)";
      const supaMissing = [];
      if (!data.hasSupabaseUrl) supaMissing.push("SUPABASE_URL");
      if (!data.hasSupabaseServiceKey) supaMissing.push("SUPABASE_SERVICE_ROLE_KEY");
      if (storageIndicator) {
        storageIndicator.textContent = data.databaseReady
          ? `DB: ${modeText}`
          : `DB: Missing ${supaMissing.join(" & ") || "Supabase Env"}`;
      }
      if (settingsInfoGrid) {
        const supaStatusText = data.supabaseConfigured
          ? "Connected (Database + Storage)"
          : data.supabaseInitError
            ? `Invalid config (${data.supabaseInitError})`
            : supaMissing.length
              ? `Missing in Vercel: ${supaMissing.join(", ")}`
              : "Using local SQLite";
        settingsInfoGrid.innerHTML = `
          <div class="setting-box"><span>Active Database</span><strong>${escapeHtml(modeText)}</strong></div>
          <div class="setting-box"><span>Supabase Cloud Status</span><strong>${escapeHtml(supaStatusText)}</strong></div>
          <div class="setting-box"><span>Email Notification</span><strong>${escapeHtml(emailText)}</strong></div>
          <div class="setting-box"><span>Homepage Screenshot Engine</span><strong>${escapeHtml(shotText)}</strong></div>
          <div class="setting-box"><span>Admin Access Mode</span><strong>${escapeHtml(accessText)}</strong></div>
          <div class="setting-box"><span>Project Limit</span><strong>Unlimited</strong></div>
        `;
      }
      return data;
    } catch {
      if (storageIndicator) storageIndicator.textContent = "Server unreachable";
      return null;
    }
  };

  /* ========================================================================
     LOAD & RENDER PROJECTS
     ======================================================================== */
  const loadProjects = async () => {
    try {
      const res = await fetch("/api/admin/projects", { cache: "no-store" });
      if (res.status === 401) {
        showAuthGate();
        return;
      }
      if (res.status === 503) {
        const errData = await res.json().catch(() => ({}));
        const msg =
          errData.error ||
          "Database is not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in Vercel Environment Variables.";
        if (overviewRecentList) {
          overviewRecentList.innerHTML = `<div class="empty-admin-box">${escapeHtml(msg)}</div>`;
        }
        if (projectsListEl) {
          projectsListEl.innerHTML = `<div class="empty-admin-box">${escapeHtml(msg)}</div>`;
        }
        return;
      }
      if (!res.ok) throw new Error("Failed to fetch projects");
      const data = await res.json();
      allProjects = Array.isArray(data.projects) ? data.projects : [];
      const stats = data.stats || { total: 0, published: 0, draft: 0 };

      if (statTotal) statTotal.textContent = String(stats.total);
      if (statPublished) statPublished.textContent = String(stats.published);
      if (statDraft) statDraft.textContent = String(stats.draft);

      renderOverviewRecent();
      renderProjectsList();
    } catch (err) {
      showToast(err.message || "Unable to load projects from database.", true);
    }
  };

  const renderOverviewRecent = () => {
    if (!overviewRecentList) return;
    if (!allProjects.length) {
      overviewRecentList.innerHTML = `
        <div class="empty-admin-box">
          No projects in the database yet. Click <strong>+ Add Project</strong> to create your first draft or published project.
        </div>
      `;
      return;
    }

    const recent = allProjects.slice(0, 6);
    overviewRecentList.innerHTML = recent
      .map(
        (p) => `
        <div class="recent-row">
          <div class="recent-left">
            ${
              p.thumbnail_url
                ? `<img class="recent-thumb" src="${escapeHtml(p.thumbnail_url)}" alt="" />`
                : `<span class="recent-thumb-fallback">NO IMG</span>`
            }
            <div>
              <p class="recent-title">${escapeHtml(p.title)}</p>
              <span class="recent-meta">${escapeHtml(p.category)} · /projects/${escapeHtml(p.slug)}</span>
            </div>
          </div>
          <div class="badges-row">
            <span class="status-badge ${p.status === "published" ? "status-badge--published" : "status-badge--draft"}">${escapeHtml(p.status)}</span>
            <button type="button" class="btn-mini" data-edit-id="${escapeHtml(p.id)}">Edit</button>
          </div>
        </div>
      `
      )
      .join("");

    overviewRecentList.querySelectorAll("[data-edit-id]").forEach((btn) => {
      btn.addEventListener("click", () => startEditProject(btn.dataset.editId));
    });
  };

  const setFilter = (filter) => {
    activeFilter = filter;
    filterPills.forEach((pill) => pill.classList.toggle("is-active", pill.dataset.filter === filter));
    renderProjectsList();
  };

  filterPills.forEach((pill) => {
    pill.addEventListener("click", () => setFilter(pill.dataset.filter));
  });

  if (searchInput) {
    searchInput.addEventListener("input", renderProjectsList);
  }

  function renderProjectsList() {
    if (!projectsListEl) return;
    const query = (searchInput?.value || "").trim().toLowerCase();

    const filtered = allProjects.filter((p) => {
      if (activeFilter === "published" && p.status !== "published") return false;
      if (activeFilter === "draft" && p.status !== "draft") return false;
      if (activeFilter === "featured" && !p.is_featured) return false;
      if (query) {
        const hay = `${p.title} ${p.category} ${p.slug}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });

    if (!filtered.length) {
      projectsListEl.innerHTML = `<div class="empty-admin-box">No matching projects found.</div>`;
      return;
    }

    const canReorder = !query && activeFilter === "all";

    projectsListEl.innerHTML = filtered
      .map(
        (p, idx) => `
        <article class="admin-project-item">
          ${
            p.thumbnail_url
              ? `<img class="admin-item-thumb" src="${escapeHtml(p.thumbnail_url)}" alt="${escapeHtml(p.title)} thumbnail" />`
              : `<div class="admin-thumb-fallback">No Thumbnail</div>`
          }
          <div class="admin-item-info">
            <div class="badges-row">
              <span class="status-badge ${p.status === "published" ? "status-badge--published" : "status-badge--draft"}">${escapeHtml(p.status)}</span>
              ${p.is_featured ? '<span class="status-badge status-badge--published">Featured</span>' : ""}
              <span class="slug-pill">${escapeHtml(p.category)} · #${idx + 1}</span>
            </div>
            <h3>${escapeHtml(p.title)}</h3>
            <p>${escapeHtml(p.short_description)}</p>
            <span class="slug-pill">Slug: ${escapeHtml(p.slug)}</span>
          </div>
          <div class="admin-item-actions">
            ${
              canReorder
                ? `<button type="button" class="btn-mini" data-move-up="${escapeHtml(p.id)}" ${idx === 0 ? "disabled" : ""} title="Move up">↑</button>
                   <button type="button" class="btn-mini" data-move-down="${escapeHtml(p.id)}" ${idx === filtered.length - 1 ? "disabled" : ""} title="Move down">↓</button>`
                : ""
            }
            <button type="button" class="btn-mini ${p.is_featured ? "is-on" : ""}" data-toggle-featured="${escapeHtml(p.id)}">
              ${p.is_featured ? "Featured ★" : "Feature"}
            </button>
            <button type="button" class="btn-mini ${p.status === "published" ? "is-on" : ""}" data-toggle-status="${escapeHtml(p.id)}">
              ${p.status === "published" ? "Unpublish" : "Publish"}
            </button>
            <button type="button" class="btn-mini" data-edit-id="${escapeHtml(p.id)}">Edit</button>
            <button type="button" class="btn-mini btn-mini--danger" data-delete-id="${escapeHtml(p.id)}">Delete</button>
          </div>
        </article>
      `
      )
      .join("");

    projectsListEl.querySelectorAll("[data-edit-id]").forEach((btn) => {
      btn.addEventListener("click", () => startEditProject(btn.dataset.editId));
    });
    projectsListEl.querySelectorAll("[data-toggle-status]").forEach((btn) => {
      btn.addEventListener("click", () => toggleStatus(btn.dataset.toggleStatus));
    });
    projectsListEl.querySelectorAll("[data-toggle-featured]").forEach((btn) => {
      btn.addEventListener("click", () => toggleFeatured(btn.dataset.toggleFeatured));
    });
    projectsListEl.querySelectorAll("[data-delete-id]").forEach((btn) => {
      btn.addEventListener("click", () => promptDelete(btn.dataset.deleteId));
    });
    projectsListEl.querySelectorAll("[data-move-up]").forEach((btn) => {
      btn.addEventListener("click", () => moveProject(btn.dataset.moveUp, -1));
    });
    projectsListEl.querySelectorAll("[data-move-down]").forEach((btn) => {
      btn.addEventListener("click", () => moveProject(btn.dataset.moveDown, 1));
    });
  }

  /* ========================================================================
     ADD / EDIT FORM, AUTOMATIC SCREENSHOT CAPTURE & MANUAL UPLOAD
     ======================================================================== */
  const syncScreenshotButtons = () => {
    const hasLiveUrl = isValidHttpUrl(fieldLiveUrl.value);
    captureScreenshotBtn.hidden = !hasLiveUrl;
    regenScreenshotBtn.hidden = !hasLiveUrl;
  };

  const setScreenshotError = (message = "", suggestManual = true) => {
    if (!message) {
      thumbErrorBox.hidden = true;
      thumbErrorText.textContent = "";
      return;
    }
    thumbErrorText.textContent = suggestManual
      ? `${message} You can retry or upload a thumbnail image manually.`
      : message;
    thumbErrorBox.hidden = false;
  };

  const renderThumbPreview = (url) => {
    fieldThumbUrl.value = url || "";
    if (url) {
      thumbPreviewImg.src = url;
      thumbPreviewWrap.hidden = false;
    } else {
      thumbPreviewImg.src = "";
      thumbPreviewWrap.hidden = true;
    }
    syncScreenshotButtons();
  };

  const renderGalleryPreviews = () => {
    galleryPreviewGrid.innerHTML = galleryUrls
      .map(
        (url, idx) => `
        <div class="gallery-thumb-card">
          <img src="${escapeHtml(url)}" alt="Gallery image ${idx + 1}" />
          <button type="button" class="gallery-remove-btn" data-remove-gallery="${idx}" aria-label="Remove image">✕</button>
        </div>
      `
      )
      .join("");

    galleryPreviewGrid.querySelectorAll("[data-remove-gallery]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const index = Number(btn.dataset.removeGallery);
        galleryUrls.splice(index, 1);
        renderGalleryPreviews();
      });
    });
  };

  const triggerScreenshotCapture = async ({ force = false } = {}) => {
    const url = fieldLiveUrl.value.trim();
    if (!isValidHttpUrl(url)) {
      if (force) {
        setScreenshotError("Enter a valid public HTTP or HTTPS Live Website URL first.");
      }
      return null;
    }

    if (!force && manualThumbUploaded && fieldThumbUrl.value) {
      return fieldThumbUrl.value;
    }
    if (!force && url === lastAutoCapturedUrl && fieldThumbUrl.value) {
      return fieldThumbUrl.value;
    }

    if (inFlightScreenshotPromise) {
      return inFlightScreenshotPromise;
    }

    setScreenshotError("");
    thumbSpinner.hidden = false;
    thumbUploadStatus.textContent = "Fetching website preview metadata / capturing portrait preview…";
    captureScreenshotBtn.disabled = true;
    regenScreenshotBtn.disabled = true;
    retryScreenshotBtn.disabled = true;

    inFlightScreenshotPromise = (async () => {
      try {
        const res = await fetch("/api/admin/screenshot", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            url,
            slug: slugify(fieldSlug.value || fieldTitle.value) || "website",
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          const error = new Error(data.error || "Automatic website preview generation failed.");
          error.status = res.status;
          throw error;
        }

        manualThumbUploaded = false;
        lastAutoCapturedUrl = url;
        renderThumbPreview(data.url);
        if (!fieldTitle.value.trim() && data.pageTitle) {
          fieldTitle.value = data.pageTitle;
          if (!slugManuallyEdited && !fieldSlug.value.trim()) {
            fieldSlug.value = slugify(data.pageTitle);
          }
        }
        if (!fieldShortDesc.value.trim() && data.pageDescription) {
          fieldShortDesc.value = data.pageDescription;
        }
        const previewMsg =
          data.source === "metadata"
            ? "Website preview image fetched from metadata and saved."
            : "Portrait website screenshot captured and saved.";
        thumbUploadStatus.textContent = previewMsg;
        showToast(previewMsg);
        return data.url;
      } catch (err) {
        thumbUploadStatus.textContent =
          err.status === 503
            ? "Permanent Supabase storage must be configured before saving thumbnails on Vercel."
            : "Automatic screenshot could not be captured.";
        setScreenshotError(err.message, err.status !== 503);
        return null;
      } finally {
        thumbSpinner.hidden = true;
        captureScreenshotBtn.disabled = false;
        regenScreenshotBtn.disabled = false;
        retryScreenshotBtn.disabled = false;
        inFlightScreenshotPromise = null;
      }
    })();

    return inFlightScreenshotPromise;
  };

  function resetForm() {
    projectForm.reset();
    fieldId.value = "";
    galleryUrls = [];
    slugManuallyEdited = false;
    clearTimeout(liveUrlDebounceTimer);
    manualThumbUploaded = false;
    lastAutoCapturedUrl = "";
    fieldOrder.value = String(allProjects.length + 1);
    setScreenshotError("");
    thumbSpinner.hidden = true;
    renderThumbPreview("");
    renderGalleryPreviews();
    thumbUploadStatus.textContent =
      "Enter a Live Website URL above to automatically fetch metadata preview (og:image) or capture a portrait screenshot, or upload manually.";
    galleryUploadStatus.textContent = "Select one or more additional screenshots.";
    formHeading.textContent = "Add New Project";
    syncScreenshotButtons();
  }

  function startEditProject(id) {
    const project = allProjects.find((p) => p.id === id);
    if (!project) return;

    fieldId.value = project.id;
    fieldTitle.value = project.title;
    fieldSlug.value = project.slug;
    slugManuallyEdited = true;
    fieldShortDesc.value = project.short_description;
    fieldFullDesc.value = project.full_description;
    fieldCategory.value = project.category;
    fieldCompletionDate.value = project.completion_date || "";
    fieldLiveUrl.value = project.live_url || "";
    fieldGithubUrl.value = project.github_url || "";
    fieldTechnologies.value = (project.technologies || []).join(", ");
    fieldOrder.value = String(project.display_order || 0);
    fieldFeatured.checked = Boolean(project.is_featured);
    fieldStatus.value = project.status;

    manualThumbUploaded = false;
    lastAutoCapturedUrl = project.thumbnail_url ? (project.live_url || "").trim() : "";
    setScreenshotError("");
    thumbSpinner.hidden = true;
    renderThumbPreview(project.thumbnail_url || "");
    galleryUrls = Array.isArray(project.gallery_images) ? [...project.gallery_images] : [];
    renderGalleryPreviews();
    thumbUploadStatus.textContent = project.thumbnail_url
      ? "Preview attached. Change the Live Website URL, regenerate preview, or upload an image manually."
      : "Enter a Live Website URL above to auto-fetch metadata / portrait preview or upload manually.";
    formHeading.textContent = `Edit Project: ${project.title}`;
    syncScreenshotButtons();

    switchView("add");
  }

  fieldTitle.addEventListener("input", () => {
    if (!slugManuallyEdited) {
      fieldSlug.value = slugify(fieldTitle.value);
    }
  });

  fieldSlug.addEventListener("input", () => {
    slugManuallyEdited = fieldSlug.value.trim().length > 0;
  });

  // Trigger auto-capture when Live Website URL is entered, pasted, or changed
  const scheduleLiveUrlCapture = (delayMs = 650) => {
    clearTimeout(liveUrlDebounceTimer);
    syncScreenshotButtons();
    const raw = fieldLiveUrl.value.trim();
    if (!isValidHttpUrl(raw)) return;
    if (manualThumbUploaded) return;
    liveUrlDebounceTimer = setTimeout(() => {
      triggerScreenshotCapture({ force: false });
    }, delayMs);
  };

  fieldLiveUrl.addEventListener("input", () => scheduleLiveUrlCapture(650));
  fieldLiveUrl.addEventListener("paste", () => scheduleLiveUrlCapture(120));
  fieldLiveUrl.addEventListener("change", () => scheduleLiveUrlCapture(0));

  captureScreenshotBtn.addEventListener("click", () => triggerScreenshotCapture({ force: true }));
  regenScreenshotBtn.addEventListener("click", () => triggerScreenshotCapture({ force: true }));
  retryScreenshotBtn.addEventListener("click", () => triggerScreenshotCapture({ force: true }));

  const uploadImageFile = async (file) => {
    const res = await fetch("/api/admin/upload", {
      method: "POST",
      headers: {
        "Content-Type": file.type || "application/octet-stream",
        "X-Filename": file.name || "image.png",
      },
      body: file,
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || "Image upload failed.");
    }
    return data.url;
  };

  fieldThumbFile.addEventListener("change", async () => {
    const file = fieldThumbFile.files?.[0];
    if (!file) return;
    setScreenshotError("");
    thumbUploadStatus.textContent = `Uploading ${file.name}…`;
    try {
      const url = await uploadImageFile(file);
      manualThumbUploaded = true;
      renderThumbPreview(url);
      thumbUploadStatus.textContent = `Uploaded manually: ${file.name}`;
    } catch (err) {
      thumbUploadStatus.textContent = err.message;
      showToast(err.message, true);
    } finally {
      fieldThumbFile.value = "";
    }
  });

  removeThumbBtn.addEventListener("click", () => {
    manualThumbUploaded = false;
    lastAutoCapturedUrl = "";
    renderThumbPreview("");
    thumbUploadStatus.textContent = "Thumbnail removed. Auto-capture from Live Website URL or upload manually.";
  });

  fieldGalleryFiles.addEventListener("change", async () => {
    const files = Array.from(fieldGalleryFiles.files || []);
    if (!files.length) return;
    galleryUploadStatus.textContent = `Uploading ${files.length} image(s)…`;
    try {
      for (const file of files) {
        const url = await uploadImageFile(file);
        galleryUrls.push(url);
      }
      renderGalleryPreviews();
      galleryUploadStatus.textContent = `${galleryUrls.length} gallery image(s) attached.`;
    } catch (err) {
      galleryUploadStatus.textContent = err.message;
      showToast(err.message, true);
    } finally {
      fieldGalleryFiles.value = "";
    }
  });

  const submitProjectForm = async (forcedStatus) => {
    const rawLiveUrl = fieldLiveUrl.value.trim();
    if (rawLiveUrl && !isValidHttpUrl(rawLiveUrl)) {
      showToast("Please enter a valid Live Website URL starting with http:// or https://.", true);
      fieldLiveUrl.focus();
      return;
    }

    // If a screenshot capture is in flight, wait for it so the thumbnail attaches cleanly
    if (inFlightScreenshotPromise) {
      await inFlightScreenshotPromise;
    }

    // If no thumbnail yet and a valid Live URL was provided, attempt auto-capture once before save
    if (!fieldThumbUrl.value.trim() && isValidHttpUrl(fieldLiveUrl.value) && !manualThumbUploaded) {
      await triggerScreenshotCapture({ force: false });
    }

    const id = fieldId.value.trim();
    const payload = {
      title: fieldTitle.value.trim(),
      slug: slugify(fieldSlug.value || fieldTitle.value),
      short_description: fieldShortDesc.value.trim(),
      full_description: fieldFullDesc.value.trim(),
      category: fieldCategory.value.trim(),
      thumbnail_url: fieldThumbUrl.value.trim() || null,
      gallery_images: galleryUrls,
      live_url: fieldLiveUrl.value.trim(),
      github_url: fieldGithubUrl.value.trim(),
      technologies: fieldTechnologies.value.trim(),
      completion_date: fieldCompletionDate.value.trim(),
      is_featured: fieldFeatured.checked,
      status: forcedStatus || fieldStatus.value,
      display_order: Number(fieldOrder.value || 0),
      auto_screenshot: false,
    };

    try {
      const endpoint = id ? `/api/admin/projects/${encodeURIComponent(id)}` : "/api/admin/projects";
      const method = id ? "PUT" : "POST";

      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to save project.");
      }

      showToast(
        payload.status === "published"
          ? `"${data.project.title}" published to your public portfolio.`
          : `"${data.project.title}" saved as a draft.`
      );
      await loadProjects();
      resetForm();
      switchView(payload.status === "published" ? "published" : "drafts");
    } catch (err) {
      showToast(err.message, true);
    }
  };

  saveDraftBtn.addEventListener("click", () => submitProjectForm("draft"));
  publishProjectBtn.addEventListener("click", () => submitProjectForm("published"));
  projectForm.addEventListener("submit", (e) => {
    e.preventDefault();
    submitProjectForm(fieldStatus.value);
  });

  const cancelAndBack = () => {
    resetForm();
    switchView("all");
  };
  cancelFormBtn.addEventListener("click", cancelAndBack);
  cancelFormTop.addEventListener("click", cancelAndBack);

  /* ========================================================================
     QUICK STATUS, FEATURED, REORDER & DELETE
     ======================================================================== */
  async function toggleStatus(id) {
    try {
      const res = await fetch(`/api/admin/projects/${encodeURIComponent(id)}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update status.");
      showToast(`"${data.project.title}" is now ${data.project.status}.`);
      await loadProjects();
    } catch (err) {
      showToast(err.message, true);
    }
  }

  async function toggleFeatured(id) {
    try {
      const res = await fetch(`/api/admin/projects/${encodeURIComponent(id)}/featured`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update featured flag.");
      showToast(
        data.project.is_featured
          ? `"${data.project.title}" marked as featured.`
          : `"${data.project.title}" removed from featured.`
      );
      await loadProjects();
    } catch (err) {
      showToast(err.message, true);
    }
  }

  async function moveProject(id, delta) {
    const index = allProjects.findIndex((p) => p.id === id);
    const swapIndex = index + delta;
    if (index < 0 || swapIndex < 0 || swapIndex >= allProjects.length) return;

    const reordered = [...allProjects];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(swapIndex, 0, moved);

    try {
      const res = await fetch("/api/admin/projects/reorder", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderedIds: reordered.map((p) => p.id) }),
      });
      if (!res.ok) throw new Error("Failed to save project order.");
      await loadProjects();
      showToast("Project display order updated.");
    } catch (err) {
      showToast(err.message, true);
    }
  }

  function promptDelete(id) {
    const project = allProjects.find((p) => p.id === id);
    if (!project) return;
    pendingDeleteType = "project";
    pendingDeleteId = id;
    deleteModalMsg.textContent = `Are you sure you want to permanently delete "${project.title}"? This cannot be undone.`;
    deleteModal.hidden = false;
  }

  function promptDeleteEnquiry(id) {
    const enquiry = allEnquiries.find((e) => e.id === id);
    if (!enquiry) return;
    pendingDeleteType = "enquiry";
    pendingDeleteId = id;
    deleteModalMsg.textContent = `Are you sure you want to permanently delete the enquiry from "${enquiry.client_name}"?`;
    deleteModal.hidden = false;
  }

  const closeDeleteModal = () => {
    pendingDeleteId = null;
    deleteModal.hidden = true;
  };

  document.querySelectorAll("[data-close-delete]").forEach((el) => {
    el.addEventListener("click", closeDeleteModal);
  });

  confirmDeleteBtn.addEventListener("click", async () => {
    if (!pendingDeleteId) return;
    try {
      const endpoint =
        pendingDeleteType === "enquiry"
          ? `/api/admin/enquiries/${encodeURIComponent(pendingDeleteId)}`
          : `/api/admin/projects/${encodeURIComponent(pendingDeleteId)}`;

      const res = await fetch(endpoint, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Delete failed.");
      closeDeleteModal();
      if (pendingDeleteType === "enquiry") {
        closeEnquiryModal();
        showToast("Enquiry deleted permanently.");
        await loadEnquiries();
      } else {
        showToast("Project deleted permanently.");
        await loadProjects();
      }
    } catch (err) {
      showToast(err.message, true);
    }
  });

  /* ========================================================================
     CLIENT ENQUIRIES MANAGEMENT
     ======================================================================== */
  const ENQUIRY_STATUS_LABELS = {
    new: "New",
    contacted: "Contacted",
    in_progress: "In Progress",
    completed: "Completed",
  };

  const formatDateTime = (iso) => {
    try {
      return new Date(iso).toLocaleString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return iso || "";
    }
  };

  const loadEnquiries = async () => {
    try {
      const res = await fetch("/api/admin/enquiries", { cache: "no-store" });
      if (res.status === 401) {
        showAuthGate();
        return;
      }
      if (res.status === 503) {
        const errData = await res.json().catch(() => ({}));
        if (adminEnquiriesList) {
          adminEnquiriesList.innerHTML = `<div class="empty-admin-box">${escapeHtml(
            errData.error || "Database not configured in Vercel Environment Variables."
          )}</div>`;
        }
        return;
      }
      if (!res.ok) throw new Error("Failed to load enquiries");
      const data = await res.json();
      allEnquiries = Array.isArray(data.enquiries) ? data.enquiries : [];
      const stats = data.stats || { total: 0, new: 0 };

      if (statEnquiries) statEnquiries.textContent = String(stats.total);
      if (statEnquiriesNew) statEnquiriesNew.textContent = `${stats.new} new`;
      if (navEnquiriesBadge) {
        navEnquiriesBadge.textContent = String(stats.new);
        navEnquiriesBadge.hidden = stats.new <= 0;
      }

      renderEnquiriesList();
    } catch (err) {
      showToast(err.message || "Unable to load enquiries.", true);
    }
  };

  function renderEnquiriesList() {
    if (!adminEnquiriesList) return;
    const query = (enquirySearchInput?.value || "").trim().toLowerCase();

    const filtered = allEnquiries.filter((e) => {
      if (activeEnquiryFilter !== "all" && e.status !== activeEnquiryFilter) return false;
      if (query) {
        const hay = `${e.client_name} ${e.email} ${e.mobile_number || ""} ${e.project_type} ${e.project_description}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });

    if (!filtered.length) {
      adminEnquiriesList.innerHTML = `<div class="empty-admin-box">No client enquiries found.</div>`;
      return;
    }

    adminEnquiriesList.innerHTML = filtered
      .map(
        (e) => `
        <article class="admin-enquiry-item">
          <div class="enquiry-item-top">
            <div>
              <div class="badges-row">
                <span class="enquiry-status-badge enquiry-status--${escapeHtml(e.status)}">${escapeHtml(
                  ENQUIRY_STATUS_LABELS[e.status] || e.status
                )}</span>
                <span class="slug-pill">${escapeHtml(e.project_type)}</span>
                ${e.attachment_url ? '<span class="slug-pill">📎 Attachment</span>' : ""}
              </div>
              <h3 class="enquiry-item-title">${escapeHtml(e.client_name)}</h3>
              <a class="enquiry-item-email" href="mailto:${escapeHtml(e.email)}">${escapeHtml(e.email)}</a>
              <div class="enquiry-contact-row">
                <span class="enquiry-mobile-value">${
                  e.mobile_number ? `📞 ${escapeHtml(e.mobile_number)}` : "Mobile: Not provided"
                }</span>
                ${
                  e.mobile_number
                    ? `<button type="button" class="btn-mini" data-copy-mobile="${escapeHtml(e.mobile_number)}">Copy Number</button>`
                    : ""
                }
              </div>
            </div>
            <span class="slug-pill">${escapeHtml(formatDateTime(e.created_at))}</span>
          </div>

          <p class="enquiry-item-desc">${escapeHtml(
            e.project_description.length > 220
              ? e.project_description.slice(0, 220) + "…"
              : e.project_description
          )}</p>

          <div class="enquiry-item-footer">
            <div class="badges-row">
              <label class="sr-only" for="status-${escapeHtml(e.id)}">Update status</label>
              <select class="enquiry-status-select" id="status-${escapeHtml(e.id)}" data-enquiry-status="${escapeHtml(e.id)}">
                <option value="new" ${e.status === "new" ? "selected" : ""}>New</option>
                <option value="contacted" ${e.status === "contacted" ? "selected" : ""}>Contacted</option>
                <option value="in_progress" ${e.status === "in_progress" ? "selected" : ""}>In Progress</option>
                <option value="completed" ${e.status === "completed" ? "selected" : ""}>Completed</option>
              </select>
              <span class="slug-pill">Email: ${escapeHtml(e.email_notification_status)}</span>
            </div>

            <div class="admin-item-actions">
              <button type="button" class="btn-mini" data-view-enquiry="${escapeHtml(e.id)}">View Full Enquiry</button>
              <button type="button" class="btn-mini btn-mini--danger" data-delete-enquiry="${escapeHtml(e.id)}">Delete</button>
            </div>
          </div>
        </article>
      `
      )
      .join("");

    adminEnquiriesList.querySelectorAll("[data-enquiry-status]").forEach((sel) => {
      sel.addEventListener("change", () => updateEnquiryStatus(sel.dataset.enquiryStatus, sel.value));
    });
    adminEnquiriesList.querySelectorAll("[data-view-enquiry]").forEach((btn) => {
      btn.addEventListener("click", () => openEnquiryModal(btn.dataset.viewEnquiry));
    });
    adminEnquiriesList.querySelectorAll("[data-delete-enquiry]").forEach((btn) => {
      btn.addEventListener("click", () => promptDeleteEnquiry(btn.dataset.deleteEnquiry));
    });
    adminEnquiriesList.querySelectorAll("[data-copy-mobile]").forEach((btn) => {
      btn.addEventListener("click", () => copyMobileNumber(btn.dataset.copyMobile, btn));
    });
  }

  async function copyMobileNumber(number, buttonEl) {
    if (!number) return;
    try {
      await navigator.clipboard.writeText(number);
      const original = buttonEl.textContent;
      buttonEl.textContent = "Copied";
      showToast(`Copied mobile number: ${number}`);
      setTimeout(() => {
        buttonEl.textContent = original;
      }, 1800);
    } catch {
      showToast(`Mobile number: ${number}`);
    }
  }

  async function updateEnquiryStatus(id, nextStatus) {
    try {
      const res = await fetch(`/api/admin/enquiries/${encodeURIComponent(id)}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update enquiry status.");
      showToast(`Enquiry status updated to "${ENQUIRY_STATUS_LABELS[nextStatus] || nextStatus}".`);
      await loadEnquiries();
    } catch (err) {
      showToast(err.message, true);
    }
  }

  function openEnquiryModal(id) {
    const enquiry = allEnquiries.find((e) => e.id === id);
    if (!enquiry || !enquiryModal) return;

    activeEnquiryModalId = enquiry.id;
    enquiryModalDate.textContent = `SUBMITTED ${formatDateTime(enquiry.created_at)}`;
    enquiryModalTitle.textContent = enquiry.client_name;
    enquiryModalEmail.textContent = enquiry.email;
    enquiryModalEmail.href = `mailto:${enquiry.email}`;
    if (enquiryModalMobile) {
      enquiryModalMobile.textContent = enquiry.mobile_number || "Not provided";
    }
    if (copyEnquiryMobileBtn) {
      if (enquiry.mobile_number) {
        copyEnquiryMobileBtn.hidden = false;
        copyEnquiryMobileBtn.textContent = "Copy";
        copyEnquiryMobileBtn.onclick = () => copyMobileNumber(enquiry.mobile_number, copyEnquiryMobileBtn);
      } else {
        copyEnquiryMobileBtn.hidden = true;
      }
    }
    enquiryModalType.textContent = enquiry.project_type;
    enquiryModalNotify.textContent =
      enquiry.email_notification_status === "sent"
        ? "Sent to whalerex350@gmail.com"
        : enquiry.email_notification_status === "failed"
          ? `Failed (${enquiry.email_notification_error || "error"})`
          : "Not configured on server";
    enquiryModalDesc.textContent = enquiry.project_description;
    enquiryModalStatus.value = enquiry.status;

    if (enquiry.attachment_url) {
      const isImage = (enquiry.attachment_mime || "").startsWith("image/") || /\.(png|jpe?g|webp|gif|avif)$/i.test(enquiry.attachment_url);
      enquiryModalAttachmentWrap.hidden = false;
      enquiryModalAttachmentPreview.innerHTML = isImage
        ? `<img src="${escapeHtml(enquiry.attachment_url)}" alt="${escapeHtml(enquiry.attachment_name || "Client attachment")}" />
           <div style="margin-top:0.5rem;"><a class="enquiry-attachment-link" href="${escapeHtml(enquiry.attachment_url)}" target="_blank" rel="noopener noreferrer">Open / Download ${escapeHtml(enquiry.attachment_name || "Attachment")} ↗</a></div>`
        : `<a class="enquiry-attachment-link" href="${escapeHtml(enquiry.attachment_url)}" target="_blank" rel="noopener noreferrer">📎 ${escapeHtml(enquiry.attachment_name || "Download Attachment")} ↗</a>`;
    } else {
      enquiryModalAttachmentWrap.hidden = true;
      enquiryModalAttachmentPreview.innerHTML = "";
    }

    enquiryModal.hidden = false;
  }

  function closeEnquiryModal() {
    if (!enquiryModal) return;
    activeEnquiryModalId = null;
    enquiryModal.hidden = true;
  }

  document.querySelectorAll("[data-close-enquiry-modal]").forEach((el) => {
    el.addEventListener("click", closeEnquiryModal);
  });
  if (closeEnquiryModalBtn) closeEnquiryModalBtn.addEventListener("click", closeEnquiryModal);

  if (enquiryModalStatus) {
    enquiryModalStatus.addEventListener("change", () => {
      if (activeEnquiryModalId) {
        updateEnquiryStatus(activeEnquiryModalId, enquiryModalStatus.value);
      }
    });
  }

  if (enquiryModalDeleteBtn) {
    enquiryModalDeleteBtn.addEventListener("click", () => {
      if (activeEnquiryModalId) {
        promptDeleteEnquiry(activeEnquiryModalId);
      }
    });
  }

  enquiryFilterPills.forEach((pill) => {
    pill.addEventListener("click", () => {
      activeEnquiryFilter = pill.dataset.enquiryFilter;
      enquiryFilterPills.forEach((p) => p.classList.toggle("is-active", p === pill));
      renderEnquiriesList();
    });
  });

  if (enquirySearchInput) {
    enquirySearchInput.addEventListener("input", renderEnquiriesList);
  }

  /* ========================================================================
     ADMIN SESSION GATE & INITIALIZATION
     ======================================================================== */
  function showAuthGate(message = "", isError = true) {
    if (adminShell) adminShell.hidden = true;
    if (authGate) authGate.hidden = false;
    if (authError) {
      authError.hidden = !message;
      authError.classList.toggle("is-error", isError);
      authError.textContent = message;
    }
    if (authUsername) authUsername.focus();
  }

  function showDashboard(session) {
    if (authGate) authGate.hidden = true;
    if (adminShell) adminShell.hidden = false;
    if (adminLogoutBtn) adminLogoutBtn.hidden = !session.authRequired;
    if (adminAccessPill) {
      adminAccessPill.textContent = session.authRequired
        ? `PROTECTED · ${session.username || "ADMIN"}`
        : "DEV MODE · NO AUTH";
    }
    loadHealth();
    loadProjects();
    loadEnquiries();
  }

  async function initAdminSession() {
    try {
      const res = await fetch("/api/admin/session", { cache: "no-store" });
      const session = await res.json();
      if (session.authenticated) {
        showDashboard(session);
      } else if (!session.configured) {
        showAuthGate(
          "Admin credentials are not configured on the server. Set ADMIN_USERNAME, ADMIN_PASSWORD, and ADMIN_SESSION_SECRET."
        );
      } else {
        showAuthGate();
      }
    } catch {
      showAuthGate("Unable to verify admin session.");
    }
  }

  if (authForm) {
    authForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      const username = (authUsername?.value || "").trim();
      const password = authPassword?.value || "";
      if (!username || !password) {
        showAuthGate("Please enter both username and password.");
        return;
      }
      if (authSubmitBtn) authSubmitBtn.disabled = true;
      try {
        const res = await fetch("/api/admin/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ username, password }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Sign in failed.");
        }
        if (authPassword) authPassword.value = "";
        showDashboard({ authRequired: true, authenticated: true, username: data.username });
      } catch (err) {
        showAuthGate(err.message || "Invalid credentials.");
      } finally {
        if (authSubmitBtn) authSubmitBtn.disabled = false;
      }
    });
  }

  if (adminLogoutBtn) {
    adminLogoutBtn.addEventListener("click", async () => {
      try {
        await fetch("/api/admin/logout", { method: "POST" });
      } catch {
        // Ignore
      }
      allProjects = [];
      allEnquiries = [];
      setSidebarOpen(false);
      closeEnquiryModal();
      showAuthGate("Signed out securely.", false);
    });
  }

  initAdminSession();
})();
