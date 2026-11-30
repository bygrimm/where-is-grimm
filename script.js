const DATA_PATH = 'data.json';

// Fallback tier labels — data.json.status_labels overrides these.
const STATUS_LABELS = {
  high: 'HIGH ACTIVITY',
  building: 'BUILDING ACTIVITY',
  sporadic: 'SPORADIC ACTIVITY',
  slow: 'SLOW ACTIVITY',
  'semi-hiatus': 'SEMI - HIATUS',
  hiatus: 'HIATUS',
  'in-progress': 'IN PROGRESS'
};

const app = document.getElementById('app');
const blogList = document.getElementById('blogList');
const dormantSlot = document.getElementById('dormantSlot');
const currentBlogs = document.getElementById('currentBlogs');
const dateDisplay = document.getElementById('dateDisplay');
const labelDisplay = document.getElementById('labelDisplay');
const listLabelDisplay = document.getElementById('listLabelDisplay');
const taglineDisplay = document.getElementById('taglineDisplay');
const noteDisplay = document.getElementById('noteDisplay');

let state = null;

// ----- interest hub ------------------------------------------------------
// A Tally form lives behind this toggle. Nothing is fetched until the first
// open. Two ordering rules matter:
//   1. the widget script must be loaded BEFORE the iframe gets a src, because
//      Tally's height resizer has to be listening before the form posts its
//      first measurement — otherwise dynamicHeight never fires and the frame
//      sits at its placeholder height forever.
//   2. the iframe is never kept in a display:none box, or that first
//      measurement comes back as zero.
const TALLY_EMBED =
  'https://tally.so/embed/GelVWk?hideTitle=1&transparentBackground=1&dynamicHeight=1';
const TALLY_WIDGET = 'https://tally.so/widgets/embed.js';

function loadTallyWidget(done) {
  if (window.Tally) return done();
  const existing = document.querySelector(`script[src="${TALLY_WIDGET}"]`);
  if (existing) {
    existing.addEventListener('load', done, { once: true });
    existing.addEventListener('error', done, { once: true });
    return;
  }
  const s = document.createElement('script');
  s.src = TALLY_WIDGET;
  s.onload = done;
  s.onerror = done;
  document.body.appendChild(s);
}

function hubFallback(panel, msg) {
  const line = document.createElement('div');
  line.className = 'hub-fallback';
  line.append(msg + ' — ');
  const link = document.createElement('a');
  link.href = 'https://tally.so/r/GelVWk';
  link.target = '_blank';
  link.rel = 'noopener';
  link.textContent = 'open it in tally';
  line.appendChild(link);
  panel.appendChild(line);
  return line;
}

// The iframe is scaled by --hub-scale (see style.css). A transform is visual
// only, so the frame keeps reserving its UNscaled height in the flow — cancel
// that surplus with a negative margin, re-checked while the panel is open
// because Tally rewrites the height as the form grows and shrinks.
function syncHubHeight(panel) {
  const frame = panel.querySelector('iframe');
  if (!frame) return;
  const layoutH = frame.offsetHeight;
  const visualH = frame.getBoundingClientRect().height;
  if (!layoutH || !visualH) return;
  const surplus = Math.round(visualH - layoutH);
  if (frame.dataset.surplus !== String(surplus)) {
    frame.dataset.surplus = String(surplus);
    frame.style.marginBottom = surplus + 'px';
  }
}

