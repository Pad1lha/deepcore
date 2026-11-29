/**
 * D — big number with arbitrary exponent: value = m * 10^e.
 * Mantissa normalized to 1 <= |m| < 10 (or m = 0). Exponent is a JS number,
 * so values up to ~10^(9e15) are representable. Immutable.
 */
export type DLike = D | number | string;

const MAX_SIG = 17; // beyond this exponent gap, addition is a no-op

export class D {
  readonly m: number;
  readonly e: number;

  private constructor(m: number, e: number) {
    this.m = m;
    this.e = e;
  }

  // ---------- construction ----------
  static raw(m: number, e: number): D {
    return D.normalize(m, e);
  }

  static normalize(m: number, e: number): D {
    if (m === 0 || !isFinite(m) || isNaN(e)) {
      if (!isFinite(m) && !isNaN(m)) return new D(m > 0 ? 9.99 : -9.99, Number.MAX_SAFE_INTEGER);
      return D.ZERO;
    }
    const k = Math.floor(Math.log10(Math.abs(m)));
    let mm = m / Math.pow(10, k);
    let ee = e + k;
    if (Math.abs(mm) >= 10) { mm /= 10; ee += 1; }
    else if (Math.abs(mm) < 1) { mm *= 10; ee -= 1; }
    if (!isFinite(ee)) ee = ee > 0 ? Number.MAX_SAFE_INTEGER : 0;
    return new D(mm, ee);
  }

  static fromNumber(n: number): D {
    if (n === 0 || isNaN(n)) return D.ZERO;
    if (!isFinite(n)) return D.normalize(n, 0);
    return D.normalize(n, 0);
  }

  static from(v: DLike): D {
    if (v instanceof D) return v;
    if (typeof v === 'number') return D.fromNumber(v);
    return D.parse(v);
  }

  static parse(s: string): D {
    s = s.trim();
    if (!s) return D.ZERO;
    const idx = s.search(/e/i);
    if (idx > 0) {
      const m = parseFloat(s.slice(0, idx));
      const e = parseFloat(s.slice(idx + 1));
      if (isNaN(m) || isNaN(e)) return D.ZERO;
      // exponent may be non-integer when huge strings are produced; fold fraction into mantissa
      const ei = Math.floor(e);
      return D.normalize(m * Math.pow(10, e - ei), ei);
    }
    const n = parseFloat(s);
    return isNaN(n) ? D.ZERO : D.fromNumber(n);
  }

  static readonly ZERO = new D(0, 0);
  static readonly ONE = new D(1, 0);

  // ---------- arithmetic ----------
  add(o: DLike): D {
    const b = D.from(o);
    if (b.m === 0) return this;
    if (this.m === 0) return b;
    const diff = this.e - b.e;
    if (diff > MAX_SIG) return this;
    if (diff < -MAX_SIG) return b;
    if (diff >= 0) return D.normalize(this.m + b.m * Math.pow(10, -diff), this.e);
    return D.normalize(this.m * Math.pow(10, diff) + b.m, b.e);
  }

  sub(o: DLike): D {
    const b = D.from(o);
    return this.add(new D(-b.m, b.e));
  }

  mul(o: DLike): D {
    const b = D.from(o);
    if (this.m === 0 || b.m === 0) return D.ZERO;
    return D.normalize(this.m * b.m, this.e + b.e);
  }

  div(o: DLike): D {
    const b = D.from(o);
    if (b.m === 0) return this.m === 0 ? D.ZERO : D.normalize(this.m > 0 ? Infinity : -Infinity, 0);
    if (this.m === 0) return D.ZERO;
    return D.normalize(this.m / b.m, this.e - b.e);
  }

  neg(): D { return new D(-this.m, this.e); }
  abs(): D { return this.m < 0 ? new D(-this.m, this.e) : this; }

  /** this ^ p (p is a plain number). Only meaningful for positive bases. */
  pow(p: number): D {
    if (this.m === 0) return p === 0 ? D.ONE : D.ZERO;
    if (p === 0) return D.ONE;
    if (this.m < 0) {
      // integer powers of negatives
      const r = this.abs().pow(p);
      return Number.isInteger(p) && p % 2 !== 0 ? r.neg() : r;
    }
    const l = this.log10() * p;
    return D.pow10(l);
  }

