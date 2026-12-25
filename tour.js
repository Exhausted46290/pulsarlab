/* ─────────────────────────────────────────────
   PulsarLab — tour.js
   Cinematic auto-guided tour of the website.
   Letterbox bars · Chapter titles · Typewriter subtitles · Scroll animation
───────────────────────────────────────────── */

const TOUR_STOPS = [
  {
    id: '#hero',
    chapter: '00',
    title: 'LISTENING TO THE UNIVERSE',
    sub: 'A new era of gravitational wave astronomy — told through the heartbeat of dying stars.',
    dur: 5000
  },
  {
    id: '#about',
    chapter: '01',
    title: 'THE RESEARCHER',
    sub: 'Armaan Aul — following the pulse of the cosmos with 67 celestial clocks.',
    dur: 4000
  },
  {
    id: '#pulsars',
    chapter: '02',
    title: 'WHAT IS A PULSAR?',
    sub: "Denser than an atomic nucleus. Spinning 700 times per second. Nature's most perfect clock.",
    dur: 5000
  },
  {
    id: '#research',
    chapter: '03',
    title: 'THE SCIENCE',
    sub: '15 years of data. 67 pulsars. A signal encoded in the fabric of spacetime itself.',
    dur: 5000
  },
  {
    id: '#data',
    chapter: '04',
    title: 'THE DATA',
    sub: 'Each waveform — a portrait of a neutron star two thousand light-years away. Press play. Listen.',
    dur: 5500
  },
  {
    id: '#game',
    chapter: '05',
    title: 'THE CHALLENGE',
    sub: 'Every pulsar has a voice. Can you tell them apart?',
    dur: 4500
  },
  {
    id: '#contribute',
    chapter: '06',
    title: 'THE UNIVERSE NEEDS YOU',
    sub: 'The search for gravitational waves is a mission for all of humanity. Your turn.',
    dur: 4500
  }
];

/* ─── Build tour overlay DOM ─── */
function buildTourOverlay() {
  const overlay = document.createElement('div');
  overlay.id = 'tour-overlay';
  overlay.innerHTML = `
    <div class="tour-vignette"></div>

    <div class="tour-bar tour-top" id="tourTop">
      <div class="tour-left">
        <span class="tour-chapter-label" id="tourChapterLabel">CHAPTER</span>
        <span class="tour-chapter-num" id="tourChapterNum">00</span>
      </div>
      <div class="tour-center">
        <div class="tour-title-wrap" id="tourTitleWrap"></div>
      </div>
      <div class="tour-right">
        <button class="tour-skip-btn" id="tourSkipBtn">
          <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          SKIP
        </button>
      </div>
    </div>

    <div class="tour-bar tour-bottom" id="tourBottom">
      <div class="tour-sub-wrap">
        <span class="tour-cursor">▍</span>
        <span class="tour-sub-text" id="tourSubText"></span>
      </div>
      <div class="tour-dots" id="tourDots">
        ${TOUR_STOPS.map((_, i) => `<span class="tour-dot" data-i="${i}"></span>`).join('')}
      </div>
    </div>

    <div class="tour-scanline"></div>
  `;
  document.body.appendChild(overlay);
  return overlay;
}

/* ─── Smooth scroll via GSAP proxy ─── */
function smoothScrollTo(targetY, duration = 1.8) {
  return new Promise(resolve => {
    const proxy = { y: window.scrollY };
    gsap.to(proxy, {
      y: targetY,
      duration,
      ease: 'power3.inOut',
      onUpdate() { window.scrollTo(0, proxy.y); },
      onComplete: resolve
    });
  });
}

/* ─── Typewriter effect ─── */
function typewrite(el, text, speed = 28) {
  return new Promise(resolve => {
    el.textContent = '';
    let i = 0;
    const interval = setInterval(() => {
      el.textContent += text[i];
      i++;
      if (i >= text.length) { clearInterval(interval); resolve(); }
    }, speed);
  });
}

/* ─── Split title into animated spans ─── */
function animateTitle(wrapEl, text) {
  wrapEl.innerHTML = text.split('').map(c =>
    `<span class="tc" style="display:inline-block">${c === ' ' ? '&nbsp;' : c}</span>`
  ).join('');
  return gsap.fromTo(wrapEl.querySelectorAll('.tc'),
    { opacity: 0, y: 30, filter: 'blur(6px)' },
    { opacity: 1, y: 0, filter: 'blur(0px)', duration: 0.55, stagger: 0.028, ease: 'power3.out' }
  ).then();
}

