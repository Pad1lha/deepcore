import { fmt, fmtMoney, fmtTime, fmtMeters, fmtKg, fmtPct } from '../../core/format';
import { ITEMS } from '../../data/items';
import { REGIONS } from '../../data/regions';
import { UPGRADES, WELL } from '../../data/upgrades';
import { MiningScene } from '../../render/scene';
import { agentLayout, tripInfo, waitingMiners } from '../../systems/mining';
import { elevatorRate } from '../../systems/elevator';
import { buyWell, wellCost, wellMax, targetDepth, nextRegion, levelForDepth } from '../../systems/depth';
import * as Inv from '../../systems/inventory';
import { objectives } from '../../systems/progress';
import type { TabFactory } from '../context';
import { bar, esc, h, setBar, setHTML, setText, toggle } from '../dom';
import { buyAmountSelector, shopCard, statRow, upgradeCard } from '../components';
import { icon } from '../icons';
import { play } from '../sfx';

const LIFT_PHASE: Record<string, string> = { loading: 'Carregando', up: 'Subindo', selling: 'Vendendo', down: 'Descendo' };

/** Shop sections: few cards at a time. */
const SECTIONS = [
  { id: 'mine', label: 'Mina', groups: ['miner'] },
  { id: 'lift', label: 'Elevador', groups: ['elevator'] },
  { id: 'sales', label: 'Vendas', groups: ['sales'] },
] as const;
let lastSection: string = 'mine';

