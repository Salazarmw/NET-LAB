/**
 * games.js
 * ─────────────────────────────────────────────────────────────────
 * Net-Lab Game Engine
 * Responsibilities:
 *   - Game lifecycle  : startGame() → nextQuestion() → checkAnswer() → endGame()
 *   - Timer           : updateTimer() with SVG ring feedback
 *   - Scoring         : base points + speed bonus + streak bonus
 *   - Question generators for each of the 3 mini-games:
 *       · genBinaryQ()  – Decimal ↔ Binary converter
 *       · genSubnetQ()  – Subnetting (hosts or block size)
 *       · genBinIPQ()   – Binary string → dotted-decimal IP
 *   - DOM rendering   : question display, MC buttons, feedback banner
 * ─────────────────────────────────────────────────────────────────
 * Dependencies (must load before this file):
 *   - utils.js  → rand(), shuffle()
 * ─────────────────────────────────────────────────────────────────
 */

"use strict";

/* ================================================================
   1. CONSTANTS
================================================================ */

/** Metadata displayed in the game HUD header. */
const GAME_META = {
  binary: { title: "EL CONVERSOR VELOZ", icon: "⚡" },
  subnet: { title: "MAESTRO DEL SUBNETEO", icon: "🌐" },
  binip: { title: "BINARIO A IP", icon: "🔢" },
};

/**
 * Subnetting reference table.
 * cidr  = prefix length
 * hosts = usable host count  (2^hostBits − 2)
 * block = block size          (2^hostBits)
 */
const SUBNET_TABLE = [
  { cidr: 16, hosts: 65534, block: 1 },
  { cidr: 22, hosts: 1022, block: 4 },
  { cidr: 23, hosts: 510, block: 2 },
  { cidr: 24, hosts: 254, block: 1 },
  { cidr: 25, hosts: 126, block: 128 },
  { cidr: 26, hosts: 62, block: 64 },
  { cidr: 27, hosts: 30, block: 32 },
  { cidr: 28, hosts: 14, block: 16 },
  { cidr: 29, hosts: 6, block: 8 },
  { cidr: 30, hosts: 2, block: 4 },
];

/** Distractor pools for subnet MC options */
const WRONG_HOSTS_POOL = [
  2, 6, 14, 30, 62, 126, 254, 510, 1022, 2046, 4094, 65534,
];
const WRONG_BLOCKS_POOL = [1, 2, 4, 8, 16, 32, 64, 128, 256];

/** Points awarded for a correct answer */
const BASE_SCORE = 100;
const STREAK_BONUS = 50; // awarded when streak >= 3
const SPEED_FACTOR = 10; // multiplied by seconds remaining

/** Timer duration in seconds */
const TIMER_SECONDS = 10;

/** Lives per game session */
const TOTAL_LIVES = 3;

/** SVG ring circumference (r=30, C = 2πr ≈ 188) */
const RING_CIRCUMFERENCE = 188;

/* ================================================================
   2. GAME STATE
================================================================ */

/**
 * Mutable game state object.
 * Reset to defaults via resetState() at the start of every game.
 */
let gameState = createDefaultState();

function createDefaultState() {
  return {
    type: null, // 'binary' | 'subnet' | 'binip'
    score: 0,
    streak: 0,
    lives: TOTAL_LIVES,
    timer: TIMER_SECONDS,
    interval: null, // setInterval handle
    answered: false,
    totalQ: 0,
    correct: 0,
    answer: null, // expected answer for current question (string)
    question: null, // full question object
  };
}

/* ================================================================
   3. GAME LIFECYCLE
================================================================ */

/**
 * Entry point: initialises state, hides selector, shows arena,
 * and renders the first question.
 * @param {string} type - One of 'binary' | 'subnet' | 'binip'
 */
function startGame(type) {
  gameState = createDefaultState();
  gameState.type = type;

  // UI transitions
  document.getElementById("gameSelector").style.display = "none";
  document.getElementById("gameArena").classList.add("visible");
  document.getElementById("gameOverScreen").classList.remove("show");
  document.getElementById("questionArea").style.display = "block";

  const meta = GAME_META[type];
  document.getElementById("gameTitleDisplay").textContent =
    `${meta.icon} ${meta.title}`;

  updateHUD();
  nextQuestion();
}

