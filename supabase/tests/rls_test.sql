-- Usta Yolu RLS ve kısıt doğrulama testleri
-- Supabase Dashboard > SQL Editor içine yapıştırıp çalıştırın.
-- İşlem sonunda ROLLBACK ile test verisi geri alınır.

begin;

-- Test için geçerli bir ön kayıt (service/postgres rolüyle, UPDATE/DELETE engellerini test etmek için)
insert into public.completions (device_id, scenario)
values ('11111111-1111-4111-8111-111111111111', 'genel');

insert into public.approvals (code, device_id, status, checklist)
values ('2345ABCD', '11111111-1111-4111-8111-111111111111', 'bekliyor', '{"kilit": false, "enerji": false, "cikis": false}'::jsonb);

-- Anon rolüne geç
set local role anon;

-- 1) BAŞARISIZ OLMALI: events tablosundan SELECT
do $$
begin
  perform * from public.events limit 1;
  raise exception 'HATA: anon events SELECT yapabildi!';
exception
  when insufficient_privilege then
    raise notice 'OK: anon events SELECT engellendi.';
end $$;

-- 2) BAŞARISIZ OLMALI: approvals tablosunu UPDATE
do $$
begin
  update public.approvals set status = 'onaylandi' where code = '2345ABCD';
  raise exception 'HATA: anon approvals UPDATE yapabildi!';
exception
  when insufficient_privilege then
    raise notice 'OK: anon approvals UPDATE engellendi.';
end $$;

-- 3) BAŞARISIZ OLMALI: completions tablosundan DELETE
do $$
begin
  delete from public.completions;
  raise exception 'HATA: anon completions DELETE yapabildi!';
exception
  when insufficient_privilege then
    raise notice 'OK: anon completions DELETE engellendi.';
end $$;

-- 4) BAŞARISIZ OLMALI: geçersiz kart_id ile events INSERT
do $$
begin
  insert into public.events (device_id, kart_id, tip)
  values ('11111111-1111-4111-8111-111111111111', 'GECERSIZ!KART', 'dogru');
  raise exception 'HATA: geçersiz kart_id ile INSERT geçti!';
exception
  when insufficient_privilege or check_violation then
    raise notice 'OK: geçersiz kart_id ile INSERT engellendi.';
end $$;

-- 5) BAŞARISIZ OLMALI: 5000 karakterlik checklist ile approvals INSERT
do $$
begin
  insert into public.approvals (code, device_id, status, checklist)
  values (
    '3456EFGH',
    '11111111-1111-4111-8111-111111111111',
    'bekliyor',
    jsonb_build_object('kilit', repeat('x', 5000))
  );
  raise exception 'HATA: 5000 karakterlik checklist ile INSERT geçti!';
exception
  when insufficient_privilege or check_violation then
    raise notice 'OK: aşırı büyük checklist ile INSERT engellendi.';
end $$;

-- 6) BAŞARILI OLMALI: geçerli approvals INSERT (events ve completions 004 sonrası yalnızca log-event Edge Function ile yazılır)
insert into public.approvals (code, device_id, status, checklist)
values ('4567JKLM', '22222222-2222-4222-8222-222222222222', 'bekliyor', '{"kilit": false, "enerji": false, "cikis": false}'::jsonb);

-- 7) BAŞARILI OLMALI: get_team_count ve get_approval_status RPC çağrıları
do $$
declare
  v_count bigint;
  v_status text;
  v_approved_at timestamptz;
begin
  select public.get_team_count('genel') into v_count;
  if v_count is null or v_count < 1 then
    raise exception 'HATA: get_team_count beklenen değeri dönmedi: %', v_count;
  end if;

  select s.status, s.approved_at
  into v_status, v_approved_at
  from public.get_approval_status('4567JKLM') s;

  if v_status <> 'bekliyor' or v_approved_at is not null then
    raise exception 'HATA: get_approval_status beklenen sonucu dönmedi: %', v_status;
  end if;

  raise notice 'OK: geçerli INSERT ve RPC testleri geçti (genel sayım: %, durum: %).', v_count, v_status;
end $$;

-- ===== 003_mentor_approve.sql testleri (önce 003'ü çalıştırın) =====

-- 8) BAŞARISIZ OLMALI: anon approve_code çağıramaz (onay yalnızca Edge Function'da)
do $$
begin
  perform * from public.approve_code('2345ABCD', '{}'::jsonb, true);
  raise exception 'HATA: anon approve_code çağırabildi!';
exception
  when insufficient_privilege then
    raise notice 'OK: anon approve_code engellendi.';
end $$;

-- 9) BAŞARISIZ OLMALI: anon mentor_attempts okuyamaz
do $$
begin
  perform * from public.mentor_attempts limit 1;
  raise exception 'HATA: anon mentor_attempts okuyabildi!';
