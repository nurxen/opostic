-- OposTIC · esquema de Supabase
-- Pégalo entero en Supabase → SQL Editor → New query → Run.

-- 1) Todos tus datos van a una tabla genérica (temas, tests, errores, diario…)
create table if not exists public.registros (
  user_id    uuid        not null references auth.users(id) on delete cascade default auth.uid(),
  coleccion  text        not null,
  id         text        not null,
  data       jsonb       not null default '{}'::jsonb,
  deleted    boolean     not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, coleccion, id)
);
create index if not exists registros_sync_idx on public.registros (user_id, updated_at);

-- 2) Seguridad por filas: cada persona solo ve y toca lo suyo
alter table public.registros enable row level security;
drop policy if exists "registros: dueño" on public.registros;
create policy "registros: dueño" on public.registros
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- 2b) Fotos de esquemas: almacenamiento privado, cada una en la carpeta de su dueña
insert into storage.buckets (id, name, public) values ('esquemas', 'esquemas', false)
  on conflict (id) do nothing;
drop policy if exists "esquemas: dueño" on storage.objects;
create policy "esquemas: dueño" on storage.objects for all
  using (bucket_id = 'esquemas' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'esquemas' and (storage.foldername(name))[1] = auth.uid()::text);

-- 3) Estado de los vigilantes (BOE, Preparatic): solo lo usa la función con la service role
create table if not exists public.vigilancia (
  clave      text primary key,
  valor      text,
  updated_at timestamptz not null default now()
);
alter table public.vigilancia enable row level security;  -- sin políticas: nadie desde la app

-- 4) Programar la función "vigilante" cada hora (ella decide: chequeos 1 vez al día, resumen a tu hora)
--    Antes: Database → Extensions → activa pg_cron y pg_net.
--    Después sustituye TU-PROYECTO y TU-SECRETO (el mismo CRON_SECRET que pusiste en la función) y ejecuta:
--
 select cron.schedule(
   'opostic-vigilante',
   '7 * * * *',
   $$
   select net.http_post(
     url     := 'https://iizfavsfkxzpcxsoepgo.supabase.co/functions/v1/vigilante',
     headers := jsonb_build_object('Content-Type','application/json','x-cron-secret','MiClaveUltraSecretaVigilante2026_y9x8'),
     body    := '{}'::jsonb
   );
   $$
 );

select * from cron.job_run_details order by start_time desc limit 5;
-- Para quitarla:        select cron.unschedule('opostic-vigilante');
