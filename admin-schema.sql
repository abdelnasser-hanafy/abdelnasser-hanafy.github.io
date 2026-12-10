-- ============================================================
-- Admin side: password-gated content writes
-- Run once after schema.sql. ASCII only, no single quotes.
-- ============================================================

create table if not exists settings (
  key        text primary key,
  value      text,
  updated_at timestamptz not null default now()
);

-- first-run password: abnh2026 (change it from the panel)
insert into settings (key, value)
select $k$admin_password$k$, crypt($p$abnh2026$p$, gen_salt($s$bf$s$))
where not exists (select 1 from settings where key = $k$admin_password$k$);

create or replace function admin_check(p_password text)
returns boolean language sql security definer set search_path = public, extensions, pg_temp as $$
  select coalesce((
    select value = crypt(p_password, value) from settings where key = $k$admin_password$k$
  ), false);
$$;

create or replace function admin_login(p_password text)
returns boolean language sql security definer set search_path = public, extensions, pg_temp as $$
  select admin_check(p_password);
$$;

create or replace function admin_set_password(p_old text, p_new text)
returns boolean language plpgsql security definer set search_path = public, extensions, pg_temp as $$
begin
  if not admin_check(p_old) then raise exception $m$bad password$m$; end if;
  if length(btrim($e$ $e$)) < 6 then raise exception $m$weak password$m$; end if;
  update settings set value = crypt(p_new, gen_salt($s$bf$s$)), updated_at = now()
   where key = $k$admin_password$k$;
  return true;
end $$;

-- Saves the whole content tree in one transaction.
-- Keeps existing ids so student results keep pointing at the right lesson.
create or replace function admin_save_content(p_password text, p_content jsonb)
returns boolean language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare
  subj_id uuid;
  ch jsonb; ls jsonb; q jsonb;
  ch_id uuid; l_id uuid;
  ci int := 0; li int := 0; qi int := 0;
  keep_ch uuid[] := array[]::uuid[];
  keep_l  uuid[] := array[]::uuid[];
  is_uuid constant text := $r$^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$r$;
begin
  if not admin_check(p_password) then raise exception $m$bad password$m$; end if;

  select id into subj_id from subjects order by created_at limit 1;
  if subj_id is null then
    insert into subjects (name, grade, teacher)
    values (coalesce(p_content->$q$subject$q$->>$q$name$q$, btrim($e$ $e$)),
            coalesce(p_content->$q$subject$q$->>$q$grade$q$, btrim($e$ $e$)),
            p_content->$q$subject$q$->>$q$teacher$q$)
    returning id into subj_id;
  else
    update subjects set
      name    = coalesce(p_content->$q$subject$q$->>$q$name$q$, name),
      grade   = coalesce(p_content->$q$subject$q$->>$q$grade$q$, grade),
      teacher = p_content->$q$subject$q$->>$q$teacher$q$
    where id = subj_id;
  end if;

  for ch in select * from jsonb_array_elements(coalesce(p_content->$q$chapters$q$, $j$[]$j$::jsonb)) loop
    ci := ci + 1;
    if (ch->>$q$id$q$) ~ is_uuid and exists (select 1 from chapters where id = (ch->>$q$id$q$)::uuid) then
      ch_id := (ch->>$q$id$q$)::uuid;
      update chapters set title = ch->>$q$title$q$, note = ch->>$q$note$q$, position = ci, subject_id = subj_id
       where id = ch_id;
    else
      insert into chapters (subject_id, title, note, position)
      values (subj_id, coalesce(ch->>$q$title$q$, $q$باب$q$), ch->>$q$note$q$, ci)
      returning id into ch_id;
    end if;
    keep_ch := keep_ch || ch_id;
    li := 0;

    for ls in select * from jsonb_array_elements(coalesce(ch->$q$lessons$q$, $j$[]$j$::jsonb)) loop
      li := li + 1;
      if (ls->>$q$id$q$) ~ is_uuid and exists (select 1 from lessons where id = (ls->>$q$id$q$)::uuid) then
        l_id := (ls->>$q$id$q$)::uuid;
        update lessons set
          chapter_id = ch_id,
          title = coalesce(ls->>$q$title$q$, title),
          minutes = coalesce((ls->>$q$minutes$q$)::int, minutes),
          summary = ls->>$q$summary$q$,
          body = coalesce((select array_agg(x) from jsonb_array_elements_text(coalesce(ls->$q$body$q$, $j$[]$j$::jsonb)) x), array[]::text[]),
          points = coalesce((select array_agg(x) from jsonb_array_elements_text(coalesce(ls->$q$points$q$, $j$[]$j$::jsonb)) x), array[]::text[]),
          video_provider = coalesce(ls->$q$video$q$->>$q$provider$q$, video_provider),
          video_id = ls->$q$video$q$->>$q$id$q$,
          file_url = ls->$q$file$q$->>$q$url$q$,
          position = li,
          updated_at = now()
        where id = l_id;
      else
        insert into lessons (chapter_id, title, minutes, summary, body, points, video_provider, video_id, file_url, position)
        values (
          ch_id,
          coalesce(ls->>$q$title$q$, $q$درس$q$),
          coalesce((ls->>$q$minutes$q$)::int, 15),
          ls->>$q$summary$q$,
          coalesce((select array_agg(x) from jsonb_array_elements_text(coalesce(ls->$q$body$q$, $j$[]$j$::jsonb)) x), array[]::text[]),
          coalesce((select array_agg(x) from jsonb_array_elements_text(coalesce(ls->$q$points$q$, $j$[]$j$::jsonb)) x), array[]::text[]),
          coalesce(ls->$q$video$q$->>$q$provider$q$, $q$youtube$q$),
          ls->$q$video$q$->>$q$id$q$,
          ls->$q$file$q$->>$q$url$q$,
          li
        )
        returning id into l_id;
      end if;
      keep_l := keep_l || l_id;

      delete from questions where lesson_id = l_id;
      qi := 0;
      for q in select * from jsonb_array_elements(coalesce(ls->$q$questions$q$, $j$[]$j$::jsonb)) loop
        qi := qi + 1;
        insert into questions (lesson_id, position, q, options, correct, why)
        values (
          l_id, qi,
          coalesce(q->>$q$q$q$, btrim($e$ $e$)),
          coalesce((select array_agg(x) from jsonb_array_elements_text(coalesce(q->$q$options$q$, $j$[]$j$::jsonb)) x), array[]::text[]),
          coalesce((q->>$q$correct$q$)::int, 0),
          q->>$q$why$q$
        );
      end loop;
    end loop;
  end loop;

  delete from lessons  where chapter_id = any(keep_ch) and not (id = any(keep_l));
  delete from chapters where subject_id = subj_id  and not (id = any(keep_ch));
  return true;
end $$;

-- the panel may call these with the publishable key; the password is the gate
grant execute on function admin_login(text) to anon, authenticated;
grant execute on function admin_set_password(text, text) to anon, authenticated;
grant execute on function admin_save_content(text, jsonb) to anon, authenticated;
revoke all on settings from anon, authenticated;
