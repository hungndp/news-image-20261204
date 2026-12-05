// news-image-20261204 — v2 rebuild, fresh authoring in this session.
// Sums up Friday 4 December 2026 world news in ONE 1024x1024 PNG.
// Node stdlib only (node:fs/path/zlib/crypto). Own PNG encoder, own 5x7
// bitmap font, own vector scene toolkit. Rendered at 2x supersample and
// box-downsampled, finished with seeded paper grain.
// Deterministic: the only randomness is a seeded PRNG, so two runs write
// byte-identical entry.png. No network, no system fonts, no dependencies.
// Content: the 44-story audited ledger in RESEARCH.md (14 regions, 14 drawn
// scenes, 30-story ledger, world map + UTC timeline + date check).
import * as fs from "node:fs";
import * as path from "node:path";
import * as zlib from "node:zlib";
import { createHash } from "node:crypto";

// ---------------------------------------------------------------- constants
const W = 1024;
const H = 1024;
const SS = 2; // supersample factor
const SW = W * SS;
const SH = H * SS;

type RGB = [number, number, number];
const PAPER: RGB = [242, 236, 220];
const PANEL: RGB = [251, 248, 239];
const INK: RGB = [28, 35, 51];
const MUTED: RGB = [61, 61, 56];
const RED: RGB = [179, 38, 30];
const BLUE: RGB = [31, 78, 121];
const GOLD: RGB = [180, 134, 11];
const GREEN: RGB = [46, 107, 52];
const AMBER: RGB = [176, 106, 0];
const SKY: RGB = [223, 232, 242];
const WHITE: RGB = [255, 255, 255];
const CREAM: RGB = [251, 248, 239];

// Grain tuning: seeded paper grain after downsampling. Landing band for the
// family is 200-500 KB; these values were tuned by rendering and checking
// (heavier grain pushed the file past 800 KB; filter choice matters more).
const GRAIN_AMP = 4;
const GRAIN_DENSITY = 0.04;

// --------------------------------------------------------------------- PRNG
function mulberry32(a: number): () => number {
  return function (): number {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rnd = mulberry32(20261204);

// --------------------------------------------------------------------- font
// 5x7 bitmap font: each glyph is 7 rows of 5 bits (bit 4 = leftmost pixel).
const FONT: Record<string, number[]> = {
  A: [14, 17, 17, 31, 17, 17, 17],
  B: [30, 17, 17, 30, 17, 17, 30],
  C: [14, 17, 16, 16, 16, 17, 14],
  D: [30, 17, 17, 17, 17, 17, 30],
  E: [31, 16, 16, 30, 16, 16, 31],
  F: [31, 16, 16, 30, 16, 16, 16],
  G: [14, 17, 16, 23, 17, 17, 15],
  H: [17, 17, 17, 31, 17, 17, 17],
  I: [14, 4, 4, 4, 4, 4, 14],
  J: [7, 2, 2, 2, 2, 18, 12],
  K: [17, 18, 20, 24, 20, 18, 17],
  L: [16, 16, 16, 16, 16, 16, 31],
  M: [17, 27, 21, 21, 17, 17, 17],
  N: [17, 25, 21, 19, 17, 17, 17],
  O: [14, 17, 17, 17, 17, 17, 14],
  P: [30, 17, 17, 30, 16, 16, 16],
  Q: [14, 17, 17, 17, 21, 18, 13],
  R: [30, 17, 17, 30, 20, 18, 17],
  S: [15, 16, 16, 14, 1, 1, 30],
  T: [31, 4, 4, 4, 4, 4, 4],
  U: [17, 17, 17, 17, 17, 17, 14],
  V: [17, 17, 17, 17, 17, 10, 4],
  W: [17, 17, 17, 21, 21, 27, 17],
  X: [17, 17, 10, 4, 10, 17, 17],
  Y: [17, 17, 10, 4, 4, 4, 4],
  Z: [31, 1, 2, 4, 8, 16, 31],
  "0": [14, 17, 19, 21, 25, 17, 14],
  "1": [4, 12, 4, 4, 4, 4, 14],
  "2": [14, 17, 1, 6, 8, 16, 31],
  "3": [31, 2, 4, 2, 1, 17, 14],
  "4": [2, 6, 10, 18, 31, 2, 2],
  "5": [31, 16, 30, 1, 1, 17, 14],
  "6": [6, 8, 16, 30, 17, 17, 14],
  "7": [31, 1, 2, 4, 8, 8, 8],
  "8": [14, 17, 17, 14, 17, 17, 14],
  "9": [14, 17, 17, 15, 1, 2, 12],
  " ": [0, 0, 0, 0, 0, 0, 0],
  ".": [0, 0, 0, 0, 0, 12, 12],
  ",": [0, 0, 0, 0, 12, 4, 8],
  ":": [0, 12, 12, 0, 12, 12, 0],
  ";": [0, 12, 12, 0, 12, 4, 8],
  "'": [4, 4, 8, 0, 0, 0, 0],
  '"': [10, 10, 0, 0, 0, 0, 0],
  "!": [4, 4, 4, 4, 4, 0, 4],
  "?": [14, 17, 1, 2, 4, 0, 4],
  "-": [0, 0, 0, 31, 0, 0, 0],
  "+": [0, 4, 4, 31, 4, 4, 0],
  "%": [25, 25, 2, 4, 8, 19, 19],
  "/": [1, 1, 2, 4, 8, 16, 16],
  "(": [2, 4, 8, 8, 8, 4, 2],
  ")": [8, 4, 2, 2, 2, 4, 8],
  "·": [0, 0, 0, 12, 12, 0, 0],
  $: [4, 15, 20, 14, 5, 30, 4],
  "#": [10, 10, 31, 10, 31, 10, 10],
  _: [0, 0, 0, 0, 0, 0, 31],
  "=": [0, 0, 31, 0, 31, 0, 0],
};

// ------------------------------------------------------------------- canvas
// All drawing coordinates are in 1024-space; the buffer is 2048x2048 (SS=2).
const buf = new Uint8ClampedArray(SW * SH * 3);

function fillAll(c: RGB): void {
  for (let i = 0; i < SW * SH; i++) {
    buf[i * 3] = c[0];
    buf[i * 3 + 1] = c[1];
    buf[i * 3 + 2] = c[2];
  }
}

function px(x: number, y: number, c: RGB): void {
  if (x < 0 || y < 0 || x >= SW || y >= SH) return;
  const i = (y * SW + x) * 3;
  buf[i] = c[0];
  buf[i + 1] = c[1];
  buf[i + 2] = c[2];
}

// Filled rectangle; x/y/w/h in 1024-space.
function rect(x: number, y: number, w: number, h: number, c: RGB): void {
  const x0 = Math.max(0, Math.round(x * SS));
  const y0 = Math.max(0, Math.round(y * SS));
  const x1 = Math.min(SW, Math.round((x + w) * SS));
  const y1 = Math.min(SH, Math.round((y + h) * SS));
  for (let yy = y0; yy < y1; yy++) {
    let i = (yy * SW + x0) * 3;
    for (let xx = x0; xx < x1; xx++) {
      buf[i] = c[0];
      buf[i + 1] = c[1];
      buf[i + 2] = c[2];
      i += 3;
    }
  }
}

// Line of thickness t (1024 units) via sampled squares.
function line(x0: number, y0: number, x1: number, y1: number, c: RGB, t = 1): void {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) * SS));
  for (let i = 0; i <= steps; i++) {
    const sx = x0 + (dx * i) / steps;
    const sy = y0 + (dy * i) / steps;
    rect(sx - t / 2, sy - t / 2, t, t, c);
  }
}

// Filled circle; cx/cy/r in 1024-space.
function circle(cx: number, cy: number, r: number, c: RGB): void {
  const x0 = Math.floor((cx - r) * SS);
  const x1 = Math.ceil((cx + r) * SS);
  const y0 = Math.floor((cy - r) * SS);
  const y1 = Math.ceil((cy + r) * SS);
  for (let yy = y0; yy <= y1; yy++) {
    for (let xx = x0; xx <= x1; xx++) {
      const dx = (xx + 0.5) / SS - cx;
      const dy = (yy + 0.5) / SS - cy;
      if (dx * dx + dy * dy <= r * r) px(xx, yy, c);
    }
  }
}

