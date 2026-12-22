-- Phase 2 normalized cloud schema for Habit Tracker (Option B).
-- Every table is protected by Row Level Security scoped to (select auth.uid()) = user_id
-- and published to supabase_realtime for cross-device sync.
-- Local date columns use Postgres `date` (YYYY-MM-DD local calendar keys, never UTC-sliced).

create table if not exists public.habit_categories (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  primary key (user_id, name)
);

create unique index if not exists habit_categories_user_lower_name_idx
  on public.habit_categories (user_id, lower(name));

create table if not exists public.habits (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  id text not null check (length(trim(id)) > 0),
  name text not null check (length(trim(name)) > 0),
  target_per_day integer not null check (target_per_day >= 1),
  weekdays integer[] not null check (coalesce(array_length(weekdays, 1), 0) >= 1),
  created_at date not null,
  category text,
  note text,
  inactive_periods jsonb,
  target_history jsonb,
  system_kind text check (system_kind is null or system_kind in ('mood', 'migraine')),
  sort_order integer not null default 0,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

create index if not exists habits_user_sort_idx
  on public.habits (user_id, sort_order);

create table if not exists public.habit_overrides (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  habit_id text not null,
  date date not null,
  kind text not null check (kind in ('skip', 'add')),
  source_date date,
  target_date date,
  is_bonus boolean,
  is_user_skip boolean,
  use_shield boolean,
  updated_at timestamptz not null default now(),
  primary key (user_id, habit_id, date),
  foreign key (user_id, habit_id) references public.habits(user_id, id) on delete cascade
);

create table if not exists public.habit_completions (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  habit_id text not null,
  date date not null,
  slots boolean[] not null default '{}',
  updated_at timestamptz not null default now(),
  primary key (user_id, habit_id, date),
  foreign key (user_id, habit_id) references public.habits(user_id, id) on delete cascade
);

create table if not exists public.habit_shields (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  count integer not null default 0 check (count between 0 and 8),
  protected_days jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.mood_entries (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  id text not null check (length(trim(id)) > 0),
  score smallint not null check (score between 1 and 10),
  created_at timestamptz not null,
  date date not null,
  day_of_week smallint not null check (day_of_week between 0 and 6),
  hour_of_day smallint not null check (hour_of_day between 0 and 23),
  note_text text,
  note_created_at timestamptz,
  note_updated_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

create index if not exists mood_entries_user_date_idx
  on public.mood_entries (user_id, date);

create table if not exists public.stress_entries (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  id text not null check (length(trim(id)) > 0),
  domain text not null check (domain in ('work', 'home')),
  score smallint not null check (score between 1 and 10),
  created_at timestamptz not null,
  date date not null,
  day_of_week smallint not null check (day_of_week between 0 and 6),
  hour_of_day smallint not null check (hour_of_day between 0 and 23),
  note_text text,
  note_created_at timestamptz,
  note_updated_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

create index if not exists stress_entries_user_date_domain_idx
  on public.stress_entries (user_id, date, domain);

create table if not exists public.migraine_entries (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  id text not null check (length(trim(id)) > 0),
  date date not null,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  status text not null check (status in ('no', 'cusp', 'yes')),
  pain_score smallint check (pain_score between 1 and 10),
  start_time text check (start_time is null or start_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  end_date date,
  end_time text check (end_time is null or end_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  note text,
  end_note text,
  constraint migraine_pain_score_matches_status
    check ((status = 'yes' and pain_score is not null) or (status <> 'yes' and pain_score is null)),
  primary key (user_id, id)
);

create index if not exists migraine_entries_user_date_idx
  on public.migraine_entries (user_id, date);

create table if not exists public.sumatriptan_entries (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  id text not null check (length(trim(id)) > 0),
  date date not null,
  time text not null check (time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  dose_mg smallint not null check (dose_mg in (50, 100)),
  created_at timestamptz not null,
  updated_at timestamptz not null,
  primary key (user_id, id)
);

create index if not exists sumatriptan_entries_user_date_idx
  on public.sumatriptan_entries (user_id, date);

create table if not exists public.journal_entries (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  id text not null check (length(trim(id)) > 0),
  content_html text not null,
  plain_text text not null check (length(trim(plain_text)) > 0),
  created_at timestamptz not null,
  updated_at timestamptz not null,
  date date not null,
  template_id text,
  primary key (user_id, id)
);

create index if not exists journal_entries_user_created_idx
  on public.journal_entries (user_id, created_at desc);

create table if not exists public.user_preferences (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  theme text check (theme is null or theme in ('light', 'dark')),
  group_by_category boolean not null default false,
  updated_at timestamptz not null default now()
);

-- Enable Row Level Security and owner-only policies on every table.
do $$
declare
  tbl text;
  policy_name text;
begin
  foreach tbl in array array[
    'habit_categories',
    'habits',
    'habit_overrides',
    'habit_completions',
    'habit_shields',
    'mood_entries',
    'stress_entries',
    'migraine_entries',
    'sumatriptan_entries',
    'journal_entries',
    'user_preferences'
  ] loop
    execute format('alter table public.%I enable row level security', tbl);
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
  end loop;
end $$;

-- Add every table to the supabase_realtime publication for cross-device sync.
do $$
declare
  tbl text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach tbl in array array[
      'habit_categories',
      'habits',
      'habit_overrides',
      'habit_completions',
      'habit_shields',
      'mood_entries',
      'stress_entries',
      'migraine_entries',
      'sumatriptan_entries',
      'journal_entries',
      'user_preferences'
    ] loop
      if not exists (
        select 1
        from pg_publication_tables
        where pubname = 'supabase_realtime'
          and schemaname = 'public'
          and tablename = tbl
      ) then
        execute format('alter publication supabase_realtime add table public.%I', tbl);
      end if;
    end loop;
  end if;
end $$;
