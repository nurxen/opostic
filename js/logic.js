// Lógica pura (sin DOM): repaso espaciado, notas, calibración, planificador, XP, .ics
import { BLOQUES, bloqueDe, ordenEstudio } from './temas.js';

export const DIA = 86400000;
export const hoyISO = (d = new Date()) => {
  const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return z.toISOString().slice(0, 10);
};
export const addDias = (iso, n) => hoyISO(new Date(new Date(iso + 'T12:00:00').getTime() + n * DIA));
export const diasEntre = (a, b) => Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / DIA);

/* ---------------- Repaso espaciado ----------------
   Tres botones: 'bien' (lo sé), 'regular' (más o menos), 'mal' (no me acuerdo).
   Intervalos pensados para 133 temas en ~9 meses: arrancan en 7 días tras la 1.ª lectura. */
export function primeraRevision(estado, fecha = hoyISO()) {
  if (estado.proximo_repaso) return estado;
  return { ...estado, intervalo: 7, facilidad: 2.0, proximo_repaso: addDias(fecha, 7) };
}

export function repasar(estado, nota, fecha = hoyISO()) {
  let iv = estado.intervalo || 7;
  let f = estado.facilidad || 2.0;
  if (nota === 'bien') { iv = Math.round(iv * f); f = Math.min(3.0, f + 0.15); }
  else if (nota === 'regular') { iv = Math.max(3, Math.round(iv * 1.2)); f = Math.max(1.3, f - 0.05); }
  else { iv = 2; f = Math.max(1.3, f - 0.25); }
  iv = Math.min(iv, 60);
  const racha = nota === 'bien' ? (estado.racha_bien || 0) + 1 : 0;
  return { ...estado, intervalo: iv, facilidad: +f.toFixed(2), proximo_repaso: addDias(fecha, iv),
    ultimo_repaso: fecha, ultima_nota: nota, racha_bien: racha, repasos: (estado.repasos || 0) + 1 };
}

/* ---------------- Tests y notas ---------------- */
export const neto = (ac, fa) => ac - fa / 3;

export function resumenTests(tests) {
  const r = { n: tests.length, preguntas: 0, ac: 0, fa: 0, bl: 0 };
  tests.forEach((t) => { r.ac += +t.aciertos || 0; r.fa += +t.fallos || 0; r.bl += +t.blancas || 0; });
  r.preguntas = r.ac + r.fa + r.bl;
  r.pct = r.preguntas ? r.ac / r.preguntas : null;
  r.netoPct = r.preguntas ? neto(r.ac, r.fa) / r.preguntas : null;
  return r;
}

// Parte de cada test: 'A', 'B' o 'mix'. Un simulacro puede traer el desglose A/B.
export function parteDeTest(t) {
  if (t.ac_a != null || t.ac_b != null) return 'mix';
  const temas = t.temas || [];
  if (!temas.length) return t.parte || 'mix';
  const partes = new Set(temas.map((n) => (n <= 27 ? 'A' : 'B')));
  return partes.size === 1 ? [...partes][0] : 'mix';
}