// Ring outline; r = centre radius, t = thickness (1024 units).
function ring(cx: number, cy: number, r: number, t: number, c: RGB): void {
  const x0 = Math.floor((cx - r - t) * SS);
  const x1 = Math.ceil((cx + r + t) * SS);
  const y0 = Math.floor((cy - r - t) * SS);
  const y1 = Math.ceil((cy + r + t) * SS);
  for (let yy = y0; yy <= y1; yy++) {
    for (let xx = x0; xx <= x1; xx++) {
      const dx = (xx + 0.5) / SS - cx;
      const dy = (yy + 0.5) / SS - cy;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (Math.abs(d - r) <= t / 2) px(xx, yy, c);
    }
  }
}

// Filled polygon (scanline); pts are [x, y] in 1024-space.
function poly(pts: number[][], c: RGB): void {
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of pts) {
    minY = Math.min(minY, p[1]);
    maxY = Math.max(maxY, p[1]);
  }
  for (let yy = Math.floor(minY * SS); yy <= Math.ceil(maxY * SS); yy++) {
    const y = (yy + 0.5) / SS;
    const xs: number[] = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      if ((a[1] <= y && b[1] > y) || (b[1] <= y && a[1] > y)) {
        xs.push(a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1]));
      }
    }
    xs.sort((p, q) => p - q);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      rect(xs[k], y, xs[k + 1] - xs[k], 0.55, c);
    }
  }
}

// Vertical gradient in 1px strips.
function gradRect(x: number, y: number, w: number, h: number, c0: RGB, c1: RGB): void {
  const rows = Math.max(1, Math.round(h));
  for (let i = 0; i < rows; i++) {
    const t = rows === 1 ? 0 : i / (rows - 1);
    const c: RGB = [
      Math.round(c0[0] + (c1[0] - c0[0]) * t),
      Math.round(c0[1] + (c1[1] - c0[1]) * t),
      Math.round(c0[2] + (c1[2] - c0[2]) * t),
    ];
    rect(x, y + i, w, 1.05, c);
  }
}

// Dotted quadratic bezier arc (missile trails, trajectories).
function dottedArc(
  x0: number, y0: number, cx: number, cy: number, x1: number, y1: number, c: RGB,
): void {
  for (let t = 0; t <= 1.0001; t += 0.035) {
    const qx = (1 - t) * (1 - t) * x0 + 2 * (1 - t) * t * cx + t * t * x1;
    const qy = (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * cy + t * t * y1;
    circle(qx, qy, 1.1, c);
  }
}

// Explosion burst: hot core, warm middle, spikes.
function burst(cx: number, cy: number, r: number): void {
  circle(cx, cy, r, [255, 157, 46]);
  circle(cx, cy, r * 0.62, [255, 210, 62]);
  circle(cx, cy, r * 0.32, [255, 243, 176]);
  for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4;
    line(cx, cy, cx + Math.cos(a) * r * 1.9, cy + Math.sin(a) * r * 1.9, [255, 207, 92], 1.4);
  }
}

// Small standing figure; feetY is the baseline, s the scale.
function person(cx: number, feetY: number, s: number, shirt: RGB, skin: RGB): void {
  circle(cx, feetY - 11 * s, 2.6 * s, skin);
  rect(cx - 3.6 * s, feetY - 8.4 * s, 7.2 * s, 6 * s, shirt);
  rect(cx - 3.6 * s, feetY - 2.6 * s, 3 * s, 2.6 * s, INK);
  rect(cx + 0.6 * s, feetY - 2.6 * s, 3 * s, 2.6 * s, INK);
}

// Circle filled with horizontal colour bands (e.g. Jupiter).
function bandedCircle(cx: number, cy: number, r: number, bands: RGB[]): void {
  for (let yy = Math.floor((cy - r) * SS); yy <= Math.ceil((cy + r) * SS); yy++) {
    const y = (yy + 0.5) / SS;
    const dy = y - cy;
    if (Math.abs(dy) > r) continue;
    const hw = Math.sqrt(r * r - dy * dy);
    const band = bands[Math.floor((((dy + r) / (2 * r)) * bands.length) % bands.length)];
    rect(cx - hw, y, hw * 2, 0.55, band);
  }
}

// --------------------------------------------------------------------- text
function normText(s: string): string {
  return s.toUpperCase().replace(/’/g, "'").replace(/—/g, "-").replace(/–/g, "-");
}

function drawText(x: number, y: number, s: string, scale: number, c: RGB): number {
  let cx = x;
  for (const ch of normText(s)) {
    const g = FONT[ch] || FONT[" "];
    for (let r = 0; r < 7; r++) {
      const row = g[r];
      for (let col = 0; col < 5; col++) {
        if (row & (16 >> col)) rect(cx + col * scale, y + r * scale, scale, scale, c);
      }
    }
    cx += 6 * scale;
  }
  return cx - x;
}

function textW(s: string, scale: number): number {
  return normText(s).length * 6 * scale - scale;
}

