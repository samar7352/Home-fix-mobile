(() => {
  const liveServerPort = Number(window.location.port);
  const isLiveServer = ["localhost", "127.0.0.1"].includes(window.location.hostname)
    && liveServerPort >= 5500
    && liveServerPort <= 5599;
  const apiBaseUrl = window.__HFM_API_BASE_URL__
    || (isLiveServer ? `http://${window.location.hostname}:5002` : window.location.origin);
  window.hfmApiUrl = path => new URL(path, apiBaseUrl).toString();
  window.hfmImageUrl = path => {
    const imageUrl = new URL(path, apiBaseUrl);
    const catalogImage = imageUrl.pathname.match(/^\/(?:assets|uploads)\/catalog\/([^/]+)$/);
    if (isLiveServer && imageUrl.origin === apiBaseUrl && catalogImage) {
      return new URL(`assets/catalog/${catalogImage[1]}`, window.location.href).toString();
    }
    return imageUrl.toString();
  };
  window.hfmFetch = (path, options = {}) => fetch(window.hfmApiUrl(path), {
    credentials: "include",
    ...options
  });
})();
