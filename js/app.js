import * as db from './db.js';
import { TEMAS, BLOQUES, bloqueDe, corto, ACTUALIZADOS_31_1, ordenEstudio, NORMATIVA_INICIAL, ENLACES } from './temas.js';
import * as L from './logic.js';
import * as N from './notas.js';
import * as P from './preparador.js';

const { hoyISO, addDias, diasEntre } = L;
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const pct = (x, d = 0) => (x == null || isNaN(x) ? '—' : (x * 100).toFixed(d) + '%');
const fFecha = (iso, op = { day: 'numeric', month: 'short' }) => (iso ? new Date(iso.slice(0, 10) + 'T12:00:00').toLocaleDateString('es-ES', op) : '—');
const fHoras = (min) => { min = Math.round(min || 0); const h = Math.floor(min / 60), m = min % 60; return h ? `${h} h ${m ? m + ' min' : ''}` : `${m} min`; };
const sgn = (x) => (x > 0 ? '+' : '') + x.toFixed(2);
const num = (v) => (v === '' || v == null ? null : +v);

/* ===================== Datos de conveniencia ===================== */
const DEF_AJUSTES = () => ({
  id: 'ajustes', inicio: hoyISO(), fecha_examen: '2027-07-15', modo: 'full', descanso: [],
  reparto: [0.55, 0.3, 0.15], peso_supuesto: 0.15, tema: 'auto', telegram_chat_id: '', cal_token: db.uid().replace(/-/g, ''),
  ingles: { titulo: 'Cambridge C1 Advanced con resultado B2 (Level 1 Certificate in ESOL International)', fecha: '2024-09-21', nota: 177 },
});
const A = () => ({ ...DEF_AJUSTES(), ...(db.uno('ajustes', 'ajustes') || {}) });
const E = () => { const m = {}; db.todos('estados').forEach((e) => (m[e.tema] = e)); return m; };
const est = (n) => db.uno('estados', String(n)) || { id: String(n), tema: n };
const setEst = (n, patch) => db.guardar('estados', { ...est(n), ...patch, id: String(n), tema: +n });
const D = () => ({
  estados: E(), sesiones: db.todos('sesiones'), tests: db.todos('tests'), errores: db.todos('errores'),
  diario: db.todos('diario'), supuestos: db.todos('supuestos'), pendientes: db.todos('pendientes'),
  notas: db.todos('notas'), esquemas: db.todos('esquemas'),
});
const porFecha = (arr, campo = 'fecha') => [...arr].sort((a, b) => (b[campo] || '').localeCompare(a[campo] || ''));
const minutosTema = (n) => db.todos('sesiones').filter((s) => +s.tema === +n).reduce((a, s) => a + (+s.minutos || 0), 0);
const parseTemas = (txt) => [...new Set(String(txt || '').split(/[\s,;]+/).flatMap((p) => {
  const m = p.match(/^(\d+)-(\d+)$/); if (m) { const o = []; for (let i = +m[1]; i <= +m[2]; i++) o.push(i); return o; }
  return /^\d+$/.test(p) ? [+p] : [];
}).filter((n) => n >= 1 && n <= 133))];

function sembrar() {
  if (!db.uno('ajustes', 'ajustes')) db.guardar('ajustes', DEF_AJUSTES());
  // Las notas antiguas (campo de texto único) pasan a ser una nota «General»
  db.todos('estados').filter((e) => e.notas && !e.notas_mig).forEach((e) => {
    db.guardar('notas', { tema: e.tema, tipo: 'general', titulo: 'Notas del tema', texto: e.notas, fecha: hoyISO() });
    db.guardar('estados', { ...e, notas_mig: true });
  });
  if (!db.todos('normativa').length) NORMATIVA_INICIAL.forEach((n) => db.guardar('normativa', { id: 'n-' + (n.boe || n.nombre.replace(/\W+/g, '-')), ...n }));
}

/* ===================== Interfaz básica ===================== */
function toast(msg) {
  const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.appendChild(t);
  setTimeout(() => t.remove(), 2400);
}
function abrirHoja(html) {
  $('#sheet').innerHTML = `<div class="sheet-bg" data-a="cerrarFondo"><div class="sheet"><div class="grab"></div>${html}</div></div>`;
  N.hidratar($('#sheet'));
}
const cerrarHoja = () => ($('#sheet').innerHTML = '');
const top = (titulo, atras = true, extra = '') => `<div class="top"><div class="row">${atras ? '<button class="back" data-a="atras">‹</button>' : ''}<h1>${titulo}</h1></div>${extra}</div>`;
const vacio = (ic, txt) => `<div class="empty"><span class="ic">${ic}</span>${txt}</div>`;
const barra = (v, marca) => `<div class="bar"><i style="width:${Math.max(0, Math.min(100, v * 100))}%"></i>${marca != null ? `<em style="left:${Math.min(100, marca * 100)}%"></em>` : ''}</div>`;
const nivelColor = (n, estados, st) => L.nivelTema(estados[n], st[n]).clave;

function aplicarTema(t) {
  if (!t || t === 'auto') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = t;
  try { localStorage.setItem('opostic:tema', t || 'auto'); } catch { /* */ }
}