/**
 * Returns player to the game selector, cleaning up any running timer.
 */
function exitGame() {
  clearInterval(gameState.interval);
  gameState.type = null;

  document.getElementById("gameArena").classList.remove("visible");
  document.getElementById("gameSelector").style.display = "block";
  document.getElementById("gameOverScreen").classList.remove("show");
}

/**
 * Restarts the same game type without going back to the selector.
 */
function restartGame() {
  const type = gameState.type;
  document.getElementById("gameOverScreen").classList.remove("show");
  document.getElementById("questionArea").style.display = "block";
  startGame(type);
}

/* ================================================================
   4. TIMER
================================================================ */

/**
 * Resets the visual timer to full and starts a new interval.
 * Also resets the answered flag so the next question can be submitted.
 */
function resetTimer() {
  clearInterval(gameState.interval);

  gameState.timer = TIMER_SECONDS;
  gameState.answered = false;

  // Reset SVG ring
  const ring = document.getElementById("timerRing");
  const text = document.getElementById("timerText");
  ring.style.strokeDashoffset = 0;
  ring.style.stroke = "var(--cyan)";
  text.textContent = TIMER_SECONDS;
  text.style.color = "var(--cyan)";

  gameState.interval = setInterval(updateTimer, 1000);
}

/**
 * Called every second by setInterval.
 * Decrements the timer, updates the SVG ring, and handles timeout.
 */
function updateTimer() {
  gameState.timer--;
  const t = gameState.timer;

  // SVG progress ring
  const ring = document.getElementById("timerRing");
  const text = document.getElementById("timerText");
  const offset = RING_CIRCUMFERENCE - (t / TIMER_SECONDS) * RING_CIRCUMFERENCE;

  ring.style.strokeDashoffset = offset;
  text.textContent = t;

  // Colour urgency
  if (t <= 3) {
    ring.style.stroke = "var(--red)";
    text.style.color = "var(--red)";
  } else if (t <= 6) {
    ring.style.stroke = "var(--orange)";
    text.style.color = "var(--orange)";
  } else {
    ring.style.stroke = "var(--cyan)";
    text.style.color = "var(--cyan)";
  }

  // Time-out handling
  if (t <= 0) {
    clearInterval(gameState.interval);
    if (!gameState.answered) {
      gameState.streak = 0;
      showFeedback(`⏱ TIEMPO — era: ${gameState.answer}`, false);
      setTimeout(() => {
        if (gameState.type) nextQuestion();
      }, 1800);
    }
  }
}

/* ================================================================
   5. QUESTION GENERATORS
================================================================ */

/**
 * Game A — El Conversor Veloz
 * Randomly asks either Dec→Bin or Bin→Dec for a number 0-255.
 * @returns {QuestionObject}
 */
function genBinaryQ() {
  const n = rand(0, 255);
  const mode = Math.random() < 0.5 ? "dec2bin" : "bin2dec";

  if (mode === "dec2bin") {
    return {
      label: "DECIMAL → BINARIO",
      main: n.toString(),
      hint: "Escribe el equivalente en Base 2 (8 bits)",
      answer: n.toString(2).padStart(8, "0"),
      input: "text",
      placeholder: "ej: 11000000",
    };
  }

  // bin2dec
  return {
    label: "BINARIO → DECIMAL",
    main: n.toString(2).padStart(8, "0"),
    hint: "Escribe el equivalente en Base 10",
    answer: n.toString(),
    input: "text",
    placeholder: "ej: 192",
  };
}

/**
 * Picks 3 wrong host values from the reference pool (excluding the correct one).
 * @param {number} correct
 * @returns {string[]}
 */
function getWrongHosts(correct) {
  return pickDistractors(WRONG_HOSTS_POOL, correct, 3);
}

/**
 * Picks 3 wrong block sizes from the reference pool (excluding the correct one).
 * @param {number} correct
 * @returns {string[]}
 */
function getWrongBlocks(correct) {
  return pickDistractors(WRONG_BLOCKS_POOL, correct, 3);
}

/**
 * Generic distractor picker — returns n unique items from pool
 * that are not equal to the correct value.
 * @param {number[]} pool
 * @param {number}   correct
 * @param {number}   count
 * @returns {string[]}
 */
