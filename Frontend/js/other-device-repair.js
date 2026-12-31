(() => {
  const form = document.getElementById("otherDeviceRepairForm");
  if (!form) return;

  const params = new URLSearchParams(location.search);
  const pageBrand = params.get("brand")?.trim() || "";
  const isOtherBrand = pageBrand.toLowerCase() === "other";
  const panel = document.getElementById("otherDeviceRepair");
  const toggle = document.getElementById("modelNotListedToggle");
  const close = document.getElementById("modelNotListedClose");
  const notice = form.querySelector("[data-form-notice]");
  const nameInput = form.elements.namedItem("name");
  const phoneInput = form.elements.namedItem("phone");
  const brandInput = form.elements.namedItem("brand");
  const addressInput = form.elements.namedItem("address");
  const slotSelect = form.elements.namedItem("slot");
  const draftFields = ["name", "phone", "brand", "model", "issue", "slot", "address"];
  const draftKey = `hfmModelNotListedDraft:${location.pathname}${location.search}`;

  const formatPhone = value => {
    const raw = String(value).trim();
    const digits = raw.replace(/\D/g, "");
    if (digits.startsWith("91") && digits.length > 10) {
      const local = digits.slice(2);
      return `+91 ${local.slice(0, 5)}${local.length > 5 ? ` ${local.slice(5, 10)}` : ""}`;
    }
    if (raw.startsWith("+")) {
      return `+${digits.slice(0, 3)}${digits.length > 3 ? ` ${digits.slice(3, 8)}` : ""}${digits.length > 8 ? ` ${digits.slice(8, 13)}` : ""}`;
    }
    return `${digits.slice(0, 5)}${digits.length > 5 ? ` ${digits.slice(5, 10)}` : ""}${digits.length > 10 ? ` ${digits.slice(10, 15)}` : ""}`;
  };
  const formatSlot = (date, time) =>
    `${new Intl.DateTimeFormat("en-IN", { weekday: "short", month: "short", day: "numeric" }).format(date)}, ${time}`;
  const today = new Date();
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);
  [
    formatSlot(today, "10 am-1 pm"),
    formatSlot(today, "2 pm-5 pm"),
    formatSlot(tomorrow, "10 am-1 pm"),
    formatSlot(tomorrow, "2 pm-5 pm")
  ].forEach(slot => slotSelect.add(new Option(slot, slot)));

  const setPanelOpen = open => {
    panel.hidden = !open;
    toggle.setAttribute("aria-expanded", String(open));
    toggle.textContent = open ? "Hide repair request" : "Model Not Listed +";
  };
  const fillAccountDetails = user => {
    if (!nameInput.value) nameInput.value = user.name || "";
    if (!phoneInput.value) phoneInput.value = formatPhone(user.phone || "");
    if (!addressInput.value) addressInput.value = user.address || "";
  };
  const loadDraft = () => {
    try {
      const saved = sessionStorage.getItem(draftKey);
      if (!saved) return;
      const draft = JSON.parse(saved);
      draftFields.forEach(field => {
        const input = form.elements.namedItem(field);
        if (typeof draft[field] === "string") input.value = draft[field];
      });
    } catch (error) {
      console.error("Could not restore the Model Not Listed repair draft:", error);
      notice.textContent = "Your saved repair draft could not be restored.";
    }
  };
  const saveDraft = () => {
    const values = {};
    draftFields.forEach(field => {
      values[field] = form.elements.namedItem(field).value;
    });
    try {
      sessionStorage.setItem(draftKey, JSON.stringify(values));
      return true;
    } catch (error) {
      console.error("Could not save the Model Not Listed repair draft:", error);
      notice.textContent = "Your draft could not be saved in this browser session. Please keep this page open while signing in.";
      return false;
    }
  };
  const readResponse = async response => {
    try {
      return await response.json();
    } catch (error) {
      console.error("HomeFix Mobile returned an invalid response to the repair form:", error);
      throw new Error("HomeFix Mobile returned an unexpected response. Please try again.");
    }
  };
  const redirectForSignIn = () => {
    if (!saveDraft()) return;
    const redirect = `${location.pathname}${location.search}`;
    location.assign(`login.html?${new URLSearchParams({ redirect })}`);
  };
  const verifySession = async () => {
    const response = await window.hfmFetch("/api/auth/me");
    const result = await readResponse(response);
    if (response.status === 401) {
      return null;
    }
    if (!response.ok) throw new Error(result.message || "Could not verify your account.");
    if (!result.user || typeof result.user !== "object") {
      throw new Error("The account service returned invalid profile details.");
    }
    return result.user;
  };

  brandInput.value = pageBrand;
  loadDraft();
  phoneInput.value = phoneInput.value ? formatPhone(phoneInput.value) : "";
  phoneInput.addEventListener("input", () => {
    const start = phoneInput.selectionStart;
    const previousLength = phoneInput.value.length;
    phoneInput.value = formatPhone(phoneInput.value);
    const nextPosition = Math.max(0, start + phoneInput.value.length - previousLength);
    phoneInput.setSelectionRange(nextPosition, nextPosition);
  });
  draftFields.forEach(field => {
    const input = form.elements.namedItem(field);
    input.addEventListener("input", saveDraft);
    input.addEventListener("change", saveDraft);
  });
  toggle.addEventListener("click", () => setPanelOpen(panel.hidden));
  close.addEventListener("click", () => setPanelOpen(false));
  if (isOtherBrand) setPanelOpen(true);

  const accountPromise = verifySession()
    .then(user => {
      if (user) fillAccountDetails(user);
      return user;
    })
    .catch(error => {
      console.error("Could not load the signed-in account for the Model Not Listed form:", error);
      notice.textContent = error instanceof TypeError
        ? "Could not verify your account. Please refresh and try again."
        : error.message;
      return null;
    });

  form.addEventListener("submit", async event => {
    event.preventDefault();
    const submit = form.querySelector('button[type="submit"]');
    submit.disabled = true;
    notice.textContent = "";
    try {
      await accountPromise;
      const user = await verifySession();
      if (!user) {
        redirectForSignIn();
        return;
      }

      const values = Object.fromEntries(
        draftFields.map(field => [field, form.elements.namedItem(field).value.trim()])
      );
      const response = await window.hfmFetch("/api/account/model-not-listed", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values)
      });
      const result = await readResponse(response);
      if (response.status === 401) {
        redirectForSignIn();
        return;
      }
      if (!response.ok) throw new Error(result.message || "Could not save your repair request.");
      if (!result.repair || typeof result.repair.reference !== "string") {
        throw new Error("The account service returned an invalid repair confirmation.");
      }

      try {
        sessionStorage.removeItem(draftKey);
        sessionStorage.setItem("hfmBookingPhone", values.phone);
      } catch (error) {
        console.error("Could not update the saved repair request draft:", error);
      }
      location.assign(`booking-confirmation.html?ref=${encodeURIComponent(result.repair.reference)}`);
    } catch (error) {
      notice.textContent = error instanceof TypeError
        ? "Could not connect to HomeFix Mobile. Please try again."
        : error.message;
    } finally {
      submit.disabled = false;
    }
  });
})();
