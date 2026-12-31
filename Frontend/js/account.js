const accountNotice = document.getElementById("accountNotice");
const accountCard = document.getElementById("accountCard");
const setFormNotice = (form, message) => {
  const notice = form.querySelector("[data-form-notice]");
  if (notice) notice.textContent = message;
};

async function requestJson(url, options = {}) {
  const response = await window.hfmFetch(url, options);
  const result = response.status === 204 ? {} : await response.json();
  if (!response.ok) {
    if (response.status === 401) location.replace("login.html");
    throw new Error(result.message || "The request could not be completed.");
  }
  return result;
}

function renderUser(user) {
  document.getElementById("welcomeHeading").textContent = `Welcome, ${user.name}`;
  document.getElementById("accountName").value = user.name || "";
  document.getElementById("accountPhone").value = user.phone || "";
  document.getElementById("accountEmail").value = user.email || "";
  document.getElementById("accountAddress").value = user.address || "";
  document.getElementById("profileInitial").textContent = (user.name || "H").trim().charAt(0).toUpperCase();

  const avatar = document.getElementById("profileAvatar");
  const initial = document.getElementById("profileInitial");
  if (user.profilePhotoUrl) {
    avatar.src = user.profilePhotoUrl;
    avatar.hidden = false;
    initial.hidden = true;
  } else {
    avatar.removeAttribute("src");
    avatar.hidden = true;
    initial.hidden = false;
  }
}

function renderRepairs(repairs) {
  const active = repairs.filter(repair => !["Completed", "Cancelled", "Repair declined"].includes(repair.status));
  const history = repairs.filter(repair => ["Completed", "Cancelled", "Repair declined"].includes(repair.status));
  renderRepairList(active, "repairList", "No active bookings. Your current repair tracking will appear here after you request a visit while signed in.");
  renderRepairList(history, "repairHistoryList", "Completed and cancelled repairs will appear here.");
}

