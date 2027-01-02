if (!window.hfmClerkReady) {
  const clerkProvider = document.createElement("script");
  clerkProvider.src = new URL("clerk-provider.js", document.currentScript.src).toString();
  clerkProvider.async = true;
  document.head.append(clerkProvider);
}

if (document.getElementById("brandGrid")) {
  const brandGrid = document.getElementById("brandGrid");
  const status = document.getElementById("brandCatalogStatus");
  const knownBrands = window.HFM_DEVICE_BRANDS || [];
  const bookingBrand = document.getElementById("bookingBrand");
  const fallbackBrands = knownBrands.map(brand => brand.name).filter(name => typeof name === "string" && name.trim());
  const mergeBrandNames = names => {
    const merged = new Map(fallbackBrands.map(name => [name.toLowerCase(), name]));
    names.forEach(name => {
      const normalized = name.trim();
      const key = normalized.toLowerCase();
      if (!merged.has(key)) merged.set(key, normalized);
    });
    return [...merged.values()];
  };
  const renderBrands = names => {
    const tiles = document.createDocumentFragment();
    names.forEach(name => {
      const brand = knownBrands.find(item => item.name === name);
      const link = document.createElement("a");
      link.className = "brand-tile";
      link.href = `brand-models.html?brand=${encodeURIComponent(name)}`;
      const symbol = document.createElement("span");
      symbol.className = "brand-symbol";
      symbol.setAttribute("aria-hidden", "true");
      symbol.textContent = brand ? brand.symbol : name.charAt(0).toUpperCase();
      const label = document.createElement("span");
      label.textContent = name;
      link.append(symbol, label);
      tiles.append(link);
      if (bookingBrand && ![...bookingBrand.options].some(option => option.value === name)) {
        bookingBrand.add(new Option(name, name));
      }
    });
    brandGrid.replaceChildren(tiles);
  };
  const showFallbackBrands = message => {
    renderBrands(fallbackBrands);
    status.textContent = fallbackBrands.length ? message : "No phone brands are available yet.";
    status.hidden = false;
  };
    const bookingSlots = document.getElementById("bookingSlot").options;
    const bookingDateFormatter = new Intl.DateTimeFormat("en-IN", {
      weekday: "short",
      month: "short",
      day: "numeric"
    });
    const today = new Date();
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);
    [today, today, tomorrow, tomorrow].forEach((date, index) => {
      const time = index % 2 === 0 ? "10 am–1 pm" : "2 pm–5 pm";
      bookingSlots[index + 1].textContent = `${bookingDateFormatter.format(date)}, ${time}`;
    });
  window.hfmFetch("/api/devices")
    .then(async response => {
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Phone brands could not be loaded.");
      if (!result || !Array.isArray(result.brands)
        || result.brands.some(name => typeof name !== "string" || !name.trim())) {
        throw new Error("The phone catalog returned an invalid brand list.");
      }
      const brands = mergeBrandNames(result.brands);
      if (!result.brands.length) {
        showFallbackBrands("Showing common phone brands. Repair availability is confirmed when you book.");
        return;
      }
      renderBrands(brands);
      status.textContent = "";
      status.hidden = true;
    })
    .catch(error => {
      console.error("Could not load phone brands:", error);
      if (fallbackBrands.length) {
        showFallbackBrands("The live catalog is unavailable. Showing common phone brands; repair availability is confirmed when you book.");
        return;
      }
      status.textContent = error instanceof TypeError
        ? "Could not connect to the phone catalog. Please try again later."
        : error.message;
      status.hidden = false;
    });
    const slides = [...document.querySelectorAll(".slide")];
    const dots = document.getElementById("slideDots");
    let activeSlide = 0;
    let carouselTimer;
    slides.forEach((_, index) => {
      const dot = document.createElement("button");
      dot.className = `slide-dot${index === 0 ? " active" : ""}`;
      dot.setAttribute("aria-label", `Show service banner ${index + 1}`);
      dot.addEventListener("click", () => showSlide(index));
      dots.append(dot);
    });
    function showSlide(index) {
      activeSlide = (index + slides.length) % slides.length;
      slides.forEach((slide, i) => slide.classList.toggle("active", i === activeSlide));
      [...dots.children].forEach((dot, i) => {
        dot.classList.toggle("active", i === activeSlide);
        dot.setAttribute("aria-current", i === activeSlide ? "true" : "false");
      });
      clearInterval(carouselTimer);
      carouselTimer = setInterval(() => showSlide(activeSlide + 1), 6000);
    }
    document.getElementById("slidePrev").addEventListener("click", () => showSlide(activeSlide - 1));
    document.getElementById("slideNext").addEventListener("click", () => showSlide(activeSlide + 1));
    showSlide(0);
    document.querySelectorAll("[data-dialog]").forEach(button => button.addEventListener("click", () => document.getElementById(button.dataset.dialog).showModal()));
    document.querySelectorAll("[data-close]").forEach(button => button.addEventListener("click", () => button.closest("dialog").close()));
    document.querySelectorAll("dialog").forEach(dialog => dialog.addEventListener("click", event => {
      if (event.target === dialog) dialog.close();
    }));
    document.querySelectorAll(".simple-form").forEach(form => form.addEventListener("submit", event => {
      event.preventDefault();
      form.querySelector(".notice").textContent = "Thanks! Please call 6202128791 and our team will help you securely.";
      form.reset();
    }));
    document.querySelectorAll("[data-cancel]").forEach(button => button.addEventListener("click", () => {
      document.getElementById("cancelTitle").textContent = `Cancel ${button.dataset.cancel}`;
      document.getElementById("cancelNotice").textContent = "";
      document.getElementById("cancelDialog").showModal();
    }));
    document.getElementById("cancelForm").addEventListener("submit", event => {
      event.preventDefault();
      document.getElementById("cancelNotice").textContent = "Your cancellation request is ready. Please call 6202128791 so our team can confirm it.";
      event.currentTarget.reset();
    });
    document.getElementById("newsletterForm").addEventListener("submit", event => {
      event.preventDefault();
      const button = event.currentTarget.querySelector("button");
      button.textContent = "You're subscribed ✓";
      event.currentTarget.reset();
      button.disabled = true;
    });
    document.querySelectorAll("[data-policy]").forEach(button => button.addEventListener("click", () => {
      document.getElementById("infoTitle").textContent = button.dataset.policy;
      document.getElementById("infoCopy").textContent = button.dataset.policy === "Privacy Policy"
        ? "We only use the details you share to respond to repair, booking and order requests. We do not sell your personal information. For questions or to request an update to your information, contact homefixmobile7@gmail.com or call 6202128791."
        : "Repair estimates and timing are confirmed after technician diagnosis, and we will get your approval before repair work begins. A mandatory ₹99 inspection fee applies only if you decline repair after the technician opens your device. The fee is not charged in advance. Super Quality screen repairs include an admin-configured warranty; its form is released only after repair completion and confirmed payment. Warranty is void if opened by unauthorized technicians or physically damaged. Good Quality screens have no warranty. Online payment is available for the confirmed repair quote. Booking and cancellation requests are subject to confirmation by our team. For help, call 6202128791 or email homefixmobile7@gmail.com.";
      document.getElementById("infoDialog").showModal();
    }));
    const chatPanel = document.getElementById("chatPanel");
    document.getElementById("chatLaunch").addEventListener("click", event => {
      const open = chatPanel.classList.toggle("open");
      event.currentTarget.setAttribute("aria-expanded", String(open));
    });
    const chatForm = document.getElementById("chatForm");
    const chatInput = document.getElementById("chatInput");
    const chatMessages = document.getElementById("chatMessages");
    const chatHistory = [];
    chatForm.addEventListener("submit", async event => {
      event.preventDefault();
      const message = chatInput.value.trim();
      if (!message) return;
      const bubble = document.createElement("div");
      bubble.className = "chat-message user";
      bubble.textContent = message;
      chatMessages.append(bubble);
      chatInput.value = "";
      chatHistory.push({ role: "user", content: message });
      const submitButton = chatForm.querySelector("button");
      submitButton.disabled = true;
      chatInput.disabled = true;
      const reply = document.createElement("div");
      reply.className = "chat-message";
      reply.textContent = "Thinking…";
      chatMessages.append(reply);
      chatMessages.scrollTop = chatMessages.scrollHeight;
      try {
        const response = await window.hfmFetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ messages: chatHistory.slice(-3) })
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.message || "The chat assistant is temporarily unavailable.");
        if (typeof result.reply !== "string" || !result.reply.trim()) {
          throw new Error("The chat assistant returned an invalid response. Please call 6202128791.");
        }
        reply.textContent = result.reply;
        chatHistory.push({ role: "model", content: result.reply });
      } catch (error) {
        console.error("HomeFix support chat request failed:", error);
        reply.textContent = error.message || "I couldn't connect just now. Please call or WhatsApp us at 6202128791.";
        chatHistory.pop();
      } finally {
        submitButton.disabled = false;
        chatInput.disabled = false;
        chatInput.focus();
        chatMessages.scrollTop = chatMessages.scrollHeight;
      }
    });
}

const yearElement = document.getElementById("year");
if (yearElement) yearElement.textContent = new Date().getFullYear();