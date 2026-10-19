// OposTIC · función programada "vigilante"
// Se ejecuta cada hora (pg_cron). Una vez al día:
//   · BOE: busca en el sumario del día disposiciones del Cuerpo Superior de Sistemas y Tecnologías de la Información
//   · Preparatic: nuevas entradas del blog (releases del Pack, tests, sesiones…)
//   · Normativa: compara la fecha de actualización de cada ley en la legislación consolidada del BOE
// Y a la hora que elijas, te manda por Telegram un resumen del día (repasos que tocan, días al examen).
import { createClient } from 'npm:@supabase/supabase-js@2';

const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
const TG = Deno.env.get('TELEGRAM_BOT_TOKEN');
const SECRETO = Deno.env.get('CRON_SECRET');

const madrid = (d = new Date()) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' }).formatToParts(d).map((x) => [x.type, x.value]));
  return { fecha: `${p.year}-${p.month}-${p.day}`, hora: p.hour };
};
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

async function getVig(clave: string) { const { data } = await sb.from('vigilancia').select('valor').eq('clave', clave).maybeSingle(); return data?.valor ?? null; }
async function setVig(clave: string, valor: string) { await sb.from('vigilancia').upsert({ clave, valor, updated_at: new Date().toISOString() }); }

async function telegram(chat: string, texto: string) {
  if (!TG || !chat) return;
  await fetch(`https://api.telegram.org/bot${TG}/sendMessage`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chat, text: texto, parse_mode: 'HTML', disable_web_page_preview: true }),
  }).catch(() => {});
}

type Usuario = { user_id: string; data: Record<string, any> };
async function usuarios(): Promise<Usuario[]> {
  const { data } = await sb.from('registros').select('user_id,data').eq('coleccion', 'ajustes').eq('id', 'ajustes').eq('deleted', false);
  return (data || []) as Usuario[];
}
async function aviso(u: Usuario, id: string, fuente: string, titulo: string, url: string, fecha: string) {
  const { data: ya } = await sb.from('registros').select('id').eq('user_id', u.user_id).eq('coleccion', 'avisos').eq('id', id).maybeSingle();
  if (ya) return false;
  await sb.from('registros').upsert({ user_id: u.user_id, coleccion: 'avisos', id, data: { fuente, titulo, url, fecha, leido: false }, updated_at: new Date().toISOString() });
  const icono = { boe: '📰', preparatic: '🦖', normativa: '⚖️' }[fuente] || '🔔';
  await telegram(u.data.telegram_chat_id, `${icono} <b>${esc(titulo)}</b>\n${url}`);
  return true;
}

// Recorre cualquier JSON y devuelve los objetos que tienen "titulo"
function items(x: any, out: any[] = []): any[] {
  if (Array.isArray(x)) x.forEach((y) => items(y, out));
  else if (x && typeof x === 'object') { if (typeof x.titulo === 'string' && x.identificador) out.push(x); Object.values(x).forEach((y) => items(y, out)); }
  return out;
}

async function vigilarBOE(us: Usuario[], fecha: string) {
  const r = await fetch(`https://www.boe.es/datosabiertos/api/boe/sumario/${fecha.replace(/-/g, '')}`, { headers: { Accept: 'application/json' } });
  if (!r.ok) return `BOE: sin sumario (${r.status})`;
  const j = await r.json();
  const patron = /Sistemas y Tecnolog[ií]as de la Informaci[oó]n/i;
  const hits = items(j).filter((it) => patron.test(it.titulo));
  for (const it of hits) {
    const url = it.url_html || `https://www.boe.es/diario_boe/txt.php?id=${it.identificador}`;
    for (const u of us) await aviso(u, 'boe-' + it.identificador, 'boe', it.titulo.slice(0, 240), url, fecha);
  }
  return `BOE: ${hits.length} disposiciones`;
}

async function vigilarPreparatic(us: Usuario[], fecha: string) {
  const r = await fetch('https://www.preparatic.org/feed/');
  if (!r.ok) return `Preparatic: feed ${r.status}`;
  const xml = await r.text();
  const entradas = [...xml.matchAll(/<item>[\s\S]*?<title>([\s\S]*?)<\/title>[\s\S]*?<link>([\s\S]*?)<\/link>/g)].slice(0, 10)
    .map((m) => ({ titulo: m[1].replace(/<!\[CDATA\[|\]\]>/g, '').trim(), url: m[2].trim() }));
  const primeraVez = !(await getVig('preparatic:feed'));
  let nuevas = 0;
  for (const e of entradas) {
    const id = 'prep-' + (await hash(e.url));
    if (primeraVez) continue; // la primera ejecución solo memoriza lo que ya existe
    for (const u of us) if (await aviso(u, id, 'preparatic', 'Preparatic: ' + e.titulo, e.url, fecha)) nuevas++;
  }
  // Release del Pack 1 en la página de materiales de la edición más reciente
  const home = await (await fetch('https://www.preparatic.org/')).text().catch(() => '');
  const ed = Math.max(0, ...[...home.matchAll(/material-preparatic-(\d+)/g)].map((m) => +m[1]));
  if (ed) {
    const pag = await (await fetch(`https://www.preparatic.org/material-preparatic-${ed}/`)).text().catch(() => '');
    const rel = pag.match(/Release actual:\s*(?:<[^>]+>\s*)*([\d.]+)/i)?.[1];
    const clave = `${ed}/${rel || '?'}`, antes = await getVig('preparatic:release');
    if (antes && antes !== clave) for (const u of us) await aviso(u, 'rel-' + clave, 'preparatic', `Preparatic ${ed}: nueva release del Pack 1 (${rel || 'ver web'})`, `https://www.preparatic.org/material-preparatic-${ed}/`, fecha);
    await setVig('preparatic:release', clave);
  }
  await setVig('preparatic:feed', fecha);
  return `Preparatic: ${nuevas} nuevas`;
}

