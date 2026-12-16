/* Portraits by Sophia — shared site behavior */

document.addEventListener('DOMContentLoaded', () => {
  initNavToggle();
  initContactForm();
  initScrollReveal();
  initHeroParallax();
  initLightbox();
  initPortfolioLightbox();
  initImageProtection();
  initCookieConsent();
});

// Deterrent only — an image rendered in a browser can always be saved by a
// determined visitor (dev tools, screenshots). This just blocks the casual
// right-click-save / drag-to-desktop path.
function initImageProtection() {
  document.addEventListener('contextmenu', (e) => {
    if (e.target.tagName === 'IMG') e.preventDefault();
  });
  document.addEventListener('dragstart', (e) => {
    if (e.target.tagName === 'IMG') e.preventDefault();
  });
}

// Cloudflare Web Analytics beacon token — injected only after consent (see
// initCookieConsent below), never loaded as a static <script> tag.
const CF_BEACON_TOKEN = '7242d2250ec743dc87cd0c3d5fe51c47';
const COOKIE_CONSENT_KEY = 'cookie-consent'; // 'accepted' | 'rejected'

/**
 * Nothing non-essential (site analytics, the Instagram feed fetch, and the
 * Instagram/third-party images it pulls in) runs until the visitor accepts,
 * or has already accepted on a previous visit. Rejecting — or not deciding
 * yet — just leaves the static Instagram placeholder tiles in place; the
 * rest of the site works identically either way.
 */
function initCookieConsent() {
  const banner = document.querySelector('#cookie-banner');
  const acceptButton = document.querySelector('#cookie-accept');
  const rejectButton = document.querySelector('#cookie-reject');
  const settingsLink = document.querySelector('#cookie-settings-link');

  const getConsent = () => {
    try {
      return window.localStorage.getItem(COOKIE_CONSENT_KEY);
    } catch (error) {
      return null;
    }
  };

  const setConsent = (value) => {
    try {
      window.localStorage.setItem(COOKIE_CONSENT_KEY, value);
    } catch (error) {
      // Private browsing / blocked storage — the banner will just reappear
      // next visit, which is an acceptable fallback.
    }
  };

  const showBanner = () => {
    if (banner) banner.hidden = false;
  };

  const hideBanner = () => {
    if (banner) banner.hidden = true;
  };

  const consent = getConsent();

  if (consent === 'accepted') {
    loadGatedFeatures();
  } else if (consent !== 'rejected') {
    showBanner();
  }

  if (acceptButton) {
    acceptButton.addEventListener('click', () => {
      setConsent('accepted');
      hideBanner();
      loadGatedFeatures();
    });
  }

  if (rejectButton) {
    rejectButton.addEventListener('click', () => {
      const hadAccepted = getConsent() === 'accepted';
      setConsent('rejected');
      hideBanner();
      // Scripts already injected this page load (e.g. the visitor had
      // accepted, then reopened settings and changed their mind) can't be
      // reliably torn down in place, so start fresh instead.
      if (hadAccepted) window.location.reload();
    });
  }

  if (settingsLink) {
    settingsLink.addEventListener('click', showBanner);
  }
}

function loadGatedFeatures() {
  if (!document.querySelector('script[data-cf-beacon]')) {
    const script = document.createElement('script');
    script.type = 'module';
    script.src = 'https://static.cloudflareinsights.com/beacon.min.js';
    script.setAttribute('data-cf-beacon', JSON.stringify({ token: CF_BEACON_TOKEN }));
    document.body.appendChild(script);
  }

  initInstagramFeed();
}

// Re-jump to a URL hash target once everything (fonts, images) has
// fully loaded — the browser's automatic anchor scroll can undershoot
// if web fonts load late and the page grows taller afterward.
window.addEventListener('load', () => {
  if (!window.location.hash) return;

  const target = document.querySelector(window.location.hash);
  if (target) {
    target.scrollIntoView({ behavior: 'instant' });
  }
});

