-- Usta Yolu anonim demo şeması.
-- Supabase Dashboard > SQL Editor > New query içine yapıştırıp Run'a basın.
-- Kullanıcı adı, isim, e-posta, IP ve benzeri kişisel veri saklanmaz.
create extension if not exists pgcrypto;
create table if not exists public.completions (id uuid primary key default gen_random_uuid(), device_id text not null, scenario text not null check (scenario in ('genel', 'kritik')), created_at timestamptz not null default now());
create table if not exists public.approvals (code text primary key, device_id text not null, status text not null default 'bekliyor' check (status in ('bekliyor', 'onaylandi')), checklist jsonb not null default '{}'::jsonb, created_at timestamptz not null default now(), approved_at timestamptz);
create table if not exists public.events (id uuid primary key default gen_random_uuid(), device_id text not null, kart_id text not null, tip text not null check (tip in ('dogru', 'yanlis', 'yardim', 'dur')), created_at timestamptz not null default now());
alter table public.completions enable row level security;
alter table public.approvals enable row level security;
alter table public.events enable row level security;
grant insert on public.completions, public.events to anon;
grant insert, update on public.approvals to anon;
create policy "anon completion insert" on public.completions for insert to anon with check (true);
create policy "anon event insert" on public.events for insert to anon with check (true);
create policy "anon approval insert" on public.approvals for insert to anon with check (char_length(code) = 6 and status = 'bekliyor');
create policy "anon pending approval update" on public.approvals for update to anon using (status = 'bekliyor') with check (status = 'onaylandi');
create or replace function public.get_completion_count(p_scenario text) returns bigint language sql security definer set search_path = public as $$ select count(distinct device_id) from public.completions where scenario = p_scenario; $$;
create or replace function public.get_approval_status(p_code text) returns jsonb language sql security definer set search_path = public as $$ select coalesce((select jsonb_build_object('status', status, 'checklist', checklist) from public.approvals where code = p_code), '{}'::jsonb); $$;
create or replace function public.get_approval_count() returns bigint language sql security definer set search_path = public as $$ select count(*) from public.approvals where status = 'onaylandi'; $$;
create or replace function public.get_admin_metrics() returns jsonb language sql security definer set search_path = public as $$ select jsonb_build_object('completions', (select count(*) from public.completions), 'approvals', (select count(*) from public.approvals where status = 'onaylandi'), 'top_wrong', coalesce((select jsonb_agg(jsonb_build_object('kart_id', kart_id, 'adet', adet) order by adet desc) from (select kart_id, count(*)::int as adet from public.events where tip = 'yanlis' group by kart_id order by adet desc limit 5) x), '[]'::jsonb)); $$;
grant execute on function public.get_completion_count(text), public.get_approval_status(text), public.get_approval_count(), public.get_admin_metrics() to anon;
-- Realtime yayınını aç. Ham satırlar uygulama RPC'leri olmadan okunmaz.
alter publication supabase_realtime add table public.completions;
alter publication supabase_realtime add table public.approvals;
