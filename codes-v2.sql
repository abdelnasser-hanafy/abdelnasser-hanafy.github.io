-- ============================================================
-- Student codes: single use for the first login, expiry window,
-- regenerate from the panel. Run after schema.sql + admin-schema.sql.
-- ASCII only, no single quotes.
-- ============================================================

alter table students add column if not exists code_issued_at timestamptz not null default now();
alter table students add column if not exists code_used_at   timestamptz;

insert into settings (key, value)
select $k$code_expiry_days$k$, $v$30$v$
where not exists (select 1 from settings where key = $k$code_expiry_days$k$);

create or replace function gen_student_code()
returns text language plpgsql set search_path = public, extensions, pg_temp as $$
declare
  alphabet constant text := $a$ABCDEFGHJKLMNPQRSTUVWXYZ23456789$a$;
  out text := btrim($e$ $e$);
  i int;
begin
  for i in 1..8 loop
    out := out || substr(alphabet, 1 + floor(random() * 32)::int, 1);
  end loop;
  return substr(out, 1, 4) || $d$-$d$ || substr(out, 5, 4);
end $$;

-- usable while never claimed and inside the expiry window (0 = no expiry)
create or replace function code_is_valid(p_used timestamptz, p_issued timestamptz)
returns boolean language sql stable set search_path = public, extensions, pg_temp as $$
  select p_used is null and (
    coalesce((select value::int from settings where key = $k$code_expiry_days$k$), 0) = 0
    or p_issued > now() - (coalesce((select value::int from settings where key = $k$code_expiry_days$k$), 0) || $d$ days$d$)::interval
  );
$$;

create or replace function code_expiry_at(p_issued timestamptz)
returns timestamptz language sql stable set search_path = public, extensions, pg_temp as $$
  select case when coalesce((select value::int from settings where key = $k$code_expiry_days$k$), 0) = 0
              then null
              else p_issued + (coalesce((select value::int from settings where key = $k$code_expiry_days$k$), 0) || $d$ days$d$)::interval
         end;
$$;

-- ---------- login ----------
-- First time: the code alone says which student it is, and it must be unused and unexpired.
-- After that: the code only works together with the password that student set.
drop function if exists student_login(text, text);
create or replace function student_login(p_code text, p_password text default null)
returns table (student_id uuid, code text, name text, needs_password boolean, ok boolean, expires_at timestamptz, code_used boolean)
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare s students;
begin
  select * into s from students st where upper(st.code) = upper(trim(p_code)) and st.active limit 1;

  if s.id is null then
    return query select null::uuid, null::text, null::text, false, false, null::timestamptz, false;
    return;
  end if;

  if s.code_used_at is null then
    if not code_is_valid(s.code_used_at, s.code_issued_at) then
      return query select s.id, s.code, s.name, false, false, code_expiry_at(s.code_issued_at), false;
      return;
    end if;
    if s.password_hash is null then
      return query select s.id, s.code, s.name, true, true, null::timestamptz, false;
      return;
    end if;
  end if;

  return query select s.id, s.code, s.name, false,
    (p_password is not null and s.password_hash = crypt(p_password, s.password_hash)),
    null::timestamptz, (s.code_used_at is not null);
end $$;

-- first login: sets the password and burns the code
create or replace function student_set_password(p_code text, p_password text)
returns boolean language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare s students;
begin
  select * into s from students st where upper(st.code) = upper(trim(p_code)) and st.active limit 1;
  if s.id is null then raise exception $m$invalid code$m$; end if;
  if s.code_used_at is not null then raise exception $m$code already used$m$; end if;
  if not code_is_valid(s.code_used_at, s.code_issued_at) then raise exception $m$code expired$m$; end if;
  if length(coalesce(p_password, btrim($e$ $e$))) < 6 then raise exception $m$weak password$m$; end if;

  update students
     set password_hash = crypt(p_password, gen_salt($s$bf$s$)),
         password_set_at = now(),
         code_used_at = now()
   where id = s.id;
  return true;
end $$;

-- ---------- teacher controls ----------
create or replace function admin_regenerate_unused(p_password text)
returns integer language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare n int := 0; r record; nc text;
begin
  if not admin_check(p_password) then raise exception $m$bad password$m$; end if;
  for r in select id from students where code_used_at is null and active loop
    loop
      nc := gen_student_code();
      exit when not exists (select 1 from students where code = nc);
    end loop;
    update students set code = nc, code_issued_at = now() where id = r.id;
    n := n + 1;
  end loop;
  return n;
end $$;

create or replace function admin_regenerate_one(p_password text, p_student uuid)
returns text language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare nc text;
begin
  if not admin_check(p_password) then raise exception $m$bad password$m$; end if;
  loop
    nc := gen_student_code();
    exit when not exists (select 1 from students where code = nc);
  end loop;
  update students
     set code = nc, code_issued_at = now(), code_used_at = null,
         password_hash = null, password_set_at = null
   where id = p_student;
  if not found then raise exception $m$no such student$m$; end if;
  return nc;
end $$;

create or replace function admin_set_code_expiry(p_password text, p_days int)
returns boolean language plpgsql security definer set search_path = public, extensions, pg_temp as $$
begin
  if not admin_check(p_password) then raise exception $m$bad password$m$; end if;
  if p_days < 0 then raise exception $m$bad days$m$; end if;
  insert into settings (key, value) values ($k$code_expiry_days$k$, p_days::text)
  on conflict (key) do update set value = excluded.value, updated_at = now();
  return true;
end $$;

create or replace function admin_code_expiry(p_password text)
returns integer language plpgsql security definer set search_path = public, extensions, pg_temp as $$
begin
  if not admin_check(p_password) then raise exception $m$bad password$m$; end if;
  return coalesce((select value::int from settings where key = $k$code_expiry_days$k$), 0);
end $$;

create or replace function admin_students(p_password text, p_limit int default 50, p_offset int default 0, p_filter text default null)
returns table (id uuid, idx int, code text, used boolean, issued_at timestamptz, used_at timestamptz, expires_at timestamptz)
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
begin
  if not admin_check(p_password) then raise exception $m$bad password$m$; end if;
  return query
    select s.id, s.idx, s.code, (s.code_used_at is not null), s.code_issued_at, s.code_used_at,
           code_expiry_at(s.code_issued_at)
      from students s
     where p_filter is null or s.code ilike p_filter || $p$%$p$ or s.idx::text = p_filter
     order by s.idx
     limit greatest(p_limit, 0) offset greatest(p_offset, 0);
end $$;

create or replace function admin_codes_csv(p_password text)
returns table (idx int, code text)
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
begin
  if not admin_check(p_password) then raise exception $m$bad password$m$; end if;
  return query select s.idx, s.code from students s where s.code_used_at is null and s.active order by s.idx;
end $$;

grant execute on function admin_regenerate_unused(text)                 to anon, authenticated;
grant execute on function admin_regenerate_one(text, uuid)               to anon, authenticated;
grant execute on function admin_set_code_expiry(text, int)               to anon, authenticated;
grant execute on function admin_code_expiry(text)                        to anon, authenticated;
grant execute on function admin_students(text, int, int, text)           to anon, authenticated;
grant execute on function admin_codes_csv(text)                          to anon, authenticated;
revoke all on function code_is_valid(timestamptz, timestamptz) from anon, authenticated;
revoke all on function code_expiry_at(timestamptz) from anon, authenticated;
