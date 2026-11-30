// Preparación del supuesto práctico con preparador (A1 + GSI; TAI opcional)
// Contenido fijo: información recopilada a 30/11/2026. Los enlaces privados (Zoom, Telegram, Drive, contacto)
// NO están en el código: los pega la usuaria y se guardan solo en su Supabase (colección "preparador").
import * as db from './db.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const hoyISO = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const fLarga = (iso) => new Date(iso + 'T12:00:00').toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' });
const ACTUALIZADO = '30/11/2026';
let ui = {};

/* ===================== Estados de cada dato ===================== */
export const ESTADOS = {
  ok: { ic: '✅', nombre: 'Confirmado', cls: 'ok' },
  pend: { ic: '⏳', nombre: 'Pendiente', cls: 'warn' },
  est: { ic: '🔮', nombre: 'Estimación', cls: 'est' },
};
const ORDEN_EST = ['pend', 'ok', 'est']; // tocar un pendiente lo pasa a confirmado
// La usuaria puede cambiar el estado de un dato (p. ej. cuando el preparador confirme algo)
const override = (id) => db.uno('preparador', 'st-' + id);
const estadoDe = (id, def) => (override(id) || {}).estado || def;
const notaDe = (id) => (override(id) || {}).nota || '';

function chipEstado(id, def) {
  const e = ESTADOS[estadoDe(id, def)];
  const cambiado = estadoDe(id, def) !== def;
  return `<button class="est-chip ${e.cls}" data-a="prepEstado" data-id="${id}" data-def="${def}" title="Toca para cambiar">${e.ic} ${e.nombre}${cambiado ? ' ·✎' : ''}</button>`;
}
// Un dato: [id, estado por defecto, texto (HTML simple), fuente]
function dato([id, def, txt, fuente]) {
  if (fuente && /^\d{4}-/.test(fuente)) fuente = '';
  const nota = notaDe(id);
  return `<li class="dato"><div class="grow"><div class="small">${txt}</div>${fuente ? `<div class="tiny">Fuente: ${fuente}</div>` : ''}${nota ? `<div class="dato-nota">✎ ${esc(nota)}</div>` : ''}</div>
    <div class="dato-acc">${chipEstado(id, def)}<button class="btn sm ghost" data-a="prepNota" data-id="${id}" title="Añadir una nota">✎</button></div></li>`;
}
const lista = (datos) => `<ul class="list datos">${datos.map(dato).join('')}</ul>`;
const leyenda = `<div class="leyenda-est">${Object.values(ESTADOS).map((e) => `<span class="est-chip ${e.cls} static">${e.ic} ${e.nombre}</span>`).join('')}<span class="tiny">Toca una etiqueta para cambiarla cuando se aclare.</span></div>`;

/* ===================== Horario (provisional) ===================== */
// dia: 0 domingo … 6 sábado
export const CLASES = [
  { dia: 1, ini: '18:00', fin: '20:00', grupo: 'GSI', que: 'Base del supuesto' },
  { dia: 2, ini: '18:00', fin: '20:00', grupo: 'GSI', que: 'Base del supuesto' },
  { dia: 2, ini: '22:00', fin: '00:00', grupo: 'A1', que: 'A1 específico' },
  { dia: 4, ini: '18:00', fin: '20:00', grupo: 'GSI', que: 'Base del supuesto' },
  { dia: 4, ini: '22:00', fin: '00:00', grupo: 'A1', que: 'A1 específico' },
  { dia: 5, ini: '18:00', fin: '20:00', grupo: 'GSI', que: 'Base del supuesto' },
  { dia: 6, ini: '16:00', fin: '18:00', grupo: 'A1', que: 'A1 específico' },
  { dia: 6, ini: '22:00', fin: '¿?', grupo: 'Golfa', que: 'Sesión golfa (GSI + A1): repaso, dudas, temas raros. Sin hora fija de fin (≥ 2 h)' },
  { dia: 0, ini: '16:00', fin: '18:00', grupo: 'A1', que: 'A1 específico' },
];
const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const INICIO_HORARIO = '2026-11-30';
const minutosClase = (c) => { if (c.fin === '¿?') return 120; const [a, b] = [c.ini, c.fin].map((h) => +h.slice(0, 2) * 60 + +h.slice(3)); return ((b || 1440) - a + 1440) % 1440 || 120; };

export function proximaClase(ahora = new Date()) {
  for (let k = 0; k < 8; k++) {
    const d = new Date(ahora.getTime() + k * 86400000);
    const iso = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    if (iso < INICIO_HORARIO) continue;
    const hm = ahora.getHours() * 60 + ahora.getMinutes();
    const del = CLASES.filter((c) => c.dia === d.getDay()).sort((a, b) => a.ini.localeCompare(b.ini));
    for (const c of del) {
      const ini = +c.ini.slice(0, 2) * 60 + +c.ini.slice(3);
      if (k > 0 || ini + minutosClase(c) > hm) return { ...c, fecha: iso, enCurso: k === 0 && ini <= hm, hoy: k === 0 };
    }
  }
  return null;
}

