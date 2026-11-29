import { fmt, fmtMoney } from '../../core/format';
import { LAYERS } from '../../data/layers';
import { PRESTIGE_SHOP } from '../../data/upgrades';
import { canRupture, doRupture, fragmentGain, nextFragmentAt, RUPTURE_REQ } from '../../systems/prestige';
import type { TabFactory } from '../context';
import { bar, esc, h, setBar, setDisabled, setHTML, setText, toggle } from '../dom';
import { panel, upgradeCard } from '../components';
import { icon } from '../icons';

export const progressTab: TabFactory = (ctx) => {
  const { g } = ctx;
  const s = () => g.state;

  const core = h('div', { class: 'rupture-core' }, h('div', { class: 'crack' }), h('div', { class: 'core' }));
  const reqBar = bar('lg orange'); const reqLbl = h('span', { class: 'lbl' }); reqBar.append(reqLbl);
  const gainV = h('div', { class: 'v num orange' });
  const gainS = h('div', { class: 's num' });
  const btn = h('button', { class: 'btn orange block', style: { padding: '14px', fontSize: '16px' }, onclick: () => confirmRupture() }, h('span', { html: icon('rupture') }), h('span', { text: 'ROMPER O NÚCLEO' }));
  const summary = h('div', { class: 'muted', style: { fontSize: '13px', textAlign: 'center' } });
  const rupturePanel = panel('Ruptura do Núcleo', 'rupture', 'orange',
    h('div', { class: 'muted', style: { fontSize: '13.5px' }, html: 'Recomece a operação do zero em troca de <b class="orange">Fragmentos de Origem</b>: bônus permanente em toda a receita e melhorias que nunca se perdem.' }),
    core, reqBar,
    h('div', { class: 'big-stat', style: { margin: '10px 0', textAlign: 'center' } }, h('div', { class: 'k', text: 'Você receberá' }), gainV, gainS),
    btn, h('div', { style: { height: '8px' } }), summary,
  );

  const cards = PRESTIGE_SHOP.map((d) => upgradeCard(ctx, d));
  const shopPanel = panel('Melhorias de Origem', 'star', 'orange', h('div', { class: 'grid', style: { gap: '8px' } }, ...cards.map((c) => c.el)));

  const layersEl = h('div', { class: 'grid', style: { gap: '6px' } });
  const layersPanel = panel('Próximas camadas', 'layers', 'purple', layersEl);

  const el = h('div', { class: 'tab' },
    h('div', { class: 'tab-head' }, h('h2', { class: 'tab-title', html: 'Progressão<small>Supere o limite, recomece mais forte.</small>' })),
    h('div', { class: 'split' }, h('div', { class: 'grid' }, rupturePanel, layersPanel), shopPanel),
  );

  function confirmRupture() {
    if (!canRupture(g)) return;
    const gain = fragmentGain(g);
    const box = h('section', { class: 'panel orange modal' },
      h('h2', { text: 'Romper o núcleo?' }),
      h('div', { class: 'sub', html: `Você recebe <b class="orange">${fmt(gain)} Fragmentos de Origem</b>. Dinheiro, upgrades, funcionários e profundidade voltam ao início. Rubis, conquistas e o Núcleo Cronológico ficam.` }),
      h('div', { class: 'modal-actions' },
        h('button', { class: 'btn ghost', text: 'Cancelar', onclick: () => close() }),
        h('button', { class: 'btn orange', text: 'Romper', onclick: () => {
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
    setText(reqLbl, ready ? 'PRONTO PARA ROMPER' : `${fmtMoney(e)} / ${fmtMoney(RUPTURE_REQ)}`);
    toggle(core, 'ready', ready);
    setText(gainV, ready ? `+${fmt(fragmentGain(g))} fragmentos` : '—');
    setText(gainS, ready ? `próximo em ${fmtMoney(nextFragmentAt(g))}` : `fature ${fmtMoney(RUPTURE_REQ)} nesta operação`);
    setDisabled(btn, !ready);
    setText(summary, p.ruptures ? `${p.ruptures} ruptura(s) · ${fmt(p.fragments)} fragmentos para gastar · bônus ×${fmt(g.stats.fragmentMult)}` : '');
    for (const c of cards) c.update();
    setHTML(layersEl, LAYERS.filter((L) => !L.implemented).map((L) => {
      const vis = L.reveal(s());
      return `<div class="layer-row ${vis ? '' : 'unknown'}"><i class="sw" style="background:${vis ? L.color : '#333'}"></i><b style="color:${vis ? L.color : 'inherit'}">${vis ? esc(L.name) : 'Sinal desconhecido'}</b><span class="muted">${icon('lock')} ${vis ? esc(L.requirement) : 'avance para decifrar'}</span></div>`;
    }).join(''));
  }
  return { el, update };
};