function wrap(s: string, maxW: number, scale: number): string[] {
  const words = normText(s).split(" ");
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const t = cur ? cur + " " + w : w;
    if (textW(t, scale) <= maxW) cur = t;
    else {
      if (cur) lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

function trunc(s: string, maxW: number, scale: number): string {
  let t = normText(s);
  while (t.length > 0 && textW(t, scale) > maxW) t = t.slice(0, -1);
  return t;
}

// --------------------------------------------------------------------- data
// Status: C = confirmed (2+ outlets or official), D = developing / single
// authoritative source / scheduled. 36 confirmed / 8 developing / 0 invented
// (L1 fix pass 2026-12-06: #4, #15, #17, #23, #40 confirmed on second sources;
// #40 headline updated to the launch outcome, 12:55 UTC Dec 4).
type Status = "C" | "D";
interface Scene {
  n: number;
  region: string;
  beat: string;
  head: string;
  sub: string;
  src: string;
  st: Status;
  art: string;
}
interface GridItem {
  n: number;
  region: string;
  head: string;
  src: string;
  st: Status;
}

const SCENES: Scene[] = [
  { n: 1, region: "EEU", beat: "CONFLICT", head: "RUSSIAN MISSILE HITS KYIV MALL", sub: "4 KILLED, 7 WOUNDED IN OBOLON CENTRE — THIRD DAY OF STRIKES", src: "DW + ECONOMIC TIMES", st: "C", art: "kyiv" },
  { n: 2, region: "NAM", beat: "TECH", head: "SENATORS GRILL NVIDIA'S HUANG", sub: "HEARING ON AI CHIP SALES TO CHINA — HUANG WARNS ON CHINA AI LEAD", src: "USA TODAY + REUTERS", st: "C", art: "huang" },
  { n: 3, region: "GLO", beat: "MARKETS", head: "BITCOIN DIVES 11%, GOLD SOARS", sub: "BTC BELOW $52K — GOLD PAST $3,700", src: "CRYPTOBRIEFING", st: "C", art: "markets" },
  { n: 4, region: "MDE", beat: "CONFLICT", head: "MISSILE INTERCEPTED OVER RIYADH", sub: "SAUDI DEFENCE: HOUTHI MISSILE STOPPED", src: "QATAR TRIBUNE + GULF NEWS", st: "C", art: "riyadh" },
  { n: 5, region: "AFR", beat: "DIPLOMACY", head: "UAE QUITS SUDAN PEACE QUAD", sub: "WALKOUT AFTER US WARNING — KHARTOUM", src: "DAWN + THE NATION", st: "C", art: "quad" },
  { n: 6, region: "SAS", beat: "POLITICS", head: "INDIA CLEARS WOMEN'S QUOTA BILLS", sub: "RAJYA SABHA 177-65 FOR 33% QUOTA", src: "EDEXLIVE", st: "C", art: "india" },
  { n: 7, region: "EAS", beat: "JUSTICE", head: "SEOUL UPHOLDS EX-FIRST LADY'S TERM", sub: "COURT KEEPS 5-YEAR TERM — KIM KEON HEE", src: "ANADOLU", st: "C", art: "seoul" },
  { n: 8, region: "SEA", beat: "TECH", head: "MALAYSIA TO BAR UNDER-16S FROM SOCIAL MEDIA", sub: "BILL TO BE TABLED IN PARLIAMENT", src: "XINHUA", st: "C", art: "malaysia" },
  { n: 9, region: "EUR", beat: "DIPLOMACY", head: "EUROPE ADVISERS IN WASHINGTON", sub: "ENVOYS TO MEET WITKOFF + KUSHNER", src: "AFP VIA FMT", st: "D", art: "advisers" },
  { n: 10, region: "GBR", beat: "TECH", head: "UK TO BAN RANSOMWARE PAYMENTS", sub: "SCHOOLS + HOSPITALS BARRED FROM PAYING", src: "JAPAN TIMES", st: "C", art: "ransomware" },
  { n: 11, region: "SAM", beat: "DIPLOMACY", head: "MERCOSUR SUMMIT IN MONTEVIDEO", sub: "MILEI TAKES CHAIR — LULA TENSIONS", src: "MERCOPRESS", st: "D", art: "mercosur" },
  { n: 12, region: "OCE", beat: "DEFENCE", head: "JAPAN TO FUND FIJI NAVAL PORT", sub: "FIRST MILITARY USE OF OSA AID — SUVA", src: "NIKKEI ASIA", st: "C", art: "fiji" },
  { n: 13, region: "SPC", beat: "SPACE", head: "EUROPA CLIPPER BUZZES EARTH", sub: "FLYBY EN ROUTE TO JUPITER", src: "AP", st: "C", art: "clipper" },
  { n: 14, region: "SPT", beat: "SPORT", head: "GUKESH DRAWS GAME 7", sub: "ENDS LOSING RUN VS SINDAROV — GENEVA", src: "CHESS.COM", st: "C", art: "chess" },
];

const GRID: GridItem[] = [
  { n: 15, region: "EEU", head: "UKRAINE DRONE SWARM; 918 DOWNED", src: "DW + REUTERS", st: "C" },
  { n: 16, region: "EUR", head: "BERLIN SUMMONS RUSSIAN ENVOY", src: "DW", st: "C" },
  { n: 17, region: "EUR", head: "OSCE MINISTERS MEET IN LUGANO", src: "DW + REUTERS", st: "C" },
  { n: 18, region: "EUR", head: "EU27 AGREE TOUGHER VISA RULES", src: "AGENCE EUROPE", st: "C" },
  { n: 19, region: "EUR", head: "NOBEL PEACE CHAIR DENIED 2ND TERM", src: "JAPAN TIMES", st: "C" },
  { n: 20, region: "EUR", head: "VATICAN PANEL FINDS ABUSE OF NUNS", src: "EDEXLIVE", st: "C" },
  { n: 21, region: "MDE", head: "EISENKOT NEARS NEW ISRAEL GOVT", src: "JAPAN TIMES", st: "D" },
  { n: 22, region: "MDE", head: "UN SECURITY COUNCIL TEAM IN DAMASCUS", src: "XINHUA", st: "C" },
  { n: 23, region: "MDE", head: "GAZA FORCE AIMS 500 TROOPS", src: "GULF NEWS + REUTERS", st: "C" },
  { n: 24, region: "MDE", head: "LEBANON: NO SOVEREIGNTY CONCESSIONS", src: "XINHUA", st: "C" },
  { n: 25, region: "AFR", head: "UN SEEKS $2.8BN FOR HORN HUNGER", src: "JAGRAN JOSH", st: "C" },
  { n: 26, region: "AFR", head: "RSF DRONE STRIKES KILL 9", src: "XINHUA", st: "D" },
  { n: 27, region: "SAS", head: "HASINA PUTS OFF BANGLADESH RETURN", src: "QATAR TRIBUNE", st: "D" },
  { n: 28, region: "SAS", head: "ADB APPROVES $350M FOR SCHOOLS", src: "JAGRAN JOSH", st: "C" },
  { n: 29, region: "SAS", head: "FOUR TIGERS FOUND DEAD IN PARK", src: "ECONOMIC TIMES", st: "C" },
  { n: 30, region: "SAS", head: "RBI DECIDES RATES", src: "FIN. BROKERAGE", st: "D" },
  { n: 31, region: "SEA", head: "THAI PARLIAMENT REJECTS BILL", src: "ANADOLU", st: "C" },
  { n: 32, region: "EAS", head: "COMPLAINT OVER TAKAICHI DONATION", src: "XINHUA", st: "D" },
  { n: 33, region: "NAM", head: "SENATE PASSES EPSTEIN FILES BILL", src: "FOX NEWS", st: "C" },
  { n: 34, region: "NAM", head: "SENATORS SEE DEAL TO AVERT SHUTDOWN", src: "REUTERS", st: "D" },
  { n: 35, region: "NAM", head: "TRUMP LIGHTS CHRISTMAS TREE", src: "TIMES OF INDIA", st: "C" },
  { n: 36, region: "SAM", head: "BRAZIL UNVEILS $540M AIRLINE AID", src: "REUTERS", st: "C" },
  { n: 37, region: "SAM", head: "MEXICO IN TALKS WITH RUSSIA", src: "REUTERS", st: "C" },
  { n: 38, region: "SAM", head: "PARAGUAY EX-FIRST LADY ARRESTED", src: "AL JAZEERA", st: "C" },
  { n: 39, region: "OCE", head: "VANUATU LEADS DEEP-SEA REVIEW", src: "PINA", st: "C" },
  { n: 40, region: "SPC", head: "FALCON 9 LOFTS CHORUS", src: "FLORIDA TODAY + SPACEX", st: "C" },
  { n: 41, region: "SPT", head: "ARSENAL LEAD CUT TO FOUR", src: "IANS", st: "C" },
  { n: 42, region: "GLO", head: "NIKKEI JUMPS 1.6%; ASIA MIXED", src: "FIN. BROKERAGE", st: "C" },
  { n: 43, region: "GLO", head: "UNESCO HONOURS JERUSALEM BAGEL", src: "QATAR TRIBUNE", st: "C" },
  { n: 44, region: "EAS", head: "CHINA PUBLISHES HUANGYAN SURVEY", src: "XINHUA", st: "C" },
];

// UTC timeline of first reports (as timestamped by the sources).
const TIMELINE: string[] = [
  "16:58 DEC 3 · JAPAN-FIJI PORT DEAL SIGNED",
  "18:40 DEC 3 · BITCOIN BREAKS BELOW $52K",
  "20:39 DEC 3 · EUROPA CLIPPER FLYBY REPORTED",
  "21:58 DEC 3 · EUROPE ADVISERS HEAD TO WASHINGTON",
  "00:01 · UAE EXITS SUDAN PEACE QUAD",
  "00:20 · BRAZIL UNVEILS $540M AIRLINE AID",
  "00:43 · PARAGUAY EX-FIRST LADY ARRESTED",
  "12:55 · FALCON 9 LAUNCHES MDA CHORUS",
];

// Region pins on the map: lon/lat of the story's place.
const PINS: { lon: number; lat: number }[] = [
  { lon: 30.5, lat: 50.4 }, // Kyiv
  { lon: -77, lat: 38.9 }, // Washington
  { lon: 0, lat: 0 }, // global (Gulf of Guinea)
  { lon: 46.7, lat: 24.7 }, // Riyadh
  { lon: 32.5, lat: 15.6 }, // Khartoum
  { lon: 77.2, lat: 28.6 }, // Delhi
  { lon: 127, lat: 37.5 }, // Seoul
  { lon: 101.7, lat: 3.1 }, // Kuala Lumpur
  { lon: 13.4, lat: 52.5 }, // Berlin
  { lon: -0.1, lat: 51.5 }, // London
  { lon: -56.2, lat: -34.9 }, // Montevideo
  { lon: 178.4, lat: -18.1 }, // Suva
  { lon: 150, lat: -45 }, // space (southern ocean)
  { lon: 6.1, lat: 46.2 }, // Geneva
];

// Stylised dot world map, 82 cols x 18 rows (75N to ~-55S). Rows are
// normalised to 82 chars in code, so approximate lengths are fine.
const MAP: string[] = [
  "  #######   #########            #####          ###############################",
  "   #######   ##############      ####        ################################",
  "    #####   ################            #    ##### ################################",
  "           ################                ##  ######### ###################",
  "        #################             ########## ############ ##########  ##",
  "       #################            #######  #######  ##########  ####  #",
  "        #############     ############  #####  ####  ######  #####",
  "      ######    ####     ############  ####  ###  ######  ####",
  "        ######    ############  ##  ###  #####",
  "                    ######    ##########  #######",
  "                     ########  #########  ###########",
  "                     #########  #######  #########",
  "                      ########  #####  ##########",
  "                       ########  ####  ###########",
  "                        ######  ###  #########",
  "                        #####     #####  ##",
  "                         ###           #",
  "                         ##",
];

const REGION_COLOR: Record<string, RGB> = {
  EEU: RED,
  NAM: BLUE,
  GLO: [107, 79, 161],
  MDE: [138, 90, 0],
  AFR: GREEN,
  SAS: [194, 87, 27],
  EAS: [161, 29, 94],
  SEA: [15, 118, 110],
  EUR: BLUE,
  GBR: [91, 58, 140],
  SAM: GREEN,
  OCE: [14, 116, 144],
  SPC: [59, 59, 109],
  SPT: [124, 45, 18],
};

function statusColor(st: Status): RGB {
  return st === "C" ? GREEN : AMBER;
}

// Tallies computed from the data, never hardcoded.
const TOTAL = SCENES.length + GRID.length;
const ALL_REGIONS = [...SCENES, ...GRID].map((s) => s.region);
const REGION_COUNT = new Set(ALL_REGIONS).size;
const CONFIRMED = [...SCENES, ...GRID].filter((s) => s.st === "C").length;
const DEVELOPING = [...SCENES, ...GRID].filter((s) => s.st === "D").length;

function tallyString(): string {
  const counts = new Map<string, number>();
  for (const r of ALL_REGIONS) counts.set(r, (counts.get(r) || 0) + 1);
  const parts = [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
    .map(([r, n]) => `${r} ${n}`);
  return "REGIONS: " + parts.join(" · ");
}

// -------------------------------------------------------------------- flags
function flagStripes(x: number, y: number, w: number, h: number, colors: RGB[], horizontal = true): void {
  line(x, y - 4, x, y + h, INK, 1.2);
  const n = colors.length;
  for (let i = 0; i < n; i++) {
    if (horizontal) rect(x + 1, y + (i * h) / n, w, h / n + 0.4, colors[i]);
    else rect(x + 1 + (i * w) / n, y, w / n + 0.4, h, colors[i]);
  }
}

function flagUS(x: number, y: number, w: number, h: number): void {
  line(x, y - 4, x, y + h, INK, 1.2);
  const sh = h / 13;
  for (let i = 0; i < 13; i++) {
    rect(x + 1, y + i * sh, w, sh + 0.4, i % 2 === 0 ? RED : WHITE);
  }
  rect(x + 1, y, w * 0.42, sh * 7, [31, 58, 120]);
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 5; c++) {
      rect(x + 3 + (c * (w * 0.42 - 5)) / 5, y + 2 + (r * (sh * 7 - 4)) / 4, 1, 1, WHITE);
    }
  }
}

function flagChina(x: number, y: number, w: number, h: number): void {
  line(x, y - 4, x, y + h, INK, 1.2);
  rect(x + 1, y, w, h, [222, 41, 16]);
  burst(x + 1 + w * 0.26, y + h * 0.3, 2.6);
  const small: [number, number][] = [[0.58, 0.14], [0.7, 0.26], [0.7, 0.46], [0.58, 0.58]];
  for (const [fx, fy] of small) circle(x + 1 + w * fx, y + h * fy, 1.1, GOLD);
}

// ------------------------------------------------------------------- scenes
// Each painter draws inside its scene box (x, y, w, h) in 1024-space.
// v2 rebuild targets the v1 grade gaps: richer hero scenes, legible ledger
// micro-type, and no more semi-abstract mid-tier panels (UAE Quad and
// Mercosur now have flags + tables + seated figures; the India crowd is
// drawn as two visible rows of heads).

function artKyiv(x: number, y: number, w: number, h: number): void {
  gradRect(x, y, w, h, [13, 21, 38], [29, 47, 82]);
  for (let i = 0; i < 26; i++) {
    rect(x + 4 + rnd() * (w - 8), y + 3 + rnd() * (h * 0.45), 1.2, 1.2, [220, 228, 240]);
  }
  // Searchlight fans from both bottom corners.
  poly([[x + 8, y + h], [x + 120, y + 6], [x + 150, y + 6], [x + 40, y + h]], [52, 68, 104]);
  poly([[x + w - 8, y + h], [x + w - 120, y + 6], [x + w - 150, y + 6], [x + w - 40, y + h]], [52, 68, 104]);
  line(x + 20, y + h, x + 132, y + 8, [207, 216, 234], 1.5);
  line(x + w - 20, y + h, x + w - 132, y + 8, [207, 216, 234], 1.5);
  // Shopping mall with lit windows.
  const mh = 46;
  const my = y + h - mh - 14;
  rect(x + 52, my, w - 104, mh, [35, 39, 46]);
  rect(x + 52, my, w - 104, 3, [20, 22, 28]);
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 8; c++) {
      const wx = x + 62 + c * ((w - 124) / 8);
      const wy = my + 8 + r * 16;
      rect(wx, wy, 9, 10, (r + c) % 3 === 0 ? [90, 96, 110] : [255, 215, 106]);
    }
  }
  // Impact burst on the roof, with smoke.
  const bx = x + w / 2;
  const by = my - 6;
  burst(bx, by, 15);
  circle(bx - 18, by - 14, 7, [107, 111, 120]);
  circle(bx + 16, by - 18, 9, [90, 94, 104]);
  circle(bx + 2, by - 24, 6, [120, 124, 132]);
  // Foreground rooftops with lit windows.
  poly([[x + 2, y + h], [x + 2, y + h - 16], [x + 34, y + h - 24], [x + 66, y + h - 16], [x + 66, y + h]], [18, 21, 28]);
  poly([[x + w - 66, y + h], [x + w - 66, y + h - 16], [x + w - 34, y + h - 24], [x + w - 2, y + h - 16], [x + w - 2, y + h]], [18, 21, 28]);
  rect(x + 12, y + h - 13, 5, 5, [255, 215, 106]);
  rect(x + w - 20, y + h - 13, 5, 5, [255, 215, 106]);
  rect(x, y + h - 4, w, 4, [16, 19, 26]);
}

