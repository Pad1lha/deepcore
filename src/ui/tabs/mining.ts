import { D } from '../../core/bignum';
import { fmt, fmtMoney, fmtTime, fmtMeters, fmtKg, fmtPct } from '../../core/format';
import { ITEM, ITEMS, RARITY_INFO } from '../../data/items';
import { REGIONS } from '../../data/regions';
import { UPGRADES, WELL } from '../../data/upgrades';
import { MiningScene } from '../../render/scene';
import { agentLayout, extractionRate, tripInfo, waitingMiners } from '../../systems/mining';
import { buyWell, wellCost, wellMax, targetDepth, nextRegion, levelForDepth } from '../../systems/depth';
import * as Inv from '../../systems/inventory';
import { objectives } from '../../systems/progress';
import type { TabFactory } from '../context';
import { bar, esc, h, setBar, setHTML, setText, toggle } from '../dom';
import { buyAmountSelector, shopCard, statRow, upgradeCard } from '../components';
import { icon } from '../icons';
import { play } from '../sfx';

const PHASE_LABEL: Record<string, string> = {
  mining: 'Extraindo', toDepot: 'Indo ao depósito', unloading: 'Descarregando', waiting: 'Depósito cheio', toMine: 'Voltando à lavra',
};

export const miningTab: TabFactory = (ctx) => {
  const { g } = ctx;
  const s = () => g.state;

  // ================= STAGE (scene + overlays) =================
  const canvas = h('canvas');

  // --- depth rail (left edge) ---
  const railMarks = h('div', { class: 'rail-marks' });
  const railFill = h('i', { class: 'rail-fill' });
  const railDot = h('div', { class: 'rail-dot' }, h('span', { class: 'num' }));
  const rail = h('div', { class: 'depth-rail', title: 'Profundidade' }, h('div', { class: 'rail-track' }, railFill), railMarks, railDot);
  REGIONS.forEach((r, i) => {
    railMarks.append(h('div', { class: 'rail-mark', style: { top: `${(i / (REGIONS.length - 1)) * 100}%`, '--c': r.palette.accent } as any },
      h('i'), h('span', { text: r.name.split(' ').slice(-1)[0] })));
  });

  // --- region tag (top-left) ---
  const regionName = h('div', { class: 'rt-name' });
  const regionSub = h('div', { class: 'rt-sub num' });
  const regionTag = h('div', { class: 'region-tag' }, h('div', { class: 'rt-k', text: 'REGIÃO' }), regionName, regionSub);

  // --- goal card (top-center) ---
  const goalLabel = h('div', { class: 'gc-label' });
  const goalDetail = h('div', { class: 'gc-detail' });
  const goalBar = bar('lg orange');
  const goalPct = h('span', { class: 'gc-pct num' });
  const goal = h('div', { class: 'goal-card' },
    h('div', { class: 'gc-k' }, h('span', { html: icon('star') }), h('span', { text: 'OBJETIVO ATUAL' }), goalPct),
    goalLabel, goalBar, goalDetail);
  let goalKey = '';

  // --- live ore chip (top-right) ---
  const oreChip = h('div', { class: 'ore-now' });

  // --- bottom dock ---
  const kIncome = h('div', { class: 'kv num' }); const kIncomeS = h('div', { class: 'ks num' });
  const kExtract = h('div', { class: 'kv num' }); const kExtractS = h('div', { class: 'ks num' });
  const cycleBar = bar(); const cycleLbl = h('div', { class: 'kk' });
  const bagBar = bar('orange'); const bagLbl = h('div', { class: 'kk' });
  const depBar = bar('purple'); const depLbl = h('div', { class: 'kk' });
  const dock = h('div', { class: 'dock' },
    h('div', { class: 'dock-k big' }, h('div', { class: 'kk', text: 'Receita' }), kIncome, kIncomeS),
    h('div', { class: 'dock-k big' }, h('div', { class: 'kk', text: 'Extração' }), kExtract, kExtractS),
    h('div', { class: 'dock-k' }, cycleLbl, cycleBar),
    h('div', { class: 'dock-k' }, bagLbl, bagBar),
    h('div', { class: 'dock-k' }, depLbl, depBar),
  );

  const alerts = h('div', { class: 'stage-alerts' });
  const detailsBtn = h('button', { class: 'details-btn', html: `${icon('chart')}<span>Detalhes</span>` });

  // --- details drawer ---
  const rows = {
    swing: statRow('Velocidade de golpe'), amount: statRow('Quantidade por golpe'), cap: statRow('Capacidade da bolsa'),
    weight: statRow('Peso médio / unidade'), travel: statRow('Deslocamento (ida)'), unload: statRow('Descarga'),
    trip: statRow('Viagem completa'), luck: statRow('Sorte (raros)'), crew: statRow('Mineradores'), depthMult: statRow('Bônus de profundidade'),
  };
  const crewList = h('div');
  const depotList = h('div');
  const drawer = h('aside', { class: 'drawer' },
    h('div', { class: 'drawer-head' }, h('b', { text: 'Detalhes da operação' }), h('button', { class: 'icon-btn sm', html: icon('close'), onclick: () => toggleDrawer(false) })),
    h('div', { class: 'group-title', text: 'Minerador' }), ...Object.values(rows).map((r) => r.el),
    h('div', { class: 'group-title', text: 'Equipes em campo' }), crewList,
    h('div', { class: 'group-title', text: 'Estoque do depósito' }), depotList,
  );
  let drawerOpen = false;
  function toggleDrawer(v = !drawerOpen) { drawerOpen = v; toggle(drawer, 'open', v); toggle(detailsBtn, 'on', v); if (v) updateDrawer(); }
  detailsBtn.addEventListener('click', () => toggleDrawer());

  const stage = h('div', { class: 'stage' }, canvas, rail, regionTag, goal, oreChip, alerts, dock, detailsBtn, drawer);

  // ================= SHOP (right) =================
  const amountSel = buyAmountSelector(ctx);
  const buyN = () => { const m = s().settings.buyAmount; return m === 0 ? Math.max(1, wellMax(g)) : m; };
  const wellCard = shopCard(ctx, {
    icon: 'drill', name: 'Perfuração do Poço', tone: 'orange',
    desc: 'Aprofunda o poço. Regiões mais profundas têm minérios mais valiosos e maior rendimento.',
    buy: () => { const ok = buyWell(g, buyN()); if (ok) scene.drill(); return ok; },
    state: () => {
      const n = buyN();
      const cost = wellCost(g, n);
      const can = s().money.gte(cost);
      const inc = g.incomePerSec();
      const nr = nextRegion(g);
      let milestone = null;
      if (nr) {
        const prevDepth = REGIONS[g.stats.regionIndex].depth;
        const need = levelForDepth(nr.depth);
        milestone = { frac: Math.min(1, (s().depth - prevDepth) / (nr.depth - prevDepth)), label: `${nr.name} em ${Math.max(1, need - s().depthLevel)} níveis` };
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
  const cards: { update(): void }[] = [wellCard];
  const shopBody = h('div', { class: 'shop-body' }, h('div', { class: 'group-title', text: 'Escavação' }), wellCard.el);
  const groups: [string, string][] = [['miner', 'Equipamento do minerador'], ['storage', 'Armazenamento']];
  for (const [gid, label] of groups) {
    const defs = UPGRADES.filter((u) => u.group === gid && (!u.visible || u.visible(s())));
    if (!defs.length) continue;
    shopBody.append(h('div', { class: 'group-title', text: label }));
    for (const d of defs) {
      const c = upgradeCard(ctx, d);
      if (d.group === 'miner') c.el.querySelector('.uc-buy')!.addEventListener('click', () => scene.powerUp());
      cards.push(c); shopBody.append(c.el);
    }
  }
  const shop = h('aside', { class: 'shop' },
    h('div', { class: 'shop-head' }, h('div', { class: 'shop-title', html: `${icon('bolt')}<span>Melhorias</span>` }), amountSel.el),
    shopBody);

  const el = h('div', { class: 'tab mine-tab' }, h('div', { class: 'mine-screen' }, stage, shop));

  // ================= scene wiring =================
  const scene = new MiningScene(canvas, g, ctx.fx);
  const ro = new ResizeObserver(() => scene.resize());
  ro.observe(stage);
  let saleAcc = 0;

  function frame(dt: number) {
    scene.frame(dt);
    // fast HUD: bars move every frame
    const st = g.stats;
    const trip = tripInfo(g);
    const m0 = s().miners[0];
    if (m0) {
      let f = 1;
      if (m0.phase === 'mining') f = m0.timer / st.swingTime;
      else if (m0.phase === 'toDepot' || m0.phase === 'toMine') f = st.travelTime > 0 ? m0.timer / st.travelTime : 1;
      else if (m0.phase === 'unloading') f = m0.timer / st.unloadTime;
      setBar(cycleBar, f);
      const bf = m0.bagWeight.div(trip.cap).toNumber() || 0;
      setBar(bagBar, bf);
    }
    // sales → coins flying to the counter
    saleAcc += dt;
    if (saleAcc >= 1.1) {
      saleAcc = 0;
      const ps = g.pendingSales;
      if (ps.value.m > 0) {
        if (s().settings.showFloaters) scene.floatText(`+${fmtMoney(ps.value)}`);
        const r = canvas.getBoundingClientRect();
        const p = scene.depotPoint();
        ctx.coinFly(r.left + p.x, r.top + p.y, 3);
      }
      g.pendingSales = { amount: D.ZERO, value: D.ZERO, item: '' };
    }
  }

  function updateDrawer() {
    const st = g.stats;
    const trip = tripInfo(g);
    const { agents } = agentLayout(st.minerCount);
    setText(rows.swing.v, `${fmtTime(st.swingTime)} · ${(1 / st.swingTime).toFixed(2)}/s`);
    setText(rows.amount.v, `${fmt(st.amountPerSwing)} un`);
    setText(rows.cap.v, fmtKg(st.bagCapacity));
    setText(rows.weight.v, `${st.avgWeight.toFixed(2)} kg`);
    setText(rows.travel.v, st.travelTime <= 0 ? 'instantâneo' : fmtTime(st.travelTime));
    setText(rows.unload.v, fmtTime(st.unloadTime));
    setText(rows.trip.v, fmtTime(trip.tripTime));
    setText(rows.luck.v, `×${st.luck.toFixed(2)}`);
    setText(rows.crew.v, st.minerCount > agents ? `${st.minerCount} (${agents} equipes)` : `${st.minerCount}`);
    setText(rows.depthMult.v, `valor ×${st.depthValueMult.toFixed(2)} · rend. ×${st.region.yieldMult}`);
    setHTML(crewList, s().miners.map((m, i) => {
      const f = Math.min(1, m.bagWeight.div(trip.cap).toNumber() || 0);
      return `<div class="miner-row"><span class="tag">#${i + 1}</span><div class="bar sm ${f >= 0.999 ? 'full' : 'orange'}"><i style="width:${(f * 100).toFixed(0)}%"></i></div><span class="ph ${m.phase === 'waiting' ? 'warn' : ''}">${PHASE_LABEL[m.phase]}</span></div>`;
    }).join(''));
    const ores = ITEMS.filter((it) => it.kind === 'ore' && (s().inventory[it.id]?.m ?? 0) > 0)
      .sort((a, b) => Inv.get(g, b.id).cmp(Inv.get(g, a.id))).slice(0, 8);
    setHTML(depotList, ores.length
      ? ores.map((it) => `<div class="stat"><span class="k ore-chip"><i class="ore-dot" style="background:${it.color};color:${it.glow}"></i>${esc(it.name)}</span><span class="v">${fmt(Inv.get(g, it.id))}</span></div>`).join('')
      : '<div class="muted" style="font-size:13px">Vazio: o minério é vendido ou processado assim que chega.</div>');
  }

  function update() {
    const st = g.stats;
    const inc = g.incomePerSec();
    setText(kIncome, `${fmtMoney(inc)}/s`);
    setText(kIncomeS, `${fmtMoney(inc.mul(60))}/min`);
    const ext = extractionRate(g);
    setText(kExtract, `${fmt(ext)}/s`);
    setText(kExtractS, `${fmt(ext.mul(60))} un/min`);

    const m0 = s().miners[0];
    const trip = tripInfo(g);
    if (m0) {
      setText(cycleLbl, PHASE_LABEL[m0.phase]);
      toggle(cycleBar, 'warn', m0.phase === 'waiting');
      const bf = m0.bagWeight.div(trip.cap).toNumber() || 0;
      setText(bagLbl, `Bolsa ${fmtPct(Math.min(1, bf))}`);
      toggle(bagBar, 'full', bf >= 0.999);
    }
    const dw = Inv.depotWeight(g);
    const dfrac = dw.div(st.depotCapacity).toNumber() || 0;
    setText(depLbl, `Depósito ${fmtPct(Math.min(1, dfrac))}`);
    setBar(depBar, dfrac);
    toggle(depBar, 'full', dfrac >= 0.999);

    // region + rail
    const r = st.region;
    setText(regionName, r.name);
    regionName.style.color = r.palette.accent;
    const tgt = targetDepth(g);
    setText(regionSub, `${fmtMeters(s().depth)}${s().depth < tgt - 0.5 ? ' ↓' : ''} · rendimento ×${r.yieldMult}`);
    const ri = st.regionIndex;
    const nr = REGIONS[ri + 1];
    const within = nr ? Math.min(1, (s().depth - r.depth) / (nr.depth - r.depth)) : 0;
    const pos = (ri + within) / (REGIONS.length - 1);
    railFill.style.transform = `scaleY(${pos.toFixed(4)})`;
    railDot.style.top = `${(pos * 100).toFixed(2)}%`;
    setText(railDot.firstElementChild, fmtMeters(s().depth));
    railMarks.querySelectorAll('.rail-mark').forEach((m, i) => { toggle(m, 'reached', !!s().regionsReached[REGIONS[i].id]); toggle(m, 'here', i === ri); });

    // ore chip
    const ore = ITEM[m0?.lastOre ?? 'cascalho'];
    setHTML(oreChip, `<div class="k">EXTRAINDO</div><div class="ore-chip" style="color:${ore.glow}"><i class="ore-dot" style="background:${ore.color};color:${ore.glow}"></i><b>${esc(ore.name)}</b></div><div class="k" style="color:${RARITY_INFO[ore.rarity].color}">${RARITY_INFO[ore.rarity].label}</div>`);

    // goal card: celebrate when the goal changes (it was reached)
    const o = objectives(g)[0];
    if (o) {
      if (goalKey && goalKey !== o.label) {
        goal.classList.remove('done'); void goal.offsetWidth; goal.classList.add('done');
        const gr = goal.getBoundingClientRect();
        ctx.sparks(gr.left + gr.width / 2, gr.top + gr.height / 2, '#ffb02e');
        play('achievement');
      }
      goalKey = o.label;
      setText(goalLabel, o.label);
      setText(goalDetail, o.detail);
      setBar(goalBar, o.progress);
      setText(goalPct, fmtPct(o.progress));
    }

    // alerts (bottlenecks)
    const al: string[] = [];
    const w = waitingMiners(g);
    if (w > 0) al.push(`<div class="alert-row bad">${icon('warn')}<span><b>Depósito cheio:</b> ${w} equipe(s) esperando para descarregar. Amplie o depósito ou processe/venda mais.</span></div>`);
    else if (dfrac > 0.85) al.push(`<div class="alert-row">${icon('warn')}<span>Depósito em ${fmtPct(dfrac)}.</span></div>`);
    if (trip.swingsPerTrip <= 1 && st.amountPerSwing.mul(st.avgWeight).gt(st.bagCapacity.mul(1.5)))
      al.push(`<div class="alert-row">${icon('bag')}<span>A broca extrai mais do que a bolsa comporta. Amplie a <b>Mochila Gravitacional</b>.</span></div>`);
    const idle = s().forges.filter((f) => !f.active && f.blocked).length;
    if (idle > 0 && s().forges.length > 0) al.push(`<div class="alert-row">${icon('fire')}<span>${idle} forja(s) ociosa(s): ${esc(s().forges.find((f) => !f.active && f.blocked)!.blocked!)}</span></div>`);
    setHTML(alerts, al.slice(0, 2).join(''));

    amountSel.update();
    for (const c of cards) c.update();
    if (drawerOpen) updateDrawer();
  }

  return {
    el, update, frame,
    signature: () => UPGRADES.filter((u) => !u.visible || u.visible(s())).length.toString(),
    destroy: () => { ro.disconnect(); scene.dispose(); },
  };
};
