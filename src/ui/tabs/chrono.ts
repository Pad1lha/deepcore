import { fmtTime, fmtPct } from '../../core/format';
import { CHRONO_SHOP } from '../../data/upgrades';
import { availableSpeeds, chronoStats, setSpeed, setSplit, SPEED_STEPS } from '../../systems/chrono';
import type { TabFactory } from '../context';
import { bar, h, setBar, setText, toggle } from '../dom';
import { panel, upgradeCard } from '../components';

export const chronoTab: TabFactory = (ctx) => {
  const { g } = ctx;
  const s = () => g.state;

  const core = h('div', { class: 'chrono-core' }, h('div', { class: 'ring' }), h('div', { class: 'ring r2' }), h('div', { class: 'ring r3' }), h('div', { class: 'orb' }));
  const chargeBar = bar('lg purple'); const chargeLbl = h('span', { class: 'lbl' }); chargeBar.append(chargeLbl);
  const echoBar = bar('lg'); const echoLbl = h('span', { class: 'lbl' }); echoBar.append(echoLbl);
  const genLine = h('div', { class: 'muted', style: { fontSize: '13px', textAlign: 'center' } });

  const range = h('input', { type: 'range', min: '0', max: '100', step: '5', id: 'chrono-split', 'aria-label': 'Distribuição entre Carga Cronal e Eco Temporal' }) as HTMLInputElement;
  range.addEventListener('input', () => setSplit(g, Number(range.value) / 100));
  const splitL = h('span', { class: 'num purple' });
  const splitR = h('span', { class: 'num cyan' });

  const speedBtns = SPEED_STEPS.map((x) => h('button', { class: 'btn', text: `${x}x`, onclick: () => setSpeed(g, x) }) as HTMLButtonElement);
  const speedInfo = h('div', { class: 'muted', style: { fontSize: '13px', marginTop: '8px' } });

  const cards = CHRONO_SHOP.map((d) => upgradeCard(ctx, d));

  const el = h('div', { class: 'tab' },
    h('div', { class: 'tab-head' }, h('h2', { class: 'tab-title', html: 'Núcleo Cronológico<small>Um sistema de longo prazo: o tempo se acumula devagar.</small>' })),
    h('div', { class: 'split' },
      h('div', { class: 'grid' },
        panel('Núcleo', 'chrono', 'purple', core, genLine,
          h('div', { class: 'chrono-pair' },
            h('div', {}, h('div', { class: 'kk-label', text: 'Carga Cronal · acelera agora' }), chargeBar),
            h('div', {}, h('div', { class: 'kk-label', text: 'Eco Temporal · produz offline' }), echoBar),
          ),
          h('div', { class: 'split-wrap', style: { marginTop: '14px' } }, splitL, range, splitR),
        ),
        panel('Acelerar', 'bolt', 'purple', h('div', { class: 'speed-grid' }, ...speedBtns), speedInfo),
      ),
      panel('Loja de Rubis', 'ruby', 'ruby', h('div', { class: 'grid', style: { gap: '8px' } }, ...cards.map((c) => c.el))),
    ),
  );

  function update() {
    const c = s().chrono;
    const cs = chronoStats(g);
    setBar(chargeBar, c.charge / cs.chargeCap);
    setText(chargeLbl, `${fmtTime(c.charge)} / ${fmtTime(cs.chargeCap)}`);
    setBar(echoBar, c.echo / cs.echoCap);
    setText(echoLbl, `${fmtTime(c.echo)} / ${fmtTime(cs.echoCap)}`);
    setText(genLine, `Gera ${Math.round((cs.chargeRate * 86400) / 60)} min de carga e ${Math.round((cs.echoRate * 86400) / 60)} min de eco por dia`);
    if (document.activeElement !== range) range.value = String(Math.round(c.split * 100));
    setText(splitL, `Carga ${fmtPct(c.split)}`);
    setText(splitR, `Eco ${fmtPct(1 - c.split)}`);
    const av = availableSpeeds(g);
    speedBtns.forEach((b, i) => {
      const x = SPEED_STEPS[i];
      const ok = av.includes(x);
      b.style.display = ok ? '' : 'none';
      b.disabled = x > 1 && c.charge < 1;
      toggle(b, 'on', c.speed === x);
    });
    setText(speedInfo, c.speed > 1 ? `Rodando a ${c.speed}x · a carga dura ${fmtTime(c.charge / (c.speed - 1))}` : 'A velocidade X gasta (X−1) segundos de carga por segundo.');
    toggle(core, 'fast', c.speed > 1);
    for (const card of cards) card.update();
  }
  return { el, update };
};
