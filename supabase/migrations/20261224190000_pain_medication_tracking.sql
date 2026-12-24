-- Generalize Sumatriptan tracking into all-pain-medication tracking.
-- Adds:
--   1. public.pain_medications (RLS, anon revoke, set_updated_at trigger, Realtime)
--   2. public.medication_intakes (RLS, anon revoke, set_updated_at trigger, Realtime)
--   3. Codeine-alert preference columns on public.user_preferences
--   4. Idempotent backfill from public.sumatriptan_entries -> public.medication_intakes
--      with the 5 seeded default catalog medications per user
--   5. Updated transactional public.replace_user_data(jsonb) RPC

create table if not exists public.pain_medications (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  id text not null check (length(trim(id)) > 0 and length(id) <= 100),
  name text not null check (length(trim(name)) > 0 and length(name) <= 120),
  medication_class text not null check (
    medication_class in (
      'analgesic',
      'nsaid',
      'triptan',
      'opioid_analgesic_combo',
      'nsaid_opioid_combo',
      'other'
    )
  ),
  strength_label text not null check (length(trim(strength_label)) > 0 and length(strength_label) <= 80),
  dose_presets_mg jsonb check (
    dose_presets_mg is null or (
      jsonb_typeof(dose_presets_mg) = 'array' and octet_length(dose_presets_mg::text) <= 2048
    )
  ),
  active_ingredients jsonb not null default '[]'::jsonb check (
    jsonb_typeof(active_ingredients) = 'array' and octet_length(active_ingredients::text) <= 4096
  ),
  default_frequency text check (default_frequency is null or length(default_frequency) <= 200),
  is_seeded boolean not null default false,
  archived_at timestamptz,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  primary key (user_id, id)
);

