const form = document.getElementById("feedbackForm");
const notice = document.getElementById("feedbackNotice");
const params = new URLSearchParams(location.search);
const reference = params.get("ref")?.trim().toUpperCase() || "";
const token = params.get("token") || "";

form.addEventListener("submit", async event => {
  event.preventDefault();
  const submit = form.querySelector('button[type="submit"]');
  submit.disabled = true;
  notice.textContent = "";
  try {
    const values = Object.fromEntries(new FormData(form).entries());
    const response = await window.hfmFetch(`/api/repairs/${encodeURIComponent(reference)}/feedback`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...values, rating: Number(values.rating), token })
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.message || "Your feedback could not be saved.");
    form.hidden = true;
    notice.textContent = result.message;
  } catch (error) {
    notice.textContent = error instanceof TypeError
      ? "Could not connect to HomeFix Mobile. Please try again."
      : error.message;
    submit.disabled = false;
  }
});

if (!/^HF-[A-F0-9]{8}$/.test(reference) || !/^[a-f\d]{48}$/i.test(token)) {
  form.hidden = true;
  notice.textContent = "This feedback link is invalid. Please use the link sent by HomeFix Mobile.";
}
