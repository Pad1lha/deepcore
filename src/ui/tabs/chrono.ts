import { fmtTime, fmtPct } from '../../core/format';
import { CHRONO_SHOP } from '../../data/upgrades';
import { availableSpeeds, chronoStats, setSpeed, setSplit, SPEED_STEPS } from '../../systems/chrono';
import type { TabFactory } from '../context';
import { bar, h, setBar, setText, toggle } from '../dom';
import { panel, statRow, upgradeCard } from '../components';

export const chronoTab: TabFactory = (ctx) => {
  const { g } = ctx;
  const s = () => g.state;

  const core = h('div', { class: 'chrono-core' }, h('div', { class: 'ring' }), h('div', { class: 'ring r2' }), h('div', { class: 'ring r3' }), h('div', { class: 'orb' }));
  const chargeBar = bar('lg purple'); const chargeLbl = h('span', { class: 'lbl' }); chargeBar.append(chargeLbl);
  const echoBar = bar('lg'); const echoLbl = h('span', { class: 'lbl' }); echoBar.append(echoLbl);
  const chargeRate = h('div', { class: 'muted num', style: { fontSize: '12px', margin: '4px 0 12px' } });
  const echoRate = h('div', { class: 'muted num', style: { fontSize: '12px', marginTop: '4px' } });

  const range = h('input', { type: 'range', min: '0', max: '100', step: '5' }) as HTMLInputElement;
  range.addEventListener('input', () => setSplit(g, Number(range.value) / 100));
  const splitL = h('span', { class: 'num purple', style: { minWidth: '54px' } });
  const splitR = h('span', { class: 'num cyan', style: { minWidth: '54px', textAlign: 'right' } });
  const presets = h('div', { style: { display: 'flex', gap: '6px', marginTop: '10px', flexWrap: 'wrap' } },
    h('button', { class: 'btn sm purple', text: 'Priorizar aceleração', onclick: () => setSplit(g, 0.8) }),
    h('button', { class: 'btn sm ghost', text: 'Equilibrado', onclick: () => setSplit(g, 0.5) }),
    h('button', { class: 'btn sm', text: 'Priorizar offline', onclick: () => setSplit(g, 0.2) }),
  );
  const splitHint = h('div', { class: 'muted', style: { fontSize: '12.5px', marginTop: '8px' } });

  const speedBtns = SPEED_STEPS.map((x) => h('button', { class: 'btn', text: `${x}x`, onclick: () => setSpeed(g, x) }) as HTMLButtonElement);
  const speedInfo = h('div', { class: 'muted', style: { fontSize: '12.5px', marginTop: '8px' } });

  const rows = { gen: statRow('Geração total do núcleo'), eff: statRow('Eficiência da simulação offline'), max: statRow('Cobertura offline máxima'), persist: statRow('Carga gerada offline') };

  const cards = CHRONO_SHOP.map((d) => upgradeCard(ctx, d));

  const el = h('div', { class: 'tab' },
    h('div', { class: 'tab-head' }, h('h2', { class: 'tab-title', html: 'Núcleo Cronológico<small>Gerencie o tempo: acelere a operação ou garanta produção enquanto estiver ausente.</small>' })),
    h('div', { class: 'split' },
      h('div', { class: 'grid' },
        h('div', { class: 'grid cols-2' },
          panel('Núcleo', 'chrono', 'purple', core,
            h('div', { class: 'k muted', style: { fontSize: '11px', letterSpacing: '0.16em', fontFamily: 'var(--f-display)' }, text: 'CARGA CRONAL' }), chargeBar, chargeRate,
            h('div', { class: 'k muted', style: { fontSize: '11px', letterSpacing: '0.16em', fontFamily: 'var(--f-display)' }, text: 'ECO TEMPORAL' }), echoBar, echoRate,
          ),
          h('div', { class: 'grid' },
            panel('Distribuição cronológica', 'flow', 'purple',
              h('div', { class: 'split-wrap' }, splitL, range, splitR),
              h('div', { style: { display: 'flex', justifyContent: 'space-between', fontSize: '11px' }, class: 'muted' }, h('span', { text: '◀ Carga Cronal' }), h('span', { text: 'Eco Temporal ▶' })),
              presets, splitHint,
            ),
            panel('Aceleração temporal', 'bolt', 'purple', h('div', { class: 'speed-grid' }, ...speedBtns), speedInfo),
            panel('Parâmetros', 'cpu', '', ...Object.values(rows).map((r) => r.el)),
          ),
        ),
      ),
      panel('Loja de Rubis', 'ruby', 'ruby',
        h('div', { class: 'muted', style: { fontSize: '12.5px', marginBottom: '10px' }, text: 'Rubis são obtidos com conquistas, recompensas diárias, descobertas, marcos de profundidade e contratos. Nunca com dinheiro real.' }),
        ...cards.flatMap((c) => [c.el, h('div', { style: { height: '8px' } })]),
      ),
    ),
  );

  function update() {
    const c = s().chrono;
    const cs = chronoStats(g);
    setBar(chargeBar, c.charge / cs.chargeCap);
    setText(chargeLbl, `${fmtTime(c.charge)} / ${fmtTime(cs.chargeCap)}`);
    setText(chargeRate, `+${cs.chargeRate.toFixed(2)} s/s · ${c.speed > 1 ? `consumindo ${(c.speed - 1).toFixed(0)} s/s` : 'em espera'}`);
    setBar(echoBar, c.echo / cs.echoCap);
    setText(echoLbl, `${fmtTime(c.echo)} / ${fmtTime(cs.echoCap)}`);
    setText(echoRate, `+${cs.echoRate.toFixed(2)} s/s · também acumula enquanto você está fora`);
    if (document.activeElement !== range) range.value = String(Math.round(c.split * 100));
    setText(splitL, fmtPct(c.split));
    setText(splitR, fmtPct(1 - c.split));
    setText(splitHint, c.split >= 0.65 ? 'Foco em aceleração: mais tempo de turbo enquanto joga, mas menos cobertura offline.' :
      c.split <= 0.35 ? 'Foco em offline: a operação continua produzindo por mais tempo enquanto você está ausente.' : 'Distribuição equilibrada entre aceleração ativa e produção offline.');
    const av = availableSpeeds(g);
    speedBtns.forEach((b, i) => {
      const x = SPEED_STEPS[i];
      const ok = av.includes(x);
      b.disabled = !ok || (x > 1 && c.charge < 1);
      toggle(b, 'on', c.speed === x);
      b.title = ok ? `Consome ${x - 1} s de carga por segundo` : 'Requer Sincronização';
    });
    setText(speedInfo, c.speed > 1 ? `Operando a ${c.speed}x. A carga atual dura ${fmtTime(c.charge / (c.speed - 1))}.` : 'Velocidade X consome (X−1) segundos de Carga Cronal por segundo real. Cada segundo de carga equivale a um segundo extra de produção.');
    toggle(core, 'fast', c.speed > 1);
    setText(rows.gen.v, `${cs.rate.toFixed(2)} s/s`);
    setText(rows.eff.v, fmtPct(cs.simEff));
    setText(rows.max.v, fmtTime(cs.echoCap));
    setText(rows.persist.v, cs.persist > 0 ? fmtPct(cs.persist) : '—');
    for (const card of cards) card.update();
  }
  return { el, update };
};
