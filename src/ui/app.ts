import { fmt, fmtMoney, fmtTime } from '../core/format';
import { ITEM, RARITY_INFO } from '../data/items';
import { REGIONS } from '../data/regions';
import { ACHIEVEMENTS } from '../data/achievements';
import type { Game } from '../engine/game';
import { availableSpeeds, chronoStats, setSpeed } from '../systems/chrono';
import { dailyAvailable, objectives, TABS } from '../systems/progress';
import type { TabFactory, TabView, UICtx } from './context';
import { bar, h, setBar, setText, toggle } from './dom';
import { icon } from './icons';
import { settingsModal } from './modals';
import { play, setSoundEnabled, unlockAudio } from './sfx';
import { miningTab } from './tabs/mining';
import { forgeTab } from './tabs/forge';
import { marketTab } from './tabs/market';
import { staffTab, techTab } from './tabs/staff';
import { chronoTab } from './tabs/chrono';
import { progressTab } from './tabs/progress';
import { achievementsTab } from './tabs/achievements';

const FACTORIES: Record<string, TabFactory> = {
  mining: miningTab, forge: forgeTab, market: marketTab, staff: staffTab, tech: techTab,
  chrono: chronoTab, progress: progressTab, achievements: achievementsTab,
};

export interface AppHooks {
  save(): void;
  reset(): void;
  importSave(text: string): void;
}

