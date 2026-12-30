/* PTA listening study, built with jsPsych 8.5.0 (https://www.jspsych.org).
   Odd-one-out task: four clips per question, three identical noise clips and the same noise
   with a faint sine wave added. Stimuli and parameters: manifest.json (src/listening_test/make_stimuli.py).

   Replaces the hand-built docs/listen.js with the same design, randomisation and results, plus rt_ms
   and the interface name. Since 25 Dec 2026 the answers stay locked until all four clips are heard;
   since 30 Dec each answer is also sent the moment it's given, so a test left halfway still counts. */

(async function () {
  'use strict';

  // Google Apps Script web app (src/listening_test/collect_results.gs). Empty = nothing is sent.
  const RESULTS_URL = 'https://script.google.com/macros/s/AKfycbxmDqgocdiMcUca91p5WIBWI8Uh5TmxfeMt-ONhGoVlvW478-pQFH9ye82V2hvVrcT79g/exec';
  const INTERFACE = 'jsPsych 8.5.0 + answer lock';   // the tag marks sessions taken with the lock
  const LETTERS = ['A', 'B', 'C', 'D'];
  const GUESS = 0.25, LAPSE = 0.02, SLOPE = 0.4;   // psychometric fit; must match collect_results.gs
  const KEY = { queue: 'ltQueue', pid: 'ltParticipant', done: 'ltCompleted' };
  const PROJECT_URL = '../';

  /* ── helpers ── */
  const rand = n => { const u = new Uint32Array(1); crypto.getRandomValues(u); return u[0] % n; };
  const shuffle = arr => {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = rand(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  };
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const sci = x => { const e = Math.floor(Math.log10(x)); return `${(x / 10 ** e).toFixed(1)} × 10<sup>${e}</sup>`; };
  const fmtNs = ns => ns >= 1000 ? (ns / 1000).toFixed(2) + ' μs' : ns.toFixed(ns < 10 ? 1 : 0) + ' ns';
  const uid = () => crypto.randomUUID ? crypto.randomUUID()
    : Array.from(crypto.getRandomValues(new Uint8Array(16)), x => x.toString(16).padStart(2, '0')).join('');
  const store = {      // localStorage, skipped where the browser blocks it
    get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } }
  };
  const participant = () => {   // random, per browser: only used to spot repeat attempts
    let p = store.get(KEY.pid, null);
    if (!p) { p = uid(); store.set(KEY.pid, p); }
    return p;
  };

  /* ── stimuli ── */
  let M;
  try {
    const r = await fetch('manifest.json');
    if (!r.ok) throw new Error(r.status);
    M = await r.json();
  } catch (e) {
    document.body.innerHTML = '<p class="text">The experiment could not load its list of sound clips. Please reload the page.</p>';
    return;
  }
  const oddity = M.config.design === 'oddity';
  const N = M.levels.length;

  /* ── one session, randomised as before: level order, which noise clip carries the signal,
        and the position of the odd clip ── */
  function makeTrial(noise, signal, extra) {
    const clips = shuffle([...noise, signal]);
    return Object.assign({
      clips, target: clips.findIndex(c => c.signal),
      twin: oddity ? -1 : clips.findIndex(c => !c.signal && c.id + '+S' === signal.id),
      choice: null, correct: null, rt: null, plays: [0, 0, 0, 0]
    }, extra);
  }
  function deviceType() {          // sends only this category, never the browser's full description
    const ua = navigator.userAgent || '';
    if (/iPad|Tablet|PlayBook|Silk/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ||
        (/Android/i.test(ua) && !/Mobile/i.test(ua))) return 'tablet';   // iPads report themselves as Macs
    if (/iPhone|iPod|Android|Mobile|IEMobile|Opera Mini/i.test(ua)) return 'phone';
    return 'computer';
  }
  const S = {
    session_id: uid(), started: new Date().toISOString(), device: deviceType(),
    share: false, headphones: false, astro: null, music: null,
    trials: shuffle(M.levels.map((_, i) => i)).map(li => {
      const L = M.levels[li];
      const real = 'N' + (rand(3) + 1);
      const ids = oddity ? [real, real, real] : ['N1', 'N2', 'N3'];
      return makeTrial(
        ids.map(id => ({ id, src: M.noise_clips[id], signal: false })),
        { id: real + '+S', src: L.files[real], signal: true },
        { level: L.id, rho_db: L.rho_db, amplitude_ns: L.amplitude_ns, realization: real });
    }),
    bonus: null
  };
  if (M.bonus) {
    const B = M.bonus, pick = B.pulsars[rand(B.pulsars.length)];
    const noise = oddity ? [pick, pick, pick] : B.pulsars;
    S.bonus = makeTrial(
      noise.map(p => ({ id: p.name, src: p.clip, signal: false })),
      { id: pick.name + '+S', src: pick.signal_clip, signal: true },
      { pulsar: pick.name });
  }
  const urls = [...new Set([M.noise_clips.N1,
    ...S.trials.flatMap(t => t.clips.map(c => c.src)),
    ...(S.bonus ? S.bonus.clips.map(c => c.src) : [])])];

  const jsPsych = initJsPsych({
    show_progress_bar: true,
    auto_update_progress_bar: false,
    message_progress_bar: 'Progress'
  });

  /* ── audio: Web Audio buffers, one clip playing at a time ── */
  const audio = (() => {
    const buffers = {};
    let current = null, ready = Promise.resolve(), seq = 0, unlocked = false;
    const ctx = () => jsPsych.pluginAPI.audioContext();   // jsPsych resumes a suspended context here
    function unlock() {              // phones only allow sound to start inside a tap, so call this first thing
      if (navigator.audioSession) { try { navigator.audioSession.type = 'playback'; } catch (e) { /* older iOS */ } }  // iPhone: play even in silent mode
      const c = ctx();
      if (c && !unlocked) {           // a one-sample silent sound inside the tap wakes the audio system on iOS
        const s = c.createBufferSource(); s.buffer = c.createBuffer(1, 1, c.sampleRate);
        s.connect(c.destination); s.start(); unlocked = true;
      }
    }
    async function decode(u) {
      if (buffers[u] || !ctx()) return;
      const r = await fetch(u);
      buffers[u] = await ctx().decodeAudioData(await r.arrayBuffer());
    }
    function stop() {
      if (!current) return;
      const c = current; current = null;
      c.node.onended = null;
      try { c.node.stop(); } catch (e) { /* already stopped */ }
      if (c.btn) { c.btn.classList.remove('playing'); c.btn.textContent = 'Play'; }
      c.resolve(false);
    }
    async function play(u, btn) {
      unlock();                                    // must run before any await, while the tap still counts
      stop();
      const token = ++seq;
      await ready;
      if (token !== seq) return false;            // a newer click won while the clips were decoding
      return new Promise(resolve => {
        let node;
        if (ctx() && buffers[u]) {
          node = ctx().createBufferSource();
          node.buffer = buffers[u];
          node.connect(ctx().destination);
          node.start();
        } else {                                   // no Web Audio: plain audio element
          const a = new Audio(u);
          node = { stop: () => { a.pause(); a.currentTime = 0; }, set onended(f) { a.onended = f; } };
          a.play().catch(() => resolve(false));
        }
        const me = { node, btn, resolve };
        current = me;
        if (btn) { btn.classList.add('playing'); btn.textContent = 'Playing…'; }
        node.onended = () => {
          if (current !== me) return;
          current = null;
          if (btn) { btn.classList.remove('playing'); btn.textContent = 'Play'; }
          resolve(true);
        };
      });
    }
    document.addEventListener('click', unlock, { once: true, capture: true });   // the first tap anywhere
    return { load: list => { ready = Promise.all(list.map(decode)).catch(() => {}); }, play, stop };
  })();

  /* ── building blocks ── */
  function panels(T, reveal) {     // reveal: after the answer, mark the odd clip (and names, for the bonus)
    return '<div class="clips">' + T.clips.map((c, k) => {
      let cls = '', tag = '';
      if (reveal) {
        if (k === T.target) { cls = ' target'; tag = 'Odd one out (signal)'; }
        else if (k === T.choice) { cls = ' wrong'; tag = 'Your choice'; }
        if (reveal.names) tag = (c.signal ? c.id.slice(0, -2) + ' + signal' : c.id) + (k === T.choice && k !== T.target ? ' (your choice)' : '');
      }
      return `<div class="clip${cls}"><div class="clip-letter">${LETTERS[k]}</div>` +
        `<button type="button" class="jspsych-btn play" data-k="${k}">Play</button>` +
        `<span class="clip-tag">${tag}</span></div>`;
    }).join('') + '</div>';
  }
  const PLAY_ALL = '<p class="play-all"><button type="button" class="jspsych-btn" id="playAll">Play all four in order</button></p>';

  // count = a question screen: record plays, and lock the answers until every clip has been heard to the
  // end once (own Play button or Play all; a clip cut short by another tap doesn't count). Not on feedback.
  function wire(T, count) {
    const root = jsPsych.getDisplayElement();
    const btns = [...root.querySelectorAll('.play')], heard = [false, false, false, false];
    const answers = count ? [...root.querySelectorAll('#jspsych-html-button-response-btngroup button')] : [];
    function update() {
      const n = heard.filter(Boolean).length, note = root.querySelector('#lockNote');
      answers.forEach(a => { a.disabled = n < 4; });
      if (note) note.textContent = n < 4 ? `Play each clip all the way through to unlock your answer (${n} of 4 heard).`
        : 'All four heard. Listen again as much as you like, then choose your answer.';
    }
    async function listen(k) {
      if (count) T.plays[k]++;
      const done = await audio.play(T.clips[k].src, btns[k]);
      if (done && count && !heard[k]) { heard[k] = true; btns[k].nextElementSibling.textContent = 'Heard ✓'; update(); }
      return done;
    }
    btns.forEach(b => { b.onclick = () => listen(+b.dataset.k); });
    const all = root.querySelector('#playAll');
    if (all) all.onclick = async () => {
      for (let k = 0; k < 4; k++) {
        if (!await listen(k)) return;
        await sleep(350);
      }
    };
    if (count) update();
  }

  function question(T, header, prompt, after, long) {
    return {
      type: jsPsychHtmlButtonResponse,
      css_classes: ['question-trial'],
      stimulus: () => `<p class="hdr">${header}</p><p class="prompt${long ? ' long' : ''}">${prompt}</p>${panels(T)}`,
      choices: LETTERS,
      button_html: choice => `<button class="jspsych-btn">Choose ${choice}</button>`,
      button_layout: 'grid', grid_columns: 4,
      prompt: '<p class="note" id="lockNote" aria-live="polite"></p>' + PLAY_ALL,
      on_load: () => wire(T, true),
      on_finish: data => {
        audio.stop();
        T.choice = data.response; T.correct = T.choice === T.target; T.rt = data.rt;
        Object.assign(data, { task: T.level ? 'question' : 'bonus', level: T.level || null,
          target: LETTERS[T.target], choice: LETTERS[T.choice], correct: T.correct, plays: T.plays.slice() });
        saveAnswer(T);
        if (after) after();
      }
    };
  }

  function feedback(T, nextLabel, extra) {
    return {
      type: jsPsychHtmlButtonResponse,
      stimulus: () => {
        const head = (T.correct ? "Nice, that's right! " : 'Not quite. ') + `The signal was in clip ${LETTERS[T.target]}.` +
          (T.twin < 0 ? ' The other three were the same clip without it.' : ` Its noise-only twin was clip ${LETTERS[T.twin]}.`);
        return `<p class="fb ${T.correct ? 'ok' : 'no'}">${head}</p><p class="note">Feel free to listen again before moving on.</p>` +
          panels(T, { names: !T.level }) + PLAY_ALL + (extra ? extra() : '');
      },
      choices: [nextLabel],
      on_load: () => wire(T, false),
      on_finish: data => { audio.stop(); data.task = 'feedback'; }
    };
  }

  /* ── screens ── */
  const consentText = `
    <div class="text">
      <h1>Can you hear a gravitational wave?</h1>
      <p class="byline">A listening study by Armaan Aul (Polygence research project)</p>
      <p>Pulsar timing arrays look for gravitational waves as small changes in the time it takes a
      pulsar's pulses to arrive: when a gravitational wave passes through, the pulses show up slightly
      early or late. Here, you'll listen for these changes yourself and try to pick out that signal. It
      could be very obvious or really difficult. It takes around 10 minutes, and headphones are
      recommended.</p>
      <h3>Your answers</h3>
      <p>If you take part, the following will be sent to a spreadsheet that only I (Armaan Aul) can see:</p>
      <ul>
        <li>Your answers</li>
        <li>How long each one took</li>
        <li>Your answers to two optional background questions</li>
        <li>Whether or not you wore headphones</li>
        <li>Whether you're on a phone, tablet or computer</li>
        <li>A random ID saved in your browser (used only to spot repeat attempts from the same browser)</li>
      </ul>
      <p>No name, email, or IP address is recorded. Taking part is voluntary. Each answer is sent as soon
      as you give it, so if you stop partway through, the answers you've already given are kept. You can
      also just try the test without sending anything, though personally, I wouldn't recommend it.</p>
    </div>`;

  const howText = `
    <div class="text">
      <h2>How the test works</h2>
      <p>Each question has four clips. Three are the same clip of simulated pulsar noise: noise built to
      behave like real pulsar data, at the real observing times of an actual pulsar, and then turned
      into sound. The fourth is that same clip with a faint, steady sine wave added. It's very similar to
      the signal a gravitational wave from a pair of supermassive black holes would leave. The signal is
      the only difference, so if you spot the signal, you've spotted the odd one out.</p>
      <p>There are ${N} questions. The signal's strength changes from question to question in a random
      order, so your answers trace out a detection threshold rather than a single pass or fail. Each clip
      is ${M.data.span_yr.toFixed(1)} years of simulated timing residuals at the real observing times of a
      single pulsar, ${M.data.pulsar}, played as a ${M.config.clip_s}-second chord. Every frequency in the
      data becomes one steady tone, each ${M.config.audio_f0_hz} Hz apart.</p>
      ${M.bonus ? `<p>After the ${N} questions, there's one unscored bonus question made from real NANOGrav
      data as well. Consider it my Christmas present.</p>` : ''}
    </div>`;

  const setupHtml = `
    <div class="text">
      <h2>Before we start</h2>
      <p>Please wear headphones. The low tones are pretty difficult to hear on laptop or phone speakers, so
      headphones will give you the best sound (and me the best data).</p>
      <p><button type="button" class="jspsych-btn" id="levelCheck">Play</button> level check: set a comfortable volume</p>
      <p class="note">Can't hear anything? Turn your volume up, and on an iPhone, check that silent mode is off.</p>
      <p><label><input type="checkbox" name="headphones" value="yes"> I'm wearing headphones</label></p>
      <h3>Two optional questions</h3>
      <p><label>Astronomy background<br><select name="astronomy">
        <option value="">Prefer not to say</option><option>None</option>
        <option>Some (classes, reading)</option><option>Studying or working in astronomy/physics</option>
      </select></label></p>
      <p><label>Musical training<br><select name="music">
        <option value="">Prefer not to say</option><option>None</option><option>Less than 2 years</option>
        <option>2–5 years</option><option>More than 5 years</option>
      </select></label></p>
    </div>`;

  const timeline = [
    { type: jsPsychPreload, audio: urls, message: '<p>Loading the sound clips…</p>',
      error_message: '<p class="text">Some sound clips did not load. Please check your connection and reload the page.</p>',
      max_load_time: 60000, on_finish: () => audio.load(urls) },
    RESULTS_URL ? {
      type: jsPsychHtmlButtonResponse, stimulus: consentText,
      choices: ['Take part', 'Just try it (nothing is sent)'],
      on_finish: data => { S.share = data.response === 0; }
    } : { type: jsPsychHtmlButtonResponse, stimulus: consentText, choices: ['Start'] },
    { type: jsPsychHtmlButtonResponse, stimulus: howText, choices: ['Continue'] },
    { type: jsPsychSurveyHtmlForm, html: setupHtml, button_label: 'Start the test',
      on_load: () => {
        const b = document.getElementById('levelCheck');
        b.onclick = () => audio.play(M.noise_clips.N1, b);
      },
      on_finish: data => {
        audio.stop();
        S.headphones = data.response.headphones === 'yes';
        S.astro = data.response.astronomy || null;
        S.music = data.response.music || null;
      } }
  ];

  S.trials.forEach((T, i) => {
    const last = i === N - 1;
    timeline.push(question(T, `Question ${i + 1} of ${N}`,
      'Out of these four clips, which one is the odd one out? Listen as many times as you need, then choose your final answer.',
      () => { jsPsych.progressBar.progress = (i + 1) / N; }));
    timeline.push(feedback(T, !last ? 'Next question' : (S.bonus ? 'On to the bonus question' : 'See my results')));
  });

  if (S.bonus) {
    const B = M.bonus, T = S.bonus, p0 = B.pulsars[0];
    const lvl = M.levels.findIndex(l => l.id === B.level) + 1;
    const names = B.pulsars.map(p => p.name);
    timeline.push(question(T, 'Bonus question (just for fun, not scored)',
      `This one's different: these clips are real NANOGrav 15-year timing data from pulsar ${T.pulsar}
      (picked at random from ${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}), turned into
      sound the same way as before. Three of them are the data exactly as it is. In the fourth, I added the
      same sine wave you heard in one of the earlier questions (${fmtNs(B.amplitude_ns)}, strength level
      ${lvl} of ${N}). Can you find it?`, null, true));
    timeline.push(feedback(T, 'See my results', () => `
      <div class="text">
        <h3>How these sounds were made</h3>
        <p>To make these audible, every frequency was shifted up by a factor of about ${sci(p0.freq_scale_factor)}.
        That means a wobble that repeats every ${(1 / (p0.signal_freq_nHz * 1e-9) / 31557600).toFixed(1)} years
        (${p0.signal_freq_nHz.toFixed(1)} nHz) comes out as a ${M.signal.audio_hz} Hz tone. The ${M.config.clip_s}-second
        length is just what's comfortable to listen to. At that same speed-up, the whole ${p0.span_yr.toFixed(1)}-year
        record would actually be over in ${p0.realtime_clip_ms} milliseconds.</p>
        <p>To be clear, this isn't a detection. One pulsar on its own can't reveal a gravitational wave. NANOGrav's
        evidence comes from seeing the same pattern across all of their pulsars at once.</p>
      </div>`));
  }

  /* ── results ── */
  function threshold(trials) {     // max-likelihood logistic with a 25% guess rate
    let best = null, bestLL = -Infinity;
    for (let a = -45; a <= 30 + 1e-9; a += 0.25) {
      let ll = 0;
      trials.forEach(t => {
        const p = GUESS + (1 - GUESS - LAPSE) / (1 + Math.exp(-SLOPE * (t.rho_db - a)));
        ll += Math.log(t.correct ? p : 1 - p);
      });
      if (ll > bestLL + 1e-9) { bestLL = ll; best = [a, a]; }
      else if (Math.abs(ll - bestLL) <= 1e-9) best[1] = a;
    }
    return (best[0] + best[1]) / 2;
  }
  const ampAt = rho => M.levels[0].amplitude_ns * Math.pow(10, (rho - M.levels[0].rho_db) / 20);

  function finish() {              // once per completed test: attempt 1 is the clean one
    if (S.finished) return;
    S.finished = new Date().toISOString();
    S.attempt = store.get(KEY.done, 0) + 1;
    store.set(KEY.done, S.attempt);
  }

  const trialOut = (t, n) => Object.assign(t.level ? { n: n + 1, level: t.level, rho_db: t.rho_db,   // one answer, as sent
    amplitude_ns: t.amplitude_ns, realization: t.realization } : { pulsar: t.pulsar }, { clips: t.clips.map(c => c.id),
    target: LETTERS[t.target], choice: LETTERS[t.choice], correct: t.correct, plays: t.plays, rt_ms: t.rt });
  function payload() {             // same format as before; the collector re-grades it from the clip lists
    const tr = S.trials, b = S.bonus;
    return {
      test: 'pta-listening', interface: INTERFACE,
      session_id: S.session_id, participant_id: participant(), attempt: S.attempt,
      manifest_generated: M.generated, design: M.config.design, seed: M.config.seed,
      started: S.started, finished: S.finished, headphones: S.headphones, device: S.device,
      score: tr.filter(t => t.correct).length, threshold_rho_db: +threshold(tr).toFixed(2),
      astronomy: S.astro, music: S.music,
      trials: tr.map(trialOut),
      bonus: b && b.choice !== null ? trialOut(b) : null
    };
  }

  /* sending: queued in the browser first, so a dropped connection loses nothing */
  async function post(p) {         // plain-text body: no CORS preflight, which Apps Script can't answer
    const r = await fetch(RESULTS_URL, { method: 'POST', keepalive: true, body: JSON.stringify(p) });
    return r.json();             // keepalive: the send survives the tab being closed straight after
  }
  function saveAnswer(T) {         // each answer goes to the Progress tab as it's given; the full test is sent at the end
    if (!RESULTS_URL || !S.share) return;
    post({ test: 'pta-listening', kind: 'progress', interface: INTERFACE, session_id: S.session_id,
      participant_id: participant(), attempt: store.get(KEY.done, 0) + 1, design: M.config.design, started: S.started,
      device: S.device, headphones: S.headphones, trial: trialOut(T, S.trials.indexOf(T)) }).catch(() => { /* best effort */ });
  }
  async function flush() {         // anything the server didn't store stays queued; returns why, per session
    const keep = [], why = {};
    for (const p of store.get(KEY.queue, [])) {
      try { const j = await post(p); if (j && j.ok) continue; why[p.session_id] = (j && j.error) || 'no reply'; }
      catch (e) { why[p.session_id] = 'offline'; }
      keep.push(p);
    }
    store.set(KEY.queue, keep.slice(-20));
    return why;
  }
  async function submit(p) {       // '' once the server has stored it, else the reason it is still waiting
    store.set(KEY.queue, store.get(KEY.queue, []).filter(q => q.session_id !== p.session_id).concat([p]));
    return (await flush())[p.session_id] || '';
  }
  async function compare(status) { // everyone's first attempts so far
    try {
      const u = new URL(RESULTS_URL);
      u.searchParams.set('design', M.config.design);
      const s = await (await fetch(u)).json();
      if (!s.ok || s.sessions < 3 || !s.median_threshold_ns) return;
      status.insertAdjacentHTML('beforeend', ` So far ${s.sessions} people have taken part. On their first try they got ` +
        `${Math.round(s.mean_pct_correct)}% of the questions right, and their median threshold is about ${fmtNs(s.median_threshold_ns)}.`);
    } catch (e) { /* optional */ }
  }

  function resultsHtml() {
    finish();
    const tr = S.trials, score = tr.filter(t => t.correct).length;
    const rhos = M.levels.map(l => l.rho_db), a = threshold(tr);
    let thr;
    if (a <= rhos[0] - 2.5) thr = `Your threshold came out below the faintest signal in the test (under ${fmtNs(M.levels[0].amplitude_ns)}).`;
    else if (a >= rhos[N - 1] + 2.5) thr = `Your threshold came out above the strongest signal in the test (over ${fmtNs(M.levels[N - 1].amplitude_ns)}). That's not unusual: some of these are really hard to hear.`;
    else {
      const ns = ampAt(a), h = 2 * Math.PI * M.signal.freq_nHz * 1e-9 * ns * 1e-9;
      thr = `Your estimated detection threshold is about <strong>${fmtNs(ns)}</strong> of timing delay. That's a signal-to-noise of ${a.toFixed(1)} dB in its frequency band, or very roughly a strain of ${sci(h)}.`;
    }
    const rows = tr.slice().sort((x, y) => x.rho_db - y.rho_db).map(t =>
      `<tr><td>${fmtNs(t.amplitude_ns)}</td><td>${t.rho_db > 0 ? '+' : t.rho_db < 0 ? '−' : ''}${Math.abs(t.rho_db)} dB</td><td>${t.correct ? 'right' : 'wrong'}</td></tr>`).join('');
    const b = S.bonus;
    return `
      <div class="text">
        <h2>Your results</h2>
        <p class="score">${score} / ${N}</p>
        <p>If you were just guessing, you'd get about one in four right, so 2 or 3 out of ${N}. Anything well above that means you were actually hearing the signal.</p>
        <p>${thr}</p>
        ${b && b.choice !== null ? `<p>Bonus (real data): you ${b.correct ? 'found' : 'missed'} the signal hidden in ${b.pulsar}. This one doesn't count toward your score.</p>` : ''}
        <table class="res"><thead><tr><th>Signal size</th><th>Signal-to-noise</th><th>Your answer</th></tr></thead><tbody>${rows}</tbody></table>
        <details><summary>How did you get my threshold?</summary>
          <p>I fitted a curve to your ten answers that goes from guessing (25% right) for the weakest signals to almost always
          right for the strongest. Your threshold is the signal strength halfway along that curve. With only one question per
          strength it's a rough estimate, so don't read too much into it.</p></details>
        <p class="note" id="sendStatus">${!RESULTS_URL ? 'Nothing is sent anywhere.' : S.share ? '' : "Nothing has been sent. If you'd like to help out, you can still add your anonymous answers below."}</p>
        <p>${RESULTS_URL && !S.share ? '<button type="button" class="jspsych-btn" id="shareNow">Add my anonymous answers</button>' : ''}
          <button type="button" class="jspsych-btn" id="copyResults">Copy my results</button></p>
        <p class="note"><a href="${PROJECT_URL}">Back to the project page</a></p>
      </div>`;
  }

  timeline.push({
    type: jsPsychHtmlButtonResponse,
    stimulus: resultsHtml,
    choices: ['Take the test again'],
    on_load: () => {
      jsPsych.progressBar.progress = 1;
      const status = document.getElementById('sendStatus');
      const send = async () => {
        if (S.sent) return;
        S.sent = true;
        status.textContent = 'Sending your anonymous answers…';
        const err = await submit(payload());
        status.textContent = !err ? 'Sent! Thank you, your answers are now part of the study.'
          : err === 'offline' ? "Couldn't reach the server. Your answers are saved in this browser and will be sent the next time you open this page."
          : `The server didn't accept your answers (${err}). They're saved in this browser and will be tried again the next time you open this page.`;
        if (!err) compare(status);
      };
      if (RESULTS_URL && S.share) send();
      const shareNow = document.getElementById('shareNow');
      if (shareNow) shareNow.onclick = () => { shareNow.remove(); send(); };
      const copy = document.getElementById('copyResults');
      copy.onclick = async () => {
        try { await navigator.clipboard.writeText(JSON.stringify(payload(), null, 1)); copy.textContent = 'Copied'; }
        catch (e) { copy.textContent = 'Your browser blocked copying'; }
      };
    },
    on_finish: () => location.reload()
  });

  if (RESULTS_URL) flush();        // retry any earlier send that did not arrive
  jsPsych.run(timeline);
})();
