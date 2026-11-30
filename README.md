# OposTIC · tu app de la oposición TIC A1

App para el móvil (se instala en la pantalla de inicio del iPhone) para llevar la oposición al Cuerpo Superior de Sistemas y Tecnologías de la Información del Estado. Tus datos se guardan en Supabase y la app funciona sin conexión.

**Novedad: notas y esquemas por tema.** Cada tema tiene pestañas *Resumen · Notas · Esquemas · Material*. Las notas son tarjetas de colores por tipo (lo entendí así, IA, vídeo, ejemplo, ojo en el examen, truco, duda, general), agrupadas por apartado, con formato (**negrita**, ==resaltado==, listas) y un botón que copia un prompt para pedir ejemplos a la IA. Los esquemas pueden ser mapa mental o bloques (escribiendo el índice con sangrías), resumen de una hoja (imprimible), tabla comparativa o foto. Para las fotos, el `schema.sql` crea un almacenamiento privado en Supabase: si ya lo ejecutaste, vuelve a ejecutarlo entero, no borra nada.

**Novedad: apartado Preparador** (Más → 🎓 Preparador). Incluye horario, fechas, tarifas, método, inglés, consejos y dudas para el preparador del supuesto. Cada dato lleva la etiqueta ✅ Confirmado, ⏳ Pendiente o 🔮 Estimación; tócala para cambiarla cuando se aclare. Las clases solo cuentan como horas cuando las registras tú. Los enlaces privados (Zoom, Telegram, Drive, contacto) no están en el código: se pegan en la app y se guardan solo en tu Supabase.

**Qué incluye:** los 133 temas oficiales (BOE-A-2025-25938) con mapa de calor, lecturas, repaso espaciado (lo sé / más o menos / no me acuerdo), cronómetro y "empezar solo 25 minutos". Registro de tests con nota estimada 0–60 (bloque A y B por separado), calibración de dudas y simulacro de 120 minutos. Además: cuaderno de errores, vídeos y pendientes, normativa vigilada, planificador de 3 vueltas con modo trabajo, supuesto práctico, diario de energía, logros y racha, exportación a calendario, avisos del BOE y Preparatic por Telegram, y copia de seguridad.

---

## Puesta en marcha (unos 20 minutos, una sola vez)

### 1. Supabase: base de datos

1. En [supabase.com](https://supabase.com), crea un proyecto nuevo (por ejemplo `opostic`, región Europa).
2. Ve a **SQL Editor → New query**, pega el contenido de `supabase/schema.sql` y pulsa **Run**.
3. En **Authentication → Sign In / Providers → Email**, desactiva *Confirm email*. Es opcional, pero así entras sin esperar el correo.
4. En **Project Settings → API**, copia la **Project URL** y la clave **anon / publishable**.
5. Abre `js/config.js` y pega los dos valores.

> La clave pública puede estar en un repositorio público. Lo que protege tus datos es la regla de seguridad por filas del paso 2: cada usuaria solo ve lo suyo.

6. Cuando hayas creado tu cuenta desde la app, en **Authentication → Sign In / Providers**, desactiva **Allow new users to sign up**. Así nadie más puede registrarse.

### 2. GitHub Pages: la web

1. Crea un repositorio público, por ejemplo `opos-tic`, y sube todos estos archivos. Puedes arrastrarlos con *Add file → Upload files*.
2. Ve a **Settings → Pages → Build and deployment**, elige *Deploy from a branch*, rama `main` y carpeta `/ (root)`, y pulsa **Save**.
3. Al minuto tendrás la web en `https://TU-USUARIO.github.io/opos-tic/`.

### 3. iPhone

1. Abre ese enlace en **Safari**. Tiene que ser Safari, no Chrome.
2. Pulsa **Compartir → Añadir a pantalla de inicio**.
3. Abre la app desde el icono, pulsa **Crear cuenta** y después **Entrar**.

### 4. Avisos y Telegram (opcional, pero merece la pena)

1. En Telegram, habla con **@BotFather**, escribe `/newbot` y guarda el *token*.
2. Escríbele cualquier cosa a tu bot nuevo. Si no lo haces, no puede escribirte.
3. Habla con **@userinfobot** para saber tu *chat id* y pégalo en la app, en **Más → Ajustes → Telegram**.
4. Despliega las funciones. La forma más fácil es desde el panel: **Edge Functions → Deploy a new function → Via editor**.
   - Crea `vigilante` y pega `supabase/functions/vigilante/index.ts`.
   - Crea `calendario` y pega `supabase/functions/calendario/index.ts`.
   - En las dos, desactiva **Verify JWT** en los ajustes de la función.
5. En **Edge Functions → Secrets**, añade estos dos secretos:
   - `TELEGRAM_BOT_TOKEN`: el token de BotFather.
   - `CRON_SECRET`: una palabra larga inventada.
6. En **Database → Extensions**, activa `pg_cron` y `pg_net`.
7. Ejecuta el bloque comentado del final de `schema.sql`, con tu proyecto y tu `CRON_SECRET`.
8. Para probarlo sin esperar, ejecuta en el SQL Editor solo la parte `select net.http_post(...)` del bloque de cron, añadiendo `?forzar` al final de la URL. Te llegará el primer resumen por Telegram.

**Qué hace cada hora la función `vigilante`:**
- Una vez al día:
  - Busca en el sumario del BOE cualquier disposición del Cuerpo Superior de Sistemas y Tecnologías de la Información. Así sabrás cuándo sale la convocatoria de 2026, las listas o el tribunal.
  - Lee el feed de Preparatic y detecta si hay una release nueva del Pack 1.
  - Comprueba la fecha de actualización de cada ley de tu lista de normativa en la legislación consolidada del BOE.
- A tu hora (por defecto, las 08:00), te manda un resumen con los repasos que tocan.

**Calendario:** en **Plan → Calendario** puedes:
- Descargar un `.ics` con las fechas tope, el examen y los repasos.
- Copiar la URL de suscripción para Google Calendar (*Otros calendarios → Desde URL*), que se actualiza sola.

---

## Uso diario (lo mínimo)

1. Abre **Hoy**. Si te cuesta empezar, pulsa **Empezar solo 25 minutos**.
2. Al terminar de leer un tema, pulsa **+1 lectura**. A los 7 días te pedirá repasarlo.
3. Después de cada test de Preparatic, pulsa **Tests → + Registrar** y apunta:
   - Aciertos, fallos y blancas.
   - Cuántas veces dudaste entre 2 y entre 3, y cuántas de esas tu opción favorita era la buena.
4. Los fallos que te enseñen algo, al **Cuaderno de errores**.
5. Una línea en el **diario**.

## Archivos

| Archivo | Qué es |
|---|---|
| `index.html`, `css/`, `js/app.js` | La app (vistas y formularios) |
| `js/logic.js` | Cálculos: repaso espaciado, nota estimada, calibración, planificador, XP, .ics |
| `js/temas.js` | Programa oficial, temas actualizados en la release 31.1, normativa y enlaces |
| `js/db.js` | Caché sin conexión y sincronización con Supabase |
| `js/vendor/supabase.js` | Librería de Supabase incluida (para que funcione offline) |
| `sw.js`, `manifest.webmanifest`, `icons/` | App instalable |
| `supabase/` | Base de datos y funciones programadas |

**Si cambias algo del código** y el móvil no lo coge, sube el número de `VERSION` en `sw.js`.