/* ===================== Cronómetro ===================== */
const TK = 'opostic:timer';
const timer = () => { try { return JSON.parse(localStorage.getItem(TK)); } catch { return null; } };
function iniciarTimer(tema, tipo = 'estudio', objetivo = null) {
  localStorage.setItem(TK, JSON.stringify({ tema, tipo, objetivo, inicio: Date.now() }));
  render(); toast(objetivo ? `⏱️ ${objetivo} minutos. Solo esto, nada más.` : '⏱️ Cronómetro en marcha');
}
function pintarTimer() {
  const t = timer(), el = $('#timer');
  document.body.classList.toggle('has-timer', !!t);
  if (!t) { el.innerHTML = ''; return; }
  const s = Math.floor((Date.now() - t.inicio) / 1000);
  const txt = `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  const fin = t.objetivo && s >= t.objetivo * 60 ? ' · ¡hecho! 🎉' : '';
  el.innerHTML = `<div class="timer-pill" data-a="pararTimer"><span class="dot"></span>${t.tema ? 'Tema ' + t.tema : 'Estudio'} · <span data-clock>${txt}</span>${fin}<span>■</span></div>`;
}
function hojaPararTimer() {
  const t = timer(); if (!t) return;
  const min = Math.max(1, Math.round((Date.now() - t.inicio) / 60000));
  abrirHoja(`<h2>Guardar sesión</h2><p class="muted small">Llevas ${fHoras(min)}. Cada minuto cuenta.</p>
  <form data-form="sesion">
    <div class="grid2"><label class="f"><span>Tema</span><input type="number" name="tema" min="1" max="133" value="${t.tema || ''}" placeholder="Opcional"></label>
    <label class="f"><span>Minutos</span><input type="number" name="minutos" min="1" value="${min}"></label></div>
    <label class="f"><span>Qué has hecho</span><select name="tipo">${['lectura', 'estudio', 'repaso', 'test', 'video', 'supuesto', 'ingles'].map((x) => `<option ${x === t.tipo ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
    <label class="row small"><input type="checkbox" name="completa" ${t.tipo === 'lectura' ? 'checked' : ''}> He terminado una lectura completa del tema (+1 lectura)</label>
    <div class="sep"></div>
    <div class="row"><button type="button" class="btn ghost" data-a="descartarTimer">Descartar</button><button class="btn pri grow">Guardar</button></div>
  </form>`);
}

/* ===================== Vistas ===================== */
const vistas = {};

vistas.login = () => `<div class="login card">
  <div style="font-size:2.4rem">🦖</div><h1>OposTIC</h1><p class="muted">Tu cuaderno de la oposición TIC A1. Entra con tu email y contraseña.</p>
  <form data-form="login" class="stack">
    <input type="email" name="email" placeholder="Email" autocomplete="email" required>
    <input type="password" name="password" placeholder="Contraseña" autocomplete="current-password" required minlength="6">
    <button class="btn pri block">Entrar</button>
    <button type="button" class="btn ghost block" data-a="registrarse">Crear cuenta</button>
  </form></div>`;

vistas.hoy = () => {
  const aj = A(), estados = E(), hoy = hoyISO(), datos = D();
  const r = L.ritmo(aj, estados);
  const dias = diasEntre(hoy, aj.fecha_examen);
  const vencidos = Object.values(estados).filter((e) => e.proximo_repaso && e.proximo_repaso <= hoy).sort((a, b) => a.proximo_repaso.localeCompare(b.proximo_repaso));
  const rc = L.racha(datos), x = L.xp(datos), nv = L.nivel(x);
  const leidos = Object.values(estados).filter((e) => (e.lecturas || 0) >= 1).length;
  const nota = L.notaEstimada(datos.tests);
  const minHoy = datos.sesiones.filter((s) => (s.fecha || '').startsWith(hoy)).reduce((a, s) => a + (+s.minutos || 0), 0);
  const objHoy = L.horasDia(aj, hoy);
  const diarioHoy = db.uno('diario', 'd-' + hoy);
  const misiones = [
    ['Estudia o repasa un tema', datos.sesiones.some((s) => (s.fecha || '').startsWith(hoy) && s.tema)],
    ['Haz un test (aunque sea corto)', datos.tests.some((t) => (t.fecha || '').startsWith(hoy))],
    ['Apunta cómo estás en el diario', !!diarioHoy],
  ];
  if (P.hayClaseHoy(hoy)) misiones.splice(2, 0, ['Ve a clase o mira la grabación', P.claseHechaHoy(hoy)]);
  const testsSemana = datos.tests.filter((t) => (t.fecha || '') >= addDias(hoy, -6));
  const pregSemana = testsSemana.reduce((a, t) => a + (+t.aciertos || 0) + (+t.fallos || 0) + (+t.blancas || 0), 0);
  const avisos = db.todos('avisos').filter((a) => !a.leido);
  const nuevos = r.siguientes.slice(0, Math.max(1, r.temasHoy));
  const sp = L.planSupuesto(aj);
  return `
  ${top('Hoy', false, `<span class="badge acc">Nivel ${nv.n}</span>`)}
  ${avisos.length ? `<a class="card soft row" href="#avisos"><span style="font-size:1.4rem">🔔</span><div class="grow"><b>${avisos.length} aviso${avisos.length > 1 ? 's' : ''} nuevo${avisos.length > 1 ? 's' : ''}</b><div class="tiny">${esc(avisos[0].titulo)}</div></div>›</a>` : ''}
  <div class="card hero">
    <div class="row between"><div><div class="tiny">Faltan para el test (objetivo)</div><div class="big">${dias} días</div></div>
    <div style="text-align:right"><div class="tiny">Racha</div><div style="font-size:1.6rem;font-weight:800">🔥 ${rc.actual}</div></div></div>
    <div class="tiny" style="margin:6px 0 4px">${esc(r.fase.nombre)} · hasta el ${fFecha(r.fase.hasta, { day: 'numeric', month: 'long' })}</div>
    ${barra(leidos / 133)}
    <div class="row between tiny" style="margin-top:6px"><span>${leidos}/133 temas leídos</span><span>${r.temasSemana} temas/semana para llegar</span></div>
  </div>

  <div class="grid2 frentes">
    <div class="card frente" style="--c:var(--acc)"><a href="#tests" class="frente-cab"><span>🎯</span><b>Test</b><i>por tu cuenta ›</i></a>
      <div class="frente-dato"><small>Nota estimada</small><b>${nota ? nota.nota : '—'}<em>/60</em></b><span>${nota ? (nota.nota >= 30 ? '✅ aprobado' : 'mínimo 30') : 'sin tests aún'}</span></div>
      <div class="tiny">${testsSemana.length} tests esta semana${pregSemana ? ' · ' + pregSemana + ' preg.' : ''} · 🔁 ${vencidos.length} repasos</div>
      <div class="frente-acc"><button class="btn sm pri" data-a="hojaTest">+ Test</button><a class="btn sm" href="#temas">Temas</a></div></div>
    ${P.frenteHoy()}
  </div>

  <div class="card">
    <h2>¿Te cuesta arrancar?</h2>
    <p class="muted small" style="margin:0 0 10px">No tienes que estudiar todo hoy. Solo 25 minutos de una cosa concreta. Después decides si sigues.</p>
    <button class="btn pri block" data-a="pequeno">▶ Empezar solo 25 minutos</button>
  </div>

  <div class="card">
    <div class="row between"><h2>Hoy toca</h2><span class="tiny">${fHoras(minHoy)} de ${objHoy ? objHoy + ' h' : 'descanso'}</span></div>
    ${barra(objHoy ? minHoy / (objHoy * 60) : 0)}
    <ul class="list" style="margin-top:8px">
      ${P.itemsHoy(hoy)}
      ${vencidos.slice(0, 6).map((e) => `<li><a class="tnum cell ${nivelColor(e.tema, estados, L.statsPorTema(datos.tests))}" href="#tema/${e.tema}">${e.tema}</a>
        <div class="grow"><div class="small"><b>Repasar</b> · ${esc(corto(e.tema))}</div><div class="tiny">Tocaba el ${fFecha(e.proximo_repaso)}</div></div>
        <button class="btn sm" data-a="hojaRepaso" data-t="${e.tema}">🔁</button></li>`).join('')}
      ${vencidos.length > 6 ? `<li class="tiny">y ${vencidos.length - 6} repasos más en el mapa de temas (punto naranja)</li>` : ''}
      ${nuevos.map((n) => `<li><a class="tnum cell ${nivelColor(n, estados, {})}" href="#tema/${n}">${n}</a>
        <div class="grow"><div class="small"><b>${(estados[n] || {}).lecturas ? 'Releer' : 'Leer'}</b> · ${esc(corto(n))}</div><div class="tiny">${bloqueDe(n).id} · ~${r.horasPorTema || '?'} h por tema</div></div>
        <button class="btn sm" data-a="timer" data-t="${n}" data-tipo="lectura">⏱️</button></li>`).join('')}
      ${sp.activo ? `<li><span class="tnum" style="background:var(--bg3)">🧩</span><div class="grow small"><b>Supuesto práctico</b> · ${sp.porSemana} por semana</div><a class="btn sm" href="#supuestos">Ir</a></li>` : ''}
    </ul>
  </div>

  <div class="card">
    <h2>Misiones del día</h2>
    ${misiones.map(([t, ok]) => `<div class="mission ${ok ? 'ok' : ''}"><span class="ck">${ok ? '✓' : ''}</span><span class="txt small">${t}</span></div>`).join('')}
    <div class="sep"></div>
    <div class="row between tiny"><span>${x} XP</span><span>Nivel ${nv.n + 1} en ${nv.falta} XP</span></div>${barra(nv.prog)}
  </div>

  ${!diarioHoy ? formDiario(hoy, null, true) : ''}

`;
};

function formDiario(fecha, d, compacto = false) {
  d = d || {};
  const em = (campo, iconos) => `<div class="emojis">${iconos.map((ic, i) => `<button type="button" class="${+d[campo] === i + 1 ? 'on' : ''}" data-a="emoji" data-campo="${campo}" data-v="${i + 1}">${ic}</button>`).join('')}</div><input type="hidden" name="${campo}" value="${d[campo] || ''}">`;
  return `<div class="card"><h2>${compacto ? '¿Cómo estás hoy?' : 'Diario · ' + fFecha(fecha, { weekday: 'long', day: 'numeric', month: 'long' })}</h2>
  <form data-form="diario" data-fecha="${fecha}" class="stack">
    <div class="tiny">Energía</div>${em('energia', ['🪫', '😮‍💨', '🙂', '💪', '⚡'])}
    <div class="tiny">Ánimo</div>${em('animo', ['😞', '😕', '😐', '😊', '🤩'])}
    <input type="text" name="nota" placeholder="Una línea (opcional): dormí mal, me agobié con el tema 48…" value="${esc(d.nota)}">
    <button class="btn block">Guardar</button>
  </form></div>`;
}

vistas.temas = (args, q) => {
  const estados = E(), st = L.statsPorTema(db.todos('tests')), hoy = hoyISO();
  const filtro = q.f || 'todos';
  const coincide = (n) => {
    if (filtro === 'todos') return true;
    if (filtro === 'A' || filtro === 'B') return (n <= 27 ? 'A' : 'B') === filtro;
    if (filtro === 'repaso') return (estados[n] || {}).proximo_repaso && estados[n].proximo_repaso <= hoy;
    if (filtro === 'flojo' || filtro === 'sin' || filtro === 'dominado') return L.nivelTema(estados[n], st[n]).clave === filtro;
    if (filtro === 'nuevo') return ACTUALIZADOS_31_1.includes(n);
    if (filtro === 'prio') return ((estados[n] || {}).prioridad || 0) >= 2;
    if (filtro === 'esquema') return +(estados[n] || {}).paginas >= N.PAGINAS_ESQUEMA && !N.esquemasDe(n).length;
    if (filtro === 'dudas') return N.notasDe(n).some((x) => x.tipo === 'duda' && !x.resuelta);
    return true;
  };
  const chips = [['todos', 'Todos'], ['B', 'Bloque B'], ['A', 'Bloque A'], ['repaso', '🔁 Toca repasar'], ['sin', 'Sin leer'], ['flojo', 'Flojos'], ['dominado', 'Dominados'], ['prio', '★ Importantes'], ['dudas', '❓ Con dudas'], ['esquema', '🗺️ Largos sin esquema'], ['nuevo', 'Actualizados 31.1']];
  const cuenta = {}; for (let n = 1; n <= 133; n++) { const k = L.nivelTema(estados[n], st[n]).clave; cuenta[k] = (cuenta[k] || 0) + 1; }
  return `${top('Temas', false, `<input type="text" placeholder="Buscar…" data-buscar style="max-width:150px">`)}
  <div class="chips" style="margin-bottom:12px">${chips.map(([k, t]) => `<a class="chip ${filtro === k ? 'on' : ''}" href="#temas?f=${k}">${t}</a>`).join('')}</div>
  <div id="busqueda"></div>
  ${BLOQUES.map((b) => {
    const ns = []; for (let n = b.desde; n <= b.hasta; n++) if (coincide(n)) ns.push(n);
    if (!ns.length) return '';
    const leidos = ns.filter((n) => (estados[n] || {}).lecturas).length;
    return `<div class="card"><div class="row between" style="margin-bottom:8px"><h3>${b.id} · ${b.nombre}</h3><span class="tiny">${leidos}/${ns.length}</span></div>
    <div class="heat">${ns.map((n) => {
      const e = estados[n] || {};
      return `<a class="cell ${nivelColor(n, estados, st)} ${e.proximo_repaso && e.proximo_repaso <= hoy ? 'due' : ''} ${(e.prioridad || 0) >= 2 ? 'star' : ''}" href="#tema/${n}" title="${esc(corto(n))}">${n}</a>`;
    }).join('')}</div></div>`;
  }).join('')}
  <div class="legend">${[['sin', 'Sin leer'], ['l1', 'Leído 1'], ['l2', 'Leído 2'], ['l3', 'Leído 3+'], ['dominado', 'Dominado'], ['flojo', 'Flojo']].map(([k, t]) => `<span><i class="cell ${k}" style="display:inline-block"></i>${t} (${cuenta[k] || 0})</span>`).join('')}<span>🟠 toca repaso · ★ importante</span></div>
  <p class="tiny">“Dominado”: 2+ lecturas y ≥80 % en tests del tema (o “lo sé” dos veces seguidas). “Flojo”: &lt;50 % en tests del tema o “no me acuerdo” en el último repaso.</p>`;
};

vistas.tema = ([n], q) => {
  n = +n; if (!TEMAS[n]) return vacio('🤔', 'Ese tema no existe');
  const e = est(n), st = L.statsPorTema(db.todos('tests'))[n], nv = L.nivelTema(e, st), b = bloqueDe(n);
  const recursos = db.todos('recursos').filter((r) => +r.tema === n);
  const pend = db.todos('pendientes').filter((p) => +p.tema === n);
  const errs = db.todos('errores').filter((x) => +x.tema === n);
  const tests = porFecha(db.todos('tests').filter((t) => (t.temas || []).includes(n)));
  const norm = db.todos('normativa').filter((x) => (x.temas || []).includes(n));
  const min = minutosTema(n);
  const nNotas = N.notasDe(n).length, nEsq = N.esquemasDe(n).length;
  const s = q.s || 'resumen';
  const pestanas = [['resumen', '📋 Resumen'], ['notas', `✍️ Notas${nNotas ? ' · ' + nNotas : ''}`], ['esquemas', `🗺️ Esquemas${nEsq ? ' · ' + nEsq : ''}`], ['material', `📦 Material${errs.length + pend.length ? ' · ' + (errs.length + pend.length) : ''}`]];
  const cabecera = `${top('Tema ' + n, true, `<span class="cell ${nv.clave}" style="width:auto;aspect-ratio:auto;padding:4px 10px">${nv.txt}</span>`)}
  <div class="card">
    <div class="row wrap" style="margin-bottom:6px"><span class="badge">${b.id} · ${b.nombre}</span>${ACTUALIZADOS_31_1.includes(n) ? '<span class="badge warn">Actualizado en release 31.1</span>' : ''}</div>
    <p style="margin:0" class="${s === 'resumen' ? '' : 'clamp2'}">${esc(TEMAS[n])}</p>
  </div>
  <div class="tabs-tema">${pestanas.map(([k, t]) => `<button class="${s === k ? 'on' : ''}" data-a="ir" data-href="#tema/${n}?s=${k}">${t}</button>`).join('')}</div>`;
  const pie = `<div class="row" style="margin-top:12px"><a class="btn grow" href="#tema/${Math.max(1, n - 1)}?s=${s}">‹ ${Math.max(1, n - 1)}</a><a class="btn grow" href="#tema/${Math.min(133, n + 1)}?s=${s}">${Math.min(133, n + 1)} ›</a></div>`;
  if (s === 'notas') return cabecera + N.tabNotas(n, q) + pie;
  if (s === 'esquemas') return cabecera + N.tabEsquemas(n, e.paginas) + pie;
  if (s === 'material') return cabecera + `
  <div class="card">
    <div class="row between"><h3>Material</h3><button class="btn sm" data-a="hojaRecurso" data-t="${n}">+ Añadir</button></div>
    <div style="margin-top:8px">
      ${recursos.map((r) => `<a class="pill-link" href="${esc(r.url)}" target="_blank" rel="noopener"><span>${{ pdf: '📄', video: '🎬', sesion: '🎙️', web: '🔗' }[r.tipo] || '🔗'}</span><span class="grow small">${esc(r.titulo || r.url)}</span>${r.tipo === 'video' || r.tipo === 'sesion' ? `<button class="btn sm ghost" data-a="vistoRecurso" data-id="${r.id}">${r.visto ? '✅' : '◻️'}</button>` : ''}</a>`).join('')}
      <a class="pill-link" href="https://drive.google.com/drive/folders/13gcUk1Hhw2fg8NLfZWqsBw5bMvsa5vYq" target="_blank" rel="noopener"><span>📦</span><span class="grow small">Pack 1 Preparatic (carpeta)</span></a>
      <a class="pill-link" href="https://www.preparatic.org/tests/#/test/topic" target="_blank" rel="noopener"><span>🎯</span><span class="grow small">Tests por tema en Preparatic</span></a>
      ${norm.map((x) => `<a class="pill-link" href="${esc(x.boe ? 'https://www.boe.es/buscar/act.php?id=' + x.boe : x.url)}" target="_blank" rel="noopener"><span>⚖️</span><span class="grow small">${esc(x.nombre)}</span>${x.cambio ? '<span class="badge bad">Cambió</span>' : ''}</a>`).join('')}
    </div>
  </div>
  <div class="card">
    <div class="row between"><h3>Pendientes</h3><button class="btn sm" data-a="hojaPendiente" data-t="${n}">+ Añadir</button></div>
    ${pend.length ? `<ul class="list">${pend.map(itemPendiente).join('')}</ul>` : '<p class="tiny">Vídeos que ver, cosas que mirar…</p>'}
  </div>
  <div class="card">
    <div class="row between"><h3>Errores (${errs.length})</h3><button class="btn sm" data-a="hojaError" data-t="${n}">+ Añadir</button></div>
    ${errs.length ? `<ul class="list">${porFecha(errs).map(itemError).join('')}</ul>` : '<p class="tiny">Cada fallo importante, con el concepto que tienes que repasar.</p>'}
  </div>
  ${tests.length ? `<div class="card"><h3>Tests con este tema</h3><ul class="list">${tests.slice(0, 8).map(itemTest).join('')}</ul></div>` : ''}` + pie;
  const fijadas = N.notasDe(n).filter((x) => x.fijada || x.tipo === 'ojo');
  const dudas = N.notasDe(n).filter((x) => x.tipo === 'duda' && !x.resuelta);
  return cabecera + `
  <div class="grid3" style="margin-bottom:12px">
    <div class="kpi"><b>${e.lecturas || 0}</b><span>lecturas</span></div>
    <div class="kpi"><b>${min ? (min / 60).toFixed(1) : 0}</b><span>horas</span></div>
    <div class="kpi"><b>${st ? pct(st.pct) : '—'}</b><span>${st ? st.n + ' preguntas' : 'sin tests'}</span></div>
  </div>
  <div class="card">
    <div class="row wrap">
      <button class="btn pri grow" data-a="hojaLectura" data-t="${n}">📖 +1 lectura</button>
      <button class="btn grow" data-a="timer" data-t="${n}" data-tipo="estudio">⏱️ Cronometrar</button>
    </div>
    ${e.lecturas ? `<div class="sep"></div><div class="row between"><h3>Repaso</h3><span class="tiny">${e.proximo_repaso ? (e.proximo_repaso <= hoyISO() ? '🟠 Toca hoy' : 'Próximo: ' + fFecha(e.proximo_repaso)) : ''}</span></div>
      <p class="tiny" style="margin:4px 0 8px">Intenta recordar el índice del tema sin mirar. ¿Qué tal?</p>
      <div class="grid3"><button class="btn ok sm" data-a="repaso" data-t="${n}" data-nota="bien">Lo sé</button><button class="btn warn sm" data-a="repaso" data-t="${n}" data-nota="regular">Más o menos</button><button class="btn bad sm" data-a="repaso" data-t="${n}" data-nota="mal">No me acuerdo</button></div>` : ''}
  </div>
  <div class="card">
    <h3>Marcar</h3>
    <div class="row between" style="margin-top:8px"><span class="small">Importancia</span><div class="seg" style="width:60%">${['—', '★', '★★', '★★★'].map((s, i) => `<button class="${(e.prioridad || 0) === i ? 'on' : ''}" data-a="prioridad" data-t="${n}" data-v="${i}">${s}</button>`).join('')}</div></div>
    <label class="f" style="margin-top:10px"><span>Preguntas que suele aportar por examen (si lo sabes)</span><input type="number" step="0.5" min="0" data-campo-tema="frecuencia" data-t="${n}" value="${e.frecuencia ?? ''}" placeholder="p. ej. 1,5"></label>
    <label class="f"><span>Páginas del tema en el PDF</span><input type="number" min="0" data-campo-tema="paginas" data-t="${n}" value="${e.paginas ?? ''}" placeholder="p. ej. 30"></label>
    ${+e.paginas >= N.PAGINAS_ESQUEMA && !nEsq ? `<a class="card soft row" style="margin:0" href="#tema/${n}?s=esquemas"><span style="font-size:1.4rem">🗺️</span><span class="grow small"><b>${e.paginas} páginas.</b> Un esquema de una hoja te ahorrará releerlo entero.</span>›</a>` : ''}
  </div>
  <div class="grid2">
    <button class="tile" data-a="ir" data-href="#tema/${n}?s=notas" style="text-align:left"><span class="ic">✍️</span><b>${nNotas} nota${nNotas === 1 ? '' : 's'}</b><span>${dudas.length ? `❓ ${dudas.length} duda${dudas.length > 1 ? 's' : ''} abierta${dudas.length > 1 ? 's' : ''}` : 'Lo que entendiste, la IA, vídeos…'}</span></button>
    <button class="tile" data-a="ir" data-href="#tema/${n}?s=esquemas" style="text-align:left"><span class="ic">🗺️</span><b>${nEsq} esquema${nEsq === 1 ? '' : 's'}</b><span>Mapas, resumen de una hoja…</span></button>
  </div>
  ${fijadas.length ? `<div style="margin-top:12px"><div class="apartado-tit">📌 Para no olvidar</div>${fijadas.slice(0, 4).map((x) => N.tarjetaNota(x)).join('')}</div>` : ''}` + pie;
};

const itemPendiente = (p) => `<li><button class="btn sm ghost" data-a="togglePendiente" data-id="${p.id}">${p.hecho ? '✅' : '◻️'}</button>
  <div class="grow"><div class="small ${p.hecho ? 'done' : ''}">${{ video: '🎬', sesion: '🎙️', mirar: '🔍', importante: '❗', duda: '❓' }[p.tipo] || '📝'} ${esc(p.texto)}</div>
  <div class="tiny">${p.tema ? `<a href="#tema/${p.tema}">Tema ${p.tema}</a> · ` : ''}${fFecha(p.fecha)}${p.url ? ` · <a href="${esc(p.url)}" target="_blank" rel="noopener">abrir</a>` : ''}</div></div>
  <button class="btn sm ghost" data-a="borrar" data-col="pendientes" data-id="${p.id}">🗑</button></li>`;
const itemError = (x) => `<li><button class="btn sm ghost" data-a="toggleError" data-id="${x.id}">${x.resuelto ? '✅' : '◻️'}</button>
  <div class="grow"><div class="small ${x.resuelto ? 'done' : ''}"><b>${esc(x.concepto)}</b></div>${x.detalle ? `<div class="tiny">${esc(x.detalle)}</div>` : ''}
  <div class="tiny">${x.tema ? `<a href="#tema/${x.tema}">Tema ${x.tema}</a> · ` : ''}${fFecha(x.fecha)}</div></div>
  <button class="btn sm ghost" data-a="borrar" data-col="errores" data-id="${x.id}">🗑</button></li>`;
const itemTest = (t) => {
  const n = (+t.aciertos || 0) + (+t.fallos || 0) + (+t.blancas || 0);
  const net = L.neto(+t.aciertos || 0, +t.fallos || 0);
  return `<li><div class="grow"><div class="small"><b>${esc(t.fuente || 'Test')}</b>${(t.temas || []).length ? ` · T${t.temas.slice(0, 6).join(', ')}${t.temas.length > 6 ? '…' : ''}` : ''}</div>
  <div class="tiny">${fFecha(t.fecha)} · ✔ ${t.aciertos || 0} ✘ ${t.fallos || 0} ○ ${t.blancas || 0}${t.minutos ? ' · ' + t.minutos + ' min' : ''}</div></div>
  <div style="text-align:right"><b class="num">${n ? pct(net / n) : '—'}</b><div class="tiny">neto</div></div>
  <button class="btn sm ghost" data-a="editarTest" data-id="${t.id}">✏️</button></li>`;
};

vistas.tests = () => {
  const tests = db.todos('tests'), nota = L.notaEstimada(tests), cal = L.calibracion(tests);
  const res = L.resumenTests(tests), st = L.statsPorTema(tests), estados = E();
  const ord = porFecha(tests);
  const flojos = Object.entries(st).filter(([, s]) => s.n >= 10).sort((a, b) => a[1].pct - b[1].pct).slice(0, 6);
  const porBloque = BLOQUES.map((b) => {
    const s = { ac: 0, fa: 0, n: 0 };
    for (const [k, v] of Object.entries(st)) if (+k >= b.desde && +k <= b.hasta) { s.ac += v.ac; s.fa += v.fa; s.n += v.n; }
    return { ...b, ...s, pct: s.n ? s.ac / s.n : null, netoPct: s.n ? L.neto(s.ac, s.fa) / s.n : null };
  });
  // Evolución: % neto por test (cronológico)
  const serie = [...ord].reverse().map((t) => { const n = (+t.aciertos || 0) + (+t.fallos || 0) + (+t.blancas || 0); return n ? L.neto(+t.aciertos || 0, +t.fallos || 0) / n : null; }).filter((v) => v != null).slice(-30);
  return `${top('Tests', false, '<button class="btn pri sm" data-a="hojaTest">+ Registrar</button>')}
  <div class="card hero">
    <div class="row between"><div><div class="tiny">Nota estimada (escala 0–60)</div><div class="big">${nota ? nota.nota : '—'}</div></div>
    <div style="text-align:right" class="tiny">Mínimo para aprobar: 30<br>${nota ? `con tus últimos ${nota.base} tests` : 'Registra tests para calcularla'}</div></div>
    ${nota ? barra(nota.nota / 60, 0.5) : ''}
    ${nota && !nota.aproximada ? `<div class="grid2" style="margin-top:10px"><div><div class="tiny">Bloque B (100 preg.)</div><b>${nota.puntosB} netas · ${pct(nota.tB)}</b></div><div><div class="tiny">Bloque A (30 preg.)</div><b>${nota.puntosA} netas · ${pct(nota.tA)}</b></div></div>` : nota ? '<div class="tiny" style="margin-top:8px">Aproximada: haz tests de los dos bloques (o simulacros con desglose A/B) para afinarla.</div>' : ''}
  </div>
  <div class="row" style="margin-bottom:12px"><a class="btn grow" href="#simulacro">⏱️ Simulacro 120 min</a><a class="btn grow" href="#errores">📓 Cuaderno de errores</a></div>
  ${serie.length >= 2 ? `<div class="card"><h2>Evolución (% neto por test)</h2>${chartLinea(serie)}</div>` : ''}
  <div class="card">
    <h2>¿Contesto o la dejo en blanco?</h2>
    <p class="tiny" style="margin-top:0">Cada fallo resta 1/3. Contestar compensa si tienes más de un 25 % de probabilidad de acertar.</p>
    <ul class="list">
      ${[2, 3, 4].map((k) => {
        const p = k === 2 ? cal.p2 : k === 3 ? cal.p3 : null, n = k === 2 ? cal.d2 : k === 3 ? cal.d3 : 0;
        return `<li><div class="grow"><b class="small">Dudo entre ${k}${k === 4 ? ' (al azar)' : ''}</b><div class="tiny">Teoría: ${sgn(L.TEORICO[k])} por pregunta${p != null ? ` · Tú aciertas el ${pct(p)} (${n} dudas) → <b>${sgn(L.esperanza(p))}</b>` : k < 4 ? ' · aún sin datos tuyos' : ''}</div></div>
        <span class="badge ${(p != null ? L.esperanza(p) : L.TEORICO[k]) > 0.001 ? 'ok' : 'warn'}">${(p != null ? L.esperanza(p) : L.TEORICO[k]) > 0.001 ? 'Contesta' : 'Neutro'}</span></li>`;
      }).join('')}
    </ul>
    ${cal.p2 != null ? `<p class="small" style="margin-bottom:0">${cal.p2 > 0.5 ? `Tu instinto entre 2 es mejor que el azar: arriesgar te sale a cuenta.` : cal.p2 < 0.45 ? `Entre 2 aciertas menos de lo que dice la teoría: revisa si tu “primera intuición” te engaña en algún bloque.` : 'Entre 2 estás en la media teórica.'}</p>` : ''}
  </div>
  <div class="card"><h2>Por bloque</h2>
    <ul class="list">${porBloque.map((b) => `<li><span class="badge">${b.id}</span><div class="grow">${barra(b.pct || 0)}<div class="tiny">${b.n ? `${b.n} preguntas · ${pct(b.pct)} aciertos · ${pct(b.netoPct)} neto` : 'Sin tests de tema'}</div></div></li>`).join('')}</ul>
    <p class="tiny">Solo cuentan aquí los tests de un único tema. Los simulacros cuentan en la nota estimada.</p>
  </div>
  ${flojos.length ? `<div class="card"><h2>Temas más flojos</h2><ul class="list">${flojos.map(([n, s]) => `<li><a class="tnum cell ${nivelColor(n, estados, st)}" href="#tema/${n}">${n}</a><div class="grow small">${esc(corto(+n))}</div><b>${pct(s.pct)}</b></li>`).join('')}</ul></div>` : ''}
  <div class="card"><div class="row between"><h2>Historial</h2><span class="tiny">${res.n} tests · ${res.preguntas} preguntas</span></div>
    ${ord.length ? `<ul class="list">${ord.slice(0, 40).map(itemTest).join('')}</ul>` : vacio('🎯', 'Haz un test en Preparatic y apunta aquí el resultado.<br>Son 10 segundos.')}
  </div>`;
};

function chartLinea(vals, w = 320, h = 110) {
  const min = Math.min(0, ...vals), max = Math.max(1, ...vals);
  const x = (i) => 8 + (i * (w - 16)) / Math.max(1, vals.length - 1), y = (v) => h - 14 - ((v - min) / (max - min)) * (h - 24);
  const pts = vals.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  return `<svg class="chart" viewBox="0 0 ${w} ${h}"><line x1="8" x2="${w - 8}" y1="${y(0.5)}" y2="${y(0.5)}" stroke="var(--line)" stroke-dasharray="4 4"/><text x="${w - 8}" y="${y(0.5) - 4}" text-anchor="end">50 %</text>
  <polyline points="${pts}" fill="none" stroke="var(--acc)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>
  ${vals.map((v, i) => `<circle cx="${x(i)}" cy="${y(v)}" r="3" fill="var(--acc)"/>`).join('')}</svg>`;
}
function chartBarras(items, w = 320, h = 120) { // items: [{etq, v, obj}]
  const max = Math.max(1, ...items.map((i) => Math.max(i.v, i.obj || 0)));
  const bw = (w - 16) / items.length;
  return `<svg class="chart" viewBox="0 0 ${w} ${h}">${items.map((it, i) => {
    const x = 8 + i * bw, hv = ((h - 26) * it.v) / max, ho = ((h - 26) * (it.obj || 0)) / max;
    return `${it.obj ? `<rect x="${x + 2}" y="${h - 16 - ho}" width="${bw - 4}" height="${ho}" rx="4" fill="var(--bg3)"/>` : ''}<rect x="${x + 2}" y="${h - 16 - hv}" width="${bw - 4}" height="${hv}" rx="4" fill="var(--acc)"/>
    <text x="${x + bw / 2}" y="${h - 3}" text-anchor="middle">${it.etq}</text>`;
  }).join('')}</svg>`;
}

function hojaTest(t = {}) {
  const v = (k) => esc(t[k] ?? '');
  const sim = t.ac_a != null || t.ac_b != null;
  abrirHoja(`<h2>${t.id ? 'Editar test' : 'Registrar test'}</h2>
  <form data-form="test" ${t.id ? `data-id="${t.id}"` : ''}>
    <div class="grid2"><label class="f"><span>Fecha</span><input type="date" name="fecha" value="${(t.fecha || hoyISO()).slice(0, 10)}"></label>
    <label class="f"><span>Tipo</span><select name="fuente">${['Preparatic · tema', 'Preparatic · bloque', 'Preparatic · global', 'Preparatic · relevancia', 'Examen oficial', 'Simulacro', 'TICrannosaurus', 'Otro'].map((x) => `<option ${t.fuente === x ? 'selected' : ''}>${x}</option>`).join('')}</select></label></div>
    <label class="f"><span>Temas (ej.: 45 o 45, 46 o 28-51). Vacío si es un test global</span><input type="text" name="temas" value="${esc((t.temas || []).join(', '))}" inputmode="numeric"></label>
    <div class="grid3"><label class="f"><span>✔ Aciertos</span><input type="number" min="0" name="aciertos" value="${v('aciertos')}"></label>
    <label class="f"><span>✘ Fallos</span><input type="number" min="0" name="fallos" value="${v('fallos')}"></label>
    <label class="f"><span>○ Blancas</span><input type="number" min="0" name="blancas" value="${v('blancas')}"></label></div>
    <div class="card soft" style="padding:10px" id="prevTest"></div>
    <details ${t.dudas2 || t.dudas3 ? 'open' : ''}><summary class="small">Dudas (para tu calibración)</summary>
      <p class="tiny">Cuántas veces dudaste entre 2 o entre 3 opciones, y en cuántas tu favorita era la correcta (la contestaras o no).</p>
      <div class="grid2"><label class="f"><span>Dudas entre 2</span><input type="number" min="0" name="dudas2" value="${v('dudas2')}"></label><label class="f"><span>…tu favorita acertaba</span><input type="number" min="0" name="dudas2_ok" value="${v('dudas2_ok')}"></label>
      <label class="f"><span>Dudas entre 3</span><input type="number" min="0" name="dudas3" value="${v('dudas3')}"></label><label class="f"><span>…tu favorita acertaba</span><input type="number" min="0" name="dudas3_ok" value="${v('dudas3_ok')}"></label></div>
      <label class="f"><span>“Me la juego” de Preparatic: % de acierto en duda (opcional)</span><input type="number" min="0" max="100" name="mlj" value="${v('mlj')}"></label>
    </details>
    <details ${sim ? 'open' : ''}><summary class="small">Desglose bloque A / B (simulacros de 130)</summary>
      <div class="grid3" style="margin-top:8px"><label class="f"><span>B ✔</span><input type="number" min="0" name="ac_b" value="${v('ac_b')}"></label><label class="f"><span>B ✘</span><input type="number" min="0" name="fa_b" value="${v('fa_b')}"></label><label class="f"><span>B ○</span><input type="number" min="0" name="bl_b" value="${v('bl_b')}"></label>
      <label class="f"><span>A ✔</span><input type="number" min="0" name="ac_a" value="${v('ac_a')}"></label><label class="f"><span>A ✘</span><input type="number" min="0" name="fa_a" value="${v('fa_a')}"></label><label class="f"><span>A ○</span><input type="number" min="0" name="bl_a" value="${v('bl_a')}"></label></div>
    </details>
    <div class="grid2"><label class="f"><span>Minutos</span><input type="number" min="0" name="minutos" value="${v('minutos')}"></label><label class="f"><span>Nota rápida</span><input type="text" name="notas" value="${v('notas')}"></label></div>
    <div class="row">${t.id ? `<button type="button" class="btn bad" data-a="borrarTest" data-id="${t.id}">🗑</button>` : ''}<button class="btn pri grow">Guardar</button></div>
    <p class="tiny">Después de guardar, apunta en el cuaderno de errores los fallos que te enseñen algo.</p>
  </form>`);
  previewTest();
}
function previewTest() {
  const f = $('form[data-form=test]'); if (!f) return;
  const ac = +f.aciertos.value || 0, fa = +f.fallos.value || 0, bl = +f.blancas.value || 0, n = ac + fa + bl;
  $('#prevTest').innerHTML = n ? `<div class="row between small"><span>${n} preguntas · ${pct(ac / n)} aciertos</span><b>Neto ${L.neto(ac, fa).toFixed(2)} (${pct(L.neto(ac, fa) / n)})</b></div><div class="tiny">En escala de examen: ≈ ${(60 * L.neto(ac, fa) / n).toFixed(1)} / 60</div>` : '<span class="tiny">Escribe aciertos, fallos y blancas</span>';
}

vistas.simulacro = () => {
  const s = JSON.parse(localStorage.getItem('opostic:sim') || 'null');
  if (!s) return `${top('Simulacro')}
    <div class="card"><h2>Simulacro de examen</h2><p class="muted small">130 preguntas (100 del bloque B + 30 del A) en 120 minutos. Usa un test global o de relevancia de Preparatic, o un examen oficial en papel. Aquí llevas el reloj y tu ritmo.</p>
    <ul class="small"><li>Ritmo objetivo: ~55 s por pregunta, dejando 10 min de margen.</li><li>Primera pasada: contesta lo seguro. Segunda: las dudas entre 2.</li><li>Pasa las marcas a la plantilla antes del minuto 110.</li></ul>
    <button class="btn pri block" data-a="simEmpezar">▶ Empezar (120:00)</button></div>`;
  const ms = Date.now() - s.inicio, total = 120 * 60000, rest = Math.max(0, total - ms);
  const esperado = Math.min(130, Math.round((130 * ms) / (110 * 60000)));
  const dif = s.hechas - esperado;
  return `${top('Simulacro')}
  <div class="card"><div class="sim-clock" data-sim-clock>${fmtMS(rest)}</div>
    <div class="tiny" style="text-align:center">restantes · llevas ${fmtMS(ms)}</div>${barra(ms / total)}</div>
  <div class="card"><div class="row between"><div><div class="tiny">Preguntas pasadas</div><div class="big">${s.hechas}<span class="tiny">/130</span></div></div>
    <div style="text-align:right"><div class="tiny">Ritmo</div><b class="${dif >= 0 ? '' : ''}">${dif >= 0 ? `✅ ${dif} por delante` : `⚠️ ${-dif} por detrás`}</b><div class="tiny">${s.hechas ? Math.round(ms / 1000 / s.hechas) + ' s/pregunta' : ''}</div></div></div>
    <div class="grid3" style="margin-top:10px"><button class="btn" data-a="simMas" data-v="-1">−1</button><button class="btn pri" data-a="simMas" data-v="1">+1</button><button class="btn pri" data-a="simMas" data-v="10">+10</button></div>
  </div>
  <button class="btn bad block" data-a="simFin">Terminar y registrar</button>`;
};
const fmtMS = (ms) => { const s = Math.floor(ms / 1000); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };

vistas.plan = () => {
  const aj = A(), estados = E(), hoy = hoyISO(), sesiones = db.todos('sesiones');
  const fs = L.fases(aj), r = L.ritmo(aj, estados), sp = L.planSupuesto(aj);
  const hb = L.horasPorBloque(aj, sesiones);
  const conLect = (k) => Object.values(estados).filter((e) => (e.lecturas || 0) >= k).length;
  const ult14 = []; for (let i = 13; i >= 0; i--) { const d = addDias(hoy, -i); ult14.push({ etq: new Date(d + 'T12:00').toLocaleDateString('es-ES', { weekday: 'narrow' }), v: sesiones.filter((s) => (s.fecha || '').startsWith(d)).reduce((a, s) => a + (+s.minutos || 0), 0) / 60, obj: d >= aj.inicio ? L.horasDia(aj, d) : 0 }); }
  const real14 = ult14.reduce((a, x) => a + x.v, 0), obj14 = ult14.reduce((a, x) => a + x.obj, 0);
  return `${top('Plan', false)}
  <div class="card">
    <label class="f"><span>Fecha objetivo del test</span><input type="date" data-ajuste="fecha_examen" value="${aj.fecha_examen}"></label>
    <div class="tiny" style="margin-bottom:6px">Modo de estudio (recalcula todo)</div>
    <div class="seg">${Object.entries(L.MODOS).map(([k, m]) => `<button class="${aj.modo === k ? 'on' : ''}" data-a="modo" data-v="${k}">${m.nombre}</button>`).join('')}</div>
    <p class="tiny">${aj.modo === 'trabajo' ? 'Modo trabajo: menos horas al día; el plan alarga la carga por semana.' : aj.modo === 'bajon' ? 'Día flojo: está bien. Hoy cuenta con poco.' : 'A tope: ~6 h entre semana, 3–4 h el fin de semana.'} <a href="#" data-a="hojaHoras">Editar horas</a></p>
  </div>
  <div class="card hero">
    <div class="tiny">Ahora mismo</div><h2 style="color:#fff">${esc(r.fase.nombre)}</h2>
    <div class="grid3" style="margin-top:10px">
      <div><div class="tiny">Temas/semana</div><b style="font-size:1.4rem">${r.temasSemana}</b></div>
      <div><div class="tiny">Horas/tema</div><b style="font-size:1.4rem">${r.horasPorTema ?? '—'}</b></div>
      <div><div class="tiny">Quedan</div><b style="font-size:1.4rem">${r.pendientes.length}</b></div>
    </div>
    <div class="tiny" style="margin-top:8px">${r.diasRestantes} días y ~${Math.round(r.horasDisponibles)} h disponibles hasta el ${fFecha(r.fase.hasta, { day: 'numeric', month: 'long' })}. Si un día no estudias, esto se reajusta solo.</div>
  </div>
  <div class="card"><h2>Las tres vueltas</h2>
    ${fs.map((f) => {
      const k = f.id, hecho = conLect(k) / 133;
      const esperado = hoy < f.desde ? 0 : hoy > f.hasta ? 1 : diasEntre(f.desde, hoy) / Math.max(1, diasEntre(f.desde, f.hasta));
      return `<div style="margin:10px 0"><div class="row between small"><b>${f.nombre}</b><span class="tiny">${fFecha(f.desde)} → ${fFecha(f.hasta)}</span></div>
      ${barra(hecho, esperado)}<div class="tiny">${conLect(k)}/133 temas con ${k}+ lecturas${hoy >= f.desde && hoy <= f.hasta ? ` · deberías ir por ~${Math.round(esperado * 133)}` : ''}</div></div>`;
    }).join('')}
    <p class="tiny">La raya negra marca dónde deberías ir hoy. Orden: bloque B intercalando un tema del A cada 4.</p>
  </div>
  <div class="card"><div class="row between"><h2>Últimos 14 días</h2><span class="tiny">${real14.toFixed(1)} h de ${obj14.toFixed(0)} h</span></div>
    ${chartBarras(ult14)}<p class="tiny">Gris: horas planificadas · color: horas registradas.</p></div>
  <div class="card"><h2>Horas por bloque</h2>
    <ul class="list">${hb.map((b) => `<li><span class="badge">${b.id}</span><div class="grow">${barra(b.planificadas ? b.reales / b.planificadas : 0)}<div class="tiny">${b.reales} h de ~${b.planificadas} h previstas · ${b.temas} temas</div></div></li>`).join('')}</ul></div>
  <div class="card"><h2>Supuesto práctico</h2>
    <p class="small" style="margin:0">${sp.activo ? `En marcha: <b>${sp.porSemana} por semana</b>${sp.porSemana === 1 ? ' (en el repaso final pasa a 2)' : ''}.` : `Empiezas el <b>${fFecha(sp.empieza, { day: 'numeric', month: 'long' })}</b>, con algo de base del test. Luego lo alternas con el test.`}</p>
    <label class="f" style="margin-top:8px"><span>Fecha de inicio de supuestos</span><input type="date" data-ajuste="supuesto_inicio" value="${sp.empieza}"></label>
  </div>
  <div class="card"><h2>Calendario</h2>
    <p class="tiny" style="margin-top:0">Fechas tope de cada vuelta, el examen y los repasos programados.</p>
    <button class="btn block" data-a="ics">📆 Descargar .ics (Calendario del iPhone / Google)</button>
    <button class="btn block ghost" style="margin-top:6px" data-a="hojaSuscripcion">🔗 Suscribir Google Calendar (se actualiza solo)</button>
  </div>`;
};

function hojaHoras() {
  const aj = A(), modo = aj.modo || 'full';
  const tabla = (aj.horas && aj.horas[modo]) || L.MODOS[modo].horas;
  const dias = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
  abrirHoja(`<h2>Horas · ${L.MODOS[modo].nombre}</h2><form data-form="horas" data-modo="${modo}">
  <div class="grid3">${[1, 2, 3, 4, 5, 6, 0].map((d) => `<label class="f"><span>${dias[d]}</span><input type="number" step="0.5" min="0" max="14" name="d${d}" value="${tabla[d]}"></label>`).join('')}</div>
  <p class="tiny">Pon 0 en tus días de descanso. Descansar también es parte del plan.</p>
  <button class="btn pri block">Guardar</button></form>`);
}

vistas.mas = () => {
  const t = (href, ic, b, s) => `<a class="tile" href="${href}"><span class="ic">${ic}</span><b>${b}</b><span>${s}</span></a>`;
  const errs = db.todos('errores').filter((e) => !e.resuelto).length, pend = db.todos('pendientes').filter((p) => !p.hecho).length;
  const avisos = db.todos('avisos').filter((a) => !a.leido).length, lg = L.logros(D());
  return `${top('Más', false)}<div class="grid2">
    ${t('#notas', '✍️', 'Mis notas', db.todos('notas').length + ' notas · ' + db.todos('notas').filter((x) => x.tipo === 'duda' && !x.resuelta).length + ' dudas')}
    ${t('#esquemas', '🗺️', 'Esquemas', db.todos('esquemas').length + ' esquemas')}
    ${t('#supuestos', '🧩', 'Supuesto práctico', db.todos('supuestos').length + ' hechos')}
    ${t('#errores', '📓', 'Cuaderno de errores', errs + ' por repasar')}
    ${t('#pendientes', '🎬', 'Vídeos y pendientes', pend + ' pendientes')}
    ${t('#normativa', '⚖️', 'Normativa', db.todos('normativa').filter((n) => n.cambio).length + ' con cambios')}
    ${t('#diario', '💜', 'Diario de energía', 'Cuándo rindes mejor')}
    ${t('#logros', '🏆', 'Logros', lg.filter((x) => x.ok).length + '/' + lg.length)}
    ${t('#enlaces', '🔗', 'Enlaces', 'Preparatic, INAP, BOE…')}
    ${t('#avisos', '🔔', 'Avisos', avisos ? avisos + ' nuevos' : 'BOE y Preparatic')}
    ${t('#ingles', '🇬🇧', 'Inglés', 'Tu certificado')}
    ${t('#ajustes', '⚙️', 'Ajustes', 'Cuenta, Telegram, copia')}
  </div>`;
};

vistas.errores = (a, q) => {
  const ver = q.v || 'abiertos';
  const lista = porFecha(db.todos('errores')).filter((e) => (ver === 'todos' ? true : ver === 'resueltos' ? e.resuelto : !e.resuelto));
  const porTema = {}; db.todos('errores').filter((e) => !e.resuelto).forEach((e) => (porTema[e.tema] = (porTema[e.tema] || 0) + 1));
  const top5 = Object.entries(porTema).filter(([k]) => k !== 'undefined').sort((a, b) => b[1] - a[1]).slice(0, 5);
  return `${top('Cuaderno de errores', true, '<button class="btn pri sm" data-a="hojaError">+ Error</button>')}
  <div class="chips" style="margin-bottom:10px">${[['abiertos', 'Por repasar'], ['resueltos', 'Resueltos'], ['todos', 'Todos']].map(([k, t]) => `<a class="chip ${ver === k ? 'on' : ''}" href="#errores?v=${k}">${t}</a>`).join('')}</div>
  ${top5.length ? `<div class="card soft"><div class="tiny">Donde más fallas</div><div class="row wrap" style="margin-top:6px">${top5.map(([n, c]) => `<a class="badge acc" href="#tema/${n}">T${n} · ${c}</a>`).join('')}</div></div>` : ''}
  <div class="card">${lista.length ? `<ul class="list">${lista.map(itemError).join('')}</ul>` : vacio('📓', 'Cuando falles algo que te enseñe, apúntalo con el concepto. Repasar errores es de lo que más rinde.')}</div>`;
};

vistas.pendientes = (a, q) => {
  const tipo = q.t || 'todos';
  const lista = porFecha(db.todos('pendientes')).filter((p) => !p.hecho || q.h).filter((p) => tipo === 'todos' || p.tipo === tipo);
  const sesiones = db.todos('recursos').filter((r) => r.tipo === 'video' || r.tipo === 'sesion');
  return `${top('Vídeos y pendientes', true, '<button class="btn pri sm" data-a="hojaPendiente">+ Añadir</button>')}
  <div class="chips" style="margin-bottom:10px">${[['todos', 'Todo'], ['video', '🎬 Vídeos'], ['sesion', '🎙️ Sesiones'], ['mirar', '🔍 Mirar'], ['importante', '❗ Importante'], ['duda', '❓ Dudas']].map(([k, t]) => `<a class="chip ${tipo === k ? 'on' : ''}" href="#pendientes?t=${k}">${t}</a>`).join('')}</div>
  <div class="card">${lista.length ? `<ul class="list">${lista.map(itemPendiente).join('')}</ul>` : vacio('✨', 'Nada pendiente por aquí.')}</div>
  <a class="btn block ghost" href="#pendientes?t=${tipo}&h=1">Ver también los hechos</a>
  ${sesiones.length ? `<div class="card" style="margin-top:12px"><h3>Vídeos enlazados a temas</h3><ul class="list">${sesiones.map((r) => `<li><button class="btn sm ghost" data-a="vistoRecurso" data-id="${r.id}">${r.visto ? '✅' : '◻️'}</button><a class="grow small" href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.titulo || r.url)}</a><a class="tiny" href="#tema/${r.tema}">T${r.tema}</a></li>`).join('')}</ul></div>` : ''}
  <a class="card soft row" href="https://www.preparatic.org/sesiones-preparatic-31/" target="_blank" rel="noopener" style="margin-top:12px"><span>🎙️</span><span class="grow small">Sesiones grabadas de PreparaTIC 31</span>›</a>`;
};

vistas.normativa = () => {
  const lista = db.todos('normativa').sort((a, b) => (b.cambio ? 1 : 0) - (a.cambio ? 1 : 0) || a.nombre.localeCompare(b.nombre));
  return `${top('Normativa', true, '<button class="btn pri sm" data-a="hojaNorma">+ Añadir</button>')}
  <p class="tiny">La función programada consulta cada día la legislación consolidada del BOE y marca “Cambió” si una norma se actualiza después de tu última revisión.</p>
  <div class="card"><ul class="list">${lista.map((x) => `<li><div class="grow"><a class="small" href="${esc(x.boe ? 'https://www.boe.es/buscar/act.php?id=' + x.boe : x.url)}" target="_blank" rel="noopener"><b>${esc(x.nombre)}</b></a>
    <div class="tiny">${(x.temas || []).map((t) => `<a href="#tema/${t}">T${t}</a>`).join(' ')}${x.fecha_actualizacion ? ` · BOE actualizada: ${fFecha(x.fecha_actualizacion, { day: 'numeric', month: 'short', year: 'numeric' })}` : ''}${x.revisada ? ` · revisada: ${fFecha(x.revisada)}` : ''}</div></div>
    ${x.cambio ? '<span class="badge bad">Cambió</span>' : ''}<button class="btn sm" data-a="normaRevisada" data-id="${x.id}">✓</button></li>`).join('')}</ul></div>`;
};

vistas.supuestos = () => {
  const lista = porFecha(db.todos('supuestos'));
  const m = (k) => { const v = lista.filter((s) => s[k] != null && s[k] !== ''); return v.length ? (v.reduce((a, s) => a + +s[k], 0) / v.length).toFixed(1) : '—'; };
  const sp = L.planSupuesto(A());
  return `${top('Supuesto práctico', true, '<button class="btn pri sm" data-a="hojaSupuesto">+ Registrar</button>')}
  <div class="grid3" style="margin-bottom:12px"><div class="kpi"><b>${lista.length}</b><span>hechos</span></div><div class="kpi"><b>${m('nota1')}</b><span>media 1.ª parte /50</span></div><div class="kpi"><b>${m('nota2')}</b><span>media análisis /30</span></div></div>
  <div class="card soft small">${sp.activo ? `Ritmo actual: ${sp.porSemana} por semana.` : `Empiezas el ${fFecha(sp.empieza, { day: 'numeric', month: 'long' })}. Antes puedes leer volcados para ver cómo son.`} 1.ª parte: 4 h (mín. 25/50) · análisis: 1 h (mín. 15/30) · lectura ante el tribunal.</div>
  <div class="row" style="margin:12px 0"><a class="btn grow" href="https://drive.google.com/drive/folders/1NRc1pcqt53SorUaOXAISC8i4LZ6Z068y" target="_blank" rel="noopener">🗂️ Volcados</a><a class="btn grow" href="https://drive.google.com/drive/folders/1vaIveWoewakJK1RTyH2yOenwmnBJjePp" target="_blank" rel="noopener">🔎 Análisis</a></div>
  <div class="card">${lista.length ? `<ul class="list">${lista.map((s) => `<li><div class="grow"><div class="small"><b>${esc(s.titulo || 'Supuesto')}</b></div><div class="tiny">${s.origen === 'preparador' ? '🎓 Preparador · ' : ''}${fFecha(s.fecha)} · ${s.min1 ? s.min1 + ' min' : ''}${s.min2 ? ' + ' + s.min2 + ' min' : ''}${s.leido ? ' · leído en voz alta' : ''}</div>${s.notas ? `<div class="tiny">${esc(s.notas)}</div>` : ''}</div>
    <div style="text-align:right"><b>${s.nota1 ?? '—'}</b><span class="tiny">/50</span><br><b>${s.nota2 ?? '—'}</b><span class="tiny">/30</span></div><button class="btn sm ghost" data-a="borrar" data-col="supuestos" data-id="${s.id}">🗑</button></li>`).join('')}</ul>` : vacio('🧩', 'Registra cada volcado que hagas: tiempo y tu autoevaluación.')}</div>`;
};

vistas.diario = () => {
  const hoy = hoyISO(), lista = porFecha(db.todos('diario')), ses = db.todos('sesiones');
  const minDia = {}; ses.forEach((s) => { const d = (s.fecha || '').slice(0, 10); minDia[d] = (minDia[d] || 0) + (+s.minutos || 0); });
  const porEnergia = [1, 2, 3, 4, 5].map((e) => { const ds = lista.filter((d) => +d.energia === e); return { etq: ['🪫', '😮‍💨', '🙂', '💪', '⚡'][e - 1], v: ds.length ? ds.reduce((a, d) => a + (minDia[d.fecha] || 0), 0) / ds.length / 60 : 0 }; });
  const porDia = [1, 2, 3, 4, 5, 6, 0].map((wd) => { const fechas = Object.keys(minDia).filter((d) => new Date(d + 'T12:00').getDay() === wd); return { etq: 'DLMXJVS'[wd], v: fechas.length ? fechas.reduce((a, d) => a + minDia[d], 0) / fechas.length / 60 : 0 }; });
  return `${top('Diario de energía')}
  ${formDiario(hoy, db.uno('diario', 'd-' + hoy))}
  ${lista.length >= 3 ? `<div class="card"><h2>Horas estudiadas según tu energía</h2>${chartBarras(porEnergia)}<p class="tiny">Media de horas los días que marcaste cada nivel.</p></div>` : ''}
  ${Object.keys(minDia).length >= 5 ? `<div class="card"><h2>Qué días rindes más</h2>${chartBarras(porDia)}</div>` : ''}
  <div class="card"><h3>Días anteriores</h3>${lista.length ? `<ul class="list">${lista.slice(0, 30).map((d) => `<li><span class="small">${fFecha(d.fecha, { weekday: 'short', day: 'numeric', month: 'short' })}</span><span>${['', '🪫', '😮‍💨', '🙂', '💪', '⚡'][d.energia || 0] || ''} ${['', '😞', '😕', '😐', '😊', '🤩'][d.animo || 0] || ''}</span><span class="grow tiny">${esc(d.nota)}</span><span class="tiny">${fHoras(minDia[d.fecha] || 0)}</span></li>`).join('')}</ul>` : vacio('💜', 'Una línea al día basta.')}</div>`;
};

vistas.logros = () => {
  const lg = L.logros(D()), x = L.xp(D()), nv = L.nivel(x), rc = L.racha(D());
  return `${top('Logros')}
  <div class="card hero"><div class="row between"><div><div class="tiny">Nivel</div><div class="big">${nv.n}</div></div><div style="text-align:right"><div class="tiny">Racha actual / mejor</div><b style="font-size:1.4rem">🔥 ${rc.actual} / ${rc.mejor}</b></div></div>${barra(nv.prog)}<div class="tiny" style="margin-top:6px">${x} XP · ${nv.falta} para el siguiente nivel</div></div>
  <div class="grid3">${lg.map((l) => `<div class="logro ${l.ok ? '' : 'off'}"><span class="ic">${l.icono}</span><b>${l.nombre}</b><span>${l.desc}</span></div>`).join('')}</div>
  <p class="tiny">XP: lectura 50 · repaso 20 · 1 por minuto estudiado · test 10 + 1 por acierto · supuesto 120 · error anotado 5 · diario 5 · nota 5 · esquema 40.</p>`;
};

vistas.enlaces = () => {
  const grupos = [...new Set(ENLACES.map((e) => e.grupo))];
  return `${top('Enlaces')}${grupos.map((g) => `<div class="card"><h3 style="margin-bottom:8px">${g}</h3>${ENLACES.filter((e) => e.grupo === g).map((e) => `<a class="pill-link" href="${e.url}" target="_blank" rel="noopener"><span class="grow small">${esc(e.titulo)}</span>›</a>`).join('')}</div>`).join('')}`;
};

vistas.avisos = () => {
  const lista = porFecha(db.todos('avisos'));
  return `${top('Avisos', true, lista.some((a) => !a.leido) ? '<button class="btn sm" data-a="avisosLeidos">Marcar leídos</button>' : '')}
  <p class="tiny">Los genera la función programada de Supabase: BOE (sección de oposiciones), novedades de Preparatic y cambios de normativa. También te llegan por Telegram.</p>
  <div class="card">${lista.length ? `<ul class="list">${lista.map((a) => `<li><span>${{ boe: '📰', preparatic: '🦖', normativa: '⚖️' }[a.fuente] || '🔔'}</span><div class="grow"><a class="small ${a.leido ? 'muted' : ''}" href="${esc(a.url || '#')}" target="_blank" rel="noopener"><b>${esc(a.titulo)}</b></a><div class="tiny">${fFecha(a.fecha, { day: 'numeric', month: 'short', year: 'numeric' })}</div></div></li>`).join('')}</ul>` : vacio('🔔', 'Sin avisos todavía. Cuando actives la función programada aparecerán aquí.')}</div>`;
};

vistas.ingles = () => {
  const aj = A(), ing = aj.ingles || {}, hasta = L.vigenciaIngles(ing.fecha || '2024-09-21');
  return `${top('Inglés')}
  <div class="card"><h2>Tu certificado</h2>
    <form data-form="ingles">
      <label class="f"><span>Título</span><input type="text" name="titulo" value="${esc(ing.titulo)}"></label>
      <div class="grid2"><label class="f"><span>Fecha del examen</span><input type="date" name="fecha" value="${ing.fecha}"></label><label class="f"><span>Puntuación</span><input type="number" name="nota" value="${ing.nota ?? ''}"></label></div>
      <button class="btn block">Guardar</button></form>
  </div>
  <div class="card soft"><h3>Vigencia</h3><p class="small">El título tiene que ser de los <b>5 años anteriores al fin del plazo de solicitudes</b>. Con tu fecha, vale si ese plazo termina antes del <b>${fFecha(hasta, { day: 'numeric', month: 'long', year: 'numeric' })}</b>. Para la convocatoria de 2026–27 vas sobrada.</p></div>
  <div class="card"><h3>⚠️ Comprobar antes de inscribirte</h3>
    <p class="small">El Anexo IV de la convocatoria de 2025 lista “Cambridge: First Certificate of English (B2)” y “Advanced (C1)”. Tu certificado es del examen Advanced pero con resultado B2 (Level 1 Certificate in ESOL International, 177). Certifica B2 por Cambridge, pero el anexo no recoge literalmente ese caso.</p>
    <ul class="small"><li>Pregunta en el <a href="https://www.preparatic.org/foro/" target="_blank" rel="noopener">foro de Preparatic</a> si a alguien con Advanced-B2 se lo aceptaron.</li><li>Lee la nota informativa del tribunal sobre cómo validar títulos.</li><li>En el modelo 790, recuadro 27 A: “TITULACIÓN” solo si lo tienes claro. Si no, “PRESENCIAL” (apto con 785 TOEIC, nivel B2).</li></ul>
    <p class="tiny">Si el tribunal no lo acepta, te convoca a la prueba presencial, así que no te quedas fuera.</p>
  </div>`;
};

vistas.ajustes = () => {
  const aj = A(), u = db.usuario();
  return `${top('Ajustes')}
  <div class="card"><h3>Cuenta</h3><p class="small">${u ? esc(u.email) : db.sb ? 'Sin sesión' : 'Modo local (Supabase sin configurar en js/config.js)'}</p>
    <p class="tiny">Cambios sin subir: ${db.pendientesSync()} · ${navigator.onLine ? 'conectada' : 'sin conexión'}</p>
    <div class="row"><button class="btn grow" data-a="sync">🔄 Sincronizar</button>${u ? '<button class="btn grow" data-a="salir">Salir</button>' : ''}</div></div>
  <div class="card"><h3>Apariencia</h3><div class="seg" style="margin-top:8px">${[['auto', 'Auto'], ['light', 'Claro'], ['dark', 'Oscuro']].map(([k, t]) => `<button class="${(aj.tema || 'auto') === k ? 'on' : ''}" data-a="tema" data-v="${k}">${t}</button>`).join('')}</div></div>
  <div class="card"><h3>Telegram</h3>
    <p class="tiny">1) Crea tu bot con @BotFather y guarda el token en Supabase (ver README). 2) Escríbele a tu bot cualquier cosa. 3) Escribe a @userinfobot para saber tu chat id y pégalo aquí.</p>
    <label class="f"><span>Tu chat id</span><input type="text" inputmode="numeric" data-ajuste="telegram_chat_id" value="${esc(aj.telegram_chat_id)}"></label>
    <label class="f"><span>Hora del resumen diario</span><select data-ajuste="hora_resumen">${['07', '08', '09', '10', 'no'].map((h) => `<option value="${h}" ${(aj.hora_resumen || '08') === h ? 'selected' : ''}>${h === 'no' ? 'No enviar' : h + ':00'}</option>`).join('')}</select></label>
  </div>
  <div class="card"><h3>Planificación</h3>
    <label class="f"><span>Día en que empezaste</span><input type="date" data-ajuste="inicio" value="${aj.inicio}"></label>
    <label class="f"><span>Reparto de las vueltas (1.ª / 2.ª / repaso, %)</span><input type="text" data-ajuste="reparto" value="${(aj.reparto || []).map((x) => Math.round(x * 100)).join(' / ')}"></label>
  </div>
  <div class="card"><h3>Copia de seguridad</h3><p class="tiny">Tus datos ya están en Supabase. Esto es una copia extra en un fichero.</p>
    <div class="row"><button class="btn grow" data-a="exportar">⬇️ Exportar</button><label class="btn grow">⬆️ Importar<input type="file" accept="application/json" data-importar hidden></label></div></div>
  <p class="tiny" style="text-align:center">OposTIC · programa oficial BOE-A-2025-25938 · material de Preparatic (voluntario y gratuito)</p>`;
};

/* ===================== Hojas (formularios rápidos) ===================== */
const selTema = (n) => `<label class="f"><span>Tema</span><input type="number" name="tema" min="1" max="133" value="${n || ''}" placeholder="Opcional"></label>`;
const hojas = {
  lectura: (n) => abrirHoja(`<h2>📖 Lectura del tema ${n}</h2><p class="tiny">${esc(corto(n))}</p><form data-form="lectura" data-t="${n}">
    <label class="f"><span>¿Cuánto tiempo? (minutos, opcional)</span><input type="number" name="minutos" min="0" placeholder="90"></label>
    <button class="btn pri block">+1 lectura</button></form>`),
  repaso: (n) => abrirHoja(`<h2>🔁 Repaso del tema ${n}</h2><p class="small">${esc(corto(n))}</p><p class="tiny">Intenta recordar el índice y las ideas clave sin mirar. Luego compruébalo.</p>
    <div class="grid3"><button class="btn ok" data-a="repaso" data-t="${n}" data-nota="bien">Lo sé</button><button class="btn warn" data-a="repaso" data-t="${n}" data-nota="regular">Más o menos</button><button class="btn bad" data-a="repaso" data-t="${n}" data-nota="mal">No me acuerdo</button></div>
    ${N.notasDe(n).length || N.esquemasDe(n).length ? `<div class="card soft" style="margin-top:10px"><div class="small">Antes de puntuar, repasa lo que apuntaste:</div><div class="row" style="margin-top:8px"><a class="btn sm grow" href="#tema/${n}?s=notas" data-a="cerrar">✍️ ${N.notasDe(n).length} notas</a><a class="btn sm grow" href="#tema/${n}?s=esquemas" data-a="cerrar">🗺️ ${N.esquemasDe(n).length} esquemas</a></div></div>` : ''}
    <a class="btn block ghost" style="margin-top:8px" href="#tema/${n}" data-a="cerrar">Abrir el tema</a>`),
  error: (n) => abrirHoja(`<h2>📓 Nuevo error</h2><form data-form="error">${selTema(n)}
    <label class="f"><span>Concepto a repasar</span><input type="text" name="concepto" required placeholder="p. ej. Plazos del recurso de alzada"></label>
    <label class="f"><span>Detalle (qué pusiste, qué era)</span><textarea name="detalle"></textarea></label><button class="btn pri block">Guardar</button></form>`),
  pendiente: (n) => abrirHoja(`<h2>Añadir pendiente o nota</h2><form data-form="pendiente">
    <label class="f"><span>Tipo</span><select name="tipo"><option value="video">🎬 Vídeo que ver</option><option value="sesion">🎙️ Sesión / podcast</option><option value="mirar">🔍 Algo que mirar</option><option value="importante">❗ Importante</option><option value="duda">❓ Duda</option></select></label>
    <label class="f"><span>Qué</span><input type="text" name="texto" required></label>
    <label class="f"><span>Enlace (opcional)</span><input type="url" name="url" placeholder="https://"></label>${selTema(n)}<button class="btn pri block">Guardar</button></form>`),
  recurso: (n) => abrirHoja(`<h2>Añadir material al tema ${n}</h2><form data-form="recurso" data-t="${n}">
    <label class="f"><span>Tipo</span><select name="tipo"><option value="pdf">📄 PDF</option><option value="video">🎬 Vídeo</option><option value="sesion">🎙️ Sesión</option><option value="web">🔗 Web</option></select></label>
    <label class="f"><span>Título</span><input type="text" name="titulo" placeholder="Resumen tema ${n}"></label>
    <label class="f"><span>Enlace</span><input type="url" name="url" required placeholder="https://drive.google.com/…"></label><button class="btn pri block">Guardar</button></form>`),
  supuesto: () => abrirHoja(`<h2>🧩 Registrar supuesto</h2><form data-form="supuesto">
    <div class="grid2"><label class="f"><span>Fecha</span><input type="date" name="fecha" value="${hoyISO()}"></label><label class="f"><span>Volcado / tema</span><input type="text" name="titulo" placeholder="Volcado 2023 · opción B"></label></div>
    <label class="f"><span>Con quién</span><select name="origen"><option value="propio">Por mi cuenta</option><option value="preparador">Con el preparador (caso o subcaso)</option></select></label>
    <div class="grid2"><label class="f"><span>Minutos 1.ª parte</span><input type="number" name="min1" placeholder="240"></label><label class="f"><span>Minutos análisis</span><input type="number" name="min2" placeholder="60"></label>
    <label class="f"><span>Autoevaluación /50</span><input type="number" step="0.5" min="0" max="50" name="nota1"></label><label class="f"><span>Análisis /30</span><input type="number" step="0.5" min="0" max="30" name="nota2"></label></div>
    <label class="row small"><input type="checkbox" name="leido"> Lo he leído en voz alta (simulando el tribunal)</label>
    <label class="f" style="margin-top:8px"><span>Qué mejorar</span><textarea name="notas"></textarea></label><button class="btn pri block">Guardar</button></form>`),
  norma: () => abrirHoja(`<h2>⚖️ Añadir norma</h2><form data-form="norma"><label class="f"><span>Nombre</span><input type="text" name="nombre" required></label>
    <label class="f"><span>Identificador BOE (BOE-A-AAAA-NNNNN) — para vigilar cambios</span><input type="text" name="boe"></label>
    <label class="f"><span>O enlace</span><input type="url" name="url"></label><label class="f"><span>Temas</span><input type="text" name="temas" placeholder="45, 46"></label><button class="btn pri block">Guardar</button></form>`),
  suscripcion: () => {
    const aj = A(), u = db.usuario();
    const { SUPABASE_URL } = window.__cfg || {};
    const url = u && SUPABASE_URL ? `${SUPABASE_URL}/functions/v1/calendario?u=${u.id}&t=${aj.cal_token}` : null;
    abrirHoja(`<h2>Suscribir calendario</h2>${url ? `<p class="small">En Google Calendar (en el ordenador): <b>Otros calendarios → + → Desde URL</b> y pega:</p><input type="text" readonly value="${esc(url)}" onclick="this.select()"><button class="btn block" style="margin-top:8px" data-a="copiar" data-v="${esc(url)}">Copiar</button><p class="tiny">Necesita la función “calendario” desplegada (README). Google lo refresca cada pocas horas.</p>` : '<p class="small">Disponible cuando entres con tu cuenta y despliegues la función “calendario”.</p>'}`);
  },
};

/* ===================== Acciones ===================== */
const acciones = {
  cerrarFondo: (el, e) => { if (e.target === el) cerrarHoja(); },
  cerrar: () => cerrarHoja(),
  atras: () => (history.length > 1 ? history.back() : (location.hash = '#hoy')),
  timer: (el) => iniciarTimer(+el.dataset.t, el.dataset.tipo),
  pararTimer: () => hojaPararTimer(),
  descartarTimer: () => { localStorage.removeItem(TK); cerrarHoja(); render(); },
  pequeno: () => {
    const estados = E(), hoy = hoyISO();
    const venc = Object.values(estados).filter((e) => e.proximo_repaso && e.proximo_repaso <= hoy).sort((a, b) => a.proximo_repaso.localeCompare(b.proximo_repaso));
    const r = L.ritmo(A(), estados);
    const n = venc.length ? venc[0].tema : r.siguientes[0] || 28;
    iniciarTimer(n, venc.length ? 'repaso' : 'lectura', 25);
    location.hash = '#tema/' + n;
  },
  hojaLectura: (el) => hojas.lectura(+el.dataset.t),
  hojaRepaso: (el) => hojas.repaso(+el.dataset.t),
  hojaError: (el) => hojas.error(el.dataset.t),
  hojaPendiente: (el) => hojas.pendiente(el.dataset.t),
  hojaRecurso: (el) => hojas.recurso(+el.dataset.t),
  hojaSupuesto: () => hojas.supuesto(),
  hojaNorma: () => hojas.norma(),
  hojaTest: () => hojaTest(),
  hojaHoras: (el, e) => { e.preventDefault(); hojaHoras(); },
  hojaSuscripcion: () => hojas.suscripcion(),
  editarTest: (el) => hojaTest(db.uno('tests', el.dataset.id)),
  borrarTest: (el) => { if (confirm('¿Borrar este test?')) { db.borrar('tests', el.dataset.id); cerrarHoja(); } },
  borrar: (el) => { if (confirm('¿Borrar?')) db.borrar(el.dataset.col, el.dataset.id); },
  repaso: (el) => {
    const n = +el.dataset.t, nota = el.dataset.nota;
    const e = L.repasar(est(n), nota);
    setEst(n, e);
    db.guardar('sesiones', { fecha: new Date().toISOString(), tema: n, tipo: 'repaso', minutos: 0, nota });
    cerrarHoja(); toast(`${{ bien: '💪', regular: '👍', mal: '🌱' }[nota]} Próximo repaso: ${fFecha(e.proximo_repaso, { day: 'numeric', month: 'long' })}`);
  },
  prioridad: (el) => setEst(+el.dataset.t, { prioridad: +el.dataset.v }),
  togglePendiente: (el) => { const p = db.uno('pendientes', el.dataset.id); db.guardar('pendientes', { ...p, hecho: !p.hecho }); },
  toggleError: (el) => { const p = db.uno('errores', el.dataset.id); db.guardar('errores', { ...p, resuelto: !p.resuelto }); },
  vistoRecurso: (el, e) => { e.preventDefault(); e.stopPropagation(); const r = db.uno('recursos', el.dataset.id); db.guardar('recursos', { ...r, visto: !r.visto }); },
  normaRevisada: (el) => { const x = db.uno('normativa', el.dataset.id); db.guardar('normativa', { ...x, revisada: hoyISO(), cambio: false }); toast('Marcada como revisada'); },
  avisosLeidos: () => db.todos('avisos').filter((a) => !a.leido).forEach((a) => db.guardar('avisos', { ...a, leido: true })),
  modo: (el) => { db.guardar('ajustes', { ...A(), modo: el.dataset.v }); toast('Plan recalculado para «' + L.MODOS[el.dataset.v].nombre + '»'); },
  tema: (el) => { db.guardar('ajustes', { ...A(), tema: el.dataset.v }); aplicarTema(el.dataset.v); },
  emoji: (el) => { const f = el.closest('form'); f[el.dataset.campo].value = el.dataset.v; f.querySelectorAll(`[data-campo=${el.dataset.campo}]`).forEach((b) => b.classList.toggle('on', b === el)); },
  simEmpezar: () => { localStorage.setItem('opostic:sim', JSON.stringify({ inicio: Date.now(), hechas: 0 })); render(); },
  simMas: (el) => { const s = JSON.parse(localStorage.getItem('opostic:sim')); s.hechas = Math.max(0, Math.min(130, s.hechas + +el.dataset.v)); localStorage.setItem('opostic:sim', JSON.stringify(s)); render(); },
  simFin: () => {
    const s = JSON.parse(localStorage.getItem('opostic:sim')); localStorage.removeItem('opostic:sim');
    location.hash = '#tests';
    setTimeout(() => hojaTest({ fuente: 'Simulacro', minutos: Math.round((Date.now() - s.inicio) / 60000) }), 50);
  },
  ics: () => {
    const txt = L.generarICS(L.eventosPlan(A(), E()));
    descargar('oposicion-tic.ics', txt, 'text/calendar');
  },
  exportar: () => descargar(`opostic-copia-${hoyISO()}.json`, db.exportarJSON(), 'application/json'),
  sync: async () => { await db.sincronizar(); toast('Sincronizado'); render(); },
  salir: async () => { await db.salir(); render(); },
  copiar: (el) => { navigator.clipboard?.writeText(el.dataset.v); toast('Copiado'); },
  registrarse: async () => {
    const f = $('form[data-form=login]');
    try { await db.registrarse(f.email.value, f.password.value); toast('Cuenta creada. Si Supabase pide confirmar el email, revisa tu correo.'); }
    catch (e) { toast('No se pudo: ' + e.message); }
  },
};
function descargar(nombre, contenido, tipo) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([contenido], { type: tipo }));
  a.download = nombre; document.body.appendChild(a); a.click(); a.remove();
}