/* ===================== Contenido ===================== */
const PREPARADOR = [
  ['p-perfil', 'ok', 'Se presenta como funcionario <b>A1 TIC de la AGE</b> y da también la parte de <b>Derecho</b>.', 'presentación y chat'],
  ['p-grupos', 'ok', '<b>Tarifa plana</b>: pagando un grupo estás en los demás (A1, GSI y TAI).', 'presentación y conversación privada'],
  ['p-test', 'ok', 'Dice que <b>no cobra el test, solo el práctico</b>. El test se apoya en el grupo de TAI y en GSI.', 'extracto de GSI'],
  ['p-grab', 'ok', '<b>Todo se graba</b> y queda en Google Drive.', 'presentación y chat'],
  ['p-prueba', 'ok', '<b>Semana de prueba gratis</b> y sin compromiso.', 'chat y extracto de GSI'],
  ['p-prueba-fin', 'pend', '¿Cuándo <b>acaba tu semana de prueba</b> y cuándo sería el primer pago?', 'por preguntar'],
  ['p-contacto', 'ok', 'Contacto por <b>teléfono, Telegram o WhatsApp</b>. El móvil no quedó completo en la transcripción: guárdalo en «Enlaces privados».', 'presentación'],
  ['p-temario', 'ok', 'Puede facilitar <b>temario</b>. El de Preparatic le parece bastante bueno en teoría, con algún error (critica su diagrama de arquitectura lógica).', 'presentación'],
];
const METODO = [
  ['m-constr', 'ok', '<b>Constructivista y práctico desde el día 1</b>: teoría mínima, ejercicio enseguida y corrección en común (ejemplo: modelar una lavadora con casos de uso).', 'presentación'],
  ['m-entregar', 'ok', 'Hay que <b>entregar los ejercicios desde el día 1</b>.', 'presentación'],
  ['m-ciclicos', 'ok', '<b>Grupos cíclicos</b>: se dan vueltas al temario. Prioriza lo más preguntado y lo que él considera más importante; <b>no tocará temas que casi nunca caen</b> (reconoce que es una apuesta).', 'presentación y chat'],
  ['m-casos', 'ok', 'Con base: <b>4 casos prácticos al mes</b>. Sin base: <b>subcasos</b> (trozos de casos). Con nivel: formato avanzado. Un supuesto va con el bloque 3 y otro con el 4.', 'extracto de GSI (puede estar desactualizado)'],
  ['m-material', 'ok', 'Material: <b>resumen total del supuesto</b> y <b>plantillas</b> de cada tipo de ejercicio (p. ej. casos de uso: «solicitud que hace solicitante»).', 'extracto de GSI'],
  ['m-gsi', 'ok', '<b>GSI</b> cubre la base común: diagramas, dimensionamiento (p. ej. la wifi de un ayuntamiento), puntos de función, tecnologías emergentes e IA agéntica.', 'presentación'],
  ['m-a1', 'ok', '<b>A1</b> añade contratos y presupuestos (teoría y práctica), Unión Europea, fondos, subvenciones y derecho desde cero. El derecho se enfoca al informe ejecutivo, al test y a la UE.', 'presentación'],
  ['m-golfa', 'ok', '<b>Sesión golfa</b>: repaso, consolidación, dudas y temas poco habituales (multiplicadores de Mark II, puntos de casos de uso). En general no es contenido nuevo.', 'presentación'],
  ['m-tai', 'ok', '<b>TAI</b> (opcional) refuerza informática y derecho básicos. Ejemplos que dice que han caído en A1: prefijos, IPv6, niveles de aislamiento.', 'presentación'],
  ['m-nivelacion', 'ok', 'El <b>vídeo de nivelación del 09/11</b> pone GSI pero vale igual para A1: mismos diagramas y una prueba de concepto del <b>modelo de Albrecht</b> (o métricas de esfuerzo alternativas), que suele pedirse en A1.', 'chat'],
  ['m-informe', 'est', 'Informe ejecutivo («resumen pormenorizado» en las bases): según él, promoción interna no lo hace.', 'opinión del preparador'],
];
const DURACION = [
  ['d-supuesto', 'est', '<b>Supuesto</b>: entre <b>4 y 6 meses</b>. GSI da una vuelta en unos 4,5 meses, en paralelo con lo propio de A1.', 'según el preparador'],
  ['d-test', 'est', '<b>Test</b>: una vuelta con garantías mínimas en unos <b>6 meses</b>; completa, «millones de años». Los grupos van a «por el turrón».', 'según el preparador'],
  ['d-aprob', 'est', 'Aprobados: habló de un <b>15–20 %</b>. Cifra suya, no verificada.', 'según el preparador'],
  ['d-espec', 'est', '<b>Especialidades</b> (macrodatos/ciencia del dato, IA, ciberseguridad): dice que prepara las tres. Sin información hasta la convocatoria; cree que un cambio de gobierno podría anularlas o reducir plazas.', 'opinión del preparador'],
  ['d-notas', 'est', 'Conservar nota si cambia el temario: cree que cambiar unos pocos temas no es sustantivo; sí lo sería cambiar el tipo de examen o el formato. <b>Hay que comprobarlo en las bases.</b>', 'opinión del preparador'],
];
const HORARIO_DATOS = [
  ['h-provisional', 'pend', 'El horario de la presentación es <b>provisional y está a prueba</b>; podría mover TAI y adelantar A1.', 'presentación'],
  ['h-total', 'ok', '<b>A1: 8 h · GSI: 8 h + sesión golfa (≥ 2 h)</b>. Unas <b>18 h semanales</b>, como dijo en el chat («después de las dos primeras semanas serán 18»).', 'presentación y chat'],
  ['h-golfa', 'ok', 'La sesión golfa pasa de las 21:30 a las <b>22:00</b>.', 'presentación'],
  ['h-tai', 'pend', '<b>TAI</b> (opcional): 12 h semanales. «Todos los días a las 8» (parece 20:00), salvo miércoles y sábado a las 18:00. <b>Confirma los días.</b> Con los tres grupos, ~30 h.', 'transcripción'],
  ['h-maratones', 'pend', 'El chat hablaba de <b>maratones el 5-6 y 12-13/12</b> en lugar de las clases entre semana, y de una posible clase el <b>miércoles 2/12</b>. La presentación no lo menciona.', 'chat vs presentación'],
  ['h-6horas', 'pend', 'Al principio de la transcripción se oye «6 horas a la semana, 40 al mes»: no cuadra con el resto, puede ser un error.', 'transcripción'],
];
const TARIFAS = [
  { c: 'Al mes', a: '152 €', b: '142 €' },
  { c: 'Al mes con PayPal', a: '132 €', b: '122 €' },
  { c: 'Continuidad si no apruebas a la primera', a: '20 €/mes', b: '50 €/mes' },
  { c: 'Asistencia jurídica para siempre', a: 'Sí', b: 'No' },
];
const TARIFAS_DATOS = [
  ['t-imagen', 'ok', 'Precios de la <b>imagen de tarifas</b>. Las tarifas incluyen los tres grupos (A1, GSI y TAI).', 'imagen y presentación'],
  ['t-paypal', 'ok', 'El precio con PayPal se aplica a <b>cada modalidad</b>.', 'presentación'],
  ['t-incluye', 'ok', 'Ambas incluyen clases en directo, materiales, dudas y seguimiento, simulacros y planificación.', 'imagen'],
  ['t-10h', 'ok', 'La imagen dice 10 h semanales (40 al mes; 3,80 y 3,55 €/h sin PayPal), pero en el chat: «<b>no hagáis caso a lo de 10 horas</b>», serán 18.', 'chat'],
  ['t-2e', 'est', '«En la combinación más económica sale a 2 €/hora».', 'según el preparador'],
  ['t-cond', 'ok', 'Condiciones de la continuidad: <b>asistencia razonable</b>, hacer las tareas, pagos al día y <b>presentarse de verdad al examen</b>.', 'presentación'],
  ['t-cond-def', 'pend', '¿Qué es exactamente «asistencia razonable»? ¿Qué cubre la continuidad si cambia el examen?', 'por preguntar'],
  ['t-juridica', 'pend', 'Asistencia jurídica: hace seguimiento y ayuda a buscar y controlar abogado, pero <b>no puede actuar en juicio</b>. <b>Pide el alcance por escrito.</b>', 'presentación'],
  ['t-escrito', 'pend', 'Pedir por escrito: condiciones, factura, baja, protección del pago por PayPal y alcance de la asistencia jurídica.', 'por preguntar'],
];
// Fechas: [id, estado, fecha ISO o null, texto, fuente]
const FECHAS = [
  ['f-nivel', 'ok', '2026-11-09', 'Vídeo de nivelación 1 de GSI (vale para A1: diagramas y modelo de Albrecht). <b>Por ver si no lo has visto.</b>', 'chat'],
  ['f-present', 'ok', '2026-11-28', 'Sáb 16:00 · <b>Presentación del grupo A1</b>. La grabación está en el grupo de Telegram.', 'chat'],
  ['f-28', 'pend', '2026-11-28', 'Sáb 17:00 · Clase anunciada en la presentación. <b>Pide la grabación</b> si no la tienes.', 'presentación'],
  ['f-29', 'pend', '2026-11-29', 'Dom 16:00 · Clase anunciada en la presentación, pero el chat decía que ese domingo <b>se libraba</b>. Pide la grabación si la hubo.', 'presentación vs chat'],
  ['f-30', 'pend', '2026-11-30', 'Lun 18:00 · <b>GSI</b> según el horario de la presentación. Confirma el enlace y que tienes la semana de prueba.', 'presentación'],
  ['f-2', 'pend', '2026-12-02', 'Mié · Posible clase para ir empezando con materia («ya lo hablaremos»).', 'chat'],
  ['f-5', 'pend', '2026-12-05', 'Sáb-dom 5-6/12 · Posible <b>maratón</b> en lugar de las clases entre semana.', 'chat'],
  ['f-12', 'pend', '2026-12-12', 'Sáb-dom 12-13/12 · Posible <b>maratón</b>.', 'chat'],
  ['f-conv', 'est', '2026-12-31', '<b>Convocatoria de la oferta de 2026</b> (300 plazas libres): no publicada a 30/11; se espera antes de fin de año.', 'búsqueda del 30/11'],
  ['f-plazo', 'est', null, '<b>Plazo de solicitudes</b>: unos 20 días hábiles desde la publicación (en 2025: BOE 18/12 → cierre 20/01). Tu título de inglés tiene que estar antes de que acabe.', 'convocatoria anterior'],
  ['f-examen', 'est', '2027-07-15', '<b>Primer examen</b>: hacia el verano de 2027 si repite el ritmo anterior (~7 meses). No es oficial.', 'estimación'],
];
const OFICIAL = [
  ['o-ant', 'ok', 'Convocatoria anterior: BOE <b>18/12/2025</b>, solicitudes hasta el <b>20/01/2026</b>, primer examen el <b>16/07/2026</b>. Ya no puedes entrar en ella.', 'BOE-A-2025-25938'],
  ['o-formato', 'ok', 'Último examen: test de hasta 130 preguntas en 120 min (−1/3, mínimo 30/60); supuesto hasta 4 h (mín. 25/50) y análisis hasta 1 h (mín. 15/30), con lectura ante el tribunal; inglés apto/no apto. 133 temas.', 'bases 2025'],
  ['o-espec', 'pend', 'El Ministerio anunció especialidades (IA, ciberseguridad y ciencia del dato). <b>Pueden cambiar pruebas o temario</b>: hay que leer las nuevas bases.', 'anuncio del Ministerio'],
  ['o-vigilar', 'ok', 'Vigilar el <b>BOE</b> y la <b>sede del INAP</b>. La función programada de la app ya avisa si el BOE publica algo de este cuerpo.', ''],
];
const INGLES = [
  ['i-bases', 'ok', 'Bases 2025: un título del <b>Anexo IV de nivel B2 o superior</b> sustituye el examen. Máximo <b>5 años</b> de antigüedad respecto al fin del plazo de solicitudes. Sin título, puedes hacer el examen.', 'bases 2025'],
  ['i-tuyo', 'pend', 'Tu certificado (Cambridge, examen Advanced con resultado B2, 21/09/2024) está en fecha, pero el Anexo IV no recoge literalmente ese caso. <b>Confírmalo antes de inscribirte.</b>', 'apartado Inglés de la app'],
  ['i-aptis', 'est', 'Consejo del grupo: sacarlo <b>antes de que cierre el plazo</b>. <b>APTIS</b> les parece la opción más barata y fácil; tasas de <b>95 €</b> (precio no verificado).', 'chat del grupo'],
  ['i-plazas', 'est', 'Al publicarse la convocatoria, <b>las plazas de examen se agotan</b> enseguida (hubo gente que viajó 500 km).', 'chat del grupo'],
  ['i-anexo', 'pend', 'Antes de pagar: comprueba en el anexo <b>qué modalidad de APTIS se admite</b> y <b>cuándo entregan el certificado</b>.', ''],
];
const CONSEJOS = [
  { g: '🎯 Test', items: [
    ['c-2', 'ok', 'Si descartas bien 2 de 4, <b>contesta</b>: con −1/3 la ganancia esperada es +1/3. Entre las 2 restantes, sin pistas, al azar (p. ej. par/impar). Tu calibración de dudas en <a href="#tests">Tests</a> te dice si te compensa.', 'presentación'],
    ['c-siempre', 'ok', 'Desconfía de «<b>siempre</b>», «<b>nunca</b>», «<b>solamente</b>/exclusivamente». Es una pista, no una regla.', 'presentación'],
    ['c-daypo', 'ok', 'Haz tus propios test en <a href="https://www.daypo.com/" target="_blank" rel="noopener">Daypo</a> <b>inventando tú las respuestas falsas</b>. Las preguntas recientes hechas con IA delatan menos los distractores.', 'presentación'],
    ['c-amplio', 'ok', 'El test es la parte más amplia: materia que no entra en el supuesto, datos del INE y preguntas jurídicas difíciles (algunas de jurisprudencia).', 'presentación'],
  ] },
  { g: '📚 Estudio', items: [
    ['c-dia1', 'ok', '<b>Ejercicios desde el día 1</b>.', 'presentación'],
    ['c-temario', 'ok', 'Temario de Preparatic: bueno en general, con algún error. Apúntalos como nota ⚠️ en el tema.', 'presentación'],
    ['c-stats', 'pend', 'Se habló de sacar estadísticas de los temas más preguntados con una IA y revisarlas con otras; <b>no dio cifras</b>. Cuando las tengas, ponlas en cada tema («preguntas que suele aportar»).', 'presentación'],
  ] },
  { g: '🤖 IA', items: [
    ['c-ia', 'ok', 'Revisa lo que diga una IA <b>con otra</b>, y <b>lo legal siempre con el BOE</b>.', 'presentación'],
  ] },
];
// Dudas para el preparador: [id, pregunta]
const DUDAS = [
  ['q-horario', '¿El horario de la presentación se aplica ya esta semana? ¿Y los maratones y la clase del miércoles 2?'],
  ['q-grab', '¿Dónde están las grabaciones del 28 y 29/11?'],
  ['q-tai', '¿Qué días hay clase de TAI?'],
  ['q-prueba', '¿Cuándo acaba mi semana de prueba y cuándo sería el primer pago?'],
  ['q-escrito', '¿Me pasas por escrito condiciones, factura, baja, protección en el pago por PayPal y alcance de la asistencia jurídica?'],
  ['q-continuidad', '¿Qué es «asistencia razonable»? ¿Qué cubre la continuidad si cambia el examen?'],
  ['q-29', '¿El domingo 29 hubo clase o se libraba?'],
  ['q-6h', '¿Lo de «6 horas a la semana, 40 al mes» del principio era un error?'],
];
const URGENTE = [
  ['u-gsi', 'pend', '<b>Hoy, lunes 30/11, a las 18:00: GSI</b> según el horario de la presentación. Confirma el enlace y que tienes la semana de prueba.', 'presentación', '2026-11-30'],
  ['u-grab', 'pend', 'Pide las <b>grabaciones</b> que te falten (sáb 28/11 17:00 y dom 29/11 16:00).', ''],
  ['u-ingles', 'pend', 'Revisa el <b>inglés</b> y vigila el BOE y la sede del INAP.', ''],
];