function artHuang(x: number, y: number, w: number, h: number): void {
  rect(x, y, w, h, [216, 203, 178]);
  for (let i = 0; i < 6; i++) rect(x + 8 + (i * w) / 6, y + 6, 2, h - 60, [190, 175, 148]);
  // Big hearing screen with the chip.
  const sw = w * 0.46;
  const sh = 62;
  const sx = x + (w - sw) / 2;
  const sy = y + 8;
  rect(sx, sy, sw, sh, [15, 42, 74]);
  rect(sx, sy, sw, 3, [31, 111, 235]);
  drawText(sx + sw / 2 - 18, sy + 6, "NVIDIA", 1, WHITE);
  const cx = sx + sw / 2;
  const cy = sy + sh / 2 + 6;
  // Circuit traces running out from the chip.
  line(cx - 16, cy - 10, sx + 8, sy + 16, GOLD, 1);
  line(cx + 16, cy - 10, sx + sw - 8, sy + 16, GOLD, 1);
  line(cx - 16, cy + 10, sx + 8, sy + sh - 8, GOLD, 1);
  line(cx + 16, cy + 10, sx + sw - 8, sy + sh - 8, GOLD, 1);
  rect(cx - 16, cy - 14, 32, 28, [31, 111, 235]);
  rect(cx - 16, cy - 14, 32, 2, GOLD);
  rect(cx - 16, cy + 12, 32, 2, GOLD);
  for (let i = 0; i < 5; i++) {
    rect(cx - 21, cy - 11 + i * 5, 5, 2, GOLD);
    rect(cx + 16, cy - 11 + i * 5, 5, 2, GOLD);
  }
  rect(cx - 4, cy - 4, 8, 8, GOLD);
  // Flags flanking the screen.
  flagUS(x + 10, y + 12, 26, 40);
  flagChina(x + w - 37, y + 12, 26, 40);
  // Hearing table with six seated figures.
  const ty = y + h - 34;
  rect(x + 6, ty, w - 12, 30, [107, 74, 47]);
  rect(x + 6, ty, w - 12, 3, [84, 56, 34]);
  const shirts: RGB[] = [[90, 96, 110], [28, 35, 51], [120, 60, 50], [70, 90, 70], [90, 96, 110], [60, 70, 110]];
  for (let i = 0; i < 6; i++) {
    const fx = x + 34 + (i * (w - 68)) / 5;
    person(fx, ty + 2, 1.25, shirts[i], [214, 178, 150]);
  }
  for (let i = 0; i < 3; i++) circle(x + 70 + i * 90, ty + 8, 2, INK);
}

