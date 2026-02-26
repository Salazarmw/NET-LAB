/**
 * utils.js
 * ─────────────────────────────────────────────────────────────────
 * Shared utility functions used across the application.
 * Responsibilities:
 *   - Live clock rendering in the header
 *   - Tab / section navigation
 *   - General-purpose random number helper
 *   - Array shuffle (Fisher-Yates)
 * ─────────────────────────────────────────────────────────────────
 */

"use strict";

/* ----------------------------------------------------------------
   Clock — updates #clock every second
---------------------------------------------------------------- */
function clockTick() {
  const el = document.getElementById("clock");
  if (el) {
    el.textContent = new Date().toLocaleTimeString("es-CR", { hour12: false });
  }
}

setInterval(clockTick, 1000);
clockTick(); // immediate first tick

/* ----------------------------------------------------------------
   Navigation — show/hide main sections and highlight active tab
---------------------------------------------------------------- */
/**
 * @param {string} name - Section identifier ('analyzer' | 'netlab')
 */
function showSection(name) {
  document
    .querySelectorAll(".section")
    .forEach((s) => s.classList.remove("active"));
  document
    .querySelectorAll(".nav-tab")
    .forEach((t) => t.classList.remove("active"));

  document.getElementById(`section-${name}`)?.classList.add("active");
  document.getElementById(`tab-${name}`)?.classList.add("active");
}

/* ----------------------------------------------------------------
   Math / Array helpers
---------------------------------------------------------------- */
/**
 * Returns a random integer between min and max (inclusive).
 * @param {number} min
 * @param {number} max
 * @returns {number}
 */
function rand(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

/**
 * Shuffles an array in-place using the Fisher-Yates algorithm
 * and returns a new array (non-mutating).
 * @param {Array} arr
 * @returns {Array}
 */
function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = rand(0, i);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