async function vigilarNormativa(us: Usuario[], fecha: string) {
  let cambios = 0;
  for (const u of us) {
    const { data } = await sb.from('registros').select('id,data').eq('user_id', u.user_id).eq('coleccion', 'normativa').eq('deleted', false);
    for (const n of data || []) {
      const boe = n.data.boe; if (!boe) continue;
      const r = await fetch(`https://www.boe.es/datosabiertos/api/legislacion-consolidada/id/${boe}/metadatos`, { headers: { Accept: 'application/json' } });
      if (!r.ok) continue;
      const txt = await r.text();
      const m = txt.match(/"fecha_actualizacion"\s*:\s*"(\d{8})/);
      if (!m) continue;
      const iso = `${m[1].slice(0, 4)}-${m[1].slice(4, 6)}-${m[1].slice(6, 8)}`;
      if (n.data.fecha_actualizacion === iso) continue;
      const habia = !!n.data.fecha_actualizacion;
      const cambio = habia && iso > (n.data.revisada || n.data.fecha_actualizacion);
      await sb.from('registros').upsert({ user_id: u.user_id, coleccion: 'normativa', id: n.id, data: { ...n.data, fecha_actualizacion: iso, cambio: cambio || !!n.data.cambio }, updated_at: new Date().toISOString() });
      if (cambio) { cambios++; await aviso(u, `norma-${boe}-${iso}`, 'normativa', `Cambio en ${n.data.nombre} (versión del ${iso})`, `https://www.boe.es/buscar/act.php?id=${boe}`, fecha); }
      await new Promise((ok) => setTimeout(ok, 300)); // sin agobiar al BOE
    }
  }
  return `Normativa: ${cambios} cambios`;
}

async function resumenDiario(u: Usuario, fecha: string) {
  const { data } = await sb.from('registros').select('data').eq('user_id', u.user_id).eq('coleccion', 'estados').eq('deleted', false);
  const est = (data || []).map((r) => r.data);
  const venc = est.filter((e) => e.proximo_repaso && e.proximo_repaso <= fecha).sort((a, b) => a.proximo_repaso.localeCompare(b.proximo_repaso));
  const leidos = est.filter((e) => (e.lecturas || 0) >= 1).length;
  const examen = u.data.fecha_examen || '2027-07-15';
  const dias = Math.round((Date.parse(examen) - Date.parse(fecha)) / 86400000);
  const lineas = [`☀️ <b>Buenos días</b> · faltan ${dias} días para el test`, `📚 ${leidos}/133 temas leídos`];
  if (venc.length) lineas.push(`🔁 Toca repasar: ${venc.slice(0, 8).map((e) => 'T' + e.tema).join(', ')}${venc.length > 8 ? '…' : ''}`);
  lineas.push('', 'Si cuesta arrancar: abre la app y pulsa «Empezar solo 25 minutos». Con eso ya cuenta. 💜');
  await telegram(u.data.telegram_chat_id, lineas.join('\n'));
}

async function hash(s: string) {
  const b = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(s));
  return [...new Uint8Array(b)].slice(0, 8).map((x) => x.toString(16).padStart(2, '0')).join('');
}

Deno.serve(async (req) => {
  if (SECRETO && req.headers.get('x-cron-secret') !== SECRETO) return new Response('No autorizado', { status: 401 });
  const { fecha, hora } = madrid();
  const forzar = new URL(req.url).searchParams.has('forzar');
  const us = await usuarios();
  const log: string[] = [];
  if (forzar || (await getVig('ultimo-chequeo')) !== fecha) {
    for (const tarea of [vigilarBOE, vigilarPreparatic, vigilarNormativa]) {
      try { log.push(await tarea(us, fecha)); } catch (e) { log.push(`${tarea.name}: ${e}`); }
    }
    await setVig('ultimo-chequeo', fecha);
  }
  for (const u of us) {
    const h = u.data.hora_resumen || '08';
    if (h === 'no' || !u.data.telegram_chat_id) continue;
    const clave = 'resumen:' + u.user_id;
    if ((forzar || h === hora) && (await getVig(clave)) !== fecha) { await resumenDiario(u, fecha); await setVig(clave, fecha); log.push('Resumen enviado'); }
  }
  return new Response(JSON.stringify({ fecha, hora, log }), { headers: { 'Content-Type': 'application/json' } });
});