// Nota estimada 0–60 con el formato real (100 B + 30 A) a partir de tus tests recientes.
export function notaEstimada(tests, ultimos = 15) {
  const rec = [...tests].sort((a, b) => (b.fecha || '').localeCompare(a.fecha || '')).slice(0, ultimos);
  const agg = { A: { ac: 0, fa: 0, n: 0 }, B: { ac: 0, fa: 0, n: 0 } };
  for (const t of rec) {
    if (t.ac_a != null || t.ac_b != null) {
      agg.A.ac += +t.ac_a || 0; agg.A.fa += +t.fa_a || 0; agg.A.n += (+t.ac_a || 0) + (+t.fa_a || 0) + (+t.bl_a || 0);
      agg.B.ac += +t.ac_b || 0; agg.B.fa += +t.fa_b || 0; agg.B.n += (+t.ac_b || 0) + (+t.fa_b || 0) + (+t.bl_b || 0);
      continue;
    }
    const p = parteDeTest(t);
    if (p === 'mix') continue;
    const n = (+t.aciertos || 0) + (+t.fallos || 0) + (+t.blancas || 0);
    agg[p].ac += +t.aciertos || 0; agg[p].fa += +t.fallos || 0; agg[p].n += n;
  }
  const tasa = (x) => (x.n ? neto(x.ac, x.fa) / x.n : null);
  const tA = tasa(agg.A), tB = tasa(agg.B);
  if (tA == null && tB == null) {
    const r = resumenTests(rec);
    if (r.netoPct == null) return null;
    return { nota: +(60 * r.netoPct).toFixed(1), tA: null, tB: null, base: rec.length, aproximada: true };
  }
  const a = tA ?? tB, b = tB ?? tA;
  const nota = 60 * ((b * 100 + a * 30) / 130);
  return { nota: +Math.max(0, nota).toFixed(1), tA, tB, base: rec.length, aproximada: tA == null || tB == null,
    puntosA: +(a * 30).toFixed(1), puntosB: +(b * 100).toFixed(1) };
}

/* ---------------- Calibración de dudas ----------------
   Para cada test se apunta: dudas entre 2 / entre 3, y en cuántas tu opción favorita era la correcta. */
export function calibracion(tests) {
  const c = { d2: 0, d2ok: 0, d3: 0, d3ok: 0 };
  tests.forEach((t) => { c.d2 += +t.dudas2 || 0; c.d2ok += +t.dudas2_ok || 0; c.d3 += +t.dudas3 || 0; c.d3ok += +t.dudas3_ok || 0; });
  const p2 = c.d2 ? c.d2ok / c.d2 : null, p3 = c.d3 ? c.d3ok / c.d3 : null;
  return { ...c, p2, p3, ev2: p2 == null ? null : esperanza(p2), ev3: p3 == null ? null : esperanza(p3) };
}
// Valor esperado de contestar con probabilidad p de acertar (acierto +1, fallo −1/3)
export const esperanza = (p) => p - (1 - p) / 3;
export const TEORICO = { 2: esperanza(1 / 2), 3: esperanza(1 / 3), 4: esperanza(1 / 4) };
// Umbral: contestar compensa si p > 25 %
export const UMBRAL = 0.25;

/* ---------------- Estado de cada tema (mapa de calor) ---------------- */
export function statsPorTema(tests) {
  const m = {};
  for (const t of tests) {
    const temas = t.temas || [];
    if (temas.length !== 1) continue; // solo tests de un tema cuentan para el tema
    const n = temas[0];
    m[n] = m[n] || { ac: 0, fa: 0, bl: 0, tests: 0 };
    m[n].ac += +t.aciertos || 0; m[n].fa += +t.fallos || 0; m[n].bl += +t.blancas || 0; m[n].tests++;
  }
  for (const k in m) { const x = m[k]; x.n = x.ac + x.fa + x.bl; x.pct = x.n ? x.ac / x.n : null; }
  return m;
}

export function nivelTema(est = {}, st) {
  const lect = est.lecturas || 0;
  const pct = st && st.n >= 10 ? st.pct : null;
  if (lect === 0) return { clave: 'sin', txt: 'Sin leer' };
  if ((pct != null && pct < 0.5) || est.ultima_nota === 'mal') return { clave: 'flojo', txt: 'Flojo' };
  if (lect >= 2 && ((pct != null && pct >= 0.8) || (est.racha_bien || 0) >= 2)) return { clave: 'dominado', txt: 'Dominado' };
  if (lect >= 3) return { clave: 'l3', txt: 'Leído 3+' };
  return { clave: 'l' + lect, txt: 'Leído ' + lect };
}

/* ---------------- Planificador ---------------- */
export const MODOS = {
  full: { nombre: 'A tope', horas: [3.5, 6, 6, 6, 6, 4, 3.5] },     // D L M X J V S (getDay)
  trabajo: { nombre: 'Trabajando', horas: [3, 2.5, 2.5, 2.5, 2.5, 2, 3] },
  bajon: { nombre: 'Día flojo', horas: [2, 3, 3, 3, 3, 3, 2] },
};