export function mountApp(root: HTMLElement, g: Game, hooks: AppHooks): UICtx & { frame(dt: number): void } {
  const s = () => g.state;

  // ---------------- toasts & modals ----------------
  const toasts = h('div', { class: 'toasts' });
  let toastBudget = 0;
  const rareToastAt: Record<string, number> = {};
  function toast(text: string, opts: { tone?: string; icon?: string; title?: string; ms?: number } = {}) {
    if (toasts.children.length >= 4) toasts.firstElementChild?.remove();
    const el = h('div', { class: `toast ${opts.tone ?? ''}` },
      h('span', { html: icon(opts.icon ?? 'star') }),
      h('div', {}, opts.title ? h('b', { text: opts.title }) : null, h('span', { text })),
    );
    toasts.append(el);
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 360); }, opts.ms ?? 4200);
  }
  function openModal(content: HTMLElement, opts: { onClose?: () => void; dismissable?: boolean } = {}) {
    const back = h('div', { class: 'modal-back' }, content);
    const close = () => { back.remove(); opts.onClose?.(); };
    if (opts.dismissable !== false) back.addEventListener('pointerdown', (e) => { if (e.target === back) close(); });
    document.body.append(back);
    return close;
  }

  // ---------------- juice: coins & sparks (DOM, GPU transforms only) ----------------
  const fxLayer = h('div', { class: 'fx-layer' });
  let liveCoins = 0;
  function coinFly(x: number, y: number, n = 3) {
    if (s().settings.quality === 'low') return;
    const target = moneyIco.getBoundingClientRect();
    const tx = target.left + target.width / 2, ty = target.top + target.height / 2;
    for (let i = 0; i < n && liveCoins < 14; i++) {
      liveCoins++;
      const c = h('i', { class: 'coin-fly' });
      fxLayer.append(c);
      const sx = x + (Math.random() - 0.5) * 30, sy = y + (Math.random() - 0.5) * 20;
      const mx = (sx + tx) / 2 + (Math.random() - 0.5) * 160, my = Math.min(sy, ty) - 60 - Math.random() * 80;
      const anim = c.animate([
        { transform: `translate(${sx}px,${sy}px) scale(0.4)`, opacity: 0 },
        { transform: `translate(${sx}px,${sy - 20}px) scale(1.1)`, opacity: 1, offset: 0.12 },
        { transform: `translate(${mx}px,${my}px) scale(1)`, opacity: 1, offset: 0.55 },
        { transform: `translate(${tx}px,${ty}px) scale(0.5)`, opacity: 0.9 },
      ], { duration: 700 + i * 90, easing: 'cubic-bezier(.45,0,.55,1)', delay: i * 60 });
      anim.onfinish = () => {
        c.remove(); liveCoins--;
        moneyBox.classList.remove('hit'); void moneyBox.offsetWidth; moneyBox.classList.add('hit');
        play('coin');
      };
    }
  }
  function sparks(x: number, y: number, color = '#2fe0ff') {
    if (s().settings.quality === 'low') return;
    const n = s().settings.quality === 'high' ? 12 : 6;
    for (let i = 0; i < n; i++) {
      const p = h('i', { class: 'spark', style: { background: color, boxShadow: `0 0 8px ${color}` } });
      fxLayer.append(p);
      const a = Math.random() * Math.PI * 2, d = 30 + Math.random() * 50;
      p.animate([
        { transform: `translate(${x}px,${y}px) scale(1)`, opacity: 1 },
        { transform: `translate(${x + Math.cos(a) * d}px,${y + Math.sin(a) * d}px) scale(0.2)`, opacity: 0 },
      ], { duration: 450 + Math.random() * 250, easing: 'cubic-bezier(.2,.8,.3,1)' }).onfinish = () => p.remove();
    }
  }

  const ctx: UICtx & { frame(dt: number): void } = {
    g, toast, openModal,
    setTab: (id) => selectTab(id),
    save: hooks.save,
    fx: () => s().settings.quality,
    coinFly, sparks,
    frame: (dt) => frame(dt),
  };
  setSoundEnabled(s().settings.sound);
  window.addEventListener('pointerdown', unlockAudio, { capture: true });

  // ---------------- top bar ----------------
  const moneyV = h('div', { class: 'res-val num' });
  const moneyS = h('div', { class: 'res-sub num' });
  const moneyIco = h('span', { html: icon('coin') });
  const moneyBox = h('div', { class: 'res money' }, moneyIco, h('div', {}, h('div', { class: 'res-label', text: 'Créditos' }), moneyV, moneyS));
  const rubyV = h('div', { class: 'res-val num' });
  const fragRes = h('div', { class: 'res frag' }, h('span', { html: icon('star') }), h('div', {}, h('div', { class: 'res-label', text: 'Fragmentos' }), h('div', { class: 'res-val num' })));
  const chronoV = h('div', { class: 'res-val num' });
  const chronoS = h('div', { class: 'res-sub num' });
  const chronoRes = h('div', { class: 'res chrono', title: 'Carga Cronal / Eco Temporal' }, h('span', { html: icon('chrono') }), h('div', {}, h('div', { class: 'res-label', text: 'Carga · Eco' }), chronoV, chronoS));
  const speedCtl = h('div', { class: 'speed-ctl', title: 'Aceleração (consome Carga Cronal)' });
  const dailyBtn = h('button', { class: 'icon-btn', title: 'Recompensa diária', html: icon('calendar'), onclick: () => selectTab('achievements') });
  const soundBtn = h('button', { class: 'icon-btn', title: 'Som', onclick: () => {
    s().settings.sound = !s().settings.sound;
    setSoundEnabled(s().settings.sound);
    renderSoundBtn();
    if (s().settings.sound) { unlockAudio(); play('tick'); }
  } });
  const renderSoundBtn = () => { soundBtn.innerHTML = icon(s().settings.sound ? 'sound' : 'mute'); toggle(soundBtn, 'off', !s().settings.sound); };
  renderSoundBtn();
  const settingsBtn = h('button', { class: 'icon-btn', title: 'Configurações', html: icon('settings'), onclick: () => settingsModal(ctx, hooks.reset, hooks.importSave) });
  const top = h('header', { class: 'topbar' },
    h('div', { class: 'logo' }, h('div', { class: 'logo-mark' }, h('i')), h('div', {}, h('div', { class: 'logo-text', html: 'DEEP<b>CORE</b>' }), h('div', { class: 'logo-sub', text: 'MINING OPERATIONS' }))),
    h('div', { class: 'res-bar' },
      moneyBox,
      h('div', { class: 'res rubies' }, h('span', { html: icon('ruby') }), h('div', {}, h('div', { class: 'res-label', text: 'Rubis' }), rubyV)),
      fragRes, chronoRes,
    ),
    speedCtl, dailyBtn, soundBtn, settingsBtn,
  );
  let speedKey = '-';

  // ---------------- nav ----------------
  const nav = h('nav', { class: 'sidenav' });
  let navKey = '';
  let current = 'mining';
  let view: TabView | null = null;
  let viewSig = '';
  const viewEl = h('main', { class: 'view' });

  function buildNav() {
    const unlocked = TABS.filter((t) => s().unlocked[t.id]);
    nav.innerHTML = '';
    for (const t of unlocked) {
      nav.append(h('button', { class: `nav-btn ${t.id === current ? 'active' : ''}`, 'data-tab': t.id, onclick: () => selectTab(t.id), html: `${icon(t.icon)}<span>${t.label}</span>` }));
    }
    const next = TABS.find((t) => !s().unlocked[t.id] && t.target);
    if (next) {
      const b = bar('sm orange');
      nav.append(h('div', { class: 'nav-locked' }, h('div', { class: 'row', html: `${icon('lock')}<span>${next.label}</span>` }), h('div', { style: { fontSize: '11.5px', marginTop: '2px' }, text: next.hint }), b));
    }
  }

  function selectTab(id: string) {
    if (!s().unlocked[id]) return;
    current = id;
    view?.destroy?.();
    viewEl.innerHTML = '';
    view = FACTORIES[id](ctx);
    viewSig = view.signature?.() ?? '';
    viewEl.append(view.el);
    navKey = '';
  }

  // ---------------- footer ----------------
  const objStrip = h('div', { class: 'obj-strip' });
  objStrip.addEventListener('click', (e) => {
    const o = (e.target as HTMLElement).closest<HTMLElement>('[data-tab]');
    if (o?.dataset.tab) selectTab(o.dataset.tab);
  });
  const saveInd = h('div', { class: 'save-ind' });
  const foot = h('footer', { class: 'footer' }, h('span', { class: 'muted', style: { fontFamily: 'var(--f-display)', fontSize: '10px', letterSpacing: '0.2em' }, text: 'OBJETIVOS' }), objStrip, saveInd);

  root.append(top, nav, viewEl, foot, h('div', { class: 'scanlines' }));
  document.body.append(toasts, fxLayer);
  selectTab('mining');

  // ---------------- events → feedback ----------------
  const bus = g.bus;
  bus.on('ore:discovered', ({ oreId }) => {
    const it = ITEM[oreId];
    play('unlock');
    toast(`${it.name} — ${RARITY_INFO[it.rarity].label}`, { tone: it.rarity === 'common' ? 'good' : 'rare', icon: 'gem', title: it.kind === 'ore' ? 'Novo minério descoberto!' : 'Novo produto fabricado!' });
  });
  bus.on('ore:rare', ({ oreId }) => {
    const it = ITEM[oreId];
    play('rare');
    // common rares are celebrated in the scene; only epic+ finds also get a toast
    if (RARITY_INFO[it.rarity].order < 3 || toastBudget > 2) return;
    const now = Date.now();
    if (now - (rareToastAt[oreId] ?? 0) < 30000) return;
    rareToastAt[oreId] = now;
    toastBudget++;
    toast(`${it.name} encontrado na frente de lavra!`, { tone: 'rare', icon: 'gem', title: 'Achado raro', ms: 3000 });
  });
  bus.on('region:reached', ({ regionIndex }) => {
    const r = REGIONS[regionIndex];
    play('region');
    const b = h('div', { class: 'region-banner' }, h('div', { class: 'k', text: 'NOVA REGIÃO ALCANÇADA' }), h('div', { class: 'n', text: r.name, style: { color: r.palette.accent, textShadow: `0 0 30px ${r.palette.accent}` } }), h('div', { class: 'muted', text: r.desc }));
    document.body.append(b);
    setTimeout(() => b.remove(), 3500);
  });
  bus.on('achievement', ({ id }) => {
    const a = ACHIEVEMENTS.find((x) => x.id === id)!;
    play('achievement');
    toast(`${a.name} · +${a.rubies} rubis · +2% vendas`, { tone: 'ach', icon: 'trophy', title: 'Conquista desbloqueada!' });
  });
  bus.on('unlock', ({ label, key }) => {
    navKey = '';
    if (key !== 'mining' && key !== 'market') {
      play('unlock');
      toast(`${label} disponível na navegação.`, { tone: 'good', icon: 'star', title: 'Novo sistema desbloqueado' });
    }
  });
  bus.on('contract:new', () => toast('Um comprador enviou uma proposta de contrato.', { icon: 'contract', title: 'Novo contrato', ms: 3000 }));
  bus.on('contract:done', ({ reward, rubies }) => { play('buyBig'); toast(`+${fmtMoney(reward)}${rubies ? ` · +${rubies} rubis` : ''}`, { tone: 'good', icon: 'contract', title: 'Contrato concluído' }); });
  bus.on('contract:expired', () => toast('O prazo do contrato acabou. O material entregue voltou ao estoque.', { tone: 'warn', icon: 'contract' }));
  bus.on('notice', ({ text, tone }) => toast(text, { tone: tone ?? '', icon: tone === 'warn' ? 'warn' : 'star' }));
  bus.on('rupture', ({ fragments, count }) => {
    play('rupture');
    toast(`+${fmt(fragments)} Fragmentos de Origem. Ruptura nº ${count}.`, { tone: 'ach', icon: 'rupture', title: 'Núcleo rompido!', ms: 6000 });
    selectTab('mining');
  });
  bus.on('purchase', ({ kind, levels }) => {
    play(kind === 'tech' || kind === 'forge' || levels >= 10 ? 'buyBig' : 'buy');
    if (view?.signature && view.signature() !== viewSig) selectTab(current);
  });

  // ---------------- frame loop (UI only) ----------------
  // Credits roll smoothly toward the real value instead of jumping.
  let shownMoney = s().money;
  let lastMoney = s().money;
  let slowAcc = 1;
  let objKey = '';
  function frame(dt: number) {
    const real = s().money;
    if (real.lt(shownMoney) || shownMoney.m <= 0) shownMoney = real;
    else shownMoney = shownMoney.add(real.sub(shownMoney).mul(Math.min(1, dt * 10)));
    if (real.sub(shownMoney).abs().lt(real.mul(1e-4))) shownMoney = real;
    setText(moneyV, fmtMoney(shownMoney));
    view?.frame?.(dt);
    slowAcc += dt;
    if (slowAcc >= 0.125) { slowAcc = 0; update(); }
  }

  function update() {
    toastBudget = Math.max(0, toastBudget - 0.06);
    const inc = g.incomePerSec();
    setText(moneyS, `${fmtMoney(inc)}/s`);
    if (s().money.gt(lastMoney.mul(1.5)) && lastMoney.m > 0) { moneyBox.classList.remove('hit'); void moneyBox.offsetWidth; moneyBox.classList.add('hit'); }
    lastMoney = s().money;
    setText(rubyV, String(s().rubies));
    const hasFrag = s().prestige.totalFragments.m > 0;
    fragRes.style.display = hasFrag ? '' : 'none';
    if (hasFrag) setText(fragRes.querySelector('.res-val'), fmt(s().prestige.fragments));
    const cs = chronoStats(g);
    chronoRes.style.display = s().unlocked.chrono ? '' : 'none';
    setText(chronoV, `${fmtTime(s().chrono.charge)}`);
    setText(chronoS, `eco ${fmtTime(s().chrono.echo)} / ${fmtTime(cs.echoCap)}`);
    // speed control
    const speeds = s().unlocked.chrono ? availableSpeeds(g) : [];
    const key = speeds.join(',');
    if (key !== speedKey) {
      speedKey = key;
      speedCtl.innerHTML = '';
      speedCtl.style.display = speeds.length ? '' : 'none';
      for (const x of speeds) speedCtl.append(h('button', { 'data-x': String(x), text: `${x}x`, onclick: () => setSpeed(g, x) }));
    }
    speedCtl.querySelectorAll<HTMLButtonElement>('button').forEach((b) => {
      const x = Number(b.dataset.x);
      toggle(b, 'on', s().chrono.speed === x);
      const dis = x > 1 && s().chrono.charge < 1;
      if (b.disabled !== dis) b.disabled = dis;
    });
    toggle(dailyBtn, 'alert', dailyAvailable(s()));
    dailyBtn.style.display = s().unlocked.achievements ? '' : 'none';

    // nav
    const nk = TABS.filter((t) => s().unlocked[t.id]).map((t) => t.id).join(',') + '|' + current;
    if (nk !== navKey) { navKey = nk; buildNav(); }
    const next = TABS.find((t) => !s().unlocked[t.id] && t.target);
    if (next?.target) {
      const { cur, max } = next.target(s());
      setBar(nav.querySelector('.nav-locked .bar') as HTMLElement, cur.div(max).toNumber());
    }

    // footer objectives: rebuild only when the goals change, otherwise just move the bars
    const obj = objectives(g);
    const ok = obj.map((o) => o.label).join('|');
    if (ok !== objKey) {
      objKey = ok;
      objStrip.innerHTML = '';
      for (const o of obj) objStrip.append(h('div', { class: 'obj', 'data-tab': o.tab, title: o.detail }, h('div', { class: 't', text: o.label }), bar('sm orange')));
    }
    obj.forEach((o, i) => setBar(objStrip.children[i]?.querySelector('.bar') as HTMLElement, o.progress));
    setText(saveInd, `salvo há ${fmtTime((Date.now() - s().lastSave) / 1000)}`);

    if (view) {
      if (view.signature && view.signature() !== viewSig) selectTab(current);
      view.update();
    }
  }
  update();
  return ctx;
}
