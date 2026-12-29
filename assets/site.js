const root = document.documentElement;
const theme = document.getElementById('theme');

theme.setAttribute('aria-pressed', root.dataset.theme === 'dark');
theme.addEventListener('click', () => {
  const dark = root.dataset.theme !== 'dark';
  root.dataset.theme = dark ? 'dark' : 'light';
  theme.setAttribute('aria-pressed', dark);
  try {
    localStorage.setItem('as3r-theme', root.dataset.theme);
  } catch {
    // Keep the current theme even when the browser blocks local storage.
  }
});

const copyEmail = document.querySelector('.copy-email');
if (copyEmail) {
  const address = document.querySelector('.contact-link span');
  const status = document.querySelector('.copy-status');
  let timer;
  copyEmail.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(address.textContent);
      status.textContent = 'Email copied';
    } catch {
      window.getSelection().selectAllChildren(address);
      status.textContent = 'Address selected. Copy manually.';
    }
    clearTimeout(timer);
    timer = setTimeout(() => { status.textContent = ''; }, 2800);
  });
}

// Ignore accents, case and punctuation in course searches.
function normalize(text) {
  return text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/[^\p{L}\p{N}&]+/gu, ' ').trim();
}

function setupTeaching() {
  const buttons = document.querySelectorAll('.teaching-views button');
  const input = document.getElementById('course-search');
  const status = document.querySelector('.course-search [role="status"]');
  const yearly = document.getElementById('by-year');
  const entries = input ? [...document.querySelectorAll('.course')].map(course => {
    const code = normalize(course.querySelector('.course-code').textContent);
    const title = normalize(course.querySelector('.course-title').textContent);
    const text = [code, code.replaceAll(' ', ''), title].join(' ');
    const older = course.querySelector('details');
    return { course, text, years: course.dataset.years.split(' '), older };
  }) : [];

  function filter() {
    if (!input) return;
    const terms = normalize(input.value).split(' ');
    for (const { course, text, years, older } of entries) {
      course.hidden = !terms.every(term => text.includes(term) || years.includes(term));
      if (older) {
        const reveal = !course.hidden && terms.some(t => years.includes(t) && older.textContent.includes(t));
        if (reveal && !older.open) {
          older.open = true;
          older.dataset.autoOpened = '';
        } else if (!reveal && older.hasAttribute('data-auto-opened')) {
          older.open = false;
          delete older.dataset.autoOpened;
        }
      }
    }
    for (const group of yearly.querySelectorAll('section')) {
      group.hidden = !group.querySelector('.course:not([hidden])');
    }
    const view = yearly.hidden ? document.getElementById('by-course') : yearly;
    const count = view.querySelectorAll('.course:not([hidden])').length;
    const unit = yearly.hidden ? 'course' : 'offering';
    status.textContent = count ? count + ' ' + unit + (count === 1 ? '' : 's') : 'No matches';
  }

  for (const button of buttons) {
    button.addEventListener('click', () => {
      for (const option of buttons) {
        option.setAttribute('aria-pressed', option === button);
        document.getElementById(option.getAttribute('aria-controls')).hidden = option !== button;
      }
      filter();
    });
  }
  input?.addEventListener('input', filter);
  filter();
}

function setupGallery(gallery) {
  const strip = gallery.querySelector('.photo-strip');
  const photos = [...strip.children];
  if (photos.length < 2) return;
  const status = gallery.querySelector('[role="status"]');
  let width = strip.clientWidth;
  let selected = 0;
  function show(index, animate = false) {
    const next = (index + photos.length) % photos.length;
    const smooth = animate && !matchMedia('(prefers-reduced-motion: reduce)').matches;
    strip.scrollTo({
      left: photos[next].offsetLeft - photos[0].offsetLeft,
      behavior: smooth ? 'smooth' : 'instant'
    });
    return next;
  }
  function current() {
    const index = Math.round(strip.scrollLeft / strip.clientWidth);
    return Math.max(0, Math.min(index, photos.length - 1));
  }
  function announce() {
    if (strip.clientWidth !== width) return;
    selected = current();
    photos.forEach((photo, i) => {
      photo.querySelector('a').tabIndex = i === selected ? 0 : -1;
    });
    status.textContent = (selected + 1) + ' / ' + photos.length;
    status.setAttribute('aria-label', status.textContent + ' ' + photos[selected].querySelector('figcaption').textContent);
  }
  gallery.querySelectorAll('[data-step]').forEach(button => {
    button.addEventListener('click', () => show(current() + Number(button.dataset.step), true));
  });
  gallery.addEventListener('keydown', event => {
    if (strip.scrollWidth <= strip.clientWidth) return;
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const next = show(current() + (event.key === 'ArrowLeft' ? -1 : 1));
    if (strip.contains(event.target)) photos[next].querySelector('a').focus({preventScroll:true});
  });
  // A resize during a swipe can leave the old pixel offset between slides.
  function resize() {
    if (strip.clientWidth === width) return;
    width = strip.clientWidth;
    show(selected);
  }
  if ('ResizeObserver' in window) new ResizeObserver(resize).observe(strip);
  else window.addEventListener('resize', resize);
  strip.addEventListener('viewer-close', event => {
    show(event.detail);
    announce();
    photos[selected].querySelector('a').focus({preventScroll: true});
  });
  strip.addEventListener('scroll', announce, {passive: true});
  announce();
}

