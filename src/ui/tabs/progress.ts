import { fmt, fmtMoney } from '../../core/format';
import { LAYERS } from '../../data/layers';
import { PRESTIGE_SHOP } from '../../data/upgrades';
import { canRupture, doRupture, fragmentGain, nextFragmentAt, RUPTURE_REQ } from '../../systems/prestige';
import type { TabFactory } from '../context';
import { bar, esc, h, setBar, setDisabled, setHTML, setText, toggle } from '../dom';
import { panel, statRow, upgradeCard } from '../components';
import { icon } from '../icons';

export const progressTab: TabFactory = (ctx) => {
  const { g } = ctx;
  const s = () => g.state;

  const core = h('div', { class: 'rupture-core' }, h('div', { class: 'crack' }), h('div', { class: 'core' }));
  const reqBar = bar('lg orange'); const reqLbl = h('span', { class: 'lbl' }); reqBar.append(reqLbl);
  const gainEl = h('div', { class: 'big-stat' }, h('div', { class: 'k', text: 'Fragmentos ao romper' }), h('div', { class: 'v num orange' }), h('div', { class: 's num' }));
  const btn = h('button', { class: 'btn orange block', style: { padding: '14px', fontSize: '16px' }, onclick: () => confirmRupture() }, h('span', { html: icon('rupture') }), h('span', { text: 'INICIAR RUPTURA DO NÚCLEO' }));
  const rows = { owned: statRow('Fragmentos disponíveis'), total: statRow('Fragmentos obtidos (total)'), mult: statRow('Bônus global dos fragmentos'), count: statRow('Rupturas realizadas'), best: statRow('Melhor receita em uma operação') };
  const rupturePanel = panel('Ruptura do Núcleo', 'rupture', 'orange',
    h('div', { class: 'muted', style: { fontSize: '13px' }, html: 'Ao atingir o limite de compressão, rompa o núcleo: a operação recomeça do zero, mas você recebe <b class="orange">Fragmentos de Origem</b>. Cada fragmento obtido aumenta permanentemente toda a receita, e eles compram melhorias permanentes.' }),
    core, reqBar, h('div', { style: { height: '10px' } }), gainEl, h('div', { style: { height: '10px' } }), btn,
    h('div', { style: { height: '12px' } }), ...Object.values(rows).map((r) => r.el),
    h('div', { class: 'muted', style: { fontSize: '12px', marginTop: '10px' }, html: '<b>Reinicia:</b> dinheiro, upgrades, funcionários, profundidade, estoques, contratos, forjas e tecnologias (exceto com Automação Primordial).<br><b>Mantém:</b> rubis, Núcleo Cronológico, conquistas, descobertas e fragmentos.' }),
  );

  const cards = PRESTIGE_SHOP.map((d) => upgradeCard(ctx, d));
  const shopPanel = panel('Melhorias de Origem', 'star', 'orange', ...cards.flatMap((c) => [c.el, h('div', { style: { height: '8px' } })]));

  const layersEl = h('div', { class: 'grid' });
  const layersPanel = panel('Camadas de evolução', 'layers', 'purple',
    h('div', { class: 'muted', style: { fontSize: '13px', marginBottom: '10px' }, text: 'Cada camada traz mecânicas próprias que se combinam com as anteriores. Novos sinais são detectados conforme você avança.' }),
    layersEl,
  );

  const el = h('div', { class: 'tab' },
    h('div', { class: 'tab-head' }, h('h2', { class: 'tab-title', html: 'Progressão<small>Limites, superação e reinicializações com recompensas permanentes.</small>' })),
    h('div', { class: 'split' },
      h('div', { class: 'grid' }, rupturePanel, layersPanel),
      shopPanel,
    ),
  );

  function confirmRupture() {
    if (!canRupture(g)) return;
    const gain = fragmentGain(g);
    const box = h('section', { class: 'panel orange modal' },
      h('h2', { text: 'Confirmar Ruptura' }),
      h('div', { class: 'sub', html: `Você receberá <b class="orange">${fmt(gain)} Fragmentos de Origem</b>. A operação atual será reiniciada.` }),
      h('div', { class: 'modal-actions' },
        h('button', { class: 'btn ghost', text: 'Cancelar', onclick: () => close() }),
        h('button', { class: 'btn orange', text: 'Romper o núcleo', onclick: () => {
          close();
          if (doRupture(g)) {
            document.body.append(h('div', { class: 'flash-overlay' }));
            setTimeout(() => document.querySelector('.flash-overlay')?.remove(), 1500);
            ctx.save();
          }
        } }),
      ),
    );
    const close = ctx.openModal(box);
  }

  function update() {
    const p = s().prestige;
    const e = s().stats.runEarnings;
    const ready = canRupture(g);
    const frac = e.gte(RUPTURE_REQ) ? 1 : e.lte(1) ? 0 : Math.min(0.999, e.log10() / RUPTURE_REQ.log10());
    setBar(reqBar, frac);
    setText(reqLbl, ready ? 'LIMITE DE COMPRESSÃO ATINGIDO' : `${fmtMoney(e)} / ${fmtMoney(RUPTURE_REQ)} de receita nesta operação`);
    toggle(core, 'ready', ready);
    const gain = fragmentGain(g);
    setText(gainEl.children[1], ready ? `+${fmt(gain)}` : '—');
    setText(gainEl.children[2], ready ? `Próximo fragmento em ${fmtMoney(nextFragmentAt(g))}` : `Requer ${fmtMoney(RUPTURE_REQ)} de receita na operação`);
    setDisabled(btn, !ready);
    setText(rows.owned.v, fmt(p.fragments));
    setText(rows.total.v, fmt(p.totalFragments));
    setText(rows.mult.v, `×${fmt(g.stats.fragmentMult)}`);
    setText(rows.count.v, String(p.ruptures));
    setText(rows.best.v, fmtMoney(p.bestRunEarnings));
    for (const c of cards) c.update();
    setHTML(layersEl, LAYERS.map((L) => {
      const vis = L.reveal(s());
      const status = L.implemented ? `<span class="good">ATIVA</span>` : `<span class="muted">${icon('lock')} ${esc(L.requirement)}</span>`;
      if (!vis) return `<div class="layer hidden-layer"><i class="sw" style="background:#333"></i><div><b>Sinal desconhecido</b><div class="muted" style="font-size:12.5px">Avance mais para decifrar esta camada.</div></div></div>`;
      return `<div class="layer ${L.implemented ? '' : 'hidden-layer'}"><i class="sw" style="background:${L.color};box-shadow:0 0 10px ${L.color}"></i><div><div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap"><b style="color:${L.color}">${esc(L.name)}</b><span style="font-size:12px">${status}</span></div><div class="muted" style="font-size:12px">Moeda: ${esc(L.currency)}</div><div style="font-size:13px;margin-top:4px">${esc(L.summary)}</div><ul>${L.mechanics.map((m) => `<li>${esc(m)}</li>`).join('')}</ul></div></div>`;
    }).join(''));
  }
  return { el, update };
};

