const notice = document.getElementById("warrantyNotice");
const card = document.getElementById("warrantyCard");
const certificateId = new URLSearchParams(location.search).get("certificate")?.trim().toUpperCase() || "";
let warrantyRecord = null;
const dateText = value => new Intl.DateTimeFormat("en-IN", { dateStyle: "long" }).format(new Date(value));
const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, character => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
})[character]);

function addWarrantyDetail(list, label, value) {
  const term = document.createElement("dt");
  term.textContent = label;
  const description = document.createElement("dd");
  description.textContent = value;
  list.append(term, description);
}

async function loadWarranty() {
  try {
    const response = await window.hfmFetch(`/api/warranties/${encodeURIComponent(certificateId)}`);
    const result = await response.json();
    if (!response.ok) throw new Error(result.message || "This warranty could not be verified.");
    warrantyRecord = result.warranty;
    document.getElementById("warrantyCertificate").textContent = result.warranty.certificateId;
    const details = document.getElementById("warrantyDetails");
    addWarrantyDetail(details, "Booking reference", result.warranty.bookingReference);
    addWarrantyDetail(details, "Customer", result.warranty.customerName);
    addWarrantyDetail(details, "Device", result.warranty.device);
    addWarrantyDetail(details, "Repair", result.warranty.repair);
    addWarrantyDetail(details, "Screen quality", result.warranty.quality);
    addWarrantyDetail(details, "Warranty period", `${result.warranty.warrantyDays} days`);
    addWarrantyDetail(details, "Warranty starts", dateText(result.warranty.issuedAt));
    addWarrantyDetail(details, "Valid through", dateText(result.warranty.expiresAt));
    addWarrantyDetail(details, "Conditions", result.warranty.terms);
    notice.textContent = "";
    card.hidden = false;
  } catch (error) {
    notice.textContent = error instanceof TypeError
      ? "Could not connect to HomeFix Mobile. Please try again."
      : error.message;
  }
}

document.getElementById("downloadWarranty").addEventListener("click", () => {
  if (!warrantyRecord) return;
  const certificate = warrantyRecord;
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>HomeFix Mobile Warranty ${escapeHtml(certificate.certificateId)}</title><style>body{font:16px/1.6 Arial,sans-serif;color:#17231f;max-width:760px;margin:40px auto;padding:24px}header{border-bottom:3px solid #234d3d;padding-bottom:16px}h1{color:#234d3d}dl{display:grid;grid-template-columns:180px 1fr;gap:0}dt,dd{margin:0;padding:10px 0;border-bottom:1px solid #e6e8e1}dt{color:#6b7771}dd{font-weight:600}.terms{margin-top:24px;padding:16px;background:#fbf7eb;border:1px solid #e8dfc7;border-radius:10px}@media print{body{margin:0}}</style></head><body><header><strong>HOMEFIX MOBILE · BHAGALPUR</strong><h1>Digital Repair Warranty</h1><p>Verified service certificate</p></header><dl><dt>Certificate number</dt><dd>${escapeHtml(certificate.certificateId)}</dd><dt>Booking reference</dt><dd>${escapeHtml(certificate.bookingReference)}</dd><dt>Customer</dt><dd>${escapeHtml(certificate.customerName)}</dd><dt>Device</dt><dd>${escapeHtml(certificate.device)}</dd><dt>Repair</dt><dd>${escapeHtml(certificate.repair)}</dd><dt>Screen quality</dt><dd>${escapeHtml(certificate.quality)}</dd><dt>Warranty period</dt><dd>${escapeHtml(certificate.warrantyDays)} days</dd><dt>Warranty starts</dt><dd>${escapeHtml(dateText(certificate.issuedAt))}</dd><dt>Valid through</dt><dd>${escapeHtml(dateText(certificate.expiresAt))}</dd></dl><p class="terms"><strong>Warranty conditions:</strong> ${escapeHtml(certificate.terms)}</p><p>Verify this certificate at HomeFix Mobile using certificate ${escapeHtml(certificate.certificateId)}.</p></body></html>`;
  const url = URL.createObjectURL(new Blob([html], { type: "text/html;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `homefix-warranty-${certificate.certificateId}.html`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

document.getElementById("printWarranty").addEventListener("click", () => window.print());
if (!/^HFW-[A-F0-9]{24}$/.test(certificateId)) {
  notice.textContent = "That warranty certificate number is not valid.";
} else {
  loadWarranty();
}