// Behold.so JSON feed URL (Embed → JSON in the Behold dashboard).
// Leave blank to keep the static placeholder grid.
const BEHOLD_FEED_URL = 'https://feeds.behold.so/H16wLZy1miZOlnRw9Btb';

/**
 * Mobile nav: toggles a body class so the CSS can slide the menu in,
 * and closes automatically when a link is chosen.
 */
function initNavToggle() {
  const toggle = document.querySelector('.nav-toggle');
  const links = document.querySelectorAll('.nav-links a');

  if (!toggle) return;

  toggle.addEventListener('click', () => {
    const isOpen = document.body.classList.toggle('nav-open');
    toggle.setAttribute('aria-expanded', String(isOpen));
  });

  links.forEach((link) => {
    link.addEventListener('click', () => {
      document.body.classList.remove('nav-open');
      toggle.setAttribute('aria-expanded', 'false');
    });
  });
}

/**
 * Contact form: validates in the browser, then submits to Formspree
 * via fetch so the page never reloads.
 */
function initContactForm() {
  const form = document.querySelector('#contact-form');
  if (!form) return;

  prefillFromPackage(form);

  const status = form.querySelector('.form-status');
  const formLoadTime = Date.now();
  const MIN_FILL_TIME_MS = 3000;

  form.addEventListener('submit', async (event) => {
    event.preventDefault();

    if (!form.checkValidity()) {
      form.reportValidity();
      return;
    }

    // Bots typically fill and submit within a second or two of the page
    // loading; real visitors take longer to read and type. Submissions
    // that come in faster than that are quietly dropped instead of sent —
    // shown the normal success message so nothing tips off a script.
    if (Date.now() - formLoadTime < MIN_FILL_TIME_MS) {
      setStatus('Thank you! Your message has been sent — I’ll be in touch within 2 business days.', 'success');
      form.reset();
      return;
    }

    setStatus('Sending...', 'success');

    try {
      const response = await fetch(form.action, {
        method: 'POST',
        body: new FormData(form),
        headers: { Accept: 'application/json' },
      });

      if (response.ok) {
        setStatus('Thank you! Your message has been sent — I’ll be in touch within 2 business days.', 'success');
        form.reset();
      } else {
        setStatus('Something went wrong sending your message — please email sophia@portraitsbysophia.com directly.', 'error');
      }
    } catch (error) {
      setStatus('Something went wrong sending your message — please email sophia@portraitsbysophia.com directly.', 'error');
    }
  });

  function setStatus(message, type) {
    if (!status) return;
    status.textContent = message;
    status.classList.remove('success', 'error');
    status.classList.add('visible', type);
  }
}

/**
 * Pre-fills the contact form from ?type= and ?package= URL params, so the
 * "Inquire" buttons on the pricing page can hand off the session type and
 * package the visitor already picked instead of starting from a blank form.
 */
function prefillFromPackage(form) {
  const params = new URLSearchParams(window.location.search);
  const type = params.get('type');
  const packageName = params.get('package');

  if (type) {
    const select = form.querySelector('#session-type');
    const matchesOption = select && Array.from(select.options).some((option) => option.value === type);
    if (matchesOption) select.value = type;
  }

  if (packageName) {
    const message = form.querySelector('#message');
    if (message) message.value = `I'm interested in the ${packageName} package. `;
  }
}

/**
 * Fades/slides elements marked [data-reveal] into place as they enter
 * the viewport. Falls back to fully visible if IntersectionObserver
 * isn't available, and respects prefers-reduced-motion via CSS.
 */
function initScrollReveal() {
  const targets = document.querySelectorAll('.reveal, .reveal-scale');
  if (!targets.length) return;

  if (!('IntersectionObserver' in window)) {
    targets.forEach((el) => el.classList.add('is-visible'));
    return;
  }

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.15, rootMargin: '0px 0px -8% 0px' }
  );

  targets.forEach((el) => observer.observe(el));
}

