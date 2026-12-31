(() => {
  const navActions = document.querySelector("#siteHeader .nav-actions");
  if (!navActions) return;

  window.hfmFetch("/api/auth/me")
    .then(async response => {
      if (response.status === 401) return null;
      if (!response.ok) {
        throw new Error(`Could not verify your account (HTTP ${response.status}).`);
      }
      return response.json();
    })
    .then(data => {
      if (!data) return;
      if (!data.user || typeof data.user !== "object") {
        throw new Error("The account service returned an invalid response.");
      }

      const user = data.user;
      const link = document.createElement("a");
      link.className = "nav-profile-link";
      link.href = "dashboard.html";
      link.setAttribute("aria-label", "Go to your dashboard");
      link.title = "My dashboard";

      const initial = typeof user.name === "string" && user.name.trim()
        ? user.name.trim().charAt(0).toUpperCase()
        : "H";
      const avatar = document.createElement("span");
      avatar.className = "nav-profile-avatar nav-profile-initial";
      avatar.setAttribute("aria-hidden", "true");
      avatar.textContent = initial;

      if (typeof user.profilePhotoUrl === "string" && user.profilePhotoUrl) {
        const image = document.createElement("img");
        image.className = "nav-profile-avatar";
        image.alt = `${typeof user.name === "string" && user.name.trim() ? user.name.trim() : "Your"} profile photo`;
        image.src = window.hfmApiUrl(user.profilePhotoUrl);
        image.addEventListener("error", () => image.replaceWith(avatar), { once: true });
        link.append(image);
      } else {
        link.append(avatar);
      }

      navActions.replaceChildren(link);
    })
    .catch(error => {
      console.error("Could not load the signed-in account for the homepage navigation:", error);
    });
})();