export function horasDia(ajustes, iso) {
  const modo = ajustes.modo || 'full';
  const tabla = (ajustes.horas && ajustes.horas[modo]) || MODOS[modo].horas;
  const d = new Date(iso + 'T12:00:00').getDay();
  if ((ajustes.descanso || []).includes(d)) return 0;
  return +tabla[d] || 0;
}

export function horasHasta(ajustes, desde, hasta) {
  let h = 0;
  for (let d = desde; d <= hasta; d = addDias(d, 1)) h += horasDia(ajustes, d);
  return h;
}

// Fases: 1.ª vuelta, 2.ª vuelta y repaso final, repartidas entre hoy y la fecha del test.
export function fases(ajustes) {
  const ini = ajustes.inicio || hoyISO();
  const fin = ajustes.fecha_examen || '2027-07-15';
  const total = Math.max(diasEntre(ini, fin), 1);
  const r = ajustes.reparto || [0.55, 0.3, 0.15];
  const f1 = addDias(ini, Math.round(total * r[0]));
  const f2 = addDias(f1, Math.round(total * r[1]));
  return [
    { id: 1, nombre: '1.ª vuelta · lectura completa', desde: ini, hasta: f1 },
    { id: 2, nombre: '2.ª vuelta · estudio y tests', desde: addDias(f1, 1), hasta: f2 },
    { id: 3, nombre: 'Repaso final y simulacros', desde: addDias(f2, 1), hasta: fin },
  ];
}

export function faseActual(ajustes, hoy = hoyISO()) {
  const fs = fases(ajustes);
  return fs.find((f) => hoy >= f.desde && hoy <= f.hasta) || (hoy < fs[0].desde ? fs[0] : fs[2]);
}

// Cuántos temas necesitas por semana para cerrar la vuelta actual a tiempo (se recalcula a diario).
export function ritmo(ajustes, estados, hoy = hoyISO()) {
  const f = faseActual(ajustes, hoy);
  const objetivo = f.id === 1 ? 1 : f.id === 2 ? 2 : 3; // nº de lecturas que pide cada vuelta
  const pend = [];
  for (const n of ordenEstudio()) if (((estados[n] || {}).lecturas || 0) < objetivo) pend.push(n);
  const dias = Math.max(diasEntre(hoy, f.hasta) + 1, 1);
  const horas = horasHasta(ajustes, hoy, f.hasta);
  const semanas = dias / 7;
  return {
    fase: f, objetivo, pendientes: pend, diasRestantes: dias, horasDisponibles: +horas.toFixed(1),
    temasSemana: pend.length ? +(pend.length / semanas).toFixed(1) : 0,
    horasPorTema: pend.length ? +(horas / pend.length).toFixed(1) : null,
    temasHoy: pend.length && horasDia(ajustes, hoy) ? Math.max(1, Math.round(pend.length / Math.max(dias, 1) * (horasDia(ajustes, hoy) / mediaHoras(ajustes)))) : 0,
    siguientes: pend.slice(0, 5),
  };
}
const mediaHoras = (aj) => { const t = (aj.horas && aj.horas[aj.modo || 'full']) || MODOS[aj.modo || 'full'].horas; return t.reduce((a, b) => a + b, 0) / 7 || 1; };

// Horas planificadas por bloque (proporcional al nº de temas) frente a reales
export function horasPorBloque(ajustes, sesiones) {
  const fs = fases(ajustes);
  const total = horasHasta(ajustes, fs[0].desde, fs[2].hasta) * (1 - (ajustes.peso_supuesto ?? 0.15));
  const real = {};
  sesiones.forEach((s) => { if (!s.tema) return; const b = bloqueDe(s.tema).id; real[b] = (real[b] || 0) + (+s.minutos || 0) / 60; });
  return BLOQUES.map((b) => {
    const nt = b.hasta - b.desde + 1;
    return { ...b, temas: nt, planificadas: +(total * nt / 133).toFixed(0), reales: +(real[b.id] || 0).toFixed(1) };
  });
}

