-- Usta Yolu veritabanı sertleştirme geçişi (002_hardening.sql)
-- Mevcut schema.sql üzerine idempotent olarak çalışır.
-- Kişisel veri (isim, e-posta, IP) saklanmaz.

-- 1. Yaşam döngüsü sütunu
alter table public.approvals
  add column if not exists expires_at timestamptz not null default (now() + interval '15 minutes');

-- 2. Kısıtlar (CHECK) — mevcut test satırlarını bozmamak için NOT VALID ile eklenir,
--    tüm yeni INSERT ve UPDATE işlemlerinde sıkı biçimde uygulanır.
do $$
begin
  -- completions
  if not exists (select 1 from pg_constraint where conname = 'completions_device_id_uuid_check') then
    alter table public.completions
      add constraint completions_device_id_uuid_check
      check (
        char_length(device_id) = 36
        and device_id ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
      ) not valid;
  end if;

  if not exists (select 1 from pg_constraint where conname = 'completions_scenario_len_check') then
    alter table public.completions
      add constraint completions_scenario_len_check
      check (char_length(scenario) <= 16 and scenario in ('genel', 'kritik')) not valid;
  end if;

  -- events
  if not exists (select 1 from pg_constraint where conname = 'events_device_id_uuid_check') then
    alter table public.events
      add constraint events_device_id_uuid_check
      check (
        char_length(device_id) = 36
        and device_id ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
      ) not valid;
  end if;

  if not exists (select 1 from pg_constraint where conname = 'events_kart_id_check') then
    alter table public.events
      add constraint events_kart_id_check
      check (
        char_length(kart_id) between 1 and 40
        and kart_id ~ '^[a-z0-9_-]+$'
      ) not valid;
  end if;

  if not exists (select 1 from pg_constraint where conname = 'events_tip_len_check') then
    alter table public.events
      add constraint events_tip_len_check
      check (char_length(tip) <= 16 and tip in ('dogru', 'yanlis', 'yardim', 'dur')) not valid;
  end if;

  -- approvals
  if not exists (select 1 from pg_constraint where conname = 'approvals_device_id_uuid_check') then
    alter table public.approvals
      add constraint approvals_device_id_uuid_check
      check (
        char_length(device_id) = 36
        and device_id ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
      ) not valid;
  end if;

  if not exists (select 1 from pg_constraint where conname = 'approvals_code_check') then
    alter table public.approvals
      add constraint approvals_code_check
      check (
        char_length(code) = 8
        and code ~ '^[2-9A-HJ-KM-NP-Z]{8}$'
      ) not valid;
  end if;

  if not exists (select 1 from pg_constraint where conname = 'approvals_status_len_check') then
    alter table public.approvals
      add constraint approvals_status_len_check
      check (char_length(status) <= 16 and status in ('bekliyor', 'onaylandi')) not valid;
  end if;

  if not exists (select 1 from pg_constraint where conname = 'approvals_checklist_check') then
    alter table public.approvals
      add constraint approvals_checklist_check
      check (
        jsonb_typeof(checklist) = 'object'
        and octet_length(checklist::text) < 1024
        and (checklist - 'kilit' - 'enerji' - 'cikis') = '{}'::jsonb
        and (not (checklist ? 'kilit') or jsonb_typeof(checklist->'kilit') = 'boolean')
        and (not (checklist ? 'enerji') or jsonb_typeof(checklist->'enerji') = 'boolean')
        and (not (checklist ? 'cikis') or jsonb_typeof(checklist->'cikis') = 'boolean')
      ) not valid;
  end if;
end $$;

-- 3. İndeksler
create index if not exists idx_events_created_at on public.events (created_at);
create index if not exists idx_events_kart_id on public.events (kart_id);
create index if not exists idx_completions_scenario on public.completions (scenario);
create unique index if not exists idx_approvals_code_unique on public.approvals (code);

-- 4. Süresi dolmuş approvals satırının onaylanmasını engelleyen tetikleyici
create or replace function public.enforce_approval_expiry()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.status = 'onaylandi' and old.status = 'bekliyor' and old.expires_at <= now() then
    raise exception 'Onay kodunun süresi doldu.';
  end if;
  if new.status = 'onaylandi' and new.approved_at is null then
    new.approved_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists trg_enforce_approval_expiry on public.approvals;
create trigger trg_enforce_approval_expiry
  before update on public.approvals
  for each row
  execute function public.enforce_approval_expiry();

-- 5. RLS etkinleştirme ve zorlama + ayrıcalıkların daraltılması
alter table public.completions enable row level security;
alter table public.completions force row level security;

alter table public.events enable row level security;
alter table public.events force row level security;

alter table public.approvals enable row level security;
alter table public.approvals force row level security;

