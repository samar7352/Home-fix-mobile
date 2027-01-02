(() => {
  const pageLinks = [
    ["Home", "index.html"],
    ["About Us", "about-us.html"],
    ["Contact", "contact-us.html"],
    ["Phone Selection", "phone-selection.html"],
    ["Service Booking", "service-booking.html"],
    ["Repair Tips", "blog-repair-tips.html"],
    ["FAQ", "faq.html"],
    ["Promotions", "promotions.html"],
    ["Order Tracking", "order-tracking.html"],
    ["My Account", "dashboard.html"],
    ["Reviews", "reviews-testimonials.html"],
    ["Technicians", "technician-profile.html"],
    ["HomeFixMobile", "homefixmobile.html"],
    ["Admin Dashboard", "admin/"],
    ["Sign In", "login.html"],
    ["Sign Up", "sign-up.html"]
  ];
  const moreLinks = pageLinks.slice(5);
  const primaryLinks = pageLinks.slice(0, 5);
  const logo = '<a class="brand" href="index.html" aria-label="HomeFix Mobile home"><span class="brand-mark"><svg viewBox="0 0 40 40" focusable="false"><path d="M6 18 20 7l14 11"/><path d="M11 16v17h18V16"/><path d="M17 33V22h6v11"/><path d="M27 11V7h4v7"/></svg></span> HomeFix<span class="brand-name-accent"> Mobile</span></a>';
  const navMarkup = `${logo}<button class="icon-button menu-toggle" id="menuToggle" aria-label="Open navigation" aria-expanded="false" type="button">☰</button><nav class="nav-links" id="navLinks" aria-label="Main navigation">${primaryLinks.map(([label, url]) => `<a href="${url}">${label}</a>`).join("")}<details class="nav-more"><summary>More <span aria-hidden="true">⌄</span></summary><div class="nav-more-menu">${moreLinks.map(([label, url]) => `<a href="${url}">${label}</a>`).join("")}</div></details></nav><div class="nav-actions"><a class="button outline small" href="login.html">Sign In</a><a class="button small" href="sign-up.html">Sign Up</a></div>`;
  const header = document.getElementById("siteHeader");
  if (header) {
    if (header.querySelector("#navLinks")) {
      header.querySelector("#navLinks").innerHTML = `${primaryLinks.map(([label, url]) => `<a href="${url}">${label}</a>`).join("")}<details class="nav-more"><summary>More <span aria-hidden="true">⌄</span></summary><div class="nav-more-menu">${moreLinks.map(([label, url]) => `<a href="${url}">${label}</a>`).join("")}</div></details>`;
      header.querySelector(".nav-actions").innerHTML = '<a class="button outline small" href="login.html">Sign In</a><a class="button small" href="sign-up.html">Sign Up</a>';
    } else {
      header.innerHTML = `<div class="wrap nav">${navMarkup}</div>`;
    }
    const menuToggle = header.querySelector("#menuToggle");
    const navLinks = header.querySelector("#navLinks");
    if (menuToggle && navLinks) {
      menuToggle.addEventListener("click", () => {
        const open = navLinks.classList.toggle("open");
        menuToggle.setAttribute("aria-expanded", String(open));
        menuToggle.setAttribute("aria-label", open ? "Close navigation" : "Open navigation");
      });
      navLinks.querySelectorAll("a").forEach(link => link.addEventListener("click", () => {
        navLinks.classList.remove("open");
        menuToggle.setAttribute("aria-expanded", "false");
      }));
    }
  }
  const footer = document.getElementById("siteFooter");
  if (footer) {
    footer.className = "site-footer";
    footer.innerHTML = `<div class="wrap"><nav class="footer-nav" aria-label="Footer navigation">${pageLinks.map(([label, url]) => `<a href="${url}">${label}</a>`).join("")}</nav><div class="copyright"><span>© <span data-current-year></span> HomeFix Mobile. Made with care in Bhagalpur.</span><span><a href="tel:+916202128791">6202128791</a> · Repair well. Live well.</span></div></div>`;
  }
  document.querySelectorAll("[data-current-year]").forEach(node => node.textContent = new Date().getFullYear());

  const storageKeys = { reviews: "hfmReviews" };
  const readList = key => {
    const value = localStorage.getItem(key);
    return value ? JSON.parse(value) : [];
  };
  const writeList = (key, value) => localStorage.setItem(key, JSON.stringify(value));
  const setNotice = (form, message) => {
    const notice = form.querySelector("[data-form-notice], .notice");
    if (notice) notice.textContent = message;
  };
  const createReviewCard = review => {
    const card = document.createElement("article");
    card.className = "review-card";
    const name = document.createElement("strong");
    name.textContent = review.name;
    const stars = document.createElement("span");
    stars.className = "stars";
    stars.setAttribute("aria-label", `${review.rating} out of 5 stars`);
    stars.textContent = `${"★".repeat(review.rating)}${"☆".repeat(5 - review.rating)}`;
    const text = document.createElement("p");
    text.textContent = review.review;
    card.append(name, stars, text);
    return card;
  };
  const brands = window.HFM_DEVICE_BRANDS;
  const mergeBrandNames = names => {
    const merged = new Map(brands.map(brand => [brand.name.toLowerCase(), brand.name]));
    names.forEach(name => {
      const normalized = name.trim();
      const key = normalized.toLowerCase();
      if (!merged.has(key)) merged.set(key, normalized);
    });
    return [...merged.values()];
  };
  const mergeModels = (fallbackModels, dynamicModels) => {
    const merged = new Map(fallbackModels.map(model => [model.name.toLowerCase(), { ...model }]));
    dynamicModels.forEach(model => {
      const key = model.name.toLowerCase();
      const existing = merged.get(key);
      if (existing) {
        existing.image = model.image || existing.image;
        existing.details = model.details || existing.details;
      } else {
        merged.set(key, model);
      }
    });
    return [...merged.values()];
  };
  const formatSlot = (date, time) => `${new Intl.DateTimeFormat("en-IN", { weekday: "short", month: "short", day: "numeric" }).format(date)}, ${time}`;
  const makeSlots = () => {
    const today = new Date();
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);
    return [formatSlot(today, "10 am–1 pm"), formatSlot(today, "2 pm–5 pm"), formatSlot(tomorrow, "10 am–1 pm"), formatSlot(tomorrow, "2 pm–5 pm")];
  };
  const page = document.querySelector("[data-page]")?.dataset.page;
  const validPostAuthTarget = (requested, allowedPath) => {
    if (!requested) return null;
    try {
      const target = new URL(requested, location.origin);
      if (target.origin !== location.origin || target.pathname !== allowedPath) return null;
      return `${target.pathname.slice(1)}${target.search}${target.hash}`;
    } catch (error) {
      console.error("Could not read the post-authentication destination:", error);
      return null;
    }
  };
  const postAuthDestination = () => {
    const params = new URLSearchParams(location.search);
    const requestedRedirect = params.get("redirect");
    const requestedReturn = params.get("returnTo");
    return validPostAuthTarget(requestedRedirect, "/brand-models.html")
      || validPostAuthTarget(requestedReturn, "/service-booking.html")
      || "dashboard.html";
  };
  const preservePostAuthDestination = pageName => {
    const params = new URLSearchParams(location.search);
    const destinations = [
      ["redirect", params.get("redirect"), "/brand-models.html"],
      ["returnTo", params.get("returnTo"), "/service-booking.html"]
    ];
    const destination = destinations.find(([, requested, allowedPath]) =>
      validPostAuthTarget(requested, allowedPath)
    );
    const link = document.querySelector(`.auth-card a[href="${pageName}"]`);
    if (destination && link) {
      link.href = `${pageName}?${new URLSearchParams({ [destination[0]]: destination[1] })}`;
    }
  };

  document.querySelectorAll("#serviceBookingForm, #bookingForm").forEach(form => {
    const brandSelect = form.querySelector('[name="brand"]');
    const slotSelect = form.querySelector('[name="slot"]');
    const modelInput = form.querySelector('[name="model"]');
    const issueSelect = form.querySelector('[name="issue"]');
    const modelOptions = form.querySelector("#bookingModelOptions");
    let catalogOptions = [];
    const staticIssueOptions = issueSelect
      ? [...issueSelect.options].map(option => ({ value: option.value, label: option.textContent }))
      : [];
    const allowedBookingIssues = new Set([
      "Battery Replacement",
      "Screen Replacement",
      "Back Glass Replacement",
      "Charging Jack",
      "Speaker Repair",
      "Power Button Repair",
      "Temped Glass Replacement",
      "Mic Repair",
      "Software Issue",
      "Other / not sure"
    ]);
    if (brandSelect && brandSelect.options.length === 1) {
      brands.forEach(brand => brandSelect.add(new Option(brand.name, brand.name)));
    }
    if (slotSelect && slotSelect.options.length === 1) {
      makeSlots().forEach(slot => slotSelect.add(new Option(slot, slot)));
    }
    const updateModelOptions = () => {
      if (!modelOptions) return;
      modelOptions.replaceChildren();
      const selectedBrand = brands.find(brand => brand.name === brandSelect.value);
      const availableModels = new Set([
        ...(selectedBrand?.models || []),
        ...catalogOptions.filter(service => service.brand === brandSelect.value).map(service => service.model)
      ]);
      [...availableModels].forEach(model => modelOptions.append(new Option(model, model)));
    };
    const updateIssueOptions = (selectedIssue = issueSelect?.value || "") => {
      if (!issueSelect) return;
      issueSelect.replaceChildren(...staticIssueOptions.map(option => new Option(option.label, option.value)));
      const availableIssues = new Set(catalogOptions
        .filter(service => service.brand === brandSelect.value && service.model === modelInput.value.trim())
        .map(service => service.issue)
        .filter(issue => allowedBookingIssues.has(issue)));
      availableIssues.forEach(issue => {
        if (![...issueSelect.options].some(option => option.value === issue)) {
          issueSelect.add(new Option(issue, issue));
        }
      });
      issueSelect.value = [...issueSelect.options].some(option => option.value === selectedIssue)
        ? selectedIssue
        : "";
    };
    if (brandSelect) brandSelect.addEventListener("change", updateModelOptions);
    let signedIn = false;
    let accountState = Promise.resolve("guest");
    const qualityField = form.querySelector("#screenQualityField");
    let requestedIssues = [];
    let warrantyOptionsReady = false;
    if (form.id === "serviceBookingForm" || form.id === "bookingForm") {
      if (form.id === "serviceBookingForm") {
        const params = new URLSearchParams(location.search);
        if (params.has("brand") && [...brandSelect.options].some(option => option.value === params.get("brand"))) {
          brandSelect.value = params.get("brand");
        }
        if (params.has("model")) modelInput.value = params.get("model");
      }
      updateModelOptions();
      if (form.id === "serviceBookingForm" && issueSelect) {
        const params = new URLSearchParams(location.search);
        const details = document.getElementById("catalogServiceDetails");
        const title = document.getElementById("bookingPageTitle");
        const description = document.getElementById("bookingPageDescription");
        const originalTitle = document.title;
        const originalHeading = title.textContent;
        const originalDescription = description.textContent;
        const requestedBrand = params.get("brand") || "";
        const requestedModel = params.get("model") || "";
        if (params.has("issues")) {
          try {
            const parsedIssues = JSON.parse(params.get("issues"));
            if (!Array.isArray(parsedIssues)
              || !parsedIssues.length
              || parsedIssues.length > 10
              || parsedIssues.some(issue => typeof issue !== "string" || !issue.trim() || issue.trim().length > 120)
              || new Set(parsedIssues.map(issue => issue.trim())).size !== parsedIssues.length) {
              throw new Error("The selected repairs could not be loaded. Please return to the service list and try again.");
            }
            requestedIssues = parsedIssues.map(issue => issue.trim());
          } catch (error) {
            form.dataset.invalidRequestedIssues = "true";
            setNotice(form, error instanceof SyntaxError
              ? "The selected repairs could not be loaded. Please return to the service list and try again."
              : error.message);
          }
        }
        const requestedIssue = params.get("issue") || requestedIssues[0] || "";
        let requestedSelectionPending = ["brand", "model", "issue", "issues"].some(key => params.has(key));
        let lookupController;

        if (requestedIssues.length) {
          requestedIssues.forEach(issue => {
            if (!staticIssueOptions.some(option => option.value === issue)) {
              staticIssueOptions.push({ value: issue, label: issue });
            }
          });
          const issuesInput = document.createElement("input");
          issuesInput.type = "hidden";
          issuesInput.name = "issues";
          issuesInput.value = JSON.stringify(requestedIssues);
          const selectedServices = document.createElement("p");
          selectedServices.className = "small-copy";
          selectedServices.textContent = `Services in this booking: ${requestedIssues.join(", ")}`;
          issueSelect.closest(".field").append(issuesInput, selectedServices);
        }

        const formatPrice = amount => new Intl.NumberFormat("en-IN", {
          style: "currency",
          currency: "INR",
          maximumFractionDigits: 0
        }).format(amount);
        const updateBookingUrl = (brand, model, issue) => {
          const nextUrl = new URL(location.href);
          [["brand", brand], ["model", model], ["issue", issue]].forEach(([key, value]) => {
            if (value) nextUrl.searchParams.set(key, value);
            else nextUrl.searchParams.delete(key);
          });
          history.replaceState(null, "", nextUrl);
        };
        const updateServiceDetails = async () => {
          const brand = brandSelect.value.trim();
          const model = modelInput.value.trim();
          const issue = issueSelect.value.trim();
          if (lookupController) lookupController.abort();
          if (!brand || !model || !issue) {
            details.hidden = true;
            title.textContent = originalHeading;
            description.textContent = originalDescription;
            document.title = originalTitle;
            if (!requestedSelectionPending) updateBookingUrl(brand, model, issue);
            return;
          }

          requestedSelectionPending = false;
          title.textContent = `${brand} ${model} ${issue} repair`;
          description.textContent = `Review service availability and any current offer for your ${brand} ${model}, then request a doorstep visit.`;
          document.title = `${brand} ${model} ${issue} Repair — HomeFix Mobile`;
          updateBookingUrl(brand, model, issue);
          details.hidden = false;
          document.getElementById("catalogServiceTitle").textContent = `${brand} ${model} · ${issue}`;
          document.getElementById("catalogServiceMessage").textContent = "Checking current service details…";
          document.getElementById("catalogStockStatus").textContent = "Checking stock";
          document.getElementById("catalogStockStatus").className = "catalog-stock-status";
          document.getElementById("catalogOfferStatus").hidden = true;
          document.getElementById("catalogCurrentPrice").textContent = "";
          document.getElementById("catalogOriginalPrice").hidden = true;
          const preview = document.getElementById("catalogPreviewImage");
          preview.hidden = true;
          preview.removeAttribute("src");

          const controller = new AbortController();
          lookupController = controller;
          try {
            const query = new URLSearchParams({ brand, model, issue });
            const response = await window.hfmFetch(`/api/services?${query}`, { signal: controller.signal });
            const result = await response.json();
            if (!response.ok) throw new Error(result.message || "Service details could not be loaded.");
            const service = result.service;
            if (!service) {
              document.getElementById("catalogStockStatus").textContent = "Availability to be confirmed";
              document.getElementById("catalogServiceMessage").textContent = "No estimate is published for this combination yet. Our team will confirm stock and the final estimate.";
              return;
            }

            const stockStatus = document.getElementById("catalogStockStatus");
            stockStatus.textContent = service.inStock ? "In stock" : "Currently out of stock";
            stockStatus.classList.toggle("unavailable", !service.inStock);
            const offer = document.getElementById("catalogOfferStatus");
            offer.hidden = !service.specialOffer;
            offer.textContent = service.discountPercent > 0
              ? `Special offer · ${service.discountPercent}% off`
              : "Special offer";
            const salePrice = service.specialOffer
              ? service.price * (1 - service.discountPercent / 100)
              : service.price;
            document.getElementById("catalogCurrentPrice").textContent = `Starting at ${formatPrice(salePrice)}`;
            if (service.specialOffer && service.discountPercent > 0) {
              const originalPrice = document.getElementById("catalogOriginalPrice");
              originalPrice.textContent = formatPrice(service.price);
              originalPrice.hidden = false;
            }
            document.getElementById("catalogServiceMessage").textContent = service.specialOffer
              ? "The listed offer is an estimate; our team will confirm the final repair quote before work begins."
              : "The listed price is a starting estimate. Our team will confirm the final quote before work begins.";
            if (service.previewImage) {
              preview.src = service.previewImage;
              preview.alt = `${service.brand} ${service.model} ${service.issue} service preview`;
              preview.hidden = false;
            }
          } catch (error) {
            if (error.name === "AbortError") return;
            document.getElementById("catalogStockStatus").textContent = "Details unavailable";
            document.getElementById("catalogStockStatus").classList.add("unavailable");
            document.getElementById("catalogServiceMessage").textContent = error instanceof TypeError
              ? "Could not load current service details. You can still submit a request and our team will follow up."
              : error.message;
          }
        };

        brandSelect.addEventListener("change", () => {
          updateIssueOptions();
          updateServiceDetails();
        });
        modelInput.addEventListener("change", () => {
          updateIssueOptions();
          updateServiceDetails();
        });
        issueSelect.addEventListener("change", updateServiceDetails);
        updateIssueOptions(requestedIssue || issueSelect.value);
        updateServiceDetails();
        issueSelect.disabled = Boolean(requestedIssues.length);

        // Merge admin-created catalog brands, models, and issue types into the booking selectors.
        window.hfmFetch("/api/services/options")
          .then(async response => {
            const result = await response.json();
            if (!response.ok) throw new Error(result.message || "Repair service choices could not be loaded.");
            catalogOptions = result.services;
            catalogOptions.forEach(service => {
              if (![...brandSelect.options].some(option => option.value === service.brand)) {
                brandSelect.add(new Option(service.brand, service.brand));
              }
            });
            if (requestedBrand) brandSelect.value = requestedBrand;
            if (requestedModel) modelInput.value = requestedModel;
            updateModelOptions();
            updateIssueOptions(requestedIssue || issueSelect.value);
            updateQualityVisibility();
            updateServiceDetails();
          })
          .catch(error => {
            console.error("Could not load repair catalog choices:", error);
          });
      }
      if (qualityField) {
        const qualityRadios = [...qualityField.querySelectorAll('[name="screenQuality"]')];
        const modelName = () => modelInput.value.trim() || "Your model";
        const makePreview = quality => {
          const label = `${brandSelect.value || "Phone"} ${modelName()}`.trim();
          const accent = quality === "Super Quality" ? "#d3ec8b" : "#b9c3bd";
          const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="420" viewBox="0 0 640 420"><rect width="640" height="420" rx="28" fill="#f3f5ef"/><rect x="225" y="30" width="190" height="360" rx="30" fill="#17231f"/><rect x="236" y="43" width="168" height="334" rx="22" fill="#234d3d"/><path d="M253 320 387 100v220z" fill="${accent}" opacity=".28"/><circle cx="320" cy="362" r="5" fill="#d3ec8b"/><rect x="276" y="52" width="88" height="8" rx="4" fill="#526057"/><text x="320" y="178" fill="#fff" font-family="Arial,sans-serif" font-size="15" font-weight="700" text-anchor="middle">${quality}</text><text x="320" y="207" fill="#fff" font-family="Arial,sans-serif" font-size="12" text-anchor="middle">${label.replace(/[&<>"]/g, character => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[character])}</text><text x="320" y="405" fill="#234d3d" font-family="Arial,sans-serif" font-size="14" font-weight="700" text-anchor="middle">HomeFix Mobile · screen replacement</text></svg>`;
          return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
        };
        const updateQualityImages = () => {
          [["Super Quality", "superQualityImage"], ["Good Quality", "goodQualityImage"]].forEach(([quality, id]) => {
            const image = document.getElementById(id);
            image.src = makePreview(quality);
            image.alt = `${quality} replacement screen for ${brandSelect.value || "phone"} ${modelName()}`;
          });
        };
        const updateQualityVisibility = () => {
          const selectedIssues = requestedIssues.length ? requestedIssues : [issueSelect.value];
          const screenIssue = selectedIssues.find(issue => ["Screen & display", "Screen Replacement"].includes(issue));
          const screenRepair = Boolean(screenIssue);
          const service = catalogOptions.find(option =>
            option.brand === brandSelect.value
            && option.model === modelInput.value.trim()
            && option.issue === screenIssue);
          const configuredQualities = service?.qualityOptions;
          const qualities = Array.isArray(configuredQualities)
            && (configuredQualities.length || screenIssue !== "Screen & display")
            ? configuredQualities
            : screenIssue === "Screen & display" ? ["Normal Quality", "Superb Quality"] : [];
          qualityRadios.forEach(radio => {
            const option = radio.value === "Good Quality" ? "Normal Quality" : "Superb Quality";
            const available = screenRepair && qualities.includes(option);
            radio.closest(".screen-quality-card").hidden = !available;
            radio.disabled = !available;
            radio.required = false;
          });
          const visibleRadios = qualityRadios.filter(radio => !radio.disabled);
          qualityField.hidden = !screenRepair || !visibleRadios.length;
          qualityField.disabled = qualityField.hidden;
          if (screenRepair && visibleRadios.length) {
            if (!visibleRadios.some(radio => radio.checked)) visibleRadios[0].checked = true;
            visibleRadios.forEach(radio => { radio.required = true; });
          } else {
            qualityRadios.forEach(radio => { radio.checked = false; });
          }
          if (screenRepair) updateQualityImages();
        };
        issueSelect.addEventListener("change", updateQualityVisibility);
        brandSelect.addEventListener("change", () => {
          updateQualityImages();
          updateQualityVisibility();
        });
        modelInput.addEventListener("input", () => {
          updateQualityImages();
          updateQualityVisibility();
        });
        updateQualityVisibility();
        window.hfmFetch("/api/warranty-options")
          .then(async response => {
            if (!response.headers.get("content-type")?.includes("application/json")) {
              throw new Error("Warranty settings could not be loaded. Please open this page through the HomeFix Mobile server.");
            }
            const result = await response.json();
            if (!response.ok) throw new Error(result.message || "Warranty options are unavailable.");
            document.getElementById("superQualityWarranty").textContent = `${result.settings.superQualityDays}-day warranty from repair completion.`;
            document.getElementById("warrantyOptionsNotice").textContent = result.settings.allowWarrantyAccess
              ? ""
              : "Warranty form access is temporarily disabled by the service team.";
            warrantyOptionsReady = true;
          })
          .catch(error => {
            document.getElementById("warrantyOptionsNotice").textContent = error instanceof TypeError
              ? "Warranty settings could not be loaded. Please try again."
              : error.message;
          });
      }
      accountState = window.hfmFetch("/api/auth/me")
        .then(async response => {
          if (response.status === 401) return null;
          if (!response.ok) throw new Error("Could not verify your account. Please refresh and try again.");
          return response.json();
        })
        .then(data => {
          if (data?.user) {
            signedIn = true;
            form.querySelector('[name="name"]').value = data.user.name || "";
            form.querySelector('[name="phone"]').value = data.user.phone || "";
          }
          return signedIn ? "signed-in" : "guest";
        })
        .catch(error => {
          console.error("Could not load the signed-in account:", error);
          return "unavailable";
        });
    }
    form.addEventListener("submit", async event => {
      event.preventDefault();
      const submit = form.querySelector('button[type="submit"]');
      if (submit) submit.disabled = true;
      const values = Object.fromEntries(new FormData(form).entries());
      try {
        if (form.dataset.invalidRequestedIssues === "true") {
          throw new Error("The selected repairs could not be loaded. Please return to the service list and try again.");
        }
        if (values.issues) {
          try {
            values.issues = JSON.parse(values.issues);
          } catch (error) {
            throw new Error("The selected repairs could not be loaded. Please return to the service list and try again.");
          }
        }
        if (qualityField
          && values.screenQuality === "Super Quality"
          && !warrantyOptionsReady) {
          throw new Error("Warranty options are still loading or unavailable. Please refresh and try again.");
        }
        if ((await accountState) === "unavailable") {
          throw new Error("Could not verify your account. Please refresh and try again.");
        }
        values.warrantyQuality = values.screenQuality || "";
        const endpoint = signedIn ? "/api/account/repairs" : "/api/repairs";
        const response = await window.hfmFetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(values)
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.message || "Could not save your repair request.");
        try {
          sessionStorage.setItem("hfmBookingPhone", values.phone.toString());
        } catch (storageError) {
          console.error("Could not save the booking phone for this browser session:", storageError);
        }
        try {
          sessionStorage.removeItem("hfmServiceCart");
        } catch (storageError) {
          console.error("Could not clear the completed repair cart:", storageError);
        }
        location.assign(`booking-confirmation.html?ref=${encodeURIComponent(result.repair.reference)}`);
      } catch (error) {
        setNotice(form, error instanceof TypeError ? "Could not connect to HomeFix Mobile. Please try again." : error.message);
      } finally {
        if (submit) submit.disabled = false;
      }
    });
  });

  if (page === "phones") {
    const grid = document.getElementById("phoneBrandGrid");
    const search = document.getElementById("phoneSearch");
    const status = document.getElementById("phoneBrandStatus");
    const empty = document.getElementById("phoneEmpty");
    let availableBrands = [];
    const renderBrands = () => {
      const query = search.value.trim().toLowerCase();
      const visible = availableBrands.filter(brand => brand.toLowerCase().includes(query));
      grid.replaceChildren();
      visible.forEach(name => {
        const knownBrand = brands.find(brand => brand.name === name);
        const link = document.createElement("a");
        link.className = "brand-tile";
        link.href = `brand-models.html?brand=${encodeURIComponent(name)}`;
        const symbol = document.createElement("span");
        symbol.className = "brand-symbol";
        symbol.setAttribute("aria-hidden", "true");
        symbol.textContent = knownBrand ? knownBrand.symbol : name.charAt(0).toUpperCase();
        const label = document.createElement("span");
        label.textContent = name;
        link.append(symbol, label);
        grid.append(link);
      });
      empty.hidden = !availableBrands.length || visible.length > 0;
    };
    search.addEventListener("input", renderBrands);
    window.hfmFetch("/api/devices")
      .then(async response => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.message || "Phone brands could not be loaded.");
        if (!result || !Array.isArray(result.brands)
          || result.brands.some(name => typeof name !== "string" || !name.trim())) {
          throw new Error("The phone catalog returned an invalid brand list.");
        }
        availableBrands = mergeBrandNames(result.brands);
        if (!result.brands.length) {
          availableBrands = brands.map(brand => brand.name);
          renderBrands();
          status.textContent = availableBrands.length
            ? "Showing common phone brands. Repair availability is confirmed when you book."
            : "No brands are available yet. Please check back soon.";
          status.hidden = !availableBrands.length;
          return;
        }
        renderBrands();
        status.textContent = "";
        status.hidden = true;
      })
      .catch(error => {
        console.error("Could not load phone brands:", error);
        availableBrands = brands.map(brand => brand.name);
        renderBrands();
        status.textContent = availableBrands.length
          ? "The live catalog is unavailable. Showing common phone brands; repair availability is confirmed when you book."
          : error instanceof TypeError
            ? "Could not connect to the phone catalog. Please try again later."
            : error.message;
        status.hidden = false;
      });
  }

  if (page === "brand-models") {
    const brand = new URLSearchParams(location.search).get("brand")?.trim() || "";
    const title = document.getElementById("deviceBrandTitle");
    const description = document.getElementById("deviceBrandDescription");
    const search = document.getElementById("deviceModelSearch");
    const grid = document.getElementById("deviceModelGrid");
    const status = document.getElementById("deviceModelStatus");
    const empty = document.getElementById("deviceModelEmpty");
    if (brand.toLowerCase() === "other") {
      title.textContent = "Other";
      description.textContent = "Tell us about your device and the repair you need.";
      document.querySelector(".toolbar").hidden = true;
      grid.hidden = true;
      status.hidden = true;
      empty.hidden = true;
    } else {
      let models = [];
      title.textContent = brand || "Phone models";
      description.textContent = brand ? `Available ${brand} models for doorstep repair.` : "Choose a brand to browse available models.";
      if (!brand || brand.length > 60) {
        status.textContent = "Choose a valid brand from the phone selection page.";
      } else {
        document.title = `${brand} Models — HomeFix Mobile`;
        const renderModels = () => {
          const query = search.value.trim().toLowerCase();
          const visibleModels = models.filter(model => `${model.name} ${model.details}`.toLowerCase().includes(query));
          grid.replaceChildren();
          visibleModels.forEach(model => {
            const card = document.createElement("article");
            card.className = "phone-model-card";
            const visual = document.createElement("div");
            visual.className = "phone-model-visual";
            if (model.image && (/^https?:\/\//i.test(model.image) || (model.image.startsWith("/") && !model.image.startsWith("//")))) {
              const image = document.createElement("img");
              image.src = window.hfmImageUrl(model.image);
              image.alt = `${brand} ${model.name}`;
              image.loading = "lazy";
              image.addEventListener("error", () => {
                image.hidden = true;
                visual.classList.add("image-unavailable");
              }, { once: true });
              visual.append(image);
            } else {
              visual.classList.add("image-unavailable");
            }
            const copy = document.createElement("div");
            copy.className = "phone-model-copy";
            const heading = document.createElement("h2");
            heading.textContent = model.name;
            copy.append(heading);
            if (model.details) {
              const detail = document.createElement("p");
              detail.textContent = model.details;
              copy.append(detail);
            }
            const book = document.createElement("a");
            book.className = "button small";
            book.href = `service-selection.html?brand=${encodeURIComponent(brand)}&model=${encodeURIComponent(model.name)}`;
            book.textContent = "Choose a service";
            copy.append(book);
            card.append(visual, copy);
            grid.append(card);
          });
          empty.hidden = !models.length || visibleModels.length > 0;
        };
        const knownBrand = brands.find(item => item.name === brand);
        const fallbackModels = knownBrand
          ? knownBrand.models.map(name => ({ name, image: "", details: "" }))
          : [];
        const showFallbackModels = message => {
          models = fallbackModels;
          renderModels();
          status.textContent = fallbackModels.length
            ? message
            : `No ${brand} models are listed yet. Please contact us for help.`;
          status.hidden = !fallbackModels.length;
        };
        search.addEventListener("input", renderModels);
        window.hfmFetch(`/api/devices/${encodeURIComponent(brand)}`)
          .then(async response => {
            const result = await response.json();
            if (!response.ok) throw new Error(result.message || "Models could not be loaded.");
            if (!result || !Array.isArray(result.models)
              || result.models.some(model => !model || typeof model.name !== "string" || !model.name.trim())) {
              throw new Error("The phone catalog returned an invalid model list.");
            }
            const dynamicModels = result.models.map(model => ({
              name: model.name.trim(),
              image: typeof model.image === "string" ? model.image : "",
              details: typeof model.details === "string" ? model.details : ""
            }));
            models = mergeModels(fallbackModels, dynamicModels);
            title.textContent = typeof result.brand === "string" && result.brand.trim() ? result.brand : brand;
            if (!dynamicModels.length) {
              showFallbackModels("Showing popular models. Repair availability is confirmed when you book.");
              return;
            }
            renderModels();
            status.textContent = "";
            status.hidden = true;
          })
          .catch(error => {
            console.error(`Could not load ${brand} models:`, error);
            showFallbackModels(fallbackModels.length
              ? "The live catalog is unavailable. Showing popular models; repair availability is confirmed when you book."
              : error instanceof TypeError
                ? "Could not connect to the phone catalog. Please try again later."
                : error.message);
          });
      }
    }
  }

  if (page === "blog") {
    const search = document.getElementById("articleSearch");
    const category = document.getElementById("articleCategory");
    const articles = [...document.querySelectorAll(".article-card")];
    const empty = document.getElementById("articleEmpty");
    const filter = () => {
      let count = 0;
      articles.forEach(article => {
        const textMatch = article.textContent.toLowerCase().includes(search.value.trim().toLowerCase());
        const categoryMatch = category.value === "all" || article.dataset.category === category.value;
        article.hidden = !textMatch || !categoryMatch;
        if (!article.hidden) count++;
      });
      empty.hidden = count > 0;
    };
    search.addEventListener("input", filter);
    category.addEventListener("change", filter);
  }

  if (page === "faq") {
    const search = document.getElementById("faqSearch");
    const items = [...document.querySelectorAll(".faq-item")];
    const filter = () => {
      let count = 0;
      items.forEach(item => {
        item.hidden = !item.textContent.toLowerCase().includes(search.value.trim().toLowerCase());
        if (!item.hidden) count++;
      });
      document.getElementById("faqEmpty").hidden = count > 0;
    };
    search.addEventListener("input", filter);
  }

  if (page === "booking") {
    const form = document.getElementById("serviceBookingForm");
    const brand = form.querySelector('[name="brand"]');
    const params = new URLSearchParams(location.search);
    if (params.has("brand")) brand.value = params.get("brand");
  }

  if (page === "tracking") {
    document.getElementById("trackingForm").addEventListener("submit", async event => {
      event.preventDefault();
      const form = event.currentTarget;
      const values = Object.fromEntries(new FormData(form).entries());
      const reference = values.reference.toString().trim().toUpperCase();
      const phone = values.phone.toString().replace(/\D/g, "");
      const result = document.getElementById("trackingResult");
      result.replaceChildren();
      try {
        const response = await window.hfmFetch(`/api/repairs/${encodeURIComponent(reference)}/lookup`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ phone })
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.message || "Could not find that request.");
        const booking = data.repair;
        const card = document.createElement("div");
        card.className = "tracking-card";
        const heading = document.createElement("h2");
        heading.textContent = `Request ${booking.reference}`;
        const details = document.createElement("p");
        details.textContent = `${booking.brand} ${booking.model} · ${booking.issue}`;
        const status = document.createElement("p");
        status.textContent = `Status: ${booking.status}`;
        const visit = document.createElement("p");
        visit.textContent = `Preferred visit: ${booking.slot}`;
        const technician = document.createElement("p");
        technician.textContent = `Technician: ${booking.technicianName || "Assignment pending"}${booking.technicianPhone ? ` · ${booking.technicianPhone}` : ""}`;
        const fees = document.createElement("p");
        const quoteReady = [booking.deliveryFee, booking.partsFee, booking.technicianFee]
          .every(amount => amount !== null && amount !== undefined);
        const feeValue = amount => amount === null || amount === undefined ? "To be confirmed" : `₹${Number(amount).toLocaleString("en-IN")}`;
        fees.textContent = `Delivery: ${feeValue(booking.deliveryFee)} · Parts: ${feeValue(booking.partsFee)} · Technician: ${feeValue(booking.technicianFee)} · Total: ${quoteReady ? feeValue(booking.deliveryFee + booking.partsFee + booking.technicianFee) : "To be confirmed"}`;
        const inspection = document.createElement("p");
        inspection.className = "booking-fee-notice";
        inspection.textContent = booking.inspectionFeeDue
          ? booking.inspectionFeePaid
            ? "The ₹99 inspection fee due after declining repair has been paid."
            : "Repair was declined after device opening. The mandatory ₹99 inspection fee is due."
          : "A ₹99 inspection fee applies only if you decline repair after the technician opens the device.";
        card.append(heading, details, status, visit, technician, fees, inspection);
        if (booking.inspectionFeeDue && !booking.inspectionFeePaid) {
          const payInspection = document.createElement("a");
          payInspection.className = "button small";
          payInspection.href = `booking-confirmation.html?ref=${encodeURIComponent(booking.reference)}`;
          payInspection.textContent = "Pay ₹99 inspection fee";
          card.append(payInspection);
        } else if (booking.status !== "Repair declined" && quoteReady && booking.amount > 0) {
          const payQuote = document.createElement("a");
          payQuote.className = "button outline small";
          payQuote.href = `booking-confirmation.html?ref=${encodeURIComponent(booking.reference)}`;
          payQuote.textContent = booking.paymentStatus === "paid" ? "View payment confirmation" : "Pay confirmed quote";
          card.append(payQuote);
        }
        if (booking.warrantyQuality === "Good Quality") {
          const noWarranty = document.createElement("p");
          noWarranty.className = "small-copy";
          noWarranty.textContent = "Good Quality screen selected — no warranty included.";
          card.append(noWarranty);
        }
        if (booking.warrantyQuality === "Super Quality" && !booking.warrantyReleasedAt) {
          const warrantyStatus = document.createElement("p");
          warrantyStatus.className = "small-copy";
          warrantyStatus.textContent = "Your Super Quality warranty form will appear here after repair completion, confirmed payment, and manual release by an administrator.";
          card.append(warrantyStatus);
        }
        if (booking.warrantyId && booking.warrantyReleasedAt) {
          const warranty = document.createElement("a");
          warranty.className = "button outline small";
          warranty.href = `warranty.html?certificate=${encodeURIComponent(booking.warrantyId)}`;
          warranty.textContent = "Verify digital warranty";
          card.append(warranty);
        }
        result.append(card);
      } catch (error) {
        const message = document.createElement("p");
        message.className = "notice";
        message.textContent = error instanceof TypeError
          ? "Could not connect to HomeFix Mobile. Please try again."
          : error.message;
        result.append(message);
      }
    });
    const params = new URLSearchParams(location.search);
    if (params.has("ref")) {
      const refInput = document.getElementById("trackingRef");
      refInput.value = params.get("ref");
    }
  }

  if (page === "reviews") {
    const list = document.getElementById("reviewList");
    const renderReviews = () => {
      const reviews = readList(storageKeys.reviews);
      list.replaceChildren();
      reviews.forEach(review => list.append(createReviewCard(review)));
      document.getElementById("reviewCount").textContent = `${reviews.length} ${reviews.length === 1 ? "review" : "reviews"}`;
      document.getElementById("reviewEmpty").hidden = reviews.length > 0;
    };
    document.getElementById("reviewForm").addEventListener("submit", event => {
      event.preventDefault();
      const form = event.currentTarget;
      const values = Object.fromEntries(new FormData(form).entries());
      const reviews = readList(storageKeys.reviews);
      reviews.unshift({ name: values.name.trim(), rating: Number(values.rating), review: values.review.trim(), createdAt: new Date().toISOString() });
      writeList(storageKeys.reviews, reviews);
      form.reset();
      setNotice(form, "Thanks for sharing your feedback.");
      renderReviews();
    });
    renderReviews();
  }

  const homeReviewList = document.getElementById("homeReviewList");
  if (homeReviewList) {
    const reviews = readList(storageKeys.reviews);
    reviews.slice(0, 3).forEach(review => homeReviewList.append(createReviewCard(review)));
    document.getElementById("homeReviewEmpty").hidden = reviews.length > 0;
  }

  if (page === "contact") {
    document.getElementById("contactForm").addEventListener("submit", async event => {
      event.preventDefault();
      const form = event.currentTarget;
      const submit = form.querySelector('button[type="submit"]');
      submit.disabled = true;
      try {
        const response = await window.hfmFetch("/api/contact-messages", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(Object.fromEntries(new FormData(form).entries()))
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.message || "Could not send your message.");
        form.reset();
        setNotice(form, result.message);
      } catch (error) {
        setNotice(form, error instanceof TypeError
          ? "Could not connect to HomeFix Mobile. Please try again."
          : error.message);
      } finally {
        submit.disabled = false;
      }
    });
  }

  if (page === "signup") {
    preservePostAuthDestination("login.html");
    document.getElementById("signupForm").addEventListener("submit", event => {
      event.preventDefault();
      const form = event.currentTarget;
      const values = Object.fromEntries(new FormData(form).entries());
      window.hfmFetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values)
      })
        .then(async response => {
          const result = await response.json();
          if (!response.ok) throw new Error(result.message || "Could not create your account.");
          location.href = postAuthDestination();
        })
        .catch(error => setNotice(form, error instanceof TypeError ? "Could not reach the server. Please try again." : error.message));
    });
  }

  if (page === "login") {
    preservePostAuthDestination("sign-up.html");
    document.getElementById("loginForm").addEventListener("submit", event => {
      event.preventDefault();
      const form = event.currentTarget;
      const values = Object.fromEntries(new FormData(form).entries());
      window.hfmFetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values)
      })
        .then(async response => {
          const result = await response.json();
          if (!response.ok) throw new Error(result.message || "Could not log in.");
          location.href = postAuthDestination();
        })
        .catch(error => setNotice(form, error instanceof TypeError ? "Could not reach the server. Please try again." : error.message));
    });

    const recoveryPanel = document.getElementById("forgotPasswordPanel");
    const showRecovery = document.getElementById("showRecovery");
    const closeRecovery = document.getElementById("closeRecovery");
    const forgotForm = document.getElementById("forgotPasswordForm");
    const resetForm = document.getElementById("resetCodeForm");
    if (recoveryPanel && showRecovery && closeRecovery && forgotForm && resetForm) {
      showRecovery.addEventListener("click", event => {
        event.preventDefault();
        recoveryPanel.hidden = false;
        recoveryPanel.scrollIntoView({ behavior: "smooth", block: "nearest" });
      });
      closeRecovery.addEventListener("click", () => {
        recoveryPanel.hidden = true;
        forgotForm.reset();
        resetForm.reset();
        resetForm.hidden = true;
        forgotForm.hidden = false;
        document.querySelectorAll("#forgotPasswordPanel [data-form-notice]").forEach(node => node.textContent = "");
        document.getElementById("recoveryComplete").hidden = true;
        document.getElementById("recoveryHeading").textContent = "Reset your password";
      });

      forgotForm.addEventListener("submit", async event => {
        event.preventDefault();
        const submit = forgotForm.querySelector('button[type="submit"]');
        submit.disabled = true;
        setNotice(forgotForm, "");
        const identifier = new FormData(forgotForm).get("identifier").toString();
        try {
          const response = await window.hfmFetch("/api/auth/forgot-password", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ identifier })
          });
          const result = await response.json();
          if (!response.ok) throw new Error(result.message || "Could not send a verification code.");
          document.getElementById("resetIdentifier").value = identifier;
          resetForm.hidden = false;
          setNotice(forgotForm, result.message);
        } catch (error) {
          setNotice(forgotForm, error instanceof TypeError ? "Could not reach HomeFix Mobile. Please try again." : error.message);
        } finally {
          submit.disabled = false;
        }
      });

      resetForm.addEventListener("submit", async event => {
        event.preventDefault();
        const submit = resetForm.querySelector('button[type="submit"]');
        submit.disabled = true;
        setNotice(resetForm, "");
        const values = Object.fromEntries(new FormData(resetForm).entries());
        values.identifier = document.getElementById("resetIdentifier").value;
        try {
          const response = await window.hfmFetch("/api/auth/reset-password", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(values)
          });
          const result = await response.json();
          if (!response.ok) throw new Error(result.message || "Could not reset your password.");
          resetForm.hidden = true;
          forgotForm.hidden = true;
          document.getElementById("recoveryHeading").textContent = "Password updated";
          document.getElementById("recoveryComplete").hidden = false;
          document.getElementById("recoveryComplete").textContent = `${result.message} You can now sign in.`;
        } catch (error) {
          setNotice(resetForm, error instanceof TypeError ? "Could not reach HomeFix Mobile. Please try again." : error.message);
        } finally {
          submit.disabled = false;
        }
      });
    }
  }

  const googleContainer = document.getElementById("googleSignIn");
  if (googleContainer && (page === "login" || page === "signup")) {
    const divider = document.querySelector(".auth-divider");
    const configureGoogle = async () => {
      try {
        const response = await window.hfmFetch("/api/auth/config");
        const config = await response.json();
        if (!response.ok) throw new Error(config.message || "Could not load Google sign-in settings.");
        if (!config.googleClientId) {
          googleContainer.hidden = true;
          if (divider) divider.hidden = true;
          return;
        }

        const initialize = () => {
          if (!window.google?.accounts?.id) return;
          window.google.accounts.id.initialize({
            client_id: config.googleClientId,
            callback: async ({ credential }) => {
              const notice = document.getElementById("googleNotice");
              notice.textContent = "";
              try {
                const signInResponse = await window.hfmFetch("/api/auth/google", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ credential })
                });
                const result = await signInResponse.json();
                if (!signInResponse.ok) throw new Error(result.message || "Could not sign in with Google.");
                location.href = "dashboard.html";
              } catch (error) {
                notice.textContent = error instanceof TypeError ? "Could not reach HomeFix Mobile. Please try again." : error.message;
              }
            }
          });
          window.google.accounts.id.renderButton(googleContainer, {
            type: "standard",
            theme: "outline",
            size: "large",
            shape: "pill",
            text: page === "signup" ? "signup_with" : "signin_with",
            width: Math.min(360, googleContainer.clientWidth || 360)
          });
        };

        if (window.google?.accounts?.id) {
          initialize();
        } else {
          const googleScript = document.querySelector('script[src^="https://accounts.google.com/gsi/client"]');
          if (googleScript) {
            googleScript.addEventListener("load", initialize, { once: true });
            googleScript.addEventListener("error", () => {
              document.getElementById("googleNotice").textContent = "Google sign-in could not load. Please use your phone or email instead.";
            }, { once: true });
          }
        }
      } catch (error) {
        document.getElementById("googleNotice").textContent = error instanceof TypeError
          ? "Google sign-in settings could not be loaded."
          : error.message;
      }
    };
    configureGoogle();
  }

  if (page === "promotions") {
    const countdown = document.getElementById("promotionCountdown");
    const updateCountdown = () => {
      const now = new Date();
      const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);
      const remaining = Math.max(0, nextMonth.getTime() - now.getTime());
      const values = [
        [Math.floor(remaining / 86400000), "days"],
        [Math.floor((remaining / 3600000) % 24), "hours"],
        [Math.floor((remaining / 60000) % 60), "minutes"]
      ];
      countdown.replaceChildren();
      values.forEach(([value, unit]) => {
        const block = document.createElement("span");
        block.append(document.createTextNode(String(value)));
        const label = document.createElement("small");
        label.textContent = unit;
        block.append(label);
        countdown.append(block);
      });
    };
    updateCountdown();
    window.setInterval(updateCountdown, 60000);
  }

  if (page === "technician") {
    const team = [
      { name: "Repair Specialist", initial: "R", role: "Mobile repair technician", skills: ["Screen and display diagnosis", "Battery and charging repairs", "Device health checks"], experience: "Experienced in common smartphone repairs", status: "Appointment confirmed by the service team" },
      { name: "Device Care Technician", initial: "D", role: "Diagnostics and device care", skills: ["Charging port and audio issues", "Software troubleshooting", "Customer device handover"], experience: "Focused on careful diagnostics and clear updates", status: "Availability depends on your selected visit time" }
    ];
    const select = document.getElementById("technicianSelect");
    const profile = document.getElementById("technicianProfile");
    team.forEach((person, index) => select.add(new Option(person.name, String(index))));
    const renderProfile = () => {
      const person = team[Number(select.value)];
      profile.replaceChildren();
      const avatar = document.createElement("div");
      avatar.className = "technician-avatar";
      avatar.setAttribute("aria-hidden", "true");
      avatar.textContent = person.initial;
      const details = document.createElement("div");
      details.innerHTML = `<span class="eyebrow">${person.role}</span><h2></h2><p></p><p class="notice"></p><h3>Areas of support</h3><ul></ul>`;
      details.querySelector("h2").textContent = person.name;
      details.querySelector("p").textContent = person.experience;
      details.querySelector(".notice").textContent = person.status;
      const list = details.querySelector("ul");
      person.skills.forEach(skill => {
        const item = document.createElement("li");
        item.textContent = skill;
        list.append(item);
      });
      profile.append(avatar, details);
    };
    select.addEventListener("change", renderProfile);
    renderProfile();
  }
})();
