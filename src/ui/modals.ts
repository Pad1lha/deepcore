import { fmt, fmtMoney, fmtTime, fmtPct, fmtMeters, setNotation } from '../core/format';
import { ACHIEVEMENTS } from '../data/achievements';
import type { OfflineResult } from '../systems/offline';
import { exportSave, importSave, wipeSave } from '../state/save';
import type { UICtx } from './context';
import { h } from './dom';
import { icon } from './icons';
import { setSoundEnabled } from './sfx';

export function offlineReport(ctx: UICtx, r: OfflineResult) {
  const rep = r.report;
  const achNames = rep.achievements.map((id) => ACHIEVEMENTS.find((a) => a.id === id)?.name ?? id);
  const lost = r.away - r.covered;
  const box = h('section', { class: 'panel purple modal' },
    h('h2', { html: `${icon('chrono')} Bem-vindo de volta` }),
    h('div', { class: 'sub', text: lost > 1
      ? `Você ficou fora ${fmtTime(r.away)}. O Eco Temporal cobriu ${fmtTime(r.covered)}.`
      : `Você ficou fora ${fmtTime(r.away)} e a operação continuou trabalhando.` }),
    h('div', { class: 'report-grid', html: `
      <div class="big-stat"><div class="k">Dinheiro recebido</div><div class="v num cyan">${fmtMoney(rep.money)}</div></div>
      <div class="big-stat"><div class="k">Produção simulada</div><div class="v num purple">${fmtTime(r.simulated)}</div><div class="s">eficiência ${fmtPct(r.simEff)}</div></div>
      <div class="big-stat"><div class="k">Minério extraído</div><div class="v num">${fmt(rep.ore)}</div></div>
      <div class="big-stat"><div class="k">Viagens do elevador</div><div class="v num">${fmt(rep.trips)}</div></div>` }),
    r.depthAfter > r.depthBefore + 0.5 ? h('div', { class: 'muted', style: { marginTop: '10px' }, text: `O poço chegou a ${fmtMeters(r.depthAfter)}.` }) : null,
    rep.rubies > 0 || achNames.length ? h('div', { class: 'muted', style: { marginTop: '6px' }, text: [rep.rubies > 0 ? `+${rep.rubies} rubis` : '', ...achNames].filter(Boolean).join(' · ') }) : null,
    h('div', { class: 'modal-actions' }, h('button', { class: 'btn purple', text: 'Continuar', onclick: () => close() })),
  );
  const close = ctx.openModal(box);
}

export function settingsModal(ctx: UICtx, onReset: () => void, onImport: (json: string) => void) {
  const st = ctx.g.state.settings;
  const sel = (opts: [string, string][], val: string, on: (v: string) => void) => {
    const e = h('select', { class: 'recipe-sel', onchange: () => on(e.value) }) as HTMLSelectElement;
    e.innerHTML = opts.map(([v, l]) => `<option value="${v}">${l}</option>`).join('');
    e.value = val;
    return e;
  };
  const notation = sel([['standard', 'Padrão (K, M, B, T, Qa…)'], ['scientific', 'Científica (1.00e30)'], ['engineering', 'Engenharia (100e27)']], st.notation, (v) => { st.notation = v as any; setNotation(st.notation); });
  const quality = sel([['high', 'Alta — todos os efeitos'], ['medium', 'Média — menos partículas'], ['low', 'Baixa — desempenho máximo']], st.quality, (v) => { st.quality = v as any; document.body.classList.toggle('fx-low', v === 'low'); });
  const floaters = sel([['1', 'Mostrar'], ['0', 'Ocultar']], st.showFloaters ? '1' : '0', (v) => { st.showFloaters = v === '1'; });
  const sound = sel([['1', 'Ligados'], ['0', 'Desligados']], st.sound ? '1' : '0', (v) => { st.sound = v === '1'; setSoundEnabled(st.sound); });
  const area = h('textarea', { class: 'save-box', placeholder: 'Cole aqui um save exportado para importar…' }) as HTMLTextAreaElement;
  const row = (label: string, el: HTMLElement) => h('div', { style: { display: 'grid', gridTemplateColumns: '160px 1fr', gap: '10px', alignItems: 'center', marginBottom: '8px' } }, h('span', { class: 'muted', text: label }), el);
  let resetArmed = false;
  const resetBtn = h('button', { class: 'btn ruby', text: 'Apagar progresso', onclick: () => {
    if (!resetArmed) { resetArmed = true; resetBtn.textContent = 'Clique de novo para confirmar'; return; }
    wipeSave(); close(); onReset();
  } });
  const box = h('section', { class: 'panel modal' },
    h('h2', { html: `${icon('settings')} Configurações` }),
    h('div', { class: 'sub', text: 'O jogo salva automaticamente a cada 15 segundos e ao fechar a página.' }),
    row('Notação numérica', notation),
    row('Efeitos visuais', quality),
    row('Valores flutuantes', floaters),
    row('Efeitos sonoros', sound),
    h('div', { class: 'group-title', text: 'Salvamento' }),
    area,
    h('div', { style: { display: 'flex', gap: '8px', marginTop: '8px', flexWrap: 'wrap' } },
      h('button', { class: 'btn sm', text: 'Exportar save', onclick: () => { ctx.save(); area.value = exportSave(ctx.g.state); area.select(); } }),
      h('button', { class: 'btn sm', text: 'Importar save', onclick: () => {
        try { importSave(area.value); onImport(area.value); close(); } catch { ctx.toast('Save inválido.', { tone: 'warn', icon: 'warn' }); }
      } }),
      h('span', { style: { flex: '1' } }),
      resetBtn,
    ),
    h('div', { class: 'modal-actions' }, h('button', { class: 'btn', text: 'Fechar', onclick: () => close() })),
  );
  const close = ctx.openModal(box);
}
