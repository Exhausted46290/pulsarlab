/* ─────────────────────────────────────────────
   PulsarLab — listen.js
   Listening test (website notes §C): four clips per question, odd one out.
   Clips and parameters come from listening/manifest.json, written by
   src/listening_test/make_stimuli.py.
───────────────────────────────────────────── */

(function () {
  const root = document.getElementById('listenRoot');
  if (!root) return;

  const LETTERS = ['A', 'B', 'C', 'D'];
  const BASE = 'listening/';
  const GUESS = 0.25, LAPSE = 0.02, SLOPE = 0.4;   // psychometric fit (per dB)
  // Results collection: paste the Google Apps Script web-app URL here (setup steps are at the
  // top of src/listening_test/collect_results.gs). Empty = fully offline, nothing is ever sent.
  const RESULTS_URL = 'https://script.google.com/macros/s/AKfycbxmDqgocdiMcUca91p5WIBWI8Uh5TmxfeMt-ONhGoVlvW478-pQFH9ye82V2hvVrcT79g/exec';
  const KEY = { queue: 'ltQueue', pid: 'ltParticipant', done: 'ltCompleted' };

  let M = null;                 // manifest
  let S = null;                 // session state
  let player = null;            // the one <audio> currently playing
  let playingBtn = null;

  /* ── helpers ── */
  const rand = n => {
    const u = new Uint32Array(1);
    crypto.getRandomValues(u);
    return u[0] % n;
  };
  const shuffle = arr => {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = rand(i + 1);
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  const el = (tag, cls, html) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html !== undefined) e.innerHTML = html;
    return e;
  };
  const fmtNs = ns => ns >= 1000 ? (ns / 1000).toFixed(2) + ' μs' : ns.toFixed(ns < 10 ? 1 : 0) + ' ns';
  const uid = () => {
    if (crypto.randomUUID) return crypto.randomUUID();
    const b = new Uint8Array(16);
    crypto.getRandomValues(b);
    return Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
  };
  const store = {           // localStorage, silently skipped where the browser blocks it
    get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } }
  };
  const oddity = () => M.config.design === 'oddity';   // three identical noise clips + one with signal
  const participant = () => {   // random, per browser: only used to spot repeat attempts
    let p = store.get(KEY.pid, null);
    if (!p) { p = uid(); store.set(KEY.pid, p); }
    return p;
  };

  function stop() {
    if (player) { player.pause(); player.currentTime = 0; }
    if (playingBtn) playingBtn.classList.remove('playing');
    player = null; playingBtn = null;
  }

  function play(src, btn) {
    return new Promise(resolve => {
      stop();
      const a = new Audio(BASE + src);
      player = a; playingBtn = btn || null;
      if (btn) btn.classList.add('playing');
      a.addEventListener('ended', () => {
        if (btn) btn.classList.remove('playing');
        if (player === a) { player = null; playingBtn = null; }
        resolve(true);
      });
      a.addEventListener('pause', () => resolve(a.ended));   // 'pause' also fires at the end
      a.play().catch(() => resolve(false));
    });
  }

  /* ── session setup: randomised exactly as the notes ask ── */
  function newSession() {
    const order = shuffle(M.levels.map((_, i) => i));     // amplitude order
    const trials = order.map(li => {
      const L = M.levels[li];
      const real = 'N' + (rand(3) + 1);                    // who gets the signal
      const distract = oddity() ? [real, real, real] : ['N1', 'N2', 'N3'];
      const clips = shuffle([
        ...distract.map(id => ({ id, src: M.noise_clips[id], signal: false })),
        { id: real + '+S', src: L.files[real], signal: true }
      ]);
      return {
        level: L.id, rho_db: L.rho_db, amplitude_ns: L.amplitude_ns,
        realization: real, clips, target: clips.findIndex(c => c.signal),
        twin: oddity() ? -1 : clips.findIndex(c => !c.signal && c.id === real),
        choice: null, correct: null, plays: [0, 0, 0, 0]
      };
    });
    S = { trials, i: 0, headphones: false, started: new Date().toISOString(), session_id: uid() };
  }

  /* ── screen 1: introduction + headphone check ── */
  function renderIntro() {
    stop();
    root.innerHTML = '';
    const card = el('div', 'lt-card');
    card.innerHTML = `
      <h3>How the test works</h3>
      <ul class="lt-list">
        ${oddity()
          ? `<li>Each question has <strong>four clips</strong>. Three are the same clip of simulated pulsar noise, played three times. The fourth is that same clip with a faint, steady sine wave added: a stand-in for the signal from a single pair of supermassive black holes.</li>
        <li><strong>The only difference between the odd clip and the other three is the injected signal.</strong> Nothing else changes, so pick the clip that sounds different.</li>`
          : `<li>Each question has <strong>four clips</strong>. Three are simulated pulsar noise. The fourth is an exact copy of one of those three with a faint, steady sine wave added: a stand-in for the signal from a single pair of supermassive black holes.</li>
        <li><strong>The only difference between the odd clip and its matched twin is the injected signal.</strong> Nothing else changes.</li>`}
        <li>There are <strong>${M.levels.length} questions</strong>. The signal's strength changes from question to question, in a random order, so your answers trace out a detection threshold rather than a single pass or fail.</li>
        <li>Each clip is ${M.data.span_yr.toFixed(1)} years of simulated timing residuals at the real observing times of pulsar ${M.data.pulsar}, played as a ${M.config.clip_s}-second chord: every frequency in the data becomes one steady tone, ${M.config.audio_f0_hz} Hz apart. The clip length is chosen for listening, not as a literal time compression.</li>
        ${M.bonus ? '<li>After the ten questions comes one unscored <strong>bonus question built from real NANOGrav data</strong>.</li>' : ''}
      </ul>
      <div class="lt-headphones">
        <p><strong>Please wear headphones.</strong> Play the level check and set a comfortable volume before you start; the deepest tones are hard to hear on laptop speakers.</p>
        <div class="lt-row">
          <button class="lt-btn ghost" id="ltLevel">▶ Level check</button>
          <label class="lt-check"><input type="checkbox" id="ltHp"> I'm wearing headphones</label>
        </div>
      </div>
      <div class="lt-survey">
        <p><strong>Optional:</strong> two quick questions help interpret the results.</p>
        <label>Astronomy background
          <select id="ltAstro"><option value="">Prefer not to say</option><option>None</option><option>Some (classes, reading)</option><option>Studying or working in astronomy/physics</option></select></label>
        <label>Musical training
          <select id="ltMusic"><option value="">Prefer not to say</option><option>None</option><option>Less than 2 years</option><option>2–5 years</option><option>More than 5 years</option></select></label>
      </div>
      ${RESULTS_URL ? `<div class="lt-consent">
        <label class="lt-check"><input type="checkbox" id="ltShare"> Add my anonymous answers to this study</label>
        <p class="lt-note">If you tick this, your ten answers, the two questions above, whether you wore headphones and a random ID (to spot repeat attempts from the same browser) go to a spreadsheet only the researcher can see. No name, email or IP address is recorded. Leave it unticked and nothing leaves your browser.</p>
      </div>` : ''}
      <button class="lt-btn primary" id="ltStart">Start the test</button>`;
    root.appendChild(card);
    const lvl = card.querySelector('#ltLevel');
    lvl.onclick = () => play(M.noise_clips.N1, lvl);
    card.querySelector('#ltStart').onclick = () => {
      newSession();
      S.headphones = card.querySelector('#ltHp').checked;
      S.astro = card.querySelector('#ltAstro').value || null;
      S.music = card.querySelector('#ltMusic').value || null;
      S.share = !!RESULTS_URL && card.querySelector('#ltShare').checked;
      renderQuestion();
    };
  }

  /* ── screen 2: one question (also used by the bonus) ── */
  function board(T, hudHtml, promptText, onPick) {
    stop();
    root.innerHTML = '';
    const hud = el('div', 'game-hud', hudHtml);
    const prompt = el('p', 'lt-prompt', promptText);
    const grid = el('div', 'lt-clips');
    const cards = T.clips.map((c, k) => {
      const card = el('div', 'lt-clip');
      card.innerHTML = `
        <span class="lt-letter">${LETTERS[k]}</span>
        <button class="lt-play" aria-label="Play clip ${LETTERS[k]}">▶</button>
        <button class="lt-btn ghost lt-pick">Choose ${LETTERS[k]}</button>
        <span class="lt-name"></span>`;
      const pb = card.querySelector('.lt-play');
      pb.onclick = () => { T.plays[k]++; play(c.src, pb); };
      card.querySelector('.lt-pick').onclick = () => onPick(k, cards);
      grid.appendChild(card);
      return card;
    });
    const all = el('button', 'lt-btn ghost lt-all', '▶ Play all four in order');
    all.onclick = async () => {
      for (let k = 0; k < 4; k++) {
        T.plays[k]++;
        const done = await play(T.clips[k].src, cards[k].querySelector('.lt-play'));
        if (!done) return;
        await new Promise(r => setTimeout(r, 350));
      }
    };
    root.append(hud, prompt, grid, all, el('div', 'lt-feedback'));
    return cards;
  }

  function mark(T, k, cards) {             // record the choice, colour the cards
    stop();
    T.choice = k; T.correct = k === T.target;
    cards.forEach((c, j) => {
      c.querySelector('.lt-pick').disabled = true;
      if (j === T.target) c.classList.add('target');
      if (j === T.twin) c.classList.add('twin');
      if (j === k && !T.correct) c.classList.add('wrong');
    });
    const fb = root.querySelector('.lt-feedback');
    fb.className = 'lt-feedback game-result ' + (T.correct ? 'correct' : 'wrong');
    fb.innerHTML = (T.correct ? 'Correct! ' : 'Not this time. ') +
      `The signal was in clip ${LETTERS[T.target]}` + (T.twin < 0
        ? '; the other three were the same clip without it.'
        : `; its noise-only twin was clip ${LETTERS[T.twin]}.`);
  }

  function nextButton(label, go) {
    const next = el('button', 'lt-btn primary', label);
    next.onclick = go;
    root.appendChild(next);
    next.focus();
  }

  function renderQuestion() {
    const T = S.trials[S.i];
    board(T,
      `<span>Question <b>${S.i + 1}</b> of ${S.trials.length}</span>
       <span>Score <b>${S.trials.filter(t => t.correct).length}</b></span>`,
      'Which clip has the signal hidden in it? Listen as often as you like, then choose.',
      (k, cards) => {
        if (T.choice !== null) return;
        mark(T, k, cards);
        const last = S.i + 1 >= S.trials.length;
        nextButton(!last ? 'Next question →' : (M.bonus ? 'Bonus question: the real sky →' : 'See my results →'),
          () => { S.i++; !last ? renderQuestion() : (M.bonus ? renderBonus() : renderResults()); });
      });
  }

  /* ── bonus (notes §D): the noise is real NANOGrav data ── */
  function renderBonus() {
    const B = M.bonus;
    const pick = B.pulsars[rand(B.pulsars.length)];
    const noise = oddity() ? [pick, pick, pick] : B.pulsars;
    const clips = shuffle([
      ...noise.map(p => ({ id: p.name, src: p.clip, signal: false })),
      { id: pick.name + '+S', src: pick.signal_clip, signal: true }
    ]);
    const T = S.bonus = {
      pulsar: pick.name, clips, target: clips.findIndex(c => c.signal),
      twin: oddity() ? -1 : clips.findIndex(c => !c.signal && c.id === pick.name),
      choice: null, correct: null, plays: [0, 0, 0, 0]
    };
    const lvl = M.levels.findIndex(l => l.id === B.level) + 1;
    const same = `the same sine wave as in one of your questions (${fmtNs(B.amplitude_ns)}, strength level ${lvl} of ${M.levels.length})`;
    const cards = board(T,
      '<span>Bonus question</span><span>Not scored</span>',
      oddity()
        ? `<strong>Now listen to the actual sky.</strong> These clips are not simulations: they are real NANOGrav 15-year timing residuals from pulsar ${pick.name} (picked at random from ${B.pulsars.map(p => p.name).join(', ')}), turned into sound exactly like the test clips. Three play the real data as it is; in the fourth we added ${same}. Which clip has it?`
        : `<strong>Now listen to the actual sky.</strong> These clips are not simulations: they are real NANOGrav 15-year timing residuals from three pulsars (${B.pulsars.map(p => p.name).join(', ')}), turned into sound exactly like the test clips. We added ${same} to a copy of one of them. Which clip has it?`,
      (k, cs) => {
        if (T.choice !== null) return;
        mark(T, k, cs);
        cs.forEach((c, j) => {
          const id = T.clips[j].id;
          c.querySelector('.lt-name').textContent = id.endsWith('+S') ? id.slice(0, -2) + ' + signal' : id;
        });
        const p0 = B.pulsars[0];
        const sci = (x) => { const e = Math.floor(Math.log10(x)); return `${(x / 10 ** e).toFixed(1)} × 10<sup>${e}</sup>`; };
        const about = el('div', 'lt-card lt-about', `
          <h3>How these sounds were made</h3>
          <p>The frequency axis has been shifted by a factor of about ${sci(p0.freq_scale_factor)}: a wobble that repeats every ${(1 / (p0.signal_freq_nHz * 1e-9) / 31557600).toFixed(1)} years (${p0.signal_freq_nHz.toFixed(1)} nHz) is heard at ${M.signal.audio_hz} Hz. The ${M.config.clip_s}-second clip length is chosen for listening, not as a literal time compression; at that speed-up the whole ${p0.span_yr.toFixed(1)}-year record would last only ${p0.realtime_clip_ms} milliseconds.</p>
          <p><strong>This is not a detection.</strong> One pulsar on its own cannot reveal a gravitational wave; NANOGrav's evidence for the background comes from the matching pattern across all of its pulsars. These clips are a demonstration of what real pulsar-timing data sound like, and a way into the data for anyone who would rather listen than read a plot.</p>`);
        root.appendChild(about);
        nextButton('See my results →', renderResults);
      });
    cards.forEach(c => c.querySelector('.lt-name').textContent = '');
  }

  /* ── threshold: max-likelihood logistic with guess rate 1/4 ── */
  function threshold(trials) {
    let best = null, bestLL = -Infinity;
    const lo = -45, hi = 30;
    for (let a = lo; a <= hi + 1e-9; a += 0.25) {
      let ll = 0;
      trials.forEach(t => {
        const p = GUESS + (1 - GUESS - LAPSE) / (1 + Math.exp(-SLOPE * (t.rho_db - a)));
        ll += Math.log(t.correct ? p : 1 - p);
      });
      if (ll > bestLL + 1e-9) { bestLL = ll; best = [a, a]; }
      else if (Math.abs(ll - bestLL) <= 1e-9) best[1] = a;    // flat top: keep span
    }
    return (best[0] + best[1]) / 2;
  }

  function ampAt(rho) {        // amplitude ladder is exactly log-linear in ρ
    const L0 = M.levels[0];
    return L0.amplitude_ns * Math.pow(10, (rho - L0.rho_db) / 20);
  }

  /* ── what gets sent (or copied): the collector re-grades it from the clip lists ── */
  function payload() {
    const tr = S.trials;
    return {
      test: 'pta-listening', session_id: S.session_id, participant_id: participant(), attempt: S.attempt,
      manifest_generated: M.generated, design: M.config.design, seed: M.config.seed,
      started: S.started, finished: S.finished, headphones: S.headphones,
      score: tr.filter(t => t.correct).length, threshold_rho_db: +threshold(tr).toFixed(2),
      astronomy: S.astro, music: S.music,
      trials: tr.map((t, n) => ({
        n: n + 1, level: t.level, rho_db: t.rho_db, amplitude_ns: t.amplitude_ns,
        realization: t.realization, clips: t.clips.map(c => c.id),
        target: LETTERS[t.target], choice: LETTERS[t.choice], correct: t.correct, plays: t.plays
      })),
      bonus: S.bonus && S.bonus.choice !== null ? {
        pulsar: S.bonus.pulsar, clips: S.bonus.clips.map(c => c.id),
        target: LETTERS[S.bonus.target], choice: LETTERS[S.bonus.choice],
        correct: S.bonus.correct, plays: S.bonus.plays
      } : null
    };
  }

  /* ── sending: queued in the browser first, so a dropped connection loses nothing ── */
  async function post(p) {      // a plain-text body needs no CORS preflight (Apps Script can't answer one)
    const r = await fetch(RESULTS_URL, { method: 'POST', body: JSON.stringify(p) });
    return r.json();
  }
  async function flush() {      // send everything waiting; keep only what did not arrive
    const keep = [];
    for (const p of store.get(KEY.queue, [])) {
      try {
        const j = await post(p);
        if (!j.ok && j.error === 'rate limited') keep.push(p);   // other rejections are final
      } catch (e) { keep.push(p); }                              // offline / server unreachable
    }
    store.set(KEY.queue, keep.slice(-20));
    return keep;
  }
  async function submit(p) {
    store.set(KEY.queue, store.get(KEY.queue, []).filter(q => q.session_id !== p.session_id).concat([p]));
    const left = await flush();
    return !left.some(q => q.session_id === p.session_id);
  }
  async function compare(status) {   // everyone's first attempts so far, from the collector
    try {
      const u = new URL(RESULTS_URL);
      u.searchParams.set('design', M.config.design);
      const s = await (await fetch(u)).json();
      if (!s.ok || s.sessions < 3 || !s.median_threshold_ns) return;
      status.insertAdjacentHTML('beforeend', `<br>So far ${s.sessions} listeners have taken the test. ` +
        `On their first try they got ${Math.round(s.mean_pct_correct)}% of questions right, and their median threshold is about ${fmtNs(s.median_threshold_ns)}.`);
    } catch (e) { /* the summary is a bonus; stay quiet if it fails */ }
  }

  /* ── screen 3: results ── */
  function renderResults() {
    stop();
    if (!S.finished) {          // count completed tests per browser: attempt 1 is the clean one
      S.finished = new Date().toISOString();
      S.attempt = store.get(KEY.done, 0) + 1;
      store.set(KEY.done, S.attempt);
    }
    const tr = S.trials;
    const score = tr.filter(t => t.correct).length;
    const rhos = M.levels.map(l => l.rho_db);
    const a = threshold(tr);
    let thrText;
    if (a <= rhos[0] - 2.5) thrText = `below the faintest signal we tested (under ${fmtNs(M.levels[0].amplitude_ns)})`;
    else if (a >= rhos[rhos.length - 1] + 2.5) thrText = `above the strongest signal we tested (over ${fmtNs(M.levels[M.levels.length - 1].amplitude_ns)})`;
    else {
      const ns = ampAt(a);
      const fHz = M.signal.freq_nHz * 1e-9;
      const h = 2 * Math.PI * fHz * ns * 1e-9;
      thrText = `about <strong>${fmtNs(ns)}</strong> of timing delay (signal-to-noise ${a.toFixed(1)} dB in its frequency band; roughly a strain of ${h.toExponential(1)} by Equation 2)`;
    }
    const rows = tr.slice().sort((x, y) => x.rho_db - y.rho_db).map(t =>
      `<tr><td>${fmtNs(t.amplitude_ns)}</td><td>${t.rho_db > 0 ? '+' : ''}${t.rho_db} dB</td>
       <td class="${t.correct ? 'ok' : 'no'}">${t.correct ? '✓' : '✗'}</td></tr>`).join('');

    root.innerHTML = '';
    const card = el('div', 'lt-card');
    card.innerHTML = `
      <div class="lt-score">${score} / ${tr.length}</div>
      <p class="lt-chance">Picking at random gets one question in four right (25% chance), so about 2–3 out of ${tr.length}. Scores well above that mean you were hearing the signal.</p>
      <p class="lt-thr">Your estimated detection threshold: ${thrText}.</p>
      ${S.bonus && S.bonus.choice !== null ? `<p class="lt-chance">Bonus (real sky): you ${S.bonus.correct ? 'found' : 'missed'} the signal hidden in ${S.bonus.pulsar}'s real data. It is not counted in your score.</p>` : ''}
      <details class="lt-details"><summary>How this was estimated</summary>
        <p>A logistic psychometric curve with a 25% guess rate was fitted to your ten answers by maximum likelihood; the threshold is the signal strength where the curve sits halfway between guessing and certainty. With one answer per strength it is a rough estimate.</p></details>
      <table class="lt-table"><thead><tr><th>Signal amplitude</th><th>SNR</th><th>You</th></tr></thead><tbody>${rows}</tbody></table>
      <p class="lt-note lt-send" id="ltSend">${!RESULTS_URL ? 'Your answers stay in this browser; nothing is sent anywhere.'
        : S.share ? '' : 'Nothing has been sent. If you would like to help the study, you can still add your anonymous answers.'}</p>
      <div class="lt-row">
        ${RESULTS_URL && !S.share ? '<button class="lt-btn ghost" id="ltShareNow">Add my anonymous answers</button>' : ''}
        <button class="lt-btn ghost" id="ltCopy">Copy my results</button>
        <button class="lt-btn primary" id="ltAgain">Take the test again</button>
      </div>`;
    root.appendChild(card);
    card.querySelector('#ltAgain').onclick = renderIntro;
    const status = card.querySelector('#ltSend');
    const send = async () => {
      if (S.sent) return;
      S.sent = true;
      status.textContent = 'Sending your anonymous answers to the study…';
      const ok = await submit(payload());
      status.textContent = ok ? 'Sent ✓ Thank you: your answers are now part of the study.'
        : 'Could not reach the study server. Your answers are saved in this browser and will be sent the next time you open this page.';
      if (ok) compare(status);
    };
    if (RESULTS_URL && S.share) send();
    const shareNow = card.querySelector('#ltShareNow');
    if (shareNow) shareNow.onclick = () => { shareNow.remove(); send(); };
    const copy = card.querySelector('#ltCopy');
    copy.onclick = async () => {
      try {
        await navigator.clipboard.writeText(JSON.stringify(payload(), null, 1));
        copy.textContent = 'Copied ✓';
      } catch (e) {
        copy.textContent = 'Copy failed: your browser blocked the clipboard';
      }
    };
  }

  /* ── boot ── */
  fetch(BASE + 'manifest.json')
    .then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(m => { M = m; renderIntro(); if (RESULTS_URL) flush(); })   // retry earlier failed sends
    .catch(() => {
      root.innerHTML = '<p class="lt-note">The listening test could not load its audio list. If you opened this page as a file, serve it from a web server instead.</p>';
    });
})();
