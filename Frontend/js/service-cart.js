// Keep the service-selection cart isolated from the catalog and shared page behavior.
(() => {
  const cart = document.getElementById("serviceCart");
  const grid = document.getElementById("serviceSelectionGrid");
  if (!cart || !grid) return;

  const storageKey = "hfmServiceCart";
  const itemsNode = document.getElementById("serviceCartItems");
  const emptyNode = document.getElementById("serviceCartEmpty");
  const countNode = document.getElementById("serviceCartCount");
  const subtotalNode = document.getElementById("serviceCartSubtotal");
  const totalNode = document.getElementById("serviceCartTotal");
  const previewTotalNode = document.getElementById("serviceCartPreviewTotal");
  const noticeNode = document.getElementById("serviceCartNotice");
  const authChoices = document.getElementById("serviceCartAuthChoices");
  const bookButton = document.getElementById("serviceCartBook");
  const toggleButton = document.getElementById("serviceCartToggle");
  const selectionParams = new URLSearchParams(location.search);
  const selectedBrand = selectionParams.get("brand") || "";
  const selectedModel = selectionParams.get("model") || "";
  const items = new Map();

  function isCartItem(item) {
    return item
      && typeof item.brand === "string"
      && typeof item.model === "string"
      && typeof item.issue === "string"
      && Number.isFinite(item.price)
      && item.price >= 0;
  }

  function itemKey(item) {
    return JSON.stringify([item.brand, item.model, item.issue]);
  }

  function formatPrice(amount) {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 0
    }).format(amount);
  }

  function readCart() {
    try {
      const saved = sessionStorage.getItem(storageKey);
      if (!saved) return [];
      const parsed = JSON.parse(saved);
      if (!Array.isArray(parsed) || parsed.some(item => !isCartItem(item))) {
        throw new Error("The saved repair cart contains invalid items.");
      }
      return parsed.filter(item => item.brand === selectedBrand && item.model === selectedModel);
    } catch (error) {
      console.error("Could not read the saved repair cart:", error);
      noticeNode.textContent = "Your saved cart could not be loaded. Please add your repair again.";
      return [];
    }
  }

  function saveCart() {
    try {
      sessionStorage.setItem(storageKey, JSON.stringify([...items.values()]));
    } catch (error) {
      console.error("Could not save the repair cart in this browser session:", error);
      noticeNode.textContent = "Your browser could not save this cart. Keep this page open while booking.";
    }
  }

  function updateCardButtons() {
    grid.querySelectorAll("[data-cart-service]").forEach(button => {
      let service;
      try {
        service = JSON.parse(button.dataset.cartService);
      } catch (error) {
        console.error("Could not read a service from the repair catalog:", error);
        return;
      }
      const selected = items.has(itemKey(service));
      button.textContent = selected ? "Remove from Cart" : "Add to Cart";
      button.setAttribute("aria-pressed", String(selected));
      button.setAttribute("aria-label", `${selected ? "Remove" : "Add"} ${service.issue} for ${service.brand} ${service.model} ${selected ? "from" : "to"} cart`);
      button.classList.toggle("outline", selected);
    });
  }

  function render() {
    const selected = [...items.values()];
    const total = selected.reduce((sum, item) => sum + item.price, 0);
    const formattedTotal = formatPrice(total);

    itemsNode.replaceChildren();
    selected.forEach(item => {
      const row = document.createElement("article");
      row.className = "service-cart-item";
      const details = document.createElement("div");
      const title = document.createElement("strong");
      title.textContent = item.issue;
      const device = document.createElement("span");
      device.textContent = `${item.brand} ${item.model}`;
      details.append(title, device);
      const amount = document.createElement("strong");
      amount.textContent = formatPrice(item.price);
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "service-cart-remove";
      remove.dataset.cartRemove = item.issue;
      remove.textContent = "Remove";
      remove.setAttribute("aria-label", `Remove ${item.issue} for ${item.brand} ${item.model}`);
      row.append(details, amount, remove);
      itemsNode.append(row);
    });

    countNode.textContent = String(selected.length);
    subtotalNode.textContent = formattedTotal;
    totalNode.textContent = formattedTotal;
    previewTotalNode.textContent = formattedTotal;
    emptyNode.hidden = selected.length > 0;
    bookButton.disabled = selected.length === 0;
    updateCardButtons();
  }

  function bookingUrl(selectedServices) {
    const [firstService] = selectedServices;
    const params = new URLSearchParams({
      brand: firstService.brand,
      model: firstService.model,
      issue: firstService.issue,
      issues: JSON.stringify(selectedServices.map(item => item.issue))
    });
    return `service-booking.html?${params}`;
  }

  function authUrl(page, destination) {
    const params = new URLSearchParams({ returnTo: destination });
    return `${page}?${params}`;
  }

  function setExpanded(expanded) {
    cart.classList.toggle("is-expanded", expanded);
    toggleButton.setAttribute("aria-expanded", String(expanded));
  }

  grid.addEventListener("click", event => {
    const button = event.target.closest("[data-cart-service]");
    if (!button || button.disabled) return;

    let service;
    try {
      service = JSON.parse(button.dataset.cartService);
    } catch (error) {
      console.error("Could not read a service from the repair catalog:", error);
      noticeNode.textContent = "This service could not be added. Please refresh the catalog and try again.";
      return;
    }
    if (!isCartItem(service)) {
      noticeNode.textContent = "This service has invalid price details and cannot be added.";
      return;
    }
    const key = itemKey(service);
    if (items.has(key)) items.delete(key);
    else if (items.size >= 10) {
      noticeNode.textContent = "You can book up to 10 services in one request.";
      return;
    } else items.set(key, service);
    authChoices.hidden = true;
    noticeNode.textContent = "";
    saveCart();
    render();
    if (window.matchMedia("(max-width: 760px)").matches) setExpanded(true);
  });

  itemsNode.addEventListener("click", event => {
    const button = event.target.closest("[data-cart-remove]");
    if (!button) return;
    const item = [...items.values()].find(entry => entry.issue === button.dataset.cartRemove);
    if (!item) return;
    items.delete(itemKey(item));
    authChoices.hidden = true;
    noticeNode.textContent = "";
    saveCart();
    render();
  });

  function syncCatalog(services) {
    const currentServices = new Map(services.map(service => [
      itemKey({ brand: selectedBrand, model: selectedModel, issue: service.issue }),
      service
    ]));
    let removedUnavailableService = false;
    for (const [key, item] of items) {
      const latest = currentServices.get(key);
      if (!latest || !latest.inStock) {
        items.delete(key);
        removedUnavailableService = true;
      } else {
        const price = latest.specialOffer
          ? latest.price * (1 - latest.discountPercent / 100)
          : latest.price;
        items.set(key, { ...item, price });
      }
    }
    if (removedUnavailableService) authChoices.hidden = true;
    saveCart();
    render();
    if (removedUnavailableService) {
      noticeNode.textContent = "A repair that is no longer available was removed from your cart.";
    }
  }

  grid.addEventListener("service-catalog-updated", event => syncCatalog(event.detail.services));

  toggleButton.addEventListener("click", () => {
    setExpanded(!cart.classList.contains("is-expanded"));
  });
  document.getElementById("serviceCartClose").addEventListener("click", () => setExpanded(false));

  bookButton.addEventListener("click", async () => {
    const selectedServices = [...items.values()];
    if (!selectedServices.length) return;

    bookButton.disabled = true;
    authChoices.hidden = true;
    noticeNode.textContent = "Checking your account…";
    try {
      const response = await fetch("/api/auth/me", {
        cache: "no-store",
        credentials: "same-origin"
      });
      if (selectedServices.some(item => !items.has(itemKey(item)))) return;
      const destination = bookingUrl(selectedServices);
      if (response.status === 401) {
        document.getElementById("serviceCartSignup").href = authUrl("sign-up.html", destination);
        document.getElementById("serviceCartLogin").href = authUrl("login.html", destination);
        noticeNode.textContent = "Sign in or create an account to continue.";
        authChoices.hidden = false;
        return;
      }
      if (!response.ok) throw new Error("We could not verify your account. Please try again.");
      const result = await response.json();
      if (!result || !result.user) throw new Error("We could not verify your account. Please try again.");
      location.assign(destination);
    } catch (error) {
      noticeNode.textContent = error instanceof TypeError
        ? "Could not connect to HomeFix Mobile. Please try again."
        : error.message;
    } finally {
      bookButton.disabled = items.size === 0;
    }
  });

  readCart().forEach(item => items.set(itemKey(item), item));
  render();
  const alreadyLoadedServices = [...grid.querySelectorAll("[data-cart-service]")].flatMap(button => {
    try {
      return [{ ...JSON.parse(button.dataset.cartService), inStock: !button.disabled }];
    } catch (error) {
      console.error("Could not read a service from the loaded repair catalog:", error);
      return [];
    }
  });
  if (alreadyLoadedServices.length) syncCatalog(alreadyLoadedServices);
  setExpanded(!window.matchMedia("(max-width: 760px)").matches);
})();
