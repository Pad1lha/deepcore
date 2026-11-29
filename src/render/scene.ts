import type { Game } from '../engine/game';
import { ITEM } from '../data/items';
import { REGIONS, RegionDef } from '../data/regions';
import { fmt } from '../core/format';
import { tripInfo } from '../systems/mining';
import * as Inv from '../systems/inventory';

type Quality = 'high' | 'medium' | 'low';

interface Particle {
  x: number; y: number; vx: number; vy: number;
  life: number; max: number; size: number; color: string; glow: boolean; grav: number;
}
interface Floater { x: number; y: number; text: string; color: string; life: number; max: number; size: number }
interface Ring { x: number; y: number; r: number; life: number; max: number; color: string }
interface OreSpot { x: number; y: number; r: number; ore: string; phase: number }

function seeded(seed: number) {
  let s = seed >>> 0 || 1;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => t * t * (3 - 2 * t);

/** Animated cross-section of the active tunnel. Pure view: reads game state, never mutates it. */
export class MiningScene {
  private ctx: CanvasRenderingContext2D;
  private W = 0; private H = 0; private dpr = 1;
  private bg: HTMLCanvasElement | null = null;
  private bgKey = '';
  private particles: Particle[] = [];
  private floaters: Floater[] = [];
  private rings: Ring[] = [];
  private dust: { x: number; y: number; s: number; v: number }[] = [];
  private spots: OreSpot[] = [];
  private faceEdge: number[] = [];
  private glowCache = new Map<string, HTMLCanvasElement>();
  private t = 0;
  private shake = 0;
  private regionFlash = 0;
  private lastRegion = -1;
  private belt = 0;
  private vignette: HTMLCanvasElement | null = null;
  private trip: ReturnType<typeof tripInfo> | null = null;
  private power = 0;
  private depotPulse = 0;
  private banner: { text: string; color: string; life: number } | null = null;

  constructor(private canvas: HTMLCanvasElement, private g: Game, private quality: () => Quality) {
    this.ctx = canvas.getContext('2d')!;
    const unsub = [
      g.bus.on('miner:swing', (e) => this.onSwing(e.minerIndex, e.oreId)),
      g.bus.on('ore:rare', (e) => this.onRare(e.minerIndex, e.oreId, e.amount.toNumber())),
      g.bus.on('miner:unload', (e) => this.onUnload(e.minerIndex)),
      g.bus.on('region:reached', () => { this.regionFlash = 1; }),
      g.bus.on('elevator:sell', (e) => this.onSell(fmt(e.value), e.trips)),
    ];
    this.dispose = () => unsub.forEach((u) => u());
    this.resize();
  }

  dispose: () => void;

  resize() {
    const r = this.canvas.getBoundingClientRect();
    const q = this.quality();
    // capped resolution: the scene is soft-lit, so 1.5x is visually identical to 2x at ~half the fill cost
    this.dpr = Math.min(q === 'high' ? 1.5 : 1, window.devicePixelRatio || 1) * (q === 'low' ? 0.75 : 1);
    this.W = Math.max(200, r.width);
    this.H = Math.max(160, r.height);
    this.canvas.width = Math.round(this.W * this.dpr);
    this.canvas.height = Math.round(this.H * this.dpr);
    this.bgKey = '';
    this.vignette = document.createElement('canvas');
    this.vignette.width = this.canvas.width; this.vignette.height = this.canvas.height;
    const vc = this.vignette.getContext('2d')!;
    vc.scale(this.dpr, this.dpr);
    const vg = vc.createRadialGradient(this.W * 0.5, this.H * 0.55, this.H * 0.3, this.W * 0.5, this.H * 0.55, this.W * 0.75);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.65)');
    vc.fillStyle = vg; vc.fillRect(0, 0, this.W, this.H);
    this.dust = Array.from({ length: 40 }, () => ({ x: Math.random() * this.W, y: Math.random() * this.H, s: Math.random() * 1.6 + 0.4, v: Math.random() * 6 + 2 }));
  }

  // ---------- geometry ----------
  private get floorY() { return this.H * 0.74; }
  private get ceilY() { return this.H * 0.24; }
  private get shaftX() { return Math.max(64, this.W * 0.055); }
  private get shaftW() { return 42; }
  private get depotX() { return this.shaftX + this.shaftW + 8; }
  private get depotW() { return Math.max(84, this.W * 0.13); }
  private get faceX() { return this.W * 0.84; }
  private laneY(i: number) { return this.floorY - (i % 3) * 7 - Math.floor(i / 3) * 3; }
  private laneScale(i: number) { return 1 - (i % 3) * 0.08; }
  private mineX(i: number) { return this.faceX - 26 - (i % 3) * 14 - Math.floor(i / 3) * 6; }
  private dropX(i: number) { return this.depotX + this.depotW + 14 + (i % 3) * 12; }

  minerX(i: number): number {
    const m = this.g.state.miners[i];
    if (!m) return 0;
    const st = this.g.stats;
    const a = this.dropX(i), b = this.mineX(i);
    switch (m.phase) {
      case 'mining': return b;
      case 'toDepot': return st.travelTime <= 0 ? a : lerp(b, a, ease(Math.min(1, m.timer / st.travelTime)));
      case 'toMine': return st.travelTime <= 0 ? b : lerp(a, b, ease(Math.min(1, m.timer / st.travelTime)));
      default: return a;
    }
  }

  // ---------- events ----------
  private onSwing(i: number, ore: string) {
    if (i >= this.g.state.miners.length) return;
    const q = this.quality();
    const n = q === 'low' ? 3 : q === 'medium' ? 6 : 10;
    const it = ITEM[ore];
    const x = this.faceX - 4, y = this.laneY(i) - 22 * this.laneScale(i);
    for (let k = 0; k < n; k++) {
      this.particles.push({
        x, y: y + (Math.random() - 0.5) * 16, vx: -(Math.random() * 90 + 30), vy: -(Math.random() * 110 + 20),
        life: 0, max: 0.6 + Math.random() * 0.5, size: Math.random() * 2.6 + 1.2,
        color: Math.random() < 0.6 ? it.color : '#a8a8a8', glow: k < 2, grav: 340,
      });
    }
    if (q !== 'low') this.particles.push({ x, y, vx: 0, vy: 0, life: 0, max: 0.12, size: 12, color: it.glow, glow: true, grav: 0 });
    // fragments arc back into the bag: the player sees the ore being collected
    const sc = this.laneScale(i) * Math.min(1.7, Math.max(0.9, this.H / 300));
    const bx = this.mineX(i) - 10 * sc, by = this.laneY(i) - 30 * sc, T = 0.42, gv = 700;
    for (let k = 0; k < (q === 'low' ? 1 : 3); k++) {
      const sx = x - 6, sy = y + (Math.random() - 0.5) * 10;
      this.particles.push({ x: sx, y: sy, vx: (bx - sx) / T, vy: (by - sy) / T - 0.5 * gv * T, life: -k * 0.04, max: T, size: 2.6, color: it.glow.length === 7 ? it.glow : '#ffffff', glow: true, grav: gv });
    }
  }

  private onRare(i: number, ore: string, amount: number) {
    const it = ITEM[ore];
    const x = this.faceX - 10, y = this.laneY(Math.min(i, 5)) - 30;
    this.rings.push({ x, y, r: 6, life: 0, max: 1.2, color: it.glow });
    this.rings.push({ x, y, r: 2, life: -0.15, max: 1.4, color: it.color });
    const n = this.quality() === 'low' ? 12 : 36;
    for (let k = 0; k < n; k++) {
      const a = Math.random() * Math.PI * 2, sp = Math.random() * 160 + 60;
      this.particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40, life: 0, max: 1 + Math.random() * 0.8, size: Math.random() * 3 + 1.5, color: Math.random() < 0.5 ? it.color : it.glow, glow: true, grav: 60 });
    }
    this.banner = { text: `★ ${it.name.toUpperCase()} ★`, color: it.glow, life: 0 };
    this.floaters.push({ x: Math.max(10, x - 150), y: y - 20 - (this.floaters.length % 3) * 16, text: `${it.name} +${fmt(amount)}`, color: it.glow, life: 0, max: 2.4, size: 15 });
    this.shake = Math.min(1, this.shake + 0.6);
  }

  private onUnload(i: number) {
    this.depotPulse = 1;
    const x = this.depotX + this.depotW * 0.75, y = this.floorY - this.depotH() * 0.85;
    const n = this.quality() === 'low' ? 4 : 10;
    const ore = this.g.state.miners[i]?.lastOre ?? 'cascalho';
    for (let k = 0; k < n; k++) {
      this.particles.push({ x: x + (Math.random() - 0.5) * 20, y, vx: (Math.random() - 0.5) * 40, vy: Math.random() * 30, life: 0, max: 0.6, size: Math.random() * 3 + 1.5, color: ITEM[ore].color, glow: false, grav: 300 });
    }
  }

  floatText(text: string, color = '#7dffb0') {
    this.floaters.push({ x: this.depotX + this.depotW + 10, y: this.floorY - this.depotH() * 0.6, text, color, life: 0, max: 1.8, size: 14 });
  }

  private depotH() { return Math.min(this.H * 0.42, 150); }

  // ---------- caches ----------
  private glowSprite(color: string) {
    let c = this.glowCache.get(color);
    if (c) return c;
    c = document.createElement('canvas');
    c.width = c.height = 64;
    const x = c.getContext('2d')!;
    const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, color);
    gr.addColorStop(0.35, color + '88');
    gr.addColorStop(1, color + '00');
    x.fillStyle = gr;
    x.fillRect(0, 0, 64, 64);
    this.glowCache.set(color, c);
    return c;
  }

  private glow(x: number, y: number, r: number, color: string, alpha = 1) {
    const c = this.ctx;
    c.globalAlpha = alpha;
    c.drawImage(this.glowSprite(color.length === 7 ? color : '#ffffff'), x - r, y - r, r * 2, r * 2);
    c.globalAlpha = 1;
  }

  private buildBackground(region: RegionDef, ri: number) {
    const W = this.W, H = this.H;
    const cv = document.createElement('canvas');
    cv.width = Math.round(W * this.dpr); cv.height = Math.round(H * this.dpr);
    const c = cv.getContext('2d')!;
    c.scale(this.dpr, this.dpr);
    const p = region.palette;
    const rnd = seeded(ri * 977 + 13);
    // deep background
    const bgGr = c.createLinearGradient(0, 0, 0, H);
    bgGr.addColorStop(0, p.bg); bgGr.addColorStop(0.5, p.rock); bgGr.addColorStop(1, p.bg);
    c.fillStyle = bgGr; c.fillRect(0, 0, W, H);
    // strata bands
    for (let i = 0; i < 9; i++) {
      c.fillStyle = i % 2 ? p.rock2 : p.rock;
      c.globalAlpha = 0.35;
      const y0 = (i / 9) * H;
      c.beginPath(); c.moveTo(0, y0);
      for (let x = 0; x <= W; x += 40) c.lineTo(x, y0 + Math.sin(x * 0.01 + i) * 8 + rnd() * 6);
      c.lineTo(W, y0 + H / 9 + 10); c.lineTo(0, y0 + H / 9 + 10); c.fill();
    }
    c.globalAlpha = 1;
    // rock blobs
    for (let i = 0; i < 160; i++) {
      c.fillStyle = rnd() < 0.5 ? p.rock2 : p.bg;
      c.globalAlpha = 0.25 + rnd() * 0.3;
      c.beginPath(); c.ellipse(rnd() * W, rnd() * H, rnd() * 26 + 4, rnd() * 12 + 3, rnd() * 3, 0, Math.PI * 2); c.fill();
    }
    c.globalAlpha = 1;
    // tunnel cavity (lit)
    const ceil = this.ceilY, floor = this.floorY;
    const tun = c.createLinearGradient(0, ceil, 0, floor);
    tun.addColorStop(0, 'rgba(0,0,0,0.25)'); tun.addColorStop(0.6, 'rgba(255,255,255,0.025)'); tun.addColorStop(1, 'rgba(0,0,0,0.45)');
    c.fillStyle = tun;
    c.beginPath();
    c.moveTo(0, ceil);
    for (let x = 0; x <= W; x += 24) c.lineTo(x, ceil + Math.sin(x * 0.05) * 5 + rnd() * 8);
    c.lineTo(W, floor); c.lineTo(0, floor); c.closePath(); c.fill();
    // ceiling mass
    c.fillStyle = p.bg; c.globalAlpha = 0.85;
    c.beginPath(); c.moveTo(0, 0); c.lineTo(W, 0);
    for (let x = W; x >= 0; x -= 20) c.lineTo(x, ceil - 2 + Math.sin(x * 0.07) * 4 + rnd() * 10);
    c.closePath(); c.fill();
    // floor mass
    c.beginPath(); c.moveTo(0, floor);
    for (let x = 0; x <= W; x += 18) c.lineTo(x, floor + rnd() * 3);
    c.lineTo(W, H); c.lineTo(0, H); c.closePath(); c.fill();
    c.globalAlpha = 1;
    // floor rail
    c.strokeStyle = 'rgba(255,255,255,0.08)'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(0, floor + 3); c.lineTo(W, floor + 3); c.stroke();
    c.strokeStyle = p.accent + '55'; c.lineWidth = 1;
    c.beginPath(); c.moveTo(0, floor + 1); c.lineTo(W, floor + 1); c.stroke();
    // support beams
    for (let x = this.depotX + this.depotW + 60; x < this.faceX - 40; x += 120) {
      c.fillStyle = '#1a140e';
      c.fillRect(x, ceil - 6, 8, floor - ceil + 6);
      c.fillRect(x - 14, ceil - 6, 36, 7);
      c.fillStyle = 'rgba(255,200,120,0.06)'; c.fillRect(x + 1, ceil, 2, floor - ceil);
    }
    // region specific decor
    if (region.id === 'cristal' || region.id === 'cobre') {
      for (let i = 0; i < 18; i++) {
        const x = rnd() * W, y = rnd() < 0.5 ? ceil - rnd() * 20 : floor + 8 + rnd() * (H - floor - 10);
        const s = rnd() * 14 + 6;
        c.fillStyle = region.id === 'cristal' ? '#3ad4ff' : '#4fd1a0';
        c.globalAlpha = 0.5;
        c.beginPath(); c.moveTo(x, y - s); c.lineTo(x + s * 0.35, y); c.lineTo(x, y + s * 0.3); c.lineTo(x - s * 0.35, y); c.fill();
      }
      c.globalAlpha = 1;
    }
    if (region.id === 'vulcanica') {
      c.strokeStyle = '#ff5a1f'; c.lineWidth = 2; c.globalAlpha = 0.7;
      for (let i = 0; i < 10; i++) {
        let x = rnd() * W, y = floor + 10 + rnd() * (H - floor - 10);
        c.beginPath(); c.moveTo(x, y);
        for (let k = 0; k < 5; k++) { x += rnd() * 30 - 5; y += rnd() * 10 - 5; c.lineTo(x, y); }
        c.stroke();
      }
      c.globalAlpha = 1;
    }
    if (region.id === 'magnetico') {
      c.strokeStyle = 'rgba(107,140,255,0.18)'; c.lineWidth = 1;
      for (let i = 0; i < 8; i++) {
        c.beginPath(); c.ellipse(W * 0.5, H * 0.5, W * (0.2 + i * 0.07), H * (0.1 + i * 0.05), 0, 0, Math.PI * 2); c.stroke();
      }
    }
    if (region.id === 'fenda') {
      const gr = c.createLinearGradient(W * 0.45, 0, W * 0.55, H);
      gr.addColorStop(0, 'rgba(200,107,255,0)'); gr.addColorStop(0.5, 'rgba(240,200,255,0.25)'); gr.addColorStop(1, 'rgba(200,107,255,0)');
      c.fillStyle = gr;
      c.beginPath(); c.moveTo(W * 0.5, 0);
      for (let y = 0; y <= H; y += 20) c.lineTo(W * 0.5 + Math.sin(y * 0.05) * 14 + rnd() * 8, y);
      for (let y = H; y >= 0; y -= 20) c.lineTo(W * 0.5 + Math.sin(y * 0.05) * 14 - 10 - rnd() * 8, y);
      c.fill();
    }
    // ore face (right wall)
    const fx = this.faceX;
    this.faceEdge = [];
    c.fillStyle = p.rock2;
    c.beginPath(); c.moveTo(W, ceil - 30);
    for (let y = ceil - 30; y <= floor + 6; y += 12) {
      const ex = fx + Math.sin(y * 0.09) * 6 + rnd() * 10;
      this.faceEdge.push(ex);
      c.lineTo(ex, y);
    }
    c.lineTo(W, floor + 6); c.closePath(); c.fill();
    c.strokeStyle = p.accent + '66'; c.lineWidth = 1.5; c.stroke();
    // ore spots in face (dynamic glow drawn per frame)
    this.spots = [];
    const mix = Object.entries(region.mix);
    const total = mix.reduce((a, [, w]) => a + w, 0);
    for (let i = 0; i < 26; i++) {
      let r = rnd() * total, ore = mix[0][0];
      for (const [id, w] of mix) { r -= w; if (r <= 0) { ore = id; break; } }
      const spot = { x: fx + 12 + rnd() * (W - fx - 18), y: ceil + rnd() * (floor - ceil), r: rnd() * 6 + 3, ore, phase: rnd() * 6 };
      this.spots.push(spot);
      c.fillStyle = ITEM[ore].color;
      c.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2, rr = spot.r * (0.7 + rnd() * 0.5);
        c.lineTo(spot.x + Math.cos(a) * rr, spot.y + Math.sin(a) * rr);
      }
      c.fill();
    }
    // lamps
    for (let x = this.depotX + this.depotW + 30; x < fx; x += 120) {
      c.fillStyle = '#2a2a2a'; c.fillRect(x - 6, ceil + 2, 12, 5);
    }
    this.bg = cv;
  }

  // ---------- frame ----------
  frame(dt: number) {
    const g = this.g, st = g.stats, s = g.state;
    const q = this.quality();
    this.t += dt;
    this.trip = tripInfo(g);
    this.power = Math.max(0, this.power - dt * 1.4);
    this.depotPulse = Math.max(0, this.depotPulse - dt * 3);
    const ri = st.regionIndex;
    if (ri !== this.lastRegion) { if (this.lastRegion >= 0) this.regionFlash = 1; this.lastRegion = ri; this.bgKey = ''; }
    const key = `${ri}:${this.W}x${this.H}:${this.dpr}`;
    if (key !== this.bgKey) { this.buildBackground(REGIONS[ri], ri); this.bgKey = key; }
    const c = this.ctx;
    const p = st.region.palette;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const sh = this.shake > 0 && q !== 'low' ? this.shake * 3 : 0;
    this.shake = Math.max(0, this.shake - dt * 2.5);
    c.save();
    if (sh) c.translate((Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh);
    c.drawImage(this.bg!, 0, 0, this.W, this.H);

    c.globalCompositeOperation = 'lighter';
    // lamps glow
    for (let x = this.depotX + this.depotW + 30; x < this.faceX; x += 120) {
      const fl = 0.85 + Math.sin(this.t * 7 + x) * 0.04 + (Math.random() < 0.004 ? -0.4 : 0);
      this.glow(x, this.ceilY + 8, 80, '#ffcf8a', 0.22 * fl);
      this.glow(x, this.ceilY + 6, 10, '#ffffff', 0.8 * fl);
    }
    // ore face glints
    for (const sp of this.spots) {
      const it = ITEM[sp.ore];
      if (it.rarity === 'common' && it.id !== 'ferro' && it.id !== 'cobre') continue;
      const a = 0.25 + 0.25 * Math.sin(this.t * 2 + sp.phase);
      this.glow(sp.x, sp.y, sp.r * 4, it.glow, a);
    }
    // region ambient
    if (st.region.id === 'vulcanica') this.glow(this.W * 0.5, this.H + 40, this.W * 0.7, '#ff5a1f', 0.25 + Math.sin(this.t) * 0.05);
    if (st.region.id === 'cristal') this.glow(this.W * 0.6, this.ceilY, this.W * 0.4, '#3ad4ff', 0.12 + Math.sin(this.t * 0.7) * 0.04);
    if (st.region.id === 'fenda') this.glow(this.W * 0.5, this.H * 0.5, this.H * 0.8, '#c86bff', 0.12 + Math.sin(this.t * 1.3) * 0.06);
    c.globalCompositeOperation = 'source-over';

    this.drawDepot();
    if (s.tech.conveyor && !s.tech.teleport) this.drawConveyor(dt);
    if (s.tech.teleport) this.drawPortals();
    // miners (back lanes first)
    const order = s.miners.map((_, i) => i).sort((a, b) => (b % 3) - (a % 3));
    for (const i of order) this.drawMiner(i);
    if (s.tech.drones) this.drawDrones();

    // dust
    if (q !== 'low') {
      c.fillStyle = p.glow;
      for (const d of this.dust) {
        d.x -= d.v * dt; d.y += Math.sin(this.t + d.x * 0.01) * 0.1;
        if (d.x < 0) { d.x = this.W; d.y = Math.random() * this.H; }
        c.globalAlpha = 0.12 * d.s;
        c.fillRect(d.x, d.y, d.s, d.s);
      }
      c.globalAlpha = 1;
    }
    this.drawParticles(dt);
    c.restore();

    if (this.vignette) c.drawImage(this.vignette, 0, 0, this.W, this.H);
    this.drawBanner(dt);
    if (this.regionFlash > 0) {
      c.fillStyle = p.accent; c.globalAlpha = this.regionFlash * 0.45; c.fillRect(0, 0, this.W, this.H); c.globalAlpha = 1;
      this.regionFlash = Math.max(0, this.regionFlash - dt * 0.8);
    }
  }

  private drawDepot() {
    const c = this.ctx, g = this.g;
    const x = this.depotX, w = this.depotW, h = this.depotH(), fy = this.floorY;
    const y = fy - h;
    // building
    const gr = c.createLinearGradient(x, y, x, fy);
    gr.addColorStop(0, '#1b2636'); gr.addColorStop(1, '#0c121b');
    c.fillStyle = gr;
    c.beginPath(); c.moveTo(x, fy); c.lineTo(x, y); c.lineTo(x + w - 14, y); c.lineTo(x + w, y + 14); c.lineTo(x + w, fy); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(47,224,255,0.45)'; c.lineWidth = 1.2; c.stroke();
    c.fillStyle = 'rgba(255,176,46,0.6)';
    for (let i = 0; i < w - 10; i += 14) { c.beginPath(); c.moveTo(x + 6 + i, fy - 6); c.lineTo(x + 12 + i, fy - 6); c.lineTo(x + 6 + i, fy); c.lineTo(x + i, fy); c.fill(); }
    // fill gauge
    const fill = Math.min(1, Inv.depotWeight(g).div(g.stats.depotCapacity).toNumber() || 0);
    const gx = x + 10, gw = w - 20, gy = y + 30, gh = h - 46;
    c.fillStyle = '#05080d'; c.fillRect(gx, gy, gw, gh);
    const fc = fill > 0.95 ? '#ff4f6b' : fill > 0.75 ? '#ffb02e' : '#2fe0ff';
    const ore = ITEM[g.state.miners[0]?.lastOre ?? 'cascalho'];
    c.fillStyle = ore.color; c.globalAlpha = 0.85;
    c.fillRect(gx + 2, gy + 2 + (gh - 4) * (1 - fill), gw - 4, (gh - 4) * fill);
    c.globalAlpha = 1;
    c.strokeStyle = fc; c.lineWidth = 1 + this.depotPulse * 2; c.strokeRect(gx, gy, gw, gh); c.lineWidth = 1;
    if (this.depotPulse > 0) { c.globalCompositeOperation = 'lighter'; this.glow(gx + gw / 2, gy + gh * (1 - fill), gw, '#2fe0ff', this.depotPulse * 0.5); c.globalCompositeOperation = 'source-over'; }
    c.fillStyle = '#7d91a6'; c.font = '600 9px Orbitron, sans-serif'; c.fillText('DEPÓSITO', x + 10, y + 18);
    c.fillStyle = fc; c.font = '700 11px "JetBrains Mono", monospace'; c.fillText(`${Math.round(fill * 100)}%`, x + w - 40, y + 18);
    this.drawElevator();
  }

  /** Cabin position (top y) for the current elevator phase. */
  private cabinY() {
    const e = this.g.state.elevator, st = this.g.stats;
    const top = 8, bottom = this.floorY - 34;
    const k = st.elevatorTravel > 0 ? Math.min(1, e.timer / st.elevatorTravel) : 1;
    switch (e.phase) {
      case 'loading': return bottom;
      case 'up': return lerp(bottom, top, ease(k));
      case 'selling': return top;
      case 'down': return lerp(top, bottom, ease(k));
    }
  }

  private drawElevator() {
    const c = this.ctx, g = this.g;
    const e = g.state.elevator;
    const x = this.shaftX, w = this.shaftW, fy = this.floorY;
    // shaft
    c.fillStyle = 'rgba(4,7,12,0.85)'; c.fillRect(x, 0, w, fy);
    c.strokeStyle = 'rgba(47,224,255,0.3)'; c.lineWidth = 1;
    c.beginPath(); c.moveTo(x + 0.5, 0); c.lineTo(x + 0.5, fy); c.moveTo(x + w - 0.5, 0); c.lineTo(x + w - 0.5, fy); c.stroke();
    c.strokeStyle = 'rgba(47,224,255,0.08)';
    for (let yy = (this.t * 6) % 24; yy < fy; yy += 24) { c.beginPath(); c.moveTo(x, yy); c.lineTo(x + w, yy + 12); c.stroke(); }
    // surface platform
    c.fillStyle = '#16202e'; c.fillRect(x - 10, 0, w + 20, 6);
    // cable
    const cy = this.cabinY();
    c.strokeStyle = '#8a97a8'; c.lineWidth = 1.5;
    c.beginPath(); c.moveTo(x + w / 2, 0); c.lineTo(x + w / 2, cy); c.stroke();
    // cabin with its cargo
    const cw = w - 8, ch = 30, cx = x + 4;
    c.fillStyle = '#243247'; c.fillRect(cx, cy, cw, ch);
    c.strokeStyle = '#2fe0ff'; c.lineWidth = 1.2; c.strokeRect(cx, cy, cw, ch);
    const cap = g.stats.elevatorCapacity;
    const f = Math.min(1, e.cargoWeight.div(cap).toNumber() || 0);
    const loadK = e.phase === 'loading' ? Math.min(1, e.timer / g.stats.elevatorLoad) : 0;
    const shown = e.phase === 'loading' ? loadK * Math.min(1, Inv.depotWeight(g).div(cap).toNumber() || 0) : e.phase === 'down' ? 0 : f;
    const ore = ITEM[g.state.miners[0]?.lastOre ?? 'cascalho'];
    c.fillStyle = ore.color; c.fillRect(cx + 3, cy + 3 + (ch - 6) * (1 - shown), cw - 6, (ch - 6) * shown);
    c.globalCompositeOperation = 'lighter';
    this.glow(cx + cw / 2, cy + ch + 2, 14, e.phase === 'up' || e.phase === 'down' ? '#ffb02e' : '#2fe0ff', 0.8);
    c.globalCompositeOperation = 'source-over';
  }

  private onSell(value: string, trips: number) {
    if (trips > 3) return;
    const x = this.shaftX + this.shaftW / 2, y = 22;
    this.rings.push({ x, y, r: 4, life: 0, max: 0.8, color: '#7ff3ff' });
    const n = this.quality() === 'low' ? 4 : 12;
    for (let k = 0; k < n; k++) {
      this.particles.push({ x, y, vx: (Math.random() - 0.3) * 160, vy: -Math.random() * 60, life: 0, max: 0.9, size: 2.5, color: '#7ff3ff', glow: true, grav: 260 });
    }
    if (this.g.state.settings.showFloaters) this.floaters.push({ x: x + 30, y: y + 26, text: `+$${value}`, color: '#7dffb0', life: 0, max: 1.8, size: 15 });
  }

  private drawConveyor(dt: number) {
    const c = this.ctx;
    const x0 = this.depotX + this.depotW + 4, x1 = this.faceX - 80, y = this.floorY + 6;
    this.belt += dt * 40;
    c.fillStyle = '#111821'; c.fillRect(x0, y, x1 - x0, 8);
    c.strokeStyle = 'rgba(47,224,255,0.35)'; c.strokeRect(x0, y, x1 - x0, 8);
    c.fillStyle = 'rgba(255,255,255,0.18)';
    for (let x = x0 + (this.belt % 16); x < x1; x += 16) c.fillRect(x, y + 3, 6, 2);
    // chunks riding on the belt
    for (let k = 0; k < 6; k++) {
      const x = x1 - ((this.belt * 1.2 + k * 70) % (x1 - x0));
      const ore = this.g.state.miners[k % this.g.state.miners.length]?.lastOre ?? 'cascalho';
      c.fillStyle = ITEM[ore].color; c.fillRect(x, y - 4, 6, 4);
    }
  }

  private drawPortals() {
    const c = this.ctx;
    c.globalCompositeOperation = 'lighter';
    for (const x of [this.depotX + this.depotW + 20, this.faceX - 50]) {
      const y = this.floorY - 26;
      const pulse = 0.8 + Math.sin(this.t * 4 + x) * 0.2;
      this.glow(x, y, 40 * pulse, '#a66bff', 0.6);
      c.strokeStyle = `rgba(200,160,255,${0.6 * pulse})`; c.lineWidth = 2;
      c.beginPath(); c.ellipse(x, y, 10, 26, 0, 0, Math.PI * 2); c.stroke();
    }
    c.globalCompositeOperation = 'source-over';
  }

  private drawDrones() {
    const c = this.ctx;
    const n = Math.min(3, this.g.state.miners.length);
    for (let k = 0; k < n; k++) {
      const u = (Math.sin(this.t * 0.5 + k * 2.1) + 1) / 2;
      const x = lerp(this.depotX + this.depotW + 20, this.faceX - 40, u);
      const y = this.ceilY + 30 + Math.sin(this.t * 3 + k) * 6 + k * 14;
      c.fillStyle = '#1f2b3b'; c.fillRect(x - 8, y - 3, 16, 6);
      c.fillStyle = '#4c5c6e'; c.fillRect(x - 13, y - 5, 8, 2); c.fillRect(x + 5, y - 5, 8, 2);
      c.globalCompositeOperation = 'lighter';
      this.glow(x, y + 4, 6, Math.sin(this.t * 10 + k) > 0 ? '#ff4f6b' : '#2fe0ff', 0.9);
      c.globalCompositeOperation = 'source-over';
    }
  }

  private drawMiner(i: number) {
    const c = this.ctx, g = this.g, st = g.stats;
    const m = g.state.miners[i];
    if (!m) return;
    const sc = this.laneScale(i) * Math.min(1.7, Math.max(0.9, this.H / 300));
    const x = this.minerX(i), fy = this.laneY(i);
    const walking = m.phase === 'toDepot' || m.phase === 'toMine';
    const facing = m.phase === 'toDepot' || m.phase === 'unloading' || m.phase === 'waiting' ? -1 : 1;
    const step = walking ? Math.sin(this.t * 14 + i) : 0;
    const bob = walking ? Math.abs(step) * 2 : 0;
    c.save();
    c.translate(x, fy);
    c.scale(sc * facing, sc);
    if (this.power > 0) {
      c.globalCompositeOperation = 'lighter';
      this.glow(0, -28, 46 * (1 + (1 - this.power) * 0.6), '#2fe0ff', this.power * 0.9);
      c.globalCompositeOperation = 'source-over';
    }
    // shadow
    c.fillStyle = 'rgba(0,0,0,0.45)'; c.beginPath(); c.ellipse(0, 0, 14, 3, 0, 0, Math.PI * 2); c.fill();
    // legs
    c.strokeStyle = '#2c3a4d'; c.lineWidth = 4; c.lineCap = 'round';
    c.beginPath(); c.moveTo(-3, -16 - bob); c.lineTo(-3 + step * 5, -2); c.moveTo(3, -16 - bob); c.lineTo(3 - step * 5, -2); c.stroke();
    c.fillStyle = '#ff8a3d'; c.fillRect(-6 + step * 5, -3, 6, 3); c.fillRect(0 - step * 5, -3, 6, 3);
    // bag (on the back)
    const trip = this.trip ?? tripInfo(g);
    const fill = Math.min(1, m.bagWeight.div(trip.cap).toNumber() || 0);
    const bx = -15, by = -36 - bob, bw = 10, bhh = 20;
    c.fillStyle = '#121a26'; c.fillRect(bx, by, bw, bhh);
    const oc = ITEM[m.lastOre]?.color ?? '#888';
    c.fillStyle = oc; c.fillRect(bx + 1, by + 1 + (bhh - 2) * (1 - fill), bw - 2, (bhh - 2) * fill);
    c.strokeStyle = fill >= 0.999 ? (Math.sin(this.t * 12) > 0 ? '#ff4f6b' : '#ffb02e') : '#2fe0ff88'; c.lineWidth = 1.2; c.strokeRect(bx, by, bw, bhh);
    // body (exo-suit)
    c.fillStyle = '#3a4a60';
    c.beginPath(); c.moveTo(-7, -16 - bob); c.lineTo(-6, -36 - bob); c.lineTo(6, -36 - bob); c.lineTo(8, -16 - bob); c.closePath(); c.fill();
    c.fillStyle = '#ffb02e'; c.fillRect(-6, -27 - bob, 13, 2);
    // head + visor
    c.fillStyle = '#d0d8e4'; c.beginPath(); c.arc(1, -42 - bob, 6.5, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#2fe0ff'; c.fillRect(2, -44 - bob, 6, 3);
    c.fillStyle = '#ffb02e'; c.fillRect(-6, -49 - bob, 14, 3);
    // helmet lamp
    c.globalCompositeOperation = 'lighter';
    this.glow(9, -47 - bob, 12, '#fff2c0', 0.7);
    c.globalCompositeOperation = 'source-over';
    // arm + pickaxe
    let ang: number;
    if (m.phase === 'mining') {
      const ph = Math.min(1, m.timer / st.swingTime);
      ang = ph < 0.7 ? lerp(0.2, -2.1, ease(ph / 0.7)) : lerp(-2.1, 0.5, (ph - 0.7) / 0.3);
    } else if (m.phase === 'unloading') ang = -1.2 + Math.sin(this.t * 10) * 0.4;
    else ang = 0.6 + step * 0.3;
    c.save();
    c.translate(4, -32 - bob);
    c.rotate(ang);
    c.strokeStyle = '#3a4a60'; c.lineWidth = 4; c.beginPath(); c.moveTo(0, 0); c.lineTo(10, 4); c.stroke();
    c.strokeStyle = '#8a6a48'; c.lineWidth = 2.4; c.beginPath(); c.moveTo(8, 3); c.lineTo(22, 8); c.stroke();
    c.strokeStyle = '#c9d4e2'; c.lineWidth = 3; c.beginPath(); c.moveTo(18, -2); c.quadraticCurveTo(24, 6, 22, 16); c.stroke();
    c.globalCompositeOperation = 'lighter';
    this.glow(22, 15, 6, '#2fe0ff', 0.9);
    c.globalCompositeOperation = 'source-over';
    c.restore();
    c.restore();
    // waiting indicator
    if (m.phase === 'waiting') {
      c.fillStyle = Math.sin(this.t * 6) > 0 ? '#ff4f6b' : '#ffb02e';
      c.font = '700 14px Orbitron, sans-serif';
      c.fillText('!', x - 3, fy - 62 * sc);
    }
  }

  private drawParticles(dt: number) {
    const c = this.ctx;
    const max = this.quality() === 'low' ? 80 : this.quality() === 'medium' ? 220 : 420;
    if (this.particles.length > max) this.particles.splice(0, this.particles.length - max);
    const alive: Particle[] = [];
    const glows: Particle[] = [];
    // pass 1: physics + solid particles (no composite switching per particle)
    for (const p of this.particles) {
      p.life += dt;
      if (p.life >= p.max) continue;
      alive.push(p);
      if (p.life < 0) continue;
      p.vy += p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.grav > 100 && p.grav < 600 && p.y > this.floorY) { p.y = this.floorY; p.vy *= -0.3; p.vx *= 0.6; }
      if (p.glow) { glows.push(p); continue; }
      c.globalAlpha = 1 - p.life / p.max; c.fillStyle = p.color; c.fillRect(p.x, p.y, p.size, p.size);
    }
    c.globalAlpha = 1;
    // pass 2: all glows in one additive batch
    if (glows.length) {
      c.globalCompositeOperation = 'lighter';
      for (const p of glows) this.glow(p.x, p.y, p.size * 3, p.color.length === 7 ? p.color : '#ffffff', 1 - p.life / p.max);
      c.globalCompositeOperation = 'source-over';
    }
    this.particles = alive;
    for (const r of this.rings) {
      r.life += dt;
      if (r.life < 0) continue;
      const k = r.life / r.max;
      c.strokeStyle = r.color; c.globalAlpha = Math.max(0, 1 - k); c.lineWidth = 2;
      c.beginPath(); c.arc(r.x, r.y, r.r + k * 90, 0, Math.PI * 2); c.stroke();
      c.globalAlpha = 1;
    }
    this.rings = this.rings.filter((r) => r.life < r.max);
    for (const f of this.floaters) {
      f.life += dt;
      const k = f.life / f.max;
      const pop = k < 0.12 ? 0.6 + (k / 0.12) * 0.5 : k < 0.2 ? 1.1 - ((k - 0.12) / 0.08) * 0.1 : 1;
      c.globalAlpha = k < 0.8 ? 1 : (1 - k) / 0.2;
      c.font = `700 ${Math.round(f.size * pop)}px "JetBrains Mono", monospace`;
      c.fillStyle = '#000'; c.fillText(f.text, f.x + 1, f.y - k * 40 + 1);
      c.fillStyle = f.color; c.fillText(f.text, f.x, f.y - k * 40);
      c.globalAlpha = 1;
    }
    this.floaters = this.floaters.filter((f) => f.life < f.max);
  }

  private drawBanner(dt: number) {
    const b = this.banner;
    if (!b) return;
    b.life += dt;
    const D = 1.8;
    if (b.life > D) { this.banner = null; return; }
    const c = this.ctx;
    const k = b.life / D;
    const a = k < 0.1 ? k / 0.1 : k > 0.75 ? (1 - k) / 0.25 : 1;
    const y = this.H * 0.42;
    c.globalAlpha = a * 0.55;
    c.fillStyle = '#000';
    c.fillRect(0, y - 26, this.W, 46);
    c.globalAlpha = a;
    c.globalCompositeOperation = 'lighter';
    this.glow(this.W / 2, y - 4, this.W * 0.35, b.color, 0.35 * a);
    c.globalCompositeOperation = 'source-over';
    c.textAlign = 'center';
    c.font = '800 12px Orbitron, sans-serif';
    c.fillStyle = '#ffffffaa';
    c.fillText('ACHADO RARO', this.W / 2, y - 10);
    c.font = `800 ${Math.round(22 + (k < 0.1 ? (1 - k / 0.1) * 10 : 0))}px Orbitron, sans-serif`;
    c.fillStyle = b.color;
    c.fillText(b.text, this.W / 2, y + 14);
    c.textAlign = 'left';
    c.globalAlpha = 1;
  }

  /** Visual feedback hooks used by the UI. */
  powerUp() { this.power = 1; }
  drill() {
    this.shake = 1;
    const n = this.quality() === 'low' ? 10 : 40;
    for (let k = 0; k < n; k++) {
      this.particles.push({ x: Math.random() * this.W, y: this.ceilY + Math.random() * 10, vx: (Math.random() - 0.5) * 30, vy: Math.random() * 40, life: -Math.random() * 0.3, max: 1.4, size: Math.random() * 3 + 1.5, color: REGIONS[this.lastRegion]?.palette.rock2 ?? '#555', glow: false, grav: 420 });
    }
  }
  /** Point in canvas CSS pixels where sale coins start. */
  depotPoint() { return { x: this.depotX + this.depotW * 0.5, y: this.floorY - this.depotH() * 0.7 }; }
  /** Top of the elevator shaft, where cargo is sold. */
  sellPoint() { return { x: this.shaftX + this.shaftW / 2, y: 18 }; }

}
