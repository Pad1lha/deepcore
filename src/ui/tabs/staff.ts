import { fmtMoney } from '../../core/format';
import { EMPLOYEES } from '../../data/upgrades';
import { TECH, TECH_BY_ID } from '../../data/tech';
import { agentLayout } from '../../systems/mining';
import { buyTech, techAvailable } from '../../systems/purchase';
import type { TabFactory } from '../context';
import { esc, h, setHTML, setText } from '../dom';
import { buyAmountSelector, panel, statRow, upgradeCard } from '../components';
import { icon } from '../icons';

export const staffTab: TabFactory = (ctx) => {
  const { g } = ctx;
  const s = () => g.state;
  const amountSel = buyAmountSelector(ctx);
  const defs = EMPLOYEES.filter((d) => !d.visible || d.visible(s()));
  const cards = defs.map((d) => upgradeCard(ctx, d));
  const list = h('div', { class: 'cards' }, ...cards.map((c) => c.el));
  const rows = { crew: statRow('Mineradores contratados'), teams: statRow('Equipes em campo'), per: statRow('Mineradores por equipe'), total: statRow('Total de funcionários') };
  const side = panel('Quadro de pessoal', 'worker', 'purple', ...Object.values(rows).map((r) => r.el),
    h('p', { class: 'muted', style: { fontSize: '12.5px', margin: '10px 0 0' }, text: 'A partir de 6 mineradores, novos contratados reforçam as equipes existentes: cada equipe passa a carregar e extrair proporcionalmente mais.' }),
  );
  const el = h('div', { class: 'tab' },
    h('div', { class: 'tab-head' }, h('h2', { class: 'tab-title', html: 'Funcionários<small>Contrate especialistas. Bônus de staff se somam às linhas de melhoria correspondentes.</small>' }), h('div', { style: { marginLeft: 'auto' } }, amountSel.el)),
    h('div', { class: 'split' }, list, h('div', { class: 'grid' }, side)),
  );
  function update() {
    amountSel.update();
    for (const c of cards) c.update();
    const n = g.stats.minerCount;
    const { agents, crew } = agentLayout(n);
    setText(rows.crew.v, String(n));
    setText(rows.teams.v, String(agents));
    setText(rows.per.v, crew.toFixed(2));
    setText(rows.total.v, String(Object.values(s().employees).reduce((a, b) => a + b, 0) + 1));
  }
  return { el, update, signature: () => EMPLOYEES.filter((d) => !d.visible || d.visible(s())).length.toString() };
};

export const techTab: TabFactory = (ctx) => {
  const { g } = ctx;
  const s = () => g.state;
  const wrap = h('div', { class: 'cards' });
  wrap.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-tech]');
    if (b && buyTech(g, b.dataset.tech!)) ctx.toast(`${TECH_BY_ID[b.dataset.tech!].name} pesquisada!`, { tone: 'good', icon: 'cpu' });
  });
  const el = h('div', { class: 'tab' },
    h('div', { class: 'tab-head' }, h('h2', { class: 'tab-title', html: 'Tecnologia<small>Pesquisas únicas que mudam o funcionamento da operação.</small>' })),
    wrap,
  );
  function update() {
    setHTML(wrap, TECH.map((t) => {
      const owned = !!s().tech[t.id];
      const avail = techAvailable(g, t.id);
      const reqs = t.requires.map((r) => `<span class="${s().tech[r] ? 'ok' : 'no'}">${s().tech[r] ? '✓' : '✗'} ${esc(TECH_BY_ID[r].name)}</span>`);
      if (t.condition) reqs.push(`<span class="${t.condition.test(s()) ? 'ok' : 'no'}">${t.condition.test(s()) ? '✓' : '✗'} ${esc(t.condition.text)}</span>`);
      const can = avail && s().money.gte(t.cost);
      const btn = owned
        ? `<span class="good" style="font-weight:700">${icon('check')} INSTALADA</span>`
        : `<button class="btn" data-tech="${t.id}" ${can ? '' : 'disabled'}>${avail ? 'Pesquisar' : 'Bloqueada'} · <span class="num">${fmtMoney(t.cost)}</span></button>`;
      return `<section class="panel tech-card ${owned ? 'owned' : avail ? '' : 'locked'}">
        <div style="display:flex;gap:10px;align-items:center"><div class="upg-ico">${icon(t.icon)}</div><div><b style="font-size:15px">${esc(t.name)}</b>${reqs.length ? `<div class="tech-req">${reqs.join(' · ')}</div>` : ''}</div></div>
        <div class="muted" style="font-size:13px">${esc(t.desc)}</div>
        <div>${btn}</div></section>`;
    }).join(''));
  }
  return { el, update };
};