function artMarkets(x: number, y: number, w: number, h: number): void {
  rect(x, y, w, h, PANEL);
  const cw = (w - 24) / 2;
  const ch = 34;
  const cy0 = y + 20;
  // BTC chart (left): plunging red line.
  const bx0 = x + 8;
  drawText(bx0, y + 4, "BTC -11%", 1, RED);
  rect(bx0, cy0 + ch, cw, 1, MUTED);
  rect(bx0, cy0, 1, ch, MUTED);
  const bpts: [number, number][] = [[0, 6], [0.25, 14], [0.5, 10], [0.75, 26], [1, 32]];
  for (let i = 0; i + 1 < bpts.length; i++) {
    line(bx0 + bpts[i][0] * cw, cy0 + bpts[i][1], bx0 + bpts[i + 1][0] * cw, cy0 + bpts[i + 1][1], RED, 2);
  }
  circle(bx0 + cw - 12, cy0 + ch - 8, 7, [247, 147, 26]);
  drawText(bx0 + cw - 15, cy0 + ch - 12, "B", 1, WHITE);
  // Gold chart (right): rising line; label sits top-left, clear of the line.
  const gx0 = x + 16 + cw;
  drawText(gx0, y + 4, "GOLD +2%", 1, [150, 108, 8]);
  rect(gx0, cy0 + ch, cw, 1, MUTED);
  rect(gx0, cy0, 1, ch, MUTED);
  const gpts: [number, number][] = [[0, 30], [0.25, 24], [0.5, 26], [0.75, 12], [1, 4]];
  for (let i = 0; i + 1 < gpts.length; i++) {
    line(gx0 + gpts[i][0] * cw, cy0 + gpts[i][1], gx0 + gpts[i + 1][0] * cw, cy0 + gpts[i + 1][1], GOLD, 2);
  }
  // Gold bars stacked bottom-right.
  rect(gx0 + cw - 34, cy0 + ch - 6, 30, 5, GOLD);
  rect(gx0 + cw - 30, cy0 + ch - 12, 22, 5, [201, 162, 39]);
  rect(gx0 + cw - 26, cy0 + ch - 18, 14, 5, GOLD);
}

function artRiyadh(x: number, y: number, w: number, h: number): void {
  gradRect(x, y, w, h, [26, 26, 46], [58, 42, 74]);
  for (let i = 0; i < 12; i++) {
    rect(x + 4 + rnd() * (w - 8), y + 3 + rnd() * (h * 0.35), 1.2, 1.2, [220, 228, 240]);
  }
  // Skyline with lit windows.
  const heights = [26, 38, 30, 44, 34];
  for (let i = 0; i < 5; i++) {
    const bw = (w - 16) / 5;
    const bx = x + 8 + i * bw;
    const bh = heights[i];
    rect(bx, y + h - bh - 6, bw - 4, bh, [20, 20, 31]);
    for (let r = 0; r < Math.floor(bh / 9); r++) {
      for (let c = 0; c < 2; c++) {
        if ((r + c + i) % 2 === 0) rect(bx + 4 + c * 8, y + h - bh + 4 + r * 9, 3, 4, [255, 215, 106]);
      }
    }
  }
  rect(x, y + h - 6, w, 6, [16, 16, 26]);
  // Interception: orange incoming arc meets a blue interceptor arc.
  const ix = x + w * 0.45;
  const iy = y + h * 0.38;
  dottedArc(x + w - 8, y + 6, x + w * 0.8, y + 4, ix, iy, [255, 157, 46]);
  dottedArc(x + 8, y + h - 8, x + w * 0.2, y + h * 0.75, ix, iy, [90, 160, 255]);
  burst(ix, iy, 10);
  circle(ix - 14, iy + 12, 2.5, [255, 210, 62]);
  circle(ix + 13, iy - 10, 2, [255, 210, 62]);
}

function artQuad(x: number, y: number, w: number, h: number): void {
  rect(x, y, w, h, PANEL);
  // Four member flags on poles across the top.
  const fw = 34;
  const gap = (w - 4 * fw) / 5;
  flagStripes(x + gap, y + 8, fw, 15, [RED, WHITE, BLUE], false); // US (simplified)
  flagStripes(x + 2 * gap + fw, y + 8, fw, 15, [GREEN, WHITE, [20, 20, 20]], true); // UAE
  flagStripes(x + 3 * gap + 2 * fw, y + 8, fw, 15, [RED, WHITE, [20, 20, 20]], true); // Egypt
  flagStripes(x + 4 * gap + 3 * fw, y + 8, fw, 15, [GREEN, GREEN, GREEN], true); // Saudi
  // Summit table.
  const ty = y + h - 30;
  rect(x + 8, ty, w - 16, 26, [122, 90, 56]);
  rect(x + 8, ty, w - 16, 3, [96, 68, 40]);
  // Three seated figures, one empty tipped chair with a red X.
  const chairs = [x + 42, x + w / 2 - 34, x + w / 2 + 34, x + w - 42];
  for (let i = 0; i < 3; i++) {
    person(chairs[i], ty + 2, 1.1, [90, 96, 110], [214, 178, 150]);
  }
  // Tipped empty chair: tilted back + legs up.
  line(chairs[3] - 8, ty + 2, chairs[3] + 6, ty - 12, [60, 50, 40], 3);
  line(chairs[3] - 8, ty + 2, chairs[3] - 2, ty - 14, [60, 50, 40], 2);
  line(chairs[3] - 12, ty - 16, chairs[3] + 2, ty - 2, RED, 2);
  line(chairs[3] + 2, ty - 16, chairs[3] - 12, ty - 2, RED, 2);
  // Paper on the table.
  rect(x + w / 2 - 16, ty + 8, 32, 13, WHITE);
  drawText(x + w / 2 - 12, ty + 11, "QUAD", 1, INK);
}

function artIndia(x: number, y: number, w: number, h: number): void {
  rect(x, y, w, h, SKY);
  rect(x, y + h - 22, w, 22, [232, 224, 200]);
  // Parliament: dome, columns, steps.
  const cx = x + w / 2;
  const baseY = y + h - 24;
  rect(x + 34, baseY - 26, w - 68, 26, [232, 226, 208]);
  rect(x + 34, baseY - 26, w - 68, 2, INK);
  circle(cx, baseY - 26, 16, [201, 162, 39]);
  rect(x + 34, baseY - 26, w - 68, 16, [232, 226, 208]);
  rect(cx - 2, baseY - 46, 4, 6, GOLD);
  for (let i = 0; i < 5; i++) {
    rect(x + 44 + (i * (w - 88)) / 4, baseY - 24, 5, 24, WHITE);
  }
  // Red 33% banner across the front.
  rect(x + 38, baseY - 20, w - 76, 13, RED);
  drawText(cx - 9, baseY - 18, "33%", 1, WHITE);
  // Indian flag on a pole.
  flagStripes(x + 8, y + 10, 22, 12, [[255, 153, 51], WHITE, [19, 136, 8]], true);
  circle(x + 19, y + 16, 2, BLUE);
  // Crowd: two visible rows of heads in front of the building.
  const skins: RGB[] = [[214, 178, 150], [190, 150, 120], [160, 120, 95], [224, 196, 170]];
  const shirts: RGB[] = [[179, 38, 30], [31, 78, 121], [46, 107, 52], [180, 134, 11], [107, 79, 161]];
  for (let i = 0; i < 10; i++) {
    const hx = x + 16 + i * ((w - 32) / 9);
    circle(hx, y + h - 12, 3.2, skins[i % 4]);
    rect(hx - 4, y + h - 9, 8, 8, shirts[i % 5]);
  }
  for (let i = 0; i < 8; i++) {
    const hx = x + 26 + i * ((w - 52) / 7);
    circle(hx, y + h - 22, 3, skins[(i + 2) % 4]);
  }
}

function artSeoul(x: number, y: number, w: number, h: number): void {
  rect(x, y, w, h, PANEL);
  // Courthouse: pediment, columns, steps.
  const cx = x + w / 2;
  const baseY = y + h - 14;
  poly([[cx - 52, y + 34], [cx + 52, y + 34], [cx, y + 18]], [216, 203, 178]);
  rect(cx - 52, y + 34, 104, 4, [190, 175, 148]);
  for (let i = 0; i < 4; i++) {
    rect(cx - 46 + i * 30, y + 38, 7, baseY - y - 44, [232, 226, 208]);
  }
  rect(x + 20, baseY - 2, w - 40, 2, INK);
  rect(x + 14, baseY + 2, w - 28, 2, INK);
  // Scales of justice above the pediment.
  const sy = y + 4;
  line(cx, sy + 2, cx, sy + 13, GOLD, 1.6);
  line(cx - 14, sy + 4, cx + 14, sy + 4, GOLD, 1.6);
  line(cx - 14, sy + 4, cx - 14, sy + 9, GOLD, 1);
  line(cx + 14, sy + 4, cx + 14, sy + 9, GOLD, 1);
  poly([[cx - 19, sy + 9], [cx - 9, sy + 9], [cx - 14, sy + 14]], GOLD);
  poly([[cx + 9, sy + 9], [cx + 19, sy + 9], [cx + 14, sy + 14]], GOLD);
  circle(cx, sy + 2, 1.8, GOLD);
  // Gavel at the right.
  rect(x + w - 30, baseY - 12, 16, 5, [107, 74, 47]);
  line(x + w - 22, baseY - 7, x + w - 14, baseY + 2, [107, 74, 47], 2);
  // Korean flag on a pole at the left.
  line(x + 10, y + 8, x + 10, y + 30, INK, 1.2);
  rect(x + 11, y + 8, 20, 12, WHITE);
  circle(x + 17, y + 13, 3, RED);
  circle(x + 25, y + 15, 3, BLUE);
}

