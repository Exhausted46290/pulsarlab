/* ─────────────────────────────────────────────
   PulsarLab — game.js
   Pulsar guessing game: hear the audio, pick the matching residual plot
───────────────────────────────────────────── */

const GAME_POOL = [
  { name:"J1713+0747", image:"images/01_J1713+0747_residuals.png", audio:"audio/J1713+0747.wav" },
  { name:"J1909-3744", image:"images/02_J1909-3744_residuals.png", audio:"audio/J1909-3744.wav" },
  { name:"J0030+0451", image:"images/03_J0030+0451_residuals.png", audio:"audio/J0030+0451.wav" },
  { name:"J0613-0200", image:"images/04_J0613-0200_residuals.png", audio:"audio/J0613-0200.wav" },
  { name:"J1012+5307", image:"images/05_J1012+5307_residuals.png", audio:"audio/J1012+5307.wav" },
  { name:"J1643-1224", image:"images/06_J1643-1224_residuals.png", audio:"audio/J1643-1224.wav" },
  { name:"J0636+5128", image:"images/07_J0636+5128_residuals.png", audio:"audio/J0636+5128.wav" },
  { name:"J2317+1439", image:"images/08_J2317+1439_residuals.png", audio:"audio/J2317+1439.wav" },
  { name:"J1600-3053", image:"images/09_J1600-3053_residuals.png", audio:"audio/J1600-3053.wav" },
  { name:"B1855+09",   image:"images/10_B1855+09_residuals.png",   audio:"audio/B1855+09.wav"   }
];

const TOTAL_ROUNDS = 5;

let state = {
  round: 0,
  score: 0,
  choices: [],
  answer: null,
  audio: null,
  answered: false
};

/* ─── Build the game DOM ─── */
function buildGameDOM() {
  const root = document.getElementById('gameRoot');
  if (!root) return;
  root.innerHTML = `
    <div class="game-hud">
      <span class="g-score">Score: <b id="gScore">0</b> / <b id="gTotal">0</b></span>
      <span>Round <b id="gRound">1</b> of ${TOTAL_ROUNDS}</span>
    </div>
    <div class="game-play-wrap">
      <button class="game-play-btn" id="gPlayBtn" disabled>
        <span class="play-icon">▶</span>
        <span id="gPlayLabel">Play Mystery Pulsar</span>
      </button>
      <p style="color:var(--text2);font-size:0.8rem;margin-top:0.6rem;" id="gHint">Loading round…</p>
    </div>
    <div class="game-choices" id="gChoices"></div>
    <div class="game-result" id="gResult" style="display:none"></div>
    <button class="next-btn" id="gNextBtn" style="display:none">Next Round →</button>
    <div class="game-final" id="gFinal" style="display:none">
      <h3>Final Score</h3>
      <div class="final-score"><span id="gFinalScore">0</span><span> / ${TOTAL_ROUNDS}</span></div>
      <p id="gFinalMsg" style="margin:0.5rem 0 1.5rem;"></p>
      <button class="play-again-btn" id="gPlayAgain">Play Again</button>
    </div>
  `;
  document.getElementById('gNextBtn').addEventListener('click', nextRound);
  document.getElementById('gPlayAgain').addEventListener('click', startGame);
  document.getElementById('gPlayBtn').addEventListener('click', playAudio);
  startGame();
}

/* ─── Shuffle helper ─── */
function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/* ─── Start / reset game ─── */
function startGame() {
  state.round = 0;
  state.score = 0;
  document.getElementById('gFinal').style.display = 'none';
  document.getElementById('gNextBtn').style.display = 'none';
  document.getElementById('gResult').style.display = 'none';
  updateHUD();
  newRound();
}

/* ─── Set up a round ─── */
function newRound() {
  state.answered = false;
  if (state.audio) { state.audio.pause(); state.audio = null; }

  // Pick 4 unique pulsars; one is the answer
  const pool    = shuffle(GAME_POOL).slice(0, 4);
  const answerP = pool[Math.floor(Math.random() * 4)];

  state.choices = pool;
  state.answer  = answerP;
  state.audio   = new Audio(answerP.audio);
  state.audio.addEventListener('ended', () => {
    document.getElementById('gPlayLabel').textContent = 'Play Again';
    document.getElementById('gPlayBtn').disabled = false;
  });

  // Render choices
  const choicesEl = document.getElementById('gChoices');
  choicesEl.innerHTML = '';
  pool.forEach(p => {
    const btn = document.createElement('button');
    btn.className = 'gchoice';
    btn.dataset.name = p.name;
    btn.innerHTML = `<img src="${p.image}" alt="${p.name}" loading="lazy"><div class="gchoice-label">${p.name}</div>`;
    btn.addEventListener('click', () => handleGuess(p, btn));
    choicesEl.appendChild(btn);
  });

  // Reset UI
  document.getElementById('gResult').style.display = 'none';
  document.getElementById('gNextBtn').style.display = 'none';
  document.getElementById('gPlayBtn').disabled = false;
  document.getElementById('gPlayLabel').textContent = 'Play Mystery Pulsar';
  document.getElementById('gHint').textContent = 'Press play, then click the graph you think matches.';
  updateHUD();
}