// Supuesto práctico: arranca tras unas semanas de base y luego alterna con el test
export function planSupuesto(ajustes, hoy = hoyISO()) {
  const ini = ajustes.inicio || hoyISO();
  const empieza = ajustes.supuesto_inicio || addDias(ini, 56);
  const fs = fases(ajustes);
  let porSemana = 0;
  if (hoy >= empieza) porSemana = hoy > fs[1].hasta ? 2 : 1;
  return { empieza, porSemana, activo: hoy >= empieza };
}

/* ---------------- Gamificación ---------------- */
export function xp(datos) {
  let x = 0;
  Object.values(datos.estados || {}).forEach((e) => { x += (e.lecturas || 0) * 50 + (e.repasos || 0) * 20; });
  (datos.sesiones || []).forEach((s) => { x += Math.round(+s.minutos || 0); });
  (datos.tests || []).forEach((t) => { x += 10 + (+t.aciertos || 0); });
  x += (datos.errores || []).length * 5 + (datos.diario || []).length * 5 + (datos.supuestos || []).length * 120;
  x += (datos.pendientes || []).filter((p) => p.hecho).length * 10;
  x += (datos.notas || []).length * 5 + (datos.esquemas || []).length * 40;
  return x;
}
export const nivel = (x) => { const n = Math.floor(Math.sqrt(x / 150)) + 1; const base = 150 * (n - 1) ** 2, sig = 150 * n ** 2; return { n, prog: (x - base) / (sig - base), falta: sig - x }; };

export function racha(datos, hoy = hoyISO()) {
  const dias = new Set();
  (datos.sesiones || []).forEach((s) => s.fecha && dias.add(s.fecha.slice(0, 10)));
  (datos.tests || []).forEach((t) => t.fecha && dias.add(t.fecha.slice(0, 10)));
  (datos.supuestos || []).forEach((t) => t.fecha && dias.add(t.fecha.slice(0, 10)));
  let r = 0, d = dias.has(hoy) ? hoy : addDias(hoy, -1);
  while (dias.has(d)) { r++; d = addDias(d, -1); }
  let mejor = 0, cur = 0; const ord = [...dias].sort();
  ord.forEach((x, i) => { cur = i && diasEntre(ord[i - 1], x) === 1 ? cur + 1 : 1; mejor = Math.max(mejor, cur); });
  return { actual: r, mejor, dias };
}

export function logros(datos) {
  const est = Object.values(datos.estados || {});
  const leidos = est.filter((e) => (e.lecturas || 0) >= 1).length;
  const horas = (datos.sesiones || []).reduce((a, s) => a + (+s.minutos || 0), 0) / 60;
  const preg = (datos.tests || []).reduce((a, t) => a + (+t.aciertos || 0) + (+t.fallos || 0) + (+t.blancas || 0), 0);
  const r = racha(datos);
  const bloqueCompleto = BLOQUES.some((b) => { for (let n = b.desde; n <= b.hasta; n++) if (!((datos.estados || {})[n] || {}).lecturas) return false; return true; });
  const L = [
    ['primer-paso', '🌱', 'Primer paso', 'Lee tu primer tema', leidos >= 1],
    ['diez', '📚', 'Diez de 133', '10 temas leídos', leidos >= 10],
    ['cuarto', '🧭', 'Un cuarto del camino', '34 temas leídos', leidos >= 34],
    ['mitad', '⛰️', 'Mitad del temario', '67 temas leídos', leidos >= 67],
    ['vuelta', '🏁', '1.ª vuelta completa', 'Los 133 temas leídos', leidos >= 133],
    ['bloque', '🧱', 'Bloque cerrado', 'Un bloque entero leído', bloqueCompleto],
    ['test1', '✍️', 'Primer test', 'Registra un test', (datos.tests || []).length >= 1],
    ['mil', '🎯', 'Mil preguntas', '1.000 preguntas hechas', preg >= 1000],
    ['cincomil', '🏹', 'Cinco mil', '5.000 preguntas hechas', preg >= 5000],
    ['racha7', '🔥', 'Semana en llamas', 'Racha de 7 días', r.mejor >= 7],
    ['racha30', '🌋', 'Mes imparable', 'Racha de 30 días', r.mejor >= 30],
    ['h50', '⏱️', '50 horas', '50 h registradas', horas >= 50],
    ['h300', '⌛', '300 horas', '300 h registradas', horas >= 300],
    ['errores', '📓', 'Cazadora de errores', '25 errores anotados', (datos.errores || []).length >= 25],
    ['supuesto', '🧩', 'Primer supuesto', 'Haz un supuesto práctico', (datos.supuestos || []).length >= 1],
    ['aprobado', '🏆', 'Aprobado en simulacro', 'Nota estimada ≥ 30', (notaEstimada(datos.tests || []) || {}).nota >= 30],
    ['diario', '💜', 'Me escucho', '14 días en el diario', (datos.diario || []).length >= 14],
    ['nota1', '✍️', 'Primera nota', 'Escribe una nota en un tema', (datos.notas || []).length >= 1],
    ['notas50', '🗂️', 'Cuaderno lleno', '50 notas escritas', (datos.notas || []).length >= 50],
    ['esq1', '🧠', 'Primer esquema', 'Haz un esquema visual', (datos.esquemas || []).length >= 1],
    ['esq20', '🗺️', 'Cartógrafa', '20 esquemas hechos', (datos.esquemas || []).length >= 20],
    ['dudas', '🔓', 'Sin dudas', 'Resuelve 10 dudas', (datos.notas || []).filter((n) => n.tipo === 'duda' && n.resuelta).length >= 10],
  ];
  return L.map(([id, icono, nombre, desc, ok]) => ({ id, icono, nombre, desc, ok: !!ok }));
}

