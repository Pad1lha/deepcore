/** Tiny DOM helpers: build once, update text/classes cheaply. */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Record<string, any> = {},
  ...children: (Node | string | null | undefined | false)[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'text') el.textContent = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else el.setAttribute(k, String(v));
  }
  for (const c of children) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(c));
  }
  return el;
}

/** Set text only if changed (avoids layout thrash). */
export function setText(el: Element | null | undefined, text: string) {
  if (el && el.textContent !== text) el.textContent = text;
}

export function setHTML(el: Element | null | undefined, html: string) {
  if (el && (el as any)._html !== html) { el.innerHTML = html; (el as any)._html = html; }
}

export function toggle(el: Element | null | undefined, cls: string, on: boolean) {
  if (el && el.classList.contains(cls) !== on) el.classList.toggle(cls, on);
}

export function setBar(bar: HTMLElement | null | undefined, frac: number) {
  if (!bar) return;
  const i = bar.firstElementChild as HTMLElement | null;
  if (!i) return;
  // scaleX is composited on the GPU: no layout work, so bars can update every frame
  const f = Math.max(0, Math.min(1, isFinite(frac) ? frac : 0));
  const t = `scaleX(${f.toFixed(4)})`;
  if (i.style.width !== '100%') i.style.width = '100%';
  if (i.style.transform !== t) i.style.transform = t;
}

export function bar(cls = ''): HTMLElement {
  return h('div', { class: `bar ${cls}` }, h('i'));
}

export function setDisabled(el: HTMLButtonElement | null | undefined, v: boolean) {
  if (el && el.disabled !== v) el.disabled = v;
}

export function esc(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}