/* ===================== Enlaces privados (solo en tu Supabase) ===================== */
const PRIV = [
  ['nombre', 'Nombre del preparador', 'text', ''],
  ['telegram', 'Grupo de Telegram de preentrada', 'url', 'https://t.me/+…'],
  ['zoom', 'Sala de Zoom (enlace)', 'url', 'https://…zoom.us/j/…'],
  ['zoom_id', 'ID de reunión', 'text', ''],
  ['zoom_pass', 'Contraseña de Zoom', 'text', ''],
  ['drive', 'Carpeta de Drive con las grabaciones', 'url', 'https://drive.google.com/…'],
  ['drive_gsi', 'Clases de muestra de GSI (Drive)', 'url', 'https://drive.google.com/…'],
  ['contacto', 'Teléfono / WhatsApp', 'text', ''],
];
const priv = () => db.uno('preparador', 'privado') || {};

/* ===================== Vista ===================== */
const PESTANAS = [['inicio', '📍 Semana'], ['horario', '🗓️ Horario'], ['fechas', '📆 Fechas'], ['tarifas', '💶 Tarifas'], ['metodo', '🎓 Preparador'], ['ingles', '🇬🇧 Inglés'], ['consejos', '💡 Consejos'], ['dudas', '❓ Dudas']];

