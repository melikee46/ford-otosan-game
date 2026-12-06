-- Usta Yolu: güvenli yönetim istatistikleri ve sağlık kontrolü (005_admin_stats.sql)
-- 004_events_rate_limits.sql sonrasında çalıştırın. İdempotenttir.
-- Kişisel veri (isim, e-posta, ham IP) saklanmaz; 5'ten az cihaz verisine dayanan kart istatistikleri gizlenir.

-- 1. Yönetim PIN denemeleri (brute-force koruması, ham IP yok)
create table if not exists public.admin_attempts (
  id bigint generated always as identity primary key,
  admin_device_id text not null,
  ip_hash text not null,
  created_at timestamptz not null default now()
);

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'admin_attempts_device_check') then
    alter table public.admin_attempts
      add constraint admin_attempts_device_check
      check (
        char_length(admin_device_id) = 36
        and admin_device_id ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
      );
  end if;
  if not exists (select 1 from pg_constraint where conname = 'admin_attempts_ip_hash_check') then
    alter table public.admin_attempts
      add constraint admin_attempts_ip_hash_check
      check (ip_hash ~ '^[0-9a-f]{64}$');
  end if;
end $$;

create index if not exists idx_admin_attempts_device_time on public.admin_attempts (admin_device_id, created_at);
create index if not exists idx_admin_attempts_ip_time on public.admin_attempts (ip_hash, created_at);

alter table public.admin_attempts enable row level security;
alter table public.admin_attempts force row level security;
revoke all on table public.admin_attempts from public, anon, authenticated;
grant select, insert, delete on table public.admin_attempts to service_role;

-- 2. Eski anon yönetim RPC'sini kapat (artık yalnızca admin-stats Edge Function üzerinden)
revoke all on function public.get_admin_metrics() from public, anon, authenticated;

-- 3. Gizlilik eşikli (en az 5 farklı cihaz) toplu yönetim istatistiği RPC'si (yalnızca service_role)
drop function if exists public.get_admin_stats_secure();
create function public.get_admin_stats_secure()
returns jsonb
language sql
security definer
set search_path = public, pg_temp
as $$
  with comp as (
    select
      count(*) filter (where scenario = 'genel')::int as genel,
      count(*) filter (where scenario = 'kritik')::int as kritik,
      count(*)::int as toplam
    from public.completions
  ),
  appr as (
    select count(*)::int as onay_sayisi
    from public.approvals
    where status = 'onaylandi'
  ),
  ev_totals as (
    select
      count(*)::int as toplam_olay,
      count(distinct device_id)::int as farkli_cihaz,
      count(*) filter (where tip = 'yardim')::int as yardim_adet,
      count(*) filter (where tip = 'dur')::int as dur_adet
    from public.events
  ),
  per_card as (
    select
      kart_id,
      count(distinct device_id)::int as cihaz_sayisi,
      count(*)::int as toplam_secim,
      count(*) filter (where tip = 'yanlis')::int as yanlis_secim
    from public.events
    group by kart_id
  ),
  top_cards as (
    select
      kart_id,
      (cihaz_sayisi >= 5) as yeterli_veri,
      case
        when cihaz_sayisi >= 5 and toplam_secim > 0
          then round((yanlis_secim::numeric * 100.0) / toplam_secim::numeric, 1)
        else null
      end as oran
    from per_card
    where yanlis_secim > 0
    order by
      (cihaz_sayisi >= 5) desc,
      case when cihaz_sayisi >= 5 and toplam_secim > 0 then (yanlis_secim::numeric / toplam_secim::numeric) else 0 end desc,
      kart_id asc
    limit 5
  )
  select jsonb_build_object(
    'completions', (select jsonb_build_object('genel', genel, 'kritik', kritik, 'toplam', toplam) from comp),
    'approvals', (select onay_sayisi from appr),
    'top_wrong', coalesce(
      (select jsonb_agg(jsonb_build_object('kart_id', kart_id, 'oran', oran, 'yeterli_veri', yeterli_veri)) from top_cards),
      '[]'::jsonb
    ),
    'positive_signals', (
      select jsonb_build_object(
        'yeterli_veri', (farkli_cihaz >= 5 and toplam_olay > 0),
        'yardim_orani', case when farkli_cihaz >= 5 and toplam_olay > 0 then round((yardim_adet::numeric * 100.0) / toplam_olay::numeric, 1) else null end,
        'dur_orani', case when farkli_cihaz >= 5 and toplam_olay > 0 then round((dur_adet::numeric * 100.0) / toplam_olay::numeric, 1) else null end
      )
      from ev_totals
    )
  );
$$;

revoke all on function public.get_admin_stats_secure() from public, anon, authenticated;
grant execute on function public.get_admin_stats_secure() to service_role;

-- 4. Basit sağlık kontrolü RPC'si (yalnızca service_role)
drop function if exists public.health_ping();
create function public.health_ping()
returns boolean
language sql
security definer
set search_path = public, pg_temp
as $$
  select true;
$$;

revoke all on function public.health_ping() from public, anon, authenticated;
grant execute on function public.health_ping() to service_role;

-- 5. Temizlik fonksiyonuna eski admin_attempts satırlarını ekle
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

  delete from public.admin_attempts
  where created_at < now() - interval '1 day';

  delete from public.rate_limits
  where pencere_baslangici < now() - interval '2 hours';
end;
$$;

revoke all on function public.cleanup_stale_records() from public, anon, authenticated;