revoke all on table public.completions, public.events, public.approvals from public, anon, authenticated;

grant insert on public.completions to anon;
grant insert on public.events to anon;
grant insert on public.approvals to anon;

-- Eski politikaları temizle
drop policy if exists "anon completion insert" on public.completions;
drop policy if exists "anon event insert" on public.events;
drop policy if exists "anon approval insert" on public.approvals;
drop policy if exists "anon pending approval update" on public.approvals;
drop policy if exists "anon_completions_insert_only" on public.completions;
drop policy if exists "anon_events_insert_only" on public.events;
drop policy if exists "anon_approvals_insert_only" on public.approvals;

-- Yeni sıkı INSERT politikaları
create policy "anon_completions_insert_only"
  on public.completions
  for insert
  to anon
  with check (
    char_length(device_id) = 36
    and device_id ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
    and scenario in ('genel', 'kritik')
  );

create policy "anon_events_insert_only"
  on public.events
  for insert
  to anon
  with check (
    char_length(device_id) = 36
    and device_id ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
    and char_length(kart_id) between 1 and 40
    and kart_id ~ '^[a-z0-9_-]+$'
    and tip in ('dogru', 'yanlis', 'yardim', 'dur')
  );

create policy "anon_approvals_insert_only"
  on public.approvals
  for insert
  to anon
  with check (
    char_length(device_id) = 36
    and device_id ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
    and char_length(code) = 8
    and code ~ '^[2-9A-HJ-KM-NP-Z]{8}$'
    and status = 'bekliyor'
    and approved_at is null
    and expires_at > now()
    and jsonb_typeof(checklist) = 'object'
    and octet_length(checklist::text) < 1024
    and (checklist - 'kilit' - 'enerji' - 'cikis') = '{}'::jsonb
  );

-- 6. Güvenli RPC fonksiyonları (sabit search_path, ham satır sızdırmaz)
drop function if exists public.get_approval_status(text);
create function public.get_approval_status(code text)
returns table (status text, approved_at timestamptz)
language sql
security definer
set search_path = public, pg_temp
as $$
  select a.status, a.approved_at
  from public.approvals a
  where a.code = get_approval_status.code
    and get_approval_status.code ~ '^[2-9A-HJ-KM-NP-Z]{8}$'
    and (a.status = 'onaylandi' or a.expires_at > now())
  limit 1;
$$;

drop function if exists public.get_team_count(text);
create function public.get_team_count(scenario text)
returns bigint
language sql
security definer
set search_path = public, pg_temp
as $$
  select count(distinct c.device_id)
  from public.completions c
  where c.scenario = get_team_count.scenario
    and get_team_count.scenario in ('genel', 'kritik');
$$;

create or replace function public.get_approval_count()
returns bigint
language sql
security definer
set search_path = public, pg_temp
as $$
  select count(*) from public.approvals where status = 'onaylandi';
$$;

create or replace function public.get_admin_metrics()
returns jsonb
language sql
security definer
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
    'completions', (select count(*) from public.completions),
    'approvals', (select count(*) from public.approvals where status = 'onaylandi'),
    'top_wrong', coalesce(
      (
        select jsonb_agg(jsonb_build_object('kart_id', kart_id, 'adet', adet) order by adet desc)
        from (
          select kart_id, count(*)::int as adet
          from public.events
          where tip = 'yanlis'
          group by kart_id
          order by adet desc
          limit 5
        ) x
      ),
      '[]'::jsonb
    )
  );
$$;

revoke all on function public.get_approval_status(text) from public;
grant execute on function public.get_approval_status(text) to anon;

revoke all on function public.get_team_count(text) from public;
grant execute on function public.get_team_count(text) to anon;

revoke all on function public.get_approval_count() from public;
grant execute on function public.get_approval_count() to anon;

revoke all on function public.get_admin_metrics() from public;
grant execute on function public.get_admin_metrics() to anon;

-- 7. Veri yaşam döngüsü temizliği (pg_cron varsa saatlik zamanlanır)
create or replace function public.cleanup_stale_records()
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  delete from public.approvals
  where status = 'bekliyor'
    and expires_at < now();

  delete from public.events
  where created_at < now() - interval '30 days';
end;
$$;

revoke all on function public.cleanup_stale_records() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    if exists (select 1 from cron.job where jobname = 'usta-yolu-hourly-cleanup') then
      perform cron.unschedule('usta-yolu-hourly-cleanup');
    end if;
    perform cron.schedule(
      'usta-yolu-hourly-cleanup',
      '0 * * * *',
      'select public.cleanup_stale_records();'
    );
  end if;
exception
  when others then
    raise notice 'pg_cron zamanlaması atlandı: %', sqlerrm;
end $$;
