import { readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
const names = readdirSync(inDir);
let name = names[0];
for (const n of names) if (n.endsWith('.in')) { name = n; break; }
const buf = readFileSync(join(inDir, name));

// Byte classification: digits map to 0-9, letters (either case) to
// their IBAN value 10-35, space to -2, LF to -3, everything else -1.
const TABLE = new Int8Array(256).fill(-1);
for (let i = 0; i < 10; i++) TABLE[48 + i] = i;
for (let i = 0; i < 26; i++) { TABLE[65 + i] = 10 + i; TABLE[97 + i] = 10 + i; }
TABLE[32] = -2;
TABLE[10] = -3;

// Answers are "CC VALID\n" (9 bytes) or "CC INVALID\n" (11 bytes).
let out = new Uint8Array(Math.max(4096, buf.length));
let op = 0;

// Per-line state. The checksum number is the body (chars 4..) followed
// by the head (chars 0..3). For a pattern-valid line the head expands
// to exactly 6 digits and 10^6 mod 97 = 27, so the total is
// bodyMod * 27 + head (mod 97), with head kept exact (under 360000).
// bodyMod is only reduced once it passes 1e12: multiplying by 100
// then stays well inside exact-integer range, so the expensive
// modulo runs every dozen characters instead of every character.
let pos = 0;
let c0 = 88, c1 = 88;
let lead = true;   // first two characters are both ASCII letters
let ok = true;     // pattern still matches
let head = 0;
let bodyMod = 0;
let started = false;

for (let i = 0; i < buf.length; i++) {
  const b = buf[i];
  const v = TABLE[b];
  if (v === -3) {
    const valid = ok && pos >= 15 && pos <= 34 &&
      ((bodyMod % 97) * 27 + head) % 97 === 1;
    if (op + 11 > out.length) {
      const bigger = new Uint8Array(out.length * 2);
      bigger.set(out);
      out = bigger;
    }
    out[op++] = lead && pos >= 2 ? c0 : 88;
    out[op++] = lead && pos >= 2 ? c1 : 88;
    out[op++] = 32;
    if (valid) {
      out[op++] = 86; out[op++] = 65; out[op++] = 76; out[op++] = 73; out[op++] = 68;
    } else {
      out[op++] = 73; out[op++] = 78; out[op++] = 86; out[op++] = 65;
      out[op++] = 76; out[op++] = 73; out[op++] = 68;
    }
    out[op++] = 10;
    pos = 0; lead = true; ok = true; head = 0; bodyMod = 0; started = false;
    continue;
  }
  started = true;
  if (v === -2) continue;
  if (pos >= 4) {
    if (v < 0) ok = false;
    else if (ok) {
      if (bodyMod > 1e12) bodyMod %= 97;
      bodyMod = bodyMod * (v >= 10 ? 100 : 10) + v;
    }
  } else if (pos < 2) {
    if (v >= 10) {
      if (pos === 0) c0 = b >= 97 ? b - 32 : b;
      else c1 = b >= 97 ? b - 32 : b;
      head = head * 100 + v;
    } else {
      lead = false;
      ok = false;
    }
  } else {
    if (v < 0 || v >= 10) ok = false;
    else if (ok) head = head * 10 + v;
  }
  pos++;
}
if (started) {
  const valid = ok && pos >= 15 && pos <= 34 &&
    ((bodyMod % 97) * 27 + head) % 97 === 1;
  if (op + 11 > out.length) {
    const bigger = new Uint8Array(out.length * 2);
    bigger.set(out);
    out = bigger;
  }
  out[op++] = lead && pos >= 2 ? c0 : 88;
  out[op++] = lead && pos >= 2 ? c1 : 88;
  out[op++] = 32;
  if (valid) {
    out[op++] = 86; out[op++] = 65; out[op++] = 76; out[op++] = 73; out[op++] = 68;
  } else {
    out[op++] = 73; out[op++] = 78; out[op++] = 86; out[op++] = 65;
    out[op++] = 76; out[op++] = 73; out[op++] = 68;
  }
  out[op++] = 10;
}

mkdirSync(outDir, { recursive: true });
const outName = name.endsWith('.in') ? name.slice(0, -3) + '.out' : name + '.out';
writeFileSync(join(outDir, outName), out.subarray(0, op));