// Clases del horario para un día, con si ya las has registrado (nunca se marcan solas)
export function clasesDelDia(iso) {
  if (iso < INICIO_HORARIO) return [];
  const d = new Date(iso + 'T12:00:00').getDay();
  const hechas = db.todos('sesiones').filter((s) => s.tipo === 'clase' && (s.fecha_clase || (s.fecha || '').slice(0, 10)) === iso);
  return CLASES.filter((c) => c.dia === d).sort((a, b) => a.ini.localeCompare(b.ini))
    .map((c) => ({ ...c, fecha: iso, hecha: hechas.some((s) => s.grupo === c.grupo) }));
}
const addDias = (iso, n) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const lunesDe = (iso) => addDias(iso, -((new Date(iso + 'T12:00:00').getDay() + 6) % 7));
const nombreGrupo = (g) => (g === 'Golfa' ? 'Sesión golfa' : g);
const btnClase = (c) => c.hecha ? '<span class="badge ok">✅ Hecha</span>'
  : `<button class="btn sm" data-a="prepClase" data-grupo="${c.grupo}" data-fecha="${c.fecha}" data-min="${minutosClase(c)}">✓ Fui</button>`;

export function semanaClases(hoy = hoyISO()) {
  const lun = lunesDe(hoy), dias = [];
  for (let k = 0; k < 7; k++) { const iso = addDias(lun, k); dias.push({ iso, cs: clasesDelDia(iso) }); }
  const total = dias.reduce((a, d) => a + d.cs.length, 0), hechas = dias.reduce((a, d) => a + d.cs.filter((c) => c.hecha).length, 0);
  return { dias, total, hechas };
}
function tiraSemana(hoy = hoyISO()) {
  const { dias, total, hechas } = semanaClases(hoy);
  return `<div class="row between"><h2>Esta semana</h2>${chipEstado('h-provisional', 'pend')}</div><div class="tiny">${hechas}/${total} clases registradas</div>
  <div class="semana">${dias.map(({ iso, cs }) => {
    const nd = new Date(iso + 'T12:00:00');
    return `<div class="s-dia ${iso === hoy ? 'hoy' : ''} ${iso < hoy ? 'pasado' : ''}"><div class="s-cab"><span>${DIAS[nd.getDay()].slice(0, 2)}</span><b>${nd.getDate()}</b></div>
      ${cs.map((c) => `<button class="s-clase g-${c.grupo.toLowerCase()} ${c.hecha ? 'hecha' : ''}" data-a="prepClase" data-grupo="${c.grupo}" data-fecha="${c.fecha}" data-min="${minutosClase(c)}" title="${esc(c.que)}">${c.hecha ? '✓ ' : ''}${c.grupo === 'Golfa' ? '🌙' : c.grupo}<i>${c.ini}</i></button>`).join('') || '<span class="s-libre">—</span>'}</div>`;
  }).join('')}</div>
  <p class="tiny" style="margin:6px 0 0">Toca una clase cuando hayas ido o visto la grabación para registrarla.</p>`;
}

