-- ============================================================
-- Biology & Geology platform - database schema
-- Run this whole file once in Supabase -> SQL Editor -> Run
-- ASCII only, no single quotes: safe to copy from any phone
-- ============================================================

create extension if not exists pgcrypto;

-- ---------- students (matches the codes CSV: index, code) ----------
create table if not exists students (
  id          uuid primary key default gen_random_uuid(),
  idx         integer unique,
  code        text unique not null,
  name        text,
  phone       text,
  password_hash     text,
  password_set_at   timestamptz,
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);
create index if not exists students_code_idx on students (code);

-- ---------- content ----------
create table if not exists subjects (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  grade      text not null,
  teacher    text,
  created_at timestamptz not null default now()
);

create table if not exists chapters (
  id         uuid primary key default gen_random_uuid(),
  subject_id uuid not null references subjects(id) on delete cascade,
  position   integer not null default 0,
  title      text not null,
  note       text
);

create table if not exists lessons (
  id             uuid primary key default gen_random_uuid(),
  chapter_id     uuid not null references chapters(id) on delete cascade,
  position       integer not null default 0,
  title          text not null,
  minutes        integer not null default 15,
  summary        text,
  body           text[] not null default array[]::text[],
  points         text[] not null default array[]::text[],
  video_provider text,
  video_id       text,
  file_url       text,
  updated_at     timestamptz not null default now()
);

create table if not exists questions (
  id         uuid primary key default gen_random_uuid(),
  lesson_id  uuid not null references lessons(id) on delete cascade,
  position   integer not null default 0,
  q          text not null,
  options    text[] not null,
  correct    integer not null default 0,
  why        text
);

-- ---------- results: one row per attempt ----------
create table if not exists results (
  id         uuid primary key default gen_random_uuid(),
  student_id uuid not null references students(id) on delete cascade,
  lesson_id  uuid not null references lessons(id) on delete cascade,
  score      integer not null,
  total      integer not null,
  answers    integer[] not null default array[]::integer[],
  created_at timestamptz not null default now()
);
create index if not exists results_student_idx on results (student_id, lesson_id);

create or replace view student_progress as
select student_id, lesson_id,
       count(*)              as attempts,
       max(score)            as best_score,
       max(created_at)       as last_at
from results
group by student_id, lesson_id;

-- ---------- security ----------
alter table students enable row level security;
alter table results  enable row level security;
alter table subjects enable row level security;
alter table chapters enable row level security;
alter table lessons  enable row level security;
alter table questions enable row level security;

drop policy if exists content_read_subjects on subjects;
create policy content_read_subjects  on subjects  for select using (true);
drop policy if exists content_read_chapters on chapters;
create policy content_read_chapters  on chapters  for select using (true);
drop policy if exists content_read_lessons on lessons;
create policy content_read_lessons   on lessons   for select using (true);
drop policy if exists content_read_questions on questions;
create policy content_read_questions on questions for select using (true);

-- ---------- login ----------
create or replace function student_login(p_code text, p_password text default null)
returns table (student_id uuid, code text, name text, needs_password boolean, ok boolean)
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare s students;
begin
  select * into s from students st
   where upper(trim(st.code)) = upper(trim(p_code)) and st.active limit 1;

  if s.id is null then
    return query select null::uuid, null::text, null::text, false, false;
    return;
  end if;

  if s.password_hash is null then
    return query select s.id, s.code, s.name, true, true;
    return;
  end if;

  return query select s.id, s.code, s.name, false,
    (p_password is not null and s.password_hash = crypt(p_password, s.password_hash));
end $$;

create or replace function student_set_password(p_code text, p_password text)
returns boolean language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare s students;
begin
  select * into s from students st
   where upper(trim(st.code)) = upper(trim(p_code)) and st.active limit 1;
  if s.id is null then raise exception $m$invalid code$m$; end if;
  if s.password_hash is not null then raise exception $m$password already set$m$; end if;
  if p_password is null or length(p_password) < 6 then raise exception $m$weak password$m$; end if;

  update students
     set password_hash = crypt(p_password, gen_salt($s$bf$s$)), password_set_at = now()
   where id = s.id;
  return true;
