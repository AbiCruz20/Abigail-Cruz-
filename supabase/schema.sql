-- ============================================================
--  Mundo Soñado · Base de datos (Supabase / PostgreSQL)
--  Pegar TODO en Supabase → SQL Editor → Run.
--  Es seguro correrlo más de una vez (no borra datos existentes).
--
--  Tablas:
--    reservaciones : reservas de viaje hechas desde contacto.html
--    solicitudes   : cotizaciones / mensajes de contacto
--    resenas       : reseñas de clientes (se publican solo si el admin las aprueba)
--
--  Seguridad (Row Level Security):
--    - Visitantes (rol "anon")        : solo pueden ENVIAR (insert). Reseñas: pueden LEER las aprobadas.
--    - Administrador (rol "authenticated", usuario con sesión) : ver, editar y borrar todo.
-- ============================================================

-- ---------- 1) RESERVACIONES ----------
create table if not exists public.reservaciones (
  id            bigint generated always as identity primary key,
  creado_en     timestamptz not null default now(),
  nombre        text not null check (char_length(nombre)   between 2 and 120),
  telefono      text not null check (char_length(telefono) between 10 and 30),
  correo        text not null check (correo ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(correo) <= 160),
  destino       text not null check (char_length(destino)  between 2 and 80),
  paquete       text          check (paquete is null or char_length(paquete) <= 80),
  fecha_salida  date not null,
  fecha_regreso date not null,
  personas      int  not null default 1 check (personas between 1 and 100),
  mensaje       text          check (mensaje is null or char_length(mensaje) <= 2000),
  estado        text not null default 'pendiente' check (estado in ('pendiente','confirmada','cancelada')),
  notas         text          check (notas is null or char_length(notas) <= 2000),
  check (fecha_regreso >= fecha_salida)
);
create index if not exists reservaciones_creado_en_idx on public.reservaciones (creado_en desc);

-- ---------- 2) SOLICITUDES (cotización / contacto) ----------
create table if not exists public.solicitudes (
  id          bigint generated always as identity primary key,
  creado_en   timestamptz not null default now(),
  nombre      text not null check (char_length(nombre)   between 2 and 120),
  telefono    text not null check (char_length(telefono) between 10 and 30),
  destino     text not null check (char_length(destino)  between 2 and 80),
  paquete     text          check (paquete is null or char_length(paquete) <= 80),
  personas    int  not null default 1 check (personas between 1 and 100),
  mensaje     text not null check (char_length(mensaje)  between 2 and 2000),
  estado      text not null default 'nuevo' check (estado in ('nuevo','contactado','cerrado')),
  notas       text          check (notas is null or char_length(notas) <= 2000)
);
create index if not exists solicitudes_creado_en_idx on public.solicitudes (creado_en desc);

-- ---------- 3) RESEÑAS ----------
create table if not exists public.resenas (
  id           bigint generated always as identity primary key,
  creado_en    timestamptz not null default now(),
  nombre       text not null check (char_length(nombre)     between 2 and 80),
  destino      text not null check (char_length(destino)    between 2 and 80),
  calificacion int  not null check (calificacion between 1 and 5),
  comentario   text not null check (char_length(comentario) between 10 and 600),
  aprobada     boolean not null default false
);
create index if not exists resenas_creado_en_idx on public.resenas (creado_en desc);

-- ---------- SEGURIDAD (RLS) ----------
alter table public.reservaciones enable row level security;
alter table public.solicitudes   enable row level security;
alter table public.resenas       enable row level security;

drop policy if exists "publico_puede_reservar"   on public.reservaciones;
drop policy if exists "admin_ve_reservaciones"   on public.reservaciones;
drop policy if exists "admin_edita_reservaciones" on public.reservaciones;
drop policy if exists "admin_borra_reservaciones" on public.reservaciones;

drop policy if exists "publico_puede_enviar"     on public.solicitudes;
drop policy if exists "admin_puede_ver"          on public.solicitudes;
drop policy if exists "admin_puede_editar"       on public.solicitudes;
drop policy if exists "admin_puede_borrar"       on public.solicitudes;

drop policy if exists "publico_puede_opinar"     on public.resenas;
drop policy if exists "publico_lee_aprobadas"    on public.resenas;
drop policy if exists "admin_ve_resenas"         on public.resenas;
drop policy if exists "admin_edita_resenas"      on public.resenas;
drop policy if exists "admin_borra_resenas"      on public.resenas;

-- Reservaciones
create policy "publico_puede_reservar" on public.reservaciones
  for insert to anon
  with check (estado = 'pendiente' and notas is null and fecha_salida >= current_date - 1);
create policy "admin_ve_reservaciones"    on public.reservaciones for select to authenticated using (true);
create policy "admin_edita_reservaciones" on public.reservaciones for update to authenticated using (true) with check (true);
create policy "admin_borra_reservaciones" on public.reservaciones for delete to authenticated using (true);

-- Solicitudes
create policy "publico_puede_enviar" on public.solicitudes
  for insert to anon
  with check (estado = 'nuevo' and notas is null);
create policy "admin_puede_ver"    on public.solicitudes for select to authenticated using (true);
create policy "admin_puede_editar" on public.solicitudes for update to authenticated using (true) with check (true);
create policy "admin_puede_borrar" on public.solicitudes for delete to authenticated using (true);

-- Reseñas: el público envía (siempre sin aprobar) y solo lee las aprobadas
create policy "publico_puede_opinar" on public.resenas
  for insert to anon
  with check (aprobada = false);
create policy "publico_lee_aprobadas" on public.resenas
  for select to anon using (aprobada = true);
create policy "admin_ve_resenas"    on public.resenas for select to authenticated using (true);
create policy "admin_edita_resenas" on public.resenas for update to authenticated using (true) with check (true);
create policy "admin_borra_resenas" on public.resenas for delete to authenticated using (true);