function artMalaysia(x: number, y: number, w: number, h: number): void {
  rect(x, y, w, h, SKY);
  // Petronas twin towers on the Kuala Lumpur skyline, joined by a skybridge.
  rect(x + 12, y + 14, 16, 48, [90, 110, 140]);
  rect(x + 34, y + 14, 16, 48, [90, 110, 140]);
  poly([[x + 12, y + 14], [x + 28, y + 14], [x + 20, y + 4]], [90, 110, 140]);
  poly([[x + 34, y + 14], [x + 50, y + 14], [x + 42, y + 4]], [90, 110, 140]);
  rect(x + 28, y + 30, 6, 3, [90, 110, 140]);
  for (let r = 0; r < 4; r++) {
    rect(x + 16, y + 20 + r * 10, 8, 3, [223, 232, 242]);
    rect(x + 38, y + 20 + r * 10, 8, 3, [223, 232, 242]);
  }
  // Ground.
  rect(x, y + 62, w, 10, [168, 178, 150]);
  // Parliament building with dome, centre-right.
  rect(x + 122, y + 44, 74, 18, WHITE);
  rect(x + 122, y + 44, 74, 2, INK);
  poly([[x + 140, y + 44], [x + 178, y + 44], [x + 159, y + 34]], WHITE);
  circle(x + 159, y + 44, 8, [200, 200, 195]);
  for (let i = 0; i < 4; i++) rect(x + 130 + i * 16, y + 48, 4, 14, [200, 200, 195]);
  // Malaysian flag on a pole at the right.
  line(x + 210, y + 8, x + 210, y + 62, INK, 1.2);
  flagStripes(x + 211, y + 10, 20, 10, [RED, WHITE, RED, WHITE], true);
  rect(x + 212, y + 10, 8, 5, BLUE);
  circle(x + 216, y + 12, 1.6, GOLD);
  // A teenager with a phone and an adult beside them, in front of parliament.
  person(x + 88, y + 62, 1.0, [31, 111, 235], [214, 178, 150]);
  rect(x + 92, y + 48, 5, 8, [28, 35, 51]);
  person(x + 108, y + 62, 1.15, [46, 107, 52], [190, 160, 130]);
  line(x + 104, y + 52, x + 99, y + 44, [46, 107, 52], 2);
}

function artAdvisers(x: number, y: number, w: number, h: number): void {
  rect(x, y, w, h, SKY);
  // Plane flying in.
  const px = x + w / 2;
  rect(px - 26, y + 6, 52, 5, INK);
  poly([[px - 8, y + 11], [px + 8, y + 11], [px + 2, y + 18], [px - 2, y + 18]], INK);
  poly([[px + 14, y + 6], [px + 30, y + 2], [px + 30, y + 6]], INK);
  line(px - 30, y + 8, px - 38, y + 8, INK, 1.5);
  // Three flags: UK, France, Germany.
  flagStripes(x + 12, y + 26, 40, 18, [BLUE, WHITE, RED], false);
  rect(x + 13, y + 26, 40, 18, BLUE);
  rect(x + 13, y + 32, 40, 5, WHITE);
  rect(x + 28, y + 26, 5, 18, WHITE);
  rect(x + 13, y + 33, 40, 3, RED);
  rect(x + 29, y + 26, 3, 18, RED);
  flagStripes(x + w / 2 - 20, y + 26, 40, 18, [BLUE, WHITE, RED], false);
  flagStripes(x + w - 52, y + 26, 40, 18, [[20, 20, 20], RED, GOLD], true);
  // White House-style building below.
  const by = y + h - 22;
  rect(x + 30, by, w - 60, 22, WHITE);
  rect(x + 30, by, w - 60, 2, INK);
  poly([[x + w / 2 - 30, by], [x + w / 2 + 30, by], [x + w / 2, by - 10]], WHITE);
  for (let i = 0; i < 5; i++) {
    rect(x + 40 + (i * (w - 80)) / 4, by + 6, 4, 16, [200, 200, 195]);
  }
  line(x + w / 2, by - 10, x + w / 2, by - 18, INK, 1.2);
  rect(x + w / 2 + 1, by - 18, 12, 7, RED);
}

function artRansomware(x: number, y: number, w: number, h: number): void {
  rect(x, y, w, h, PANEL);
  // Hospital (left) with a red-cross sign.
  rect(x + 6, y + 24, 54, 36, WHITE);
  rect(x + 6, y + 24, 54, 3, INK);
  rect(x + 26, y + 10, 14, 14, RED);
  rect(x + 31, y + 12, 4, 10, WHITE);
  rect(x + 28, y + 15, 10, 4, WHITE);
  for (let i = 0; i < 3; i++) rect(x + 12 + i * 14, y + 32, 8, 8, SKY);
  rect(x + 26, y + 46, 14, 14, [200, 200, 195]);
  // School (right) with a flag on its pole.
  rect(x + w - 62, y + 24, 54, 36, [232, 226, 208]);
  rect(x + w - 62, y + 24, 54, 3, INK);
  line(x + w - 35, y + 24, x + w - 35, y + 10, INK, 1.2);
  rect(x + w - 34, y + 10, 13, 8, RED);
  for (let i = 0; i < 3; i++) rect(x + w - 56 + i * 14, y + 32, 8, 8, SKY);
  rect(x + w - 42, y + 46, 14, 14, [200, 200, 195]);
  // Street.
  rect(x, y + h - 10, w, 10, [200, 192, 170]);
  // Desk between the two buildings, with a laptop whose screen is locked.
  const cx = x + w / 2;
  rect(cx - 24, y + 54, 48, 4, [122, 90, 56]);
  rect(cx - 22, y + 58, 3, 4, [96, 68, 40]);
  rect(cx + 19, y + 58, 3, 4, [96, 68, 40]);
  rect(cx - 14, y + 32, 28, 20, [28, 35, 51]);
  rect(cx - 16, y + 52, 32, 3, [90, 96, 110]);
  // Padlock on the dark screen.
  ring(cx, y + 39, 4.5, 1.6, GOLD);
  rect(cx - 6, y + 39, 12, 9, RED);
  circle(cx, y + 43, 1.6, GOLD);
  // IT worker standing at the desk, facing the locked screen.
  person(cx + 32, y + 62, 1.0, [31, 78, 121], [214, 178, 150]);
}

function artMercosur(x: number, y: number, w: number, h: number): void {
  rect(x, y, w, h, PANEL);
  // Four member flags on poles in a row.
  const fw = 40;
  const gap = (w - 4 * fw) / 5;
  // Argentina: light blue - white - light blue, sun dot.
  flagStripes(x + gap, y + 8, fw, 18, [[116, 200, 235], WHITE, [116, 200, 235]], true);
  circle(x + gap + fw / 2, y + 17, 3, GOLD);
  // Brazil: green field, yellow diamond, blue globe.
  line(x + 2 * gap + fw, y + 4, x + 2 * gap + fw, y + 26, INK, 1.2);
  rect(x + 2 * gap + fw + 1, y + 8, fw, 18, GREEN);
  poly([[x + 2 * gap + fw + 21, y + 10], [x + 2 * gap + fw + 39, y + 17], [x + 2 * gap + fw + 21, y + 24], [x + 2 * gap + fw + 3, y + 17]], GOLD);
  circle(x + 2 * gap + fw + 21, y + 17, 4, BLUE);
  // Uruguay: white and blue stripes.
  flagStripes(x + 3 * gap + 2 * fw, y + 8, fw, 18, [WHITE, [100, 150, 200], WHITE, [100, 150, 200], WHITE], true);
  // Paraguay: red - white - blue.
  flagStripes(x + 4 * gap + 3 * fw, y + 8, fw, 18, [RED, WHITE, BLUE], true);
  // Summit table with four seated figures and name cards.
  const ty = y + h - 26;
  rect(x + 8, ty, w - 16, 22, [122, 90, 56]);
  rect(x + 8, ty, w - 16, 3, [96, 68, 40]);
  for (let i = 0; i < 4; i++) {
    const fx = x + 34 + (i * (w - 68)) / 3;
    person(fx, ty + 2, 1.1, [90, 96, 110], [214, 178, 150]);
    rect(fx - 7, ty + 7, 14, 8, WHITE);
  }
}