end $$;

create or replace function teacher_reset_password(p_code text)
returns boolean language plpgsql security definer set search_path = public, extensions, pg_temp as $$
begin
  update students st set password_hash = null, password_set_at = null
   where upper(trim(st.code)) = upper(trim(p_code));
  return found;
end $$;

-- ---------- save a result ----------
create or replace function save_result(p_code text, p_lesson uuid, p_score int, p_total int, p_answers int[])
returns void language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare sid uuid;
begin
  select st.id into sid from students st where upper(trim(st.code)) = upper(trim(p_code)) and st.active limit 1;
  if sid is null then raise exception $m$invalid code$m$; end if;
  insert into results (student_id, lesson_id, score, total, answers)
  values (sid, p_lesson, p_score, p_total, p_answers);
end;
$$;

-- ---------- grants for the publishable (anon) key ----------
revoke all on students from anon, authenticated;
revoke all on results  from anon, authenticated;
grant select on subjects, chapters, lessons, questions to anon, authenticated;
grant execute on function student_login(text, text)        to anon, authenticated;
grant execute on function student_set_password(text, text)  to anon, authenticated;
grant execute on function save_result(text, uuid, int, int, int[]) to anon, authenticated;
revoke all on function teacher_reset_password(text) from anon, authenticated;

-- the progress view reads results as its owner, so it must not be reachable
-- with the publishable key (default privileges would otherwise expose it)
revoke all on student_progress from anon, authenticated;
alter view student_progress set (security_invoker = true);

-- ============================================================
-- إضافات: سجل النشاط، جلسة الطالب، الإعلانات، تصدير Excel
-- (نفس اللي متطبق على قاعدة البيانات بالفعل)
-- ============================================================

create table if not exists public.activity_log (
  id bigserial primary key,
  student_id uuid not null references public.students(id) on delete cascade,
  student_code text not null,
  kind text not null,
  lesson_id uuid,
  lesson_title text,
  seconds integer,
  meta jsonb not null default '{}'::jsonb,
  at timestamptz not null default now()
);
create index if not exists activity_log_student_at on public.activity_log(student_id, at desc);
create index if not exists activity_log_at_idx on public.activity_log(at desc);
alter table public.activity_log enable row level security;
revoke all on public.activity_log from anon, authenticated;
alter table public.students add column if not exists session_token text;
alter table public.students add column if not exists session_at timestamptz;

create or replace function public.student_start_session(p_code text, p_password text default null)
returns jsonb language plpgsql security definer set search_path = public, extensions, pg_temp as $f$
declare s students; tok text;
begin
  select * into s from students st where upper(st.code) = upper(trim(p_code)) and st.active limit 1;
  if s.id is null then return jsonb_build_object('ok', false, 'reason', 'invalid'); end if;
  if s.password_hash is null then return jsonb_build_object('ok', false, 'reason', 'no_password'); end if;
  if p_password is null or s.password_hash <> crypt(p_password, s.password_hash) then
    return jsonb_build_object('ok', false, 'reason', 'bad_password');
  end if;
  tok := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  update students set session_token = tok, session_at = now() where id = s.id;
  insert into activity_log (student_id, student_code, kind) values (s.id, s.code, 'login');
  return jsonb_build_object('ok', true, 'token', tok, 'code', s.code, 'name', coalesce(s.name, ''));
end $f$;