  static pow10(l: number): D {
    if (!isFinite(l)) return l > 0 ? D.normalize(Infinity, 0) : D.ZERO;
    const e = Math.floor(l);
    return D.normalize(Math.pow(10, l - e), e);
  }

  /** base^p for plain-number base, robust for large p */
  static powOf(base: number, p: number): D {
    if (base <= 0) return D.ZERO;
    return D.pow10(Math.log10(base) * p);
  }

  log10(): number {
    if (this.m <= 0) return -Infinity;
    return Math.log10(this.m) + this.e;
  }

  ln(): number { return this.log10() * Math.LN10; }

  sqrt(): D { return this.pow(0.5); }

  floor(): D {
    if (this.e >= MAX_SIG) return this;
    if (this.e < 0) return this.m < 0 ? D.fromNumber(-1) : D.ZERO;
    return D.fromNumber(Math.floor(this.toNumber()));
  }

  ceil(): D {
    if (this.e >= MAX_SIG) return this;
    if (this.e < 0) return this.m > 0 ? D.ONE : D.ZERO;
    return D.fromNumber(Math.ceil(this.toNumber()));
  }

  round(): D {
    if (this.e >= MAX_SIG) return this;
    return D.fromNumber(Math.round(this.toNumber()));
  }

  // ---------- comparison ----------
  cmp(o: DLike): number {
    const b = D.from(o);
    if (this.m === 0) return b.m === 0 ? 0 : (b.m > 0 ? -1 : 1);
    if (b.m === 0) return this.m > 0 ? 1 : -1;
    if (this.m > 0 && b.m < 0) return 1;
    if (this.m < 0 && b.m > 0) return -1;
    const sign = this.m > 0 ? 1 : -1;
    if (this.e !== b.e) return this.e > b.e ? sign : -sign;
    if (this.m === b.m) return 0;
    return this.m > b.m ? 1 : -1;
  }
  gt(o: DLike) { return this.cmp(o) > 0; }
  gte(o: DLike) { return this.cmp(o) >= 0; }
  lt(o: DLike) { return this.cmp(o) < 0; }
  lte(o: DLike) { return this.cmp(o) <= 0; }
  eq(o: DLike) { return this.cmp(o) === 0; }
  isZero() { return this.m === 0; }
  isPos() { return this.m > 0; }

  static max(a: DLike, b: DLike): D { const x = D.from(a), y = D.from(b); return x.gte(y) ? x : y; }
  static min(a: DLike, b: DLike): D { const x = D.from(a), y = D.from(b); return x.lte(y) ? x : y; }
  max(o: DLike) { return D.max(this, o); }
  min(o: DLike) { return D.min(this, o); }
  clampMin(o: DLike) { return D.max(this, o); }

  // ---------- conversion ----------
  toNumber(): number {
    if (this.m === 0) return 0;
    if (this.e > 308) return this.m > 0 ? Infinity : -Infinity;
    if (this.e < -324) return 0;
    return this.m * Math.pow(10, this.e);
  }

  toString(): string {
    if (this.m === 0) return '0';
    if (this.e >= -6 && this.e < 21) return String(this.toNumber());
    return `${+this.m.toPrecision(15)}e${this.e}`;
  }

  toJSON(): string { return this.toString(); }

  // ---------- economy helpers ----------
  /**
   * Cost of buying `n` levels starting at `level`, geometric growth r:
   *   base * r^level * (r^n - 1) / (r - 1)
   */
  static geoCost(base: D, r: number, level: number, n: number): D {
    if (n <= 0) return D.ZERO;
    const start = base.mul(D.powOf(r, level));
    if (r === 1) return start.mul(n);
    const factor = D.powOf(r, n).sub(1).div(r - 1);
    return start.mul(factor);
  }

  /** Max levels affordable with `money` (geometric). */
  static geoMaxAffordable(base: D, r: number, level: number, money: D): number {
    const start = base.mul(D.powOf(r, level));
    if (money.lt(start)) return 0;
    if (r === 1) return Math.floor(money.div(start).toNumber());
    // n = floor(log_r(money*(r-1)/start + 1))
    const x = money.mul(r - 1).div(start).add(1);
    let n = Math.floor(x.log10() / Math.log10(r));
    // guard against float error
    while (n > 0 && D.geoCost(base, r, level, n).gt(money)) n--;
    while (D.geoCost(base, r, level, n + 1).lte(money)) n++;
    return n;
  }
}

export const d = (v: DLike) => D.from(v);
