/**
 * analyzer.js
 * ─────────────────────────────────────────────────────────────────
 * IPv4 Analyzer module.
 * Responsibilities:
 *   - Real-time input validation via regex
 *   - Address classification (Class A/B/C/D/E)
 *   - Address type detection (Public / Private RFC-1918 / Reserved)
 *   - Network ID and Broadcast calculation
 *   - Binary visualizer rendering
 *   - Results card rendering
 * ─────────────────────────────────────────────────────────────────
 */

"use strict";

/* ----------------------------------------------------------------
   Constants & lookup tables
---------------------------------------------------------------- */

/** Strict IPv4 regex — four octets of 1–3 digits each. */
const IPV4_REGEX = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;

/**
 * Class metadata keyed by first-octet range.
 * Each entry carries the default mask, CIDR prefix and host/net bit split.
 */
const CLASS_TABLE = [
  // { test: fn, cls, mask, cidr, bits: [netBits, hostBits] }
  { test: (o) => o === 0, cls: "A*", mask: "0.0.0.0", cidr: "/0", bits: null },
  { test: (o) => o === 127, cls: "A*", mask: "—", cidr: "—", bits: null },
  {
    test: (o) => o >= 1 && o <= 126,
    cls: "A",
    mask: "255.0.0.0",
    cidr: "/8",
    bits: [8, 24],
  },
  {
    test: (o) => o >= 128 && o <= 191,
    cls: "B",
    mask: "255.255.0.0",
    cidr: "/16",
    bits: [16, 16],
  },
  {
    test: (o) => o >= 192 && o <= 223,
    cls: "C",
    mask: "255.255.255.0",
    cidr: "/24",
    bits: [24, 8],
  },
  {
    test: (o) => o >= 224 && o <= 239,
    cls: "D",
    mask: "—",
    cidr: "—",
    bits: null,
  },
  { test: (o) => o >= 240, cls: "E", mask: "—", cidr: "—", bits: null },
];

/* ----------------------------------------------------------------
   Validation
---------------------------------------------------------------- */

/**
 * Returns true if the string is a syntactically and semantically
 * valid IPv4 address (each octet 0–255).
 * @param {string} ip
 * @returns {boolean}
 */
function isValidIPv4(ip) {
  const match = IPV4_REGEX.exec(ip);
  if (!match) return false;
  for (let i = 1; i <= 4; i++) {
    if (parseInt(match[i], 10) > 255) return false;
  }
  return true;
}

/* ----------------------------------------------------------------
   Classification helpers
---------------------------------------------------------------- */

/**
 * Returns class metadata for a given first octet.
 * @param {number} firstOctet
 * @returns {{ cls: string, mask: string, cidr: string, bits: number[]|null }}
 */
function getClassInfo(firstOctet) {
  return (
    CLASS_TABLE.find((row) => row.test(firstOctet)) ?? {
      cls: "?",
      mask: "—",
      cidr: "—",
      bits: null,
    }
  );
}

/**
 * Identifies whether an IP is Public, Private (RFC 1918), or one of
 * several reserved ranges (Loopback, APIPA, Multicast, Class-E…).
 * @param {number[]} octets - Four-element array [a, b, c, d]
 * @returns {{ type: string, badge: string }}
 */
function getAddressType(octets) {
  const [a, b] = octets;

  if (a === 127) return { type: "Loopback", badge: "badge-loopback" };
  if (a === 10) return { type: "Privada (RFC 1918)", badge: "badge-private" };
  if (a === 172 && b >= 16 && b <= 31)
    return { type: "Privada (RFC 1918)", badge: "badge-private" };
  if (a === 192 && b === 168)
    return { type: "Privada (RFC 1918)", badge: "badge-private" };
  if (a === 169 && b === 254)
    return { type: "APIPA / Link-Local", badge: "badge-reserved" };
  if (a >= 224 && a <= 239)
    return { type: "Multicast", badge: "badge-reserved" };
  if (a >= 240) return { type: "Reservada (Clase E)", badge: "badge-reserved" };
  if (a === 0) return { type: "Red Reservada", badge: "badge-reserved" };
  if (a === 255) return { type: "Broadcast Global", badge: "badge-reserved" };

  return { type: "Pública", badge: "badge-public" };
}

/**
 * Calculates Network ID and Broadcast address using the default
 * classful mask derived from the CIDR prefix.
 * @param {number[]} octets
 * @param {string}   cidr  - e.g. '/8', '/16', '/24'
 * @returns {{ network: string, broadcast: string } | null}
 */
