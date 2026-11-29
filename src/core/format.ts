import { D, DLike } from './bignum';

export type Notation = 'standard' | 'scientific' | 'engineering';

const SUFFIXES = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc'];

let notation: Notation = 'standard';
export function setNotation(n: Notation) { notation = n; }
export function getNotation() { return notation; }

function fixed(m: number, digits: number) {
  // avoid "10.00" after rounding
  const s = m.toFixed(digits);
  return s;
}

function formatExponent(e: number): string {
  if (e < 1e6) return String(e);
  const x = D.fromNumber(e);
  return `${fixed(x.m, 2)}e${x.e}`;
}

/** Format any big number. `digits` decimals for compact values. */
export function fmt(v: DLike, digits = 2): string {
  const x = D.from(v);
  if (x.m === 0) return '0';
  if (x.m < 0) return '-' + fmt(x.abs(), digits);
  if (x.e < 3) {
    const n = x.toNumber();
    if (n >= 100) return Math.floor(n + 1e-6).toString(); // tolerate float drift (e.g. 811.9999 → 812)
    if (n >= 10) return trimZeros(n.toFixed(Math.min(1, digits)));
    if (n < 0.01) return '<0.01';
    return trimZeros(n.toFixed(digits));
  }
  if (notation === 'scientific') return sci(x, digits);
  if (notation === 'engineering') {
    const e3 = Math.floor(x.e / 3) * 3;
    if (x.e >= 1e6) return sci(x, digits);
    const m = x.m * Math.pow(10, x.e - e3);
    return `${fixedClamp(m, digits)}e${e3}`;
  }
  const tier = Math.floor(x.e / 3);
  if (tier < SUFFIXES.length) {
    const m = x.m * Math.pow(10, x.e - tier * 3);
    return `${fixedClamp(m, digits)}${SUFFIXES[tier]}`;
  }
  return sci(x, digits);
}

function fixedClamp(m: number, digits: number) {
  // m in [1, 1000). Rounding could give 1000.00 → keep under.
  let s = m.toFixed(digits);
  if (parseFloat(s) >= 1000) s = (999.99).toFixed(digits);
  return s;
}

function sci(x: D, digits: number) {
  let m = parseFloat(x.m.toFixed(digits));
  let e = x.e;
  if (m >= 10) { m = 1; e += 1; }
  return `${m.toFixed(digits)}e${formatExponent(e)}`;
}

function trimZeros(s: string) {
  return s.includes('.') ? s.replace(/\.?0+$/, '') : s;
}

/** Integer-ish counts (units, levels) */
export function fmtInt(v: DLike): string {
  const x = D.from(v);
  if (x.e < 3) return Math.floor(x.toNumber() + 1e-6).toString();
  return fmt(x);
}

export function fmtMoney(v: DLike): string {
  return '$' + fmt(v);
}

export function fmtPct(n: number, digits = 0): string {
  return `${(n * 100).toFixed(digits)}%`;
}

export function fmtMult(v: DLike): string {
  const x = D.from(v);
  if (x.e < 3) {
    const n = x.toNumber();
    return '×' + (n >= 100 ? n.toFixed(0) : n >= 10 ? n.toFixed(1) : n.toFixed(2));
  }
  return '×' + fmt(x);
}

export function fmtTime(sec: number): string {
  if (!isFinite(sec)) return '∞';
  if (sec < 0) sec = 0;
  if (sec < 1) return `${sec.toFixed(2)}s`;
  if (sec < 60) return `${sec.toFixed(sec < 10 ? 1 : 0)}s`;
  const s = Math.floor(sec % 60);
  const m = Math.floor((sec / 60) % 60);
  const h = Math.floor((sec / 3600) % 24);
  const dd = Math.floor(sec / 86400);
  if (dd > 0) return `${dd}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m ${s.toString().padStart(2, '0')}s`;
}

export function fmtMeters(m: number): string {
  if (m >= 10000) return `${(m / 1000).toFixed(1)} km`;
  return `${Math.floor(m).toLocaleString('pt-BR')} m`;
}

export function fmtKg(v: DLike): string {
  return fmt(v) + ' kg';
}
