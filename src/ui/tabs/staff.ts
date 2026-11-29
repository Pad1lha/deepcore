import { fmtMoney } from '../../core/format';
import { EMPLOYEES } from '../../data/upgrades';
import { TECH, TECH_BY_ID } from '../../data/tech';
import { buyTech, techAvailable } from '../../systems/purchase';
import type { TabFactory } from '../context';
import { esc, h, setHTML } from '../dom';
import { buyAmountSelector, upgradeCard } from '../components';
import { icon } from '../icons';

export const staffTab: TabFactory = (ctx) => {
  const { g } = ctx;
  const s = () => g.state;
  const amountSel = buyAmountSelector(ctx);
  const cards = EMPLOYEES.filter((d) => !d.visible || d.visible(s())).map((d) => upgradeCard(ctx, d));
  const el = h('div', { class: 'tab' },
    h('div', { class: 'tab-head' }, h('h2', { class: 'tab-title', html: 'Funcionários<small>Cada contratação trabalha para sempre nesta operação.</small>' }), h('div', { style: { marginLeft: 'auto' } }, amountSel.el)),
    h('div', { class: 'cards narrow' }, ...cards.map((c) => c.el)),
  );
  function update() {
    amountSel.update();
    for (const c of cards) c.update();
  }
  return { el, update, signature: () => EMPLOYEES.filter((d) => !d.visible || d.visible(s())).length.toString() };
};

export const techTab: TabFactory = (ctx) => {
  const { g } = ctx;
  const s = () => g.state;
  const owned = h('div', { class: 'owned-row' });
  const wrap = h('div', { class: 'cards narrow' });
  wrap.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-tech]');
    if (b && buyTech(g, b.dataset.tech!)) ctx.toast(`${TECH_BY_ID[b.dataset.tech!].name} instalada!`, { tone: 'good', icon: 'cpu' });
  });
  const el = h('div', { class: 'tab' },
    h('div', { class: 'tab-head' }, h('h2', { class: 'tab-title', html: 'Tecnologia<small>Pesquisas únicas que mudam como a mina funciona.</small>' })),
    owned, wrap,
  );
  function update() {
    const have = TECH.filter((t) => s().tech[t.id]);
    setHTML(owned, have.length ? `<span class="muted">Instaladas:</span> ${have.map((t) => `<span class="chip good">${icon('check')}${esc(t.name)}</span>`).join('')}` : '');
    // show what can be researched now, plus the next locked one as a teaser
    const open = TECH.filter((t) => !s().tech[t.id] && t.requires.every((r) => s().tech[r]));
    setHTML(wrap, open.length ? open.slice(0, 4).map((t) => {
      const avail = techAvailable(g, t.id);
      const can = avail && s().money.gte(t.cost);
      const req = !avail && t.condition ? `<div class="tech-req"><span class="no">${icon('lock')} ${esc(t.condition.text)}</span></div>` : '';
      return `<section class="panel tech-card ${avail ? '' : 'locked'}">
        <div style="display:flex;gap:12px;align-items:center"><div class="uc-ico">${icon(t.icon)}</div><div><b style="font-size:16px">${esc(t.name)}</b>${req}</div></div>
        <div class="muted" style="font-size:13.5px">${esc(t.desc)}</div>
        <button class="btn ${can ? 'orange' : ''}" data-tech="${t.id}" ${can ? '' : 'disabled'}>${avail ? 'Pesquisar' : 'Bloqueada'} · <span class="num">${fmtMoney(t.cost)}</span></button></section>`;
    }).join('') : '<div class="empty">Todas as tecnologias disponíveis foram instaladas.</div>');
  }
  return { el, update };
};
