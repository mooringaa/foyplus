-- FöyPlus veritabanı şeması (Supabase / PostgreSQL) — çok işletmeli
-- Supabase panelinde: SQL Editor → New query → bu dosyanın tamamını yapıştır → Run
--
-- Herkes kayıt olup kendi işletmesini açabilir. Her işletmenin verisi ayrıdır:
-- bir kullanıcı yalnızca üyesi olduğu işletmenin satırlarını görür ve değiştirebilir.
--
--   businesses  işletme (ad, tür, şehir…)
--   members     kullanıcı ↔ işletme (rol: owner | staff)
--   ingredients, products, tables, settings, orders, purchases, expenses
--               her satır: business_id + id (birlikte birincil anahtar), data (jsonb belge), ts (ms)

create extension if not exists pgcrypto;

create table if not exists public.businesses (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (length(trim(name)) between 1 and 80),
  type        text,
  city        text,
  district    text,
  created_by  uuid default auth.uid() references auth.users(id) on delete set null,
  created_at  timestamptz not null default now()
);

create table if not exists public.members (
  business_id uuid not null references public.businesses(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,
  role        text not null default 'staff' check (role in ('owner','staff')),
  created_at  timestamptz not null default now(),
  primary key (business_id, user_id)
);
create index if not exists members_user_idx on public.members (user_id);

-- Üyelik kontrolü (RLS içinde members tablosunu tekrar sorgulamamak için security definer)
create or replace function public.is_member(b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from members where business_id = b and user_id = auth.uid())
$$;
create or replace function public.is_owner(b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from members where business_id = b and user_id = auth.uid() and role = 'owner')
$$;

alter table public.businesses enable row level security;
alter table public.members    enable row level security;
drop policy if exists "uye gorur"      on public.businesses;
drop policy if exists "sahip duzenler" on public.businesses;
create policy "uye gorur"      on public.businesses for select to authenticated using (public.is_member(id));
create policy "sahip duzenler" on public.businesses for update to authenticated using (public.is_owner(id)) with check (public.is_owner(id));
drop policy if exists "kendi uyeligi" on public.members;
drop policy if exists "sahip uyeleri gorur" on public.members;
create policy "kendi uyeligi"        on public.members for select to authenticated using (user_id = auth.uid());
create policy "sahip uyeleri gorur"  on public.members for select to authenticated using (public.is_owner(business_id));
revoke all on public.businesses, public.members from anon;
grant select, update on public.businesses to authenticated;
grant select on public.members to authenticated;
-- İşletme ve üyelik yalnızca create_business() ile açılır (doğrudan insert yetkisi yok).

do $$
declare t text;
begin
  foreach t in array array['ingredients','products','tables','settings','orders','purchases','expenses'] loop
    execute format($f$
      create table if not exists public.%1$I (
        business_id uuid not null references public.businesses(id) on delete cascade,
        id          text not null,
        data        jsonb not null,
        ts          bigint,
        updated_at  timestamptz not null default now(),
        updated_by  uuid default auth.uid(),
        primary key (business_id, id)
      );
      create index if not exists %1$s_ts_idx on public.%1$I (business_id, ts);

      alter table public.%1$I enable row level security;
      drop policy if exists "isletme uyeleri" on public.%1$I;
      create policy "isletme uyeleri" on public.%1$I for all to authenticated
        using (public.is_member(business_id)) with check (public.is_member(business_id));

      revoke all on public.%1$I from anon;
      grant select, insert, update, delete on public.%1$I to authenticated;
      alter table public.%1$I replica identity full;   -- silmelerde business_id realtime'a gelsin
    $f$, t);

    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

create or replace function public.touch_row() returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['ingredients','products','tables','settings','orders','purchases','expenses'] loop
    execute format('drop trigger if exists touch on public.%I', t);
    execute format('create trigger touch before insert or update on public.%I for each row execute function public.touch_row()', t);
  end loop;
end $$;

-- Kurulum sihirbazının son adımı: işletmeyi açar, kullanıcıyı sahibi yapar, masa ayarlarını yazar.
-- p_areas örneği: [{"name":"İç mekân","count":8},{"name":"Bahçe / teras","count":6}]
create or replace function public.create_business(p_name text, p_type text, p_city text, p_district text, p_areas jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare bid uuid; total int;
begin
  if auth.uid() is null then raise exception 'Giriş gerekli'; end if;
  if coalesce(trim(p_name), '') = '' then raise exception 'İşletme adı gerekli'; end if;
  if (select count(*) from members where user_id = auth.uid() and role = 'owner') >= 5 then
    raise exception 'Bir hesapla en fazla 5 işletme açılabilir';
  end if;
  select coalesce(sum(greatest(0, least(200, (a->>'count')::int))), 0) into total from jsonb_array_elements(coalesce(p_areas, '[]'::jsonb)) a;
  if total < 1 then raise exception 'En az 1 masa gerekli'; end if;

  insert into businesses (name, type, city, district, created_by)
    values (trim(p_name), nullif(trim(p_type), ''), nullif(trim(p_city), ''), nullif(trim(p_district), ''), auth.uid())
    returning id into bid;
  insert into members (business_id, user_id, role) values (bid, auth.uid(), 'owner');
  insert into settings (business_id, id, data)
    values (bid, 'main', jsonb_build_object('id', 'main', 'tableCount', total, 'areas', p_areas, 'businessName', trim(p_name)));
  return bid;
end $$;
revoke all on function public.create_business(text, text, text, text, jsonb) from public, anon;
grant execute on function public.create_business(text, text, text, text, jsonb) to authenticated;

-- Ayarlar → Tehlikeli alan
-- İşletmeyi sil: yalnızca sahibi, işletme adını aynen yazarak. Tüm verisi (masalar, fişler, stok…) birlikte silinir.
create or replace function public.delete_business(p_business uuid, p_confirm text)
returns void language plpgsql security definer set search_path = public as $$
declare nm text;
begin
  if auth.uid() is null then raise exception 'Giriş gerekli'; end if;
  if not public.is_owner(p_business) then raise exception 'Bu işletmeyi yalnızca sahibi silebilir'; end if;
  select name into nm from businesses where id = p_business;
  if nm is null then raise exception 'İşletme bulunamadı'; end if;
  if coalesce(trim(p_confirm), '') <> nm then raise exception 'Onay için işletme adını aynen yazın'; end if;
  delete from businesses where id = p_business;   -- on delete cascade: üyelikler ve tüm veri tabloları
end $$;
revoke all on function public.delete_business(uuid, text) from public, anon;
grant execute on function public.delete_business(uuid, text) to authenticated;

-- Hesabı sil: sahibi olduğu işletmeler (ve verileri) ile birlikte kullanıcı hesabı kalıcı olarak silinir.
-- Onay metni: SİL
create or replace function public.delete_account(p_confirm text)
returns void language plpgsql security definer set search_path = public, auth as $$
begin
  if auth.uid() is null then raise exception 'Giriş gerekli'; end if;
  if upper(coalesce(trim(p_confirm), '')) not in ('SİL', 'SIL') then raise exception 'Onay için SİL yazın'; end if;
  delete from public.businesses where id in (select business_id from public.members where user_id = auth.uid() and role = 'owner');
  delete from auth.users where id = auth.uid();
end $$;
revoke all on function public.delete_account(text) from public, anon;
grant execute on function public.delete_account(text) to authenticated;
