// Notas por tema (tarjetas de colores, por apartado) y esquemas visuales (mapa, bloques, hoja, tabla, foto)
import * as db from './db.js';
import { TEMAS, BLOQUES, corto } from './temas.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fFecha = (iso) => (iso ? new Date(iso.slice(0, 10) + 'T12:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }) : '');
const hoyISO = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
let ui = {};

export const TIPOS_NOTA = {
  entendido: { ic: '💡', nombre: 'Lo entendí así', color: '#1f9d6b' },
  ia: { ic: '🤖', nombre: 'Explicación de la IA', color: '#7a68f0' },
  video: { ic: '🎬', nombre: 'De un vídeo', color: '#e0564d' },
  ejemplo: { ic: '🧪', nombre: 'Ejemplo', color: '#2f7fd1' },
  ojo: { ic: '⚠️', nombre: 'Ojo en el examen', color: '#d98a12' },
  truco: { ic: '🧠', nombre: 'Truco para recordar', color: '#c04fd0' },
  duda: { ic: '❓', nombre: 'Duda pendiente', color: '#d64545' },
  general: { ic: '📌', nombre: 'General', color: '#7d7790' },
};
export const TIPOS_ESQ = {
  mapa: { ic: '🧠', nombre: 'Mapa / árbol' },
  hoja: { ic: '📄', nombre: 'Resumen de una hoja' },
  tabla: { ic: '📊', nombre: 'Tabla comparativa' },
  imagen: { ic: '🖼️', nombre: 'Foto o imagen' },
};
const PALETA = ['#5b4bd6', '#1f9d6b', '#e0564d', '#2f7fd1', '#d98a12', '#c04fd0', '#1a9a9a', '#8a6d3b'];
export const PAGINAS_ESQUEMA = 12; // a partir de aquí se sugiere hacer esquema

export const notasDe = (n) => db.todos('notas').filter((x) => +x.tema === +n);
export const esquemasDe = (n) => db.todos('esquemas').filter((x) => +x.tema === +n);

/* ===================== Texto con formato ligero =====================
   **negrita**  *cursiva*  ==resaltado==  `código`  [texto](url)
   # Título   - lista   1. lista   > cita   ``` bloque ``` */