function setupHub() {
  const toggle = document.getElementById('hubToggle');
  const panel = document.getElementById('hubPanel');
  if (!toggle || !panel) return;

  let building = false;

  toggle.addEventListener('click', () => {
    const isOpen = toggle.getAttribute('aria-expanded') === 'true';

    if (isOpen) {
      toggle.setAttribute('aria-expanded', 'false');
      panel.classList.remove('open');
      return;
    }

    toggle.setAttribute('aria-expanded', 'true');
    panel.classList.add('open');
    panel.scrollIntoView({ block: 'nearest', behavior: 'smooth' });

    // build once — collapsing keeps the iframe alive so a half-filled form
    // survives a mis-tap
    if (panel.dataset.loaded === 'true' || building) return;
    building = true;

    const note = document.createElement('div');
    note.className = 'hub-fallback';
    note.textContent = 'loading the form…';
    panel.appendChild(note);

    loadTallyWidget(() => {
      note.remove();
      panel.dataset.loaded = 'true';

      const frame = document.createElement('iframe');
      frame.setAttribute('data-tally-src', TALLY_EMBED);
      frame.width = '100%';
      frame.height = '760';
      frame.setAttribute('frameborder', '0');
      frame.setAttribute('marginheight', '0');
      frame.setAttribute('marginwidth', '0');
      frame.title = "GRIMMY'S INTEREST HUB";
      panel.appendChild(frame);

      if (window.Tally) {
        window.Tally.loadEmbeds(); // assigns src and wires the height resizer
      } else {
        // widget blocked: render it anyway, just without auto-height
        frame.src = TALLY_EMBED;
      }

      // Tally's resizer sets scrolling="no", which makes any moment where its
      // height lags (a page change, a validation banner) silently unreachable —
      // clipped content with no way to scroll to it. Strip the attribute and
      // put it back the moment the resizer re-adds it: a scrollbar only ever
      // appears if the frame really is taller than the box.
      const allowScroll = () => {
        if (frame.hasAttribute('scrolling')) frame.removeAttribute('scrolling');
      };
      allowScroll();
      new MutationObserver(allowScroll).observe(frame, {
        attributes: true,
        attributeFilter: ['scrolling'],
      });

      // keep the flow in step with Tally's height; syncHubHeight no-ops while
      // the panel is collapsed (a display:none frame measures 0)
      setInterval(() => syncHubHeight(panel), 400);
      window.addEventListener('resize', () => syncHubHeight(panel));

      let painted = false;
      frame.addEventListener('load', () => { painted = true; }, { once: true });
      setTimeout(() => {
        if (!painted && !frame.getAttribute('src')) {
          frame.remove();
          hubFallback(panel, "the form wouldn't load");
        }
      }, 12000);
    });
  });
}

function applyTheme(t) {
  const r = document.documentElement.style;
  r.setProperty('--bg', t.bg_color);
  r.setProperty('--card-bg', t.card_bg);
  r.setProperty('--card-border', t.card_border);
  r.setProperty('--accent', t.accent_color);
  r.setProperty('--text', t.text_color);
  r.setProperty('--text-muted', t.text_muted);
  r.setProperty('--text-dim', t.text_dim);
  r.setProperty('--grad-start', t.active_gradient_start);
  r.setProperty('--grad-end', t.active_gradient_end);
  r.setProperty('--status-active', t.status_active);
  r.setProperty('--status-high', t.status_high);
  r.setProperty('--status-building', t.status_building);
  r.setProperty('--status-sporadic', t.status_sporadic);
  if (t.status_slow) r.setProperty('--status-slow', t.status_slow);
  if (t.status_hiatus) r.setProperty('--status-hiatus', t.status_hiatus);
  r.setProperty('--status-inactive', t.status_inactive);
  r.setProperty('--body-font', `'${t.body_font}', sans-serif`);
  r.setProperty('--mono-font', `'${t.mono_font}', monospace`);
  r.setProperty('--hdr-size', t.header_size);
  r.setProperty('--body-size', t.body_size);
  r.setProperty('--small-size', t.small_size);
  r.setProperty('--card-w', t.card_width + 'px');
}

function timeAgo(dateStr) {
  if (!dateStr) return '';
  const then = new Date(dateStr + 'T00:00:00');
  if (isNaN(then)) return '';
  const ms = new Date() - then;
  const days = Math.floor(ms / 86400000);
  if (days < 0) return '0 days';
  if (days === 0) return 'today';
  if (days < 7) return `${days} day${days === 1 ? '' : 's'} ago`;
  if (days < 30) {
    const weeks = Math.floor(days / 7);
    return `${weeks} week${weeks === 1 ? '' : 's'} ago`;
  }
  const months = Math.floor(days / 30);
  return `${months} month${months === 1 ? '' : 's'} ago`;
}

function statusLabelFor(blog) {
  const map = (state && state.status_labels) || {};
  return map[blog.status] || STATUS_LABELS[blog.status] || blog.status;
}

function badgeFor(blog, isActive) {
  // a relocated muse reports where it went instead of its tier badge
  if (blog.found_at) {
    const dest = blog.found_url
      ? `<a class="badge-link" href="${blog.found_url}" target="_blank" rel="noopener">${blog.found_at}</a>`
      : blog.found_at;
    return `<span class="status-badge moved">${statusLabelFor(blog)} → found @ ${dest}</span>`;
  }
  const statusClass = isActive ? 'active' : blog.status;
  const label = isActive ? '● today' : statusLabelFor(blog);
  return `<span class="status-badge ${statusClass}">${label}</span>`;
}