/* ===================== Formularios ===================== */
const val = (f) => Object.fromEntries(new FormData(f).entries());
const formularios = {
  login: async (f) => { try { await db.entrar(f.email.value, f.password.value); sembrar(); render(); } catch (e) { toast('No se pudo entrar: ' + e.message); } },
  sesion: (f) => {
    const v = val(f), tema = num(v.tema);
    db.guardar('sesiones', { fecha: new Date().toISOString(), tema, tipo: v.tipo, minutos: +v.minutos || 0 });
    if (tema && v.completa) { const e = est(tema); setEst(tema, L.primeraRevision({ ...e, lecturas: (e.lecturas || 0) + 1, ultima_lectura: hoyISO() })); }
    localStorage.removeItem(TK); cerrarHoja(); toast('¡Guardado! +' + (+v.minutos || 0) + ' XP');
  },
  lectura: (f) => {
    const n = +f.dataset.t, min = +f.minutos.value || 0, e = est(n);
    setEst(n, L.primeraRevision({ ...e, lecturas: (e.lecturas || 0) + 1, ultima_lectura: hoyISO() }));
    db.guardar('sesiones', { fecha: new Date().toISOString(), tema: n, tipo: 'lectura', minutos: min });
    cerrarHoja(); toast(`📖 Lectura ${(e.lecturas || 0) + 1} del tema ${n}. +50 XP`);
  },
  test: (f) => {
    const v = val(f), o = { id: f.dataset.id || undefined, fecha: v.fecha, fuente: v.fuente, temas: parseTemas(v.temas), notas: v.notas };
    ['aciertos', 'fallos', 'blancas', 'minutos', 'dudas2', 'dudas2_ok', 'dudas3', 'dudas3_ok', 'mlj', 'ac_a', 'fa_a', 'bl_a', 'ac_b', 'fa_b', 'bl_b'].forEach((k) => (o[k] = num(v[k])));
    if (o.ac_a != null || o.ac_b != null) { o.aciertos ??= (o.ac_a || 0) + (o.ac_b || 0); o.fallos ??= (o.fa_a || 0) + (o.fa_b || 0); o.blancas ??= (o.bl_a || 0) + (o.bl_b || 0); }
    if (!f.dataset.id) delete o.id;
    if ((o.dudas2_ok || 0) > (o.dudas2 || 0) || (o.dudas3_ok || 0) > (o.dudas3 || 0)) return toast('Las acertadas no pueden ser más que las dudas');
    db.guardar('tests', o);
    if (o.minutos) db.guardar('sesiones', { fecha: new Date().toISOString(), tema: o.temas.length === 1 ? o.temas[0] : null, tipo: 'test', minutos: o.minutos, test: true });
    cerrarHoja(); toast('🎯 Test guardado');
  },
  error: (f) => { const v = val(f); db.guardar('errores', { fecha: hoyISO(), tema: num(v.tema), concepto: v.concepto, detalle: v.detalle, resuelto: false }); cerrarHoja(); toast('📓 Anotado. Repasarlo es lo que más rinde.'); },
  pendiente: (f) => { const v = val(f); db.guardar('pendientes', { fecha: hoyISO(), tema: num(v.tema), tipo: v.tipo, texto: v.texto, url: v.url, hecho: false }); cerrarHoja(); },
  recurso: (f) => { const v = val(f); db.guardar('recursos', { tema: +f.dataset.t, tipo: v.tipo, titulo: v.titulo, url: v.url }); cerrarHoja(); },
  supuesto: (f) => {
    const v = val(f);
    db.guardar('supuestos', { fecha: v.fecha, titulo: v.titulo, min1: num(v.min1), min2: num(v.min2), nota1: num(v.nota1), nota2: num(v.nota2), leido: !!v.leido, notas: v.notas, origen: v.origen || 'propio' });
    db.guardar('sesiones', { fecha: new Date(v.fecha + 'T12:00').toISOString(), tema: null, tipo: 'supuesto', minutos: (num(v.min1) || 0) + (num(v.min2) || 0) });
    cerrarHoja(); toast('🧩 Supuesto registrado. +120 XP');
  },
  norma: (f) => { const v = val(f); db.guardar('normativa', { nombre: v.nombre, boe: v.boe.trim() || null, url: v.url, temas: parseTemas(v.temas) }); cerrarHoja(); },
  diario: (f) => { const v = val(f), fecha = f.dataset.fecha; db.guardar('diario', { id: 'd-' + fecha, fecha, energia: num(v.energia), animo: num(v.animo), nota: v.nota }); toast(+v.energia <= 2 ? '💜 Gracias por contarlo. Hoy vale con poco.' : '💜 Guardado'); },
  horas: (f) => { const aj = A(), m = f.dataset.modo, t = [0, 1, 2, 3, 4, 5, 6].map((d) => +f['d' + d].value || 0); db.guardar('ajustes', { ...aj, horas: { ...(aj.horas || {}), [m]: t } }); cerrarHoja(); toast('Horas guardadas'); },
  ingles: (f) => { const v = val(f); db.guardar('ajustes', { ...A(), ingles: { titulo: v.titulo, fecha: v.fecha, nota: num(v.nota) } }); toast('Guardado'); },
};

