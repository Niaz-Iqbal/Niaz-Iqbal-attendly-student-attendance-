create extension if not exists pgcrypto;

create table if not exists public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  role text not null default 'admin' check (role in ('admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.classes (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists classes_name_lower_unique on public.classes (lower(name));

create table if not exists public.sections (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete restrict,
  name text not null check (length(trim(name)) between 1 and 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint sections_id_class_unique unique (id, class_id)
);
create unique index if not exists sections_class_name_lower_unique on public.sections (class_id, lower(name));
create index if not exists sections_class_id_idx on public.sections (class_id);

create table if not exists public.students (
  id uuid primary key default gen_random_uuid(),
  full_name text not null check (length(trim(full_name)) between 1 and 120),
  roll_number text not null check (length(trim(roll_number)) between 1 and 40),
  class_id uuid not null references public.classes(id) on delete restrict,
  section_id uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint students_section_class_fk foreign key (section_id, class_id)
    references public.sections(id, class_id) on delete restrict
);
create unique index if not exists students_roll_number_lower_unique on public.students (lower(roll_number));
create index if not exists students_class_section_idx on public.students (class_id, section_id);
create index if not exists students_name_idx on public.students (full_name);

create table if not exists public.attendance (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  attendance_date date not null,
  status text not null check (status in ('present', 'absent', 'late', 'leave')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint attendance_student_date_unique unique (student_id, attendance_date)
);
create index if not exists attendance_date_idx on public.attendance (attendance_date);
create index if not exists attendance_student_date_idx on public.attendance (student_id, attendance_date);

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

do $$
declare
  target_table text;
begin
  foreach target_table in array array['users', 'classes', 'sections', 'students', 'attendance']
  loop
    execute format('drop trigger if exists set_updated_at on public.%I', target_table);
    execute format('create trigger set_updated_at before update on public.%I for each row execute function public.touch_updated_at()', target_table);
  end loop;
end $$;

create or replace function public.create_admin_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.users (id, email, role)
  values (new.id, coalesce(new.email, ''), 'admin')
  on conflict (id) do update set email = excluded.email;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.create_admin_profile();
revoke all on function public.create_admin_profile() from public, anon, authenticated;
revoke all on function public.touch_updated_at() from public, anon, authenticated;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.users
    where id = (select auth.uid()) and role = 'admin'
  );
$$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;

alter table public.users enable row level security;
alter table public.classes enable row level security;
alter table public.sections enable row level security;
alter table public.students enable row level security;
alter table public.attendance enable row level security;

grant usage on schema public to authenticated;
grant select on public.users to authenticated;
grant select, insert, update, delete on public.classes, public.sections, public.students, public.attendance to authenticated;

drop policy if exists "Admins can read their own profile" on public.users;
create policy "Admins can read their own profile" on public.users
  for select to authenticated using (id = (select auth.uid()));

drop policy if exists "Admins manage classes" on public.classes;
create policy "Admins manage classes" on public.classes
  for all to authenticated using ((select public.is_admin()))
  with check ((select public.is_admin()));

drop policy if exists "Admins manage sections" on public.sections;
create policy "Admins manage sections" on public.sections
  for all to authenticated using ((select public.is_admin()))
  with check ((select public.is_admin()));

drop policy if exists "Admins manage students" on public.students;
create policy "Admins manage students" on public.students
  for all to authenticated using ((select public.is_admin()))
  with check ((select public.is_admin()));

drop policy if exists "Admins manage attendance" on public.attendance;
create policy "Admins manage attendance" on public.attendance
  for all to authenticated using ((select public.is_admin()))
  with check ((select public.is_admin()));