function seccionInicio() {
  const p = priv(), pc = proximaClase(), hoy = hoyISO();
  const abiertas = [...DUDAS.filter(([id]) => !(db.uno('preparador', 'duda-' + id) || {}).resuelta).map(([, q]) => q), ...db.todos('preparador').filter((x) => x.tipo === 'duda' && !x.resuelta).map((x) => x.texto)];
  const clases = db.todos('sesiones').filter((s) => s.tipo === 'clase');
  const hClases = clases.reduce((a, s) => a + (+s.minutos || 0), 0) / 60;
  const sup = db.todos('supuestos').filter((s) => s.origen === 'preparador');
  const deHoy = clasesDelDia(hoy);
  const enlace = (k, ic, txt) => (p[k] ? `<a class="pill-link" href="${esc(p[k])}" target="_blank" rel="noopener"><span>${ic}</span><span class="grow small">${txt}</span>›</a>` : '');
  const hayEnlaces = PRIV.some(([k]) => p[k]);
  const urgentes = URGENTE.filter((u) => !u[4] || hoy <= u[4]);
  return `
  ${pc ? `<div class="card hero"><div class="tiny">${pc.enCurso ? '🔴 En curso' : 'Próxima clase'} · horario provisional</div><h2 style="color:#fff;margin:4px 0">${esc(nombreGrupo(pc.grupo))} · ${pc.hoy ? 'hoy' : fLarga(pc.fecha)} ${pc.ini}${pc.fin !== '¿?' ? '–' + pc.fin : ''}</h2><div class="tiny">${esc(pc.que)}</div>
    <div class="row wrap" style="margin-top:10px">${p.zoom ? `<a class="btn white sm" href="${esc(p.zoom)}" target="_blank" rel="noopener">🎥 Entrar a Zoom</a>${p.zoom_id ? `<span class="tiny">ID ${esc(p.zoom_id)}${p.zoom_pass ? ' · clave ' + esc(p.zoom_pass) : ''}</span>` : ''}` : '<button class="btn white sm" data-a="prepPrivado">🔒 Añadir enlace de Zoom</button>'}</div></div>` : ''}
  ${deHoy.length ? `<div class="card clases-hoy"><h2>Clases de hoy</h2><ul class="list">${deHoy.map((c) => `<li><span class="h-clase g-${c.grupo.toLowerCase()} mini"><b>${c.grupo === 'Golfa' ? '🌙' : c.grupo}</b></span><div class="grow small"><b>${c.ini}${c.fin !== '¿?' ? '–' + c.fin : ''}</b> · ${esc(c.que)}</div>${btnClase(c)}</li>`).join('')}</ul></div>` : ''}
  <div class="card">${tiraSemana(hoy)}</div>
  <div class="grid2" style="margin-bottom:12px">
    <button class="btn pri" data-a="prepClase">🎓 Registrar clase</button>
    <button class="btn" data-a="hojaSupuesto">🧩 Registrar supuesto</button>
  </div>
  <div class="grid3" style="margin-bottom:12px">
    <div class="kpi"><b>${clases.length}</b><span>clases · ${hClases.toFixed(0)} h</span></div>
    <a class="kpi" href="#supuestos" style="color:var(--tx)"><b>${sup.length}</b><span>supuestos con él</span></a>
    <a class="kpi" href="#preparador?s=dudas" style="color:var(--tx)"><b>${abiertas.length}</b><span>dudas abiertas</span></a>
  </div>
  ${abiertas.length ? `<div class="card"><div class="row between"><h2>❓ Para preguntarle</h2><a class="tiny" href="#preparador?s=dudas">Ver todas ›</a></div>
    <ul class="list">${abiertas.slice(0, 3).map((q) => `<li class="small">${esc(q)}</li>`).join('')}</ul>
    <button class="btn block" style="margin-top:6px" data-a="prepMensaje">📋 Copiar mensaje con las ${abiertas.length} dudas</button></div>` : ''}
  ${urgentes.length ? `<div class="card"><h2>🚨 Lo urgente</h2>${lista(urgentes)}</div>` : ''}
  <div class="card"><div class="row between"><h2>🔒 Enlaces privados</h2><button class="btn sm" data-a="prepPrivado">${hayEnlaces ? '✏️ Editar' : '+ Añadir'}</button></div>
    ${hayEnlaces ? `<div style="margin-top:8px">${enlace('zoom', '🎥', 'Sala de Zoom' + (p.zoom_id ? ' · ID ' + esc(p.zoom_id) : ''))}${enlace('telegram', '✈️', 'Grupo de Telegram de preentrada')}${enlace('drive', '🗂️', 'Grabaciones (Drive)')}${enlace('drive_gsi', '🎬', 'Clases de muestra de GSI')}${p.contacto ? `<div class="pill-link"><span>📞</span><span class="grow small">${esc(p.nombre || 'Preparador')} · ${esc(p.contacto)}</span></div>` : ''}</div>`
      : '<p class="small muted">Zoom, Telegram, Drive y contacto. Pégalos aquí una vez: se guardan solo en tu cuenta de Supabase, no en el código público de GitHub.</p>'}</div>
  <p class="tiny">Información de referencia (horario, fechas, tarifas…) en las pestañas de arriba. Actualizado el ${ACTUALIZADO}.</p>`;
}