create table if not exists public.medication_intakes (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  id text not null check (length(trim(id)) > 0 and length(id) <= 100),
  medication_id text not null check (length(trim(medication_id)) > 0 and length(medication_id) <= 100),
  medication_name text not null check (length(trim(medication_name)) > 0 and length(medication_name) <= 120),
  medication_class text not null check (
    medication_class in (
      'analgesic',
      'nsaid',
      'triptan',
      'opioid_analgesic_combo',
      'nsaid_opioid_combo',
      'other'
    )
  ),
  strength_label text not null check (length(trim(strength_label)) > 0 and length(strength_label) <= 80),
  dose_mg smallint check (dose_mg is null or dose_mg > 0),
  tablets_taken smallint not null default 1 check (tablets_taken >= 1 and tablets_taken <= 50),
  ingredient_tags jsonb not null default '[]'::jsonb check (
    jsonb_typeof(ingredient_tags) = 'array' and octet_length(ingredient_tags::text) <= 2048
  ),
  date date not null,
  time text not null check (time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  note text check (note is null or length(note) <= 1000),
  created_at timestamptz not null,
  updated_at timestamptz not null,
  primary key (user_id, id)
);

create index if not exists medication_intakes_user_date_idx
  on public.medication_intakes (user_id, date);

alter table public.user_preferences
  add column if not exists codeine_alert_snoozed_until date;

alter table public.user_preferences
  add column if not exists codeine_prescriber_plan_note text
  check (codeine_prescriber_plan_note is null or length(codeine_prescriber_plan_note) <= 300);

-- RLS, anon revoke, triggers, and Realtime publication.
do $$
declare
  tbl text;
  policy_name text;
  trg_name text;
begin
  foreach tbl in array array['pain_medications', 'medication_intakes'] loop
    execute format('alter table public.%I enable row level security', tbl);
    execute format('revoke all on table public.%I from anon', tbl);
    execute format('grant select, insert, update, delete on table public.%I to authenticated', tbl);

    policy_name := tbl || '_owner_all';
    if not exists (
      select 1
      from pg_policies
      where schemaname = 'public'
        and tablename = tbl
        and policyname = policy_name
    ) then
      execute format(
        'create policy %I on public.%I for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)',
        policy_name,
        tbl
      );
    end if;

    trg_name := tbl || '_set_updated_at';
    if not exists (
      select 1
      from pg_trigger
      where tgname = trg_name
        and tgrelid = format('public.%I', tbl)::regclass
    ) then
      execute format(
        'create trigger %I before update on public.%I for each row execute function public.set_updated_at()',
        trg_name,
        tbl
      );
    end if;

    if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
       and not exists (
         select 1
         from pg_publication_tables
         where pubname = 'supabase_realtime'
           and schemaname = 'public'
           and tablename = tbl
       ) then
      execute format('alter publication supabase_realtime add table public.%I', tbl);
    end if;
  end loop;
end $$;

-- Idempotent seed of the 5 default pain medications for existing users.
with existing_users as (
  select distinct user_id from public.sumatriptan_entries
  union
  select distinct user_id from public.migraine_entries
)
insert into public.pain_medications (
  user_id,
  id,
  name,
  medication_class,
  strength_label,
  dose_presets_mg,
  active_ingredients,
  default_frequency,
  is_seeded,
  created_at,
  updated_at
)
select
  u.user_id,
  s.id,
  s.name,
  s.medication_class,
  s.strength_label,
  s.dose_presets_mg,
  s.active_ingredients,
  s.default_frequency,
  true,
  '2026-01-01T00:00:00.000Z'::timestamptz,
  '2026-01-01T00:00:00.000Z'::timestamptz
from existing_users u
cross join (
  values
    (
      'med-paracetamol-500',
      'Paracetamol 500mg',
      'analgesic',
      '500mg',
      null::jsonb,
      '[{"tag":"paracetamol","name":"Paracetamol","amountMg":500}]'::jsonb,
      'As needed; count toward 10-day/30d limit'
    ),
    (
      'med-cocodamol-30-500',
      'Co-codamol 30mg/500mg',
      'opioid_analgesic_combo',
      '30mg/500mg',
      null::jsonb,
      '[{"tag":"codeine","name":"Codeine","amountMg":30},{"tag":"paracetamol","name":"Paracetamol","amountMg":500}]'::jsonb,
      'As needed; elevated rebound risk (contains codeine)'
    ),
    (
      'med-ibuprofen-200',
      'Ibuprofen 200mg',
      'nsaid',
      '200mg',
      null::jsonb,
      '[{"tag":"ibuprofen","name":"Ibuprofen","amountMg":200}]'::jsonb,
      'As needed; count toward 10-day/30d limit'
    ),
    (
      'med-ibuprofen-codeine-200-12-8',
      'Ibuprofen 200mg & Codeine 12.8mg',
      'nsaid_opioid_combo',
      '200mg / 12.8mg',
      null::jsonb,
      '[{"tag":"ibuprofen","name":"Ibuprofen","amountMg":200},{"tag":"codeine","name":"Codeine","amountMg":12.8}]'::jsonb,
      'As needed; elevated rebound risk (contains codeine)'
    ),
    (
      'med-sumatriptan',
      'Sumatriptan',
      'triptan',
      '50mg / 100mg',
      '[50,100]'::jsonb,
      '[{"tag":"sumatriptan","name":"Sumatriptan"}]'::jsonb,
      'Max 200mg/day; avoid consecutive days'
    )
) as s(id, name, medication_class, strength_label, dose_presets_mg, active_ingredients, default_frequency)
on conflict (user_id, id) do nothing;

-- Idempotent backfill of legacy Sumatriptan rows into medication_intakes.
insert into public.medication_intakes (
  user_id,
  id,
  medication_id,
  medication_name,
  medication_class,
  strength_label,
  dose_mg,
  tablets_taken,
  ingredient_tags,
  date,
  time,
  note,
  created_at,
  updated_at
)
select
  s.user_id,
  s.id,
  'med-sumatriptan',
  'Sumatriptan',
  'triptan',
  s.dose_mg::text || 'mg',
  s.dose_mg,
  1,
  '["sumatriptan"]'::jsonb,
  s.date,
  s.time,
  null,
  s.created_at,
  s.updated_at
from public.sumatriptan_entries s
on conflict (user_id, id) do nothing;

-- Update transactional replace_user_data RPC to include pain_medications, medication_intakes,
-- and codeine-alert preference fields.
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

  delete from public.habit_extra_targets where user_id = uid;
  delete from public.habit_overrides where user_id = uid;
  delete from public.habit_completions where user_id = uid;
  delete from public.habits where user_id = uid;
  delete from public.habit_categories where user_id = uid;
  delete from public.habit_shields where user_id = uid;
  delete from public.mood_entries where user_id = uid;
  delete from public.stress_entries where user_id = uid;
  delete from public.migraine_entries where user_id = uid;
  delete from public.medication_intakes where user_id = uid;
  delete from public.pain_medications where user_id = uid;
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

  insert into public.pain_medications (
    user_id,
    id,
    name,
    medication_class,
    strength_label,
    dose_presets_mg,
    active_ingredients,
    default_frequency,
    is_seeded,
    archived_at,
    created_at,
    updated_at
  )
  select
    uid,
    x.id,
    x.name,
    x.medication_class,
    x.strength_label,
    x.dose_presets_mg,
    coalesce(x.active_ingredients, '[]'::jsonb),
    x.default_frequency,
    coalesce(x.is_seeded, false),
    x.archived_at,
    x.created_at,
    x.updated_at
  from jsonb_to_recordset(coalesce(payload->'pain_medications', '[]'::jsonb))
    as x(
      id text,
      name text,
      medication_class text,
      strength_label text,
      dose_presets_mg jsonb,
      active_ingredients jsonb,
      default_frequency text,
      is_seeded boolean,
      archived_at timestamptz,
      created_at timestamptz,
      updated_at timestamptz
    );

  insert into public.medication_intakes (
    user_id,
    id,
    medication_id,
    medication_name,
    medication_class,
    strength_label,
    dose_mg,
    tablets_taken,
    ingredient_tags,
    date,
    time,
    note,
    created_at,
    updated_at
  )
  select
    uid,
    x.id,
    x.medication_id,
    x.medication_name,
    x.medication_class,
    x.strength_label,
    x.dose_mg,
    coalesce(x.tablets_taken, 1),
    coalesce(x.ingredient_tags, '[]'::jsonb),
    x.date,
    x.time,
    x.note,
    x.created_at,
    x.updated_at
  from jsonb_to_recordset(coalesce(payload->'medication_intakes', '[]'::jsonb))
    as x(
      id text,
      medication_id text,
      medication_name text,
      medication_class text,
      strength_label text,
      dose_mg smallint,
      tablets_taken smallint,
      ingredient_tags jsonb,
      date date,
      time text,
      note text,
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

  insert into public.user_preferences (
    user_id,
    theme,
    group_by_category,
    codeine_alert_snoozed_until,
    codeine_prescriber_plan_note
  )
  values (
    uid,
    payload->'preferences'->>'theme',
    coalesce((payload->'preferences'->>'group_by_category')::boolean, false),
    nullif(payload->'preferences'->>'codeine_alert_snoozed_until', '')::date,
    nullif(payload->'preferences'->>'codeine_prescriber_plan_note', '')
  );
end;
$$;

revoke all on function public.replace_user_data(jsonb) from public, anon;
grant execute on function public.replace_user_data(jsonb) to authenticated;