exception
  when insufficient_privilege then
    raise notice 'OK: anon mentor_attempts okuması engellendi.';
end $$;

reset role;

-- 10) Süresi geçmiş kod onaylanamaz
insert into public.approvals (code, device_id, status, checklist, expires_at)
values ('5678NPQR', '11111111-1111-4111-8111-111111111111', 'bekliyor', '{}'::jsonb, now() - interval '1 minute');

do $$
declare
  n int;
begin
  select count(*) into n
  from public.approve_code('5678NPQR', '{"kilit_takildi": true, "sifir_enerji_dogrulandi": true, "cikis_kontrolu_yapildi": true}'::jsonb, true);
  if n <> 0 then
    raise exception 'HATA: süresi geçmiş kod onaylandı!';
  end if;
  raise notice 'OK: süresi geçmiş kod onaylanamadı.';
end $$;

-- 11) Çift onay engellenir (ilk çağrı 1 satır, ikinci 0 satır)
do $$
declare
  n1 int;
  n2 int;
begin
  select count(*) into n1
  from public.approve_code('2345ABCD', '{"kilit_takildi": true, "sifir_enerji_dogrulandi": true, "cikis_kontrolu_yapildi": true}'::jsonb, true);
  select count(*) into n2
  from public.approve_code('2345ABCD', '{"kilit_takildi": true, "sifir_enerji_dogrulandi": true, "cikis_kontrolu_yapildi": true}'::jsonb, true);
  if n1 <> 1 or n2 <> 0 then
    raise exception 'HATA: çift onay engellenmedi (ilk: %, ikinci: %)', n1, n2;
  end if;
  raise notice 'OK: çift onay engellendi.';
end $$;

-- ===== 004_events_rate_limits.sql testleri =====
set local role anon;

do $$
begin
  perform * from public.rate_limits limit 1;
  raise exception 'HATA: anon rate_limits okuyabildi!';
exception
  when insufficient_privilege then
    raise notice 'OK: anon rate_limits erişimi engellendi.';
end $$;

do $$
begin
  insert into public.events (device_id, kart_id, tip)
  values ('22222222-2222-4222-8222-222222222222', 'kritik-01', 'dogru');
  raise exception 'HATA: anon doğrudan events INSERT yapabildi!';
exception
  when insufficient_privilege then
    raise notice 'OK: anon doğrudan events INSERT engellendi (yalnızca log-event).';
end $$;

reset role;

-- 12) Tekrarlanan tamamlama tek sayılır (unique device_id, scenario)
do $$
declare
  c1 boolean;
  c2 boolean;
begin
  select public.record_completion_safe('22222222-2222-4222-8222-222222222222', 'kritik') into c1;
  select public.record_completion_safe('22222222-2222-4222-8222-222222222222', 'kritik') into c2;
  if not c1 or c2 then
    raise exception 'HATA: completions tekilliği çalışmadı (c1: %, c2: %)', c1, c2;
  end if;
  raise notice 'OK: completions (device_id, scenario) tekilliği doğrulandı.';
end $$;

-- ===== 005_admin_stats.sql testleri =====
set local role anon;

do $$
begin
  perform * from public.admin_attempts limit 1;
  raise exception 'HATA: anon admin_attempts okuyabildi!';
exception
  when insufficient_privilege then
    raise notice 'OK: anon admin_attempts erişimi engellendi.';
end $$;

do $$
begin
  perform public.get_admin_stats_secure();
  raise exception 'HATA: anon get_admin_stats_secure çağırabildi!';
exception
  when insufficient_privilege then
    raise notice 'OK: anon get_admin_stats_secure engellendi.';
end $$;

do $$
begin
  perform public.get_admin_metrics();
  raise exception 'HATA: anon eski get_admin_metrics çağırabildi!';
exception
  when insufficient_privilege then
    raise notice 'OK: anon eski get_admin_metrics engellendi.';
end $$;

reset role;

-- 13) Gizlilik eşiği (<5 farklı cihaz verisi gizlenir)
insert into public.events (device_id, kart_id, tip)
values ('33333333-3333-4333-8333-333333333333', 'kritik-04', 'yanlis');

do $$
declare
  v_stats jsonb;
begin
  select public.get_admin_stats_secure() into v_stats;
  if coalesce((v_stats->'positive_signals'->>'yeterli_veri')::boolean, true) then
    raise exception 'HATA: 5 cihaz altında positive_signals yeterli_veri false olmalı!';
  end if;
  raise notice 'OK: 5 cihaz altı gizlilik eşiği doğrulandı.';
end $$;

rollback;
