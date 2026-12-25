/* ─────────────────────────────────────────────
   PulsarLab — app.js  (cinematic edition)
───────────────────────────────────────────── */

const PULSARS = [
  { rank:1,  name:"J1713+0747", nick:"The Gold Standard",
    image:"images/01_J1713+0747_residuals.png", audio:"audio/J1713+0747.wav", rms:"~360 ns",  span:"15.5 yr",
    desc:"J1713+0747 is one of the most precisely timed millisecond pulsars known. With arrival-time uncertainties of about 100 nanoseconds and roughly 1,500 epoch-averaged measurements spanning 15.5 years, it is a primary anchor of NANOGrav's gravitational wave search and one of the reference clocks of the entire array." },
  { rank:2,  name:"J1909-3744", nick:"The Atomic Clock",
    image:"images/02_J1909-3744_residuals.png", audio:"audio/J1909-3744.wav", rms:"~360 ns",  span:"15.5 yr",
    desc:"J1909-3744 orbits a white dwarf every 1.5 days in an almost perfectly circular orbit that we see nearly edge-on, which lets astronomers weigh both stars through the Shapiro delay. It has some of the cleanest timing in the southern sky: arrival-time uncertainties below 100 nanoseconds make it a crucial anchor for every major PTA collaboration worldwide." },
  { rank:3,  name:"J0030+0451", nick:"The Nearby Neighbor",
    image:"images/03_J0030+0451_residuals.png", audio:"audio/J0030+0451.wav", rms:"~1.3 μs", span:"15.5 yr",
    desc:"At roughly 1,100 light-years (about 330 parsecs), J0030+0451 is one of the closest millisecond pulsars. NASA's NICER X-ray mission mapped its hot spots, providing independent neutron-star physics constraints. The residual scatter here reflects the interplay of intrinsic timing noise and interstellar dispersion." },
  { rank:4,  name:"J0613-0200", nick:"The Reliable Binary",
    image:"images/04_J0613-0200_residuals.png", audio:"audio/J0613-0200.wav", rms:"~920 ns", span:"15.0 yr",
    desc:"J0613-0200 orbits a white dwarf companion with a 1.2-day period. Despite the orbital complexity, it delivers excellent precision at a 3-millisecond spin period. Annual trends in its residuals arise from Earth's motion through the interstellar medium — a well-understood systematic that can be precisely modeled away." },
  { rank:5,  name:"J1012+5307", nick:"The Binary Benchmark",
    image:"images/05_J1012+5307_residuals.png", audio:"audio/J1012+5307.wav", rms:"~1.8 μs", span:"15.5 yr",
    desc:"J1012+5307 is a millisecond pulsar in a low-eccentricity binary with a white dwarf. Its orbital parameters are measured to extraordinary precision, enabling sensitive tests of post-Newtonian gravity and providing important angular sky coverage in the gravitational wave array." },
  { rank:6,  name:"J1643-1224", nick:"The Noisy Drifter",
    image:"images/06_J1643-1224_residuals.png", audio:"audio/J1643-1224.wav", rms:"~2.3 μs", span:"15.7 yr",
    desc:"J1643-1224 shows pronounced low-frequency residual structure, likely driven by variations in interstellar electron density — so-called chromatic noise. This slow drift is exactly what high-pass filtering targets: by removing these long-period trends we can recover the timing precision needed for gravitational wave detection." },
  { rank:7,  name:"J0636+5128", nick:"The Speed Demon",
    image:"images/07_J0636+5128_residuals.png", audio:"audio/J0636+5128.wav", rms:"~1.7 μs", span:"6.3 yr",
    desc:"J0636+5128 holds a remarkable record: a ~96-minute orbit around a very low-mass companion, one of the shortest known for any binary millisecond pulsar. It completes a full orbit faster than most movies run. Timed only since 2014, it has a shorter baseline than the other pulsars here." },
  { rank:8,  name:"J2317+1439", nick:"The Long Listener",
    image:"images/08_J2317+1439_residuals.png", audio:"audio/J2317+1439.wav", rms:"~830 ns", span:"15.6 yr",
    desc:"J2317+1439 has been timed for over two decades across multiple PTA collaborations. The long baseline makes it especially sensitive to the lowest-frequency gravitational wave signals — those produced by the most massive supermassive black hole binary systems in the observable universe." },
  { rank:9,  name:"J1600-3053", nick:"The Southern Anchor",
    image:"images/09_J1600-3053_residuals.png", audio:"audio/J1600-3053.wav", rms:"~610 ns", span:"12.5 yr",
    desc:"J1600-3053 is a binary millisecond pulsar in the southern sky, providing crucial angular coverage for the gravitational wave background's sky-position signature. Its moderately clean residuals and long baseline place it firmly in the top ten of NANOGrav's quality-ranked array." },
  { rank:10, name:"B1855+09", nick:"The Pioneer",
    image:"images/10_B1855+09_residuals.png",   audio:"audio/B1855+09.wav",   rms:"~1.4 μs", span:"15.6 yr",
    desc:"B1855+09 was among the first millisecond pulsars discovered with a white dwarf companion (1986), and one of the original pulsars used in early PTA experiments. Over three decades of timing data make it irreplaceable for long-baseline gravitational wave sensitivity. Though newer pulsars surpass it in raw precision, its historical baseline is unmatched." }
];