function seccionHorario() {
  const hoyDia = new Date().getDay(), hoy = hoyISO();
  const clasesHoy = db.todos('sesiones').filter((s) => s.tipo === 'clase' && (s.fecha || '').startsWith(hoy));
  const porDia = [1, 2, 3, 4, 5, 6, 0].map((d) => ({ d, cs: CLASES.filter((c) => c.dia === d) }));
  const recientes = db.todos('sesiones').filter((s) => s.tipo === 'clase').sort((a, b) => (b.fecha || '').localeCompare(a.fecha || '')).slice(0, 8);
  return `<div class="card"><div class="row between"><h2>Semana tipo</h2>${chipEstado('h-provisional', 'pend')}</div>
    <div class="horario">${porDia.map(({ d, cs }) => `<div class="h-dia ${d === hoyDia ? 'hoy' : ''}"><div class="h-nombre">${DIAS[d].slice(0, 3)}</div><div class="h-clases">${cs.length ? cs.map((c) => `<div class="h-clase g-${c.grupo.toLowerCase()}"><b>${c.grupo === 'Golfa' ? '🌙 Golfa' : c.grupo}</b><span>${c.ini}${c.fin !== '¿?' ? '–' + c.fin : '→'}</span></div>`).join('') : '<span class="tiny">—</span>'}</div></div>`).join('')}</div>
    <div class="legend"><span><i style="background:var(--g-gsi)"></i>GSI · base del supuesto</span><span><i style="background:var(--g-a1)"></i>A1 específico</span><span><i style="background:var(--g-golfa)"></i>Sesión golfa (GSI + A1)</span></div>
  </div>
  <div class="card"><h2>Registrar una clase</h2>
    <p class="tiny" style="margin-top:0">Solo cuando hayas ido o visto la grabación. Suma horas a tu registro de estudio.${clasesHoy.length ? ` Hoy llevas ${clasesHoy.length}.` : ''}</p>
    <button class="btn pri block" data-a="prepClase">✓ He ido a una clase / he visto la grabación</button>
    ${recientes.length ? `<ul class="list" style="margin-top:8px">${recientes.map((s) => `<li><span class="h-clase g-${(s.grupo || 'gsi').toLowerCase()} mini"><b>${esc(s.grupo || '')}</b></span><div class="grow small">${esc(s.nota || 'Clase')}<div class="tiny">${fLarga(s.fecha.slice(0, 10))} · ${s.minutos} min${s.grabacion ? ' · grabación' : ''}</div></div><button class="btn sm ghost" data-a="borrar" data-col="sesiones" data-id="${s.id}">🗑</button></li>`).join('')}</ul>` : ''}
  </div>
  <div class="card"><h2>Lo que se sabe del horario</h2>${lista(HORARIO_DATOS)}</div>`;
}

function seccionFechas() {
  const hoy = hoyISO();
  const conFecha = FECHAS.filter((f) => f[2]).sort((a, b) => a[2].localeCompare(b[2]));
  const sinFecha = FECHAS.filter((f) => !f[2]);
  const linea = ([id, def, f, txt, fuente]) => {
    const pasada = f && f < hoy, esHoy = f === hoy;
    return `<li class="dato ${pasada ? 'pasada' : ''} ${esHoy ? 'es-hoy' : ''}"><div class="f-fecha">${f ? `<b>${new Date(f + 'T12:00').getDate()}</b><span>${new Date(f + 'T12:00').toLocaleDateString('es-ES', { month: 'short' })}</span>` : '<b>¿?</b>'}</div>
      <div class="grow"><div class="small">${esHoy ? '<span class="badge acc">HOY</span> ' : ''}${txt}</div>${fuente ? `<div class="tiny">Fuente: ${fuente}</div>` : ''}${notaDe(id) ? `<div class="dato-nota">✎ ${esc(notaDe(id))}</div>` : ''}</div>
      <div class="dato-acc">${chipEstado(id, def)}<button class="btn sm ghost" data-a="prepNota" data-id="${id}">✎</button></div></li>`;
  };
  return `<div class="card"><h2>Calendario</h2><ul class="list datos">${conFecha.map(linea).join('')}${sinFecha.map(linea).join('')}</ul></div>
  <div class="card"><h2>Convocatoria oficial</h2>${lista(OFICIAL)}
    <div class="row" style="margin-top:8px"><a class="btn sm grow" href="https://www.boe.es/diario_boe/txt.php?id=BOE-A-2025-25938" target="_blank" rel="noopener">📰 Bases 2025 (BOE)</a><a class="btn sm grow" href="https://sede.inap.gob.es/csstic" target="_blank" rel="noopener">🏛️ Sede del INAP</a></div></div>
  <div class="card soft small">¿Empiezas ya el supuesto con el preparador? En <a href="#plan">Plan</a> puedes poner la «Fecha de inicio de supuestos» (ahora la decides tú; no la he cambiado).</div>`;
}

function seccionTarifas() {
  return `<div class="card"><h2>Tarifas</h2>${chipEstado('t-imagen', 'ok')}
    <div class="tabla-wrap" style="margin-top:10px"><table class="esq-tabla"><thead><tr><th>Concepto</th><th>Avanzada</th><th>Básica</th></tr></thead>
    <tbody>${TARIFAS.map((t) => `<tr><th>${t.c}</th><td>${t.a}</td><td>${t.b}</td></tr>`).join('')}</tbody></table></div>
    <p class="tiny">Con 18 h/semana (~78 h/mes): avanzada con PayPal ≈ 1,70 €/h · básica con PayPal ≈ 1,57 €/h. Cálculo propio.</p></div>
  <div class="card"><h2>Condiciones</h2>${lista(TARIFAS_DATOS)}</div>`;
}