/* ─── Play the mystery audio ─── */
function playAudio() {
  if (!state.audio) return;
  const btn = document.getElementById('gPlayBtn');
  btn.disabled = true;
  document.getElementById('gPlayLabel').textContent = 'Playing…';
  document.getElementById('gHint').textContent = 'Listen carefully — the rhythm and texture vary between pulsars.';

  state.audio.currentTime = 0;
  state.audio.play().then(() => {
    // Re-enable after 0.5s so they can replay while it's playing
    setTimeout(() => { btn.disabled = false; document.getElementById('gPlayLabel').textContent = 'Play Again'; }, 500);
  }).catch(() => {
    btn.disabled = false;
    document.getElementById('gPlayLabel').textContent = 'Play Mystery Pulsar';
  });
}

/* ─── Handle a guess ─── */
function handleGuess(pulsar, btn) {
  if (state.answered) return;
  state.answered = true;

  const correct = pulsar.name === state.answer.name;
  if (correct) state.score++;

  // Highlight all choices
  document.querySelectorAll('.gchoice').forEach(c => {
    c.disabled = true;
    if (c.dataset.name === state.answer.name) c.classList.add('correct');
    else if (c.dataset.name === pulsar.name && !correct) c.classList.add('wrong');
  });

  // Show result
  const resultEl = document.getElementById('gResult');
  resultEl.style.display = 'block';
  resultEl.className = 'game-result ' + (correct ? 'correct' : 'wrong');
  resultEl.textContent = correct
    ? `Correct! That was ${state.answer.name} — the ${getAnswerNick(state.answer.name)}.`
    : `Not quite. That was ${state.answer.name}. Keep listening for the unique texture!`;

  state.round++;
  updateHUD();

  if (state.round >= TOTAL_ROUNDS) {
    setTimeout(showFinal, 1400);
  } else {
    document.getElementById('gNextBtn').style.display = 'block';
  }
}

/* ─── Show final screen ─── */
function showFinal() {
  document.getElementById('gChoices').innerHTML = '';
  document.getElementById('gResult').style.display = 'none';
  document.getElementById('gNextBtn').style.display = 'none';
  document.getElementById('gPlayBtn').disabled = true;

  const final = document.getElementById('gFinal');
  document.getElementById('gFinalScore').textContent = state.score;
  const msgs = [
    "Keep listening — every round trains your ear!",
    "Good start! Each pulsar has a unique voice.",
    "Nice work! You're developing an astronomer's ear.",
    "Impressive! You're reading the cosmos by ear.",
    "Outstanding! You could work at a radio telescope!"
  ];
  document.getElementById('gFinalMsg').textContent = msgs[state.score] || msgs[4];
  final.style.display = 'block';

  gsap.from(final, { opacity: 0, y: 20, duration: 0.6, ease: 'power2.out' });
}

/* ─── Update HUD ─── */
function updateHUD() {
  document.getElementById('gScore').textContent = state.score;
  document.getElementById('gTotal').textContent = state.round;
  document.getElementById('gRound').textContent = Math.min(state.round + 1, TOTAL_ROUNDS);
}

/* ─── Next round ─── */
function nextRound() {
  document.getElementById('gNextBtn').style.display = 'none';
  newRound();
}

/* ─── Nicknames lookup ─── */
function getAnswerNick(name) {
  const nicks = {
    "J1713+0747":"Gold Standard","J1909-3744":"Atomic Clock",
    "J0030+0451":"Nearby Neighbor","J0613-0200":"Reliable Binary",
    "J0636+5128":"Speed Demon","J1643-1224":"Noisy Drifter",
    "J1012+5307":"Binary Benchmark","J2317+1439":"Long Listener",
    "J1600-3053":"Southern Anchor","B1855+09":"Pioneer"
  };
  return nicks[name] || name;
}

/* ─── Init ─── */
buildGameDOM();
