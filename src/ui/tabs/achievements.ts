import { fmtPct } from '../../core/format';
import { ACHIEVEMENTS, ACHIEVEMENT_BONUS } from '../../data/achievements';
import { ITEMS, RARITY_INFO } from '../../data/items';
import { claimDaily, dailyAvailable, dailyReward, nextStreak } from '../../systems/progress';
import type { TabFactory } from '../context';
import { esc, h, setDisabled, setHTML, setText } from '../dom';
import { panel } from '../components';
import { icon } from '../icons';

export const achievementsTab: TabFactory = (ctx) => {
  const { g } = ctx;
  const s = () => g.state;

  const track = h('div', { class: 'daily-track' });
  const claimBtn = h('button', { class: 'btn ruby block', onclick: () => {
    const r = claimDaily(g);
    if (r) ctx.toast(`Dia ${r.day}: +${r.rubies} rubis${r.chargeFill ? ' · Carga Cronal +50%' : ''}${r.echoHours ? ` · Eco +${r.echoHours}h` : ''}`, { tone: 'ruby', icon: 'calendar', title: 'Recompensa diária' });
  } }, h('span', { html: icon('calendar') }), h('span', { text: 'Resgatar recompensa diária' }));
  const streakEl = h('div', { class: 'muted', style: { fontSize: '13px', margin: '8px 0' } });
  const dailyPanel = panel('Recompensa diária', 'calendar', 'ruby', streakEl, track, h('div', { style: { height: '10px' } }), claimBtn);

  const summary = h('div');
  const list = h('div', { class: 'grid' });
  const codex = h('div', { class: 'grid', style: { gridTemplateColumns: 'repeat(auto-fill,minmax(150px,1fr))' } });

  const el = h('div', { class: 'tab' },
    h('div', { class: 'tab-head' }, h('h2', { class: 'tab-title', html: 'Conquistas<small>Cada conquista concede rubis e +2% permanente em todas as vendas.</small>' })),
    h('div', { class: 'split' },
      h('div', { class: 'grid' }, summary, list),
      h('div', { class: 'grid' }, dailyPanel, panel('Catálogo mineral', 'gem', 'purple', codex)),
    ),
  );

  function update() {
    const done = ACHIEVEMENTS.filter((a) => s().achievements[a.id]).length;
    setHTML(summary, `<div class="ach-summary"><b class="num">${done}/${ACHIEVEMENTS.length}</b> conquistas · <span class="good">+${fmtPct(done * ACHIEVEMENT_BONUS)} vendas</span></div>`);
    // closest goals first; completed ones collapse into a row of medals
    const open = ACHIEVEMENTS.filter((a) => !s().achievements[a.id]).map((a) => ({ a, p: a.progress(s()) })).sort((x, y) => y.p - x.p).slice(0, 8);
    const got = ACHIEVEMENTS.filter((a) => s().achievements[a.id]);
    setHTML(list, `<div class="cards">${open.map(({ a, p }) => `<div class="ach"><div class="medal">${icon('lock')}</div><div class="nm">${esc(a.name)}</div><div class="rw">${a.rubies} ${icon('ruby')}</div><div><div class="ds">${esc(a.desc)}</div><div class="bar sm" style="margin-top:5px"><i style="width:${(p * 100).toFixed(1)}%"></i></div></div></div>`).join('')}</div>`
      + (got.length ? `<div class="group-title">Concluídas</div><div class="medals">${got.map((a) => `<span class="medal-chip" title="${esc(a.name)}: ${esc(a.desc)}">${icon('trophy')}</span>`).join('')}</div>` : ''));

    // daily
    const avail = dailyAvailable(s());
    const nextS = avail ? nextStreak(s()) : s().daily.streak;
    const curDay = ((Math.max(1, nextS) - 1) % 7) + 1;
    setText(streakEl, avail ? `Sequência atual: ${s().daily.streak} dia(s). Resgate hoje para avançar para o dia ${curDay}.` : `Sequência: ${s().daily.streak} dia(s). Volte amanhã para continuar!`);
    setHTML(track, Array.from({ length: 7 }, (_, i) => {
      const d = i + 1;
      const r = dailyReward(d);
      const got = avail ? d < curDay : d <= curDay;
      const next = avail && d === curDay;
      return `<div class="daily-day ${got ? 'got' : ''} ${next ? 'next' : ''}">Dia ${d}<b>${r.rubies}◆</b>${r.chargeFill ? '<span class="purple" style="font-size:10px">+carga</span>' : ''}${r.echoHours ? '<span class="cyan" style="font-size:10px"> +eco</span>' : ''}</div>`;
    }).join(''));
    setDisabled(claimBtn, !avail);

    setHTML(codex, ITEMS.filter((it) => it.kind === 'ore').map((it) => {
      const ok = s().discovered[it.id];
      return `<div class="recipe-item ${ok ? '' : 'locked'}" title="${ok ? esc(it.desc) : ''}"><span class="ore-chip"><i class="ore-dot" style="background:${ok ? it.color : '#333'};color:${ok ? it.glow : '#333'}"></i><b>${ok ? esc(it.name) : '???'}</b></span><div style="font-size:11px;color:${RARITY_INFO[it.rarity].color}">${RARITY_INFO[it.rarity].label}</div></div>`;
    }).join(''));
  }
  return { el, update };
};
