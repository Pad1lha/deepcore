import { D } from '../core/bignum';
import { fmt, fmtMoney, fmtTime } from '../core/format';
import type { LeveledDef } from '../data/upgrades';
import * as P from '../systems/purchase';
import { lvl } from '../systems/stats';
import type { UICtx } from './context';
import { h, setText, toggle, setDisabled } from './dom';
import { icon } from './icons';

export function costLabel(def: LeveledDef, c: D) {
  if (def.currency === 'money') return fmtMoney(c);
  if (def.currency === 'rubies') return `${fmt(c)} ◆`;
  return `${fmt(c)} ✦`;
}

const toneFor = (def: LeveledDef) => (def.currency === 'rubies' ? 'ruby' : def.currency === 'fragments' ? 'orange' : def.group === 'forge' ? 'orange' : def.group === 'staff' ? 'purple' : '');

/** What a shop card shows on each refresh. */
export interface ShopState {
  level: string;
  cur: string;
  next: string | null; // null = maxed
  cost: string;
  amountLabel: string;
  can: boolean;
  frac: number; // 0..1 progress toward affording
  eta: string;
  milestone?: { frac: number; label: string } | null;
}

/**
 * Game-style shop card: icon with level badge, big effect delta, milestone track and a buy button
 * that fills up as money comes in and pulses when ready. Purchase gives sparks + level pop.
 */
export function shopCard(ctx: UICtx, spec: { icon: string; name: string; desc: string; tone: string; state: () => ShopState; buy: () => boolean }) {
  const lv = h('b', { class: 'uc-lv num' });
  const cur = h('span', { class: 'cur num' });
  const nxt = h('span', { class: 'nxt num' });
  const mileBar = h('i');
  const mileTxt = h('span');
  const mile = h('div', { class: 'uc-mile' }, h('div', { class: 'uc-mile-bar' }, mileBar), mileTxt);
  const fill = h('i', { class: 'fill' });
  const costEl = h('span', { class: 'c num' });
  const nEl = h('span', { class: 'n' });
  const eta = h('span', { class: 'eta num' });
  const ico = h('div', { class: 'uc-ico', html: icon(spec.icon) }, lv);
  const btn = h('button', { class: 'uc-buy', onclick: () => {
    if (spec.buy()) {
      el.classList.remove('levelup'); void el.offsetWidth; el.classList.add('levelup');
      const r = btn.getBoundingClientRect();
      ctx.sparks(r.left + r.width / 2, r.top + r.height / 2, spec.tone === 'orange' ? '#ff8a3d' : spec.tone === 'ruby' ? '#ff3d6e' : spec.tone === 'purple' ? '#a66bff' : '#2fe0ff');
      update();
    }
  } }, fill, costEl, nEl);
  const el = h('div', { class: `ucard ${spec.tone}`, title: spec.desc },
    ico,
    h('div', { class: 'uc-body' },
      h('div', { class: 'uc-name', text: spec.name }),
      h('div', { class: 'uc-desc', text: spec.desc }),
      h('div', { class: 'uc-eff' }, cur, h('span', { class: 'arr', text: '▸' }), nxt),
      mile,
    ),
    h('div', { class: 'uc-side' }, btn, eta),
  );
  let lastLevel = '';
  function update() {
    const st = spec.state();
    if (st.level !== lastLevel) {
      if (lastLevel) { lv.classList.remove('pop'); void lv.offsetWidth; lv.classList.add('pop'); }
      lastLevel = st.level;
    }
    setText(lv, st.level);
    setText(cur, st.cur);
    setText(nxt, st.next ?? 'MÁX');
    toggle(el, 'maxed', st.next === null);
    toggle(el, 'ready', st.can && st.next !== null);
    setText(costEl, st.next === null ? 'MÁXIMO' : st.cost);
    setText(nEl, st.next === null ? '' : st.amountLabel);
    setDisabled(btn, !st.can || st.next === null);
    const t = `scaleX(${Math.max(0, Math.min(1, st.frac)).toFixed(3)})`;
    if (fill.style.transform !== t) fill.style.transform = t;
    setText(eta, st.eta);
    if (st.milestone) {
      mile.style.display = '';
      const mt = `scaleX(${st.milestone.frac.toFixed(3)})`;
      if (mileBar.style.transform !== mt) mileBar.style.transform = mt;
      setText(mileTxt, st.milestone.label);
    } else mile.style.display = 'none';
  }
  update();
  return { el, update };
}

/** Upgrade card wired to the generic purchase system (money, rubies or fragments). */
export function upgradeCard(ctx: UICtx, def: LeveledDef) {
  const { g } = ctx;
  return shopCard(ctx, {
    icon: def.icon, name: def.name, desc: def.desc, tone: toneFor(def),
    buy: () => P.buy(g, def.id, P.amountToBuy(g, def, def.currency === 'money' ? g.state.settings.buyAmount : 1)),
    state: () => {
      const L = lvl(g.state, def.id);
      const rem = P.remainingLevels(g, def);
      const level = String(L);
      if (rem <= 0) return { level, cur: def.show(def.effect(L)), next: null, cost: '', amountLabel: '', can: false, frac: 1, eta: '' };
      const n = P.amountToBuy(g, def, def.currency === 'money' ? g.state.settings.buyAmount : 1);
      const cost = P.costOf(g, def, n);
      const bal = P.balance(g, def);
      const can = bal.gte(cost);
      let eta = '';
      if (!can && def.currency === 'money') {
        const inc = g.incomePerSec();
        if (inc.m > 0) eta = `≈ ${fmtTime(cost.sub(bal).div(inc).toNumber())}`;
      }
      const m = def.milestone;
      return {
        level, cur: def.show(def.effect(L)), next: def.show(def.effect(L + n)),
        cost: costLabel(def, cost), amountLabel: n > 1 ? `+${n} NÍVEIS` : 'COMPRAR',
        can, frac: can ? 1 : bal.div(cost).toNumber(), eta,
        milestone: m ? { frac: (L % m.every) / m.every, label: `${m.label} no Nv ${(Math.floor(L / m.every) + 1) * m.every}` } : null,
      };
    },
  });
}

export function buyAmountSelector(ctx: UICtx) {
  const opts: [number, string][] = [[1, 'x1'], [10, 'x10'], [0, 'MAX']];
  // saves from before x25 was removed fall back to x1
  if (!opts.some(([v]) => v === ctx.g.state.settings.buyAmount)) ctx.g.state.settings.buyAmount = 1;
  const btns = opts.map(([v, l]) => h('button', { text: l, onclick: () => { ctx.g.state.settings.buyAmount = v as any; update(); } }));
  const el = h('div', { class: 'seg', title: 'Quantidade por compra' }, ...btns);
  function update() { btns.forEach((b, i) => toggle(b, 'on', ctx.g.state.settings.buyAmount === opts[i][0])); }
  update();
  return { el, update };
}

export function panel(title: string, iconName: string, tone = '', ...children: (Node | null)[]) {
  return h('section', { class: `panel ${tone}` },
    h('h3', { class: 'panel-title', html: `${icon(iconName)}<span>${title}</span>` }),
    ...children,
  );
}

export function statRow(label: string) {
  const v = h('span', { class: 'v' });
  const el = h('div', { class: 'stat' }, h('span', { class: 'k', text: label }), v);
  return { el, v };
}