const seccionMetodo = () => `<div class="card"><h2>Preparador</h2>${lista(PREPARADOR)}</div>
  <div class="card"><h2>Método</h2>${lista(METODO)}</div>
  <div class="card"><h2>Cuánto se tarda y qué esperar</h2>${lista(DURACION)}</div>`;

const seccionIngles = () => `<div class="card"><h2>Inglés</h2>${lista(INGLES)}
  <div class="row" style="margin-top:8px"><a class="btn sm grow" href="#ingles">🇬🇧 Tu certificado</a><a class="btn sm grow" href="https://www.boe.es/diario_boe/txt.php?id=BOE-A-2025-25938" target="_blank" rel="noopener">📰 Anexo IV (bases 2025)</a></div></div>`;

const seccionConsejos = () => CONSEJOS.map((c) => `<div class="card"><h2>${c.g}</h2>${lista(c.items)}</div>`).join('');

function seccionDudas() {
  const propias = db.todos('preparador').filter((x) => x.tipo === 'duda').sort((a, b) => (a.fecha || '').localeCompare(b.fecha || ''));
  const todas = [...DUDAS.map(([id, q]) => ({ id: 'duda-' + id, q, ...(db.uno('preparador', 'duda-' + id) || {}) })), ...propias.map((x) => ({ ...x, q: x.texto, propia: true }))];
  const abiertas = todas.filter((d) => !d.resuelta), cerradas = todas.filter((d) => d.resuelta);
  const item = (d) => `<li class="duda ${d.resuelta ? 'resuelta' : ''}"><button class="btn sm ghost" data-a="prepDuda" data-id="${d.id}" data-propia="${d.propia ? 1 : ''}">${d.resuelta ? '✅' : '◻️'}</button>
    <div class="grow"><div class="small"><b>${esc(d.q)}</b></div>${d.respuesta ? `<div class="respuesta">💬 ${esc(d.respuesta)}</div>` : ''}</div>
    <button class="btn sm ghost" data-a="prepResp" data-id="${d.id}" data-propia="${d.propia ? 1 : ''}" title="Apuntar respuesta">✎</button></li>`;
  return `<div class="card"><div class="row between"><h2>Para preguntarle</h2><button class="btn sm" data-a="prepNuevaDuda">+ Duda</button></div>
    ${abiertas.length ? `<ul class="list">${abiertas.map(item).join('')}</ul>` : '<p class="small">¡Todo aclarado! 🎉</p>'}
    ${abiertas.length ? '<button class="btn pri block" style="margin-top:8px" data-a="prepMensaje">📋 Copiar mensaje con las dudas abiertas</button>' : ''}</div>
  ${cerradas.length ? `<div class="card"><h3>Resueltas</h3><ul class="list">${cerradas.map(item).join('')}</ul></div>` : ''}
  <p class="tiny">Cuando te responda algo que cambie un dato (horario, fechas, tarifas…), toca su etiqueta para pasarla a ✅ Confirmado.</p>`;
}

function vista(args, q) {
  const s = q.s || 'inicio';
  const cuerpo = { inicio: seccionInicio, horario: seccionHorario, fechas: seccionFechas, tarifas: seccionTarifas, metodo: seccionMetodo, ingles: seccionIngles, consejos: seccionConsejos, dudas: seccionDudas }[s] || seccionInicio;
  return `${ui.top('Preparador', true, '<span class="badge acc">Supuesto</span>')}
  <div class="chips" style="margin-bottom:10px">${PESTANAS.map(([k, t]) => `<button class="chip ${s === k ? 'on' : ''}" data-a="ir" data-href="#preparador?s=${k}">${t}</button>`).join('')}</div>
  ${s === 'inicio' || s === 'dudas' ? '' : leyenda}
  ${cuerpo()}`;
}

// Tarjeta «Supuesto · preparador» para la pantalla Hoy
export function frenteHoy() {
  const pc = proximaClase(), p = priv(), { total, hechas } = semanaClases();
  const sup = db.todos('supuestos').filter((s) => s.origen === 'preparador').length;
  return `<div class="card frente" style="--c:var(--g-a1)"><a href="#preparador" class="frente-cab"><span>🎓</span><b>Supuesto</b><i>con preparador ›</i></a>
    ${pc ? `<div class="frente-dato"><small>${pc.enCurso ? '🔴 Ahora' : 'Próxima clase'}</small><b>${esc(nombreGrupo(pc.grupo))} ${pc.hoy ? 'hoy' : fLarga(pc.fecha)}</b><span>${pc.ini}${pc.fin !== '¿?' ? '–' + pc.fin : ''}</span></div>` : '<div class="frente-dato"><small>Sin clases en el horario</small></div>'}
    <div class="tiny">${hechas}/${total} clases esta semana · ${sup} supuestos</div>
    <div class="frente-acc">${p.zoom && pc && pc.hoy ? `<a class="btn sm pri" href="${esc(p.zoom)}" target="_blank" rel="noopener">🎥 Zoom</a>` : '<a class="btn sm pri" href="#preparador">Semana</a>'}<button class="btn sm" data-a="prepClase">✓ Clase</button></div></div>`;
}
// Clases de hoy para la lista «Hoy toca»
export function itemsHoy(hoy = hoyISO()) {
  return clasesDelDia(hoy).map((c) => `<li><span class="tnum g-${c.grupo.toLowerCase()}" style="color:#fff">${c.grupo === 'Golfa' ? '🌙' : '🎓'}</span>
    <div class="grow"><div class="small"><b>Clase ${esc(nombreGrupo(c.grupo))}</b> · ${c.ini}${c.fin !== '¿?' ? '–' + c.fin : ''}</div><div class="tiny">${esc(c.que)} · horario provisional</div></div>${btnClase(c)}</li>`).join('');
}
export const hayClaseHoy = (hoy = hoyISO()) => clasesDelDia(hoy).length > 0;
export const claseHechaHoy = (hoy = hoyISO()) => clasesDelDia(hoy).some((c) => c.hecha);