document.querySelectorAll('.lab-gallery').forEach(setupGallery);
if (document.querySelector('.teaching-views')) setupTeaching();
root.classList.add('js');

// The original image links still work without dialog support or JavaScript.
function setupViewer(dialog) {
  if (!dialog?.showModal) return;
  const image = dialog.querySelector('img');
  const stage = image.parentElement;
  function finishLoading() {
    stage.removeAttribute('aria-busy');
    stage.style.backgroundImage = '';
  }
  image.addEventListener('load', finishLoading);
  image.addEventListener('error', finishLoading);
  const counter = dialog.querySelector('.viewer-count');
  const caption = dialog.querySelector('.viewer-caption');
  const nav = dialog.querySelector('.viewer-nav');
  let photos;
  let index;
  function show(next) {
    index = (next + photos.length) % photos.length;
    const link = photos[index];
    // Display the cached cover immediately while the high-resolution image loads.
    const cover = link.querySelector('img');
    stage.style.backgroundImage = cover ? 'url("' + cover.src + '")' : '';
    stage.setAttribute('aria-busy', 'true');
    image.style.aspectRatio = cover ? cover.getAttribute('width') + ' / ' + cover.getAttribute('height') : '';
    image.alt = link.dataset.alt || cover.alt;
    image.src = link.href;
    if (image.complete) finishLoading();
    dialog.querySelector('.original').href = link.href;
    counter.textContent = (index + 1) + ' / ' + photos.length;
    caption.textContent = link.dataset.caption;
  }
  document.querySelectorAll('.photo-set').forEach(group => {
    const links = [...group.querySelectorAll('a[data-caption]')];
    const list = group.querySelector('.photo-index');
    if (list) list.hidden = true;
    for (const link of links) link.setAttribute('aria-haspopup', 'dialog');
    group.addEventListener('click', event => {
      const link = event.target.closest('a[data-caption]');
      if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      photos = links;
      nav.hidden = photos.length < 2;
      show(links.indexOf(link));
      dialog.showModal();
    });
  });
  nav.querySelectorAll('[data-step]').forEach(button => {
    button.addEventListener('click', () => show(index + Number(button.dataset.step)));
  });
  dialog.addEventListener('keydown', event => {
    if (photos.length < 2) return;
    if (event.key === 'ArrowLeft') show(index - 1);
    if (event.key === 'ArrowRight') show(index + 1);
  });
  let start;
  image.addEventListener('touchstart', event => {
    start = event.touches.length === 1 ? event.touches[0] : null;
  }, {passive: true});
  image.addEventListener('touchcancel', () => { start = null; });
  image.addEventListener('touchend', event => {
    if (photos.length < 2 || !start || event.touches.length) return;
    const dx = event.changedTouches[0].clientX - start.clientX;
    const dy = event.changedTouches[0].clientY - start.clientY;
    if (Math.abs(dx) > Math.max(42, Math.abs(dy) * 1.5)) show(index + (dx < 0 ? 1 : -1));
    start = null;
  });
  dialog.addEventListener('close', () => {
    finishLoading();
    image.removeAttribute('src');
    photos[index].closest('.photo-strip')?.dispatchEvent(new CustomEvent('viewer-close', {detail: index}));
  });
  dialog.querySelector('.close-viewer').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => {
    if (event.target === dialog) dialog.close();
  });
}
setupViewer(document.querySelector('.viewer'));
