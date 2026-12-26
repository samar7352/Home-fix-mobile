const notice = document.getElementById("confirmationNotice");
const card = document.getElementById("confirmationCard");
const accessForm = document.getElementById("confirmationAccessForm");
const reference = new URLSearchParams(location.search).get("ref")?.trim().toUpperCase() || "";
const paymentPanel = document.getElementById("paymentPanel");
const paymentNotice = document.getElementById("paymentNotice");
const payRepairButton = document.getElementById("payRepairButton");
let bookingPhone = "";

function appendDetail(list, label, value) {
  const term = document.createElement("dt");
  term.textContent = label;
  const description = document.createElement("dd");
  description.textContent = value || "—";
  list.append(term, description);
}

function formatFee(value) {
  return value === null || value === undefined
    ? "To be confirmed"
    : `₹${Number(value).toLocaleString("en-IN")}`;
}

async function loadConfirmation(phone) {
  notice.textContent = "Loading your booking…";
  card.hidden = true;
  try {
    const response = await window.hfmFetch(`/api/repairs/${encodeURIComponent(reference)}/lookup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone })
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.message || "Could not load this booking.");
    const repair = result.repair;
    document.getElementById("confirmationReference").textContent = repair.reference;
    document.getElementById("confirmationStatus").textContent = repair.status;
    const details = document.getElementById("confirmationDetails");
    details.replaceChildren();
    appendDetail(details, "Device", `${repair.brand} ${repair.model}`);
    appendDetail(details, "Repair requested", Array.isArray(repair.issues) && repair.issues.length
      ? repair.issues.join(", ")
      : repair.issue);
    if (repair.warrantyQuality) {
      appendDetail(details, "Screen quality", repair.warrantyQuality);
      appendDetail(details, "Warranty", repair.warrantyQuality === "Good Quality"
        ? "Not included"
        : `${repair.warrantyDays}-day warranty; form available after repair completion, confirmed payment, and admin release`);
    }
    appendDetail(details, "Preferred visit", repair.slot);
    appendDetail(details, "Service address", repair.address);
    appendDetail(details, "Booked on", new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" }).format(new Date(repair.createdAt)));
    appendDetail(details, "Technician", repair.technicianName || "Assignment pending");
    if (repair.technicianPhone) appendDetail(details, "Technician phone", repair.technicianPhone);

    const fees = document.getElementById("confirmationFees");
    fees.replaceChildren();
    appendDetail(fees, "Delivery", formatFee(repair.deliveryFee));
    appendDetail(fees, "Parts", formatFee(repair.partsFee));
    appendDetail(fees, "Technician", formatFee(repair.technicianFee));
    const quoteReady = [repair.deliveryFee, repair.partsFee, repair.technicianFee]
      .every(value => value !== null && value !== undefined);
    appendDetail(fees, "Total estimate", quoteReady
      ? formatFee(repair.deliveryFee + repair.partsFee + repair.technicianFee)
      : "To be confirmed before repair");
    fees.lastElementChild.className = "repair-fees-total";
    fees.lastElementChild.previousElementSibling.className = "repair-fees-total";
    bookingPhone = phone;
    const inspectionFeeCase = repair.status === "Repair declined" && repair.inspectionFeeDue;
    if (inspectionFeeCase) {
      card.querySelector(".booking-fee-notice").textContent = repair.inspectionFeePaid
        ? "Inspection fee paid: the mandatory ₹99 fee was collected after the device was opened and repair declined."
        : "Inspection fee due: the mandatory ₹99 fee applies because the device was opened and repair declined.";
    }
    paymentPanel.hidden = !inspectionFeeCase
      && (!quoteReady || repair.deliveryFee + repair.partsFee + repair.technicianFee < 1);
    if (!paymentPanel.hidden) {
      const paid = inspectionFeeCase ? repair.inspectionFeePaid : repair.paymentStatus === "paid";
      document.getElementById("paymentHeading").textContent = inspectionFeeCase
        ? "Pay the ₹99 inspection fee"
        : "Pay your confirmed repair quote";
      document.getElementById("paymentStatus").textContent = inspectionFeeCase
        ? paid
          ? "The mandatory inspection fee due after declining repair has been paid."
          : "The device was opened and repair declined. The mandatory ₹99 inspection fee is now due."
        : paid
          ? "Repair quote payment received. The ₹99 inspection fee is separate and only applies if you decline repair after the device is opened."
          : "Pay the confirmed quote securely. The conditional ₹99 inspection fee is not collected in advance.";
      payRepairButton.hidden = paid;
      payRepairButton.textContent = inspectionFeeCase ? "Pay ₹99 inspection fee" : "Pay confirmed quote";
      if (paid) paymentNotice.textContent = inspectionFeeCase
        ? "The inspection fee has already been paid."
        : "This repair quote has already been paid.";
    }

    notice.textContent = "";
    accessForm.hidden = true;
    card.hidden = false;
  } catch (error) {
    notice.textContent = error instanceof TypeError
      ? "Could not connect to HomeFix Mobile. Please try again."
      : error.message;
    accessForm.hidden = false;
  }
}

function savedBookingPhone() {
  try {
    return sessionStorage.getItem("hfmBookingPhone") || "";
  } catch (error) {
    console.error("Could not read the booking phone from this browser session:", error);
    return "";
  }
}

if (!/^HF-[A-F0-9]{8}$/.test(reference)) {
  notice.textContent = "That booking reference is not valid. Please check the link or contact our team.";
} else {
  const savedPhone = savedBookingPhone();
  if (savedPhone) {
    loadConfirmation(savedPhone);
  } else {
    notice.textContent = "Enter the phone number used for this booking to continue.";
    accessForm.hidden = false;
  }
}

accessForm.addEventListener("submit", event => {
  event.preventDefault();
  const phone = new FormData(accessForm).get("phone").toString();
  try {
    sessionStorage.setItem("hfmBookingPhone", phone);
  } catch (error) {
    console.error("Could not save the booking phone for this browser session:", error);
  }
  loadConfirmation(phone);
});

async function loadRazorpayCheckout() {
  if (window.Razorpay) return;
  await new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = resolve;
    script.onerror = () => reject(new Error("Secure checkout could not be loaded. Please try again."));
    document.head.append(script);
  });
}

payRepairButton.addEventListener("click", async () => {
  payRepairButton.disabled = true;
  paymentNotice.textContent = "";
  try {
    const orderResponse = await window.hfmFetch(`/api/repairs/${encodeURIComponent(reference)}/payment/order`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone: bookingPhone })
    });
    const orderResult = await orderResponse.json();
    if (!orderResponse.ok) throw new Error(orderResult.message || "Could not start secure checkout.");
    await loadRazorpayCheckout();
    const checkout = new window.Razorpay({
      key: orderResult.keyId,
      amount: orderResult.amount,
      currency: orderResult.currency,
      name: "HomeFix Mobile",
      description: `Confirmed repair quote · ${orderResult.repairReference}`,
      order_id: orderResult.orderId,
      prefill: { name: orderResult.customerName, contact: orderResult.phone },
      theme: { color: "#234d3d" },
      handler: async payment => {
        try {
          const response = await window.hfmFetch(`/api/repairs/${encodeURIComponent(reference)}/payment/verify`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ ...payment, phone: bookingPhone })
          });
          const result = await response.json();
          if (!response.ok) throw new Error(result.message || "Payment verification failed.");
          paymentNotice.textContent = result.message;
          await loadConfirmation(bookingPhone);
        } catch (error) {
          paymentNotice.textContent = error instanceof TypeError
            ? "Could not connect to HomeFix Mobile to verify the payment. Please contact our team before paying again."
            : error.message;
        } finally {
          payRepairButton.disabled = false;
        }
      },
      modal: {
        ondismiss() {
          payRepairButton.disabled = false;
        }
      }
    });
    checkout.on("payment.failed", event => {
      paymentNotice.textContent = event.error?.description || "Payment was not completed. You can try again.";
      payRepairButton.disabled = false;
    });
    checkout.open();
  } catch (error) {
    paymentNotice.textContent = error instanceof TypeError
      ? "Could not connect to HomeFix Mobile. Please try again."
      : error.message;
    payRepairButton.disabled = false;
  }
});
