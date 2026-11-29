import { D } from '../../core/bignum';
import { fmt, fmtMoney, fmtTime, fmtMeters, fmtKg, fmtPct } from '../../core/format';
import { ITEM, ITEMS, RARITY_INFO } from '../../data/items';
import { REGIONS } from '../../data/regions';
import { UPGRADES, WELL } from '../../data/upgrades';
import { MiningScene } from '../../render/scene';
import { agentLayout, extractionRate, tripInfo, waitingMiners } from '../../systems/mining';
import { buyWell, wellCost, wellMax, targetDepth } from '../../systems/depth';
import * as Inv from '../../systems/inventory';
import { objectives } from '../../systems/progress';
import type { TabFactory } from '../context';
import { bar, h, setBar, setDisabled, setHTML, setText, toggle } from '../dom';
import { buyAmountSelector, panel, statRow, upgradeCard } from '../components';
import { icon } from '../icons';

const PHASE_LABEL: Record<string, string> = {
  mining: 'Extraindo', toDepot: 'Indo ao depósito', unloading: 'Descarregando', waiting: 'Aguardando espaço', toMine: 'Voltando à lavra',
};

export const miningTab: TabFactory = (ctx) => {
  const { g } = ctx;
  const s = () => g.state;

  // ---------------- left column ----------------
  const bsIncome = h('div', { class: 'v num cyan' });
  const bsIncomeMin = h('div', { class: 's num' });
  const bsExtract = h('div', { class: 'v num' });
  const bsExtractS = h('div', { class: 's num' });
  const opPanel = panel('Operação', 'chart', '',
    h('div', { class: 'grid cols-2' },
      h('div', { class: 'big-stat' }, h('div', { class: 'k', text: 'Receita' }), bsIncome, bsIncomeMin),
      h('div', { class: 'big-stat' }, h('div', { class: 'k', text: 'Extração' }), bsExtract, bsExtractS),
    ),
  );

  const rows = {
    swing: statRow('Velocidade de golpe'),
    amount: statRow('Quantidade por ciclo'),
    cap: statRow('Capacidade da bolsa'),
    weight: statRow('Peso médio / unidade'),
    travel: statRow('Deslocamento (ida)'),
    unload: statRow('Descarga'),
    trip: statRow('Viagem completa'),
    luck: statRow('Sorte (raros)'),
    crew: statRow('Mineradores'),
    depthMult: statRow('Bônus de profundidade'),
  };
  const minerPanel = panel('Minerador', 'worker', '', ...Object.values(rows).map((r) => r.el));
  const crewList = h('div');
  const crewPanel = panel('Equipe em campo', 'route', 'purple', crewList);

  const depotBar = bar('lg');
  const depotLbl = h('span', { class: 'lbl' });
  depotBar.append(depotLbl);
  const depotList = h('div');
  const depotPanel = panel('Depósito de minério', 'depot', 'orange', depotBar, h('div', { style: { height: '8px' } }), depotList);

  const depthMap = h('div', { class: 'depth-map' });
  const depthPanel = panel('Mapa de profundidade', 'depth', '', depthMap);

  const nextList = h('div', { class: 'grid' });
  const nextPanel = panel('Próximos desbloqueios', 'star', 'orange', nextList);

  const left = h('div', { class: 'col-scroll col-info' }, opPanel, minerPanel, crewPanel, depotPanel, depthPanel, nextPanel);

  // ---------------- center ----------------
  const canvas = h('canvas');
  const hudRegion = h('div', { class: 'region-name' });
  const hudDepth = h('div', { class: 'v num' });
  const hudOre = h('div', { class: 'v' });
  const cycleBar = bar(); const cycleLbl = h('div', { class: 'k' });
  const bagBar = bar('orange'); const bagLbl = h('div', { class: 'k' });
  const depBar = bar('purple'); const depLbl = h('div', { class: 'k' });
  const sceneEl = h('div', { class: 'scene' }, canvas,
    h('div', { class: 'scene-hud' },
      h('div', { class: 'hud-chip' }, h('div', { class: 'k', text: 'Região atual' }), hudRegion),
      h('div', { class: 'hud-chip', style: { textAlign: 'center' } }, h('div', { class: 'k', text: 'Minério sendo extraído' }), hudOre),
      h('div', { class: 'hud-chip', style: { textAlign: 'right' } }, h('div', { class: 'k', text: 'Profundidade' }), hudDepth),
    ),
    h('div', { class: 'scene-bottom' },
      h('div', { class: 'hud-chip' }, cycleLbl, cycleBar),
      h('div', { class: 'hud-chip' }, bagLbl, bagBar),
      h('div', { class: 'hud-chip' }, depLbl, depBar),
    ),
  );
  const alerts = h('div', { class: 'alerts' });
  const center = h('div', { class: 'scene-wrap' }, sceneEl, alerts);

  // ---------------- right column ----------------
  const amountSel = buyAmountSelector(ctx);
  const wellName = h('span', { class: 'lv num' });
  const wellEff = h('div', { class: 'upg-eff' });
  const wellCostEl = h('span', { class: 'c' });
  const wellN = h('span', { class: 'n' });
  const wellBtn = h('button', { class: 'btn orange', onclick: () => {
    const n = buyN();
    if (buyWell(g, n)) { wellCard.classList.remove('flash'); void wellCard.offsetWidth; wellCard.classList.add('flash'); }
  } }, wellCostEl, wellN);
  const wellEta = h('div', { class: 'eta' });
  const wellCard = h('div', { class: 'upg orange' },
    h('div', { class: 'upg-ico', html: icon('drill') }),
    h('div', { class: 'upg-name' }, 'Perfuração do Poço', wellName),
    h('div', { class: 'upg-buy' }, wellBtn, wellEta),
    h('div', { class: 'upg-desc', text: 'Aprofunda o poço. Regiões mais profundas têm minérios mais valiosos e maior rendimento.' }),
    wellEff,
  );
  const buyN = () => {
    const m = s().settings.buyAmount;
    return m === 0 ? Math.max(1, wellMax(g)) : m;
  };

  const groups: [string, string][] = [['miner', 'Equipamento do minerador'], ['storage', 'Armazenamento']];
  const cards: ReturnType<typeof upgradeCard>[] = [];
  const right = h('div', { class: 'col-scroll' });
  const upgPanel = h('section', { class: 'panel' },
    h('h3', { class: 'panel-title', html: `${icon('bolt')}<span>Melhorias</span>` }),
  );
  upgPanel.querySelector('.panel-title')!.append(h('span', { class: 'right' }, amountSel.el));
  upgPanel.append(h('div', { class: 'group-title', text: 'Escavação' }), wellCard);
  for (const [gid, label] of groups) {
    const defs = UPGRADES.filter((u) => u.group === gid && (!u.visible || u.visible(s())));
    if (!defs.length) continue;
    upgPanel.append(h('div', { class: 'group-title', text: label }));
    for (const d of defs) { const c = upgradeCard(ctx, d); cards.push(c); upgPanel.append(c.el, h('div', { style: { height: '8px' } })); }
  }
  right.append(upgPanel);

  const el = h('div', { class: 'mining-layout' }, left, center, right);
  const tab = h('div', { class: 'tab', style: { padding: '0' } }, el);

  // ---------------- scene ----------------
  const scene = new MiningScene(canvas, g, ctx.fx);
  const ro = new ResizeObserver(() => scene.resize());
  ro.observe(sceneEl);
  let raf = 0, last = performance.now(), acc = 0;
  const loop = (now: number) => {
    raf = requestAnimationFrame(loop);
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (ctx.fx() === 'low') { acc += dt; if (acc < 1 / 30) return; scene.frame(acc); acc = 0; return; }
    scene.frame(dt);
  };
  raf = requestAnimationFrame(loop);
  const saleTimer = setInterval(() => {
    const ps = g.pendingSales;
    if (ps.value.m > 0 && s().settings.showFloaters) scene.floatText(`+${fmtMoney(ps.value)}`);
    g.pendingSales = { amount: D.ZERO, value: D.ZERO, item: '' };
  }, 1200);

  // ---------------- update ----------------
  function update() {
    const st = g.stats;
    const trip = tripInfo(g);
    const { agents } = agentLayout(st.minerCount);
    const inc = g.incomePerSec();
    setText(bsIncome, `${fmtMoney(inc)}/s`);
    setText(bsIncomeMin, `${fmtMoney(inc.mul(60))}/min`);
    const ext = extractionRate(g);
    setText(bsExtract, `${fmt(ext)}/s`);
    setText(bsExtractS, `${fmt(ext.mul(60))} un/min`);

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

    // crew list
    const rowsHtml = s().miners.map((m, i) => {
      const f = Math.min(1, m.bagWeight.div(trip.cap).toNumber() || 0);
      return `<div class="miner-row"><span class="tag">#${i + 1}</span><div class="bar sm ${f >= 0.999 ? 'full' : 'orange'}"><i style="width:${(f * 100).toFixed(0)}%"></i></div><span class="ph ${m.phase === 'waiting' ? 'warn' : ''}">${PHASE_LABEL[m.phase]}</span></div>`;
    }).join('');
    setHTML(crewList, rowsHtml);

    // depot
    const dw = Inv.depotWeight(g);
    const dfrac = dw.div(st.depotCapacity).toNumber() || 0;
    setBar(depotBar, dfrac);
    toggle(depotBar, 'full', dfrac >= 0.999);
    setText(depotLbl, `${fmtKg(dw)} / ${fmtKg(st.depotCapacity)}`);
    const ores = ITEMS.filter((it) => it.kind === 'ore' && (s().inventory[it.id]?.m ?? 0) > 0)
      .sort((a, b) => Inv.get(g, b.id).cmp(Inv.get(g, a.id))).slice(0, 6);
    setHTML(depotList, ores.length
      ? ores.map((it) => `<div class="stat"><span class="k ore-chip"><i class="ore-dot" style="background:${it.color};color:${it.glow}"></i>${it.name}</span><span class="v">${fmt(Inv.get(g, it.id))}</span></div>`).join('')
      : '<div class="muted" style="font-size:13px">Vazio — o minério é vendido ou processado automaticamente.</div>');

    // depth map
    setHTML(depthMap, REGIONS.map((r, i) => {
      const cur = i === st.regionIndex;
      const reached = s().regionsReached[r.id];
      return `<div class="depth-item ${cur ? 'cur' : ''} ${reached ? '' : 'locked'}"><i class="sw" style="background:${r.palette.accent};box-shadow:0 0 8px ${r.palette.accent}"></i><div><div style="font-weight:700">${reached ? r.name : '??? ' + r.name.split(' ')[0]}</div><div class="m">${fmtMeters(r.depth)} · rend. ×${r.yieldMult}</div></div><div class="m">${cur ? '◀ AQUI' : reached ? '✓' : icon('lock')}</div></div>`;
    }).join(''));

    // next unlocks
    const obj = objectives(g);
    setHTML(nextList, obj.map((o) => `<div><div style="display:flex;justify-content:space-between;gap:8px;font-size:13.5px"><b>${o.label}</b><span class="muted num" style="font-size:11px">${fmtPct(o.progress)}</span></div><div class="muted" style="font-size:12px;margin:2px 0 5px">${o.detail}</div><div class="bar sm orange"><i style="width:${(o.progress * 100).toFixed(1)}%"></i></div></div>`).join(''));

    // HUD
    setText(hudRegion, st.region.name);
    (hudRegion as HTMLElement).style.color = st.region.palette.accent;
    const tgt = targetDepth(g);
    setText(hudDepth, s().depth < tgt - 0.5 ? `${fmtMeters(s().depth)} ↓` : fmtMeters(s().depth));
    const m0 = s().miners[0];
    const ore = ITEM[m0?.lastOre ?? 'cascalho'];
    setHTML(hudOre, `<span class="ore-chip" style="color:${ore.glow}"><i class="ore-dot" style="background:${ore.color};color:${ore.glow}"></i>${ore.name}</span> <span class="muted" style="font-size:11px">${RARITY_INFO[ore.rarity].label}</span>`);
    if (m0) {
      let frac = 0, label = PHASE_LABEL[m0.phase];
      if (m0.phase === 'mining') frac = m0.timer / st.swingTime;
      else if (m0.phase === 'toDepot' || m0.phase === 'toMine') frac = st.travelTime > 0 ? m0.timer / st.travelTime : 1;
      else if (m0.phase === 'unloading') frac = m0.timer / st.unloadTime;
      else frac = 1;
      setText(cycleLbl, `Ciclo · ${label}`);
      setBar(cycleBar, frac);
      toggle(cycleBar, 'warn', m0.phase === 'waiting');
      const bf = m0.bagWeight.div(trip.cap).toNumber() || 0;
      setText(bagLbl, `Bolsa · ${fmtPct(Math.min(1, bf))} · ${fmtKg(m0.bagWeight)}`);
      setBar(bagBar, bf);
      toggle(bagBar, 'full', bf >= 0.999);
    }
    setText(depLbl, `Depósito · ${fmtPct(Math.min(1, dfrac))}`);
    setBar(depBar, dfrac);
    toggle(depBar, 'full', dfrac >= 0.999);

    // alerts / bottlenecks
    const al: string[] = [];
    const w = waitingMiners(g);
    if (w > 0) al.push(`<div class="alert-row bad">${icon('warn')}<span><b>Depósito cheio</b> — ${w} equipe(s) aguardando para descarregar. Nenhum minério é perdido, mas a extração está parada.</span></div>`);
    else if (dfrac > 0.85) al.push(`<div class="alert-row">${icon('warn')}<span>Depósito em ${fmtPct(dfrac)} — considere ampliá-lo ou vender/processar mais.</span></div>`);
    for (const [i, f] of s().forges.entries()) {
      if (!f.active && f.blocked) al.push(`<div class="alert-row">${icon('fire')}<span>Forja ${i + 1}: ${f.blocked}</span></div>`);
    }
    if (trip.swingsPerTrip <= 1 && st.amountPerSwing.mul(st.avgWeight).gt(st.bagCapacity.mul(1.5)))
      al.push(`<div class="alert-row">${icon('bag')}<span>Gargalo: a broca extrai mais do que a bolsa comporta por golpe. Amplie a <b>Mochila Gravitacional</b>.</span></div>`);
    setHTML(alerts, al.slice(0, 4).join(''));

    // right column
    amountSel.update();
    const n = buyN();
    const cost = wellCost(g, n);
    const can = s().money.gte(cost);
    setText(wellName, `Nv ${s().depthLevel}`);
    const nextMeters = WELL.metersAt(s().depthLevel + n);
    setHTML(wellEff, `${fmtMeters(WELL.metersAt(s().depthLevel))} <span class="arrow">→ ${fmtMeters(nextMeters)}</span>`);
    setText(wellCostEl, fmtMoney(cost));
    setText(wellN, n > 1 ? `+${n} NÍVEIS` : 'PERFURAR');
    setDisabled(wellBtn, !can);
    toggle(wellCard, 'afford', can);
    setText(wellEta, !can && inc.m > 0 ? `≈ ${fmtTime(cost.sub(s().money).div(inc).toNumber())}` : '');
    for (const c of cards) c.update();
  }

  return {
    el: tab,
    update,
    signature: () => UPGRADES.filter((u) => !u.visible || u.visible(s())).length.toString(),
    destroy: () => { cancelAnimationFrame(raf); ro.disconnect(); clearInterval(saleTimer); scene.dispose(); },
  };
};