function pickDistractors(pool, correct, count) {
  const filtered = pool.filter((x) => x !== correct);
  const chosen = [];

  while (chosen.length < count) {
    const candidate = filtered[rand(0, filtered.length - 1)];
    if (!chosen.includes(candidate)) chosen.push(candidate);
  }

  return chosen.map(String);
}

/**
 * Game B — Maestro del Subneteo
 * Randomly asks either the number of usable hosts or the block size
 * for a random CIDR subnet, with 4 multiple-choice options.
 * @returns {QuestionObject}
 */
function genSubnetQ() {
  const sub = SUBNET_TABLE[rand(0, SUBNET_TABLE.length - 1)];
  const ip = `${rand(1, 223)}.${rand(0, 255)}.${rand(0, 255)}.0`;
  const mode = Math.random() < 0.5 ? "hosts" : "block";

  if (mode === "hosts") {
    const correctAns = sub.hosts.toString();
    return {
      label: "SUBNETTING — HOSTS ÚTILES",
      main: `${ip}/${sub.cidr}`,
      hint: "¿Cuántos hosts útiles tiene esta subred?",
      answer: correctAns,
      input: "mc",
      options: shuffle([correctAns, ...getWrongHosts(sub.hosts)]),
    };
  }

  // block size
  const correctAns = sub.block.toString();
  return {
    label: "SUBNETTING — SALTO DE RED",
    main: `${ip}/${sub.cidr}`,
    hint: "¿Cuál es el salto (block size) de esta subred?",
    answer: correctAns,
    input: "mc",
    options: shuffle([correctAns, ...getWrongBlocks(sub.block)]),
  };
}

/**
 * Game C — Binario a IP
 * Displays a full 32-bit IPv4 address in binary (octet.octet…)
 * and the player must type the dotted-decimal version.
 * @returns {QuestionObject}
 */
function genBinIPQ() {
  const octets = [rand(1, 254), rand(0, 255), rand(0, 255), rand(0, 255)];
  return {
    label: "BINARIO → DIRECCIÓN IPv4",
    main: octets.map((o) => o.toString(2).padStart(8, "0")).join("."),
    hint: "Escribe la dirección en decimal punteado",
    answer: octets.join("."),
    input: "text",
    placeholder: "ej: 192.168.1.1",
  };
}

/* ================================================================
   6. QUESTION FLOW
================================================================ */

/**
 * Generates and renders the next question for the current game type.
 * Resets the timer and clears any previous feedback.
 */
function nextQuestion() {
  clearFeedback();
  gameState.answered = false;
  gameState.totalQ++;

  // Generate question based on active game
  const generators = {
    binary: genBinaryQ,
    subnet: genSubnetQ,
    binip: genBinIPQ,
  };
  const q = generators[gameState.type]();

  gameState.question = q;
  gameState.answer = q.answer;

  // Render question text
  document.getElementById("questionLabel").textContent = q.label;
  document.getElementById("questionMain").textContent = q.main;
  document.getElementById("questionHint").textContent = q.hint ?? "";

  const answerInput = document.getElementById("answerInput");
  const mcOptions = document.getElementById("mcOptions");
  const submitBtn = document.getElementById("submitBtn");

  if (q.input === "text") {
    // Free-text answer (binary & bin-ip games)
    answerInput.style.display = "block";
    answerInput.value = "";
    answerInput.className = "answer-input";
    answerInput.placeholder = q.placeholder ?? "Tu respuesta...";
    mcOptions.style.display = "none";
    submitBtn.style.display = "block";
    setTimeout(() => answerInput.focus(), 50);
  } else {
    // Multiple-choice answer (subnet game)
    answerInput.style.display = "none";
    submitBtn.style.display = "none";
    mcOptions.style.display = "grid";
    mcOptions.innerHTML = q.options
      .map(
        (opt) =>
          `<button class="mc-btn" onclick="selectMC('${opt}')">${opt}</button>`,
      )
      .join("");
  }

  resetTimer();
}

/* ================================================================
   7. ANSWER CHECKING
================================================================ */

/**
 * Handles Enter key in the text input to submit an answer.
 * @param {KeyboardEvent} event
 */
function handleEnter(event) {
  if (event.key === "Enter") checkAnswer();
}