function renderRepairList(repairs, listId, emptyMessage) {
  const list = document.getElementById(listId);
  list.replaceChildren();
  if (!repairs.length) {
    const empty = document.createElement("div");
    empty.className = "page-card empty-state";
    empty.textContent = emptyMessage;
    list.append(empty);
    return;
  }

  const stages = ["Request received", "Confirmed", "In progress", "Ready for pickup", "Completed"];
  repairs.forEach(repair => {
    const card = document.createElement("article");
    card.className = "page-card repair-card";
    const header = document.createElement("div");
    header.className = "repair-card-heading";
    const title = document.createElement("div");
    const eyebrow = document.createElement("span");
    eyebrow.className = "eyebrow";
    eyebrow.textContent = `Repair ${repair.reference}`;
    const heading = document.createElement("h3");
    heading.textContent = `${repair.brand} ${repair.model}`;
    title.append(eyebrow, heading);
    const status = document.createElement("span");
    status.className = "repair-status";
    status.textContent = repair.status;
    header.append(title, status);
    const description = document.createElement("p");
    description.className = "repair-description";
    description.textContent = `${repair.issue} · Preferred visit: ${repair.slot}`;
    card.append(header, description);

    const technician = document.createElement("div");
    technician.className = "repair-technician";
    const technicianHeading = document.createElement("strong");
    technicianHeading.textContent = "Technician";
    const technicianDetails = document.createElement("p");
    technicianDetails.textContent = repair.technicianName || "Assignment pending";
    technician.append(technicianHeading, technicianDetails);
    if (repair.technicianPhone) {
      const phone = document.createElement("a");
      phone.href = `tel:${repair.technicianPhone}`;
      phone.textContent = repair.technicianPhone;
      technician.append(phone);
    }
    card.append(technician);

    const fees = document.createElement("dl");
    fees.className = "repair-fees";
    const feeRows = [
      ["Delivery", repair.deliveryFee],
      ["Parts", repair.partsFee],
      ["Technician", repair.technicianFee]
    ];
    feeRows.forEach(([label, amount]) => {
      const term = document.createElement("dt");
      term.textContent = label;
      const value = document.createElement("dd");
      value.textContent = amount === null || amount === undefined ? "To be confirmed" : `₹${Number(amount).toLocaleString("en-IN")}`;
      fees.append(term, value);
    });
    const totalTerm = document.createElement("dt");
    totalTerm.textContent = "Total estimate";
    const totalValue = document.createElement("dd");
    const quoteReady = feeRows.every(([, amount]) => amount !== null && amount !== undefined);
    totalValue.textContent = quoteReady
      ? `₹${feeRows.reduce((total, [, amount]) => total + Number(amount), 0).toLocaleString("en-IN")}`
      : "To be confirmed";
    totalTerm.className = "repair-fees-total";
    totalValue.className = "repair-fees-total";
    fees.append(totalTerm, totalValue);
    card.append(fees);
    const inspection = document.createElement("p");
    inspection.className = "booking-fee-notice";
    inspection.textContent = "A ₹99 inspection fee applies only if you decline repair after the technician opens the device.";
    card.append(inspection);
    if (repair.warrantyQuality) {
      const warranty = document.createElement("div");
      warranty.className = "warranty-summary";
      const warrantyTitle = document.createElement("strong");
      warrantyTitle.textContent = repair.warrantyQuality === "Good Quality"
        ? "Good Quality screen · no warranty"
        : "Super Quality screen warranty";
      const warrantyDates = document.createElement("p");
      warrantyDates.textContent = repair.warrantyQuality === "Good Quality"
        ? "This screen option does not include a warranty."
        : repair.warrantyReleasedAt && repair.warrantyExpiresAt
          ? `${repair.warrantyDays}-day warranty valid through ${new Intl.DateTimeFormat("en-IN", { dateStyle: "long" }).format(new Date(repair.warrantyExpiresAt))}. ${repair.warrantyTerms}`
          : `A ${repair.warrantyDays}-day warranty form can be accessed after repair completion, confirmed payment, and manual release by an administrator. ${repair.warrantyTerms}`;
      warranty.append(warrantyTitle, warrantyDates);
      if (repair.warrantyId && repair.warrantyReleasedAt) {
        const warrantyLink = document.createElement("a");
        warrantyLink.className = "button outline small";
        warrantyLink.href = `warranty.html?certificate=${encodeURIComponent(repair.warrantyId)}`;
        warrantyLink.textContent = "Open verified certificate";
        warranty.append(warrantyLink);
      }
      card.append(warranty);
    }

    if (repair.status === "Cancelled") {
      const cancelled = document.createElement("p");
      cancelled.className = "repair-cancelled";
      cancelled.textContent = "This request was cancelled. Contact our team if you need help.";
      card.append(cancelled);
    } else if (repair.status === "Repair declined") {
      const declined = document.createElement("p");
      declined.className = "booking-fee-notice";
      declined.textContent = repair.inspectionFeePaid
        ? "The ₹99 inspection fee has been paid."
        : "Repair declined after device opening. The mandatory ₹99 inspection fee is due.";
      card.append(declined);
      if (repair.inspectionFeeDue && !repair.inspectionFeePaid) {
        const payLink = document.createElement("a");
        payLink.className = "button small";
        payLink.href = `booking-confirmation.html?ref=${encodeURIComponent(repair.reference)}`;
        payLink.textContent = "Pay ₹99 inspection fee";
        card.append(payLink);
      }
    } else {
      const currentStage = Math.max(0, stages.indexOf(repair.status));
      const progress = document.createElement("ol");
      progress.className = "repair-progress";
      progress.setAttribute("aria-label", `Repair progress: ${repair.status}`);
      stages.forEach((stage, index) => {
        const item = document.createElement("li");
        item.className = index < currentStage ? "is-complete" : index === currentStage ? "is-current" : "";
        if (index === currentStage) item.setAttribute("aria-current", "step");
        const marker = document.createElement("span");
        marker.className = "progress-marker";
        marker.setAttribute("aria-hidden", "true");
        const label = document.createElement("span");
        label.textContent = stage;
        item.append(marker, label);
        progress.append(item);
      });
      card.append(progress);
    }
    list.append(card);
  });
}

function renderDevicePhotos(photos) {
  const list = document.getElementById("devicePhotoList");
  list.replaceChildren();
  if (!photos.length) {
    const empty = document.createElement("p");
    empty.className = "small-copy";
    empty.textContent = "No device photos uploaded yet.";
    list.append(empty);
    return;
  }

  photos.forEach(photo => {
    const card = document.createElement("figure");
    card.className = "device-photo-card";
    const image = document.createElement("img");
    image.src = photo.url;
    image.alt = "Saved device photo";
    image.loading = "lazy";
    const remove = document.createElement("button");
    remove.className = "button outline small";
    remove.type = "button";
    remove.textContent = "Remove";
    remove.setAttribute("aria-label", "Remove this device photo");
    remove.addEventListener("click", async () => {
      remove.disabled = true;
      try {
        await requestJson(`/api/account/device-photos/${encodeURIComponent(photo.id)}`, { method: "DELETE" });
        await loadDevicePhotos();
      } catch (error) {
        accountNotice.textContent = error.message;
        remove.disabled = false;
      }
    });
    card.append(image, remove);
    list.append(card);
  });
}

async function loadDevicePhotos() {
  const result = await requestJson("/api/account/device-photos");
  renderDevicePhotos(result.photos);
}