export function mdInline(t) {
  return esc(t)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/==([^=]+)==/g, '<mark>$1</mark>')
    .replace(/(^|[\s(])\*([^*\s][^*]*?)\*(?=[\s).,;:!?]|$)/g, '$1<em>$2</em>')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
    .replace(/(^|\s)(https?:\/\/[^\s<]+)/g, '$1<a href="$2" target="_blank" rel="noopener">enlace ↗</a>')
    .replace(/(^|\s)(-&gt;|=&gt;)(\s)/g, '$1→$3');
}
export function md(src = '') {
  const lines = String(src).replace(/\r/g, '').split('\n');
  let out = '', list = null, para = [], code = null;
  const flushP = () => { if (para.length) { out += `<p>${para.map(mdInline).join('<br>')}</p>`; para = []; } };
  const closeList = () => { if (list) { out += `</${list}>`; list = null; } };
  for (const raw of lines) {
    if (code !== null) { if (/^```/.test(raw.trim())) { out += `<pre>${esc(code)}</pre>`; code = null; } else code += (code ? '\n' : '') + raw; continue; }
    const l = raw.trim(); let m;
    if (/^```/.test(l)) { flushP(); closeList(); code = ''; continue; }
    if (!l) { flushP(); closeList(); continue; }
    if ((m = l.match(/^(#{1,3})\s+(.*)/))) { flushP(); closeList(); const h = m[1].length + 2; out += `<h${h}>${mdInline(m[2])}</h${h}>`; continue; }
    const sub = /^\s{2,}/.test(raw) ? ' class="sub"' : '';
    if ((m = l.match(/^[-*•+]\s+(.*)/))) { flushP(); if (list !== 'ul') { closeList(); out += '<ul>'; list = 'ul'; } out += `<li${sub}>${mdInline(m[1])}</li>`; continue; }
    if ((m = l.match(/^\d+[.)]\s+(.*)/))) { flushP(); if (list !== 'ol') { closeList(); out += '<ol>'; list = 'ol'; } out += `<li${sub}>${mdInline(m[1])}</li>`; continue; }
    if ((m = l.match(/^>\s?(.*)/))) { flushP(); closeList(); out += `<blockquote>${mdInline(m[1])}</blockquote>`; continue; }
    closeList(); para.push(l);
  }
  if (code !== null) out += `<pre>${esc(code)}</pre>`;
  flushP(); closeList();
  return out;
}
const plano = (t) => String(t).replace(/\*\*|==|`|\*/g, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');

/* ===================== Esquemas ===================== */
// Una idea por línea; sangría (2 espacios o tabulador) = nivel. También vale "#", "##"… y viñetas "-".
export function parseEsquema(texto, titulo) {
  const root = { t: titulo || 'Esquema', hijos: [] };
  const pila = [{ nivel: -1, nodo: root }];
  let baseTitulo = 0;
  for (const raw of String(texto || '').replace(/\t/g, '  ').replace(/\r/g, '').split('\n')) {
    if (!raw.trim()) continue;
    const sang = raw.match(/^ */)[0].length;
    let t = raw.trim(), nivel;
    const h = t.match(/^(#{1,4})\s+/);
    if (h) { nivel = h[1].length - 1; baseTitulo = nivel + 1; t = t.slice(h[0].length); }
    else nivel = baseTitulo + Math.floor(sang / 2);
    t = t.replace(/^([-*•+]|\d+[.)])\s+/, '');
    while (pila[pila.length - 1].nivel >= nivel) pila.pop();
    const nodo = { t, hijos: [] };
    pila[pila.length - 1].nodo.hijos.push(nodo);
    pila.push({ nivel, nodo });
  }
  return root.hijos.length === 1 ? root.hijos[0] : root;
}

const listaNodos = (ns) => `<ul>${ns.map((n) => `<li>${mdInline(n.t)}${n.hijos.length ? listaNodos(n.hijos) : ''}</li>`).join('')}</ul>`;
export function bloquesHTML(raiz) {
  return `<div class="esq-raiz">${mdInline(raiz.t)}</div>
  <div class="esq-ramas">${raiz.hijos.map((h, i) => `<section class="esq-rama" style="--c:${PALETA[i % PALETA.length]}">
    <h4><span class="esq-num">${i + 1}</span>${mdInline(h.t)}</h4>${h.hijos.length ? listaNodos(h.hijos) : ''}</section>`).join('')}</div>`;
}

export function mapaSVG(raiz) {
  const ANCHO = [150, 150, 140, 130, 120], LH = 15, GAP = 8, COLX = 34, CH = 6.3;
  const xDe = (d) => { let x = 0; for (let i = 0; i < d; i++) x += ANCHO[Math.min(i, 4)] + COLX; return x; };
  const partir = (t, w) => {
    const max = Math.max(8, Math.floor(w / CH)), out = []; let cur = '';
    for (const p of plano(t).split(/\s+/)) {
      if ((cur + ' ' + p).trim().length > max && cur) { out.push(cur); cur = p; } else cur = (cur + ' ' + p).trim();
      while (cur.length > max) { out.push(cur.slice(0, max - 1) + '-'); cur = cur.slice(max - 1); }
    }
    if (cur) out.push(cur);
    return out.slice(0, 6);
  };
  let y = 0, maxD = 0;
  const fondo = {}, nodos = [], aristas = [];
  function lay(n, d, color) {
    maxD = Math.max(maxD, d);
    const w = ANCHO[Math.min(d, 4)], lines = partir(n.t, w - 16), h = lines.length * LH + 12;
    const nodo = { d, w, h, lines, color, x: xDe(d) };
    if (!n.hijos.length) { nodo.y = Math.max(y, fondo[d] ?? 0); }
    else {
      const hs = n.hijos.map((c, i) => lay(c, d + 1, d === 0 ? PALETA[i % PALETA.length] : color));
      const a = hs[0].y, b = hs[hs.length - 1].y + hs[hs.length - 1].h;
      nodo.y = Math.max((a + b) / 2 - h / 2, fondo[d] ?? 0);
      hs.forEach((c) => aristas.push([nodo, c]));
    }
    fondo[d] = nodo.y + h + GAP;
    y = Math.max(y, nodo.y + h + GAP);
    nodos.push(nodo);
    return nodo;
  }
  lay(raiz, 0, 'var(--acc)');
  const W = xDe(maxD) + ANCHO[Math.min(maxD, 4)] + 4, H = Math.max(y, 40);
  const ar = aristas.map(([p, c]) => {
    const x1 = p.x + p.w, y1 = p.y + p.h / 2, x2 = c.x, y2 = c.y + c.h / 2, mx = (x1 + x2) / 2;
    return `<path d="M${x1} ${y1} C${mx} ${y1} ${mx} ${y2} ${x2} ${y2}" fill="none" stroke="${c.color}" stroke-width="${Math.max(1.2, 3 - c.d * 0.6)}" stroke-opacity=".75"/>`;
  }).join('');
  const nd = nodos.map((n) => {
    const fuerte = n.d <= 1;
    const fill = fuerte ? n.color : `color-mix(in srgb, ${n.color} 14%, var(--bg2))`;
    const txt = fuerte ? '#fff' : 'var(--tx)';
    return `<g><rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="9" style="fill:${fill};stroke:${n.color};stroke-width:${fuerte ? 0 : 1.2}"/>
      <text x="${n.x + 8}" y="${n.y + 6 + LH - 3}" style="fill:${txt};font-size:12px;font-weight:${n.d <= 1 ? 700 : 500}">${n.lines.map((l, i) => `<tspan x="${n.x + 8}" dy="${i ? LH : 0}">${esc(l)}</tspan>`).join('')}</text></g>`;
  }).join('');
  return `<svg class="mapa-svg" data-w="${W}" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">${ar}${nd}</svg>`;
}

export function tablaHTML(texto) {
  const filas = String(texto || '').split('\n').map((l) => l.trim()).filter((l) => l && !/^\|?\s*:?-{2,}/.test(l))
    .map((l) => l.replace(/^\||\|$/g, '').split('|').map((c) => c.trim()));
  if (!filas.length) return '<p class="tiny">Escribe filas separando columnas con |</p>';
  const [cab, ...resto] = filas;
  return `<div class="tabla-wrap"><table class="esq-tabla"><thead><tr>${cab.map((c) => `<th>${mdInline(c)}</th>`).join('')}</tr></thead>
    <tbody>${resto.map((f) => `<tr>${f.map((c, i) => `<${i ? 'td' : 'th'}>${mdInline(c)}</${i ? 'td' : 'th'}>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}

const zoomBar = `<div class="zoom-bar"><button type="button" data-a="zoomMapa" data-z="-0.2">−</button><button type="button" data-a="zoomMapa" data-z="0">Ajustar</button><button type="button" data-a="zoomMapa" data-z="0.2">+</button></div>`;
const vistaMapa = () => { try { return localStorage.getItem('opostic:vistaMapa') || 'bloques'; } catch { return 'bloques'; } };

export function cuerpoEsquema(e, grande = false) {
  if (e.tipo === 'imagen') {
    const src = e.imagen_data ? `src="${e.imagen_data}"` : `data-img-path="${esc(e.imagen_path || '')}"`;
    return `<img class="esq-img" ${src} alt="${esc(e.titulo)}" loading="lazy">${e.texto ? `<div class="md" style="margin-top:8px">${md(e.texto)}</div>` : ''}`;
  }
  if (e.tipo === 'hoja') return `<div class="hoja-papel ${grande ? 'grande' : ''}"><div class="md">${md(e.texto)}</div></div>`;
  if (e.tipo === 'tabla') return tablaHTML(e.texto);
  const raiz = parseEsquema(e.texto, e.titulo);
  return `<div class="esq-v esq-bloques">${bloquesHTML(raiz)}</div><div class="esq-v esq-mapa">${zoomBar}<div class="mapa-scroll">${mapaSVG(raiz)}</div><div class="tiny">Desliza para ver todo · ⤢ pantalla completa</div></div>`;
}

function tarjetaEsquema(e) {
  const t = TIPOS_ESQ[e.tipo] || TIPOS_ESQ.mapa;
  return `<div class="card esq-card ${e.tipo === 'mapa' ? 'ver-' + vistaMapa() : ''}" data-esq="${e.id}">
    <div class="row between" style="margin-bottom:10px"><div class="row grow" style="min-width:0"><span class="esq-ic">${t.ic}</span><div class="grow" style="min-width:0"><h3 class="ellipsis">${esc(e.titulo || t.nombre)}</h3><div class="tiny">${t.nombre} · ${fFecha(e.fecha)}</div></div></div>
    <div class="row" style="gap:2px;flex:none"><button class="btn sm ghost" data-a="esqGrande" data-id="${e.id}" title="Pantalla completa">⤢</button><button class="btn sm ghost" data-a="hojaEsquema" data-id="${e.id}" title="Editar">✏️</button></div></div>
    ${e.tipo === 'mapa' ? `<div class="seg mini" style="margin-bottom:10px"><button data-a="vistaEsq" data-v="bloques" class="${vistaMapa() === 'bloques' ? 'on' : ''}">▤ Bloques</button><button data-a="vistaEsq" data-v="mapa" class="${vistaMapa() === 'mapa' ? 'on' : ''}">⟜ Mapa mental</button></div>` : ''}
    ${cuerpoEsquema(e)}
  </div>`;
}

/* ===================== Tarjetas de notas ===================== */
export function tarjetaNota(x, conTema = false) {
  const t = TIPOS_NOTA[x.tipo] || TIPOS_NOTA.general;
  const largo = (x.texto || '').length > 420 || (x.texto || '').split('\n').length > 10;
  return `<article class="nota ${largo ? 'clamp' : ''} ${x.tipo === 'duda' && x.resuelta ? 'resuelta' : ''}" style="--c:${t.color}">
    <header class="row between"><span class="nota-tipo">${t.ic} ${t.nombre}</span>
      <span class="row" style="gap:2px">${x.fijada ? '<span title="Fijada">📌</span>' : ''}${x.tipo === 'duda' ? `<button class="btn sm ghost" data-a="dudaResuelta" data-id="${x.id}" title="Marcar resuelta">${x.resuelta ? '✅' : '◻️'}</button>` : ''}<button class="btn sm ghost" data-a="hojaNota" data-id="${x.id}">✏️</button></span></header>
    ${x.titulo ? `<h3 class="nota-tit">${mdInline(x.titulo)}</h3>` : ''}
    <div class="md nota-txt">${md(x.texto)}</div>
    ${largo ? '<button class="ver-mas" data-a="verMas">Ver todo ⌄</button>' : ''}
    <footer class="tiny row wrap">${conTema ? `<a class="badge acc" href="#tema/${x.tema}?s=notas">T${x.tema}</a>` : ''}${x.apartado && conTema ? `<span>§ ${esc(x.apartado)}</span>` : ''}${x.pagina ? `<span>pág. ${esc(x.pagina)}</span>` : ''}${x.fuente ? `<a href="${esc(x.fuente)}" target="_blank" rel="noopener">${x.tipo === 'video' ? '▶ ver vídeo' : '↗ fuente'}</a>` : ''}<span class="grow"></span><span>${fFecha(x.fecha)}</span></footer>
  </article>`;
}

const ordApartado = (a, b) => a.localeCompare(b, 'es', { numeric: true });
export function tabNotas(n, q = {}) {
  const todas = notasDe(n), filtro = q.f || 'todas', agrupar = q.g || 'apartado';
  const lista = todas.filter((x) => filtro === 'todas' || (filtro === 'fijadas' ? x.fijada : x.tipo === filtro))
    .sort((a, b) => (b.fijada ? 1 : 0) - (a.fijada ? 1 : 0) || (a.fecha || '').localeCompare(b.fecha || ''));
  const usados = [...new Set(todas.map((x) => x.tipo))];
  const chips = [['todas', 'Todas'], ['fijadas', '📌 Fijadas'], ...Object.entries(TIPOS_NOTA).filter(([k]) => usados.includes(k)).map(([k, t]) => [k, t.ic + ' ' + t.nombre])];
  const href = (f, g) => `#tema/${n}?s=notas&f=${f}&g=${g}`;
  let cuerpo = '';
  if (!todas.length) {
    cuerpo = `<div class="card empty"><span class="ic">✍️</span><b>Tus notas de este tema</b><p class="small">Lo que no entendiste del PDF y cómo lo resolviste, lo que te explicó la IA, lo que aprendiste en un vídeo, trampas de examen… Cuando vuelvas a repasar, estará aquí.</p>
      <button class="btn pri" data-a="hojaNota" data-t="${n}">+ Primera nota</button></div>`;
  } else if (agrupar === 'apartado') {
    const grupos = {};
    lista.forEach((x) => { const k = (x.apartado || '').trim() || '—'; (grupos[k] = grupos[k] || []).push(x); });
    const claves = Object.keys(grupos).sort((a, b) => (a === '—' ? -1 : b === '—' ? 1 : ordApartado(a, b)));
    cuerpo = claves.map((k) => `<div class="apartado"><div class="apartado-tit">${k === '—' ? 'General del tema' : '§ ' + esc(k)}<span>${grupos[k].length}</span></div>${grupos[k].map((x) => tarjetaNota(x)).join('')}</div>`).join('');
  } else {
    const grupos = {};
    lista.forEach((x) => (grupos[x.tipo] = grupos[x.tipo] || []).push(x));
    cuerpo = Object.keys(TIPOS_NOTA).filter((k) => grupos[k]).map((k) => `<div class="apartado"><div class="apartado-tit">${TIPOS_NOTA[k].ic} ${TIPOS_NOTA[k].nombre}<span>${grupos[k].length}</span></div>${grupos[k].map((x) => tarjetaNota(x)).join('')}</div>`).join('');
  }
  return `${todas.length ? `<div class="row between" style="margin-bottom:8px"><div class="seg mini" style="width:auto"><button data-a="ir" data-href="${href(filtro, 'apartado')}" class="${agrupar === 'apartado' ? 'on' : ''}">Por apartado</button><button data-a="ir" data-href="${href(filtro, 'tipo')}" class="${agrupar === 'tipo' ? 'on' : ''}">Por tipo</button></div>
    <button class="btn pri sm" data-a="hojaNota" data-t="${n}">+ Nota</button></div>
    <div class="chips" style="margin-bottom:10px">${chips.map(([k, t]) => `<button class="chip ${filtro === k ? 'on' : ''}" data-a="ir" data-href="${href(k, agrupar)}">${t}</button>`).join('')}</div>` : ''}
    ${cuerpo}`;
}

export function tabEsquemas(n, paginas) {
  const lista = esquemasDe(n).sort((a, b) => (a.orden ?? 0) - (b.orden ?? 0) || (a.fecha || '').localeCompare(b.fecha || ''));
  const largo = +paginas >= PAGINAS_ESQUEMA;
  return `<div class="row between" style="margin-bottom:10px"><span class="tiny">${paginas ? `${paginas} páginas · ${largo ? 'tema largo: un esquema te ahorra releerlo entero' : 'tema corto: con las notas puede bastar'}` : 'Apunta las páginas del PDF en Resumen'}</span><button class="btn pri sm" data-a="hojaEsquema" data-t="${n}">+ Esquema</button></div>
  ${lista.length ? lista.map(tarjetaEsquema).join('') : `<div class="card empty"><span class="ic">🗺️</span><b>Esquemas visuales</b><p class="small">Escribe el índice del tema con sangrías y se convierte en un mapa o en bloques de colores. También puedes hacer un resumen de una hoja, una tabla comparativa o subir la foto de un esquema hecho a mano.</p>
    <button class="btn pri" data-a="hojaEsquema" data-t="${n}">+ Primer esquema</button></div>`}`;
}

/* ===================== Vistas globales ===================== */
function vistaNotas(args, q) {
  const f = q.f || 'todas', b = (q.q || '').toLowerCase();
  let lista = db.todos('notas');
  if (f === 'fijadas') lista = lista.filter((x) => x.fijada);
  else if (f === 'dudas') lista = lista.filter((x) => x.tipo === 'duda' && !x.resuelta);
  else if (f !== 'todas') lista = lista.filter((x) => x.tipo === f);
  if (b) lista = lista.filter((x) => [x.titulo, x.texto, x.apartado].join(' ').toLowerCase().includes(b));
  lista.sort((a, c) => (c.fecha || '').localeCompare(a.fecha || ''));
  const dudas = db.todos('notas').filter((x) => x.tipo === 'duda' && !x.resuelta).length;
  const chips = [['todas', 'Todas'], ['fijadas', '📌 Fijadas'], ['dudas', `❓ Dudas abiertas (${dudas})`], ...Object.entries(TIPOS_NOTA).filter(([k]) => k !== 'duda').map(([k, t]) => [k, t.ic + ' ' + t.nombre])];
  return `${ui.top('Mis notas', true, '<button class="btn pri sm" data-a="hojaNota">+ Nota</button>')}
  <input type="text" placeholder="Buscar en todas tus notas…" data-buscar-notas value="${esc(q.q || '')}" style="margin-bottom:10px">
  <div class="chips" style="margin-bottom:12px">${chips.map(([k, t]) => `<button class="chip ${f === k ? 'on' : ''}" data-a="ir" data-href="#notas?f=${k}${q.q ? '&q=' + encodeURIComponent(q.q) : ''}">${t}</button>`).join('')}</div>
  ${lista.length ? lista.slice(0, 120).map((x) => tarjetaNota(x, true)).join('') : ui.vacio('✍️', b ? 'Nada con esa búsqueda' : 'Aún no hay notas. Añádelas desde cada tema (pestaña Notas).')}`;
}

function vistaEsquemas() {
  const todos = db.todos('esquemas'), estados = {};
  db.todos('estados').forEach((e) => (estados[e.tema] = e));
  const conEsq = new Set(todos.map((e) => +e.tema));
  const sinEsq = Object.values(estados).filter((e) => +e.paginas >= PAGINAS_ESQUEMA && !conEsq.has(+e.tema)).sort((a, b) => b.paginas - a.paginas);
  return `${ui.top('Esquemas')}
  ${sinEsq.length ? `<div class="card soft"><h3>Temas largos sin esquema</h3><div class="row wrap" style="margin-top:8px">${sinEsq.map((e) => `<a class="badge warn" href="#tema/${e.tema}?s=esquemas">T${e.tema} · ${e.paginas} pág.</a>`).join('')}</div></div>` : ''}
  ${BLOQUES.map((b) => {
    const del = todos.filter((e) => e.tema >= b.desde && e.tema <= b.hasta).sort((x, y) => x.tema - y.tema);
    if (!del.length) return '';
    return `<div class="card"><h3 style="margin-bottom:6px">${b.id} · ${b.nombre}</h3><ul class="list">${del.map((e) => `<li><span class="esq-ic">${(TIPOS_ESQ[e.tipo] || TIPOS_ESQ.mapa).ic}</span><a class="grow small" href="#tema/${e.tema}?s=esquemas"><b>${esc(e.titulo || TIPOS_ESQ[e.tipo].nombre)}</b><div class="tiny">Tema ${e.tema} · ${esc(corto(e.tema))}</div></a><button class="btn sm ghost" data-a="esqGrande" data-id="${e.id}">⤢</button></li>`).join('')}</ul></div>`;
  }).join('') || ui.vacio('🗺️', 'Aún no hay esquemas. Créalos desde cada tema, en la pestaña Esquemas.')}`;
}

/* ===================== Formularios ===================== */
const promptIA = {
  nota: (n) => `Estoy preparando la oposición al Cuerpo Superior de Sistemas y Tecnologías de la Información del Estado (TIC A1). Tema ${n}: ${TEMAS[n] || ''}\n\nNo entiendo esto del temario:\n«PEGA AQUÍ EL PÁRRAFO»\n\nExplícamelo con palabras sencillas y dame 2 ejemplos concretos (si puede ser, de la Administración pública). Máximo 150 palabras. Formato: **negrita** para lo clave, listas con "- " y ==resaltado== para lo que más pueda caer en el examen.`,
  mapa: (n) => `Hazme un esquema jerárquico del tema ${n} de la oposición TIC A1 (${TEMAS[n] || ''}) a partir del texto que te paso.\n\nUsa SOLO este formato, sin nada más:\n- Una idea por línea, frases muy cortas (máx. 8 palabras).\n- Sangría de 2 espacios por cada nivel. Máximo 4 niveles.\n- La primera línea, sin sangría, es el título central.\n- Puedes usar **negrita** para conceptos clave.\n\nTexto:\n«PEGA AQUÍ EL CONTENIDO DEL PDF»`,
  hoja: (n) => `Resume en UNA hoja el tema ${n} de la oposición TIC A1 (${TEMAS[n] || ''}) a partir del texto que te paso. Lo importante para un examen tipo test: definiciones, cifras, plazos, normas y listas que suelen preguntar.\n\nFormato: títulos con "# ", listas con "- ", **negrita** para lo clave y ==resaltado== para lo que más cae. Máximo 350 palabras.\n\nTexto:\n«PEGA AQUÍ EL CONTENIDO DEL PDF»`,
  tabla: (n) => `Hazme una tabla comparativa sobre «QUÉ QUIERES COMPARAR» del tema ${n} de la oposición TIC A1.\n\nFormato: una fila por línea, columnas separadas por " | ". La primera fila son los encabezados y la primera columna el nombre de cada elemento. Celdas muy cortas. Sin nada más.`,
};
const AYUDA_ESQ = {
  mapa: 'Una idea por línea. Sangría de 2 espacios = un nivel más. La primera línea es la idea central.',
  hoja: 'Resumen de una hoja: # títulos, - viñetas, **negrita**, ==resaltado==.',
  tabla: 'Una fila por línea, columnas separadas por |. La primera fila son los encabezados.',
  imagen: 'Sube la foto de un esquema hecho a mano o una captura. Puedes añadir un comentario debajo.',
};
const EJEMPLO_ESQ = {
  mapa: 'ENS (RD 311/2022)\n  Principios básicos\n    Seguridad integral\n    Gestión de riesgos\n    Mejora continua\n  Categorías\n    Básica · Media · Alta\n  Medidas\n    Marco organizativo\n    Marco operacional\n    Medidas de protección',
  hoja: '# Idea clave\n- Definición en una línea\n- **Norma**: RD 311/2022\n\n# Lo que más cae\n- ==Plazos y cifras==\n- Órganos y competencias',
  tabla: 'Modelo | Qué es | Ejemplo\nIaaS | Infraestructura | Máquinas virtuales\nPaaS | Plataforma | App Engine\nSaaS | Software | Correo web',
  imagen: '',
};
const barraMD = `<div class="md-barra">${[['**', '**', 'B', 'Negrita'], ['==', '==', '🖍', 'Resaltar'], ['*', '*', '<i>i</i>', 'Cursiva'], ['- ', '', '•', 'Lista', 1], ['1. ', '', '1.', 'Lista numerada', 1], ['# ', '', 'H', 'Título', 1], ['> ', '', '❝', 'Cita', 1], ['→ ', '', '→', 'Flecha']]
  .map(([pre, post, txt, tit, linea]) => `<button type="button" data-a="mdIns" data-pre="${esc(pre)}" data-post="${esc(post)}" ${linea ? 'data-linea="1"' : ''} title="${tit}">${txt}</button>`).join('')}</div>`;

function hojaNota(el) {
  const x = el.dataset.id ? db.uno('notas', el.dataset.id) : { tema: el.dataset.t ? +el.dataset.t : null, tipo: 'entendido' };
  const n = x.tema;
  const apartados = n ? [...new Set(notasDe(n).map((y) => y.apartado).filter(Boolean))] : [];
  ui.abrirHoja(`<h2>${x.id ? 'Editar nota' : 'Nueva nota'}${n ? ` · tema ${n}` : ''}</h2>
  <form data-form="nota" ${x.id ? `data-id="${x.id}"` : ''}>
    <input type="hidden" name="tipo" value="${x.tipo || 'entendido'}">
    <div class="tipos-nota">${Object.entries(TIPOS_NOTA).map(([k, t]) => `<button type="button" class="${(x.tipo || 'entendido') === k ? 'on' : ''}" style="--c:${t.color}" data-a="tipoNota" data-v="${k}"><span>${t.ic}</span>${t.nombre}</button>`).join('')}</div>
    <div class="grid2">${n ? `<input type="hidden" name="tema" value="${n}">` : '<label class="f"><span>Tema</span><input type="number" name="tema" min="1" max="133" required></label>'}
      <label class="f" ${n ? 'style="grid-column:1/-1"' : ''}><span>Apartado (opcional)</span><input type="text" name="apartado" list="apartados" value="${esc(x.apartado)}" placeholder="p. ej. 3.2 Categorías del sistema"></label></div>
    <datalist id="apartados">${apartados.map((a) => `<option value="${esc(a)}">`).join('')}</datalist>
    <label class="f"><span>Título</span><input type="text" name="titulo" value="${esc(x.titulo)}" placeholder="¿Qué es un decreto legislativo?"></label>
    <label class="f"><span>Nota</span>${barraMD}<textarea name="texto" rows="7" placeholder="Escribe con tus palabras. Puedes pegar lo que te explique la IA.">${esc(x.texto)}</textarea></label>
    <div class="md-prev" id="mdPrev"></div>
    <button type="button" class="btn sm ghost" data-a="copiarPrompt" data-p="nota" data-t="${n || ''}" style="margin:-2px 0 8px">📋 Copiar prompt para pedir ejemplos a la IA</button>
    <div class="grid2"><label class="f"><span>Enlace (vídeo, web…)</span><input type="url" name="fuente" value="${esc(x.fuente)}" placeholder="https://"></label><label class="f"><span>Página del PDF</span><input type="text" name="pagina" value="${esc(x.pagina)}" inputmode="numeric"></label></div>
    <label class="row small" style="margin-bottom:10px"><input type="checkbox" name="fijada" ${x.fijada ? 'checked' : ''}> 📌 Fijar arriba (para verla siempre al repasar)</label>
    <div class="row">${x.id ? `<button type="button" class="btn bad" data-a="borrarNota" data-id="${x.id}">🗑</button>` : ''}<button class="btn pri grow">Guardar nota</button></div>
  </form>`);
  previewNota();
}

function hojaEsquema(el) {
  const e = el.dataset.id ? db.uno('esquemas', el.dataset.id) : { tema: +el.dataset.t, tipo: 'mapa' };
  const tipo = e.tipo || 'mapa';
  ui.abrirHoja(`<h2>${e.id ? 'Editar esquema' : 'Nuevo esquema'} · tema ${e.tema}</h2>
  <form data-form="esquema" ${e.id ? `data-id="${e.id}"` : ''} data-t="${e.tema}" data-tipo="${tipo}">
    <input type="hidden" name="tipo" value="${tipo}">
    <div class="seg" style="margin-bottom:10px">${Object.entries(TIPOS_ESQ).map(([k, t]) => `<button type="button" class="${tipo === k ? 'on' : ''}" data-a="tipoEsq" data-v="${k}">${t.ic}<br><span class="tiny">${t.nombre.split(' ')[0]}</span></button>`).join('')}</div>
    <label class="f"><span>Título</span><input type="text" name="titulo" value="${esc(e.titulo)}" placeholder="Esquema general del tema"></label>
    <p class="tiny" data-ayuda>${AYUDA_ESQ[tipo]}</p>
    <div data-solo="imagen"><label class="btn block" style="margin-bottom:8px">📷 Elegir foto<input type="file" name="foto" accept="image/*" hidden data-foto></label><div data-foto-prev>${e.tipo === 'imagen' && e.id ? cuerpoEsquema({ ...e, texto: '' }) : ''}</div></div>
    <label class="f"><span data-etq>${tipo === 'imagen' ? 'Comentario (opcional)' : 'Contenido'}</span><div data-ocultar="imagen">${barraMD}</div><textarea name="texto" rows="10" class="${tipo === 'mapa' || tipo === 'tabla' ? 'mono-ta' : ''}" placeholder="${esc(EJEMPLO_ESQ[tipo])}">${esc(e.texto)}</textarea></label>
    <div class="row" data-ocultar="imagen" style="margin:-4px 0 8px"><button type="button" class="btn sm ghost" data-a="copiarPrompt" data-p="${tipo}" data-t="${e.tema}">📋 Copiar prompt para la IA</button><button type="button" class="btn sm ghost" data-a="ejemploEsq">Ver ejemplo</button></div>
    <div class="tiny">Vista previa</div><div class="esq-prev" id="esqPrev"></div>
    <div class="row" style="margin-top:10px">${e.id ? `<button type="button" class="btn bad" data-a="borrarEsquema" data-id="${e.id}">🗑</button>` : ''}<button class="btn pri grow">Guardar esquema</button></div>
  </form>`);
  ajustarFormEsq();
}

function ajustarFormEsq() {
  const f = document.querySelector('form[data-form=esquema]'); if (!f) return;
  const tipo = f.tipo.value;
  f.querySelectorAll('[data-solo]').forEach((x) => (x.style.display = x.dataset.solo === tipo ? '' : 'none'));
  f.querySelectorAll('[data-ocultar]').forEach((x) => (x.style.display = x.dataset.ocultar === tipo ? 'none' : ''));
  f.querySelector('[data-ayuda]').textContent = AYUDA_ESQ[tipo];
  f.querySelector('[data-etq]').textContent = tipo === 'imagen' ? 'Comentario (opcional)' : 'Contenido';
  f.texto.placeholder = EJEMPLO_ESQ[tipo];
  f.texto.classList.toggle('mono-ta', tipo === 'mapa' || tipo === 'tabla');
  f.querySelector('[data-p]') && (f.querySelector('[data-p]').dataset.p = tipo);
  previewEsq();
}
function previewEsq() {
  const f = document.querySelector('form[data-form=esquema]'), p = document.getElementById('esqPrev'); if (!f || !p) return;
  const tipo = f.tipo.value, texto = f.texto.value;
  if (tipo === 'imagen') { p.innerHTML = texto ? `<div class="md">${md(texto)}</div>` : '<span class="tiny">—</span>'; return; }
  if (!texto.trim()) { p.innerHTML = '<span class="tiny">Escribe y aquí lo verás</span>'; return; }
  p.innerHTML = tipo === 'mapa' ? bloquesHTML(parseEsquema(texto, f.titulo.value)) : tipo === 'tabla' ? tablaHTML(texto) : `<div class="hoja-papel"><div class="md">${md(texto)}</div></div>`;
}
function previewNota() {
  const f = document.querySelector('form[data-form=nota]'), p = document.getElementById('mdPrev'); if (!f || !p) return;
  const c = (TIPOS_NOTA[f.tipo.value] || TIPOS_NOTA.general).color;
  p.style.setProperty('--c', c);
  p.innerHTML = f.texto.value.trim() ? `<div class="tiny" style="margin-bottom:4px">Así se verá:</div><div class="md">${md(f.texto.value)}</div>` : '';
}

async function comprimir(file, max = 1600, q = 0.82) {
  let img;
  try { img = await createImageBitmap(file); } catch {
    img = await new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = URL.createObjectURL(file); });
  }
  const s = Math.min(1, max / Math.max(img.width, img.height));
  const c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return new Promise((ok) => c.toBlob(ok, 'image/jpeg', q));
}
const blobADataURL = (b) => new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(b); });

// Rellena las imágenes guardadas en Supabase Storage (URLs firmadas)
export function hidratar(root = document) {
  root.querySelectorAll('img[data-img-path]').forEach(async (img) => {
    const p = img.dataset.imgPath; if (!p || img.src) return;
    try { img.src = await db.urlImagen(p); } catch { img.alt = '📷 La imagen se verá cuando haya conexión'; img.classList.add('sin-red'); }
  });
}

/* ===================== Registro en la app ===================== */
export function registrar({ vistas, acciones, formularios, ui: u }) {
  ui = u;
  vistas.notas = vistaNotas;
  vistas.esquemas = vistaEsquemas;
  Object.assign(acciones, {
    ir: (el) => location.replace(el.dataset.href),
    hojaNota, hojaEsquema,
    tipoNota: (el) => { const f = el.closest('form'); f.tipo.value = el.dataset.v; f.querySelectorAll('.tipos-nota button').forEach((b) => b.classList.toggle('on', b === el)); previewNota(); },
    tipoEsq: (el) => { const f = el.closest('form'); f.tipo.value = el.dataset.v; f.querySelectorAll('[data-a=tipoEsq]').forEach((b) => b.classList.toggle('on', b === el)); ajustarFormEsq(); },
    ejemploEsq: (el) => { const f = el.closest('form'); if (!f.texto.value.trim() || confirm('¿Sustituir lo escrito por el ejemplo?')) { f.texto.value = EJEMPLO_ESQ[f.tipo.value]; previewEsq(); } },
    mdIns: (el) => {
      const ta = el.closest('form').querySelector('textarea[name=texto]'), { selectionStart: a, selectionEnd: b, value: v } = ta;
      const pre = el.dataset.pre, post = el.dataset.post;
      if (el.dataset.linea) { const ini = v.lastIndexOf('\n', a - 1) + 1; ta.value = v.slice(0, ini) + pre + v.slice(ini); ta.selectionStart = ta.selectionEnd = b + pre.length; }
      else { const sel = v.slice(a, b) || (post ? 'texto' : ''); ta.value = v.slice(0, a) + pre + sel + post + v.slice(b); ta.selectionStart = a + pre.length; ta.selectionEnd = a + pre.length + sel.length; }
      ta.focus(); ta.dispatchEvent(new Event('input', { bubbles: true }));
    },
    copiarPrompt: (el) => { const n = +el.dataset.t || 0; navigator.clipboard?.writeText(promptIA[el.dataset.p](n)).then(() => ui.toast('📋 Prompt copiado. Pégalo en la IA y trae aquí la respuesta.'), () => ui.toast('No se pudo copiar')); },
    verMas: (el) => { const a = el.closest('.nota'); a.classList.toggle('abierta'); el.textContent = a.classList.contains('abierta') ? 'Ver menos ⌃' : 'Ver todo ⌄'; },
    dudaResuelta: (el) => { const x = db.uno('notas', el.dataset.id); db.guardar('notas', { ...x, resuelta: !x.resuelta }); ui.toast(x.resuelta ? 'Duda reabierta' : '✅ ¡Duda resuelta!'); },
    borrarNota: (el) => { if (confirm('¿Borrar esta nota?')) { db.borrar('notas', el.dataset.id); ui.cerrarHoja(); } },
    borrarEsquema: (el) => { if (!confirm('¿Borrar este esquema?')) return; const e = db.uno('esquemas', el.dataset.id); if (e.imagen_path) db.borrarImagen(e.imagen_path); db.borrar('esquemas', el.dataset.id); ui.cerrarHoja(); },
    vistaEsq: (el) => { try { localStorage.setItem('opostic:vistaMapa', el.dataset.v); } catch { /* */ } document.querySelectorAll('.esq-card').forEach((c) => { if (c.className.includes('ver-')) { c.classList.remove('ver-bloques', 'ver-mapa'); c.classList.add('ver-' + el.dataset.v); c.querySelectorAll('[data-a=vistaEsq]').forEach((b) => b.classList.toggle('on', b.dataset.v === el.dataset.v)); } }); },
    esqGrande: (el) => {
      const e = db.uno('esquemas', el.dataset.id); if (!e) return;
      const raiz = e.tipo === 'mapa' ? parseEsquema(e.texto, e.titulo) : null;
      ui.abrirHoja(`<div class="row between" style="margin-bottom:10px"><div><h2>${esc(e.titulo || TIPOS_ESQ[e.tipo].nombre)}</h2><div class="tiny">Tema ${e.tema} · ${esc(corto(e.tema))}</div></div><div class="row" style="gap:4px">${e.tipo === 'hoja' || e.tipo === 'tabla' ? '<button class="btn sm" data-a="imprimir">🖨️</button>' : ''}<button class="btn sm" data-a="cerrar">✕</button></div></div>
        <div class="imprimible">${raiz ? `${zoomBar}<div class="mapa-scroll grande">${mapaSVG(raiz)}</div><div class="sep"></div>${bloquesHTML(raiz)}` : cuerpoEsquema(e, true)}</div>
        <a class="btn block ghost" style="margin-top:10px" href="#tema/${e.tema}?s=esquemas">Ir al tema</a>`);
    },
    zoomMapa: (el) => {
      const cont = el.closest('.esq-mapa, .sheet').querySelector('.mapa-scroll'), svg = cont.querySelector('svg');
      const base = +svg.dataset.w, ajuste = (cont.clientWidth - 22) / base;
      let z = +el.dataset.z === 0 ? ajuste : Math.min(2, Math.max(0.3, (+svg.dataset.z || 1) + +el.dataset.z));
      svg.dataset.z = z; svg.style.width = base * z + 'px'; svg.style.height = 'auto';
    },
    imprimir: () => { document.body.classList.add('modo-print'); setTimeout(() => { window.print(); setTimeout(() => document.body.classList.remove('modo-print'), 500); }, 50); },
  });
  Object.assign(formularios, {
    nota: (f) => {
      const v = Object.fromEntries(new FormData(f).entries());
      if (!v.texto.trim() && !v.titulo.trim()) return ui.toast('Escribe algo en la nota');
      const prev = f.dataset.id ? db.uno('notas', f.dataset.id) : {};
      db.guardar('notas', { ...prev, ...(f.dataset.id ? { id: f.dataset.id } : { fecha: hoyISO() }), tema: +v.tema, tipo: v.tipo, apartado: v.apartado.trim(), titulo: v.titulo.trim(), texto: v.texto, fuente: v.fuente.trim(), pagina: v.pagina.trim(), fijada: !!v.fijada, editada: hoyISO() });
      ui.cerrarHoja(); ui.toast(f.dataset.id ? 'Nota actualizada' : `${TIPOS_NOTA[v.tipo].ic} Nota guardada. +5 XP`);
    },
    esquema: async (f) => {
      const v = Object.fromEntries(new FormData(f).entries()), foto = f.querySelector('[data-foto]').files[0];
      const prev = f.dataset.id ? db.uno('esquemas', f.dataset.id) : {};
      const id = f.dataset.id || db.uid();
      const reg = { ...prev, id, tema: +f.dataset.t, tipo: v.tipo, titulo: v.titulo.trim(), texto: v.texto, fecha: prev.fecha || hoyISO(), editada: hoyISO() };
      if (v.tipo === 'imagen') {
        if (!foto && !prev.imagen_path && !prev.imagen_data) return ui.toast('Elige una foto');
        if (foto) {
          const btn = f.querySelector('button.pri'); btn.disabled = true; btn.textContent = 'Subiendo…';
          try {
            const blob = await comprimir(foto);
            if (db.sb && db.usuario()) { reg.imagen_path = await db.subirImagen(`${id}-${Date.now()}.jpg`, blob); delete reg.imagen_data; if (prev.imagen_path) db.borrarImagen(prev.imagen_path); }
            else reg.imagen_data = await blobADataURL(await comprimir(foto, 1000, 0.7));
          } catch (err) { btn.disabled = false; btn.textContent = 'Guardar esquema'; return ui.toast('No se pudo subir la foto: ' + (err.message || err)); }
        }
      } else if (!v.texto.trim()) return ui.toast('Escribe el contenido del esquema');
      db.guardar('esquemas', reg);
      ui.cerrarHoja(); ui.toast(f.dataset.id ? 'Esquema actualizado' : '🗺️ Esquema guardado. +40 XP');
    },
  });
}

export function onInput(e) {
  if (e.target.closest('form[data-form=nota]')) previewNota();
  if (e.target.closest('form[data-form=esquema]')) previewEsq();
  if (e.target.matches('[data-buscar-notas]')) {
    clearTimeout(onInput.t);
    const v = e.target.value;
    onInput.t = setTimeout(() => { const q = new URLSearchParams(location.hash.split('?')[1] || ''); q.set('q', v); if (!v) q.delete('q'); location.replace('#notas?' + q.toString()); setTimeout(() => { const i = document.querySelector('[data-buscar-notas]'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 30); }, 350);
  }
}
export function onChange(e) {
  if (e.target.matches('[data-foto]') && e.target.files[0]) {
    const url = URL.createObjectURL(e.target.files[0]);
    const p = e.target.closest('form').querySelector('[data-foto-prev]');
    p.innerHTML = `<img class="esq-img" src="${url}" alt="Vista previa">`;
  }
}
