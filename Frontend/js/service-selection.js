// Keep device-specific service discovery separate from shared site-wide page behavior.
(() => {
  const params = new URLSearchParams(location.search);
  const brand = (params.get("brand") || "").trim();
  const model = (params.get("model") || "").trim();
  const grid = document.getElementById("serviceSelectionGrid");
  const status = document.getElementById("serviceSelectionStatus");
  const empty = document.getElementById("serviceSelectionEmpty");
  const title = document.getElementById("serviceSelectionTitle");
  const description = document.getElementById("serviceSelectionDescription");
  const device = document.getElementById("serviceSelectionDevice");
  const serviceCount = document.getElementById("serviceSelectionCount");
  const refreshLabel = document.getElementById("serviceSelectionRefresh");
  const retryButton = document.getElementById("serviceSelectionRetry");
  const refreshInterval = 30_000;
  let requestController;
  let hasLoadedCatalog = false;

  // Format the listed estimate using the site's Indian rupee conventions.
  function formatPrice(amount) {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 0
    }).format(amount);
  }

  function serviceIconPath(issue) {
    const name = issue.toLowerCase();
    if (name.includes("battery")) return "M9 3h6v2h3v16H6V5h3V3Zm-1 6h8v8H8z M10 7h4";
    if (name.includes("screen") || name.includes("display")) return "M8 3h8a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm0 3h8v10H8zm3 12h2";
    if (name.includes("charg") || name.includes("port")) return "M9 3v5m6-5v5M7 8h10v3a5 5 0 0 1-5 5v5m-5-13v3a5 5 0 0 0 5 5";
    if (name.includes("mic")) return "M12 15a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3Zm-6-4a6 6 0 0 0 12 0m-6 6v4m-3 0h6";
    if (name.includes("speaker") || name.includes("audio")) return "M4 10v4h4l5 4V6l-5 4H4Zm12-1a4 4 0 0 1 0 6m2-9a8 8 0 0 1 0 12";
    if (name.includes("camera")) return "M4 8h4l2-2h4l2 2h4v11H4V8Zm8 2a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z";
    if (name.includes("glass")) return "m12 3 8 4-8 4-8-4 8-4Zm-8 9 8 4 8-4m-16 5 8 4 8-4";
    return "m14 6 4-4 4 4-4 4m-2-2-8 8m-3-3 3 3-5 5H3v-3l5-5Z";
  }

  function createServiceIcon(issue) {
    const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    icon.setAttribute("class", "service-selection-icon");
    icon.setAttribute("viewBox", "0 0 24 24");
    icon.setAttribute("fill", "none");
    icon.setAttribute("stroke", "currentColor");
    icon.setAttribute("stroke-width", "1.7");
    icon.setAttribute("stroke-linecap", "round");
    icon.setAttribute("stroke-linejoin", "round");
    icon.setAttribute("aria-hidden", "true");

    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", serviceIconPath(issue));
    icon.append(path);
    return icon;
  }

  // Build each service card using text nodes so catalog content is never treated as HTML.
  function createServiceCard(service) {
    const card = document.createElement("article");
    card.className = "service-selection-card service-selection-card--compact";
    const imageUrl = service.previewImage
      && (/^https?:\/\//i.test(service.previewImage)
        || (service.previewImage.startsWith("/") && !service.previewImage.startsWith("//")))
      ? service.previewImage
      : "";

    if (imageUrl) {
      const image = document.createElement("img");
      image.className = "service-selection-image";
      image.src = imageUrl;
      image.alt = `${brand} ${model} ${service.issue} repair`;
      image.loading = "lazy";
      image.addEventListener("error", () => image.remove(), { once: true });
      card.append(image);
    }

    const stock = document.createElement("span");
    stock.className = "service-selection-status";
    stock.textContent = service.inStock ? "In stock · Available" : "Out of stock";
    stock.classList.toggle("unavailable", !service.inStock);

    const heading = document.createElement("h2");
    heading.textContent = service.issue;
    const title = document.createElement("div");
    title.className = "service-selection-title";
    title.append(createServiceIcon(service.issue), heading);

    if (Array.isArray(service.qualityOptions) && service.qualityOptions.length) {
      const qualities = document.createElement("p");
      qualities.className = "service-selection-offer";
      qualities.textContent = `Quality options: ${service.qualityOptions.join(" · ")}`;
      card.append(qualities);
    }

    if (service.warrantyDetails) {
      const warrantyHeading = document.createElement("strong");
      warrantyHeading.className = "service-selection-warranty-heading";
      warrantyHeading.textContent = "Warranty details";
      const warrantyDetails = document.createElement("p");
      warrantyDetails.className = "small-copy service-selection-warranty";
      warrantyDetails.textContent = service.warrantyDetails;
      card.append(warrantyHeading, warrantyDetails);
    }

    const priceRow = document.createElement("div");
    priceRow.className = "service-selection-prices";
    const salePrice = service.specialOffer
      ? service.price * (1 - service.discountPercent / 100)
      : service.price;
    const price = document.createElement("strong");
    price.textContent = `From ${formatPrice(salePrice)}`;
    priceRow.append(price);

    if (service.specialOffer && service.discountPercent > 0) {
      const originalPrice = document.createElement("s");
      originalPrice.textContent = formatPrice(service.price);
      priceRow.append(originalPrice);
    }

    const note = document.createElement("p");
    note.className = "small-copy";
    note.textContent = service.specialOffer
      ? `Special offer · ${service.discountPercent}% off. Final quote is confirmed before repair.`
      : "Admin-managed starting estimate. Final quote is confirmed before repair.";

    const addButton = document.createElement("button");
    addButton.className = "button small";
    addButton.type = "button";
    addButton.textContent = "Add to Cart";
    addButton.disabled = !service.inStock;
    addButton.setAttribute("aria-label", `Add ${service.issue} for ${brand} ${model} to cart`);
    addButton.dataset.cartService = JSON.stringify({
      brand,
      model,
      issue: service.issue,
      price: salePrice
    });

    const actions = document.createElement("div");
    actions.className = "service-selection-actions";
    actions.append(addButton);

    if (["Screen Replacement", "Battery Replacement"].includes(service.issue)) {
      const viewButton = document.createElement("button");
      const serviceLabel = service.issue === "Screen Replacement" ? "Screen" : "Battery";
      viewButton.className = "button outline small";
      viewButton.type = "button";
      viewButton.textContent = `View ${serviceLabel} Image`;
      viewButton.dataset.viewServiceImage = imageUrl;
      viewButton.dataset.serviceTitle = `${brand} ${model} ${service.issue}`;
      viewButton.setAttribute("aria-label", `View ${serviceLabel.toLowerCase()} replacement image for ${brand} ${model}`);
      actions.append(viewButton);
    }

    card.append(stock, title, priceRow, note, actions);
    return card;
  }

  // Validate catalog records before displaying their prices or availability.
  function isValidService(service) {
    return service
      && typeof service.issue === "string"
      && service.issue.trim()
      && (service.qualityOptions === undefined || service.qualityOptions === null
        || (Array.isArray(service.qualityOptions)
          && service.qualityOptions.every(option => ["Normal Quality", "Superb Quality"].includes(option))))
      && (service.warrantyDetails === undefined || typeof service.warrantyDetails === "string")
      && Number.isFinite(service.price)
      && typeof service.inStock === "boolean"
      && typeof service.specialOffer === "boolean"
      && Number.isFinite(service.discountPercent)
      && service.discountPercent >= 0
      && service.discountPercent <= 100;
  }

  // Replace the visible cards with the latest data received from the admin catalog.
  function renderServices(services) {
    grid.replaceChildren(...services.map(createServiceCard));
    grid.dispatchEvent(new CustomEvent("service-catalog-updated", { detail: { services } }));
    empty.hidden = services.length > 0;
    serviceCount.textContent = `${services.length} ${services.length === 1 ? "service" : "services"} listed`;
  }

  // Request the selected device's catalog records and report failures accessibly.
  async function loadServices() {
    if (requestController) requestController.abort();
    const controller = new AbortController();
    requestController = controller;
    const isInitialLoad = !hasLoadedCatalog;
    retryButton.hidden = true;
    retryButton.disabled = true;
    if (isInitialLoad) {
      status.textContent = "Loading repair services…";
      status.hidden = false;
    } else {
      refreshLabel.textContent = "Refreshing live catalog…";
    }

    try {
      const query = new URLSearchParams({ brand, model });
      const response = await window.hfmFetch(`/api/services/catalog?${query}`, {
        cache: "no-store",
        signal: controller.signal
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Repair services could not be loaded.");
      if (!result || !Array.isArray(result.services) || result.services.some(service => !isValidService(service))) {
        throw new Error("The repair catalog returned invalid service details.");
      }

      renderServices(result.services);
      hasLoadedCatalog = true;
      status.textContent = "";
      status.hidden = true;
      refreshLabel.textContent = `Updated ${new Intl.DateTimeFormat("en-IN", {
        hour: "numeric",
        minute: "2-digit"
      }).format(new Date())} · Refreshes every 30 seconds`;
    } catch (error) {
      if (error.name === "AbortError") return;
      console.error("Could not load repair services:", error);
      if (grid.childElementCount) {
        refreshLabel.textContent = "Could not refresh; showing the last loaded catalog";
      } else {
        status.textContent = error instanceof TypeError
          ? "Could not connect to the repair catalog. Please try again later."
          : error.message;
        status.hidden = false;
        retryButton.hidden = false;
      }
    } finally {
      retryButton.disabled = false;
      if (requestController === controller) requestController = null;
    }
  }

  // Start periodic availability checks and refresh promptly when the page becomes visible.
  function startCatalogUpdates() {
    window.setInterval(loadServices, refreshInterval);
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) loadServices();
    });
    retryButton.addEventListener("click", loadServices);
  }

  const imageDialog = document.getElementById("serviceImageDialog");
  if (imageDialog) {
    const image = document.getElementById("serviceImageDialogImage");
    const message = document.getElementById("serviceImageDialogMessage");
    const dialogTitle = document.getElementById("serviceImageDialogTitle");
    grid.addEventListener("click", event => {
      const button = event.target.closest("[data-view-service-image]");
      if (!button) return;
      dialogTitle.textContent = button.dataset.serviceTitle;
      image.hidden = !button.dataset.viewServiceImage;
      message.hidden = Boolean(button.dataset.viewServiceImage);
      image.removeAttribute("src");
      if (button.dataset.viewServiceImage) {
        image.src = button.dataset.viewServiceImage;
        image.alt = `${button.dataset.serviceTitle} image`;
      } else {
        message.textContent = "An image has not been uploaded for this service yet.";
      }
      imageDialog.showModal();
    });
    imageDialog.querySelector("[data-dialog-close]").addEventListener("click", () => imageDialog.close());
  }

  // Show a useful route back when the selection URL is incomplete or invalid.
  if (!brand || brand.length > 60 || !model || model.length > 100) {
    title.textContent = "Choose your phone first";
    description.textContent = "Select a brand and model to browse the repair services available for your device.";
    device.textContent = "No phone selected";
    serviceCount.textContent = "Choose a device to see available services";
    status.textContent = "Choose a valid phone brand and model to continue.";
    status.hidden = false;
    grid.hidden = true;
    document.getElementById("serviceSelectionBack").href = "phone-selection.html";
  } else {
    document.title = `${brand} ${model} Repair Services — HomeFix Mobile`;
    title.textContent = `Repair services for ${brand} ${model}`;
    description.textContent = "Compare current repair estimates and choose the service you need.";
    device.textContent = `${brand} ${model}`;
    document.getElementById("serviceSelectionBack").href = `brand-models.html?brand=${encodeURIComponent(brand)}`;
    loadServices();
    startCatalogUpdates();
  }
})();
