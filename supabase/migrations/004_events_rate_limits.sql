-- Usta Yolu: olay/tamamlama spam koruması ve hız sınırları (004_events_rate_limits.sql)
-- 003_mentor_approve.sql sonrasında çalıştırın. İdempotenttir.
-- Kişisel veri (isim, e-posta, ham IP) saklanmaz.

-- 1. events tablosuna idempotency_key ve indeksler
alter table public.events
  add column if not exists idempotency_key text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'events_idempotency_key_check') then
    alter table public.events
      add constraint events_idempotency_key_check
      check (
        idempotency_key is null
        or (char_length(idempotency_key) between 8 and 80 and idempotency_key ~ '^[a-zA-Z0-9_-]+$')
      ) not valid;
  end if;
end $$;

create unique index if not exists idx_events_idempotency_key_unique
  on public.events (idempotency_key)
  where idempotency_key is not null;

create index if not exists idx_events_device_kart_created
  on public.events (device_id, kart_id, created_at desc);

-- 2. completions tablosunda cihaz + senaryo başına tek tamamlama
delete from public.completions a
using public.completions b
where a.device_id = b.device_id
  and a.scenario = b.scenario
  and (a.created_at > b.created_at or (a.created_at = b.created_at and a.ctid > b.ctid));

create unique index if not exists idx_completions_device_scenario_unique
  on public.completions (device_id, scenario);

-- 3. Doğrudan anon INSERT'lerini kapat (yazım artık yalnızca log-event Edge Function üzerinden)
revoke insert on table public.events, public.completions from anon, authenticated, public;
drop policy if exists "anon_events_insert_only" on public.events;
drop policy if exists "anon_completions_insert_only" on public.completions;
grant select, insert on table public.events, public.completions to service_role;

-- 4. rate_limits tablosu (anahtar, pencere_baslangici, sayi)
create table if not exists public.rate_limits (
  anahtar text not null,
  pencere_baslangici timestamptz not null,
  sayi integer not null default 0 check (sayi >= 0),
  primary key (anahtar, pencere_baslangici)
);

create index if not exists idx_rate_limits_window on public.rate_limits (pencere_baslangici);

alter table public.rate_limits enable row level security;
alter table public.rate_limits force row level security;
revoke all on table public.rate_limits from public, anon, authenticated;
grant select, insert, update, delete on table public.rate_limits to service_role;

-- 5. Atomik hız sınırı artırma fonksiyonu (yalnızca service_role)
drop function if exists public.increment_rate_limit(text, timestamptz, int, int);
create function public.increment_rate_limit(
  p_key text,
  p_window_start timestamptz,
  p_delta int,
  p_limit int
)
returns table (allowed boolean, current_count int)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_count int;
begin
  insert into public.rate_limits (anahtar, pencere_baslangici, sayi)
  values (p_key, p_window_start, greatest(p_delta, 1))
  on conflict (anahtar, pencere_baslangici)
  do update set sayi = public.rate_limits.sayi + excluded.sayi
  returning public.rate_limits.sayi into v_count;

  return query select (v_count <= p_limit), v_count;
end;
$$;

revoke all on function public.increment_rate_limit(text, timestamptz, int, int) from public, anon, authenticated;
grant execute on function public.increment_rate_limit(text, timestamptz, int, int) to service_role;

-- 6. Atomik toplu olay yazımı (idempotency_key + 2 sn tekrar filtresi, yalnızca service_role)
drop function if exists public.insert_events_batch(text, jsonb);
create function public.insert_events_batch(p_device_id text, p_events jsonb)
returns int
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_item jsonb;
  v_kart_id text;
  v_tip text;
  v_idem text;
  v_inserted int := 0;
  v_rows int := 0;
begin
  for v_item in select * from jsonb_array_elements(p_events)
  loop
    v_kart_id := v_item->>'kart_id';
    v_tip := v_item->>'tip';
    v_idem := v_item->>'idempotency_key';

    -- Aynı cihaz + aynı kart için son 2 saniyede kayıt varsa tekrarı atla
    if exists (
      select 1 from public.events e
      where e.device_id = p_device_id
        and e.kart_id = v_kart_id
        and e.created_at > now() - interval '2 seconds'
    ) then
      continue;
    end if;

    insert into public.events (device_id, kart_id, tip, idempotency_key)
    values (p_device_id, v_kart_id, v_tip, v_idem)
    on conflict (idempotency_key) where idempotency_key is not null do nothing;

    get diagnostics v_rows = row_count;
    v_inserted := v_inserted + v_rows;
  end loop;

  return v_inserted;
end;
$$;

revoke all on function public.insert_events_batch(text, jsonb) from public, anon, authenticated;
grant execute on function public.insert_events_batch(text, jsonb) to service_role;

-- 7. Tekil tamamlama yazımı (ON CONFLICT DO NOTHING, yalnızca service_role)
drop function if exists public.record_completion_safe(text, text);
create function public.record_completion_safe(p_device_id text, p_scenario text)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_rows int := 0;
begin
  insert into public.completions (device_id, scenario)
  values (p_device_id, p_scenario)
  on conflict (device_id, scenario) do nothing;

  get diagnostics v_rows = row_count;
  return v_rows > 0;
end;
$$;

revoke all on function public.record_completion_safe(text, text) from public, anon, authenticated;
grant execute on function public.record_completion_safe(text, text) to service_role;

-- 8. Temizlik fonksiyonuna eski rate_limits satırlarını ekle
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

  delete from public.mentor_attempts
  where created_at < now() - interval '1 day';

  delete from public.rate_limits
  where pencere_baslangici < now() - interval '2 hours';
end;
$$;

revoke all on function public.cleanup_stale_records() from public, anon, authenticated;