function calcNetworkAndBroadcast(octets, cidr) {
  if (!cidr || cidr === "—") return null;

  const prefix = parseInt(cidr.replace("/", ""), 10);
  const ipInt =
    ((octets[0] << 24) | (octets[1] << 16) | (octets[2] << 8) | octets[3]) >>>
    0;
  const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
  const net = (ipInt & mask) >>> 0;
  const bcast = (net | (~mask >>> 0)) >>> 0;

  const toOctets = (n) =>
    [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join(".");

  return { network: toOctets(net), broadcast: toOctets(bcast) };
}

/* ----------------------------------------------------------------
   Rendering helpers
---------------------------------------------------------------- */

/**
 * Renders 32 individual bit cells into #bitVisualizer, grouped
 * by octet with dot separators.
 * @param {number[]} octets
 */
function renderBitVisualizer(octets) {
  const container = document.getElementById("bitVisualizer");
  container.innerHTML = "";

  octets.forEach((octet, idx) => {
    // Bit group for this octet
    const group = document.createElement("div");
    group.className = "bit-group";

    octet
      .toString(2)
      .padStart(8, "0")
      .split("")
      .forEach((bit) => {
        const cell = document.createElement("div");
        cell.className = `bit-cell ${bit === "1" ? "bit-1" : "bit-0"}`;
        cell.textContent = bit;
        group.appendChild(cell);
      });

    container.appendChild(group);

    // Dot separator between octets
    if (idx < 3) {
      const sep = document.createElement("div");
      sep.className = "bit-sep";
      sep.textContent = ".";
      container.appendChild(sep);
    }
  });
}

/**
 * Builds the result data grid from analysis results.
 * @param {number[]} octets
 * @param {{ cls, mask, cidr }} classInfo
 * @param {{ type, badge }} addrType
 * @param {{ network, broadcast } | null} nbInfo
 * @returns {string} HTML string for #resultGrid
 */
function buildResultGrid(octets, classInfo, addrType, nbInfo) {
  const items = [
    {
      label: "Clase de Red",
      value: `Clase ${classInfo.cls}`,
      color: "yellow",
      sub:
        classInfo.cls === "D"
          ? "Multicast"
          : classInfo.cls === "E"
            ? "Experimental"
            : classInfo.cls === "A"
              ? "Primer octeto: 1–126"
              : classInfo.cls === "B"
                ? "Primer octeto: 128–191"
                : classInfo.cls === "C"
                  ? "Primer octeto: 192–223"
                  : "",
    },
    {
      label: "Máscara por Defecto",
      value: classInfo.mask,
      color: "",
      sub: `CIDR: ${classInfo.cidr}`,
    },
    {
      label: "Tipo de Dirección",
      badge: `<span class="type-badge ${addrType.badge}">${addrType.type}</span>`,
    },
    {
      label: "Representación Binaria",
      value: octets.map((o) => o.toString(2).padStart(8, "0")).join("."),
      color: "orange",
      small: true,
    },
  ];

  if (nbInfo) {
    items.push({ label: "ID de Red", value: nbInfo.network, color: "green" });
    items.push({ label: "Broadcast", value: nbInfo.broadcast, color: "red" });
  }

  return items
    .map(
      (item) => `
    <div class="result-item">
      <div class="result-label">${item.label}</div>
      ${
        item.badge
          ? `<div>${item.badge}</div>`
          : `<div class="result-value ${item.color ?? ""}"
               style="${item.small ? "font-size:0.75rem;letter-spacing:0" : ""}">
             ${item.value}
           </div>`
      }
      ${item.sub ? `<div class="result-sub">${item.sub}</div>` : ""}
    </div>
  `,
    )
    .join("");
}

/* ----------------------------------------------------------------
   Public API — called from HTML via oninput / onclick
---------------------------------------------------------------- */

/**
 * Main analysis entry point. Called on every keystroke in #ipInput.
 * Validates the IP and, if valid, runs full analysis and renders
 * the results panel.
 * @param {string} rawValue - Current value of the text input
 */
function analyzeIP(rawValue) {
  const input = document.getElementById("ipInput");
  const icon = document.getElementById("validateIcon");
  const container = document.getElementById("resultContainer");
  const grid = document.getElementById("resultGrid");

  // --- Empty input ---
  if (!rawValue) {
    input.className = "ip-input";
    icon.textContent = "○";
    icon.style.color = "var(--text-muted)";
    container.style.display = "none";
    return;
  }

  // --- Invalid IP ---
  if (!isValidIPv4(rawValue)) {
    input.className = "ip-input invalid";
    icon.textContent = "✕";
    icon.style.color = "var(--red)";
    container.style.display = "none";
    return;
  }

  // --- Valid IP — run analysis ---
  input.className = "ip-input valid";
  icon.textContent = "✓";
  icon.style.color = "var(--green)";

  const octets = rawValue.split(".").map(Number);
  const classInfo = getClassInfo(octets[0]);
  const addrType = getAddressType(octets);
  const nbInfo = calcNetworkAndBroadcast(octets, classInfo.cidr);

  renderBitVisualizer(octets);
  grid.innerHTML = buildResultGrid(octets, classInfo, addrType, nbInfo);
  container.style.display = "block";
}

/**
 * Loads a pre-defined example IP address into the input and
 * triggers the analyzer immediately.
 * @param {string} ip
 */
function loadExample(ip) {
  const input = document.getElementById("ipInput");
  input.value = ip;
  analyzeIP(ip);
}

/* ----------------------------------------------------------------
   Initialization
---------------------------------------------------------------- */
window.addEventListener("DOMContentLoaded", () => {
  loadExample("192.168.1.100");
});