create or replace function public.log_activity(p_token text, p_kind text, p_lesson uuid default null, p_seconds integer default null, p_meta jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = public, extensions, pg_temp as $f$
declare s students; lt text;
begin
  if p_kind not in ('login', 'logout', 'exam_start', 'exam_submit', 'lesson_open', 'password_set') then
    return jsonb_build_object('ok', false, 'reason', 'kind');
  end if;
  select * into s from students st where st.session_token = p_token and st.active limit 1;
  if s.id is null then return jsonb_build_object('ok', false, 'reason', 'no_session'); end if;
  if p_lesson is not null then select title into lt from lessons where id = p_lesson; end if;
  insert into activity_log (student_id, student_code, kind, lesson_id, lesson_title, seconds, meta)
  values (s.id, s.code, p_kind, p_lesson, lt, p_seconds, coalesce(p_meta, '{}'::jsonb));
  return jsonb_build_object('ok', true);
end $f$;

create or replace function public.student_end_session(p_token text)
returns jsonb language plpgsql security definer set search_path = public, extensions, pg_temp as $f$
declare s students; dur integer;
begin
  select * into s from students st where st.session_token = p_token limit 1;
  if s.id is null then return jsonb_build_object('ok', false); end if;
  dur := greatest(0, extract(epoch from (now() - coalesce(s.session_at, now())))::int);
  insert into activity_log (student_id, student_code, kind, seconds)
  values (s.id, s.code, 'logout', dur);
  update students set session_token = null, session_at = null where id = s.id;
  return jsonb_build_object('ok', true, 'seconds', dur);
end $f$;

create or replace function public.admin_students_activity(p_password text, p_limit integer default 50, p_offset integer default 0, p_filter text default null)
returns table(id uuid, idx integer, code text, used boolean, expires_at timestamptz, last_at timestamptz, last_kind text, logins integer, exams integer)
language plpgsql security definer set search_path = public, extensions, pg_temp as $f$
begin
  if not admin_check(p_password) then raise exception $m$bad password$m$; end if;
  return query
    select s.id, s.idx, s.code, (s.code_used_at is not null), code_expiry_at(s.code_issued_at),
           a.last_at, a.last_kind, coalesce(a.logins, 0)::int, coalesce(a.exams, 0)::int
      from students s
      left join (
        select l.student_id,
               max(l.at) as last_at,
               (array_agg(l.kind order by l.at desc))[1] as last_kind,
               count(*) filter (where l.kind = 'login') as logins,
               count(*) filter (where l.kind = 'exam_submit') as exams
          from activity_log l group by l.student_id
      ) a on a.student_id = s.id
     where p_filter is null or s.code ilike p_filter || $p$%$p$ or s.idx::text = p_filter
     order by coalesce(a.last_at, s.code_issued_at) desc nulls last
     limit greatest(p_limit, 0) offset greatest(p_offset, 0);
end $f$;

create or replace function public.admin_student_log(p_password text, p_code text, p_limit integer default 300)
returns jsonb language plpgsql security definer set search_path = public, extensions, pg_temp as $f$
declare sid uuid; out jsonb;
begin
  if not admin_check(p_password) then raise exception $m$bad password$m$; end if;
  select st.id into sid from students st where upper(st.code) = upper(trim(p_code)) limit 1;
  if sid is null then return '[]'::jsonb; end if;
  select coalesce(jsonb_agg(x), '[]'::jsonb) into out from (
    select jsonb_build_object('kind', a.kind, 'at', a.at, 'seconds', a.seconds,
             'lesson', a.lesson_title, 'meta', a.meta) as x
      from activity_log a
     where a.student_id = sid
     order by a.at desc
     limit greatest(p_limit, 1)
  ) t;
  return out;
end $f$;

create or replace function public.admin_clear_student(p_password text, p_code text)
returns jsonb language plpgsql security definer set search_path = public, extensions, pg_temp as $f$
declare sid uuid;
begin
  if not admin_check(p_password) then raise exception $m$bad password$m$; end if;
  select st.id into sid from students st where upper(st.code) = upper(trim(p_code)) limit 1;
  if sid is null then return jsonb_build_object('ok', false, 'reason', 'not_found'); end if;
  delete from results where student_id = sid;
  delete from activity_log where student_id = sid;
  update students set session_token = null, session_at = null where id = sid;
  return jsonb_build_object('ok', true, 'code', p_code);
end $f$;

create or replace function public.admin_delete_student(p_password text, p_code text)
returns jsonb language plpgsql security definer set search_path = public, extensions, pg_temp as $f$
declare sid uuid;
begin
  if not admin_check(p_password) then raise exception $m$bad password$m$; end if;
  select st.id into sid from students st where upper(st.code) = upper(trim(p_code)) limit 1;
  if sid is null then return jsonb_build_object('ok', false, 'reason', 'not_found'); end if;
  delete from results where student_id = sid;
  delete from activity_log where student_id = sid;
  delete from students where id = sid;
  return jsonb_build_object('ok', true, 'code', p_code);
end $f$;

create table if not exists public.announcements (
  id bigserial primary key,
  body text not null,
  created_at timestamptz not null default now(),
  active boolean not null default true
);
alter table public.announcements enable row level security;
revoke all on public.announcements from anon, authenticated;

create or replace function public.public_announcements(p_limit integer default 3)
returns jsonb language sql security definer set search_path = public, extensions, pg_temp as $f$
  select coalesce(jsonb_agg(x), '[]'::jsonb) from (
    select jsonb_build_object('id', a.id, 'body', a.body, 'at', a.created_at) as x
      from announcements a
     where a.active
     order by a.created_at desc
     limit greatest(p_limit, 1)
  ) t;
$f$;

create or replace function public.admin_add_announcement(p_password text, p_body text)
returns jsonb language plpgsql security definer set search_path = public, extensions, pg_temp as $f$
declare nid bigint;
begin
  if not admin_check(p_password) then raise exception $m$bad password$m$; end if;
  if p_body is null or length(btrim(p_body)) = 0 then return jsonb_build_object('ok', false, 'reason', 'empty'); end if;
  insert into announcements (body) values (btrim(p_body)) returning id into nid;
  return jsonb_build_object('ok', true, 'id', nid);
end $f$;

create or replace function public.admin_announcements(p_password text, p_limit integer default 20)
returns jsonb language plpgsql security definer set search_path = public, extensions, pg_temp as $f$
declare out jsonb;
begin
  if not admin_check(p_password) then raise exception $m$bad password$m$; end if;
  select coalesce(jsonb_agg(x), '[]'::jsonb) into out from (
    select jsonb_build_object('id', a.id, 'body', a.body, 'at', a.created_at, 'active', a.active) as x
      from announcements a order by a.created_at desc limit greatest(p_limit, 1)
  ) t;
  return out;
end $f$;

create or replace function public.admin_delete_announcement(p_password text, p_id bigint)
returns jsonb language plpgsql security definer set search_path = public, extensions, pg_temp as $f$
begin
  if not admin_check(p_password) then raise exception $m$bad password$m$; end if;
  delete from announcements where id = p_id;
  return jsonb_build_object('ok', true);
end $f$;

create or replace function public.admin_results_export(p_password text)
returns jsonb language plpgsql security definer set search_path = public, extensions, pg_temp as $f$
declare out jsonb;
begin
  if not admin_check(p_password) then raise exception $m$bad password$m$; end if;
  select coalesce(jsonb_agg(x order by x->>'idx'), '[]'::jsonb) into out from (
    select jsonb_build_object('idx', s.idx, 'code', s.code, 'student', coalesce(s.name, ''),
             'chapter', coalesce(c.title, ''), 'lesson', coalesce(l.title, ''),
             'score', r.score, 'total', r.total, 'at', r.created_at) as x
      from results r
      join students s on s.id = r.student_id
      left join lessons l on l.id = r.lesson_id
      left join chapters c on c.id = l.chapter_id
  ) t;
  return out;
end $f$;

create or replace function public.admin_activity_export(p_password text, p_limit integer default 20000)
returns jsonb language plpgsql security definer set search_path = public, extensions, pg_temp as $f$
declare out jsonb;
begin
  if not admin_check(p_password) then raise exception $m$bad password$m$; end if;
  select coalesce(jsonb_agg(x), '[]'::jsonb) into out from (
    select jsonb_build_object('idx', s.idx, 'code', a.student_code, 'student', coalesce(s.name, ''),
             'kind', a.kind, 'lesson', coalesce(a.lesson_title, ''), 'seconds', a.seconds,
             'at', a.at, 'meta', a.meta) as x
      from activity_log a left join students s on s.id = a.student_id
     order by a.at desc
     limit greatest(p_limit, 1)
  ) t;
  return out;
end $f$;