/**
 * Handles a multiple-choice selection.
 * Disables all options and highlights correct / wrong.
 * @param {string} selected - The option text that was clicked
 */
function selectMC(selected) {
  if (gameState.answered) return;

  clearInterval(gameState.interval);
  gameState.answered = true;

  // Visual feedback on buttons
  document.querySelectorAll(".mc-btn").forEach((btn) => {
    btn.disabled = true;
    const val = btn.textContent.trim();
    if (val === gameState.answer) btn.classList.add("correct-ans");
    else if (val === selected) btn.classList.add("wrong-ans");
  });

  handleResult(selected === gameState.answer);
}

/**
 * Checks the free-text answer input against the expected answer.
 * Case-insensitive and trims whitespace.
 */
function checkAnswer() {
  if (gameState.answered) return;

  const input = document.getElementById("answerInput");
  const val = input.value.trim().replace(/\s/g, "");
  if (!val) return;

  clearInterval(gameState.interval);
  gameState.answered = true;

  const isCorrect = val.toLowerCase() === gameState.answer.toLowerCase();
  input.classList.add(isCorrect ? "correct" : "wrong");
  handleResult(isCorrect);
}

/**
 * Central result handler.
 * Updates score, streak, lives, triggers feedback, and queues next question.
 * @param {boolean} isCorrect
 */
function handleResult(isCorrect) {
  if (isCorrect) {
    gameState.streak++;
    const bonus =
      Math.floor(gameState.timer * SPEED_FACTOR) +
      (gameState.streak >= 3 ? STREAK_BONUS : 0);
    gameState.score += BASE_SCORE + bonus;
    gameState.correct++;

    const streakMsg = gameState.streak >= 3 ? " 🔥 STREAK BONUS!" : "";
    showFeedback(`✓ CORRECTO! +${BASE_SCORE + bonus} pts${streakMsg}`, true);
  } else {
    gameState.streak = 0;
    showFeedback(`✕ INCORRECTO — era: ${gameState.answer}`, false);
  }

  updateHUD();

  // Lives check on wrong answer
  if (!isCorrect) {
    gameState.lives--;
    if (gameState.lives <= 0) {
      setTimeout(endGame, 1800);
      return;
    }
  }

  setTimeout(() => {
    if (gameState.type) nextQuestion();
  }, 1500);
}

/* ================================================================
   8. HUD & FEEDBACK
================================================================ */

/** Syncs the score and streak counters in the HUD. */
function updateHUD() {
  document.getElementById("hudScore").textContent = gameState.score;
  const streak = gameState.streak;
  const el = document.getElementById("hudStreak");
  el.textContent = streak >= 5 ? `${streak}🔥` : streak;
  el.className = `hud-value${streak >= 5 ? " streak-fire" : ""}`;
}

/**
 * Shows a feedback banner with a success or error style.
 * @param {string}  msg      - Message to display
 * @param {boolean} correct  - True for green success, false for red error
 */
function showFeedback(msg, correct) {
  const banner = document.getElementById("feedbackBanner");
  banner.textContent = msg;
  banner.className = `feedback-banner show ${correct ? "correct-fb" : "wrong-fb"}`;
}

/** Hides the feedback banner without removing it from the DOM. */
function clearFeedback() {
  document.getElementById("feedbackBanner").className = "feedback-banner";
}

/* ================================================================
   9. GAME OVER
================================================================ */

/**
 * Stops the timer, hides the question area, and renders the
 * game-over screen with final score, stars, and accuracy.
 */
function endGame() {
  clearInterval(gameState.interval);

  document.getElementById("questionArea").style.display = "none";
  document.getElementById("gameOverScreen").classList.add("show");

  const accuracy =
    gameState.totalQ > 0
      ? ((gameState.correct / gameState.totalQ) * 100).toFixed(0)
      : 0;

  const stars = accuracy >= 80 ? "⭐⭐⭐" : accuracy >= 50 ? "⭐⭐" : "⭐";

  document.getElementById("finalScore").textContent = gameState.score;
  document.getElementById("finalStars").textContent = stars;
  document.getElementById("finalDetails").textContent =
    `${gameState.correct}/${gameState.totalQ} correctas · Precisión: ${accuracy}%`;
}