N.registrar({ vistas, acciones, formularios, ui: { abrirHoja, cerrarHoja, toast, top, vacio } });
P.registrar({ vistas, acciones, formularios, ui: { abrirHoja, cerrarHoja, toast, top, vacio } });

/* ===================== Router y eventos ===================== */
function ruta() {
  const h = location.hash.slice(1) || 'hoy';
  const [path, qs] = h.split('?');
  const [vista, ...args] = path.split('/');
  return { vista, args, q: Object.fromEntries(new URLSearchParams(qs || '')) };
}
let pendienteRender = false;
function render() {
  if (pendienteRender) return; pendienteRender = true;
  requestAnimationFrame(() => {
    pendienteRender = false;
    const { vista, args, q } = ruta();
    const necesitaLogin = db.sb && !db.usuario();
    const v = necesitaLogin ? 'login' : vistas[vista] ? vista : 'hoy';
    const app = $('#app');
    const enfocado = document.activeElement;
    // No repintar mientras escribes en un campo de la página (evita perder el foco)
    if (enfocado && app.contains(enfocado) && /INPUT|TEXTAREA|SELECT/.test(enfocado.tagName) && app.dataset.vista === v + location.hash) { pintarTimer(); return; }
    app.innerHTML = vistas[v](args, q);
    N.hidratar(app);
    app.dataset.vista = v + location.hash;
    document.body.dataset.vista = v; document.body.dataset.s = q.s || '';
    $('#tabs').style.display = v === 'login' ? 'none' : '';
    const tab = { tema: 'temas', simulacro: 'tests', errores: 'tests', supuestos: 'preparador' }[v] || v;
    document.querySelectorAll('#tabs a').forEach((a) => a.classList.toggle('on', a.dataset.tab === tab || (a.dataset.tab === 'mas' && !['hoy', 'temas', 'tests', 'preparador', 'plan'].includes(tab))));
    pintarTimer();
  });
}

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-a]');
  if (!el || !acciones[el.dataset.a]) return;
  if (el.tagName === 'A' && el.dataset.a !== 'cerrar') e.preventDefault();
  acciones[el.dataset.a](el, e);
});
document.addEventListener('submit', (e) => {
  const f = e.target.closest('form[data-form]'); if (!f) return;
  e.preventDefault(); formularios[f.dataset.form]?.(f);
});
document.addEventListener('input', (e) => {
  N.onInput(e);
  if (e.target.closest('form[data-form=test]')) previewTest();
  if (e.target.matches('[data-buscar]')) {
    const q = e.target.value.trim().toLowerCase(), out = $('#busqueda');
    if (!q) { out.innerHTML = ''; return; }
    const res = Object.entries(TEMAS).filter(([n, t]) => n === q || t.toLowerCase().includes(q)).slice(0, 12);
    out.innerHTML = `<div class="card"><ul class="list">${res.map(([n]) => `<li><a class="tnum cell l1" href="#tema/${n}">${n}</a><a class="grow small" href="#tema/${n}">${esc(corto(+n))}</a></li>`).join('') || '<li class="tiny">Nada</li>'}</ul></div>`;
  }
});
document.addEventListener('change', (e) => {
  N.onChange(e);
  const t = e.target;
  if (t.dataset.ajuste) {
    let v = t.value;
    if (t.dataset.ajuste === 'reparto') { const p = v.split(/[\s/,;]+/).map(Number).filter((x) => x > 0); if (p.length !== 3) return toast('Pon tres números, ej. 55 / 30 / 15'); const s = p.reduce((a, b) => a + b, 0); v = p.map((x) => x / s); }
    db.guardar('ajustes', { ...A(), [t.dataset.ajuste]: v }); toast('Guardado');
  }
  if (t.dataset.campoTema) setEst(+t.dataset.t, { [t.dataset.campoTema]: t.type === 'number' ? num(t.value) : t.value });
  if (t.matches('[data-importar]') && t.files[0]) {
    t.files[0].text().then((txt) => { try { db.importarJSON(txt); toast('Copia importada'); } catch (err) { toast('Error: ' + err.message); } });
  }
});
window.addEventListener('hashchange', () => { cerrarHoja(); window.scrollTo(0, 0); render(); });
db.alCambiar(render);

// Reloj: cronómetro y simulacro sin repintar toda la página
setInterval(() => {
  const t = timer(), c = document.querySelector('[data-clock]');
  if (t && c) { const s = Math.floor((Date.now() - t.inicio) / 1000); c.textContent = `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; if (t.objetivo && s === t.objetivo * 60) { pintarTimer(); navigator.vibrate?.(300); } }
  const sc = document.querySelector('[data-sim-clock]'), s = JSON.parse(localStorage.getItem('opostic:sim') || 'null');
  if (sc && s) sc.textContent = fmtMS(Math.max(0, 120 * 60000 - (Date.now() - s.inicio)));
}, 1000);

/* ===================== Arranque ===================== */
(async () => {
  try { const c = await import('./config.js'); window.__cfg = c; } catch { /* */ }
  const r = await db.iniciar();
  if (r.modoLocal || r.usuario) { if (r.usuario) await db.sincronizar(); sembrar(); }
  aplicarTema(A().tema);
  render();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