async function loadDashboard() {
  try {
    const { user } = await requestJson("/api/account/profile");
    renderUser(user);
    accountCard.hidden = false;
    accountNotice.textContent = "";
    const results = await Promise.allSettled([
      requestJson("/api/account/repairs"),
      requestJson("/api/account/device-photos")
    ]);
    if (results[0].status === "fulfilled") {
      renderRepairs(results[0].value.repairs);
    } else {
      accountNotice.textContent = `Repair updates could not be loaded: ${results[0].reason.message}`;
    }
    if (results[1].status === "fulfilled") {
      renderDevicePhotos(results[1].value.photos);
    } else {
      accountNotice.textContent = `Device photos could not be loaded: ${results[1].reason.message}`;
    }
  } catch (error) {
    if (!accountNotice.textContent) {
      accountNotice.textContent = error instanceof TypeError
        ? "Could not connect to HomeFix Mobile. Please try again."
        : error.message;
    }
  }
}

document.querySelectorAll(".booking-tab").forEach(tab => {
  tab.addEventListener("click", () => {
    const active = tab.id === "activeBookingsTab";
    document.getElementById("activeBookingsPanel").hidden = !active;
    document.getElementById("bookingHistoryPanel").hidden = active;
    document.getElementById("activeBookingsTab").setAttribute("aria-selected", String(active));
    document.getElementById("bookingHistoryTab").setAttribute("aria-selected", String(!active));
    document.getElementById("activeBookingsTab").tabIndex = active ? 0 : -1;
    document.getElementById("bookingHistoryTab").tabIndex = active ? -1 : 0;
  });
});

let repairRefreshInProgress = false;
window.setInterval(async () => {
  if (document.visibilityState !== "visible" || repairRefreshInProgress || accountCard.hidden) return;
  repairRefreshInProgress = true;
  try {
    const result = await requestJson("/api/account/repairs");
    renderRepairs(result.repairs);
  } catch (error) {
    accountNotice.textContent = `Live booking updates could not be loaded: ${error.message}`;
  } finally {
    repairRefreshInProgress = false;
  }
}, 30000);

document.getElementById("profileForm").addEventListener("submit", async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const submit = form.querySelector('button[type="submit"]');
  submit.disabled = true;
  setFormNotice(form, "");
  try {
    const values = Object.fromEntries(new FormData(form).entries());
    const result = await requestJson("/api/account/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(values)
    });
    renderUser(result.user);
    setFormNotice(form, result.message);
  } catch (error) {
    setFormNotice(form, error instanceof TypeError ? "Could not connect to HomeFix Mobile. Please try again." : error.message);
  } finally {
    submit.disabled = false;
  }
});

const profileCropDialog = document.getElementById("profileCropDialog");
const profileCropViewport = document.getElementById("profileCropViewport");
const profileCropImage = document.getElementById("profileCropImage");
const profileCropZoom = document.getElementById("profileCropZoom");
const profilePhotoInput = document.getElementById("profilePhotoInput");
let profileCropUrl = "";
let profileCropScale = 1;
let profileCropOffset = { x: 0, y: 0 };
let profileCropDrag = null;

function drawProfileCrop() {
  if (!profileCropImage.naturalWidth) return;
  const width = profileCropViewport.clientWidth;
  const height = profileCropViewport.clientHeight;
  const scale = Math.max(width / profileCropImage.naturalWidth, height / profileCropImage.naturalHeight)
    * Number(profileCropZoom.value);
  const imageWidth = profileCropImage.naturalWidth * scale;
  const imageHeight = profileCropImage.naturalHeight * scale;
  profileCropOffset.x = Math.max(-(imageWidth - width) / 2, Math.min((imageWidth - width) / 2, profileCropOffset.x));
  profileCropOffset.y = Math.max(-(imageHeight - height) / 2, Math.min((imageHeight - height) / 2, profileCropOffset.y));
  profileCropImage.style.width = `${imageWidth}px`;
  profileCropImage.style.height = `${imageHeight}px`;
  profileCropImage.style.left = `${(width - imageWidth) / 2 + profileCropOffset.x}px`;
  profileCropImage.style.top = `${(height - imageHeight) / 2 + profileCropOffset.y}px`;
  profileCropScale = scale;
}

function closeProfileCrop() {
  if (profileCropDialog.open) profileCropDialog.close();
  if (profileCropUrl) URL.revokeObjectURL(profileCropUrl);
  profileCropUrl = "";
  profileCropImage.removeAttribute("src");
  profilePhotoInput.value = "";
  profileCropDrag = null;
}
profileCropDialog.addEventListener("close", () => {
  if (profileCropUrl) URL.revokeObjectURL(profileCropUrl);
  profileCropUrl = "";
  profileCropImage.removeAttribute("src");
  profilePhotoInput.value = "";
  profileCropDrag = null;
});

