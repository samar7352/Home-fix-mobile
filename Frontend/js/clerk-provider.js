(() => {
  function loadScript(src, publishableKey) {
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = src;
      script.async = true;
      script.crossOrigin = 'anonymous';
      if (publishableKey) {
        script.dataset.clerkPublishableKey = publishableKey;
      }
      script.onload = resolve;
      script.onerror = () => reject(new Error('Clerk could not be loaded. Check your network connection and Clerk configuration.'));
      document.head.append(script);
    });
  }

  async function initializeClerk() {
    const response = await fetch('/api/auth/config', { credentials: 'same-origin' });
    const config = await response.json();
    if (!response.ok) {
      throw new Error(config.message || 'Clerk configuration could not be loaded.');
    }
    if (typeof config.clerkPublishableKey !== 'string' || !config.clerkPublishableKey) {
      throw new Error('Clerk is not configured. Add CLERK_PUBLISHABLE_KEY to the server environment.');
    }
    if (typeof config.clerkJwtTemplate !== 'string' || !config.clerkJwtTemplate) {
      throw new Error('Clerk is not configured. Add the JWT template name to the server environment.');
    }
    window.hfmClerkJwtTemplate = config.clerkJwtTemplate;

    const encodedFrontendApi = config.clerkPublishableKey.split('_')[2];
    if (!encodedFrontendApi) {
      throw new Error('The configured Clerk publishable key is invalid.');
    }
    const frontendApi = atob(encodedFrontendApi).replace(/\$$/, '');
    await loadScript(`https://${frontendApi}/npm/@clerk/ui@1/dist/ui.browser.js`);
    await loadScript(`https://${frontendApi}/npm/@clerk/clerk-js@6/dist/clerk.browser.js`, config.clerkPublishableKey);

    if (!window.Clerk || typeof window.Clerk.load !== 'function') {
      throw new Error('Clerk initialized without its browser SDK.');
    }
    await window.Clerk.load({
      ui: { ClerkUI: window.__internal_ClerkUICtor }
    });
    return window.Clerk;
  }

  window.hfmClerkReady = initializeClerk();
  window.hfmClerkReady.catch(error => {
    console.error('Could not initialize Clerk:', error);
  });
})();
