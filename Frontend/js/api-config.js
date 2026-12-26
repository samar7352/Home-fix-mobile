(() => {
  const apiBaseUrl = window.__HFM_API_BASE_URL__ || window.location.origin;
  window.hfmApiUrl = path => new URL(path, apiBaseUrl).toString();
  window.hfmFetch = (path, options = {}) => fetch(window.hfmApiUrl(path), {
    credentials: "include",
    ...options
  });
})();