function rowHtml(blog, index) {
  const isActive = state.active.includes(blog.id);
  const lastActive = isActive ? 'today' : timeAgo(blog.last_active);
  const showLast = isActive || !!blog.last_active;

  const inner = `
      <div class="url-text"><span class="accent">${blog.url.charAt(0)}</span>${blog.url.slice(1)}</div>
      <div class="muse-text">${blog.muse}</div>
      ${showLast ? `<div class="last-active">❀˖  last active <b>${lastActive}</b></div>` : ''}`;

  // a blog with no url yet (coming soon) renders unlinked
  const block = blog.link
    ? `<a href="${blog.link}" target="_blank" rel="noopener" class="url-link">${inner}</a>`
    : inner;

  return `<li class="blog-item${isActive ? ' active' : ''}" style="--i:${index}">
      <div class="url-block${blog.link ? '' : ' plain'}">${block}</div>
      ${badgeFor(blog, isActive)}
      ${isActive ? '<span class="star">★</span>' : ''}
    </li>`;
}

// dormant shelves: one dashed panel per group id, in data.json.groups order
function renderShelves(blogs) {
  const groups = state.groups || [];
  const known = groups.map(g => g.id);
  const out = [];

  groups.forEach(group => {
    const members = blogs.filter(b => b.group === group.id);
    if (!members.length) return;
    out.push(`<div class="dormant-panel">
      <div class="panel-head">${group.label}</div>
      <ul class="blog-list">${members.map((b, i) => rowHtml(b, i)).join('')}</ul>
    </div>`);
  });

  // safety net: a blog in a group nobody declared still gets rendered
  const orphans = blogs.filter(b => known.indexOf(b.group) === -1);
  if (orphans.length) {
    out.push(`<div class="dormant-panel">
      <div class="panel-head">—</div>
      <ul class="blog-list">${orphans.map((b, i) => rowHtml(b, i)).join('')}</ul>
    </div>`);
  }

  return out.join('');
}

function render() {
  if (!state) return;

  // active blogs header
  currentBlogs.innerHTML = '';
  state.active.forEach((id, i) => {
    if (i > 0) {
      const amp = document.createElement('span');
      amp.className = 'ampersand';
      amp.textContent = '&';
      currentBlogs.appendChild(amp);
    }
    const blog = state.blogs.find(b => b.id === id);
    if (!blog) return;
    const display = blog.header_name || blog.muse.split(/[\s-]+/)[0];
    const span = document.createElement('span');
    span.className = 'current-blog-item';
    span.innerHTML = `<span class="accent">${display.charAt(0)}</span><span class="rest">${display.slice(1)}</span>`;
    currentBlogs.appendChild(span);
  });

  dateDisplay.textContent = state.date;

  const t = state.theme;
  labelDisplay.textContent = t.today_label || '— today i\'m on —';
  listLabelDisplay.textContent = state.blog_list_label || 'BLOGS';
  taglineDisplay.innerHTML = `<span class="accent">${state.footer_tagline.charAt(0)}</span>${state.footer_tagline.slice(1)}`;
  noteDisplay.textContent = state.footer_note;

  // blog list display — main board first, then the dormant shelves
  const visible = state.blogs.filter(blog => !blog.hidden);
  const main = visible.filter(blog => (blog.group || 'main') === 'main');
  const shelved = visible.filter(blog => (blog.group || 'main') !== 'main');

  blogList.innerHTML = main.map((blog, index) => rowHtml(blog, index)).join('');
  dormantSlot.innerHTML = renderShelves(shelved);
}

async function loadData() {
  try {
    const url = `${DATA_PATH}?v=${Date.now()}`;
    const resp = await fetch(url);
    if (!resp.ok) throw new Error('Failed to load data');
    state = await resp.json();
    if (!state.theme.today_label) state.theme.today_label = '— today i\'m on —';
    applyTheme(state.theme);
    render();
  } catch (e) {
    blogList.innerHTML = `<li class="blog-item">couldn't load — ${e.message}</li>`;
  }
}

// Load the GoatCounter view count into the badge
async function loadCount() {
  const el = document.getElementById('gcCount');
  if (!el) return;
  try {
    const resp = await fetch(`count.json?v=${Date.now()}`);
    if (!resp.ok) throw new Error('no count');
    const data = await resp.json();
    const weekly = Number(data.weekly) || 0;
    el.textContent = weekly.toLocaleString('en-US');
  } catch (e) {
    el.textContent = '0';
  }
}

loadData();
loadCount();
setupHub();