/* ===================== Hojas ===================== */
function hojaPrivado() {
  const p = priv();
  ui.abrirHoja(`<h2>🔒 Enlaces privados</h2><p class="tiny">Se guardan solo en tu cuenta (Supabase), nunca en el código de GitHub.</p>
  <form data-form="prepPrivado">${PRIV.map(([k, et, tipo, ph]) => `<label class="f"><span>${et}</span><input type="${tipo}" name="${k}" value="${esc(p[k])}" placeholder="${esc(ph)}" autocomplete="off"></label>`).join('')}
  <button class="btn pri block">Guardar</button></form>`);
}
function hojaClase(el) {
  const ds = (el && el.dataset) || {};
  if (el && el.classList && el.classList.contains('hecha')) return ui.toast('✅ Esa clase ya está registrada');
  const pc = ds.grupo ? { grupo: ds.grupo, fin: '', ini: '' } : proximaClase(new Date(Date.now() - 3 * 3600e3));
  const hoy = ds.fecha || hoyISO();
  ui.abrirHoja(`<h2>Registrar clase</h2><form data-form="prepClase">
    <div class="grid2"><label class="f"><span>Fecha</span><input type="date" name="fecha" value="${hoy}"></label>
    <label class="f"><span>Grupo</span><select name="grupo">${['GSI', 'A1', 'Golfa', 'TAI'].map((g) => `<option ${pc && pc.grupo === g ? 'selected' : ''}>${g}</option>`).join('')}</select></label></div>
    <div class="grid2"><label class="f"><span>Minutos</span><input type="number" name="minutos" min="1" value="${ds.min || (pc && pc.ini ? minutosClase(pc) : 120)}"></label>
    <label class="f"><span>Tema (opcional)</span><input type="number" name="tema" min="1" max="133"></label></div>
    <label class="f"><span>De qué fue</span><input type="text" name="nota" placeholder="Casos de uso, dimensionamiento wifi…"></label>
    <label class="row small" style="margin-bottom:10px"><input type="checkbox" name="grabacion"> La he visto en grabación</label>
    <button class="btn pri block">Guardar</button></form>`);
}
function hojaTexto(titulo, nombre, valor, extra = '') {
  ui.abrirHoja(`<h2>${titulo}</h2><form data-form="prepTexto" ${extra}><textarea name="${nombre}" rows="4">${esc(valor)}</textarea><button class="btn pri block" style="margin-top:8px">Guardar</button></form>`);
}

/* ===================== Registro ===================== */
export function registrar({ vistas, acciones, formularios, ui: u }) {
  ui = u;
  vistas.preparador = vista;
  Object.assign(acciones, {
    prepEstado: (el) => {
      const id = el.dataset.id, def = el.dataset.def, act = estadoDe(id, def);
      const sig = ORDEN_EST[(ORDEN_EST.indexOf(act) + 1) % ORDEN_EST.length];
      db.guardar('preparador', { ...(override(id) || {}), id: 'st-' + id, estado: sig });
      ui.toast(`${ESTADOS[sig].ic} Marcado como ${ESTADOS[sig].nombre.toLowerCase()}`);
    },
    prepNota: (el) => hojaTexto('✎ Nota sobre este dato', 'nota', notaDe(el.dataset.id), `data-modo="nota" data-id="${el.dataset.id}"`),
    prepPrivado: hojaPrivado,
    prepClase: hojaClase,
    prepDuda: (el) => { const id = el.dataset.id, d = db.uno('preparador', id) || { id }; db.guardar('preparador', { ...d, id, resuelta: !d.resuelta }); },
    prepResp: (el) => hojaTexto('💬 Respuesta del preparador', 'respuesta', (db.uno('preparador', el.dataset.id) || {}).respuesta, `data-modo="resp" data-id="${el.dataset.id}"`),
    prepNuevaDuda: () => hojaTexto('❓ Nueva duda para el preparador', 'texto', '', 'data-modo="nueva"'),
    prepMensaje: () => {
      const abiertas = [...DUDAS.filter(([id]) => !(db.uno('preparador', 'duda-' + id) || {}).resuelta).map(([, q]) => q), ...db.todos('preparador').filter((x) => x.tipo === 'duda' && !x.resuelta).map((x) => x.texto)];
      const nombre = priv().nombre;
      const txt = `Hola${nombre ? ', ' + nombre : ''}. Te escribo con unas dudas:\n\n${abiertas.map((q, i) => `${i + 1}. ${q}`).join('\n')}\n\n¡Gracias!`;
      navigator.clipboard?.writeText(txt).then(() => ui.toast('📋 Mensaje copiado. Pégalo en Telegram o WhatsApp.'), () => ui.toast('No se pudo copiar'));
    },
  });
  Object.assign(formularios, {
    prepPrivado: (f) => { const v = Object.fromEntries(new FormData(f).entries()); Object.keys(v).forEach((k) => (v[k] = v[k].trim())); db.guardar('preparador', { ...priv(), ...v, id: 'privado' }); ui.cerrarHoja(); ui.toast('🔒 Guardado en tu cuenta'); },
    prepClase: (f) => {
      const v = Object.fromEntries(new FormData(f).entries());
      db.guardar('sesiones', { fecha: new Date(v.fecha + 'T' + new Date().toTimeString().slice(0, 8)).toISOString(), fecha_clase: v.fecha, tipo: 'clase', grupo: v.grupo, minutos: +v.minutos || 0, tema: v.tema ? +v.tema : null, nota: v.nota.trim(), grabacion: !!v.grabacion });
      ui.cerrarHoja(); ui.toast(`🎓 Clase registrada. +${+v.minutos || 0} XP`);
    },
    prepTexto: (f) => {
      const modo = f.dataset.modo, id = f.dataset.id, val = f.querySelector('textarea').value.trim();
      if (modo === 'nota') db.guardar('preparador', { ...(override(id) || {}), id: 'st-' + id, nota: val });
      else if (modo === 'resp') db.guardar('preparador', { ...(db.uno('preparador', id) || {}), id, respuesta: val });
      else if (val) db.guardar('preparador', { tipo: 'duda', texto: val, fecha: hoyISO(), resuelta: false });
      ui.cerrarHoja();
    },
  });
}