export const miningTab: TabFactory = (ctx) => {
  const { g } = ctx;
  const s = () => g.state;

  // ================= STAGE =================
  const canvas = h('canvas');

  const railMarks = h('div', { class: 'rail-marks' });
  const railFill = h('i', { class: 'rail-fill' });
  const railDot = h('div', { class: 'rail-dot' }, h('span', { class: 'num' }));
  const rail = h('div', { class: 'depth-rail', title: 'Profundidade' }, h('div', { class: 'rail-track' }, railFill), railMarks, railDot);
  REGIONS.forEach((r, i) => railMarks.append(h('div', { class: 'rail-mark', title: r.name, style: { top: `${(i / (REGIONS.length - 1)) * 100}%`, '--c': r.palette.accent } as any }, h('i'))));

  const regionName = h('div', { class: 'rt-name' });
  const regionSub = h('div', { class: 'rt-sub num' });
  const regionTag = h('div', { class: 'region-tag' }, regionName, regionSub);

  const goalLabel = h('div', { class: 'gc-label' });
  const goalDetail = h('div', { class: 'gc-detail' });
  const goalBar = bar('lg orange');
  const goalPct = h('span', { class: 'gc-pct num' });
  const goalReward = h('span', { class: 'gc-reward num' });
  const goal = h('div', { class: 'goal-card' },
    h('div', { class: 'gc-k' }, h('span', { html: icon('star') }), h('span', { text: 'OBJETIVO' }), goalPct),
    h('div', { class: 'gc-row' }, goalLabel, goalReward), goalBar, goalDetail);
  let goalKey = '';
  let goalRubies = 0;

  const kIncome = h('div', { class: 'kv num' });
  const bagBar = bar('orange'); const bagLbl = h('div', { class: 'kk' });
  const depBar = bar('purple'); const depLbl = h('div', { class: 'kk' });
  const liftBar = bar(); const liftLbl = h('div', { class: 'kk' });
  const dock = h('div', { class: 'dock' },
    h('div', { class: 'dock-k big' }, h('div', { class: 'kk', text: 'Receita' }), kIncome),
    h('div', { class: 'dock-k' }, bagLbl, bagBar),
    h('div', { class: 'dock-k' }, depLbl, depBar),
    h('div', { class: 'dock-k' }, liftLbl, liftBar),
  );

  const alerts = h('div', { class: 'stage-alerts' });
  const detailsBtn = h('button', { class: 'details-btn', html: `${icon('chart')}<span>Detalhes</span>` });

  const rows = {
    swing: statRow('Golpe'), amount: statRow('Quantidade por golpe'), cap: statRow('Mochila'),
    trip: statRow('Viagem do minerador'), crew: statRow('Mineradores'),
    lcap: statRow('Elevador: carga'), ltravel: statRow('Elevador: subida'), lrate: statRow('Elevador: vazão'),
    depth: statRow('Bônus de profundidade'), luck: statRow('Sorte'),
  };
  const depotList = h('div');
  const drawer = h('aside', { class: 'drawer' },
    h('div', { class: 'drawer-head' }, h('b', { text: 'Detalhes' }), h('button', { class: 'icon-btn sm', html: icon('close'), onclick: () => toggleDrawer(false) })),
    ...Object.values(rows).map((r) => r.el),
    h('div', { class: 'group-title', text: 'No depósito' }), depotList,
  );
  let drawerOpen = false;
  function toggleDrawer(v = !drawerOpen) { drawerOpen = v; toggle(drawer, 'open', v); toggle(detailsBtn, 'on', v); if (v) updateDrawer(); }
  detailsBtn.addEventListener('click', () => toggleDrawer());

  const stage = h('div', { class: 'stage' }, canvas, rail, regionTag, goal, alerts, dock, detailsBtn, drawer);

  // ================= SHOP =================
  const amountSel = buyAmountSelector(ctx);
  const buyN = () => { const m = s().settings.buyAmount; return m === 0 ? Math.max(1, wellMax(g)) : m; };
  const wellCard = shopCard(ctx, {
    icon: 'drill', name: 'Perfuração do Poço', tone: 'orange',
    desc: 'Desce o poço até regiões com minério mais valioso (o elevador demora mais).',
    buy: () => { const ok = buyWell(g, buyN()); if (ok) scene.drill(); return ok; },
    state: () => {
      const n = buyN();
      const cost = wellCost(g, n);
      const can = s().money.gte(cost);
      const inc = g.incomePerSec();
      const nr = nextRegion(g);
      let milestone = null;
      if (nr) {
        const need = levelForDepth(nr.depth);
        milestone = { frac: Math.min(1, s().depth / nr.depth), label: `${nr.name} em ${Math.max(1, need - s().depthLevel)} níveis` };
      }
      return {
        level: String(s().depthLevel), cur: fmtMeters(WELL.metersAt(s().depthLevel)), next: fmtMeters(WELL.metersAt(s().depthLevel + n)),
        cost: fmtMoney(cost), amountLabel: n > 1 ? `+${n} NÍVEIS` : 'PERFURAR', can,
        frac: can ? 1 : s().money.div(cost).toNumber(),
        eta: !can && inc.m > 0 ? `≈ ${fmtTime(cost.sub(s().money).div(inc).toNumber())}` : '',
        milestone,
      };
    },
  });

  const sectionCards: Record<string, { update(): void; el: HTMLElement; ready(): boolean }[]> = {};
  const isReady = (el: HTMLElement) => () => el.classList.contains('ready');
  for (const sec of SECTIONS) {
    const list: { update(): void; el: HTMLElement; ready(): boolean }[] = [];
    if (sec.id === 'mine') list.push({ ...wellCard, ready: isReady(wellCard.el) });
    for (const d of UPGRADES.filter((u) => (sec.groups as readonly string[]).includes(u.group) && (!u.visible || u.visible(s())))) {
      const c = upgradeCard(ctx, d);
      if (d.group === 'miner') c.el.querySelector('.uc-buy')!.addEventListener('click', () => scene.powerUp());
      list.push({ ...c, ready: isReady(c.el) });
    }
    sectionCards[sec.id] = list;
  }
  const shopBody = h('div', { class: 'shop-body' });
  const segBtns = SECTIONS.map((sec) => h('button', { class: 'shop-tab', onclick: () => showSection(sec.id) }, h('span', { text: sec.label }), h('i', { class: 'dot' })));
  function showSection(id: string) {
    lastSection = id;
    shopBody.innerHTML = '';
    for (const c of sectionCards[id]) shopBody.append(c.el);
    segBtns.forEach((b, i) => toggle(b, 'on', SECTIONS[i].id === id));
    play('tick');
  }
  const shop = h('aside', { class: 'shop' },
    h('div', { class: 'shop-head' }, h('div', { class: 'shop-tabs' }, ...segBtns), amountSel.el),
    shopBody);

  const el = h('div', { class: 'tab mine-tab' }, h('div', { class: 'mine-screen' }, stage, shop));

  // ================= scene =================
  const scene = new MiningScene(canvas, g, ctx.fx);
  const ro = new ResizeObserver(() => scene.resize());
  ro.observe(stage);
  showSection(lastSection);
  const offSell = g.bus.on('elevator:sell', ({ trips }) => {
    if (trips > 3) return;
    const r = canvas.getBoundingClientRect();
    const p = scene.sellPoint();
    ctx.coinFly(r.left + p.x, r.top + p.y, 3);
  });

  function frame(dt: number) {
    scene.frame(dt);
    const st = g.stats;
    const m0 = s().miners[0];
    if (m0) setBar(bagBar, m0.bagWeight.div(tripInfo(g).cap).toNumber() || 0);
    const e = s().elevator;
    // the bar is the cabin height: 0 at the depot, full at the surface
    const k = st.elevatorTravel > 0 ? Math.min(1, e.timer / st.elevatorTravel) : 1;
    setBar(liftBar, e.phase === 'loading' ? 0 : e.phase === 'selling' ? 1 : e.phase === 'up' ? k : 1 - k);
  }

  function updateDrawer() {
    const st = g.stats;
    const trip = tripInfo(g);
    const { agents } = agentLayout(st.minerCount);
    setText(rows.swing.v, `${fmtTime(st.swingTime)} (${(1 / st.swingTime).toFixed(1)}/s)`);
    setText(rows.amount.v, `${fmt(st.amountPerSwing)} un`);
    setText(rows.cap.v, fmtKg(st.bagCapacity));
    setText(rows.trip.v, fmtTime(trip.tripTime));
    setText(rows.crew.v, st.minerCount > agents ? `${st.minerCount} (${agents} equipes)` : `${st.minerCount}`);
    setText(rows.lcap.v, fmtKg(st.elevatorCapacity));
    setText(rows.ltravel.v, fmtTime(st.elevatorTravel));
    setText(rows.lrate.v, `${fmtKg(elevatorRate(g))}/s`);
    setText(rows.depth.v, `valor ×${st.depthValueMult.toFixed(2)}`);
    setText(rows.luck.v, `×${st.luck.toFixed(2)}`);
    const ores = ITEMS.filter((it) => (s().inventory[it.id]?.m ?? 0) > 0)
      .sort((a, b) => Inv.get(g, b.id).cmp(Inv.get(g, a.id))).slice(0, 8);
    setHTML(depotList, ores.length
      ? ores.map((it) => `<div class="stat"><span class="k ore-chip"><i class="ore-dot" style="background:${it.color};color:${it.glow}"></i>${esc(it.name)}</span><span class="v">${fmt(Inv.get(g, it.id))}</span></div>`).join('')
      : '<div class="muted" style="font-size:13px">Vazio: o elevador levou tudo para cima.</div>');
  }

  function update() {
    const st = g.stats;
    const inc = g.incomePerSec();
    setText(kIncome, `${fmtMoney(inc)}/s`);

    const m0 = s().miners[0];
    if (m0) {
      const bf = m0.bagWeight.div(tripInfo(g).cap).toNumber() || 0;
      setText(bagLbl, m0.phase === 'waiting' ? 'Mochila · esperando' : `Mochila ${fmtPct(Math.min(1, bf))}`);
      toggle(bagBar, 'full', m0.phase === 'waiting');
    }
    const dfrac = Inv.depotWeight(g).div(st.depotCapacity).toNumber() || 0;
    setText(depLbl, `Depósito ${fmtPct(Math.min(1, dfrac))}`);
    setBar(depBar, dfrac);
    toggle(depBar, 'full', dfrac >= 0.999);
    const idle = s().elevator.phase === 'loading' && Inv.depotWeight(g).m <= 0;
    setText(liftLbl, idle ? 'Elevador · aguardando minério' : `Elevador · ${LIFT_PHASE[s().elevator.phase]}`);

    // region + depth rail
    const r = st.region;
    setText(regionName, r.name);
    regionName.style.color = r.palette.accent;
    const tgt = targetDepth(g);
    setText(regionSub, `${fmtMeters(s().depth)}${s().depth < tgt - 0.5 ? ' ↓' : ''}`);
    const ri = st.regionIndex;
    const nr = REGIONS[ri + 1];
    const within = nr ? Math.min(1, (s().depth - r.depth) / (nr.depth - r.depth)) : 0;
    const pos = (ri + within) / (REGIONS.length - 1);
    railFill.style.transform = `scaleY(${pos.toFixed(4)})`;
    railDot.style.top = `${(pos * 100).toFixed(2)}%`;
    setText(railDot.firstElementChild, fmtMeters(s().depth));
    railMarks.querySelectorAll('.rail-mark').forEach((m, i) => { toggle(m, 'reached', !!s().regionsReached[REGIONS[i].id]); toggle(m, 'here', i === ri); });

    // goal (celebrate when it changes = it was reached)
    const o = objectives(g)[0];
    if (o) {
      if (goalKey && goalKey !== o.label) {
        goal.classList.remove('done'); void goal.offsetWidth; goal.classList.add('done');
        const gr = goal.getBoundingClientRect();
        ctx.sparks(gr.left + gr.width / 2, gr.top + gr.height / 2, goalRubies > 0 ? '#ff3d6e' : '#ffb02e');
        if (goalRubies > 0) ctx.toast(`+${goalRubies} rubis`, { tone: 'ruby', icon: 'ruby', title: 'Objetivo concluído!' });
        play('achievement');
      }
      goalKey = o.label;
      goalRubies = o.rubies ?? 0;
      setText(goalReward, goalRubies > 0 ? `+${goalRubies} ◆` : '');
      goalReward.style.display = goalRubies > 0 ? '' : 'none';
      setText(goalLabel, o.label);
      setText(goalDetail, o.detail);
      setBar(goalBar, o.progress);
      setText(goalPct, fmtPct(o.progress));
    }

    // one alert at most, with the fix
    let al = '';
    if (waitingMiners(g) > 0) al = `<div class="alert-row bad">${icon('warn')}<span><b>Depósito cheio.</b> O elevador não está dando conta: melhore a aba <b>Elevador</b>.</span></div>`;
    else if (dfrac > 0.8) al = `<div class="alert-row">${icon('warn')}<span>Depósito enchendo: o elevador está ficando para trás.</span></div>`;
    setHTML(alerts, al);

    amountSel.update();
    for (const sec of SECTIONS) {
      const list = sectionCards[sec.id];
      for (const c of list) c.update(); // hidden sections too: keeps the "something to buy" dots accurate
      toggle(segBtns[SECTIONS.indexOf(sec)], 'has', list.some((c) => c.ready()));
    }
    if (drawerOpen) updateDrawer();
  }

  return {
    el, update, frame,
    signature: () => UPGRADES.filter((u) => !u.visible || u.visible(s())).length.toString(),
    destroy: () => { ro.disconnect(); scene.dispose(); offSell(); },
  };
};
