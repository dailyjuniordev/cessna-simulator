/** Pembantu DOM kecil. Semua teks dari data dimasukkan sebagai teks, bukan markup. */
/** @returns {any} */
export const $ = (selector, root = document) => root.querySelector(selector);

/** @param {string} tag @param {Record<string, any>} [props] @param {...(Node|string)} children @returns {any} */
export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else if (key in node && key !== 'role') node[key] = value;
    else node.setAttribute(key, value);
  }
  node.append(...children);
  return node;
}

/** Kelompok tombol pilihan tunggal. @returns {{node:HTMLElement, set:(value:any)=>void}} */
export function segments(options, onPick) {
  const buttons = options.map(([value, label]) => el('button', { type: 'button', textContent: label, 'aria-pressed': 'false', onclick: () => onPick(value) }));
  const node = el('div', { className: 'segments' }, ...buttons);
  return { node, set: (value) => options.forEach(([option], i) => buttons[i].setAttribute('aria-pressed', String(option === value))) };
}