document.getElementById("chooseProfilePhoto").addEventListener("click", () => profilePhotoInput.click());
profilePhotoInput.addEventListener("change", event => {
  const file = event.currentTarget.files[0];
  if (!file) return;
  const form = document.getElementById("profilePhotoForm");
  setFormNotice(form, "");
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    setFormNotice(form, "Choose a JPEG, PNG, or WebP image.");
    event.currentTarget.value = "";
    return;
  }
  if (file.size > 20 * 1024 * 1024) {
    setFormNotice(form, "Choose an image smaller than 20 MB before cropping.");
    event.currentTarget.value = "";
    return;
  }
  profileCropUrl = URL.createObjectURL(file);
  profileCropImage.onload = () => {
    profileCropZoom.value = "1";
    profileCropOffset = { x: 0, y: 0 };
    profileCropDialog.showModal();
    requestAnimationFrame(drawProfileCrop);
  };
  profileCropImage.onerror = () => {
    setFormNotice(form, "That image could not be opened. Please choose another.");
    closeProfileCrop();
  };
  profileCropImage.src = profileCropUrl;
});
profileCropZoom.addEventListener("input", drawProfileCrop);
window.addEventListener("resize", drawProfileCrop);
profileCropViewport.addEventListener("pointerdown", event => {
  profileCropDrag = {
    x: event.clientX,
    y: event.clientY,
    offsetX: profileCropOffset.x,
    offsetY: profileCropOffset.y
  };
  profileCropViewport.setPointerCapture(event.pointerId);
});
profileCropViewport.addEventListener("pointermove", event => {
  if (!profileCropDrag) return;
  profileCropOffset.x = profileCropDrag.offsetX + event.clientX - profileCropDrag.x;
  profileCropOffset.y = profileCropDrag.offsetY + event.clientY - profileCropDrag.y;
  drawProfileCrop();
});
profileCropViewport.addEventListener("pointerup", () => { profileCropDrag = null; });
profileCropViewport.addEventListener("pointercancel", () => { profileCropDrag = null; });
document.getElementById("cancelProfileCrop").addEventListener("click", closeProfileCrop);
document.getElementById("cancelProfileCropButton").addEventListener("click", closeProfileCrop);
profileCropDialog.addEventListener("click", event => {
  if (event.target === profileCropDialog) closeProfileCrop();
});
document.getElementById("saveProfileCrop").addEventListener("click", async event => {
  const button = event.currentTarget;
  const notice = document.getElementById("profileCropNotice");
  button.disabled = true;
  notice.textContent = "";
  try {
    const width = profileCropViewport.clientWidth;
    const height = profileCropViewport.clientHeight;
    const sourceWidth = width / profileCropScale;
    const sourceHeight = height / profileCropScale;
    const sourceX = (profileCropImage.naturalWidth - sourceWidth) / 2 - profileCropOffset.x / profileCropScale;
    const sourceY = (profileCropImage.naturalHeight - sourceHeight) / 2 - profileCropOffset.y / profileCropScale;
    const canvas = document.createElement("canvas");
    canvas.width = 800;
    canvas.height = 800;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Your browser could not prepare the cropped image.");
    context.drawImage(profileCropImage, sourceX, sourceY, sourceWidth, sourceHeight, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/jpeg", 0.88));
    if (!blob) throw new Error("Your browser could not create the cropped image.");
    if (blob.size > 3 * 1024 * 1024) throw new Error("The edited image is too large to upload. Try a smaller crop.");
    const body = new FormData();
    body.append("photo", blob, "profile-photo.jpg");
    const result = await requestJson("/api/account/profile-photo", { method: "POST", body });
    renderUser(result.user);
    setFormNotice(document.getElementById("profilePhotoForm"), result.message);
    closeProfileCrop();
  } catch (error) {
    notice.textContent = error instanceof TypeError ? "Could not connect to HomeFix Mobile. Please try again." : error.message;
  } finally {
    button.disabled = false;
  }
});

document.getElementById("devicePhotoForm").addEventListener("submit", async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const submit = form.querySelector('button[type="submit"]');
  submit.disabled = true;
  setFormNotice(form, "");
  try {
    const result = await requestJson("/api/account/device-photos", {
      method: "POST",
      body: new FormData(form)
    });
    form.reset();
    setFormNotice(form, result.message);
    await loadDevicePhotos();
  } catch (error) {
    setFormNotice(form, error instanceof TypeError ? "Could not connect to HomeFix Mobile. Please try again." : error.message);
  } finally {
    submit.disabled = false;
  }
});

document.getElementById("logoutButton").addEventListener("click", async event => {
  const button = event.currentTarget;
  button.disabled = true;
  try {
    await requestJson("/api/auth/logout", { method: "POST" });
    location.href = "login.html";
  } catch (error) {
    accountNotice.textContent = error instanceof TypeError
      ? "Could not connect to HomeFix Mobile. Please try again."
      : error.message;
    button.disabled = false;
  }
});

loadDashboard();
