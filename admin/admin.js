(function () {
  'use strict';

  const RAW_GITHUB_BASE =
    'https://raw.githubusercontent.com/oluwatomilolaolasupo-OAT/My-Portfolio.-v1/main/';

  const state = {
    user: null,
    clientId: null,
    setup: {},
    content: null,
    activeTab: 'hero',
    dirty: false,
    publishing: false,
    stagedFiles: new Map(), // path -> { previewUrl, base64 }
  };

  // DOM refs
  const viewLoading = document.getElementById('view-loading');
  const viewLogin = document.getElementById('view-login');
  const viewApp = document.getElementById('view-app');
  const googleBtnWrap = document.getElementById('google-btn-wrap');
  const loginError = document.getElementById('login-error');
  const setupChecklist = document.getElementById('setup-checklist');
  const setupList = document.getElementById('setup-list');
  const statusBanner = document.getElementById('status-banner');
  const dirtyBadge = document.getElementById('dirty-badge');
  const btnPublish = document.getElementById('btn-publish');
  const btnLogout = document.getElementById('btn-logout');
  const userAvatar = document.getElementById('user-avatar');
  const userEmail = document.getElementById('user-email');
  const repoBadge = document.getElementById('repo-badge');
  const editorPane = document.getElementById('editor-pane');

  function showView(name) {
    viewLoading.classList.toggle('is-hidden', name !== 'loading');
    viewLogin.classList.toggle('is-hidden', name !== 'login');
    viewApp.classList.toggle('is-hidden', name !== 'app');
  }

  function setDirty(flag) {
    state.dirty = flag;
    dirtyBadge.classList.toggle('is-hidden', !flag);
  }

  function showBanner(type, message, linkUrl, linkLabel) {
    statusBanner.className = 'status-banner is-' + type;
    statusBanner.textContent = '';

    const msgSpan = document.createElement('span');
    msgSpan.textContent = message;
    statusBanner.appendChild(msgSpan);

    if (linkUrl) {
      const a = document.createElement('a');
      a.href = linkUrl;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.textContent = linkLabel || 'View ↗';
      statusBanner.appendChild(a);
    }
  }

  function hideBanner() {
    statusBanner.className = 'status-banner is-hidden';
    statusBanner.textContent = '';
  }

  async function apiFetch(url, options = {}) {
    const res = await fetch(url, {
      credentials: 'same-origin',
      ...options,
      headers: {
        'X-Requested-With': 'OAT-Admin',
        ...(options.headers || {}),
      },
    });
    let data = {};
    try {
      data = await res.json();
    } catch {
      // ignore non-json
    }
    if (!res.ok) {
      const err = new Error(data.error || `Request failed (${res.status})`);
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  }

  /* ─── Setup & Auth ────────────────────────────────────────────────── */
  function renderSetupChecklist(setup) {
    const items = [
      { key: 'googleClientId', label: 'GOOGLE_CLIENT_ID — Google OAuth Web Client ID' },
      { key: 'adminEmail', label: 'ADMIN_EMAIL — Authorized Gmail address for Abigael' },
      { key: 'githubToken', label: 'GITHUB_TOKEN — Fine-grained GitHub PAT (Contents: Read & Write)' },
      { key: 'sessionSecret', label: 'SESSION_SECRET — Random secret string (16+ characters)' },
    ];
    const allReady = items.every((i) => setup && setup[i.key]);
    setupChecklist.classList.toggle('is-hidden', allReady);
    if (allReady) return true;

    setupList.textContent = '';
    items.forEach((item) => {
      const li = document.createElement('li');
      const ok = Boolean(setup && setup[item.key]);
      li.className = ok ? 'setup-ok' : 'setup-missing';
      li.textContent = (ok ? '✓ Set: ' : '✕ Missing: ') + item.label;
      setupList.appendChild(li);
    });
    return false;
  }

  function initGoogleButton() {
    if (!state.clientId) return;
    let attempts = 0;

    function tryRender() {
      if (window.google && window.google.accounts && window.google.accounts.id) {
        googleBtnWrap.textContent = '';
        window.google.accounts.id.initialize({
          client_id: state.clientId,
          callback: handleGoogleCredential,
        });
        window.google.accounts.id.renderButton(googleBtnWrap, {
          theme: 'filled_black',
          size: 'large',
          shape: 'rectangular',
          width: 280,
          text: 'signin_with',
        });
        return;
      }
      attempts += 1;
      if (attempts < 40) {
        setTimeout(tryRender, 150);
      } else {
        loginError.textContent = 'Google Sign-In script failed to load. Refresh and try again.';
        loginError.classList.remove('is-hidden');
      }
    }
    tryRender();
  }

  async function handleGoogleCredential(response) {
    loginError.classList.add('is-hidden');
    try {
      const data = await apiFetch('/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'google', credential: response.credential }),
      });
      state.user = data.user;
      await enterApp();
    } catch (err) {
      loginError.textContent = err.message || 'Sign in failed';
      loginError.classList.remove('is-hidden');
    }
  }

  async function enterApp() {
    userEmail.textContent = state.user.email;
    if (state.user.picture) {
      userAvatar.src = state.user.picture;
      userAvatar.classList.remove('is-hidden');
    }
    showView('loading');
    try {
      const res = await apiFetch('/api/publish');
      state.content = res.content;
      repoBadge.textContent = `${res.repo} (${res.branch})`;
      setDirty(false);
      hideBanner();
      showView('app');
      renderActiveTab();
    } catch (err) {
      showView('app');
      showBanner('error', err.message || 'Failed to load content.json from GitHub.');
    }
  }

  async function boot() {
    showView('loading');
    try {
      const auth = await apiFetch('/api/auth');
      state.clientId = auth.clientId;
      state.setup = auth.setup || {};
      if (auth.authenticated && auth.user) {
        state.user = auth.user;
        await enterApp();
      } else {
        const ready = renderSetupChecklist(state.setup);
        showView('login');
        if (ready) initGoogleButton();
      }
    } catch (err) {
      showView('login');
      loginError.textContent =
        'Unable to reach /api/auth. Make sure the site is deployed with Vercel Serverless Functions enabled.';
      loginError.classList.remove('is-hidden');
    }
  }

  /* ─── Image Helpers ───────────────────────────────────────────────── */
  function resolvePreviewSrc(repoPath) {
    if (!repoPath) return '';
    if (state.stagedFiles.has(repoPath)) {
      return state.stagedFiles.get(repoPath).previewUrl;
    }
    return '/' + repoPath.replace(/^\/+/, '');
  }

  function applyImgWithFallback(imgEl, repoPath) {
    imgEl.src = resolvePreviewSrc(repoPath);
    imgEl.onerror = function () {
      if (!state.stagedFiles.has(repoPath) && !imgEl.dataset.fallbackTried) {
        imgEl.dataset.fallbackTried = '1';
        imgEl.src = '/api/blob?path=' + encodeURIComponent(repoPath.replace(/^\/+/, ''));
      }
    };
  }

  function sanitizeFilename(name, forceExt) {
    const base = name.replace(/\.[^.]+$/, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'photo';
    const ext = forceExt || (name.match(/\.(webp|png|jpe?g)$/i)?.[1]?.toLowerCase() || 'webp');
    return `${base.slice(0, 32)}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}.${ext}`;
  }

  function readFileAsBase64(blobOrFile) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = String(reader.result || '');
        const idx = result.indexOf(',');
        resolve(idx >= 0 ? result.slice(idx + 1) : result);
      };
      reader.onerror = () => reject(new Error('Failed to read image file'));
      reader.readAsDataURL(blobOrFile);
    });
  }

  async function prepareImageUpload(file, folder) {
    // Resize/optimize if > 2.4MB or convert cleanly to WebP to stay well under Vercel 4.5MB body cap
    const maxRawBytes = 2_400_000;
    const isAllowed = /\.(webp|png|jpe?g)$/i.test(file.name);

    if (file.size <= maxRawBytes && isAllowed) {
      const base64 = await readFileAsBase64(file);
      const path = `images/${folder}/${sanitizeFilename(file.name)}`;
      return { path, base64, previewUrl: URL.createObjectURL(file) };
    }

    // Canvas resize to max 2000px & WebP encoding
    const imgUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Could not decode image'));
        el.src = imgUrl;
      });
      const maxDim = 2000;
      let w = img.naturalWidth;
      let h = img.naturalHeight;
      if (w > maxDim || h > maxDim) {
        const ratio = Math.min(maxDim / w, maxDim / h);
        w = Math.round(w * ratio);
        h = Math.round(h * ratio);
      }
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, w, h);

      const blob = await new Promise((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/webp', 0.9)
      );
      if (!blob) throw new Error('Image compression failed');
      const base64 = await readFileAsBase64(blob);
      const path = `images/${folder}/${sanitizeFilename(file.name, 'webp')}`;
      return { path, base64, previewUrl: URL.createObjectURL(blob) };
    } finally {
      URL.revokeObjectURL(imgUrl);
    }
  }

  /* ─── DOM Form Helpers ────────────────────────────────────────────── */
  function createField({ label, value = '', type = 'text', multiline = false, onInput, full = false, placeholder = '' }) {
    const wrap = document.createElement('div');
    wrap.className = 'field' + (full ? ' field-full' : '');

    const lbl = document.createElement('label');
    lbl.textContent = label;
    wrap.appendChild(lbl);

    const input = multiline ? document.createElement('textarea') : document.createElement('input');
    if (!multiline) input.type = type;
    input.value = value || '';
    if (placeholder) input.placeholder = placeholder;
    input.addEventListener('input', (e) => {
      setDirty(true);
      onInput(e.target.value);
    });
    wrap.appendChild(input);
    return wrap;
  }

  function createPortraitUploader({ title, hint, folder, currentPath, onChange }) {
    const box = document.createElement('div');
    box.className = 'portrait-box';

    const t = document.createElement('div');
    t.className = 'portrait-box-title';
    t.textContent = title;
    box.appendChild(t);

    const pHint = document.createElement('p');
    pHint.className = 'portrait-box-hint';
    pHint.textContent = hint;
    box.appendChild(pHint);

    const previewWrap = document.createElement('div');
    previewWrap.className = 'portrait-preview-wrap';
    const img = document.createElement('img');
    img.alt = title;
    if (currentPath) applyImgWithFallback(img, currentPath);
    previewWrap.appendChild(img);
    box.appendChild(previewWrap);

    const fileLbl = document.createElement('label');
    fileLbl.className = 'file-label';
    fileLbl.textContent = 'Replace Photo';
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/webp,image/png,image/jpeg';
    input.addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      try {
        fileLbl.textContent = 'Preparing…';
        const prepared = await prepareImageUpload(file, folder);
        state.stagedFiles.set(prepared.path, {
          previewUrl: prepared.previewUrl,
          base64: prepared.base64,
        });
        onChange(prepared.path);
        setDirty(true);
        applyImgWithFallback(img, prepared.path);
      } catch (err) {
        showBanner('error', err.message);
      } finally {
        fileLbl.textContent = 'Replace Photo';
        fileLbl.appendChild(input);
        input.value = '';
      }
    });
    fileLbl.appendChild(input);
    box.appendChild(fileLbl);
    return box;
  }

  /* ─── Tab Renderers ───────────────────────────────────────────────── */
  function renderHeroTab() {
    const c = state.content;

    const copyCard = document.createElement('section');
    copyCard.className = 'section-card';
    copyCard.innerHTML = '<div class="section-card-head"><div><h2>Hero Copy &amp; Headline</h2><p>Main top-of-page introduction seen on both desktop and mobile.</p></div></div>';

    const grid = document.createElement('div');
    grid.className = 'field-grid';
    grid.appendChild(createField({
      label: 'Photographer / Brand Name',
      value: c.hero.headline,
      onInput: (v) => { c.hero.headline = v; },
    }));
    grid.appendChild(createField({
      label: 'Specialization Subtitle',
      value: c.hero.headline_sub,
      onInput: (v) => { c.hero.headline_sub = v; },
    }));
    grid.appendChild(createField({
      label: 'Intro Bio',
      value: c.hero.bio,
      multiline: true,
      full: true,
      onInput: (v) => { c.hero.bio = v; },
    }));
    grid.appendChild(createField({
      label: 'Philosophy Quote',
      value: c.hero.philosophy,
      multiline: true,
      full: true,
      onInput: (v) => { c.hero.philosophy = v; },
    }));
    grid.appendChild(createField({
      label: 'Primary Button Label',
      value: c.hero.cta_primary_text,
      onInput: (v) => { c.hero.cta_primary_text = v; },
    }));
    grid.appendChild(createField({
      label: 'Secondary Button Label',
      value: c.hero.cta_secondary_text,
      onInput: (v) => { c.hero.cta_secondary_text = v; },
    }));
    copyCard.appendChild(grid);
    editorPane.appendChild(copyCard);

    // Portraits card
    const portraitCard = document.createElement('section');
    portraitCard.className = 'section-card';
    portraitCard.innerHTML = '<div class="section-card-head"><div><h2>Featured Portraits</h2><p>Updates both the full desktop frames and the circular mobile avatars automatically.</p></div></div>';

    const pGrid = document.createElement('div');
    pGrid.className = 'portrait-editors-grid';

    pGrid.appendChild(createPortraitUploader({
      title: 'Hero & About Portrait',
      hint: 'Shown in the Hero section and About section (desktop frame + mobile circle).',
      folder: 'portraits',
      currentPath: c.hero.portrait_image,
      onChange: (newPath) => {
        c.hero.portrait_image = newPath;
        c.about.portrait_image = newPath;
      },
    }));

    pGrid.appendChild(createPortraitUploader({
      title: '"Ready to Work Together?" Portrait',
      hint: 'Shown in the Contact / Footer section (desktop left frame + mobile circle).',
      folder: 'portraits',
      currentPath: c.contact.portrait_image || 'images/ready-to-work.jpg',
      onChange: (newPath) => {
        c.contact.portrait_image = newPath;
      },
    }));

    portraitCard.appendChild(pGrid);
    editorPane.appendChild(portraitCard);
  }

  function renderPortfolioTab() {
    const collections = state.content.portfolio || [];
    collections.forEach((item, pIdx) => {
      if (!Array.isArray(item.images)) item.images = [];
      const folder = item.folder || ['weddings', 'editorial', 'convocation', 'studio'][pIdx] || 'studio';

      const card = document.createElement('section');
      card.className = 'section-card';

      const head = document.createElement('div');
      head.className = 'section-card-head';
      const hWrap = document.createElement('div');
      const h2 = document.createElement('h2');
      h2.textContent = `${item.num || '0' + (pIdx + 1)}. ${item.category || 'Collection'}`;
      const sub = document.createElement('p');
      sub.textContent = `${item.images.length} photos in carousel`;
      hWrap.appendChild(h2);
      hWrap.appendChild(sub);
      head.appendChild(hWrap);
      card.appendChild(head);

      const grid = document.createElement('div');
      grid.className = 'field-grid';
      grid.appendChild(createField({
        label: 'Category Label',
        value: item.category,
        onInput: (v) => { item.category = v; },
      }));
      grid.appendChild(createField({
        label: 'Location',
        value: item.location,
        onInput: (v) => { item.location = v; },
      }));
      grid.appendChild(createField({
        label: 'Collection Title',
        value: item.title,
        full: true,
        onInput: (v) => { item.title = v; },
      }));
      grid.appendChild(createField({
        label: 'Instagram Gallery URL',
        value: item.url,
        type: 'url',
        full: true,
        onInput: (v) => { item.url = v; },
      }));
      grid.appendChild(createField({
        label: 'Description',
        value: item.description,
        multiline: true,
        full: true,
        onInput: (v) => { item.description = v; },
      }));
      grid.appendChild(createField({
        label: 'Skill Tag',
        value: item.skill,
        full: true,
        onInput: (v) => { item.skill = v; },
      }));
      card.appendChild(grid);

      // Carousel Gallery Manager
      const galWrap = document.createElement('div');
      galWrap.className = 'gallery-manager';

      const toolbar = document.createElement('div');
      toolbar.className = 'gallery-toolbar';
      const gTitle = document.createElement('strong');
      gTitle.textContent = `Carousel Photos (${item.images.length})`;
      toolbar.appendChild(gTitle);

      const addLabel = document.createElement('label');
      addLabel.className = 'btn btn-secondary';
      addLabel.textContent = '+ Add Photos';
      const addInput = document.createElement('input');
      addInput.type = 'file';
      addInput.accept = 'image/webp,image/png,image/jpeg';
      addInput.multiple = true;
      addInput.style.display = 'none';
      addInput.addEventListener('change', async (e) => {
        const files = Array.from(e.target.files || []);
        if (!files.length) return;
        addLabel.textContent = 'Preparing…';
        try {
          for (const file of files) {
            const prepared = await prepareImageUpload(file, folder);
            state.stagedFiles.set(prepared.path, {
              previewUrl: prepared.previewUrl,
              base64: prepared.base64,
            });
            item.images.push(prepared.path);
          }
          setDirty(true);
          renderActiveTab();
        } catch (err) {
          showBanner('error', err.message);
        } finally {
          addInput.value = '';
        }
      });
      addLabel.appendChild(addInput);
      toolbar.appendChild(addLabel);
      galWrap.appendChild(toolbar);

      const galGrid = document.createElement('div');
      galGrid.className = 'gallery-grid';

      item.images.forEach((imgPath, iIdx) => {
        const tile = document.createElement('div');
        tile.className = 'gallery-item';

        const thumbWrap = document.createElement('div');
        thumbWrap.className = 'gallery-thumb-wrap';

        const img = document.createElement('img');
        img.loading = 'lazy';
        img.alt = `${item.category} photo ${iIdx + 1}`;
        applyImgWithFallback(img, imgPath);
        thumbWrap.appendChild(img);

        const numTag = document.createElement('span');
        numTag.className = 'gallery-num';
        numTag.textContent = '#' + (iIdx + 1);
        thumbWrap.appendChild(numTag);

        if (state.stagedFiles.has(imgPath)) {
          const newTag = document.createElement('span');
          newTag.className = 'gallery-new-tag';
          newTag.textContent = 'NEW';
          thumbWrap.appendChild(newTag);
        }

        tile.appendChild(thumbWrap);

        const actions = document.createElement('div');
        actions.className = 'gallery-actions';

        const leftBtn = document.createElement('button');
        leftBtn.type = 'button';
        leftBtn.className = 'g-btn';
        leftBtn.textContent = '←';
        leftBtn.title = 'Move earlier';
        leftBtn.disabled = iIdx === 0;
        leftBtn.addEventListener('click', () => {
          const tmp = item.images[iIdx - 1];
          item.images[iIdx - 1] = item.images[iIdx];
          item.images[iIdx] = tmp;
          setDirty(true);
          renderActiveTab();
        });

        const rightBtn = document.createElement('button');
        rightBtn.type = 'button';
        rightBtn.className = 'g-btn';
        rightBtn.textContent = '→';
        rightBtn.title = 'Move later';
        rightBtn.disabled = iIdx === item.images.length - 1;
        rightBtn.addEventListener('click', () => {
          const tmp = item.images[iIdx + 1];
          item.images[iIdx + 1] = item.images[iIdx];
          item.images[iIdx] = tmp;
          setDirty(true);
          renderActiveTab();
        });

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'g-btn g-btn-del';
        delBtn.textContent = '✕';
        delBtn.title = 'Remove from carousel';
        delBtn.disabled = item.images.length <= 1;
        delBtn.addEventListener('click', () => {
          item.images.splice(iIdx, 1);
          setDirty(true);
          renderActiveTab();
        });

        actions.appendChild(leftBtn);
        actions.appendChild(rightBtn);
        actions.appendChild(delBtn);
        tile.appendChild(actions);
        galGrid.appendChild(tile);
      });

      galWrap.appendChild(galGrid);
      card.appendChild(galWrap);
      editorPane.appendChild(card);
    });
  }

  function renderVerticalsTab() {
    const pillars = state.content.verticals || [];
    pillars.forEach((v, idx) => {
      const card = document.createElement('section');
      card.className = 'section-card';
      card.innerHTML = `<div class="section-card-head"><div><h2>Pillar ${v.num || idx + 2}</h2></div></div>`;

      const grid = document.createElement('div');
      grid.className = 'field-grid';
      grid.appendChild(createField({
        label: 'Number Label',
        value: v.num,
        onInput: (val) => { v.num = val; },
      }));
      grid.appendChild(createField({
        label: 'Pillar Title',
        value: v.title,
        onInput: (val) => { v.title = val; },
      }));
      grid.appendChild(createField({
        label: 'Description',
        value: v.description,
        multiline: true,
        full: true,
        onInput: (val) => { v.description = val; },
      }));
      grid.appendChild(createField({
        label: 'Link Label',
        value: v.link_text,
        onInput: (val) => { v.link_text = val; },
      }));
      grid.appendChild(createField({
        label: 'Destination URL',
        value: v.link_url,
        type: 'url',
        onInput: (val) => { v.link_url = val; },
      }));
      card.appendChild(grid);
      editorPane.appendChild(card);
    });
  }

  function renderTestimonialsTab() {
    const list = state.content.testimonials || [];

    const headerCard = document.createElement('section');
    headerCard.className = 'section-card';
    const head = document.createElement('div');
    head.className = 'section-card-head';
    head.style.marginBottom = '0';
    head.style.paddingBottom = '0';
    head.style.borderBottom = 'none';
    head.innerHTML = '<div><h2>Client Testimonials</h2><p>Add, edit, or remove client quotes displayed in the slider.</p></div>';

    const addBtn = document.createElement('button');
    addBtn.type = 'button';
    addBtn.className = 'btn btn-secondary';
    addBtn.textContent = '+ Add Testimonial';
    addBtn.addEventListener('click', () => {
      list.push({
        quote: '',
        name: 'Client Name',
        context: 'Event / Session — Location, Year',
        gallery_url: state.content.nav.instagram_url || '',
      });
      setDirty(true);
      renderActiveTab();
    });
    head.appendChild(addBtn);
    headerCard.appendChild(head);
    editorPane.appendChild(headerCard);

    list.forEach((t, idx) => {
      const card = document.createElement('section');
      card.className = 'section-card';

      const cardHead = document.createElement('div');
      cardHead.className = 'section-card-head';
      const title = document.createElement('h2');
      title.textContent = `Testimonial #${idx + 1}: ${t.name || 'New'}`;
      cardHead.appendChild(title);

      if (list.length > 1) {
        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'btn btn-danger-sm';
        delBtn.textContent = 'Remove';
        delBtn.addEventListener('click', () => {
          list.splice(idx, 1);
          setDirty(true);
          renderActiveTab();
        });
        cardHead.appendChild(delBtn);
      }
      card.appendChild(cardHead);

      const grid = document.createElement('div');
      grid.className = 'field-grid';
      grid.appendChild(createField({
        label: 'Client Name',
        value: t.name,
        onInput: (v) => { t.name = v; },
      }));
      grid.appendChild(createField({
        label: 'Event / Milestone Context',
        value: t.context,
        onInput: (v) => { t.context = v; },
      }));
      grid.appendChild(createField({
        label: 'Client Quote',
        value: t.quote,
        multiline: true,
        full: true,
        onInput: (v) => { t.quote = v; },
      }));
      grid.appendChild(createField({
        label: 'Gallery Link URL (Optional)',
        value: t.gallery_url,
        type: 'url',
        full: true,
        onInput: (v) => { t.gallery_url = v; },
      }));
      card.appendChild(grid);
      editorPane.appendChild(card);
    });
  }

  function renderAboutContactTab() {
    const c = state.content;

    // About section
    const aboutCard = document.createElement('section');
    aboutCard.className = 'section-card';
    aboutCard.innerHTML = '<div class="section-card-head"><div><h2>About Section</h2><p>Bio text and specialty skill tags.</p></div></div>';

    const aGrid = document.createElement('div');
    aGrid.className = 'field-grid';
    aGrid.appendChild(createField({
      label: 'About Bio Paragraph',
      value: c.about.bio,
      multiline: true,
      full: true,
      onInput: (v) => { c.about.bio = v; },
    }));
    aGrid.appendChild(createField({
      label: 'Specialty Tags (comma-separated)',
      value: (c.about.tags || []).join(', '),
      full: true,
      onInput: (v) => {
        c.about.tags = v.split(',').map((s) => s.trim()).filter(Boolean);
      },
    }));
    aboutCard.appendChild(aGrid);
    editorPane.appendChild(aboutCard);

    // Contact & Footer
    const contactCard = document.createElement('section');
    contactCard.className = 'section-card';
    contactCard.innerHTML = '<div class="section-card-head"><div><h2>Contact, Social Handles &amp; Footer</h2><p>Controls social links across the navigation bar, About section, and Footer.</p></div></div>';

    const cGrid = document.createElement('div');
    cGrid.className = 'field-grid';
    cGrid.appendChild(createField({
      label: 'Instagram Profile URL',
      value: c.contact.instagram_url,
      type: 'url',
      onInput: (v) => {
        c.contact.instagram_url = v;
        c.nav.instagram_url = v;
      },
    }));
    cGrid.appendChild(createField({
      label: 'Instagram Handle',
      value: c.contact.instagram_handle,
      onInput: (v) => { c.contact.instagram_handle = v; },
    }));
    cGrid.appendChild(createField({
      label: 'TikTok Profile URL',
      value: c.contact.tiktok_url,
      type: 'url',
      onInput: (v) => {
        c.contact.tiktok_url = v;
        c.nav.tiktok_url = v;
      },
    }));
    cGrid.appendChild(createField({
      label: 'TikTok Handle',
      value: c.contact.tiktok_handle,
      onInput: (v) => { c.contact.tiktok_handle = v; },
    }));
    cGrid.appendChild(createField({
      label: 'Facebook Profile URL',
      value: c.contact.facebook_url,
      type: 'url',
      onInput: (v) => {
        c.contact.facebook_url = v;
        c.nav.facebook_url = v;
      },
    }));
    cGrid.appendChild(createField({
      label: 'Facebook Display Name',
      value: c.contact.facebook_name,
      onInput: (v) => { c.contact.facebook_name = v; },
    }));
    cGrid.appendChild(createField({
      label: 'Booking Button Label',
      value: c.contact.booking_cta,
      onInput: (v) => { c.contact.booking_cta = v; },
    }));
    cGrid.appendChild(createField({
      label: 'Primary Markets',
      value: c.contact.primary_markets,
      onInput: (v) => { c.contact.primary_markets = v; },
    }));
    cGrid.appendChild(createField({
      label: 'Footer Subtitle',
      value: c.contact.footer_sub,
      multiline: true,
      full: true,
      onInput: (v) => { c.contact.footer_sub = v; },
    }));
    contactCard.appendChild(cGrid);
    editorPane.appendChild(contactCard);
  }

  function renderActiveTab() {
    editorPane.textContent = '';
    if (!state.content) return;

    document.querySelectorAll('.nav-tab').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.tab === state.activeTab);
    });

    if (state.activeTab === 'hero') renderHeroTab();
    else if (state.activeTab === 'portfolio') renderPortfolioTab();
    else if (state.activeTab === 'verticals') renderVerticalsTab();
    else if (state.activeTab === 'testimonials') renderTestimonialsTab();
    else if (state.activeTab === 'about') renderAboutContactTab();
  }

  /* ─── Publish Flow ────────────────────────────────────────────────── */
  function collectReferencedPaths(content) {
    const used = new Set();
    if (content.hero && content.hero.portrait_image) used.add(content.hero.portrait_image);
    if (content.about && content.about.portrait_image) used.add(content.about.portrait_image);
    if (content.contact && content.contact.portrait_image) used.add(content.contact.portrait_image);
    (content.portfolio || []).forEach((p) => {
      (p.images || []).forEach((src) => used.add(src));
    });
    return used;
  }

  async function handlePublish() {
    if (state.publishing || !state.content) return;
    state.publishing = true;
    btnPublish.disabled = true;

    try {
      // Only upload staged files still referenced in content.json
      const referenced = collectReferencedPaths(state.content);
      const pendingPaths = Array.from(state.stagedFiles.keys()).filter((p) =>
        referenced.has(p)
      );

      const uploadedBlobs = [];
      for (let i = 0; i < pendingPaths.length; i++) {
        const path = pendingPaths[i];
        const staged = state.stagedFiles.get(path);
        btnPublish.textContent = `Uploading photo ${i + 1}/${pendingPaths.length}…`;
        showBanner('info', `Uploading photo ${i + 1} of ${pendingPaths.length} to repository…`);

        const blobRes = await apiFetch('/api/blob', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ path, contentBase64: staged.base64 }),
        });
        uploadedBlobs.push(blobRes);
      }

      btnPublish.textContent = 'Publishing…';
      showBanner('info', 'Creating commit on GitHub…');

      const pubRes = await apiFetch('/api/publish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content: state.content,
          blobs: uploadedBlobs,
        }),
      });

      setDirty(false);
      showBanner(
        'success',
        'Published! Your changes are saved to GitHub and live on the website immediately.',
        pubRes.commitUrl,
        'View Commit ↗'
      );
    } catch (err) {
      showBanner('error', err.message || 'Publish failed.');
    } finally {
      state.publishing = false;
      btnPublish.disabled = false;
      btnPublish.textContent = 'Publish Changes';
    }
  }

  /* ─── Event Listeners ─────────────────────────────────────────────── */
  document.querySelectorAll('.nav-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.activeTab = btn.dataset.tab;
      renderActiveTab();
    });
  });

  btnPublish.addEventListener('click', handlePublish);

  btnLogout.addEventListener('click', async () => {
    try {
      await apiFetch('/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'logout' }),
      });
    } catch {
      // ignore
    }
    state.user = null;
    state.content = null;
    setDirty(false);
    const ready = renderSetupChecklist(state.setup);
    showView('login');
    if (ready) initGoogleButton();
  });

  window.addEventListener('beforeunload', (e) => {
    if (state.dirty) {
      e.preventDefault();
      e.returnValue = '';
    }
  });

  boot();
})();
