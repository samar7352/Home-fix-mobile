(() => {
  const setText = (id, value) => {
    const node = document.getElementById(id);
    if (node) node.textContent = value || '';
  };
  window.hfmFetch('/api/portfolio')
    .then(async response => {
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || 'The project could not be loaded.');
      return result.content;
    })
    .then(content => {
      setText('projectPageTitle', content.projectTitle);
      setText('projectPageDescription', content.projectDescription);
      const highlights = document.getElementById('projectHighlights');
      highlights.replaceChildren();
      content.projectHighlights.forEach((value, index) => {
        const item = document.createElement('li');
        const number = document.createElement('span');
        number.className = 'project-highlight-number';
        number.textContent = String(index + 1).padStart(2, '0');
        const copy = document.createElement('span');
        copy.textContent = value;
        item.append(number, copy);
        highlights.append(item);
      });
      if (content.projectUrl) {
        const link = document.getElementById('projectPageExternalLink');
        link.href = content.projectUrl;
        link.hidden = false;
      }
    })
    .catch(error => {
      console.error('Could not load the HomeFixMobile project:', error);
      setText('projectPageDescription', 'Project details could not be loaded right now. Please try again shortly.');
    });
})();