/* ── Scroll progress bar ── */
const progressBar = document.createElement('div');
progressBar.id = 'progress-bar';
document.body.prepend(progressBar);
window.addEventListener('scroll', () => {
  const pct = (window.scrollY / (document.body.scrollHeight - window.innerHeight)) * 100;
  progressBar.style.width = pct + '%';
}, { passive: true });

/* ── Vignette overlay ── */
const vig = document.createElement('div');
vig.className = 'hero-vignette';
document.getElementById('hero').appendChild(vig);

/* ── Nav scroll state ── */
const navbar = document.getElementById('navbar');
window.addEventListener('scroll', () => { navbar.classList.toggle('scrolled', window.scrollY > 50); }, { passive: true });

/* ── Nav mobile toggle ── */
const navToggle = document.getElementById('navToggle');
const navLinks  = document.getElementById('navLinks');
navToggle.addEventListener('click', () => navLinks.classList.toggle('open'));
navLinks.querySelectorAll('a').forEach(a => a.addEventListener('click', () => navLinks.classList.remove('open')));

/* ─────────────────────────────────────────────
   CINEMATIC CANVAS  — stars + nebulae + shooting stars
───────────────────────────────────────────── */
(function initCanvas() {
  const canvas = document.getElementById('starfield');
  const ctx    = canvas.getContext('2d');
  let W, H, stars = [], shooting = [];
  const mouse = { x: 0, y: 0, tx: 0, ty: 0 };

  const STAR_COLORS = [
    [200, 220, 255],  // blue-white
    [255, 248, 230],  // warm white
    [255, 180, 100],  // orange giant
    [180, 200, 255],  // blue
    [255, 240, 200],  // yellow-white
  ];

  function resize() {
    W = canvas.width  = window.innerWidth;
    H = canvas.height = window.innerHeight;
  }

  function makeStars(n) {
    return Array.from({ length: n }, () => {
      const ci = Math.floor(Math.random() * STAR_COLORS.length);
      return {
        x: Math.random() * W,  y: Math.random() * H,
        r: Math.random() * 1.8 + 0.15,
        a: Math.random() * Math.PI * 2,
        sp: Math.random() * 0.4 + 0.04,
        layer: Math.floor(Math.random() * 3),
        ci,
        twinkle: 0.3 + Math.random() * 0.7
      };
    });
  }

  function spawnShootingStar() {
    if (shooting.length >= 2) return;
    const startX = Math.random() * W;
    const startY = Math.random() * H * 0.4;
    const angle  = (20 + Math.random() * 25) * (Math.PI / 180);
    const speed  = 9 + Math.random() * 7;
    shooting.push({
      x: startX, y: startY,
      dx: Math.cos(angle) * speed,
      dy: Math.sin(angle) * speed,
      life: 1, decay: 0.018 + Math.random() * 0.02,
      len: 60 + Math.random() * 60
    });
  }

  function drawNebulae() {
    // Orange nebula — lower right
    const g1 = ctx.createRadialGradient(W * 0.78, H * 0.8, 0, W * 0.78, H * 0.8, W * 0.5);
    g1.addColorStop(0, 'rgba(255, 80, 20, 0.09)');
    g1.addColorStop(0.35, 'rgba(200, 50, 0, 0.05)');
    g1.addColorStop(1, 'transparent');
    ctx.fillStyle = g1; ctx.fillRect(0, 0, W, H);

    // Blue nebula — upper left
    const g2 = ctx.createRadialGradient(W * 0.18, H * 0.22, 0, W * 0.18, H * 0.22, W * 0.44);
    g2.addColorStop(0, 'rgba(0, 80, 255, 0.07)');
    g2.addColorStop(0.45, 'rgba(0, 30, 120, 0.03)');
    g2.addColorStop(1, 'transparent');
    ctx.fillStyle = g2; ctx.fillRect(0, 0, W, H);

    // Faint amber ribbon — center
    const g3 = ctx.createRadialGradient(W * 0.5, H * 0.5, 0, W * 0.5, H * 0.5, W * 0.35);
    g3.addColorStop(0, 'rgba(255, 140, 40, 0.03)');
    g3.addColorStop(1, 'transparent');
    ctx.fillStyle = g3; ctx.fillRect(0, 0, W, H);
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);
    drawNebulae();

    // Smooth mouse parallax
    mouse.x += (mouse.tx - mouse.x) * 0.04;
    mouse.y += (mouse.ty - mouse.y) * 0.04;

    const parallax = [0.012, 0.035, 0.07];
    stars.forEach(s => {
      s.a += s.sp * 0.009;
      const bright = s.twinkle * (0.45 + 0.55 * (0.5 + 0.5 * Math.sin(s.a)));
      const [r, g, b] = STAR_COLORS[s.ci];
      const px = s.x + mouse.x * parallax[s.layer];
      const py = s.y + mouse.y * parallax[s.layer];
      ctx.beginPath();
      ctx.arc(px, py, s.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${r},${g},${b},${bright * (0.45 + 0.3 * s.layer)})`;
      ctx.fill();
    });

    // Shooting stars
    shooting = shooting.filter(s => s.life > 0);
    shooting.forEach(s => {
      const tail = { x: s.x - s.dx * s.len / (s.dx * s.dx + s.dy * s.dy) * s.len * 0.14,
                     y: s.y - s.dy * s.len / (s.dx * s.dx + s.dy * s.dy) * s.len * 0.14 };
      const grad = ctx.createLinearGradient(s.x, s.y, s.x - s.dx * 7, s.y - s.dy * 7);
      grad.addColorStop(0, `rgba(255, 220, 150, ${s.life})`);
      grad.addColorStop(1, 'transparent');
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(s.x - s.dx * 7, s.y - s.dy * 7);
      ctx.strokeStyle = grad;
      ctx.lineWidth = 1.5 * s.life;
      ctx.stroke();
      s.x += s.dx; s.y += s.dy; s.life -= s.decay;
    });

    if (Math.random() < 0.004) spawnShootingStar();
    requestAnimationFrame(draw);
  }

  window.addEventListener('mousemove', e => {
    mouse.tx = e.clientX - W / 2;
    mouse.ty = e.clientY - H / 2;
  });
  window.addEventListener('resize', () => { resize(); stars = makeStars(320); });
  resize();
  stars = makeStars(320);
  draw();
})();

/* ─────────────────────────────────────────────
   FILM GRAIN
───────────────────────────────────────────── */
(function addFilmGrain() {
  const gc = document.createElement('canvas');
  gc.width = gc.height = 220;
  const gx = gc.getContext('2d');
  for (let i = 0; i < 26000; i++) {
    const x = Math.random() * 220, y = Math.random() * 220;
    const v = Math.floor(Math.random() * 255);
    gx.fillStyle = `rgba(${v},${v},${v},${0.2 + Math.random() * 0.35})`;
    gx.fillRect(x, y, 1, 1);
  }
  const grain = document.createElement('div');
  grain.style.cssText = `position:fixed;inset:0;z-index:9000;pointer-events:none;opacity:0.038;background:url(${gc.toDataURL()});animation:gn 0.45s steps(4) infinite`;
  document.body.appendChild(grain);
  const s = document.createElement('style');
  s.textContent = `@keyframes gn{0%{background-position:0 0}25%{background-position:-55px -35px}50%{background-position:-110px 45px}75%{background-position:-165px -80px}100%{background-position:30px 90px}}`;
  document.head.appendChild(s);
})();

/* ─────────────────────────────────────────────
   GSAP CINEMATIC ANIMATIONS
───────────────────────────────────────────── */
gsap.registerPlugin(ScrollTrigger);

// Hero entrance — staggered from bottom
gsap.from('.hero-content > *', {
  opacity: 0, y: 60, duration: 1.1, ease: 'power3.out', stagger: 0.14, delay: 0.4
});

// Hero parallax on scroll
gsap.to('.hero-content', {
  y: -140,
  scrollTrigger: { trigger: '#hero', start: 'top top', end: 'bottom top', scrub: 1.5 }
});
gsap.to('#starfield', {
  y: 80,
  scrollTrigger: { trigger: '#hero', start: 'top top', end: 'bottom top', scrub: 2 }
});

function revealOnScroll(selector, options = {}) {
  document.querySelectorAll(selector).forEach((el, i) => {
    gsap.fromTo(el,
      { opacity: 0, y: options.y ?? 45, scale: options.scale ?? 1, filter: 'blur(4px)' },
      {
        opacity: 1, y: 0, scale: 1, filter: 'blur(0px)',
        duration: options.dur ?? 0.85, ease: 'power3.out',
        delay: (options.base ?? 0) + i * (options.stagger ?? 0.1),
        scrollTrigger: {
          trigger: el,
          start: options.start ?? 'top 88%',
          toggleActions: 'play none none none'
        }
      }
    );
  });
}

// Split section titles into characters for cinematic reveal
function animateTitles() {
  document.querySelectorAll('.section-title').forEach(el => {
    const text = el.textContent;
    // Letters animate one by one, but each word stays unbreakable so narrow
    // screens wrap between words, never inside them.
    el.innerHTML = text.trim().split(/\s+/).map(word =>
      `<span class="word" style="display:inline-block;white-space:nowrap">` +
      word.split('').map(c => `<span class="char" style="display:inline-block">${c}</span>`).join('') +
      `</span>`
    ).join(' ');
    gsap.fromTo(el.querySelectorAll('.char'),
      { opacity: 0, y: 18, rotationX: -60 },
      {
        opacity: 1, y: 0, rotationX: 0, duration: 0.5, ease: 'power2.out',
        stagger: 0.022,
        scrollTrigger: { trigger: el, start: 'top 85%', toggleActions: 'play none none none' }
      }
    );
  });
}

revealOnScroll('.exp-card',     { stagger: 0.09 });
revealOnScroll('.contrib-card', { stagger: 0.09 });
revealOnScroll('.pcard',        { stagger: 0.08 });
revealOnScroll('.about-grid',   { stagger: 0 });
revealOnScroll('.paper-card',   { stagger: 0 });
revealOnScroll('.data-explainer', { stagger: 0 });
revealOnScroll('.section-tag',  { y: 15, stagger: 0 });

// Counters for hero stats
function animateCount(el, target, suffix = '') {
  gsap.fromTo({ v: 0 }, { v: target }, {
    duration: 1.8, ease: 'power2.out', delay: 0.6,
    onUpdate() { el.innerHTML = Math.round(this.targets()[0].v) + suffix; }
  });
}
// Run after slight delay to ensure DOM ready
setTimeout(() => {
  const ns = document.querySelectorAll('.hstat-n');
  if (ns[0]) animateCount(ns[0], 67);
  if (ns[1]) animateCount(ns[1], 15);
}, 800);

/* ─────────────────────────────────────────────
   PULSAR GALLERY
───────────────────────────────────────────── */
function buildGallery() {
  const gallery = document.getElementById('pulsarGallery');
  if (!gallery) return;
  PULSARS.forEach(p => {
    const card = document.createElement('div');
    card.className = 'pcard';
    card.innerHTML = `
      <div class="pcard-header">
        <div>
          <div class="pcard-name">${p.name}</div>
          <div class="pcard-nick">${p.nick}</div>
        </div>
        <div class="pcard-stats">
          <span class="pcard-rank">#${p.rank}</span>
          <span class="pcard-stat">RMS ${p.rms}</span>
          <span class="pcard-stat">Span ${p.span}</span>
        </div>
      </div>
      <img src="${p.image}" alt="Timing residuals for ${p.name}" loading="lazy">
      <p class="pcard-desc">${p.desc}</p>
      <div class="audio-player" data-src="${p.audio}">
        <button class="ap-btn" aria-label="Play ${p.name}">▶</button>
        <div class="ap-track">
          <div class="ap-label">Residuals → Audio · ${p.name}</div>
          <div class="ap-bar-bg"><div class="ap-bar-fill"></div></div>
        </div>
        <span class="ap-time">0:00</span>
        <div class="ap-waves">${Array(5).fill('<div class="ap-wave-bar"></div>').join('')}</div>
      </div>
    `;
    gallery.appendChild(card);
  });

  initAudioPlayers();

  // Re-apply scroll reveals to dynamically added cards
  document.querySelectorAll('.pcard').forEach((el, i) => {
    gsap.fromTo(el,
      { opacity: 0, y: 50, filter: 'blur(5px)' },
      { opacity: 1, y: 0, filter: 'blur(0px)', duration: 0.9, ease: 'power3.out',
        scrollTrigger: { trigger: el, start: 'top 88%', toggleActions: 'play none none none' } }
    );
  });

  animateTitles();
}

/* ─────────────────────────────────────────────
   AUDIO PLAYERS
───────────────────────────────────────────── */
let currentAudio = null;
let currentPlayer = null;

function fmtTime(s) {
  return `${Math.floor(s / 60)}:${Math.floor(s % 60).toString().padStart(2, '0')}`;
}

function initAudioPlayers() {
  document.querySelectorAll('.audio-player').forEach(player => {
    const src   = player.dataset.src;
    const btn   = player.querySelector('.ap-btn');
    const fill  = player.querySelector('.ap-bar-fill');
    const time  = player.querySelector('.ap-time');
    const barBg = player.querySelector('.ap-bar-bg');
    const audio = new Audio(src);

    btn.addEventListener('click', () => {
      if (currentAudio && currentAudio !== audio) {
        currentAudio.pause(); currentAudio.currentTime = 0;
        currentPlayer.querySelector('.ap-btn').textContent = '▶';
        currentPlayer.classList.remove('playing');
        currentPlayer.querySelector('.ap-bar-fill').style.width = '0%';
      }
      if (audio.paused) {
        audio.play().catch(() => {});
        btn.textContent = '⏸'; player.classList.add('playing');
        currentAudio = audio; currentPlayer = player;
      } else {
        audio.pause(); btn.textContent = '▶'; player.classList.remove('playing');
      }
    });

    audio.addEventListener('timeupdate', () => {
      if (!audio.duration) return;
      fill.style.width = (audio.currentTime / audio.duration * 100) + '%';
      time.textContent = fmtTime(audio.currentTime);
    });

    audio.addEventListener('ended', () => {
      btn.textContent = '▶'; player.classList.remove('playing');
      fill.style.width = '0%'; time.textContent = '0:00';
    });

    barBg.addEventListener('click', e => {
      if (!audio.duration) return;
      const rect = barBg.getBoundingClientRect();
      audio.currentTime = ((e.clientX - rect.left) / rect.width) * audio.duration;
    });
  });
}

/* ─────────────────────────────────────────────
   RESEARCH TABS
───────────────────────────────────────────── */
document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.tab-pane').forEach(p => p.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById('tab-' + btn.dataset.tab).classList.add('active');
  });
});

/* PTA animation: play only while on screen; respect reduced motion */
document.querySelectorAll('.pta-video').forEach(video => {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce) {
    video.removeAttribute('autoplay');
    video.pause();
    video.controls = true;
    return;
  }
  if (!('IntersectionObserver' in window)) return;
  new IntersectionObserver(entries => {
    entries.forEach(e => {
      if (e.isIntersecting) video.play().catch(() => {});
      else video.pause();
    });
  }, { threshold: 0.15 }).observe(video);
});

/* ─────────────────────────────────────────────
   INIT
───────────────────────────────────────────── */
buildGallery();
