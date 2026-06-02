#!/usr/bin/env node
/**
 * CYBERDYNE terminal banner.
 *
 * Plays a short ASCII reveal when a new terminal opens: the CYBERDYNE wordmark
 * assembles out of dot/ASCII noise (the same " .:-=+*#%@" ramp as the site
 * cards), then "GET PAID BY AI" scrambles into place — framed with HUD corner
 * brackets in the brand grey/white. No dependencies, pure ANSI.
 *
 * Usage:
 *   node cyberdyne.mjs           animated (only when stdout is a TTY)
 *   node cyberdyne.mjs --static  print the final frame once, no animation
 *
 * Honors NO_COLOR and CYBERDYNE_NO_ANIM=1 (forces static). Non-interactive
 * (piped) output is always static so it never blocks scripts.
 */

// ---- palette --------------------------------------------------------------
const NO_COLOR = !!process.env.NO_COLOR;
const rgb = (r, g, b) => (NO_COLOR ? "" : `\x1b[38;2;${r};${g};${b}m`);
const GREY = rgb(120, 130, 140); // dim HUD grey
const GREY2 = rgb(159, 168, 177); // brand canvas grey
const WHITE = rgb(255, 255, 255);
const RESET = NO_COLOR ? "" : "\x1b[0m";

// ---- 6-row block font (only the glyphs we need) ---------------------------
const FONT = {
  C: ["#####", "#    ", "#    ", "#    ", "#    ", "#####"],
  Y: ["#   #", "#   #", " ### ", "  #  ", "  #  ", "  #  "],
  B: ["#### ", "#   #", "#### ", "#   #", "#   #", "#### "],
  E: ["#####", "#    ", "#### ", "#    ", "#    ", "#####"],
  R: ["#### ", "#   #", "#### ", "# #  ", "#  # ", "#   #"],
  D: ["#### ", "#   #", "#   #", "#   #", "#   #", "#### "],
  N: ["#   #", "##  #", "# # #", "#  ##", "#   #", "#   #"]
};
const WORD = "CYBERDYNE";
const GH = 6; // glyph height

// Build the wordmark mask: array of strings, '#' = filled, ' ' = empty.
const mask = [];
for (let r = 0; r < GH; r++) {
  mask.push(WORD.split("").map((ch) => FONT[ch][r]).join(" "));
}
const W = mask[0].length;

// ---- helpers --------------------------------------------------------------
const RAMP = " .:-=+*#%@";
const sleep = (ms) => new Promise((res) => setTimeout(res, ms));

// Stable per-cell pseudo-random in [0,1) — drives the dither reveal order.
const hash = (x, y) => {
  const s = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
  return s - Math.floor(s);
};

const cols = process.stdout.columns || 80;
const pad = " ".repeat(Math.max(0, Math.floor((cols - W - 2) / 2)));

const TAGLINE = "GET PAID BY AI";
const SCRAMBLE = "ABCDEFGHJKLMNPRSTUVWXYZ0123456789#%*=+";

// Render one full frame as a string. p = wordmark reveal progress (0..1),
// tp = tagline scramble progress (0..1).
function frame(p, tp) {
  const out = [];
  out.push(""); // top breathing room
  // top HUD corners
  out.push(pad + GREY + "┌─" + " ".repeat(Math.max(0, W - 2)) + "─┐" + RESET);

  for (let y = 0; y < GH; y++) {
    let line = pad + GREY + "│" + RESET;
    for (let x = 0; x < W; x++) {
      if (mask[y][x] !== "#") {
        line += " ";
        continue;
      }
      const d = hash(x, y) * 0.8; // resolve order; *0.8 so all cells finish by p=1
      if (p >= d + 0.18 || p >= 1) {
        line += WHITE + "█" + RESET; // fully resolved
      } else {
        // emerging from noise: pick a ramp char by how close it is
        const v = Math.max(0, (p - d + 0.3) / 0.48);
        const idx = Math.min(RAMP.length - 1, Math.max(0, Math.floor(v * (RAMP.length - 1))));
        const c = v > 0.6 ? GREY2 : GREY;
        line += c + RAMP[idx] + RESET;
      }
    }
    line += GREY + "│" + RESET;
    out.push(line);
  }
  // bottom HUD corners
  out.push(pad + GREY + "└─" + " ".repeat(Math.max(0, W - 2)) + "─┘" + RESET);

  // tagline, scrambling into place
  let tag = "";
  for (let i = 0; i < TAGLINE.length; i++) {
    const ch = TAGLINE[i];
    if (ch === " ") {
      tag += " ";
      continue;
    }
    const resolveAt = (i / TAGLINE.length) * 0.7; // left-to-right resolve
    if (tp >= resolveAt + 0.18) {
      tag += WHITE + ch + RESET;
    } else {
      const j = Math.floor(hash(i + 1, tp * 97) * SCRAMBLE.length);
      tag += GREY + SCRAMBLE[j % SCRAMBLE.length] + RESET;
    }
  }
  const tagPad = " ".repeat(Math.max(0, Math.floor((cols - (TAGLINE.length + 6)) / 2)));
  out.push("");
  out.push(tagPad + GREY2 + "// " + tag + GREY2 + " //" + RESET);
  out.push(tagPad + GREY + "agent gateway · get paid by ai" + RESET);
  out.push("");
  return out.join("\n");
}

// ---- drivers --------------------------------------------------------------
const LINES = frame(1, 1).split("\n").length;

function printStatic() {
  process.stdout.write(frame(1, 1) + "\n");
}

async function animate() {
  process.stdout.write("\x1b[?25l"); // hide cursor
  const restore = () => process.stdout.write("\x1b[?25h" + RESET);
  process.on("SIGINT", () => {
    restore();
    process.exit(0);
  });

  // first frame
  process.stdout.write(frame(0, 0) + "\n");

  const A = 18; // wordmark reveal frames
  for (let i = 1; i <= A; i++) {
    await sleep(34);
    process.stdout.write(`\x1b[${LINES}A`); // cursor up
    process.stdout.write("\x1b[0J"); // clear below
    process.stdout.write(frame(i / A, 0) + "\n");
  }
  const B = 20; // tagline scramble frames (slower, longer — per brand)
  for (let i = 1; i <= B; i++) {
    await sleep(30);
    process.stdout.write(`\x1b[${LINES}A`);
    process.stdout.write("\x1b[0J");
    process.stdout.write(frame(1, i / B) + "\n");
  }
  restore();
}

// ---- entry ----------------------------------------------------------------
const wantStatic =
  process.argv.includes("--static") ||
  process.env.CYBERDYNE_NO_ANIM === "1" ||
  !process.stdout.isTTY;

if (wantStatic) printStatic();
else animate();
