(() => {
  const authView = document.getElementById("authView");
  const appView = document.getElementById("appView");
  const appNotice = document.getElementById("appNotice");
  const sectionTitles = {
    overview: "Overview",
    bookings: "Bookings",
    customers: "Customers",
    pricing: "Pricing",
    catalog: "Service catalog",
    warranties: "Warranties",
    about: "About Me",
    inbox: "Inbox"
  };
  const bookingStatuses = ["Request received", "Confirmed", "In progress", "Ready for pickup", "Completed", "Cancelled", "Repair declined"];
  let bookingData = [];
  let customerData = [];
  let messageData = [];
  let priceData = [];
  let catalogData = [];
  let catalogModelImages = [];
  let catalogDirectory = [];
  let dashboardData = null;
  let currentSection = "overview";
  document.querySelector(".catalog-export-button").href = window.hfmApiUrl("/api/admin/services/export");

  const money = value => new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0
  }).format(Number(value) || 0);
  const date = value => value ? new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric"
  }).format(new Date(value)) : "—";
  const esc = value => String(value ?? "");

  async function request(url, options = {}) {
    const { responseType, ...fetchOptions } = options;
    const token = await window.Clerk.session.getToken({ template: window.hfmClerkJwtTemplate });
    if (!token) {
      throw new Error("Your Clerk session has expired. Please sign in again.");
    }
    const response = await window.hfmFetch(url, {
      credentials: "include",
      ...fetchOptions,
      headers: {
        ...(options.body && !(options.body instanceof FormData) ? { "Content-Type": "application/json" } : {}),
        ...(options.headers || {}),
        Authorization: `Bearer ${token}`
      }
    });
    if (!response.ok) {
      const result = await response.json();
      const error = new Error(result.message || "The request could not be completed.");
      error.status = response.status;
      throw error;
    }
    if (responseType === "blob") return response.blob();
    return response.status === 204 ? {} : response.json();
  }

  function setFormNotice(id, message, type = "") {
    const notice = document.getElementById(id);
    notice.textContent = message;
    notice.className = `form-notice${type ? ` ${type}` : ""}`;
  }

  function setAppNotice(message, type = "") {
    appNotice.textContent = message;
    appNotice.className = `app-notice${type ? ` ${type}` : ""}`;
  }

  function showAuth(message = "") {
    appView.hidden = true;
    authView.hidden = false;
    const signedIn = Boolean(window.Clerk?.isSignedIn);
    document.getElementById("clerkSignIn").hidden = signedIn;
    document.getElementById("authSignOut").hidden = !signedIn;
    if (message) {
      const notice = document.getElementById("loginNotice");
      notice.textContent = message;
      notice.className = "form-notice error";
    }
  }

  function showApp() {
    authView.hidden = true;
    appView.hidden = false;
  }

  function escapeText(value) {
    return esc(value).replace(/[&<>"']/g, character => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[character]);
  }

  function setSection(section) {
    if (!sectionTitles[section]) return;
    currentSection = section;
    document.getElementById("sectionTitle").textContent = sectionTitles[section];
    document.querySelectorAll(".nav-item").forEach(button => button.classList.toggle("active", button.dataset.section === section));
    document.querySelectorAll(".content-section").forEach(panel => {
      const active = panel.dataset.panel === section;
      panel.hidden = !active;
      panel.classList.toggle("active", active);
    });
    closeMenu();
    if (section !== "overview") loadSection(section);
  }

  function closeMenu() {
    document.getElementById("sidebar").classList.remove("open");
    document.getElementById("sidebarScrim").classList.remove("open");
    document.getElementById("menuButton").setAttribute("aria-expanded", "false");
  }

  async function loadDashboard() {
    const result = await request("/api/admin/dashboard");
    dashboardData = result;
    showApp();
    setAppNotice("");
    renderDashboard();
  }

  function renderDashboard() {
    const { stats, recentBookings, monthlyRevenue } = dashboardData;
    document.getElementById("statBookings").textContent = stats.totalBookings.toLocaleString("en-IN");
    document.getElementById("statPending").textContent = stats.pendingBookings.toLocaleString("en-IN");
    document.getElementById("statActive").textContent = stats.activeUsers.toLocaleString("en-IN");
    document.getElementById("statRevenue").textContent = money(stats.revenue);
    document.getElementById("adminName").textContent = window.adminUser?.name || "Admin";
    renderRevenue(monthlyRevenue);
    const list = document.getElementById("recentBookings");
    list.replaceChildren();
    if (!recentBookings.length) {
      list.innerHTML = '<p class="empty-state">No bookings yet.</p>';
      return;
    }
    recentBookings.forEach(booking => {
      const item = document.createElement("div");
      item.className = "recent-item";
      const details = document.createElement("div");
      details.innerHTML = `<strong>${escapeText(booking.reference)} · ${escapeText(booking.customerName)}</strong><span>${escapeText(`${booking.brand} ${booking.model}`)} · ${date(booking.createdAt)}</span>`;
      const status = document.createElement("span");
      status.className = `status-pill${booking.status === "Request received" ? " pending" : ["Cancelled", "Repair declined"].includes(booking.status) ? " cancelled" : ""}`;
      status.textContent = booking.status;
      item.append(details, status);
      list.append(item);
    });
  }

  function renderRevenue(revenueRows) {
    const months = [];
    const now = new Date();
    for (let offset = 5; offset >= 0; offset--) {
      const month = new Date(now.getFullYear(), now.getMonth() - offset, 1);
      months.push({
        year: month.getFullYear(),
        month: month.getMonth() + 1,
        label: new Intl.DateTimeFormat("en-IN", { month: "short" }).format(month),
        value: 0
      });
    }
    (revenueRows || []).forEach(row => {
      const month = months.find(item => item.year === row._id.year && item.month === row._id.month);
      if (month) month.value = row.total;
    });
    const max = Math.max(...months.map(item => item.value), 1);
    const chart = document.getElementById("revenueChart");
    chart.replaceChildren();
    months.forEach(item => {
      const column = document.createElement("div");
      column.className = "chart-month";
      const track = document.createElement("div");
      track.className = "chart-bar-track";
      const bar = document.createElement("div");
      bar.className = "chart-bar";
      bar.style.height = `${item.value ? Math.max(5, item.value / max * 100) : 2}%`;
      bar.title = money(item.value);
      track.append(bar);
      const amount = document.createElement("span");
      amount.className = "chart-value";
      amount.textContent = item.value >= 1000 ? `${(item.value / 1000).toFixed(1)}k` : String(item.value || 0);
      const label = document.createElement("span");
      label.textContent = item.label;
      column.append(track, amount, label);
      chart.append(column);
    });
  }

  function statusClass(status) {
    return status === "Request received" ? "pending" : ["Cancelled", "Repair declined"].includes(status) ? "cancelled" : "";
  }

  async function loadBookings() {
    const result = await request("/api/admin/bookings");
    bookingData = result.bookings;
    renderBookings();
  }

  function renderBookings() {
    const rows = document.getElementById("bookingRows");
    const search = document.getElementById("bookingSearch").value.trim().toLowerCase();
    const filter = document.getElementById("bookingStatus").value;
    rows.replaceChildren();
    const matches = bookingData.filter(booking => {
      const queryMatch = `${booking.reference} ${booking.customerName} ${booking.phone} ${booking.brand} ${booking.model} ${booking.issue}`.toLowerCase().includes(search);
      return queryMatch && (!filter || booking.status === filter);
    });
    matches.forEach(booking => {
      const row = document.createElement("tr");
      row.innerHTML = `
        <td><strong>${escapeText(booking.reference)}</strong><small>${date(booking.createdAt)}</small></td>
        <td><strong>${escapeText(booking.customerName)}</strong><small>${escapeText(booking.phone)}</small></td>
        <td><strong>${escapeText(`${booking.brand} ${booking.model}`)}</strong><small>${escapeText(booking.issue)}${booking.warrantyQuality ? ` · ${escapeText(booking.warrantyQuality)}` : ""}</small></td>
        <td>${escapeText(booking.slot)}</td>`;
      const statusCell = document.createElement("td");
      const statusSelect = document.createElement("select");
      statusSelect.setAttribute("aria-label", `Status for ${booking.reference}`);
      bookingStatuses.forEach(status => statusSelect.add(new Option(status, status, false, status === booking.status)));
      statusCell.append(statusSelect);
      if (booking.inspectionFeeDue) {
        const inspectionState = document.createElement("small");
        inspectionState.textContent = booking.inspectionFeePaid ? "Inspection fee: paid" : "Inspection fee: ₹99 due";
        statusCell.append(inspectionState);
      }
      const feeInputs = ["deliveryFee", "partsFee", "technicianFee"].map((fee, index) => {
        const cell = document.createElement("td");
        const input = document.createElement("input");
        input.type = "number";
        input.min = "0";
        input.max = "1000000";
        input.step = "1";
        input.value = booking[fee] === null || booking[fee] === undefined ? "" : String(booking[fee]);
        input.setAttribute("aria-label", `${["Delivery", "Parts", "Technician"][index]} fee in rupees for ${booking.reference}`);
        cell.append(input);
        return input;
      });
      const technicianNameCell = document.createElement("td");
      const technicianNameInput = document.createElement("input");
      technicianNameInput.maxLength = 80;
      technicianNameInput.value = booking.technicianName || "";
      technicianNameInput.setAttribute("aria-label", `Technician name for ${booking.reference}`);
      technicianNameCell.append(technicianNameInput);
      const technicianPhoneCell = document.createElement("td");
      const technicianPhoneInput = document.createElement("input");
      technicianPhoneInput.type = "tel";
      technicianPhoneInput.maxLength = 20;
      technicianPhoneInput.value = booking.technicianPhone || "";
      technicianPhoneInput.setAttribute("aria-label", `Technician phone for ${booking.reference}`);
      technicianPhoneCell.append(technicianPhoneInput);
      const totalCell = document.createElement("td");
      const quoteReady = ["deliveryFee", "partsFee", "technicianFee"]
        .every(fee => booking[fee] !== null && booking[fee] !== undefined);
      totalCell.textContent = quoteReady || booking.amount > 0
        ? `₹${Number(booking.amount || 0).toLocaleString("en-IN")}`
        : "Pending";
      const actionCell = document.createElement("td");
      const save = document.createElement("button");
      save.className = "row-save";
      save.type = "button";
      save.textContent = "Save";
      save.addEventListener("click", async () => {
        save.disabled = true;
        try {
          const enteredFees = feeInputs.map(input => input.value.trim());
          if (enteredFees.some(Boolean) && enteredFees.some(value => value === "")) {
            throw new Error("Enter all three fees, or leave all three blank until the estimate is ready.");
          }
          const payload = {
            status: statusSelect.value,
            technicianName: technicianNameInput.value.trim(),
            technicianPhone: technicianPhoneInput.value.trim()
          };
          if (enteredFees.every(Boolean)) {
            [payload.deliveryFee, payload.partsFee, payload.technicianFee] = enteredFees.map(Number);
          }
          const result = await request(`/api/admin/bookings/${encodeURIComponent(booking._id)}`, {
            method: "PATCH",
            body: JSON.stringify(payload)
          });
          await Promise.all([loadBookings(), refreshDashboard()]);
          setAppNotice(result.message || `Booking ${booking.reference} was updated.`, result.booking.feedbackSmsStatus && result.booking.feedbackSmsStatus !== "sent" ? "error" : "success");
        } catch (error) {
          setAppNotice(error.message, "error");
          save.disabled = false;
        }
      });
      actionCell.append(save);
      if (booking.warrantyQuality === "Super Quality") {
        const warrantyDaysInput = document.createElement("input");
        warrantyDaysInput.type = "number";
        warrantyDaysInput.min = "1";
        warrantyDaysInput.max = "3650";
        warrantyDaysInput.step = "1";
        warrantyDaysInput.value = String(booking.warrantyDays || 90);
        warrantyDaysInput.setAttribute("aria-label", `Warranty duration in days for ${booking.reference}`);
        const warrantyAction = document.createElement("button");
        warrantyAction.className = "row-save";
        warrantyAction.type = "button";
        warrantyAction.textContent = booking.warrantyReleasedAt ? "Revoke warranty form" : "Release warranty form";
        warrantyAction.disabled = !booking.warrantyReleasedAt && (booking.status !== "Completed" || booking.paymentStatus !== "paid");
        warrantyAction.addEventListener("click", async () => {
          warrantyAction.disabled = true;
          try {
            const releasing = !booking.warrantyReleasedAt;
            const result = await request(`/api/admin/bookings/${encodeURIComponent(booking._id)}/warranty`, {
              method: "POST",
              body: JSON.stringify(releasing
                ? { released: true, days: Number(warrantyDaysInput.value) }
                : { released: false })
            });
            await loadBookings();
            setAppNotice(result.message, "success");
          } catch (error) {
            setAppNotice(error.message, "error");
            warrantyAction.disabled = false;
          }
        });
        const warrantyState = document.createElement("small");
        warrantyState.textContent = booking.warrantyReleasedAt
          ? `Form released ${date(booking.warrantyReleasedAt)} · ${booking.warrantyDays} days`
          : booking.paymentStatus !== "paid"
            ? "Release requires confirmed payment"
            : booking.status !== "Completed"
              ? "Release requires completed repair"
              : "Warranty form not released";
        actionCell.append(warrantyDaysInput, warrantyAction, warrantyState);
      } else if (booking.warrantyQuality === "Good Quality") {
        const noWarranty = document.createElement("small");
        noWarranty.textContent = "Good Quality · no warranty";
        actionCell.append(noWarranty);
      }
      if (booking.status === "Completed" && !booking.feedbackAt) {
        const invite = document.createElement("button");
        invite.className = "row-save";
        invite.type = "button";
        invite.textContent = booking.feedbackSmsStatus === "sent" ? "Resend feedback" : "Send feedback";
        invite.addEventListener("click", async () => {
          invite.disabled = true;
          try {
            const result = await request(`/api/admin/bookings/${encodeURIComponent(booking._id)}/feedback-invite`, { method: "POST" });
            await loadBookings();
            setAppNotice(result.message, "success");
          } catch (error) {
            setAppNotice(error.message, "error");
            invite.disabled = false;
          }
        });
        actionCell.append(invite);
      }
      if (booking.status === "Completed") {
        const feedbackState = document.createElement("small");
        feedbackState.textContent = booking.feedbackAt
          ? `Feedback: ${booking.feedbackRating}/5`
          : `Feedback SMS: ${booking.feedbackSmsStatus || "not sent"}`;
        actionCell.append(feedbackState);
        if (booking.feedbackAt && booking.feedbackComment) {
          const feedbackComment = document.createElement("small");
          feedbackComment.textContent = booking.feedbackComment;
          actionCell.append(feedbackComment);
        }
      }
      row.append(statusCell, ...feeInputs.map(input => input.parentElement), technicianNameCell, technicianPhoneCell, totalCell, actionCell);
      rows.append(row);
    });
    document.getElementById("bookingEmpty").hidden = matches.length > 0;
  }

  async function loadCustomers() {
    const result = await request("/api/admin/customers");
    customerData = result.customers;
    renderCustomers();
  }

  function renderCustomers() {
    const rows = document.getElementById("customerRows");
    const query = document.getElementById("customerSearch").value.trim().toLowerCase();
    rows.replaceChildren();
    const matches = customerData.filter(customer => `${customer.name} ${customer.email} ${customer.phone}`.toLowerCase().includes(query));
    matches.forEach(customer => {
      const row = document.createElement("tr");
      row.innerHTML = `<td><strong>${escapeText(customer.name)}</strong></td><td>${escapeText(customer.customerType)}</td><td>${escapeText(customer.email || "—")}</td><td>${escapeText(customer.phone || "—")}</td><td>${customer.bookingCount}</td><td>${date(customer.createdAt)}</td>`;
      rows.append(row);
    });
    document.getElementById("customerEmpty").hidden = matches.length > 0;
  }

  async function loadPricing() {
    const result = await request("/api/admin/pricing");
    priceData = result.prices;
    const rows = document.getElementById("pricingRows");
    rows.replaceChildren();
    priceData.forEach((price, index) => {
      const row = document.createElement("div");
      row.className = "pricing-row";
      const label = document.createElement("label");
      label.htmlFor = `servicePrice${index}`;
      label.innerHTML = `${escapeText(price.service)}<small>Starting price in Indian rupees</small>`;
      const wrap = document.createElement("div");
      wrap.className = "price-input";
      const currency = document.createElement("span");
      currency.textContent = "₹";
      const input = document.createElement("input");
      input.id = `servicePrice${index}`;
      input.type = "number";
      input.min = "0";
      input.max = "1000000";
      input.step = "1";
      input.required = true;
      input.value = String(price.amount);
      input.dataset.service = price.service;
      input.setAttribute("aria-label", `${price.service} price`);
      wrap.append(currency, input);
      row.append(label, wrap);
      rows.append(row);
    });
  }

  function updateCatalogModelImageUploadContext() {
    const brand = document.getElementById("catalogBrandFilter").value;
    const model = document.getElementById("catalogModelFilter").value;
    document.getElementById("catalogModelImageUploadButton").disabled = !brand || !model;
    document.getElementById("catalogModelImageUploadContext").textContent = brand && model
      ? `Image will be saved to ${brand} ${model}.`
      : "Choose a brand and model above to set the image destination.";
  }

  // Keep the hierarchy filters and service list derived from the same catalog data.
  function renderCatalog() {
    const brandFilter = document.getElementById("catalogBrandFilter");
    const modelFilter = document.getElementById("catalogModelFilter");
    const selectedBrand = brandFilter.value;
    const brands = [...new Set([
      ...catalogDirectory.map(brand => brand.name),
      ...catalogData.map(service => service.brand),
      ...catalogModelImages.map(image => image.brand)
    ])].sort((a, b) => a.localeCompare(b));
    const configuredBrands = new Set(catalogData.map(service => service.brand));
    brandFilter.replaceChildren(new Option("All brands", ""));
    brands.forEach(brand => brandFilter.add(new Option(brand, brand)));
    brandFilter.value = brands.includes(selectedBrand) ? selectedBrand : "";

    const selectedModel = modelFilter.value;
    const directoryModels = catalogDirectory
      .filter(brand => !brandFilter.value || brand.name === brandFilter.value)
      .flatMap(brand => brand.models);
    const models = [...new Set([
      ...directoryModels,
      ...catalogData
        .filter(service => !brandFilter.value || service.brand === brandFilter.value)
        .map(service => service.model),
      ...catalogModelImages
        .filter(image => !brandFilter.value || image.brand === brandFilter.value)
        .map(image => image.model)
    ])]
      .sort((a, b) => a.localeCompare(b));
    modelFilter.replaceChildren(new Option("All models", ""));
    models.forEach(model => modelFilter.add(new Option(model, model)));
    modelFilter.value = models.includes(selectedModel) ? selectedModel : "";
    updateCatalogModelImageUploadContext();

    document.getElementById("catalogEntryCount").textContent = catalogData.length.toLocaleString("en-IN");
    document.getElementById("catalogBrandCount").textContent = configuredBrands.size.toLocaleString("en-IN");
    document.getElementById("catalogOutOfStockCount").textContent = catalogData
      .filter(service => !service.inStock).length.toLocaleString("en-IN");

    const matches = catalogData.filter(service =>
      (!brandFilter.value || service.brand === brandFilter.value)
      && (!modelFilter.value || service.model === modelFilter.value));
    const matchingModelImages = catalogModelImages.filter(image =>
      (!brandFilter.value || image.brand === brandFilter.value)
      && (!modelFilter.value || image.model === modelFilter.value));
    const rows = document.getElementById("catalogServiceRows");
    rows.replaceChildren();
    const brandsToRender = [...new Set([
      ...matches.map(service => service.brand),
      ...matchingModelImages.map(image => image.brand)
    ])].sort((a, b) => a.localeCompare(b));
    brandsToRender.forEach(brand => {
      const brandServices = matches.filter(service => service.brand === brand);
      const brandImages = matchingModelImages.filter(image => image.brand === brand);
      const brandRow = rows.insertRow();
      brandRow.className = "catalog-group-row";
      const brandCell = brandRow.insertCell();
      brandCell.colSpan = 6;
      brandCell.textContent = `${brand} · ${brandServices.length} service entries`;
      const modelsToRender = [...new Set([
        ...brandServices.map(service => service.model),
        ...brandImages.map(image => image.model)
      ])].sort((a, b) => a.localeCompare(b));
      modelsToRender.forEach(model => {
        const modelServices = brandServices.filter(service => service.model === model);
        const modelImage = brandImages.find(image => image.model === model);
        const group = rows.insertRow();
        group.className = "catalog-group-row model";
        const cell = group.insertCell();
        cell.colSpan = 6;
        cell.textContent = `${model} · ${modelServices.length} issue types`;
        const imageRow = rows.insertRow();
        imageRow.className = "catalog-group-row image";
        const imageCell = imageRow.insertCell();
        imageCell.colSpan = 6;
        const imageDetails = document.createElement("div");
        imageDetails.className = "catalog-model-image-details";
        if (modelImage) {
          const thumbnail = document.createElement("img");
          thumbnail.className = "catalog-model-thumbnail";
          thumbnail.src = modelImage.imageUrl;
          thumbnail.alt = "";
          thumbnail.loading = "lazy";
          imageDetails.append(thumbnail);
        } else {
          const placeholder = document.createElement("span");
          placeholder.className = "catalog-model-image-placeholder";
          placeholder.textContent = "No image";
          imageDetails.append(placeholder);
        }
        imageDetails.append("Image URL: ");
        if (modelImage) {
          const link = document.createElement("a");
          link.href = modelImage.imageUrl;
          link.target = "_blank";
          link.rel = "noopener noreferrer";
          link.textContent = modelImage.imageUrl;
          imageDetails.append(link);
        } else {
          imageDetails.append("Not configured");
        }
        const imageActions = document.createElement("div");
        imageActions.className = "catalog-model-image-actions";
        const uploadInput = document.createElement("input");
        uploadInput.type = "file";
        uploadInput.accept = "image/jpeg,image/png,image/webp";
        uploadInput.hidden = true;
        uploadInput.setAttribute("aria-label", `Choose ${brand} ${model} image`);
        const upload = document.createElement("button");
        upload.type = "button";
        upload.textContent = "Upload";
        upload.addEventListener("click", () => uploadInput.click());
        uploadInput.addEventListener("change", () => {
          if (uploadInput.files[0]) {
            uploadCatalogModelImage(brand, model, uploadInput.files[0], upload, remove);
          }
        });
        const remove = document.createElement("button");
        remove.type = "button";
        remove.className = "delete";
        remove.textContent = "Delete";
        remove.disabled = !modelImage;
        remove.addEventListener("click", () => deleteCatalogModelImage(brand, model, upload, remove));
        imageActions.append(uploadInput, upload, remove);
        imageCell.append(imageDetails, imageActions);
        modelServices.forEach(service => {
          const row = rows.insertRow();
          const issueCell = row.insertCell();
          const issue = document.createElement("strong");
          issue.textContent = service.issue;
          issueCell.append(issue);
          if (service.previewImage) {
            const preview = document.createElement("small");
            preview.textContent = "Preview image configured";
            issueCell.append(preview);
          }
          const priceCell = row.insertCell();
          priceCell.textContent = money(service.price);
          const discountCell = row.insertCell();
          discountCell.textContent = service.discountPercent ? `${service.discountPercent}%` : "—";
          const stockCell = row.insertCell();
          stockCell.textContent = service.inStock ? "In stock" : "Out of stock";
          stockCell.className = service.inStock ? "catalog-state available" : "catalog-state unavailable";
          const offerCell = row.insertCell();
          offerCell.textContent = service.specialOffer ? "Active" : "—";
          const actions = row.insertCell();
          actions.className = "catalog-actions";
          const edit = document.createElement("button");
          edit.type = "button";
          edit.textContent = "Edit";
          edit.addEventListener("click", () => editCatalogService(service));
          const remove = document.createElement("button");
          remove.type = "button";
          remove.className = "delete";
          remove.textContent = "Delete";
          remove.addEventListener("click", () => deleteCatalogService(service));
          actions.append(edit, remove);
        });
      });
    });
    document.getElementById("catalogEmpty").hidden = matches.length > 0 || matchingModelImages.length > 0;
  }

  async function loadCatalog() {
    const [result, directory, modelImageResult] = await Promise.all([
      request("/api/admin/services"),
      request("/api/admin/device-directory"),
      request("/api/admin/model-images")
    ]);
    catalogData = result.services;
    catalogDirectory = directory.brands;
    catalogModelImages = modelImageResult.modelImages;
    renderCatalog();
    setFormNotice("catalogNotice", "");
  }

  function resetCatalogEditor() {
    const form = document.getElementById("catalogServiceForm");
    form.reset();
    form.elements.namedItem("id").value = "";
    const issueSelect = form.elements.namedItem("issue");
    issueSelect.querySelectorAll("option[data-catalog-custom-issue]").forEach(option => option.remove());
    updateCatalogQualityVisibility();
    document.getElementById("catalogEditorTitle").textContent = "Add repair service";
    setFormNotice("catalogEditorNotice", "");
    form.hidden = true;
  }

  function updateCatalogQualityVisibility() {
    const form = document.getElementById("catalogServiceForm");
    const issueSelect = form.elements.namedItem("issue");
    const qualityOptions = form.querySelector(".catalog-quality-options");
    const hideQuality = issueSelect.selectedOptions[0]?.hasAttribute("data-no-quality");
    qualityOptions.hidden = hideQuality;
    if (hideQuality) {
      form.querySelectorAll('[name="qualityOptions"]').forEach(input => {
        input.checked = false;
      });
    }
  }

  function editCatalogService(service) {
    const form = document.getElementById("catalogServiceForm");
    const issueSelect = form.elements.namedItem("issue");
    if (![...issueSelect.options].some(option => option.value === service.issue)) {
      const option = new Option(service.issue, service.issue);
      option.dataset.catalogCustomIssue = "true";
      issueSelect.add(option);
    }
    form.elements.namedItem("id").value = service._id;
    form.elements.namedItem("brand").value = service.brand;
    form.elements.namedItem("model").value = service.model;
    form.elements.namedItem("modelImage").value = service.modelImage || "";
    form.elements.namedItem("modelDetails").value = service.modelDetails || "";
    form.elements.namedItem("issue").value = service.issue;
    form.querySelectorAll('[name="qualityOptions"]').forEach(input => {
      input.checked = (service.qualityOptions || []).includes(input.value);
    });
    updateCatalogQualityVisibility();
    form.elements.namedItem("warrantyDetails").value = service.warrantyDetails || "";
    form.elements.namedItem("price").value = String(service.price);
    form.elements.namedItem("discountPercent").value = String(service.discountPercent || 0);
    form.elements.namedItem("previewImage").value = service.previewImage || "";
    form.elements.namedItem("inStock").checked = service.inStock;
    form.elements.namedItem("specialOffer").checked = service.specialOffer;
    document.getElementById("catalogEditorTitle").textContent = "Edit repair service";
    setFormNotice("catalogEditorNotice", "");
    form.hidden = false;
    form.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  async function deleteCatalogService(service) {
    if (!window.confirm(`Delete ${service.brand} ${service.model} · ${service.issue}?`)) return;
    try {
      const result = await request(`/api/admin/services/${encodeURIComponent(service._id)}`, { method: "DELETE" });
      await loadCatalog();
      setFormNotice("catalogNotice", result.message, "success");
    } catch (error) {
      setFormNotice("catalogNotice", error.message, "error");
    }
  }

  async function saveCatalogModelImage(brand, model, file) {
    const body = new FormData();
    body.append("brand", brand);
    body.append("model", model);
    body.append("imageFile", file);
    return request("/api/admin/model-images", { method: "POST", body });
  }

  async function uploadCatalogModelImage(brand, model, file, upload, remove) {
    upload.disabled = true;
    remove.disabled = true;
    setFormNotice("catalogNotice", "");
    try {
      const result = await saveCatalogModelImage(brand, model, file);
      await loadCatalog();
      setFormNotice("catalogNotice", result.message, "success");
    } catch (error) {
      setFormNotice("catalogNotice", error.message, "error");
      upload.disabled = false;
      remove.disabled = !catalogModelImages.some(image => image.brand === brand && image.model === model);
    }
  }

  async function deleteCatalogModelImage(brand, model, upload, remove) {
    if (!window.confirm(`Delete the image for ${brand} ${model}?`)) return;
    upload.disabled = true;
    remove.disabled = true;
    setFormNotice("catalogNotice", "");
    try {
      const result = await request("/api/admin/model-images", {
        method: "DELETE",
        body: JSON.stringify({ brand, model })
      });
      await loadCatalog();
      setFormNotice("catalogNotice", result.message, "success");
    } catch (error) {
      setFormNotice("catalogNotice", error.message, "error");
      upload.disabled = false;
      remove.disabled = !catalogModelImages.some(image => image.brand === brand && image.model === model);
    }
  }

  async function loadWarrantySettings() {
    const { settings } = await request("/api/admin/warranty-settings");
    document.getElementById("superQualityDays").value = String(settings.superQualityDays);
    document.getElementById("allowWarrantyAccess").checked = settings.allowWarrantyAccess;
    setFormNotice("warrantySettingsNotice", "");
  }

  function setAboutPhoto(url) {
    const preview = document.getElementById("aboutPhotoPreview");
    const placeholder = document.getElementById("aboutPhotoPlaceholder");
    preview.hidden = !url;
    preview.removeAttribute("src");
    placeholder.hidden = Boolean(url);
    if (url) preview.src = url;
  }

  async function loadAbout() {
    const { content } = await request("/api/admin/portfolio");
    const form = document.getElementById("aboutForm");
    Object.entries(content).forEach(([key, value]) => {
      const field = form.elements.namedItem(key);
      if (field && typeof value === "string") field.value = value;
      if (field && Array.isArray(value)) field.value = value.join("\n");
    });
    setAboutPhoto(content.profilePhotoUrl);
    setFormNotice("aboutNotice", "");
    setFormNotice("aboutPhotoNotice", "");
  }

  async function loadMessages() {
    const result = await request("/api/admin/messages");
    messageData = result.messages;
    renderMessages();
  }

  function renderMessages() {
    const list = document.getElementById("messageList");
    list.replaceChildren();
    const unread = messageData.filter(message => !message.readAt).length;
    const unreadBadge = document.getElementById("unreadCount");
    unreadBadge.textContent = unread ? String(unread) : "";
    unreadBadge.hidden = !unread;
    messageData.forEach(message => {
      const card = document.createElement("article");
      card.className = `message-card${message.readAt ? "" : " unread"}`;
      const head = document.createElement("div");
      head.className = "message-head";
      const identity = document.createElement("div");
      identity.innerHTML = `<h2>${escapeText(message.subject)}</h2><p>${escapeText(message.name)} · ${escapeText(message.email)}</p>`;
      const received = document.createElement("span");
      received.className = "message-meta";
      received.textContent = date(message.createdAt);
      head.append(identity, received);
      const body = document.createElement("p");
      body.className = "message-body";
      body.textContent = message.message;
      const actions = document.createElement("div");
      actions.className = "message-actions";
      const email = document.createElement("a");
      email.href = `mailto:${encodeURIComponent(message.email)}?subject=${encodeURIComponent(`Re: ${message.subject}`)}`;
      email.textContent = "Reply by email";
      actions.append(email);
      if (!message.readAt) {
        const markRead = document.createElement("button");
        markRead.type = "button";
        markRead.textContent = "Mark as read";
        markRead.addEventListener("click", async () => {
          markRead.disabled = true;
          try {
            await request(`/api/admin/messages/${encodeURIComponent(message._id)}/read`, { method: "PATCH" });
            await loadMessages();
          } catch (error) {
            setAppNotice(error.message, "error");
            markRead.disabled = false;
          }
        });
        actions.append(markRead);
      }
      card.append(head, body, actions);
      list.append(card);
    });
    document.getElementById("messageEmpty").hidden = messageData.length > 0;
  }

  async function loadSection(section) {
    try {
      if (section === "customers") await loadCustomers();
      if (section === "pricing") await loadPricing();
      if (section === "catalog") await loadCatalog();
      if (section === "warranties") await loadWarrantySettings();
      if (section === "about") await loadAbout();
      if (section === "inbox") await loadMessages();
      if (section === "bookings") await loadBookings();
    } catch (error) {
      setAppNotice(error.message, "error");
    }
  }

  async function refreshDashboard() {
    try {
      await loadDashboard();
      if (currentSection === "bookings") await loadBookings();
    } catch (error) {
      if (error.message.includes("authorized") || error.message.includes("log in") || error.message.includes("session")) {
        showAuth(error.message);
      } else {
        setAppNotice(error.message, "error");
      }
    }
  }

  document.querySelectorAll(".nav-item").forEach(button => {
    button.addEventListener("click", () => setSection(button.dataset.section));
  });
  document.querySelectorAll("[data-go]").forEach(button => {
    button.addEventListener("click", () => setSection(button.dataset.go));
  });
  document.querySelectorAll("[data-refresh]").forEach(button => {
    button.addEventListener("click", () => {
      if (currentSection === "overview") {
        refreshDashboard();
      } else {
        loadSection(currentSection);
      }
    });
  });
  document.getElementById("bookingSearch").addEventListener("input", renderBookings);
  document.getElementById("bookingStatus").addEventListener("change", renderBookings);
  document.getElementById("customerSearch").addEventListener("input", renderCustomers);

  document.getElementById("catalogBrandFilter").addEventListener("change", () => {
    document.getElementById("catalogModelFilter").value = "";
    renderCatalog();
  });
  document.getElementById("catalogModelFilter").addEventListener("change", renderCatalog);
  document.getElementById("catalogModelImageForm").addEventListener("submit", async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const submit = document.getElementById("catalogModelImageUploadButton");
    const fileInput = form.elements.namedItem("imageFile");
    const brandFilter = document.getElementById("catalogBrandFilter");
    const modelFilter = document.getElementById("catalogModelFilter");
    const brand = brandFilter.value;
    const model = modelFilter.value;
    const file = fileInput.files[0];
    const brandIsSelected = Array.from(brandFilter.options).some(option => option.value === brand && option.value);
    const modelIsSelected = Array.from(modelFilter.options).some(option => option.value === model && option.value);
    if (!brandIsSelected || !modelIsSelected) {
      setFormNotice("catalogModelImageUploadNotice", "Choose a brand and model before uploading.", "error");
      updateCatalogModelImageUploadContext();
      return;
    }
    if (!file) {
      setFormNotice("catalogModelImageUploadNotice", "Choose an image to upload.", "error");
      return;
    }

    submit.disabled = true;
    fileInput.disabled = true;
    setFormNotice("catalogModelImageUploadNotice", `Uploading image for ${brand} ${model}…`);
    try {
      const result = await saveCatalogModelImage(brand, model, file);
      fileInput.value = "";
      await loadCatalog();
      setFormNotice("catalogModelImageUploadNotice", result.message, "success");
    } catch (error) {
      setFormNotice("catalogModelImageUploadNotice", error.message, "error");
    } finally {
      fileInput.disabled = false;
      updateCatalogModelImageUploadContext();
    }
  });
  document.getElementById("addCatalogService").addEventListener("click", () => {
    const form = document.getElementById("catalogServiceForm");
    resetCatalogEditor();
    form.elements.namedItem("brand").value = document.getElementById("catalogBrandFilter").value;
    form.elements.namedItem("model").value = document.getElementById("catalogModelFilter").value;
    form.hidden = false;
    form.scrollIntoView({ behavior: "smooth", block: "nearest" });
  });
  document.getElementById("cancelCatalogEdit").addEventListener("click", resetCatalogEditor);
  document.querySelector('#catalogServiceForm [name="issue"]').addEventListener("change", updateCatalogQualityVisibility);
  document.getElementById("catalogServiceForm").addEventListener("submit", async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const submit = form.querySelector('button[type="submit"]');
    submit.disabled = true;
    setFormNotice("catalogEditorNotice", "");
    const id = form.elements.namedItem("id").value;
    const payload = {
      brand: form.elements.namedItem("brand").value.trim(),
      model: form.elements.namedItem("model").value.trim(),
      modelImage: form.elements.namedItem("modelImage").value.trim(),
      modelDetails: form.elements.namedItem("modelDetails").value.trim(),
      issue: form.elements.namedItem("issue").value.trim(),
      qualityOptions: form.querySelector(".catalog-quality-options").hidden
        ? []
        : [...form.querySelectorAll('[name="qualityOptions"]:checked')].map(input => input.value),
      warrantyDetails: form.elements.namedItem("warrantyDetails").value.trim(),
      price: Number(form.elements.namedItem("price").value),
      discountPercent: Number(form.elements.namedItem("discountPercent").value),
      previewImage: form.elements.namedItem("previewImage").value.trim(),
      inStock: form.elements.namedItem("inStock").checked,
      specialOffer: form.elements.namedItem("specialOffer").checked
    };
    try {
      const body = new FormData();
      body.append("record", JSON.stringify(payload));
      const previewFile = form.elements.namedItem("previewImageFile").files[0];
      if (previewFile) body.append("previewImageFile", previewFile);
      const result = await request(id
        ? `/api/admin/services/${encodeURIComponent(id)}`
        : "/api/admin/services", {
        method: id ? "PUT" : "POST",
        body
      });
      resetCatalogEditor();
      await loadCatalog();
      setFormNotice("catalogNotice", result.message, "success");
    } catch (error) {
      setFormNotice("catalogEditorNotice", error.message, "error");
    } finally {
      submit.disabled = false;
    }
  });
  document.getElementById("catalogCsvFile").addEventListener("change", async event => {
    const input = event.currentTarget;
    const [file] = input.files;
    if (!file) return;
    setFormNotice("catalogNotice", "Importing catalog rows…");
    const body = new FormData();
    body.append("file", file);
    input.disabled = true;
    try {
      const result = await request("/api/admin/services/import", { method: "POST", body });
      await loadCatalog();
      setFormNotice("catalogNotice", result.message, "success");
    } catch (error) {
      setFormNotice("catalogNotice", error.message, "error");
    } finally {
      input.value = "";
      input.disabled = false;
    }
  });

  document.getElementById("pricingForm").addEventListener("submit", async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const submit = form.querySelector('button[type="submit"]');
    submit.disabled = true;
    setFormNotice("pricingNotice", "");
    try {
      const prices = [...form.querySelectorAll("[data-service]")].map(input => ({
        service: input.dataset.service,
        amount: Number(input.value)
      }));
      const result = await request("/api/admin/pricing", {
        method: "PUT",
        body: JSON.stringify({ prices })
      });
      setFormNotice("pricingNotice", result.message, "success");
    } catch (error) {
      setFormNotice("pricingNotice", error.message, "error");
    } finally {
      submit.disabled = false;
    }
  });

  document.getElementById("warrantySettingsForm").addEventListener("submit", async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const submit = form.querySelector('button[type="submit"]');
    submit.disabled = true;
    setFormNotice("warrantySettingsNotice", "");
    try {
      const result = await request("/api/admin/warranty-settings", {
        method: "PUT",
        body: JSON.stringify({
          superQualityDays: Number(form.elements.namedItem("superQualityDays").value),
          allowWarrantyAccess: form.elements.namedItem("allowWarrantyAccess").checked
        })
      });
      setFormNotice("warrantySettingsNotice", result.message, "success");
    } catch (error) {
      setFormNotice("warrantySettingsNotice", error.message, "error");
    } finally {
      submit.disabled = false;
    }
  });

  document.getElementById("aboutForm").addEventListener("submit", async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const submit = form.querySelector('button[type="submit"]');
    submit.disabled = true;
    setFormNotice("aboutNotice", "");
    try {
      const values = Object.fromEntries(new FormData(form).entries());
      values.skills = values.skills.split(/\r?\n/).map(value => value.trim()).filter(Boolean);
      values.tools = values.tools.split(/\r?\n/).map(value => value.trim()).filter(Boolean);
      values.projectHighlights = values.projectHighlights.split(/\r?\n/).map(value => value.trim()).filter(Boolean);
      const result = await request("/api/admin/portfolio", {
        method: "PUT",
        body: JSON.stringify(values)
      });
      setFormNotice("aboutNotice", result.message, "success");
    } catch (error) {
      setFormNotice("aboutNotice", error.message, "error");
    } finally {
      submit.disabled = false;
    }
  });

  const cropDialog = document.getElementById("photoCropDialog");
  const cropViewport = document.getElementById("photoCropViewport");
  const cropImage = document.getElementById("photoCropImage");
  const cropZoom = document.getElementById("photoCropZoom");
  let cropObjectUrl = "";
  let cropScale = 1;
  let cropOffset = { x: 0, y: 0 };
  let dragOrigin = null;

  function drawCropPreview() {
    if (!cropImage.naturalWidth) return;
    const width = cropViewport.clientWidth;
    const height = cropViewport.clientHeight;
    const scale = Math.max(width / cropImage.naturalWidth, height / cropImage.naturalHeight) * Number(cropZoom.value);
    const imageWidth = cropImage.naturalWidth * scale;
    const imageHeight = cropImage.naturalHeight * scale;
    cropOffset.x = Math.max(-(imageWidth - width) / 2, Math.min((imageWidth - width) / 2, cropOffset.x));
    cropOffset.y = Math.max(-(imageHeight - height) / 2, Math.min((imageHeight - height) / 2, cropOffset.y));
    cropImage.style.width = `${imageWidth}px`;
    cropImage.style.height = `${imageHeight}px`;
    cropImage.style.left = `${(width - imageWidth) / 2 + cropOffset.x}px`;
    cropImage.style.top = `${(height - imageHeight) / 2 + cropOffset.y}px`;
    cropScale = scale;
  }

  function closeCropDialog() {
    cropDialog.hidden = true;
    if (cropObjectUrl) URL.revokeObjectURL(cropObjectUrl);
    cropObjectUrl = "";
    cropImage.removeAttribute("src");
    document.getElementById("aboutPhotoInput").value = "";
  }

  document.getElementById("chooseAboutPhoto").addEventListener("click", () => {
    document.getElementById("aboutPhotoInput").click();
  });
  document.getElementById("aboutPhotoInput").addEventListener("change", event => {
    const file = event.currentTarget.files[0];
    if (!file) return;
    setFormNotice("aboutPhotoNotice", "");
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setFormNotice("aboutPhotoNotice", "Choose a JPEG, PNG, or WebP image.", "error");
      event.currentTarget.value = "";
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      setFormNotice("aboutPhotoNotice", "Choose an image smaller than 20 MB before cropping.", "error");
      event.currentTarget.value = "";
      return;
    }
    cropObjectUrl = URL.createObjectURL(file);
    cropImage.onload = () => {
      cropZoom.value = "1";
      cropOffset = { x: 0, y: 0 };
      cropDialog.hidden = false;
      requestAnimationFrame(drawCropPreview);
    };
    cropImage.onerror = () => {
      setFormNotice("aboutPhotoNotice", "That image could not be opened. Please choose another.", "error");
      closeCropDialog();
    };
    cropImage.src = cropObjectUrl;
  });
  cropZoom.addEventListener("input", drawCropPreview);
  window.addEventListener("resize", drawCropPreview);
  cropViewport.addEventListener("pointerdown", event => {
    dragOrigin = { x: event.clientX, y: event.clientY, offsetX: cropOffset.x, offsetY: cropOffset.y };
    cropViewport.setPointerCapture(event.pointerId);
  });
  cropViewport.addEventListener("pointermove", event => {
    if (!dragOrigin) return;
    cropOffset.x = dragOrigin.offsetX + event.clientX - dragOrigin.x;
    cropOffset.y = dragOrigin.offsetY + event.clientY - dragOrigin.y;
    drawCropPreview();
  });
  cropViewport.addEventListener("pointerup", () => { dragOrigin = null; });
  cropViewport.addEventListener("pointercancel", () => { dragOrigin = null; });
  document.getElementById("cancelPhotoCrop").addEventListener("click", closeCropDialog);
  document.getElementById("usePhotoCrop").addEventListener("click", async event => {
    const button = event.currentTarget;
    const notice = document.getElementById("photoCropNotice");
    button.disabled = true;
    notice.textContent = "";
    notice.className = "form-notice";
    try {
      const width = cropViewport.clientWidth;
      const height = cropViewport.clientHeight;
      const sourceWidth = width / cropScale;
      const sourceHeight = height / cropScale;
      const sourceX = (cropImage.naturalWidth - sourceWidth) / 2 - cropOffset.x / cropScale;
      const sourceY = (cropImage.naturalHeight - sourceHeight) / 2 - cropOffset.y / cropScale;
      const canvas = document.createElement("canvas");
      canvas.width = 800;
      canvas.height = 1000;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Your browser could not prepare the cropped image.");
      context.drawImage(cropImage, sourceX, sourceY, sourceWidth, sourceHeight, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/jpeg", 0.9));
      if (!blob) throw new Error("Your browser could not create the cropped image.");
      const body = new FormData();
      body.append("photo", blob, "portfolio-profile.jpg");
      const result = await request("/api/admin/portfolio/photo", { method: "POST", body });
      setAboutPhoto(result.content.profilePhotoUrl);
      setFormNotice("aboutPhotoNotice", result.message, "success");
      closeCropDialog();
    } catch (error) {
      notice.textContent = error.message;
      notice.className = "form-notice error";
    } finally {
      button.disabled = false;
    }
  });

  document.getElementById("logoutButton").addEventListener("click", async () => {
    try {
      await window.Clerk.signOut();
      window.location.reload();
    } catch (error) {
      setAppNotice(error.message, "error");
    }
  });
  document.querySelector(".catalog-export-button").addEventListener("click", async event => {
    event.preventDefault();
    try {
      const blob = await request(event.currentTarget.href, { responseType: "blob" });
      const downloadUrl = URL.createObjectURL(blob);
      const download = document.createElement("a");
      download.href = downloadUrl;
      download.download = "homefix-repair-services.csv";
      download.click();
      setTimeout(() => URL.revokeObjectURL(downloadUrl), 0);
    } catch (error) {
      setAppNotice(error.message, "error");
    }
  });
  document.getElementById("authSignOut").addEventListener("click", async () => {
    try {
      await window.Clerk.signOut();
      window.location.reload();
    } catch (error) {
      setFormNotice("loginNotice", error.message, "error");
    }
  });
  document.getElementById("menuButton").addEventListener("click", event => {
    const open = document.getElementById("sidebar").classList.toggle("open");
    document.getElementById("sidebarScrim").classList.toggle("open", open);
    event.currentTarget.setAttribute("aria-expanded", String(open));
  });
  document.getElementById("sidebarScrim").addEventListener("click", closeMenu);

  window.hfmClerkReady
    .then(async clerk => {
      if (!clerk.isSignedIn) {
        showAuth();
        clerk.mountSignIn(document.getElementById("clerkSignIn"), {
          forceRedirectUrl: "/admin/"
        });
        return;
      }

      const { user } = await request("/api/admin/session");
      window.adminUser = user;
      await loadDashboard();
    })
    .catch(error => {
      showAuth(error.status === 401
        ? "Your Clerk session has expired. Please sign in again."
        : error.message);
    });
})();