/**
 * Subtle hero background parallax on scroll — the image drifts slower
 * than the page for a bit of depth. Skipped entirely for users who
 * prefer reduced motion.
 */
function initHeroParallax() {
  const heroImage = document.querySelector('.hero-media img');
  if (!heroImage) return;

  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (prefersReducedMotion) return;

  let ticking = false;

  window.addEventListener('scroll', () => {
    if (ticking) return;
    ticking = true;

    window.requestAnimationFrame(() => {
      const offset = Math.min(window.scrollY * 0.12, 60);
      heroImage.style.transform = `translateY(${offset}px)`;
      ticking = false;
    });
  }, { passive: true });
}

/**
 * Pulls the latest posts from a Behold.so JSON feed and swaps them into
 * the Instagram grid, so the section refreshes automatically on every
 * page load without touching the site's code again.
 */
async function initInstagramFeed() {
  const grid = document.querySelector('#instagram-feed');
  if (!grid || !BEHOLD_FEED_URL) return;

  try {
    const response = await fetch(BEHOLD_FEED_URL);
    if (!response.ok) throw new Error(`Feed request failed: ${response.status}`);

    const feed = await response.json();
    const posts = (feed.posts || []).slice(0, 6);
    if (!posts.length) return;

    grid.innerHTML = posts
      .map((post) => {
        const imageUrl = post.sizes?.medium?.mediaUrl || post.mediaUrl;
        const fullImageUrl = post.sizes?.large?.mediaUrl || post.sizes?.full?.mediaUrl || imageUrl;
        const label = (post.prunedCaption || 'View post on Instagram')
          .slice(0, 140)
          .replace(/"/g, '&quot;');

        return `
          <a class="instagram-item" href="${post.permalink}" target="_blank" rel="noopener" aria-label="${label} (opens in new tab)" data-full="${fullImageUrl}">
            <img src="${imageUrl}" alt="${label}" loading="lazy" />
          </a>
        `;
      })
      .join('');
  } catch (error) {
    // Feed unreachable — leave the static placeholder grid in place.
    console.warn('Instagram feed could not be loaded:', error);
  }
}

/**
 * Returns every element inside a container that can take keyboard focus,
 * in DOM order — used to figure out the first/last stop for a focus trap.
 */
function getFocusableElements(container) {
  const selector = 'a[href], button:not([disabled]), input:not([disabled]), ' +
    'select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
  return Array.from(container.querySelectorAll(selector)).filter(
    (el) => el.offsetParent !== null
  );
}

/**
 * Keeps Tab/Shift+Tab cycling inside an open modal instead of leaking focus
 * out to the page behind it. Call the returned function on every keydown
 * while the modal is open; it only acts on Tab.
 */
function trapTabKey(container) {
  return (event) => {
    if (event.key !== 'Tab') return;

    const focusable = getFocusableElements(container);
    if (!focusable.length) return;

    const first = focusable[0];
    const last = focusable[focusable.length - 1];

    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };
}

/**
 * Photo lightbox: clicking a real photo (currently just the Instagram
 * grid, since it's the section with live images) opens it larger in
 * an overlay instead of leaving the site. Uses event delegation so it
 * works on the Instagram tiles even though they're added after the
 * feed loads, and will pick up any future gallery images automatically
 * as long as they share the same markup pattern.
 */
function initLightbox() {
  const lightbox = document.querySelector('#lightbox');
  if (!lightbox) return;

  const lightboxImage = lightbox.querySelector('.lightbox-image');
  const closeButton = lightbox.querySelector('.lightbox-close');
  const viewLink = lightbox.querySelector('.lightbox-view-link');
  const handleTabKey = trapTabKey(lightbox);
  let triggerElement = null;

  document.addEventListener('click', (event) => {
    const item = event.target.closest('.instagram-item');
    if (!item) return;

    const img = item.querySelector('img');
    if (!img) return; // static placeholder tiles have no photo — let them link out normally

    event.preventDefault();
    lightboxImage.src = item.dataset.full || img.src;
    lightboxImage.alt = img.alt;
    viewLink.href = item.href;
    triggerElement = item;
    openLightbox();
  });

  closeButton.addEventListener('click', closeLightbox);

  lightbox.addEventListener('click', (event) => {
    if (event.target === lightbox) closeLightbox();
  });

  document.addEventListener('keydown', (event) => {
    if (!lightbox.classList.contains('is-open')) return;
    if (event.key === 'Escape') closeLightbox();
    handleTabKey(event);
  });

  function openLightbox() {
    lightbox.classList.add('is-open');
    lightbox.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    closeButton.focus();
  }

  function closeLightbox() {
    lightbox.classList.remove('is-open');
    lightbox.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
    if (triggerElement) {
      triggerElement.focus();
      triggerElement = null;
    }
  }
}

/**
 * Full-screen portfolio viewer: clicking (or pressing Enter/Space on) any
 * photo in a portfolio category grid opens a full-bleed lightbox that can
 * step through every photo on the page in order — arrow buttons, keyboard
 * ← →, or a swipe on touch devices — so browsing the actual work feels
 * like flipping through a book instead of scanning a grid.
 */
function initPortfolioLightbox() {
  const lightbox = document.querySelector('#portfolio-lightbox');
  if (!lightbox) return;

  const images = Array.from(document.querySelectorAll('.portfolio-category-grid img'));
  if (!images.length) return;

  const lightboxImage = lightbox.querySelector('.lightbox-image');
  const closeButton = lightbox.querySelector('.lightbox-close');
  const prevButton = lightbox.querySelector('.portfolio-lightbox-prev');
  const nextButton = lightbox.querySelector('.portfolio-lightbox-next');
  const counter = lightbox.querySelector('.portfolio-lightbox-counter');
  const handleTabKey = trapTabKey(lightbox);

  let currentIndex = 0;
  let triggerElement = null;

  images.forEach((img, index) => {
    img.addEventListener('click', () => openLightbox(index, img));
    img.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        openLightbox(index, img);
      }
    });
  });

  closeButton.addEventListener('click', closeLightbox);
  nextButton.addEventListener('click', showNext);
  prevButton.addEventListener('click', showPrev);

  lightbox.addEventListener('click', (event) => {
    if (event.target === lightbox) closeLightbox();
  });

  document.addEventListener('keydown', (event) => {
    if (!lightbox.classList.contains('is-open')) return;
    if (event.key === 'Escape') closeLightbox();
    if (event.key === 'ArrowRight') showNext();
    if (event.key === 'ArrowLeft') showPrev();
    handleTabKey(event);
  });

  let touchStartX = 0;
  lightbox.addEventListener('touchstart', (event) => {
    touchStartX = event.changedTouches[0].clientX;
  }, { passive: true });

  lightbox.addEventListener('touchend', (event) => {
    const delta = event.changedTouches[0].clientX - touchStartX;
    if (Math.abs(delta) < 50) return;
    delta > 0 ? showPrev() : showNext();
  }, { passive: true });

  function openLightbox(index, sourceEl) {
    currentIndex = index;
    triggerElement = sourceEl || null;
    renderImage();
    lightbox.classList.add('is-open');
    lightbox.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    closeButton.focus();
  }

  function closeLightbox() {
    lightbox.classList.remove('is-open');
    lightbox.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
    if (triggerElement) {
      triggerElement.focus();
      triggerElement = null;
    }
  }

  function showNext() {
    currentIndex = (currentIndex + 1) % images.length;
    renderImage();
  }

  function showPrev() {
    currentIndex = (currentIndex - 1 + images.length) % images.length;
    renderImage();
  }

  function renderImage() {
    const img = images[currentIndex];
    lightboxImage.src = img.currentSrc || img.src;
    lightboxImage.alt = img.alt;
    counter.textContent = `${currentIndex + 1} / ${images.length}`;
  }
}