/* ---------------- Calendario (.ics) ---------------- */
const icsFecha = (iso) => iso.replace(/-/g, '');
const icsTxt = (s) => String(s).replace(/[\\;,]/g, (m) => '\\' + m).replace(/\n/g, '\\n');
export function generarICS(eventos) {
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//OposTIC//ES', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:Oposición TIC A1'];
  const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  eventos.forEach((e, i) => {
    L.push('BEGIN:VEVENT', `UID:${e.uid || 'opos-' + i + '-' + icsFecha(e.fecha)}@opostic`, `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${icsFecha(e.fecha)}`, `DTEND;VALUE=DATE:${icsFecha(addDias(e.fecha, 1))}`,
      `SUMMARY:${icsTxt(e.titulo)}`);
    if (e.desc) L.push(`DESCRIPTION:${icsTxt(e.desc)}`);
    L.push('END:VEVENT');
  });
  L.push('END:VCALENDAR');
  return L.join('\r\n');
}

export function eventosPlan(ajustes, estados) {
  const ev = [];
  fases(ajustes).forEach((f) => {
    ev.push({ fecha: f.desde, titulo: '▶ Empieza: ' + f.nombre, uid: 'fase-ini-' + f.id });
    ev.push({ fecha: f.hasta, titulo: '⏹ Fecha tope: ' + f.nombre, uid: 'fase-fin-' + f.id });
  });
  ev.push({ fecha: ajustes.fecha_examen || '2027-07-15', titulo: '🎯 Examen tipo test (fecha objetivo)', uid: 'examen' });
  const sp = planSupuesto(ajustes);
  ev.push({ fecha: sp.empieza, titulo: '🧩 Empezar supuestos prácticos', uid: 'supuesto-ini' });
  Object.entries(estados).forEach(([n, e]) => {
    if (e.proximo_repaso) ev.push({ fecha: e.proximo_repaso, titulo: `🔁 Repasar tema ${n}`, uid: `rep-${n}-${e.proximo_repaso}` });
  });
  return ev;
}

/* ---------------- Inglés ---------------- */
// El título vale si se obtuvo como máximo 5 años antes del fin del plazo de solicitudes.
export function vigenciaIngles(fechaTitulo) {
  const d = new Date(fechaTitulo + 'T12:00:00');
  d.setFullYear(d.getFullYear() + 5);
  return hoyISO(d);
}