function artFiji(x: number, y: number, w: number, h: number): void {
  rect(x, y, w, h, [200, 222, 235]);
  // Sea.
  rect(x, y + h - 30, w, 30, [31, 78, 121]);
  line(x + 10, y + h - 22, x + w - 10, y + h - 22, [120, 170, 210], 1.5);
  line(x + 20, y + h - 12, x + w - 30, y + h - 12, [120, 170, 210], 1.5);
  // Dock.
  rect(x, y + h - 34, 44, 6, [122, 90, 56]);
  // Ship with containers.
  const hx = x + 60;
  const hy = y + h - 34;
  poly([[hx, hy], [hx + 130, hy], [hx + 122, hy + 14], [hx + 8, hy + 14]], [28, 35, 51]);
  rect(hx + 14, hy - 22, 18, 22, RED);
  rect(hx + 34, hy - 22, 18, 22, GOLD);
  rect(hx + 54, hy - 22, 18, 22, BLUE);
  rect(hx + 24, hy - 34, 18, 12, GREEN);
  rect(hx + 108, hy - 30, 10, 30, [200, 200, 195]);
  rect(hx + 108, hy - 30, 10, 6, RED);
  // Port crane.
  line(x + w - 34, y + 6, x + w - 34, y + h - 30, [60, 60, 60], 2);
  line(x + w - 44, y + 6, x + w - 44, y + h - 30, [60, 60, 60], 2);
  line(x + w - 44, y + 6, x + w - 10, y + 6, [60, 60, 60], 2);
  line(x + w - 44, y + 6, x + w - 34, y + 16, [60, 60, 60], 1.2);
  line(x + w - 34, y + 6, x + w - 44, y + 16, [60, 60, 60], 1.2);
  line(x + w - 10, y + 6, x + w - 10, y + 20, [60, 60, 60], 1.5);
  rect(x + w - 14, y + 20, 8, 5, [60, 60, 60]);
  // Japan and Fiji flags on the dock.
  line(x + 8, y + h - 34, x + 8, y + h - 56, INK, 1.2);
  rect(x + 9, y + h - 56, 20, 12, WHITE);
  circle(x + 19, y + h - 50, 4, RED);
  line(x + 34, y + h - 34, x + 34, y + h - 56, INK, 1.2);
  rect(x + 35, y + h - 56, 20, 12, [100, 180, 220]);
  rect(x + 35, y + h - 56, 8, 6, BLUE);
}

function artClipper(x: number, y: number, w: number, h: number): void {
  rect(x, y, w, h, [10, 14, 26]);
  for (let i = 0; i < 30; i++) {
    rect(x + 3 + rnd() * (w - 6), y + 3 + rnd() * (h - 6), 1.2, 1.2, [220, 228, 240]);
  }
  // Jupiter, banded, top-right.
  bandedCircle(x + w - 30, y + 18, 15, [[210, 180, 140], [170, 130, 90], [220, 195, 160], [150, 110, 75]]);
  // Earth, bottom-left.
  const ex = x + 32;
  const ey = y + h - 26;
  circle(ex, ey, 22, [31, 111, 235]);
  circle(ex - 6, ey - 4, 6, [46, 140, 80]);
  circle(ex + 8, ey + 6, 5, [46, 140, 80]);
  circle(ex + 2, ey - 10, 4, [46, 140, 80]);
  line(ex - 16, ey - 12, ex - 2, ey - 14, WHITE, 1.2);
  line(ex - 4, ey + 2, ex + 12, ey + 0, WHITE, 1.2);
  // Spacecraft centre: gold body, long solar panels, dish.
  const cx = x + w / 2;
  const cy = y + h / 2 - 4;
  rect(cx - 34, cy - 3, 26, 6, [31, 78, 160]);
  rect(cx + 8, cy - 3, 26, 6, [31, 78, 160]);
  for (let i = 0; i < 3; i++) {
    line(cx - 34 + i * 12, cy - 3, cx - 34 + i * 12, cy + 3, [120, 170, 220], 1);
    line(cx + 8 + i * 12, cy - 3, cx + 8 + i * 12, cy + 3, [120, 170, 220], 1);
  }
  rect(cx - 8, cy - 6, 16, 12, GOLD);
  circle(cx, cy - 10, 4, [200, 200, 195]);
  line(cx, cy - 6, cx, cy - 10, [200, 200, 195], 1.5);
  // Dotted flyby trajectory Earth -> Jupiter.
  dottedArc(ex + 14, ey - 14, cx, cy - 22, x + w - 44, y + 28, WHITE);
}

function artChess(x: number, y: number, w: number, h: number): void {
  rect(x, y, w, h, PANEL);
  // 8x8 board.
  const cell = 8;
  const bx = x + (w - cell * 8) / 2;
  const by = y + 2;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      rect(bx + c * cell, by + r * cell, cell, cell, (r + c) % 2 === 0 ? [232, 220, 192] : [90, 70, 50]);
    }
  }
  rect(bx, by, cell * 8, 1, INK);
  rect(bx, by + cell * 8, cell * 8, 1, INK);
  // Pieces: white king, black queen, rooks, pawns.
  function king(px: number, py: number, col: RGB): void {
    rect(px + 1, py + 1, 6, 5, col);
    rect(px + 2, py - 1, 1, 2, col);
    rect(px + 4, py - 2, 1, 3, col);
    rect(px + 6, py - 1, 1, 2, col);
  }
  function rook(px: number, py: number, col: RGB): void {
    rect(px + 1, py + 2, 6, 6, col);
    rect(px + 1, py, 2, 2, col);
    rect(px + 5, py, 2, 2, col);
  }
  function pawn(px: number, py: number, col: RGB): void {
    circle(px + 4, py + 2, 2, col);
    rect(px + 1, py + 4, 6, 4, col);
  }
  king(bx + 4 * cell, by + 7 * cell, WHITE);
  king(bx + 3 * cell, by + 0 * cell, INK);
  rook(bx + 0 * cell, by + 7 * cell, WHITE);
  rook(bx + 7 * cell, by + 0 * cell, INK);
  pawn(bx + 2 * cell, by + 6 * cell, WHITE);
  pawn(bx + 5 * cell, by + 1 * cell, INK);
  pawn(bx + 6 * cell, by + 6 * cell, WHITE);
}

const ART: Record<string, (x: number, y: number, w: number, h: number) => void> = {
  kyiv: artKyiv,
  huang: artHuang,
  markets: artMarkets,
  riyadh: artRiyadh,
  quad: artQuad,
  india: artIndia,
  seoul: artSeoul,
  malaysia: artMalaysia,
  advisers: artAdvisers,
  ransomware: artRansomware,
  mercosur: artMercosur,
  fiji: artFiji,
  clipper: artClipper,
  chess: artChess,
};

// ------------------------------------------------------------------- layout
function panelFrame(x: number, y: number, w: number, h: number): void {
  rect(x, y, w, h, PANEL);
  rect(x, y, w, 2, INK);
  rect(x, y + h - 2, w, 2, INK);
  rect(x, y, 2, h, INK);
  rect(x + w - 2, y, 2, h, INK);
}

function drawKicker(x: number, y: number, region: string, beat: string): void {
  drawText(x, y, region + " · " + beat, 1, REGION_COLOR[region] || INK);
}

function drawHero(s: Scene, x: number, y: number, w: number, h: number): void {
  panelFrame(x, y, w, h);
  drawKicker(x + 8, y + 7, s.region, s.beat);
  ART[s.art](x + 8, y + 20, w - 16, 118);
  const lines = wrap(s.head, w - 16, 2);
  drawText(x + 8, y + 146, lines[0], 2, INK);
  if (lines[1]) drawText(x + 8, y + 162, lines[1], 2, INK);
  drawText(x + 8, y + 186, trunc(s.sub, w - 16, 1), 1, MUTED);
  drawText(x + 8, y + 200, s.src, 1, BLUE);
  const stTxt = s.st === "C" ? "CONFIRMED" : "DEVELOPING";
  drawText(x + w - 8 - textW(stTxt, 1), y + 200, stTxt, 1, statusColor(s.st));
}