/* ─── Main tour class ─── */
class Tour {
  constructor() {
    this.overlay   = buildTourOverlay();
    this.current   = 0;
    this.active    = false;
    this.ticker    = null;
    this.skipBtn   = document.getElementById('tourSkipBtn');
    this.topBar    = document.getElementById('tourTop');
    this.botBar    = document.getElementById('tourBottom');
    this.titleWrap = document.getElementById('tourTitleWrap');
    this.subText   = document.getElementById('tourSubText');
    this.chNum     = document.getElementById('tourChapterNum');
    this.dots      = document.querySelectorAll('.tour-dot');
    this.skipBtn.addEventListener('click', () => this.end(true));
  }

  async start() {
    if (this.active) return;
    this.active  = true;
    this.current = 0;

    // Slide bars in from edges
    gsap.set(this.overlay, { display: 'block' });
    gsap.set(this.topBar,  { y: -90 });
    gsap.set(this.botBar,  { y:  80 });
    await gsap.to([this.topBar, this.botBar], {
      y: 0, duration: 0.9, ease: 'power3.out', stagger: 0.1
    }).then();

    await this.runStop();
  }

  async runStop() {
    if (!this.active || this.current >= TOUR_STOPS.length) {
      await this.end(false);
      return;
    }
    const stop = TOUR_STOPS[this.current];

    // Update dots
    this.dots.forEach((d, i) => {
      d.classList.toggle('active', i === this.current);
      d.classList.toggle('done',   i < this.current);
    });

    // Scroll to section
    const el = document.querySelector(stop.id);
    const targetY = el.getBoundingClientRect().top + window.scrollY;
    await smoothScrollTo(targetY, 1.6);

    // Slight cinematic pause after arriving
    await delay(300);

    // Chapter number
    gsap.fromTo(this.chNum,
      { opacity: 0, x: -15 },
      { opacity: 1, x: 0, duration: 0.4, ease: 'power2.out' }
    );
    this.chNum.textContent = stop.chapter;

    // Title letter-by-letter
    this.titleWrap.innerHTML = '';
    await animateTitle(this.titleWrap, stop.title);

    // Subtitle typewriter
    await delay(200);
    this.subText.textContent = '';
    typewrite(this.subText, stop.sub, 22);

    // Wait at stop (minus scroll + animation time)
    await delay(stop.dur);

    // Fade out text
    await Promise.all([
      gsap.to(this.titleWrap, { opacity: 0, y: -12, duration: 0.45, ease: 'power2.in' }).then(),
      gsap.to(this.subText,   { opacity: 0,         duration: 0.35 }).then()
    ]);
    gsap.set([this.titleWrap, this.subText], { opacity: 1, y: 0 });

    this.current++;
    await this.runStop();
  }

  async end(skipped) {
    this.active = false;

    // Slide bars out
    await gsap.to([this.topBar, this.botBar], {
      y: (i) => i === 0 ? -90 : 80,
      duration: 0.7, ease: 'power3.in', stagger: 0.05
    }).then();

    gsap.set(this.overlay, { display: 'none' });

    // Scroll back to top if skipped mid-way, else stay at contribute
    if (skipped) {
      await smoothScrollTo(0, 1.2);
    }
  }
}

/* ─── Helper ─── */
function delay(ms) { return new Promise(r => setTimeout(r, ms)); }

/* ─── Wire up the tour button ─── */
let tourInstance = null;

function initTour() {
  const btn = document.createElement('button');
  btn.className = 'tour-launch-btn';
  btn.id = 'tourLaunchBtn';
  btn.innerHTML = `
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
      <polygon points="5,3 19,12 5,21"/>
    </svg>
    Watch Tour
  `;
  btn.addEventListener('click', () => {
    if (!tourInstance) tourInstance = new Tour();
    tourInstance.start();
  });

  // Insert after the CTA button in the hero
  const cta = document.querySelector('.cta-btn');
  if (cta) {
    const wrap = document.createElement('div');
    wrap.className = 'hero-btn-row';
    cta.parentNode.insertBefore(wrap, cta);
    wrap.appendChild(cta);
    wrap.appendChild(btn);
  }
}

// Wait for DOM + GSAP
window.addEventListener('load', () => { setTimeout(initTour, 100); });
