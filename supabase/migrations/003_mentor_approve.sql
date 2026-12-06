-- Usta Yolu: sunucu taraflı mentor onayı (003_mentor_approve.sql)
-- 002_hardening.sql sonrasında çalıştırın. İdempotenttir.
-- Ham IP saklanmaz; yalnızca tuzlu SHA-256 özeti (ip_hash) tutulur.

-- 1. Hatalı deneme kaydı (brute-force koruması)
create table if not exists public.mentor_attempts (
  id bigint generated always as identity primary key,
  mentor_device_id text not null,
  ip_hash text not null,
  created_at timestamptz not null default now()
);

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'mentor_attempts_device_check') then
    alter table public.mentor_attempts
      add constraint mentor_attempts_device_check
      check (
        char_length(mentor_device_id) = 36
        and mentor_device_id ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
      );
  end if;
  if not exists (select 1 from pg_constraint where conname = 'mentor_attempts_ip_hash_check') then
    alter table public.mentor_attempts
      add constraint mentor_attempts_ip_hash_check
      check (ip_hash ~ '^[0-9a-f]{64}$');
  end if;
end $$;

create index if not exists idx_mentor_attempts_device_time on public.mentor_attempts (mentor_device_id, created_at);
create index if not exists idx_mentor_attempts_ip_time on public.mentor_attempts (ip_hash, created_at);

alter table public.mentor_attempts enable row level security;
alter table public.mentor_attempts force row level security;
revoke all on table public.mentor_attempts from public, anon, authenticated;
grant select, insert, delete on table public.mentor_attempts to service_role;
-- Bilerek hiçbir politika yok: anon/authenticated bu tabloya hiç erişemez.

-- 2. Checklist kısıtını sunucu anahtarlarını da kabul edecek şekilde güncelle
alter table public.approvals drop constraint if exists approvals_checklist_check;
alter table public.approvals
  add constraint approvals_checklist_check
  check (
    jsonb_typeof(checklist) = 'object'
    and octet_length(checklist::text) < 1024
    and (checklist - 'kilit' - 'enerji' - 'cikis'
                   - 'kilit_takildi' - 'sifir_enerji_dogrulandi' - 'cikis_kontrolu_yapildi') = '{}'::jsonb
    and (not (checklist ? 'kilit') or jsonb_typeof(checklist->'kilit') = 'boolean')
    and (not (checklist ? 'enerji') or jsonb_typeof(checklist->'enerji') = 'boolean')
    and (not (checklist ? 'cikis') or jsonb_typeof(checklist->'cikis') = 'boolean')
    and (not (checklist ? 'kilit_takildi') or jsonb_typeof(checklist->'kilit_takildi') = 'boolean')
    and (not (checklist ? 'sifir_enerji_dogrulandi') or jsonb_typeof(checklist->'sifir_enerji_dogrulandi') = 'boolean')
    and (not (checklist ? 'cikis_kontrolu_yapildi') or jsonb_typeof(checklist->'cikis_kontrolu_yapildi') = 'boolean')
  ) not valid;

-- 3. Atomik onay fonksiyonu — yalnızca Edge Function (service_role) çalıştırabilir
drop function if exists public.approve_code(text, jsonb, boolean);
create function public.approve_code(p_code text, p_checklist jsonb, p_commit boolean)
returns table (out_code text, out_approved_at timestamptz)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not p_commit then
    -- PIN yanlışken de benzer süre harcansın diye salt okunur sorgu.
    perform 1 from public.approvals a
    where a.code = p_code and a.status = 'bekliyor' and a.expires_at > now();
    return;
  end if;

  return query
    update public.approvals a
    set status = 'onaylandi',
        checklist = p_checklist,
        approved_at = now()
    where a.code = p_code
      and a.status = 'bekliyor'
      and a.expires_at > now()
    returning a.code, a.approved_at;
end;
$$;

revoke all on function public.approve_code(text, jsonb, boolean) from public, anon, authenticated;
grant execute on function public.approve_code(text, jsonb, boolean) to service_role;

-- 4. Temizlik fonksiyonuna eski deneme kayıtlarını ekle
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
end;
$$;

revoke all on function public.cleanup_stale_records() from public, anon, authenticated;
