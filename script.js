/**
 * OAT Photography — script.js
 * Vanilla JS: scroll reveal · marquee pause · testimonial slider
 *             · mobile drawer · smooth scroll · keyboard nav
 */

'use strict';

/* ─── 1. SCROLL-TRIGGERED REVEAL ───────────────────────────────────── */
(function initReveal() {
  var els = document.querySelectorAll('.reveal-up');
  if (!els.length) return;

  // If user prefers reduced motion, skip — CSS already handles it
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    els.forEach(function(el) { el.classList.add('is-visible'); });
    return;
  }

  var observer = new IntersectionObserver(
    function(entries) {
      entries.forEach(function(entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.12, rootMargin: '0px 0px -40px 0px' }
  );

  els.forEach(function(el) { observer.observe(el); });
})();

/* ─── 2. MOBILE DRAWER ─────────────────────────────────────────────── */
(function initDrawer() {
  var hamburger = document.querySelector('.hamburger');
  var drawer    = document.querySelector('.mobile-drawer');
  var overlay   = document.querySelector('.drawer-overlay');
  var closeBtn  = document.querySelector('.drawer-close');

  if (!hamburger || !drawer) return;

  function openDrawer() {
    drawer.classList.add('is-open');
    overlay.classList.add('is-active');
    hamburger.setAttribute('aria-expanded', 'true');
    drawer.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    // Focus the close button for keyboard users
    closeBtn && closeBtn.focus();
  }

  function closeDrawer() {
    drawer.classList.remove('is-open');
    overlay.classList.remove('is-active');
    hamburger.setAttribute('aria-expanded', 'false');
    drawer.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
    hamburger.focus();
  }

  hamburger.addEventListener('click', openDrawer);
  closeBtn && closeBtn.addEventListener('click', closeDrawer);
  overlay.addEventListener('click', closeDrawer);

  // Close on drawer link click
  drawer.querySelectorAll('a').forEach(function(link) {
    link.addEventListener('click', closeDrawer);
  });

  // Close on Escape key
  document.addEventListener('keydown', function(e) {
    if (e.key === 'Escape' && drawer.classList.contains('is-open')) {
      closeDrawer();
    }
  });

  // Trap focus within drawer when open
  drawer.addEventListener('keydown', function(e) {
    if (e.key !== 'Tab') return;
    var focusable = drawer.querySelectorAll('a, button, [tabindex]:not([tabindex="-1"])');
    var first = focusable[0];
    var last  = focusable[focusable.length - 1];
    if (e.shiftKey) {
      if (document.activeElement === first) { e.preventDefault(); last.focus(); }
    } else {
      if (document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });
})();

/* ─── 3. TESTIMONIAL SLIDER ────────────────────────────────────────── */
var testimonialController = null;
function initTestimonials() {
  if (testimonialController) {
    testimonialController.abort();
  }
  testimonialController = new AbortController();
  var signal = testimonialController.signal;

  var slides   = document.querySelectorAll('.testimonial-slide');
  var dots     = document.querySelectorAll('.t-dot');
  var prevBtn  = document.getElementById('tPrev');
  var nextBtn  = document.getElementById('tNext');

  if (!slides.length) return;

  var current  = 0;
  var total    = slides.length;
  var autoTimer = null;

  slides.forEach(function(s, i) {
    s.classList.toggle('is-active', i === 0);
    s.setAttribute('aria-hidden', i === 0 ? 'false' : 'true');
  });
  dots.forEach(function(d, i) {
    d.classList.toggle('t-dot--active', i === 0);
    d.setAttribute('aria-pressed', i === 0 ? 'true' : 'false');
  });

  function goTo(index, focus) {
    if (!slides[current]) return;
    slides[current].classList.remove('is-active');
    slides[current].setAttribute('aria-hidden', 'true');
    if (dots[current]) {
      dots[current].classList.remove('t-dot--active');
      dots[current].setAttribute('aria-pressed', 'false');
    }

    current = (index + total) % total;

    slides[current].classList.add('is-active');
    slides[current].setAttribute('aria-hidden', 'false');
    if (dots[current]) {
      dots[current].classList.add('t-dot--active');
      dots[current].setAttribute('aria-pressed', 'true');
    }

    if (focus) {
      var q = slides[current].querySelector('.testimonial-quote');
      q && q.focus();
    }

    resetAuto();
  }

  function next() { goTo(current + 1, false); }

  function startAuto() {
    clearInterval(autoTimer);
    autoTimer = setInterval(next, 7000);
  }
  function resetAuto() {
    clearInterval(autoTimer);
    startAuto();
  }

  signal.addEventListener('abort', function() {
    clearInterval(autoTimer);
  });

  prevBtn && prevBtn.addEventListener('click', function() { goTo(current - 1, false); }, { signal: signal });
  nextBtn && nextBtn.addEventListener('click', function() { goTo(current + 1, false); }, { signal: signal });

  dots.forEach(function(dot, i) {
    dot.addEventListener('click', function() { goTo(i, true); }, { signal: signal });
  });

  var track = document.getElementById('testimonialsTrack');
  track && track.addEventListener('keydown', function(e) {
    if (e.key === 'ArrowRight') { goTo(current + 1, false); }
    if (e.key === 'ArrowLeft')  { goTo(current - 1, false); }
  }, { signal: signal });

  if ('IntersectionObserver' in window) {
    var sectionObs = new IntersectionObserver(function(entries) {
      if (signal.aborted) return;
      entries.forEach(function(entry) {
        if (entry.isIntersecting) { startAuto(); }
        else { clearInterval(autoTimer); }
      });
    }, { threshold: 0.2 });
    var section = document.querySelector('.testimonials-section');
    section && sectionObs.observe(section);
    signal.addEventListener('abort', function() { sectionObs.disconnect(); });
  } else {
    startAuto();
  }
}
initTestimonials();

/* ─── 4. STICKY NAV — subtle shadow on scroll ─────────────────────── */
(function initStickyNav() {
  var header = document.querySelector('.site-header');
  if (!header) return;

  var lastY = 0;
  window.addEventListener('scroll', function() {
    var y = window.scrollY;
    if (y > 10) {
      header.style.boxShadow = '0 1px 0 rgba(35,27,24,0.08)';
    } else {
      header.style.boxShadow = 'none';
    }
    lastY = y;
  }, { passive: true });
})();

/* ─── 5. SMOOTH SCROLL for anchor links ───────────────────────────── */
(function initSmoothScroll() {
  document.querySelectorAll('a[href^="#"]').forEach(function(anchor) {
    anchor.addEventListener('click', function(e) {
      var targetId = this.getAttribute('href').slice(1);
      if (!targetId) return;
      var target = document.getElementById(targetId);
      if (!target) return;
      e.preventDefault();
      var navH = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--nav-h')) || 72;
      var top  = target.getBoundingClientRect().top + window.scrollY - navH - 16;
      window.scrollTo({ top: top, behavior: 'smooth' });
      // Update focus to target for accessibility
      target.setAttribute('tabindex', '-1');
      target.focus({ preventScroll: true });
      target.addEventListener('blur', function() { target.removeAttribute('tabindex'); }, { once: true });
    });
  });
})();

/* ─── 6. PORTFOLIO CARD — arrow nudge enhancement ─────────────────── */
(function initCardArrows() {
  // The CSS handles the translateX transform; this JS adds an extra
  // aria-label update for screen readers when hovering.
  document.querySelectorAll('.portfolio-card').forEach(function(card) {
    var link = card.querySelector('.card-title-link');
    if (link) {
      var origLabel = link.getAttribute('aria-label') || '';
      card.addEventListener('mouseenter', function() {
        link.setAttribute('data-hovered', 'true');
      });
      card.addEventListener('mouseleave', function() {
        link.removeAttribute('data-hovered');
      });
    }
  });
})();

/* ─── 7. MARQUEE PAUSE ON FOCUS ───────────────────────────────────── */
(function initMarqueeFocus() {
  var strip = document.querySelector('.marquee-strip');
  var track = document.querySelector('.marquee-track');
  if (!strip || !track) return;

  strip.addEventListener('focusin', function() {
    track.style.animationPlayState = 'paused';
  });
  strip.addEventListener('focusout', function() {
    track.style.animationPlayState = 'running';
  });
})();

/* ─── 8. NAV ACTIVE STATE (highlight current section) ─────────────── */
(function initNavHighlight() {
  var sections = document.querySelectorAll('section[id], footer[id]');
  var navLinks = document.querySelectorAll('.nav-link, .drawer-link');
  if (!sections.length || !navLinks.length) return;

  if (!('IntersectionObserver' in window)) return;

  var sectionMap = {};
  sections.forEach(function(s) { sectionMap[s.id] = s; });

  var obs = new IntersectionObserver(function(entries) {
    entries.forEach(function(entry) {
      if (!entry.isIntersecting) return;
      var id = entry.target.id;
      navLinks.forEach(function(link) {
        var href = link.getAttribute('href');
        if (href === '#' + id) {
          link.setAttribute('aria-current', 'true');
        } else {
          link.removeAttribute('aria-current');
        }
      });
    });
  }, { threshold: 0.4 });

  sections.forEach(function(s) { obs.observe(s); });
})();

/* ─── 9. CMS CONTENT HYDRATION (content.json) ──────────────────────── */
(function initCMSContent() {
  function setMultilineText(el, text) {
    if (!el || typeof text !== 'string') return;
    el.textContent = '';
    var parts = text.split('\n');
    parts.forEach(function(part, idx) {
      el.appendChild(document.createTextNode(part));
      if (idx < parts.length - 1) el.appendChild(document.createElement('br'));
    });
  }

  function updateLinkHrefAndLabel(links, url, textWithArrow) {
    links.forEach(function(a) {
      if (url) a.href = url;
      if (textWithArrow) a.textContent = textWithArrow;
    });
  }

  function setImgWithCmsFallback(imgEl, src) {
    if (!imgEl || !src) return;
    var cleanSrc = src.replace(/^\/+/, '');
    if (imgEl.getAttribute('src') === cleanSrc) return;
    delete imgEl.dataset.cmsFallback;
    imgEl.onerror = function() {
      if (!imgEl.dataset.cmsFallback) {
        imgEl.dataset.cmsFallback = '1';
        imgEl.src = '/api/blob?path=' + encodeURIComponent(cleanSrc);
      }
    };
    imgEl.src = cleanSrc;
  }

  fetch('/api/auth?action=content&_t=' + Date.now())
    .then(function(res) {
      if (res.ok) return res.json();
      return fetch('./content.json?_t=' + Date.now()).then(function(fallbackRes) {
        if (!fallbackRes.ok) throw new Error('CMS file not found');
        return fallbackRes.json();
      });
    })
    .catch(function() {
      return fetch('./content.json?_t=' + Date.now()).then(function(fallbackRes) {
        if (!fallbackRes.ok) throw new Error('CMS file not found');
        return fallbackRes.json();
      });
    })
    .then(function(data) {
      if (!data) return;

      // Hero & Shared Portraits
      if (data.hero) {
        var h1 = document.getElementById('hero-headline');
        if (h1 && data.hero.headline) h1.textContent = data.hero.headline;

        var mobH1 = document.querySelector('.hero-name-mobile');
        if (mobH1 && data.hero.headline) mobH1.textContent = data.hero.headline;

        var footerMobName = document.querySelector('.footer-mobile-name');
        if (footerMobName && data.hero.headline) footerMobName.textContent = data.hero.headline;

        var footerDisplayName = document.querySelector('.footer-display-name');
        if (footerDisplayName && data.hero.headline) {
          setMultilineText(footerDisplayName, data.hero.headline.trim().split(/\s+/).join('\n'));
        }

        var captionName = document.querySelector('.about-portrait-caption .caption-name');
        if (captionName && data.hero.headline) captionName.textContent = data.hero.headline;

        var tagline = document.querySelector('.hero-tagline');
        if (tagline && data.hero.headline_sub) tagline.textContent = data.hero.headline_sub;

        var bio = document.querySelector('.hero-bio');
        if (bio && data.hero.bio) bio.textContent = data.hero.bio;

        var phil = document.querySelector('.hero-philosophy em');
        if (phil && data.hero.philosophy) {
          phil.textContent = '"' + data.hero.philosophy.replace(/^"|"$/g, '') + '"';
        }

        var ctaPri = document.querySelector('.hero-cta-row .cta-primary');
        if (ctaPri && data.hero.cta_primary_text) {
          ctaPri.textContent = data.hero.cta_primary_text + ' →';
        }

        var ctaGhost = document.querySelector('.hero-cta-row .cta-ghost');
        if (ctaGhost && data.hero.cta_secondary_text) {
          ctaGhost.textContent = data.hero.cta_secondary_text;
        }

        if (data.hero.portrait_image && data.hero.portrait_image.trim()) {
          var heroSrc = data.hero.portrait_image.trim();
          var heroMobAvatar = document.querySelector('.hero-mobile-avatar .avatar-circle-img');
          setImgWithCmsFallback(heroMobAvatar, heroSrc);

          var heroFrameImg = document.querySelector('.portrait-frame .portrait-img');
          setImgWithCmsFallback(heroFrameImg, heroSrc);
        }
      }

      // Nav and social URLs
      if (data.nav) {
        if (data.nav.instagram_url) {
          document.querySelectorAll('a[href*="instagram.com"]').forEach(function(a) {
            if (!a.closest('.portfolio-card') && !a.closest('.testimonial-slide') && !a.closest('.vertical-card')) {
              a.href = data.nav.instagram_url;
            }
          });
        }
        if (data.nav.tiktok_url) {
          document.querySelectorAll('a[href*="tiktok.com"]').forEach(function(a) {
            if (!a.closest('.vertical-card')) {
              a.href = data.nav.tiktok_url;
            }
          });
        }
        if (data.nav.facebook_url) {
          document.querySelectorAll('a[href*="facebook.com"]').forEach(function(a) {
            a.href = data.nav.facebook_url;
          });
        }
      }

      // Selected Work cards & Carousels
      if (Array.isArray(data.portfolio) && data.portfolio.length) {
        var cards = document.querySelectorAll('.portfolio-card');
        data.portfolio.forEach(function(item, idx) {
          var card = cards[idx];
          if (!card) return;

          var catTag = card.querySelector('.card-category-tag');
          if (catTag && item.category) catTag.textContent = item.category;

          var loc = card.querySelector('.card-location');
          if (loc && item.location) loc.textContent = item.location;

          var titleLink = card.querySelector('.card-title-link');
          if (titleLink) {
            if (item.url) titleLink.href = item.url;
            if (item.title) {
              titleLink.textContent = item.title + ' ';
              var arrowSpan = document.createElement('span');
              arrowSpan.className = 'title-arrow';
              arrowSpan.setAttribute('aria-hidden', 'true');
              arrowSpan.textContent = '→';
              titleLink.appendChild(arrowSpan);
            }
          }

          var desc = card.querySelector('.card-desc');
          if (desc && item.description) desc.textContent = item.description;

          var skillTag = card.querySelector('.card-skill-tag');
          if (skillTag && item.skill) {
            skillTag.textContent = (item.skill.indexOf('Skill:') === 0 ? '' : 'Skill: ') + item.skill;
          }

          // Update carousel slides if images array is provided
          var carousel = card.querySelector('.card-carousel');
          if (carousel && Array.isArray(item.images) && item.images.length) {
            var track = carousel.querySelector('.carousel-track');
            var currentImgs = Array.prototype.map.call(
              carousel.querySelectorAll('.carousel-img'),
              function(imgEl) { return imgEl.getAttribute('src'); }
            );
            var changed =
              currentImgs.length !== item.images.length ||
              item.images.some(function(src, i) { return currentImgs[i] !== src; });

            if (changed && track) {
              track.textContent = '';
              item.images.forEach(function(imgSrc, sIdx) {
                var slide = document.createElement('div');
                slide.className = 'carousel-slide' + (sIdx === 0 ? ' is-active' : '');

                var link = document.createElement('a');
                link.href = item.url || '#work';
                link.target = '_blank';
                link.rel = 'noopener noreferrer';
                link.className = 'carousel-slide-link';
                link.setAttribute(
                  'aria-label',
                  'View ' + (item.title || 'Collection') + ' photo ' + (sIdx + 1) + ' on Instagram'
                );

                var imgEl = document.createElement('img');
                setImgWithCmsFallback(imgEl, imgSrc);
                imgEl.alt = (item.title || 'Portfolio') + ' photo ' + (sIdx + 1);
                imgEl.className = 'carousel-img';
                imgEl.loading = sIdx === 0 ? 'eager' : 'lazy';

                link.appendChild(imgEl);
                slide.appendChild(link);
                track.appendChild(slide);
              });

              var totalSpan = carousel.querySelector('.carousel-total');
              var idxSpan = carousel.querySelector('.carousel-idx');
              if (totalSpan) totalSpan.textContent = String(item.images.length);
              if (idxSpan) idxSpan.textContent = '1';

              if (typeof window.setupOATCarousel === 'function') {
                window.setupOATCarousel(carousel);
              }
            } else if (item.url) {
              carousel.querySelectorAll('.carousel-slide-link').forEach(function(a) {
                a.href = item.url;
              });
            }
          }
        });
      }

      // Verticals / Pillars
      if (Array.isArray(data.verticals) && data.verticals.length) {
        var vCards = document.querySelectorAll('.vertical-card');
        data.verticals.forEach(function(v, idx) {
          var card = vCards[idx];
          if (!card) return;
          var num = card.querySelector('.vertical-num');
          if (num && v.num) num.textContent = v.num;
          var title = card.querySelector('.vertical-title');
          if (title && v.title) title.textContent = v.title;
          var desc = card.querySelector('.vertical-desc');
          if (desc && v.description) desc.textContent = v.description;
          var link = card.querySelector('.vertical-link');
          if (link) {
            if (v.link_url) link.href = v.link_url;
            if (v.link_text) {
              link.textContent = v.link_text + ' ';
              var sp = document.createElement('span');
              sp.setAttribute('aria-hidden', 'true');
              sp.textContent = '→';
              link.appendChild(sp);
            }
          }
        });
      }

      // Testimonials (supports adding/removing testimonials dynamically)
      if (Array.isArray(data.testimonials) && data.testimonials.length) {
        var tTrack = document.getElementById('testimonialsTrack');
        var tDots = document.querySelector('.t-dots');
        if (tTrack && tDots) {
          var totalT = data.testimonials.length;
          tTrack.textContent = '';
          tDots.textContent = '';

          data.testimonials.forEach(function(t, idx) {
            var slide = document.createElement('div');
            slide.className = 'testimonial-slide' + (idx === 0 ? ' is-active' : '');
            slide.setAttribute('role', 'group');
            slide.setAttribute('aria-label', 'Testimonial ' + (idx + 1) + ' of ' + totalT);
            if (idx !== 0) slide.setAttribute('aria-hidden', 'true');

            var bq = document.createElement('blockquote');
            bq.className = 'testimonial-quote';

            var p = document.createElement('p');
            var em = document.createElement('em');
            em.textContent = '"' + String(t.quote || '').replace(/^"|"$/g, '') + '"';
            p.appendChild(em);
            bq.appendChild(p);

            var foot = document.createElement('footer');
            foot.className = 'testimonial-footer';

            var strong = document.createElement('strong');
            strong.className = 'testimonial-name';
            strong.textContent = t.name || '';
            foot.appendChild(strong);

            var ctx = document.createElement('span');
            ctx.className = 'testimonial-context';
            ctx.textContent = t.context || '';
            foot.appendChild(ctx);

            if (t.gallery_url) {
              var gLink = document.createElement('a');
              gLink.href = t.gallery_url;
              gLink.target = '_blank';
              gLink.rel = 'noopener noreferrer';
              gLink.className = 'testimonial-gallery-link';
              gLink.textContent = 'View gallery →';
              foot.appendChild(gLink);
            }

            bq.appendChild(foot);
            slide.appendChild(bq);
            tTrack.appendChild(slide);

            var dot = document.createElement('button');
            dot.className = 't-dot' + (idx === 0 ? ' t-dot--active' : '');
            dot.setAttribute('data-index', String(idx));
            dot.setAttribute('role', 'listitem');
            dot.setAttribute('aria-label', 'Testimonial ' + (idx + 1));
            dot.setAttribute('aria-pressed', idx === 0 ? 'true' : 'false');
            tDots.appendChild(dot);
          });

          if (typeof initTestimonials === 'function') {
            initTestimonials();
          }
        }
      }

      // About
      if (data.about) {
        var aboutSrc = (data.about.portrait_image || (data.hero && data.hero.portrait_image) || '').trim();
        if (aboutSrc) {
          var aboutDeskImg = document.querySelector('.about-portrait-img');
          setImgWithCmsFallback(aboutDeskImg, aboutSrc);
          var aboutMobImg = document.querySelector('.about-mobile-avatar .avatar-circle-img');
          setImgWithCmsFallback(aboutMobImg, aboutSrc);
        }

        var aboutBio = document.querySelector('.about-bio');
        if (aboutBio && data.about.bio) {
          aboutBio.textContent = '';
          var bioStr = data.about.bio;
          var handleToken = '@oat_graphy';
          var parts = bioStr.split(handleToken);
          parts.forEach(function(part, i) {
            aboutBio.appendChild(document.createTextNode(part));
            if (i < parts.length - 1) {
              var st = document.createElement('strong');
              st.textContent = handleToken;
              aboutBio.appendChild(st);
            }
          });
        }

        if (Array.isArray(data.about.tags) && data.about.tags.length) {
          var tagsContainer = document.querySelector('.about-tags');
          if (tagsContainer) {
            tagsContainer.textContent = '';
            data.about.tags.forEach(function(tag) {
              var span = document.createElement('span');
              span.className = 'about-tag';
              span.textContent = tag;
              tagsContainer.appendChild(span);
            });
          }
        }
      }

      // Contact & Footer
      if (data.contact) {
        if (data.contact.portrait_image && data.contact.portrait_image.trim()) {
          var cSrc = data.contact.portrait_image.trim();
          var footerDeskImg = document.querySelector('.footer-portrait-img');
          setImgWithCmsFallback(footerDeskImg, cSrc);
          var footerMobImg = document.querySelector('.footer-mobile-avatar .avatar-circle-img');
          setImgWithCmsFallback(footerMobImg, cSrc);
        }

        var footerBooking = document.querySelector('.footer-booking-row .cta-primary');
        if (footerBooking) {
          if (data.contact.booking_cta) footerBooking.textContent = data.contact.booking_cta + ' →';
          if (data.contact.instagram_url) footerBooking.href = data.contact.instagram_url;
        }

        var footerSub = document.querySelector('.footer-sub');
        if (footerSub && data.contact.footer_sub) {
          setMultilineText(footerSub, data.contact.footer_sub);
        }

        var markets = document.querySelector('.footer-locations p');
        if (markets && data.contact.primary_markets) {
          markets.textContent = data.contact.primary_markets;
        }

        // Sync handle text & URLs in About and Footer Contact List
        if (data.contact.instagram_handle || data.contact.instagram_url) {
          var igHandle = data.contact.instagram_handle || '@oat_graphy';
          var igUrl = data.contact.instagram_url || (data.nav && data.nav.instagram_url);
          updateLinkHrefAndLabel(
            document.querySelectorAll('.about-social-stack a[href*="instagram.com"]'),
            igUrl,
            igHandle + ' on Instagram ↗'
          );
          updateLinkHrefAndLabel(
            document.querySelectorAll('.footer-contact-list li:nth-child(1) a'),
            igUrl,
            igHandle + ' ↗'
          );
          if (igUrl) {
            document.querySelectorAll('.footer-contact-list li:nth-child(4) a').forEach(function(a) {
              a.href = igUrl;
            });
          }
        }

        if (data.contact.tiktok_handle || data.contact.tiktok_url) {
          var ttHandle = data.contact.tiktok_handle || '@theoatgrapher';
          var ttUrl = data.contact.tiktok_url || (data.nav && data.nav.tiktok_url);
          updateLinkHrefAndLabel(
            document.querySelectorAll('.about-social-stack a[href*="tiktok.com"]'),
            ttUrl,
            ttHandle + ' on TikTok ↗'
          );
          updateLinkHrefAndLabel(
            document.querySelectorAll('.footer-contact-list li:nth-child(2) a'),
            ttUrl,
            ttHandle + ' ↗'
          );
          if (ttUrl) {
            document.querySelectorAll('.footer-social-links a[href*="tiktok.com"]').forEach(function(a) {
              a.href = ttUrl;
            });
          }
        }

        if (data.contact.facebook_name || data.contact.facebook_url) {
          var fbName = data.contact.facebook_name || 'Olasupo Abigael Tomilola';
          var fbUrl = data.contact.facebook_url || (data.nav && data.nav.facebook_url);
          updateLinkHrefAndLabel(
            document.querySelectorAll('.footer-contact-list li:nth-child(3) a'),
            fbUrl,
            fbName + ' ↗'
          );
          if (fbUrl) {
            document.querySelectorAll('.footer-social-links a[href*="facebook.com"]').forEach(function(a) {
              a.href = fbUrl;
            });
          }
        }
      }
    })
    .catch(function(err) {
      // Graceful degradation: keeps original static HTML pristine
      console.info('Static content rendered (CMS offline or defaults preserved):', err.message);
    });
})();

/* ─── 10. INTERACTIVE PHOTO CAROUSELS (Selected Work) ───────────────── */
(function initCardCarousels() {
  var carouselControllers = new WeakMap();

  function setupCarousel(carousel) {
    if (!carousel) return;
    var existingCtrl = carouselControllers.get(carousel);
    if (existingCtrl) existingCtrl.abort();

    var ctrl = new AbortController();
    var signal = ctrl.signal;
    carouselControllers.set(carousel, ctrl);

    var slides = carousel.querySelectorAll('.carousel-slide');
    var total = slides.length;
    var prevBtn = carousel.querySelector('.carousel-prev');
    var nextBtn = carousel.querySelector('.carousel-next');
    var idxSpan = carousel.querySelector('.carousel-idx');
    var dotsContainer = carousel.querySelector('.carousel-dots');
    var current = 0;

    if (prevBtn) prevBtn.style.display = total <= 1 ? 'none' : '';
    if (nextBtn) nextBtn.style.display = total <= 1 ? 'none' : '';
    if (dotsContainer) dotsContainer.style.display = total <= 1 ? 'none' : '';
    if (total <= 1) return;

    var numDots = Math.min(total, 7);
    if (dotsContainer) {
      dotsContainer.textContent = '';
      for (var d = 0; d < numDots; d++) {
        var dot = document.createElement('span');
        dot.className = 'carousel-dot' + (d === 0 ? ' is-active' : '');
        dotsContainer.appendChild(dot);
      }
    }
    var dots = dotsContainer ? dotsContainer.querySelectorAll('.carousel-dot') : [];

    function updateSlide(newIdx) {
      if (!slides[current]) return;
      slides[current].classList.remove('is-active');
      current = (newIdx + total) % total;
      slides[current].classList.add('is-active');

      var img = slides[current].querySelector('img');
      if (img && img.getAttribute('loading') === 'lazy') {
        img.setAttribute('loading', 'eager');
      }

      if (idxSpan) {
        idxSpan.textContent = String(current + 1);
      }

      if (dots.length) {
        dots.forEach(function(dot) { dot.classList.remove('is-active'); });
        var activeDotIdx = Math.round((current / (total - 1)) * (dots.length - 1));
        if (dots[activeDotIdx]) {
          dots[activeDotIdx].classList.add('is-active');
        }
      }
    }

    if (prevBtn) {
      prevBtn.addEventListener('click', function(e) {
        e.preventDefault();
        e.stopPropagation();
        updateSlide(current - 1);
      }, { signal: signal });
    }

    if (nextBtn) {
      nextBtn.addEventListener('click', function(e) {
        e.preventDefault();
        e.stopPropagation();
        updateSlide(current + 1);
      }, { signal: signal });
    }

    var touchStartX = 0;
    var touchEndX = 0;
    carousel.addEventListener('touchstart', function(e) {
      touchStartX = e.changedTouches[0].screenX;
    }, { passive: true, signal: signal });

    carousel.addEventListener('touchend', function(e) {
      touchEndX = e.changedTouches[0].screenX;
      var diff = touchStartX - touchEndX;
      if (Math.abs(diff) > 35) {
        if (diff > 0) {
          updateSlide(current + 1);
        } else {
          updateSlide(current - 1);
        }
      }
    }, { passive: true, signal: signal });

    carousel.addEventListener('keydown', function(e) {
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        updateSlide(current + 1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        updateSlide(current - 1);
      }
    }, { signal: signal });
  }

  window.setupOATCarousel = setupCarousel;
  document.querySelectorAll('.card-carousel').forEach(setupCarousel);
})();
