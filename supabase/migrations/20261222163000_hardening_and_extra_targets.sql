-- Phase 2 hardening & ad-hoc extra targets migration.
-- Adds:
--   1. public.habit_extra_targets (RLS + Realtime) for single-day ad hoc extra slots.
--   2. Server-side updated_at triggers on tables carrying updated_at.
--   3. Size limits, value bounds, category FK, and cross-column CHECK constraints.
--   4. Explicit least-privilege revokes from anon and grants to authenticated.
--   5. Transactional public.replace_user_data(jsonb) RPC for atomic backup restores.

create table if not exists public.habit_extra_targets (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  habit_id text not null,
  date date not null,
  extra_count integer not null check (extra_count >= 1),
  updated_at timestamptz not null default now(),
  primary key (user_id, habit_id, date),
  foreign key (user_id, habit_id) references public.habits(user_id, id) on delete cascade
);

alter table public.habit_extra_targets enable row level security;

do $$
begin
  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'habit_extra_targets'
      and policyname = 'habit_extra_targets_owner_all'
  ) then
    create policy habit_extra_targets_owner_all
      on public.habit_extra_targets
      for all
      to authenticated
      using ((select auth.uid()) = user_id)
      with check ((select auth.uid()) = user_id);
  end if;

  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1
       from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'habit_extra_targets'
     ) then
    alter publication supabase_realtime add table public.habit_extra_targets;
  end if;
end $$;

-- Backfill any category referenced by habits before enforcing the composite FK.
insert into public.habit_categories (user_id, name, sort_order)
select distinct h.user_id, h.category, 999
from public.habits h
where h.category is not null
  and length(trim(h.category)) > 0
  and not exists (
    select 1
    from public.habit_categories c
    where c.user_id = h.user_id
      and lower(c.name) = lower(h.category)
  )
on conflict (user_id, name) do nothing;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'habits_category_fk'
      and conrelid = 'public.habits'::regclass
  ) then
    alter table public.habits
      add constraint habits_category_fk
      foreign key (user_id, category)
      references public.habit_categories(user_id, name)
      on update cascade
      on delete set null (category);
  end if;
end $$;

-- Server-side updated_at trigger function and triggers.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

do $$
declare
  tbl text;
  trg text;
begin
  foreach tbl in array array[
    'habits',
    'habit_overrides',
    'habit_completions',
    'habit_extra_targets',
    'habit_shields',
    'mood_entries',
    'stress_entries',
    'migraine_entries',
    'sumatriptan_entries',
    'journal_entries',
    'user_preferences'
  ] loop
    trg := tbl || '_set_updated_at';
    if not exists (
      select 1
      from pg_trigger
      where tgname = trg
        and tgrelid = format('public.%I', tbl)::regclass
    ) then
      execute format(
        'create trigger %I before update on public.%I for each row execute function public.set_updated_at()',
        trg,
        tbl
      );
    end if;
  end loop;
end $$;

-- Data-integrity, range, and payload-size CHECK constraints.
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'habit_categories_name_len_chk') then
    alter table public.habit_categories
      add constraint habit_categories_name_len_chk check (length(name) <= 120);
  end if;

  if not exists (select 1 from pg_constraint where conname = 'habits_id_len_chk') then
    alter table public.habits
      add constraint habits_id_len_chk check (length(id) <= 128);
  end if;

  if not exists (select 1 from pg_constraint where conname = 'habits_name_len_chk') then
    alter table public.habits
      add constraint habits_name_len_chk check (length(name) <= 200);
  end if;

  if not exists (select 1 from pg_constraint where conname = 'habits_note_len_chk') then
    alter table public.habits
      add constraint habits_note_len_chk check (note is null or length(note) <= 4000);
  end if;

  if not exists (select 1 from pg_constraint where conname = 'habits_weekdays_bounds_chk') then
    alter table public.habits
      add constraint habits_weekdays_bounds_chk check (weekdays <@ array[0, 1, 2, 3, 4, 5, 6]);
  end if;

  if not exists (select 1 from pg_constraint where conname = 'habits_jsonb_size_chk') then
    alter table public.habits
      add constraint habits_jsonb_size_chk check (
        (inactive_periods is null or pg_column_size(inactive_periods) <= 65536)
        and (target_history is null or pg_column_size(target_history) <= 65536)
      );
  end if;

  if not exists (select 1 from pg_constraint where conname = 'habit_overrides_kind_consistency_chk') then
    alter table public.habit_overrides
      add constraint habit_overrides_kind_consistency_chk check (
        (kind = 'skip' and is_bonus is distinct from true and source_date is null)
        or (kind = 'add' and is_user_skip is distinct from true and use_shield is distinct from true and target_date is null)
      );
  end if;

  if not exists (select 1 from pg_constraint where conname = 'habit_shields_protected_days_size_chk') then
    alter table public.habit_shields
      add constraint habit_shields_protected_days_size_chk check (pg_column_size(protected_days) <= 262144);
  end if;

  if not exists (select 1 from pg_constraint where conname = 'mood_entries_note_len_chk') then
    alter table public.mood_entries
      add constraint mood_entries_note_len_chk check (note_text is null or length(note_text) <= 4000);
  end if;

  if not exists (select 1 from pg_constraint where conname = 'stress_entries_note_len_chk') then
    alter table public.stress_entries
      add constraint stress_entries_note_len_chk check (note_text is null or length(note_text) <= 4000);
  end if;

  if not exists (select 1 from pg_constraint where conname = 'migraine_entries_consistency_chk') then
    alter table public.migraine_entries
      add constraint migraine_entries_consistency_chk check (
        (note is null or length(note) <= 4000)
        and (end_note is null or length(end_note) <= 4000)
        and (
          status <> 'no'
          or (start_time is null and end_date is null and end_time is null and end_note is null)
        )
        and (
          status <> 'cusp'
          or length(trim(coalesce(note, ''))) > 0
        )
        and ((end_date is null) = (end_time is null))
        and (end_date is null or end_date >= date)
        and (end_date is null or end_date > date or end_time >= start_time)
        and (end_note is null or end_time is not null)
      );
  end if;

  if not exists (select 1 from pg_constraint where conname = 'journal_entries_len_chk') then
    alter table public.journal_entries
      add constraint journal_entries_len_chk check (
        length(content_html) <= 100000
        and length(plain_text) <= 50000
        and (template_id is null or length(template_id) <= 128)
      );
  end if;
