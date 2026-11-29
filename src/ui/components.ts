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

/** Generic upgrade card wired to the purchase system. Shows current → next effect, cost and ETA. */
export function upgradeCard(ctx: UICtx, def: LeveledDef) {
  const { g } = ctx;
  const nameLv = h('span', { class: 'lv num' });
  const eff = h('div', { class: 'upg-eff' });
  const costEl = h('span', { class: 'c' });
  const nEl = h('span', { class: 'n' });
  const btn = h('button', { class: `btn ${toneFor(def)}`, onclick: () => {
    const n = P.amountToBuy(g, def, def.currency === 'money' ? g.state.settings.buyAmount : 1);
    if (P.buy(g, def.id, n)) {
      el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash');
    }
  } }, costEl, nEl);
  const eta = h('div', { class: 'eta' });
  const affordBar = h('div', { class: 'afford-bar' });
  const el = h('div', { class: `upg ${toneFor(def)}` },
    h('div', { class: 'upg-ico', html: icon(def.icon) }),
    h('div', { class: 'upg-name' }, def.name, nameLv),
    h('div', { class: 'upg-buy' }, btn, eta),
    h('div', { class: 'upg-desc', text: def.desc }),
    eff,
    affordBar,
  );

  function update() {
    const L = lvl(g.state, def.id);
    const rem = P.remainingLevels(g, def);
    setText(nameLv, def.maxLevel ? `Nv ${L}/${def.maxLevel}` : `Nv ${L}`);
    if (rem <= 0) {
      setText(eff, `${def.show(def.effect(L))} · MÁXIMO`);
      setText(costEl, 'MÁXIMO'); setText(nEl, '');
      setDisabled(btn, true); toggle(el, 'maxed', true); toggle(el, 'afford', false);
      setText(eta, ''); affordBar.style.width = '0';
      return;
    }
    const n = P.amountToBuy(g, def, def.currency === 'money' ? g.state.settings.buyAmount : 1);
    const cost = P.costOf(g, def, n);
    const bal = P.balance(g, def);
    const can = bal.gte(cost);
    const cur = def.show(def.effect(L));
    const nxt = def.show(def.effect(L + n));
    if ((eff as any)._k !== cur + nxt) {
      eff.innerHTML = `${cur} <span class="arrow">→ ${nxt}</span>`;
      (eff as any)._k = cur + nxt;
    }
    setText(costEl, costLabel(def, cost));
    setText(nEl, n > 1 ? `+${n} NÍVEIS` : 'COMPRAR');
    setDisabled(btn, !can);
    toggle(el, 'afford', can);
    toggle(el, 'maxed', false);
    const frac = can ? 1 : Math.max(0, bal.div(cost).toNumber());
    affordBar.style.width = `${frac * 100}%`;
    if (!can && def.currency === 'money') {
      const inc = g.incomePerSec();
      setText(eta, inc.m > 0 ? `≈ ${fmtTime(cost.sub(bal).div(inc).toNumber())}` : '');
    } else setText(eta, '');
  }
  update();
  return { el, update };
}

export function buyAmountSelector(ctx: UICtx) {
  const opts: [number, string][] = [[1, 'x1'], [10, 'x10'], [25, 'x25'], [0, 'MAX']];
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
