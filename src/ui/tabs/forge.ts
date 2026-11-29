import { fmt, fmtMoney, fmtTime, fmtPct } from '../../core/format';
import { ITEM } from '../../data/items';
import { RECIPES, RECIPE, RecipeDef } from '../../data/recipes';
import { LEVELED, UPGRADES } from '../../data/upgrades';
import { buildForge, craftableUnits, FUEL, moveSlot, nextForgeCost, recipeTime, recipeUnlocked, setRecipe, unlockedRecipes } from '../../systems/forge';
import * as Inv from '../../systems/inventory';
import { unitPrice } from '../../systems/stats';
import type { TabFactory } from '../context';
import { bar, esc, h, setBar, setDisabled, setHTML, setText, toggle } from '../dom';
import { buyAmountSelector, panel, statRow, upgradeCard } from '../components';
import { icon } from '../icons';

function ioHtml(g: any, r: RecipeDef, batch: number) {
  const parts: string[] = [];
  for (const [id, q] of Object.entries(r.inputs)) {
    const it = ITEM[id];
    const need = q * batch;
    const have = Inv.get(g, id);
    parts.push(`<span class="io-chip ${have.lt(q) ? 'missing' : ''}"><i class="ore-dot" style="background:${it.color};color:${it.glow}"></i>${fmt(need)} ${esc(it.name)}</span>`);
  }
  if (r.fuel > 0) {
    const need = r.fuel * g.stats.fuelMult * batch;
    const have = Inv.get(g, FUEL);
    parts.push(`<span class="io-chip ${have.lt(r.fuel * g.stats.fuelMult) ? 'missing' : ''}">🔥 ${fmt(need)} Carvão</span>`);
  }
  const out = ITEM[r.output];
  return `${parts.join('')}<span class="io-arrow">▶</span><span class="io-chip" style="border-color:${out.color}66"><i class="ore-dot" style="background:${out.color};color:${out.glow}"></i>${fmt(r.outQty * batch)} ${esc(out.name)}</span>`;
}

