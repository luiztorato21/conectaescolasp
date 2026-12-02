-- Execute no SQL Editor de um projeto Supabase dedicado ao roleplay.
create extension if not exists pgcrypto;

create table if not exists public.cohorts (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  ure_name text not null default 'URE Horizonte Paulista (fictícia)',
  deadline_text text not null default to_char((now() at time zone 'America/Sao_Paulo')::date, 'DD/MM/YYYY'),
  status text not null default 'draft' check (status in ('draft', 'active', 'classified')),
  created_at timestamptz not null default now(),
  activated_at timestamptz,
  classified_at timestamptz
);
create unique index if not exists one_active_cohort on public.cohorts ((status)) where status = 'active';

create table if not exists public.schools (
  id uuid primary key default gen_random_uuid(),
  cohort_id uuid not null references public.cohorts(id) on delete cascade,
  code text not null,
  name text not null,
  city text not null,
  pei boolean not null default false,
  levels text[] not null default '{}',
  unique (cohort_id, code)
);

create table if not exists public.participants (
  id uuid primary key default gen_random_uuid(),
  cohort_id uuid not null references public.cohorts(id) on delete cascade,
  real_name text not null,
  email text,
  reference text not null default '',
  role text not null check (role in ('teacher', 'director')),
  persona_name text not null,
  persona_data jsonb not null default '{}'::jsonb,
  school_id uuid references public.schools(id),
  invite_hash text not null unique,
  invite_ciphertext text not null,
  email_status text not null default 'not_sent' check (email_status in ('not_sent', 'sent', 'failed')),
  email_sent_at timestamptz,
  first_accessed_at timestamptz,
  profile jsonb not null default '{}'::jsonb,
  submitted_at timestamptz,
  result_school_id uuid references public.schools(id),
  created_at timestamptz not null default now(),
  unique (cohort_id, email),
  unique (school_id)
);

create table if not exists public.teacher_choices (
  teacher_id uuid not null references public.participants(id) on delete cascade,
  school_id uuid not null references public.schools(id) on delete cascade,
  priority integer not null check (priority between 1 and 20),
  primary key (teacher_id, school_id),
  unique (teacher_id, priority)
);

create table if not exists public.director_decisions (
  director_id uuid not null references public.participants(id) on delete cascade,
  teacher_id uuid not null references public.participants(id) on delete cascade,
  decision text not null check (decision in ('connected', 'not_connected')),
  updated_at timestamptz not null default now(),
  primary key (director_id, teacher_id)
);
create unique index if not exists one_connection_per_director
  on public.director_decisions (director_id) where decision = 'connected';

create table if not exists public.email_events (
  id bigint generated always as identity primary key,
  participant_id uuid not null references public.participants(id) on delete cascade,
  status text not null,
  detail text,
  created_at timestamptz not null default now()
);

create table if not exists public.audit_events (
  id bigint generated always as identity primary key,
  actor text not null,
  action text not null,
  participant_id uuid references public.participants(id) on delete set null,
  cohort_id uuid references public.cohorts(id),
  created_at timestamptz not null default now()
);

-- O navegador nunca consulta o banco diretamente. A API da Vercel aplica
-- os papéis e usa a chave de serviço apenas no servidor.
alter table public.cohorts enable row level security;
alter table public.schools enable row level security;
alter table public.participants enable row level security;
alter table public.teacher_choices enable row level security;
alter table public.director_decisions enable row level security;
alter table public.email_events enable row level security;
alter table public.audit_events enable row level security;
revoke all on public.cohorts, public.schools, public.participants,
  public.teacher_choices, public.director_decisions, public.email_events,
  public.audit_events from anon, authenticated;

create or replace function public.save_teacher_profile(
  p_teacher uuid, p_profile jsonb, p_schools uuid[], p_submit boolean
) returns void language plpgsql security invoker as $$
declare
  v_teacher public.participants%rowtype;
  v_school uuid;
  v_position integer := 0;
begin
  select * into v_teacher from public.participants where id = p_teacher for update;
  if not found or v_teacher.role <> 'teacher' then raise exception 'Professor inválido'; end if;
  if (select status from public.cohorts where id = v_teacher.cohort_id) <> 'active' then
    raise exception 'A turma não está ativa';
  end if;
  if cardinality(p_schools) > 20 then raise exception 'Máximo de 20 escolas'; end if;
  if (select count(distinct x) from unnest(p_schools) x) <> cardinality(p_schools) then
    raise exception 'Escolas repetidas';
  end if;
  if exists (select 1 from unnest(p_schools) x left join public.schools s
    on s.id = x and s.cohort_id = v_teacher.cohort_id where s.id is null) then
    raise exception 'Escola fora da turma';
  end if;
  if exists (select 1 from unnest(p_schools) x join public.schools s on s.id=x
    where s.pei and not coalesce((v_teacher.persona_data->>'pei')::boolean,false)) then
    raise exception 'Professor sem credenciamento PEI';
  end if;
  if p_submit and (cardinality(p_schools) = 0 or coalesce(p_profile->>'photo','') = ''
    or coalesce(p_profile->>'video','') = ''
    or jsonb_array_length(coalesce(p_profile->'subjects','[]'::jsonb)) = 0) then
    raise exception 'Complete foto, disciplinas, vídeo e escolas';
  end if;
  update public.participants set profile = p_profile,
    submitted_at = case when p_submit then coalesce(submitted_at, now()) else submitted_at end where id = p_teacher;
  delete from public.teacher_choices where teacher_id = p_teacher;
  foreach v_school in array p_schools loop
    v_position := v_position + 1;
    insert into public.teacher_choices (teacher_id, school_id, priority)
      values (p_teacher, v_school, v_position);
  end loop;