end $$;

-- Explicit least-privilege grants (revoke anon access directly in addition to RLS).
do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'habit_categories',
    'habits',
    'habit_overrides',
    'habit_completions',
    'habit_extra_targets',
    'habit_shields',
    'mood_entries',
    'stress_entries',
    'migraine_entries',
    'sumatriptan_entries',
    'journal_entries',
    'user_preferences'
  ] loop
    execute format('revoke all on table public.%I from anon', tbl);
    execute format('grant select, insert, update, delete on table public.%I to authenticated', tbl);
  end loop;
end $$;

alter default privileges in schema public revoke all on tables from anon;

-- Transactional atomic replace for confirmed backup restores (runs as security invoker under RLS).
create or replace function public.replace_user_data(payload jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'Authentication required';
  end if;

  -- Delete in child-to-parent order within a single transaction.
  delete from public.habit_extra_targets where user_id = uid;
  delete from public.habit_overrides where user_id = uid;
  delete from public.habit_completions where user_id = uid;
  delete from public.habits where user_id = uid;
  delete from public.habit_categories where user_id = uid;
  delete from public.habit_shields where user_id = uid;
  delete from public.mood_entries where user_id = uid;
  delete from public.stress_entries where user_id = uid;
  delete from public.migraine_entries where user_id = uid;
  delete from public.sumatriptan_entries where user_id = uid;
  delete from public.journal_entries where user_id = uid;
  delete from public.user_preferences where user_id = uid;

  insert into public.habit_categories (user_id, name, sort_order)
  select
    uid,
    x.name,
    x.sort_order
  from jsonb_to_recordset(coalesce(payload->'categories', '[]'::jsonb))
    as x(name text, sort_order integer);

  insert into public.habits (
    user_id,
    id,
    name,
    target_per_day,
    weekdays,
    created_at,
    category,
    note,
    inactive_periods,
    target_history,
    system_kind,
    sort_order
  )
  select
    uid,
    x.id,
    x.name,
    x.target_per_day,
    x.weekdays,
    x.created_at,
    x.category,
    x.note,
    x.inactive_periods,
    x.target_history,
    x.system_kind,
    x.sort_order
  from jsonb_to_recordset(coalesce(payload->'habits', '[]'::jsonb))
    as x(
      id text,
      name text,
      target_per_day integer,
      weekdays integer[],
      created_at date,
      category text,
      note text,
      inactive_periods jsonb,
      target_history jsonb,
      system_kind text,
      sort_order integer
    );

  insert into public.habit_overrides (
    user_id,
    habit_id,
    date,
    kind,
    source_date,
    target_date,
    is_bonus,
    is_user_skip,
    use_shield
  )
  select
    uid,
    x.habit_id,
    x.date,
    x.kind,
    x.source_date,
    x.target_date,
    x.is_bonus,
    x.is_user_skip,
    x.use_shield
  from jsonb_to_recordset(coalesce(payload->'overrides', '[]'::jsonb))
    as x(
      habit_id text,
      date date,
      kind text,
      source_date date,
      target_date date,
      is_bonus boolean,
      is_user_skip boolean,
      use_shield boolean
    );

  insert into public.habit_completions (user_id, habit_id, date, slots)
  select
    uid,
    x.habit_id,
    x.date,
    coalesce(x.slots, '{}'::boolean[])
  from jsonb_to_recordset(coalesce(payload->'completions', '[]'::jsonb))
    as x(habit_id text, date date, slots boolean[]);

  insert into public.habit_extra_targets (user_id, habit_id, date, extra_count)
  select
    uid,
    x.habit_id,
    x.date,
    x.extra_count
  from jsonb_to_recordset(coalesce(payload->'extra_targets', '[]'::jsonb))
    as x(habit_id text, date date, extra_count integer);

  insert into public.habit_shields (user_id, count, protected_days)
  values (
    uid,
    coalesce((payload->'shields'->>'count')::integer, 0),
    coalesce(payload->'shields'->'protected_days', '{}'::jsonb)
  );

  insert into public.mood_entries (
    user_id,
    id,
    score,
    created_at,
    date,
    day_of_week,
    hour_of_day,
    note_text,
    note_created_at,
    note_updated_at
  )
  select
    uid,
    x.id,
    x.score,
    x.created_at,
    x.date,
    x.day_of_week,
    x.hour_of_day,
    x.note_text,
    x.note_created_at,
    x.note_updated_at
  from jsonb_to_recordset(coalesce(payload->'mood', '[]'::jsonb))
    as x(
      id text,
      score smallint,
      created_at timestamptz,
      date date,
      day_of_week smallint,
      hour_of_day smallint,
      note_text text,
      note_created_at timestamptz,
      note_updated_at timestamptz
    );

  insert into public.stress_entries (
    user_id,
    id,
    domain,
    score,
    created_at,
    date,
    day_of_week,
    hour_of_day,
    note_text,
    note_created_at,
    note_updated_at
  )
  select
    uid,
    x.id,
    x.domain,
    x.score,
    x.created_at,
    x.date,
    x.day_of_week,
    x.hour_of_day,
    x.note_text,
    x.note_created_at,
    x.note_updated_at
  from jsonb_to_recordset(coalesce(payload->'stress', '[]'::jsonb))
    as x(
      id text,
      domain text,
      score smallint,
      created_at timestamptz,
      date date,
      day_of_week smallint,
      hour_of_day smallint,
      note_text text,
      note_created_at timestamptz,
      note_updated_at timestamptz
    );

  insert into public.migraine_entries (
    user_id,
    id,
    date,
    created_at,
    updated_at,
    status,
    pain_score,
    start_time,
    end_date,
    end_time,
    note,
    end_note
  )
  select
    uid,
    x.id,
    x.date,
    x.created_at,
    x.updated_at,
    x.status,
    x.pain_score,
    x.start_time,
    x.end_date,
    x.end_time,
    x.note,
    x.end_note
  from jsonb_to_recordset(coalesce(payload->'migraine', '[]'::jsonb))
    as x(
      id text,
      date date,
      created_at timestamptz,
      updated_at timestamptz,
      status text,
      pain_score smallint,
      start_time text,
      end_date date,
      end_time text,
      note text,
      end_note text
    );

  insert into public.sumatriptan_entries (
    user_id,
    id,
    date,
    time,
    dose_mg,
    created_at,
    updated_at
  )
  select
    uid,
    x.id,
    x.date,
    x.time,
    x.dose_mg,
    x.created_at,
    x.updated_at
  from jsonb_to_recordset(coalesce(payload->'sumatriptan', '[]'::jsonb))
    as x(
      id text,
      date date,
      time text,
      dose_mg smallint,
      created_at timestamptz,
      updated_at timestamptz
    );

  insert into public.journal_entries (
    user_id,
    id,
    content_html,
    plain_text,
    created_at,
    updated_at,
    date,
    template_id
  )
  select
    uid,
    x.id,
    x.content_html,
    x.plain_text,
    x.created_at,
    x.updated_at,
    x.date,
    x.template_id
  from jsonb_to_recordset(coalesce(payload->'journal', '[]'::jsonb))
    as x(
      id text,
      content_html text,
      plain_text text,
      created_at timestamptz,
      updated_at timestamptz,
      date date,
      template_id text
    );

  insert into public.user_preferences (user_id, theme, group_by_category)
  values (
    uid,
    payload->'preferences'->>'theme',
    coalesce((payload->'preferences'->>'group_by_category')::boolean, false)
  );
end;
$$;

revoke all on function public.replace_user_data(jsonb) from public, anon;
grant execute on function public.replace_user_data(jsonb) to authenticated;
