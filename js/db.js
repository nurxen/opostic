// Datos: caché local (funciona sin conexión) + sincronización con Supabase.
// Todo se guarda en una única tabla `registros` (user_id, coleccion, id, data, updated_at, deleted).
// supabase-js va incluido en js/vendor/supabase.js (cargado en index.html): así la app funciona sin conexión
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';
const createClient = (...a) => window.supabase.createClient(...a);

export const COLECCIONES = ['ajustes', 'estados', 'sesiones', 'tests', 'errores', 'pendientes', 'recursos', 'normativa', 'supuestos', 'diario', 'avisos', 'notas', 'esquemas', 'preparador'];

const LS = 'opostic:v1';
const configurado = SUPABASE_URL && !SUPABASE_URL.includes('TU-PROYECTO');
export const sb = configurado ? createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: true, autoRefreshToken: true } }) : null;

let cache = { datos: {}, cola: [], ultimaSync: null, usuario: null };
const oyentes = new Set();
export const alCambiar = (fn) => oyentes.add(fn);
const avisar = () => oyentes.forEach((fn) => { try { fn(); } catch (e) { console.error(e); } });

function cargarLocal() {
  try { const c = JSON.parse(localStorage.getItem(LS)); if (c && c.datos) cache = { ...cache, ...c }; } catch { /* sin caché */ }
  COLECCIONES.forEach((c) => (cache.datos[c] = cache.datos[c] || {}));
}
function guardarLocal() { try { localStorage.setItem(LS, JSON.stringify(cache)); } catch (e) { console.warn('No se pudo guardar en local', e); } }
cargarLocal();

export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));

// ---- Lectura ----
export const todos = (col) => Object.values(cache.datos[col] || {}).filter((r) => !r._deleted);
export const uno = (col, id) => { const r = (cache.datos[col] || {})[id]; return r && !r._deleted ? r : null; };
export const mapa = (col) => { const m = {}; todos(col).forEach((r) => (m[r.id] = r)); return m; };
export const pendientesSync = () => cache.cola.length;
export const usuario = () => cache.usuario;

// ---- Escritura ----
export function guardar(col, obj) {
  const id = obj.id || uid();
  const r = { ...(cache.datos[col][id] || {}), ...obj, id, _upd: new Date().toISOString() };
  delete r._deleted;
  cache.datos[col][id] = r;
  cache.cola.push({ col, id });
  guardarLocal(); avisar(); programarSync();
  return r;
}
export function borrar(col, id) {
  const r = cache.datos[col][id];
  if (!r) return;
  cache.datos[col][id] = { ...r, _deleted: true, _upd: new Date().toISOString() };
  cache.cola.push({ col, id });
  guardarLocal(); avisar(); programarSync();
}

// ---- Sincronización ----
let temporizador = null, sincronizando = false;
function programarSync() { clearTimeout(temporizador); temporizador = setTimeout(sincronizar, 800); }

export async function sincronizar() {
  if (!sb || !cache.usuario || sincronizando || !navigator.onLine) return;
  sincronizando = true;
  try {
    // 1) Subir cambios pendientes
    if (cache.cola.length) {
      const claves = [...new Map(cache.cola.map((q) => [q.col + '|' + q.id, q])).values()];
      const filas = claves.map(({ col, id }) => {
        const r = cache.datos[col][id] || {};
        const { _upd, _deleted, ...data } = r;
        return { user_id: cache.usuario.id, coleccion: col, id, data, deleted: !!_deleted, updated_at: _upd || new Date().toISOString() };
      });
      for (let i = 0; i < filas.length; i += 400) {
        const { error } = await sb.from('registros').upsert(filas.slice(i, i + 400), { onConflict: 'user_id,coleccion,id' });
        if (error) throw error;
      }
      cache.cola = [];
    }
    // 2) Bajar lo cambiado desde otra parte (otro dispositivo, la función programada)
    let q = sb.from('registros').select('coleccion,id,data,deleted,updated_at').eq('user_id', cache.usuario.id).order('updated_at').limit(5000);
    if (cache.ultimaSync) q = q.gt('updated_at', cache.ultimaSync);
    const { data, error } = await q;
    if (error) throw error;
    for (const f of data || []) {
      if (!cache.datos[f.coleccion]) cache.datos[f.coleccion] = {};
      const local = cache.datos[f.coleccion][f.id];
      if (local && local._upd && local._upd > f.updated_at) continue; // gana lo más reciente
      cache.datos[f.coleccion][f.id] = { ...f.data, id: f.id, _upd: f.updated_at, ...(f.deleted ? { _deleted: true } : {}) };
      if (!cache.ultimaSync || f.updated_at > cache.ultimaSync) cache.ultimaSync = f.updated_at;
    }
    guardarLocal(); avisar();
  } catch (e) {
    console.warn('Sincronización pendiente:', e.message || e);
  } finally { sincronizando = false; }
}
window.addEventListener('online', () => sincronizar());
setInterval(() => sincronizar(), 60000);