function drawPanel(s: Scene, x: number, y: number, w: number, h: number): void {
  panelFrame(x, y, w, h);
  drawKicker(x + 6, y + 6, s.region, s.beat);
  ART[s.art](x + 6, y + 15, w - 12, 72);
  const lines = wrap(s.head, w - 12, 1);
  drawText(x + 6, y + 92, lines[0], 1, INK);
  if (lines[1]) drawText(x + 6, y + 101, lines[1], 1, INK);
  drawText(x + 6, y + 112, trunc(s.sub, w - 12, 1), 1, MUTED);
  drawText(x + 6, y + 123, s.src, 1, BLUE);
  // Status dot + letter, right-aligned with a clear gap from the source.
  circle(x + w - 15, y + 126, 2.5, statusColor(s.st));
  drawText(x + w - 10, y + 123, s.st, 1, statusColor(s.st));
}

function drawMasthead(): void {
  rect(10, 8, 1004, 2, INK);
  drawText(12, 14, TOTAL + " AUDITED WORLD STORIES", 3, INK);
  const d = "FRIDAY · 4 DECEMBER 2026";
  drawText(1012 - textW(d, 2), 16, d, 2, RED);
  drawText(12, 40, "SOURCE + STATUS ON EVERY STORY · THE WORLD IN ONE PAGE", 1, MUTED);
  const r2 = "ONE DAY · ONE IMAGE";
  drawText(1012 - textW(r2, 1), 40, r2, 1, MUTED);
  // Audit strap.
  rect(10, 58, 1004, 18, INK);
  const strap =
    CONFIRMED + " CONFIRMED · " + DEVELOPING + " DEVELOPING · 0 INVENTED — EVERY STORY SOURCED — MAP + UTC TIMELINE + DATE CHECK INSIDE";
  drawText(16, 63, strap, 1, CREAM);
}

function drawMap(): void {
  drawText(10, 738, "WORLD MAP — 14 REGIONS PINNED", 1, INK);
  const mx = 14;
  const my = 750;
  const mw = 400;
  const mh = 78;
  const cw = mw / 82;
  const ch = mh / MAP.length;
  for (let r = 0; r < MAP.length; r++) {
    const row = MAP[r].padEnd(82, ".").slice(0, 82);
    for (let c = 0; c < 82; c++) {
      if (row[c] === "#") rect(mx + c * cw + 0.8, my + r * ch + 0.8, cw - 1.6, ch - 1.6, [90, 110, 140]);
    }
  }
  for (const p of PINS) {
    const col = ((p.lon + 180) / 360) * 82;
    const row = (75 - p.lat) / 7.8;
    const px = mx + (col / 82) * mw;
    const py = my + (row / MAP.length) * mh;
    circle(px, py, 3.2, WHITE);
    circle(px, py, 2.2, RED);
  }
}

function drawTimeline(): void {
  drawText(428, 738, "FIRST REPORTS · UTC", 1, INK);
  for (let i = 0; i < TIMELINE.length; i++) {
    drawText(428, 750 + i * 10, TIMELINE[i], 1, MUTED);
  }
}

function drawLedger(): void {
  drawText(10, 838, "THE LEDGER — 30 MORE STORIES, SOURCE + STATUS ON EVERY LINE", 1, INK);
  const legend = "C = CONFIRMED · D = DEVELOPING";
  drawText(1012 - textW(legend, 1), 838, legend, 1, MUTED);
  const colX = [10, 346, 682];
  const colW = 328;
  for (let i = 0; i < 10; i++) {
    for (let c = 0; c < 3; c++) {
      const g = GRID[i * 3 + c];
      const y = 852 + i * 14;
      const row = g.n + " " + g.head + " — " + g.src;
      drawText(colX[c], y, trunc(row, colW - 16, 1), 1, INK);
      circle(colX[c] + colW - 13, y + 3, 2.5, statusColor(g.st));
      drawText(colX[c] + colW - 8, y, g.st, 1, statusColor(g.st));
    }
  }
}

function drawFooter(): void {
  rect(10, 986, 1004, 1, INK);
  drawText(10, 992, tallyString(), 1, INK);
  drawText(
    10,
    1003,
    "DATE CHECK: EVERY ITEM FIRST REPORTED DEC 3-4, 2026 · RECIRCULATED OLDER NEWS CHECKED + EXCLUDED · NO STORY OLDER THAN THE CYCLE · 0 INVENTED",
    1,
    MUTED,
  );
}

function render(): void {
  fillAll(PAPER);
  drawMasthead();
  drawHero(SCENES[0], 10, 86, 496, 210);
  drawHero(SCENES[1], 518, 86, 496, 210);
  const gridX = [10, 263, 516, 769];
  const gridY = [304, 448, 592];
  for (let i = 0; i < 12; i++) {
    drawPanel(SCENES[2 + i], gridX[i % 4], gridY[Math.floor(i / 4)], 245, 136);
  }
  drawMap();
  drawTimeline();
  drawLedger();
  drawFooter();
}

// ---------------------------------------------------------------------- PNG
const CRC_TABLE: Uint32Array = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(b: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = CRC_TABLE[(c ^ b[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td), 0);
  return Buffer.concat([len, td, crc]);
}

function encodePNG(w: number, h: number, rgb: Buffer): Buffer {
  // Adaptive per-row PNG filtering: try filters 0-4 on each row and keep the
  // one with the smallest sum of |signed byte| (the usual libpng heuristic).
  // Flat paper + smooth gradients compress far better under Sub/Up/Paeth
  // than under filter 0, which is what keeps the file in the 200-500 KB band.
  const stride = w * 3;
  const raw = Buffer.alloc(h * (1 + stride));
  const prev = Buffer.alloc(stride);
  for (let y = 0; y < h; y++) {
    const row = rgb.subarray(y * stride, (y + 1) * stride);
    let bestF = 0;
    let bestScore = Infinity;
    let best = Buffer.alloc(stride);
    for (let f = 0; f <= 4; f++) {
      const out = Buffer.alloc(stride);
      let score = 0;
      for (let i = 0; i < stride; i++) {
        const left = i >= 3 ? row[i - 3] : 0;
        const up = prev[i];
        const upLeft = i >= 3 ? prev[i - 3] : 0;
        let pred = 0;
        if (f === 1) pred = left;
        else if (f === 2) pred = up;
        else if (f === 3) pred = (left + up) >> 1;
        else if (f === 4) {
          const p = left + up - upLeft;
          const pa = Math.abs(p - left);
          const pb = Math.abs(p - up);
          const pc = Math.abs(p - upLeft);
          pred = pa <= pb && pa <= pc ? left : pb <= pc ? up : upLeft;
        }
        const v = (row[i] - pred) & 0xff;
        out[i] = v;
        score += v < 128 ? v : 256 - v;
      }
      if (score < bestScore) {
        bestScore = score;
        bestF = f;
        best = out;
      }
    }
    raw[y * (1 + stride)] = bestF;
    best.copy(raw, y * (1 + stride) + 1);
    row.copy(prev);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", idat),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

// ---------------------------------------------------------------------- main
function main(): void {
  render();
  // 2x2 box downsample to 1024x1024.
  const rgb = Buffer.alloc(W * H * 3);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      for (let dy = 0; dy < SS; dy++) {
        for (let dx = 0; dx < SS; dx++) {
          const i = ((y * SS + dy) * SW + (x * SS + dx)) * 3;
          r += buf[i];
          g += buf[i + 1];
          b += buf[i + 2];
        }
      }
      const o = (y * W + x) * 3;
      rgb[o] = Math.round(r / 4);
      rgb[o + 1] = Math.round(g / 4);
      rgb[o + 2] = Math.round(b / 4);
    }
  }
  // Seeded paper grain (fresh PRNG stream, same every run).
  const grain = mulberry32(20261204);
  for (let i = 0; i < rgb.length; i++) {
    if (grain() < GRAIN_DENSITY) {
      const d = Math.round((grain() * 2 - 1) * GRAIN_AMP);
      rgb[i] = Math.max(0, Math.min(255, rgb[i] + d));
    }
  }
  const png = encodePNG(W, H, rgb);
  const outDir = process.env.MAKEFUN_OUTPUT_DIR || "out";
  fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, "entry.png");
  fs.writeFileSync(outPath, png);
  const sha = createHash("sha256").update(png).digest("hex");
  console.log(`wrote ${outPath} bytes=${png.length} sha256=${sha}`);
  console.log(
    `counts: stories=${TOTAL} regions=${REGION_COUNT} scenes=${SCENES.length} grid=${GRID.length} confirmed=${CONFIRMED} developing=${DEVELOPING} invented=0`,
  );
  console.log(`tally: ${tallyString()}`);
}

main();
