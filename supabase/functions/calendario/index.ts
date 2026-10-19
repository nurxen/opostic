// OposTIC · feed de calendario para suscribirse desde Google Calendar ("Desde URL")
// GET /functions/v1/calendario?u=<user_id>&t=<cal_token>
import { createClient } from 'npm:@supabase/supabase-js@2';

const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
const DIA = 86400000;
const add = (iso: string, n: number) => new Date(Date.parse(iso + 'T12:00:00Z') + n * DIA).toISOString().slice(0, 10);
const entre = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / DIA);
const f = (iso: string) => iso.replace(/-/g, '');
const txt = (s: string) => s.replace(/[\\;,]/g, (m) => '\\' + m);

Deno.serve(async (req) => {
  const q = new URL(req.url).searchParams;
  const u = q.get('u'), t = q.get('t');
  if (!u || !t) return new Response('Faltan parámetros', { status: 400 });
  const { data: aj } = await sb.from('registros').select('data').eq('user_id', u).eq('coleccion', 'ajustes').eq('id', 'ajustes').maybeSingle();
  if (!aj || aj.data.cal_token !== t) return new Response('No autorizado', { status: 401 });
  const a = aj.data;
  const ini = a.inicio, fin = a.fecha_examen || '2027-07-15', r = a.reparto || [0.55, 0.3, 0.15];
  const total = Math.max(entre(ini, fin), 1);
  const f1 = add(ini, Math.round(total * r[0])), f2 = add(f1, Math.round(total * r[1]));
  const ev: { fecha: string; titulo: string; uid: string }[] = [
    { fecha: f1, titulo: '⏹ Fecha tope: 1.ª vuelta (lectura completa)', uid: 'f1' },
    { fecha: f2, titulo: '⏹ Fecha tope: 2.ª vuelta', uid: 'f2' },
    { fecha: fin, titulo: '🎯 Examen tipo test (fecha objetivo)', uid: 'examen' },
    { fecha: a.supuesto_inicio || add(ini, 56), titulo: '🧩 Empezar supuestos prácticos', uid: 'sup' },
  ];
  const { data: est } = await sb.from('registros').select('data').eq('user_id', u).eq('coleccion', 'estados').eq('deleted', false);
  (est || []).forEach(({ data: e }) => { if (e.proximo_repaso) ev.push({ fecha: e.proximo_repaso, titulo: `🔁 Repasar tema ${e.tema}`, uid: `rep-${e.tema}` }); });
  const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//OposTIC//ES', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:Oposición TIC A1', 'REFRESH-INTERVAL;VALUE=DURATION:PT6H'];
  ev.forEach((e) => L.push('BEGIN:VEVENT', `UID:${e.uid}@opostic`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${f(e.fecha)}`, `DTEND;VALUE=DATE:${f(add(e.fecha, 1))}`, `SUMMARY:${txt(e.titulo)}`, 'END:VEVENT'));
  L.push('END:VCALENDAR');
  return new Response(L.join('\r\n'), { headers: { 'Content-Type': 'text/calendar; charset=utf-8' } });
});
