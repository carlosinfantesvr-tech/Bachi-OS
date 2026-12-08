-- BACHI OS · Esquema PostgreSQL para Supabase (con Row Level Security)
-- Ejecuta este script en el Editor SQL de Supabase si conectas SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY.

create extension if not exists "pgcrypto";

create table if not exists public.users (
  id text primary key,
  email text unique,
  display_name text not null default 'Estudiante',
  course_label text not null default '1.º Bachillerato · Tecnológico',
  created_at timestamptz not null default now()
);

create table if not exists public.subjects (
  id text primary key,
  user_id text not null references public.users(id) on delete cascade,
  name text not null,
  short_name text not null,
  color text not null default '#8b5cf6',
  teacher text not null default '',
  room text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.schedule_slots (
  id text primary key,
  user_id text not null references public.users(id) on delete cascade,
  day text not null check (day in ('lunes', 'martes', 'miercoles', 'jueves', 'viernes')),
  slot_order integer not null,
  is_break boolean not null default false,
  subject_id text references public.subjects(id) on delete set null,
  label text not null,
  start_time text not null default '',
  end_time text not null default ''
);

create table if not exists public.tasks (
  id text primary key,
  user_id text not null references public.users(id) on delete cascade,
  subject_id text references public.subjects(id) on delete set null,
  subject_name text not null,
  title text not null,
  description text not null default '',
  task_type text not null default 'deberes' check (task_type in ('deberes', 'trabajo', 'entrega', 'estudio')),
  due_date text not null,
  priority text not null default 'media' check (priority in ('alta', 'media', 'baja')),
  completed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.exams (
  id text primary key,
  user_id text not null references public.users(id) on delete cascade,
  subject_id text references public.subjects(id) on delete set null,
  subject_name text not null,
  title text not null,
  description text not null default '',
  exam_date text not null,
  exam_time text not null default '',
  room text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.grades (
  id text primary key,
  user_id text not null references public.users(id) on delete cascade,
  subject_id text references public.subjects(id) on delete set null,
  subject_name text not null,
  trimester integer not null check (trimester in (1, 2, 3)),
  category text not null check (category in ('final', 'examen', 'trabajo', 'practica', 'proyecto')),
  title text not null,
  score numeric(4,2) check (score >= 0 and score <= 10),
  weight numeric(5,2) check (weight >= 0 and weight <= 100),
  date text not null default '',
  notes text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.conversations (
  id text primary key,
  user_id text not null references public.users(id) on delete cascade,
  title text not null default 'Nueva conversación',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.messages (
  id text primary key,
  conversation_id text not null references public.conversations(id) on delete cascade,
  user_id text not null references public.users(id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  pending_action jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.settings (
  user_id text primary key references public.users(id) on delete cascade,
  student_name text not null default 'Estudiante',
  course_label text not null default '1.º Bachillerato · Tecnológico',
  active_trimester integer not null default 2 check (active_trimester in (1, 2, 3)),
  updated_at timestamptz not null default now()
);

alter table public.users enable row level security;
alter table public.subjects enable row level security;
alter table public.schedule_slots enable row level security;
alter table public.tasks enable row level security;
alter table public.exams enable row level security;
alter table public.grades enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.settings enable row level security;

create policy "users_own" on public.users for all using (auth.uid()::text = id) with check (auth.uid()::text = id);
create policy "subjects_own" on public.subjects for all using (auth.uid()::text = user_id) with check (auth.uid()::text = user_id);
create policy "schedule_own" on public.schedule_slots for all using (auth.uid()::text = user_id) with check (auth.uid()::text = user_id);
create policy "tasks_own" on public.tasks for all using (auth.uid()::text = user_id) with check (auth.uid()::text = user_id);
create policy "exams_own" on public.exams for all using (auth.uid()::text = user_id) with check (auth.uid()::text = user_id);
create policy "grades_own" on public.grades for all using (auth.uid()::text = user_id) with check (auth.uid()::text = user_id);
create policy "conversations_own" on public.conversations for all using (auth.uid()::text = user_id) with check (auth.uid()::text = user_id);
create policy "messages_own" on public.messages for all using (auth.uid()::text = user_id) with check (auth.uid()::text = user_id);
create policy "settings_own" on public.settings for all using (auth.uid()::text = user_id) with check (auth.uid()::text = user_id);