// ---- Sesión ----
export async function iniciar() {
  if (!sb) return { modoLocal: true };
  const { data } = await sb.auth.getSession();
  cache.usuario = data.session ? { id: data.session.user.id, email: data.session.user.email } : null;
  sb.auth.onAuthStateChange((_e, s) => {
    const nuevo = s ? { id: s.user.id, email: s.user.email } : null;
    if (nuevo && cache.usuario && nuevo.id !== cache.usuario.id) { cache.datos = {}; cache.ultimaSync = null; cargarLocal(); }
    cache.usuario = nuevo; guardarLocal(); avisar();
  });
  guardarLocal();
  if (cache.usuario) sincronizar();
  return { usuario: cache.usuario };
}
export async function entrar(email, password) {
  const { data, error } = await sb.auth.signInWithPassword({ email, password });
  if (error) throw error;
  cache.usuario = { id: data.user.id, email: data.user.email }; guardarLocal();
  await sincronizar();
}
export async function registrarse(email, password) {
  const { data, error } = await sb.auth.signUp({ email, password });
  if (error) throw error;
  return data;
}
export async function salir() { await sincronizar(); await sb.auth.signOut(); cache.usuario = null; guardarLocal(); avisar(); }

// ---- Imágenes de esquemas (Supabase Storage, bucket privado "esquemas") ----
const urlsFirmadas = {};
export async function subirImagen(nombre, blob) {
  if (!sb || !cache.usuario) throw new Error('Entra con tu cuenta para subir fotos');
  if (!navigator.onLine) throw new Error('Sin conexión');
  const ruta = `${cache.usuario.id}/${nombre}`;
  const { error } = await sb.storage.from('esquemas').upload(ruta, blob, { contentType: blob.type || 'image/jpeg', upsert: true });
  if (error) throw error;
  return ruta;
}
export async function urlImagen(ruta) {
  const c = urlsFirmadas[ruta];
  if (c && c.exp > Date.now()) return c.url;
  const { data, error } = await sb.storage.from('esquemas').createSignedUrl(ruta, 3600);
  if (error) throw error;
  urlsFirmadas[ruta] = { url: data.signedUrl, exp: Date.now() + 3500e3 };
  return data.signedUrl;
}
export async function borrarImagen(ruta) { try { if (sb) await sb.storage.from('esquemas').remove([ruta]); } catch { /* da igual */ } }

// ---- Copia de seguridad ----
export function exportarJSON() {
  return JSON.stringify({ app: 'opostic', version: 1, fecha: new Date().toISOString(), datos: cache.datos }, null, 1);
}
export function importarJSON(texto) {
  const j = JSON.parse(texto);
  if (!j.datos) throw new Error('El fichero no es una copia de esta app');
  for (const col of Object.keys(j.datos)) {
    if (!COLECCIONES.includes(col)) continue;
    for (const r of Object.values(j.datos[col])) { cache.datos[col][r.id] = r; cache.cola.push({ col, id: r.id }); }
  }
  guardarLocal(); avisar(); programarSync();
}