export const forgeTab: TabFactory = (ctx) => {
  const { g } = ctx;
  const s = () => g.state;

  const whBar = bar('lg orange'); const whLbl = h('span', { class: 'lbl' }); whBar.append(whLbl);
  const rows = { speed: statRow('Velocidade das forjas'), batch: statRow('Unidades por lote'), fuel: statRow('Consumo de combustível'), recycle: statRow('Reciclagem'), coal: statRow('Carvão em estoque') };
  const statsPanel = panel('Complexo industrial', 'fire', 'orange', whBar, h('div', { style: { height: '8px' } }), ...Object.values(rows).map((r) => r.el));

  // build forge
  const buildCost = h('span', { class: 'c num' });
  const buildBtn = h('button', { class: 'btn orange', onclick: () => buildForge(g) }, h('span', { html: icon('fire') }), h('span', { text: 'Construir forja' }), buildCost);
  const buildInfo = h('div', { class: 'muted', style: { fontSize: '13px' } });
  const buildPanel = panel('Expansão', 'layers', 'orange', buildInfo, h('div', { style: { height: '10px' } }), buildBtn);

  // slots
  const slotsWrap = h('div', { class: 'cards' });
  type SlotView = { el: HTMLElement; update: () => void };
  const slotViews: SlotView[] = [];

  function makeSlot(i: number): SlotView {
    const sel = h('select', { class: 'recipe-sel', onchange: () => setRecipe(g, i, sel.value === '' ? null : sel.value) }) as HTMLSelectElement;
    const io = h('div', { class: 'recipe-io' });
    const prog = bar('orange'); const progLbl = h('span', { class: 'lbl' }); prog.append(progLbl);
    const status = h('div', { style: { fontSize: '12.5px' } });
    const meta = h('div', { class: 'muted num', style: { fontSize: '11.5px' } });
    const up = h('button', { class: 'btn ghost sm', title: 'Aumentar prioridade', html: icon('up'), onclick: () => moveSlot(g, i, -1) });
    const down = h('button', { class: 'btn ghost sm', title: 'Diminuir prioridade', html: icon('down'), onclick: () => moveSlot(g, i, 1) });
    const el = h('section', { class: 'panel orange forge-card' },
      h('div', { class: 'heat-haze' }),
      h('div', { class: 'forge-top' },
        h('div', { class: 'furnace' }, h('div', { class: 'flame' }), h('div', { class: 'flame f2' }), h('div', { class: 'flame f3' })),
        h('div', { style: { flex: '1', minWidth: '0' } },
          h('div', { class: 'forge-name', text: `FORJA ${String(i + 1).padStart(2, '0')}` }),
          h('div', { class: 'muted', style: { fontSize: '11px' }, text: `Prioridade ${i + 1}`, title: 'Forjas com prioridade maior usam os insumos primeiro' }),
        ),
        up, down,
      ),
      sel, io, prog, status, meta,
    );
    let optKey = '';
    function update() {
      const f = s().forges[i];
      if (!f) return;
      const recs = unlockedRecipes(s());
      const key = recs.map((r) => r.id).join(',') + (g.stats.smartQueues ? '|auto' : '');
      if (key !== optKey) {
        optKey = key;
        sel.innerHTML = `<option value="">— Sem receita —</option>${g.stats.smartQueues ? '<option value="auto">⚙ AUTO (mais lucrativa)</option>' : ''}` +
          recs.map((r) => `<option value="${r.id}">${esc(r.name)} → ${esc(ITEM[r.output].name)}</option>`).join('');
      }
      const want = f.recipeId ?? '';
      if (sel.value !== want) sel.value = want;
      const rid = f.activeRecipe ?? (f.recipeId && f.recipeId !== 'auto' ? f.recipeId : null);
      const r = rid ? RECIPE[rid] : null;
      toggle(el, 'on', f.active);
      if (r) {
        const batch = f.active ? f.batch.toNumber() : Math.max(1, Math.min(g.stats.batchSize.toNumber(), craftableUnits(g, r).units.toNumber()));
        setHTML(io, ioHtml(g, r, batch));
        const t = recipeTime(g, r);
        setBar(prog, f.active ? f.progress / t : 0);
        setText(progLbl, f.active ? `${fmtTime(Math.max(0, t - f.progress))}` : '');
        setText(meta, `Lote: ${fmtTime(t)} · Valor unitário: ${fmtMoney(unitPrice(g.stats, r.output))} · ${fmt(g.stats.batchSize.div(t))} un/s máx.`);
      } else {
        setHTML(io, '<span class="muted">Selecione o que esta forja deve produzir.</span>');
        setBar(prog, 0); setText(progLbl, ''); setText(meta, '');
      }
      if (f.active) setHTML(status, `<span class="good">● Processando</span> <span class="muted">${f.recipeId === 'auto' ? '(AUTO)' : ''}</span>`);
      else setHTML(status, `<span class="warn">● Ocioso</span> <span class="muted">— ${esc(f.blocked ?? 'aguardando insumos')}</span>`);
      setDisabled(up, i === 0);
      setDisabled(down, i === s().forges.length - 1);
    }
    update();
    return { el, update };
  }

  function syncSlots() {
    while (slotViews.length < s().forges.length) {
      const v = makeSlot(slotViews.length);
      slotViews.push(v);
      slotsWrap.append(v.el);
    }
  }

  const amountSel = buyAmountSelector(ctx);
  const upgDefs = [LEVELED.warehouse, ...UPGRADES.filter((u) => u.group === 'forge')];
  const cards = upgDefs.map((d) => upgradeCard(ctx, d));
  const upgPanel = panel('Melhorias industriais', 'bolt', 'orange', ...cards.flatMap((c) => [c.el, h('div', { style: { height: '8px' } })]));
  upgPanel.querySelector('.panel-title')!.append(h('span', { class: 'right' }, amountSel.el));

  const book = h('div', { class: 'recipe-list' });
  const bookPanel = panel('Livro de receitas', 'contract', '', book);

  const empty = h('div', { class: 'empty' },
    h('div', { html: icon('fire', 'big'), style: { color: 'var(--orange)', marginBottom: '8px' } }),
    h('div', { text: 'Nenhuma forja construída. Construa a primeira forja para transformar minério bruto em produtos de maior valor.' }),
  );

  const el = h('div', { class: 'tab' },
    h('div', { class: 'tab-head' }, h('h2', { class: 'tab-title', html: 'Forjas<small>O minério bruto é processado automaticamente em produtos de maior valor.</small>' })),
    h('div', { class: 'split' },
      h('div', { class: 'grid' }, empty, slotsWrap, bookPanel),
      h('div', { class: 'grid' }, statsPanel, buildPanel, upgPanel),
    ),
  );

  function update() {
    const st = g.stats;
    syncSlots();
    empty.style.display = s().forges.length ? 'none' : '';
    for (const v of slotViews) v.update();
    const wu = Inv.warehouseUnits(g);
    const wf = wu.div(st.warehouseCapacity).toNumber() || 0;
    setBar(whBar, wf); toggle(whBar, 'full', wf >= 0.999);
    setText(whLbl, `Armazém ${fmt(wu)} / ${fmt(st.warehouseCapacity)} un`);
    setText(rows.speed.v, `×${st.forgeSpeed.toFixed(2)}`);
    setText(rows.batch.v, fmt(st.batchSize));
    setText(rows.fuel.v, fmtPct(st.fuelMult));
    setText(rows.recycle.v, st.recycle > 0 ? fmtPct(st.recycle) : '—');
    setText(rows.coal.v, fmt(Inv.get(g, FUEL)));
    const fc = nextForgeCost(s());
    if (fc) {
      setText(buildCost, fmtMoney(fc));
      setDisabled(buildBtn, s().money.lt(fc));
      setText(buildInfo, `Forjas: ${s().forges.length}. Cada forja processa uma receita em paralelo.`);
    } else {
      setText(buildCost, ''); setDisabled(buildBtn, true);
      setText(buildInfo, 'Capacidade máxima de forjas nesta operação.');
    }
    amountSel.update();
    for (const c of cards) c.update();
    setHTML(book, RECIPES.map((r) => {
      const ok = recipeUnlocked(s(), r);
      const out = ITEM[r.output];
      const ins = Object.entries(r.inputs).map(([id, q]) => `${q}× ${s().discovered[id] || ok ? ITEM[id].name : '???'}`).join(' + ');
      return `<div class="recipe-item ${ok ? '' : 'locked'}"><b style="color:${ok ? out.glow : 'inherit'}">${ok ? esc(out.name) : '??? ' + esc(out.category)}</b><div class="muted">${esc(ins)}${r.fuel ? ` + ${r.fuel}× Carvão` : ''}</div><div class="num muted" style="font-size:11px">${fmtTime(r.time)} · base $${fmt(out.value)}</div></div>`;
    }).join(''));
  }

  return { el, update, signature: () => `${UPGRADES.filter((u) => u.group === 'forge' && (!u.visible || u.visible(s()))).length}:${s().forges.length === 0}` };
};
