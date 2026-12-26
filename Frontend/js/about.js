(() => {
  const text = (id, value) => {
    const node = document.getElementById(id);
    if (node) node.textContent = value || '';
  };
  const list = (id, values, className) => {
    const node = document.getElementById(id);
    if (!node) return;
    node.replaceChildren();
    values.forEach((value, index) => {
      const item = document.createElement('li');
      if (className) {
        item.className = className;
        const mark = document.createElement('span');
        mark.className = 'tool-mark';
        mark.setAttribute('aria-hidden', 'true');
        mark.textContent = value.split(/\s+/).map(part => part[0]).join('').slice(0, 2).toUpperCase();
        const label = document.createElement('span');
        label.textContent = value;
        item.append(mark, label);
      } else {
        item.textContent = value;
      }
      node.append(item);
    });
  };
  const safeLink = value => {
    if (typeof value !== 'string') return '';
    if (value.startsWith('https://')) return value;
    return /^[a-zA-Z0-9._/?=&%-]+$/.test(value) && !value.startsWith('//') && !value.includes('..') ? value : '';
  };

  window.hfmFetch('/api/portfolio')
    .then(async response => {
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || 'The profile could not be loaded.');
      return result.content;
    })
    .then(content => {
      text('aboutName', content.name);
      text('aboutGreeting', content.greeting);
      text('aboutRole', content.role);
      text('aboutRoleCaption', content.role);
      text('aboutJourney', content.journey);
      text('aboutApproachTitle', content.approachTitle);
      text('aboutApproachDescription', content.approachDescription);
      text('learningNote', content.learningNote);
      text('aboutToolsTitle', content.toolsTitle);
      text('aboutToolsDescription', content.toolsDescription);
      text('aboutServiceLabel', content.serviceLabel);
      text('aboutServiceDescription', content.serviceDescription);
      text('aboutProjectTitle', content.projectTitle);
      text('aboutProjectDescription', content.projectDescription);
      list('aboutProjectHighlights', content.projectHighlights, '');
      text('aboutQuote', `“${content.quote}”`);
      text('aboutQuoteAuthor', content.quoteAuthor);
      list('aboutSkills', content.skills, '');
      list('aboutTools', content.tools, 'tool-card');

      const photo = document.getElementById('aboutPortrait');
      if (content.profilePhotoUrl) {
        photo.onload = () => { document.getElementById('aboutPortraitPlaceholder').hidden = true; };
        photo.onerror = () => { photo.hidden = true; };
        photo.src = content.profilePhotoUrl;
        photo.hidden = false;
      }

      const github = document.getElementById('githubLink');
      const linkedin = document.getElementById('linkedinLink');
      github.href = safeLink(content.githubUrl) || 'https://github.com/';
      linkedin.href = safeLink(content.linkedinUrl) || 'https://www.linkedin.com/';
      document.getElementById('servicesLink').href = safeLink(content.serviceUrl) || 'service-booking.html';
      document.getElementById('servicesLink').firstChild.textContent = `${content.serviceLabel} `;
    })
    .catch(error => {
      console.error('Could not load the About Me profile:', error);
      text('aboutJourney', 'My profile could not be loaded right now. Please try again shortly.');
    });
})();
