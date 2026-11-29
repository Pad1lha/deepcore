import { fmt, fmtMoney, fmtTime, fmtPct, fmtMeters, setNotation } from '../core/format';
import { ITEM } from '../data/items';
import { ACHIEVEMENTS } from '../data/achievements';
import type { OfflineResult } from '../systems/offline';
import { exportSave, importSave, wipeSave } from '../state/save';
import type { UICtx } from './context';
import { esc, h } from './dom';
import { icon } from './icons';
import { setSoundEnabled } from './sfx';

export function offlineReport(ctx: UICtx, r: OfflineResult) {
  const rep = r.report;
  const prods = Object.entries(rep.products).sort((a, b) => b[1].cmp(a[1])).slice(0, 6);
  const achNames = rep.achievements.map((id) => ACHIEVEMENTS.find((a) => a.id === id)?.name ?? id);
  const lost = r.away - r.covered;
  const box = h('section', { class: 'panel purple modal' },
    h('h2', { html: `${icon('chrono')} Relatório de retorno` }),
    h('div', { class: 'sub', text: 'Sua operação continuou trabalhando enquanto você esteve fora.' }),
    h('div', { class: 'report-grid', html: `
      <div class="big-stat"><div class="k">Tempo ausente</div><div class="v num">${fmtTime(r.away)}</div><div class="s">${lost > 1 ? `<span class="warn">${fmtTime(lost)} sem cobertura de Eco</span>` : 'totalmente coberto'}</div></div>
      <div class="big-stat"><div class="k">Produção simulada</div><div class="v num purple">${fmtTime(r.simulated)}</div><div class="s">eficiência ${fmtPct(r.simEff)}</div></div>
      <div class="big-stat"><div class="k">Dinheiro recebido</div><div class="v num cyan">${fmtMoney(rep.money)}</div><div class="s">saldo: ${fmtMoney(r.moneyAfter)}</div></div>
      <div class="big-stat"><div class="k">Minério extraído</div><div class="v num">${fmt(rep.ore)}</div><div class="s">${rep.rares} achados raros</div></div>
      <div class="big-stat"><div class="k">Profundidade</div><div class="v num">${fmtMeters(r.depthAfter)}</div><div class="s">${r.depthAfter > r.depthBefore + 0.5 ? `+${fmtMeters(r.depthAfter - r.depthBefore)}` : 'sem alteração'}</div></div>
      <div class="big-stat"><div class="k">Rubis</div><div class="v num ruby">+${rep.rubies}</div><div class="s">${rep.contracts} contratos concluídos</div></div>` }),
    prods.length ? h('div', { style: { marginTop: '12px' } },
      h('div', { class: 'group-title', text: 'Produtos processados' }),
      h('div', { html: prods.map(([id, v]) => `<div class="stat"><span class="k ore-chip"><i class="ore-dot" style="background:${ITEM[id].color};color:${ITEM[id].glow}"></i>${esc(ITEM[id].name)}</span><span class="v">${fmt(v)}</span></div>`).join('') }),
    ) : null,
    achNames.length ? h('div', { style: { marginTop: '12px' } }, h('div', { class: 'group-title', text: 'Conquistas' }), h('div', { class: 'muted', text: achNames.join(' · ') })) : null,
    r.chargeGain > 0 ? h('div', { class: 'muted', style: { marginTop: '10px', fontSize: '13px' }, text: `Persistência: +${fmtTime(r.chargeGain)} de Carga Cronal gerados offline.` }) : null,
    h('div', { class: 'modal-actions' }, h('button', { class: 'btn purple', text: 'Continuar operação', onclick: () => close() })),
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