end $$;

create or replace function public.set_director_decision(
  p_director uuid, p_teacher uuid, p_decision text
) returns void language plpgsql security invoker as $$
declare
  v_director public.participants%rowtype;
  v_teacher public.participants%rowtype;
begin
  if p_decision not in ('connected','not_connected') then raise exception 'Decisão inválida'; end if;
  select * into v_director from public.participants where id=p_director for update;
  select * into v_teacher from public.participants where id=p_teacher;
  if exists (select 1 from public.director_decisions where director_id=p_director and decision='connected') then
    raise exception 'Decisão do diretor já concluída'; end if;
  if v_director.role <> 'director' or v_teacher.role <> 'teacher'
    or v_director.cohort_id <> v_teacher.cohort_id then raise exception 'Participantes inválidos'; end if;
  if (select status from public.cohorts where id=v_director.cohort_id) <> 'active' then
    raise exception 'A turma não está ativa'; end if;
  if v_teacher.submitted_at is null or not exists (
    select 1 from public.teacher_choices where teacher_id=p_teacher
      and school_id=v_director.school_id) then raise exception 'Professor não escolheu esta escola'; end if;
  if p_decision='connected' and exists (
    select 1 from public.director_decisions where director_id=p_director
      and teacher_id<>p_teacher and decision='connected') then
    raise exception 'O diretor já conectou um professor'; end if;
  insert into public.director_decisions (director_id,teacher_id,decision)
    values (p_director,p_teacher,p_decision)
    on conflict (director_id,teacher_id) do update
      set decision=excluded.decision, updated_at=now();
end $$;

create or replace function public.classify_cohort(p_cohort uuid)
returns void language plpgsql security invoker as $$
begin
  perform 1 from public.cohorts where id=p_cohort and status='active' for update;
  if not found then raise exception 'Turma não está ativa'; end if;
  update public.participants p set result_school_id = (
    select c.school_id from public.teacher_choices c
      join public.participants d on d.school_id=c.school_id and d.role='director'
      join public.director_decisions x on x.director_id=d.id
        and x.teacher_id=p.id and x.decision='connected'
      where c.teacher_id=p.id order by c.priority limit 1
  ) where p.cohort_id=p_cohort and p.role='teacher';
  update public.cohorts set status='classified', classified_at=now() where id=p_cohort;
end $$;

revoke execute on function public.save_teacher_profile(uuid,jsonb,uuid[],boolean) from public, anon, authenticated;
revoke execute on function public.set_director_decision(uuid,uuid,text) from public, anon, authenticated;
revoke execute on function public.classify_cohort(uuid) from public, anon, authenticated;

-- Projetos criados sem concessões automáticas na Data API exigem privilégios
-- explícitos para a chave de servidor. Anon/authenticated seguem sem acesso.
grant usage on schema public to service_role;
grant all on public.cohorts, public.schools, public.participants,
  public.teacher_choices, public.director_decisions, public.email_events,
  public.audit_events to service_role;
grant usage, select on all sequences in schema public to service_role;
grant execute on function public.save_teacher_profile(uuid,jsonb,uuid[],boolean) to service_role;
grant execute on function public.set_director_decision(uuid,uuid,text) to service_role;
grant execute on function public.classify_cohort(uuid) to service_role;

-- Preserve audit records when a participant or an entire cohort is removed.
alter table public.audit_events drop constraint if exists audit_events_participant_id_fkey;
alter table public.audit_events add constraint audit_events_participant_id_fkey foreign key (participant_id) references public.participants(id) on delete set null;
alter table public.audit_events drop constraint if exists audit_events_cohort_id_fkey;
alter table public.audit_events add constraint audit_events_cohort_id_fkey foreign key (cohort_id) references public.cohorts(id) on delete set null;
create or replace function public.delete_cohort(p_cohort uuid) returns void language plpgsql security invoker as $$
begin
  perform 1 from public.cohorts where id=p_cohort for update;
  if not found then raise exception 'Turma não encontrada'; end if;
  delete from public.cohorts where id=p_cohort;
  insert into public.audit_events(actor,action) values ('admin','delete_cohort');
end $$;
revoke execute on function public.delete_cohort(uuid) from public, anon, authenticated;
grant execute on function public.delete_cohort(uuid) to service_role;

-- Resumo para a grade do diretor; o currículo completo é buscado ao abrir o candidato.
create index if not exists teacher_choices_school_teacher_idx on public.teacher_choices(school_id, teacher_id);
create index if not exists participants_cohort_role_idx on public.participants(cohort_id, role);
create or replace function public.director_candidates_summary(p_director uuid)
returns table(id uuid, cohort_id uuid, role text, persona_name text, persona_data jsonb, school_id uuid, profile jsonb, submitted_at timestamptz, result_school_id uuid)
language sql stable security invoker as $$
 select t.id, t.cohort_id, t.role, t.persona_name, t.persona_data, t.school_id,
 jsonb_build_object('subjects', coalesce(t.profile->'subjects','[]'::jsonb), 'photo', coalesce(nullif(t.profile->>'photo_thumbnail',''), t.profile->>'photo', '')),
 t.submitted_at, t.result_school_id
 from public.participants d join public.teacher_choices c on c.school_id=d.school_id
 join public.participants t on t.id=c.teacher_id and t.cohort_id=d.cohort_id
 where d.id=p_director and d.role='director' and t.role='teacher' and t.submitted_at is not null;
$$;
revoke execute on function public.director_candidates_summary(uuid) from public, anon, authenticated;
grant execute on function public.director_candidates_summary(uuid) to service_role;
