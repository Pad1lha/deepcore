import { D } from '../../core/bignum';
import { fmt, fmtMoney, fmtTime } from '../../core/format';
import { ITEM, ITEMS, RARITY_INFO } from '../../data/items';
import { UPGRADES } from '../../data/upgrades';
import * as Inv from '../../systems/inventory';
import { acceptContract, declineContract, demand, isSelling, price, reserves, sellNow } from '../../systems/market';
import type { TabFactory } from '../context';
import { esc, h, setHTML, setText } from '../dom';
import { buyAmountSelector, panel, statRow, upgradeCard } from '../components';
import { icon } from '../icons';

export const marketTab: TabFactory = (ctx) => {
  const { g } = ctx;
  const s = () => g.state;

  const tbody = h('tbody');
  const table = h('table', { class: 'table' },
    h('thead', {}, h('tr', {},
      h('th', { text: 'Material' }), h('th', { class: 'n', text: 'Estoque' }), h('th', { class: 'n', text: 'Reservado' }),
      h('th', { class: 'n', text: 'Preço' }), h('th', { class: 'n', text: 'Demanda' }), h('th', { class: 'n', text: 'Vendido' }),
      h('th', { text: 'Auto' }), h('th', { text: '' }),
    )),
    tbody,
  );
  // pointerdown: rows re-render often (live prices), so act on press
  tbody.addEventListener('pointerdown', (e) => {
    const t = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
    if (!t) return;
    const id = t.dataset.id!;
    if (t.dataset.act === 'toggle') s().sellEnabled[id] = !isSelling(g, id);
    if (t.dataset.act === 'sell') sellNow(g, id);
  });
  const tablePanel = panel('Mercado de materiais', 'market', '',
    h('div', { class: 'muted', style: { fontSize: '13px', marginBottom: '10px' }, html: 'Materiais com <b>Auto</b> ligado são vendidos automaticamente assim que chegam ao estoque. As quantidades <b>reservadas</b> (insumos das forjas e contratos ativos) nunca são vendidas.' }),
    h('div', { style: { overflowX: 'auto' } }, table),
  );

  const rows = { sell: statRow('Multiplicador de venda'), prod: statRow('Bônus de produtos'), rare: statRow('Bônus de raros'), depth: statRow('Bônus de profundidade'), ach: statRow('Bônus de conquistas'), frag: statRow('Bônus de fragmentos') };
  const multPanel = panel('Multiplicadores comerciais', 'chart', 'purple', ...Object.values(rows).map((r) => r.el));

  const amountSel = buyAmountSelector(ctx);
  const cards = UPGRADES.filter((u) => u.group === 'market' && (!u.visible || u.visible(s()))).map((d) => upgradeCard(ctx, d));
  const upgPanel = panel('Melhorias comerciais', 'handshake', '', ...cards.flatMap((c) => [c.el, h('div', { style: { height: '8px' } })]));
  upgPanel.querySelector('.panel-title')!.append(h('span', { class: 'right' }, amountSel.el));

  const contractsList = h('div', { class: 'grid' });
  contractsList.addEventListener('pointerdown', (e) => {
    const t = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
    if (!t) return;
    if (t.dataset.act === 'accept') acceptContract(g, t.dataset.id!);
    if (t.dataset.act === 'decline') declineContract(g, t.dataset.id!);
  });
  const contractsPanel = panel('Contratos industriais', 'contract', 'orange', contractsList);

  const el = h('div', { class: 'tab' },
    h('div', { class: 'tab-head' }, h('h2', { class: 'tab-title', html: 'Mercado<small>Configure o que vender, acompanhe a demanda e feche contratos.</small>' })),
    h('div', { class: 'split' },
      h('div', { class: 'grid' }, tablePanel, contractsPanel),
      h('div', { class: 'grid' }, multPanel, upgPanel),
    ),
  );

  function update() {
    const st = g.stats;
    const res = reserves(g);
    const items = ITEMS.filter((it) => s().discovered[it.id]);
    setHTML(tbody, items.length ? items.map((it) => {
      const have = Inv.get(g, it.id);
      const r = res[it.id] ?? D.ZERO;
      const dm = demand(g, it.id);
      const on = isSelling(g, it.id);
      const sold = s().stats.sold[it.id] ?? D.ZERO;
      const trend = dm >= 1.04 ? '<span class="trend-up">▲</span>' : dm <= 0.96 ? '<span class="trend-down">▼</span>' : '<span class="muted">■</span>';
      const excess = have.sub(r);
      return `<tr><td><span class="ore-chip"><i class="ore-dot" style="background:${it.color};color:${it.glow}"></i><b>${esc(it.name)}</b></span> <span style="font-size:11px;color:${RARITY_INFO[it.rarity].color}">${RARITY_INFO[it.rarity].label}</span> <span class="muted" style="font-size:11px">· ${it.kind === 'ore' ? 'bruto' : 'processado'}</span></td>
        <td class="n">${fmt(have)}</td><td class="n muted">${r.m > 0 ? fmt(r) : '—'}</td><td class="n">${fmtMoney(price(g, it.id))}</td>
        <td class="n">${trend} ${(dm * 100).toFixed(0)}%</td><td class="n muted">${fmt(sold)}</td>
        <td><button class="toggle ${on ? 'on' : ''}" data-act="toggle" data-id="${it.id}" title="Venda automática"></button></td>
        <td><button class="btn sm ghost" data-act="sell" data-id="${it.id}" ${excess.m > 0 && excess.gte(1) ? '' : 'disabled'}>Vender</button></td></tr>`;
    }).join('') : '<tr><td colspan="8" class="muted">Nenhum material descoberto ainda.</td></tr>');

    setText(rows.sell.v, `×${fmt(st.sellMult)}`);
    setText(rows.prod.v, `×${st.productMult.toFixed(2)}`);
    setText(rows.rare.v, `×${st.rareMult.toFixed(2)}`);
    setText(rows.depth.v, `×${st.depthValueMult.toFixed(2)}`);
    setText(rows.ach.v, `×${st.achievementMult.toFixed(2)}`);
    setText(rows.frag.v, `×${fmt(st.fragmentMult)}`);
    amountSel.update();
    for (const c of cards) c.update();

    if (!s().tech.contracts) {
      setHTML(contractsList, `<div class="empty">${icon('lock')}<div>Pesquise <b>Contratos Industriais</b> na aba Tecnologia para receber pedidos de compradores com bônus de até 3× o valor de mercado.</div></div>`);
    } else {
      const cs = s().contracts;
      const next = Math.max(0, s().nextContractAt - s().time);
      const slots = st.contractSlots;
      setHTML(contractsList, (cs.length ? cs.map((c) => {
        const it = ITEM[c.itemId];
        const left = c.expiresAt - s().time;
        const frac = Math.min(1, c.delivered.div(c.amount).toNumber() || 0);
        const head = `<div><div class="ore-chip"><i class="ore-dot" style="background:${it.color};color:${it.glow}"></i><b>${fmt(c.amount)}× ${esc(it.name)}</b></div>
          <div class="muted" style="font-size:12px">Recompensa: <span class="good num">${fmtMoney(c.reward)}</span>${c.rubies ? ` + <span class="ruby">${c.rubies} ◆</span>` : ''} · ${c.status === 'offer' ? 'oferta expira' : 'prazo'} em ${fmtTime(left)}</div>`;
        if (c.status === 'offer') {
          return `<div class="contract">${head}</div><div style="display:flex;gap:6px;align-items:center"><button class="btn sm orange" data-act="accept" data-id="${c.id}">Aceitar</button><button class="btn sm ghost" data-act="decline" data-id="${c.id}">Recusar</button></div></div>`;
        }
        return `<div class="contract active">${head}<div class="bar sm orange" style="margin-top:6px"><i style="width:${(frac * 100).toFixed(1)}%"></i></div><div class="muted num" style="font-size:11px;margin-top:3px">${fmt(c.delivered)} / ${fmt(c.amount)} entregues automaticamente</div></div><div class="muted" style="font-size:12px">Ativo</div></div>`;
      }).join('') : '') + `<div class="muted" style="font-size:12px">${cs.length}/${slots} vagas · ${cs.length < slots ? `novo pedido em ~${fmtTime(next)}` : 'vagas cheias'}. Contratos ativos reservam o material e são entregues automaticamente; se o prazo acabar, o que foi entregue volta ao estoque.</div>`);
    }
  }

  return { el, update, signature: () => UPGRADES.filter((u) => u.group === 'market' && (!u.visible || u.visible(s()))).length.toString() };
};
