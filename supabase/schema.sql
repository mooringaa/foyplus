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
  foreach t in array array['ingredients','products','tables','settings','orders','purchases','expenses','customers','online_orders'] loop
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
  foreach t in array array['ingredients','products','tables','settings','orders','purchases','expenses','customers','online_orders'] loop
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

-- ============================================================
-- Çalışan davet kodları
-- Sahip, her çalışan için ayrı bir kod üretir (Ayarlar → Çalışanlar).
-- Kod: 10 karakter (karışmayan harf ve rakamlar, ör. K7MP3-QX9TD). Tek kullanımlıktır ve o çalışana aittir.
-- Kodlar hiçbir zaman silinmez (iptal edilen ve kullanılan da saklanır); birincil anahtar olduğu için
-- aynı kod bir daha asla üretilemez.
create table if not exists public.invites (
  code        text primary key check (code ~ '^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{10}$'),
  business_id uuid not null references public.businesses(id) on delete cascade,
  label       text not null check (length(trim(label)) between 1 and 60),   -- çalışanın adı
  created_by  uuid default auth.uid() references auth.users(id) on delete set null,
  created_at  timestamptz not null default now(),
  used_by     uuid references auth.users(id) on delete set null,
  used_email  text,
  used_at     timestamptz,
  revoked_at  timestamptz
);
create index if not exists invites_business_idx on public.invites (business_id);
alter table public.invites enable row level security;
drop policy if exists "sahip davetleri gorur" on public.invites;
create policy "sahip davetleri gorur" on public.invites for select to authenticated using (public.is_owner(business_id));
revoke all on public.invites from anon, authenticated;
grant select on public.invites to authenticated;
-- Kod üretme, iptal ve kullanma yalnızca aşağıdaki fonksiyonlarla yapılır.

-- Kaba kuvvetle kod denemeye karşı: kullanıcı başına saatte 10 hatalı deneme
create table if not exists public.invite_attempts (
  user_id uuid not null references auth.users(id) on delete cascade,
  at      timestamptz not null default now()
);
create index if not exists invite_attempts_idx on public.invite_attempts (user_id, at);
alter table public.invite_attempts enable row level security;
revoke all on public.invite_attempts from anon, authenticated;

-- Kod üret (yalnızca sahip). Kod veritabanında hiç kullanılmamış olana kadar yeniden üretilir.
create or replace function public.create_invite(p_business uuid, p_label text)
returns text language plpgsql security definer set search_path = public, extensions as $$   -- pgcrypto Supabase'de extensions şemasında
declare abc constant text := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'; c text; i int; tries int := 0;
begin
  if auth.uid() is null then raise exception 'Giriş gerekli'; end if;
  if not public.is_owner(p_business) then raise exception 'Davet kodunu yalnızca işletme sahibi üretebilir'; end if;
  if coalesce(trim(p_label), '') = '' then raise exception 'Çalışanın adını girin'; end if;
  if (select count(*) from invites where business_id = p_business and used_at is null and revoked_at is null) >= 20 then
    raise exception 'Bekleyen en fazla 20 davet olabilir; kullanılmayanları iptal edin';
  end if;
  loop
    c := '';
    for i in 1..10 loop
      c := c || substr(abc, 1 + (get_byte(gen_random_bytes(1), 0) % 32), 1);
    end loop;
    exit when not exists (select 1 from invites where code = c);
    tries := tries + 1;
    if tries > 20 then raise exception 'Kod üretilemedi, tekrar deneyin'; end if;
  end loop;
  insert into invites (code, business_id, label) values (c, p_business, trim(p_label));
  return c;
end $$;

-- Kodu iptal et (yalnızca sahip, kullanılmamış kodlar). Kod silinmez, bir daha kullanılamaz.
create or replace function public.revoke_invite(p_code text)
returns void language plpgsql security definer set search_path = public as $$
declare b uuid;
begin
  select business_id into b from invites where code = p_code;
  if b is null or not public.is_owner(b) then raise exception 'Davet bulunamadı'; end if;
  update invites set revoked_at = now() where code = p_code and used_at is null and revoked_at is null;
end $$;

-- Kodu kullan (çalışan). Kullanıcıyı işletmeye "staff" olarak ekler, kodu kapatır, işletme kimliğini döndürür.
-- Geçersiz kodda hata fırlatmak yerine null döner: hata, deneme kaydını da geri alırdı (sınır işlemezdi).
create or replace function public.redeem_invite(p_code text)
returns uuid language plpgsql security definer set search_path = public as $$
declare inv invites%rowtype; c text;
begin
  if auth.uid() is null then raise exception 'Giriş gerekli'; end if;
  if (select count(*) from invite_attempts where user_id = auth.uid() and at > now() - interval '1 hour') >= 10 then
    raise exception 'Çok fazla hatalı deneme. Bir saat sonra tekrar deneyin';
  end if;
  c := upper(regexp_replace(coalesce(p_code, ''), '[^0-9A-Za-z]', '', 'g'));
  select * into inv from invites where code = c for update;
  if not found or inv.revoked_at is not null or inv.used_at is not null then
    insert into invite_attempts (user_id) values (auth.uid());
    return null;
  end if;
  if exists (select 1 from members where business_id = inv.business_id and user_id = auth.uid()) then
    raise exception 'Bu işletmeye zaten katıldınız';
  end if;
  insert into members (business_id, user_id, role) values (inv.business_id, auth.uid(), 'staff');
  update invites set used_by = auth.uid(), used_email = auth.jwt() ->> 'email', used_at = now() where code = c;
  return inv.business_id;
end $$;

revoke all on function public.create_invite(uuid, text), public.revoke_invite(text), public.redeem_invite(text) from public, anon;
grant execute on function public.create_invite(uuid, text), public.revoke_invite(text), public.redeem_invite(text) to authenticated;

-- ============================================================
-- Çalışan yetkileri: ciro ve para hareketleri yalnızca sahibe görünür
-- orders (fişler / ciro), purchases (alımlar), expenses (giderler):
--   çalışan YENİ kayıt ekleyebilir (hesap alma, mal kabul) ama mevcut kayıtları OKUYAMAZ, değiştiremez, silemez.
--   sahip her şeyi yapar.
do $$
declare t text;
begin
  foreach t in array array['orders','purchases','expenses'] loop
    execute format('drop policy if exists "isletme uyeleri" on public.%I', t);
    execute format('drop policy if exists "sahip okur" on public.%I', t);
    execute format('drop policy if exists "uyeler ekler" on public.%I', t);
    execute format('drop policy if exists "sahip degistirir" on public.%I', t);
    execute format('drop policy if exists "sahip siler" on public.%I', t);
    execute format('create policy "sahip okur"       on public.%I for select to authenticated using (public.is_owner(business_id))', t);
    execute format('create policy "uyeler ekler"     on public.%I for insert to authenticated with check (public.is_member(business_id))', t);
    execute format('create policy "sahip degistirir" on public.%I for update to authenticated using (public.is_owner(business_id)) with check (public.is_owner(business_id))', t);
    execute format('create policy "sahip siler"      on public.%I for delete to authenticated using (public.is_owner(business_id))', t);
  end loop;
end $$;

-- ============================================================
-- Kasa oturumları (gün sonu ve kasa yönetimi)
-- registers/current : şu an açık kasa (yoksa satır yok)
-- registers/r_<ms>  : kapanmış kasa oturumları (geçmiş)
-- data: { openedAt, openedBy, openingCash, movements:[{ts,type:'in'|'out',amount,note,by}],
--         closedAt, closedBy, counted, leftInDrawer, takenOut, openTables:[{no,total}] }
-- ts = açılış zamanı (ms) — geçmiş raporlar dönem sorgusuyla listelenir.
-- Çalışan kasayı açabilir, hareket girebilir, kör sayımla kapatabilir; kasa kayıtlarında ciro yoktur
-- (beklenen nakit sahibin cihazında, yalnızca sahibin okuyabildiği fişlerden hesaplanır). Silme yalnızca sahipte.
create table if not exists public.registers (
  business_id uuid not null references public.businesses(id) on delete cascade,
  id          text not null,
  data        jsonb not null,
  ts          bigint,
  updated_at  timestamptz not null default now(),
  updated_by  uuid default auth.uid(),
  primary key (business_id, id)
);
create index if not exists registers_ts_idx on public.registers (business_id, ts);
alter table public.registers enable row level security;
alter table public.registers replica identity full;
drop policy if exists "uyeler okur"     on public.registers;
drop policy if exists "uyeler ekler"    on public.registers;
drop policy if exists "uyeler gunceller" on public.registers;
drop policy if exists "sahip siler"     on public.registers;
create policy "uyeler okur"      on public.registers for select to authenticated using (public.is_member(business_id));
create policy "uyeler ekler"     on public.registers for insert to authenticated with check (public.is_member(business_id));
create policy "uyeler gunceller" on public.registers for update to authenticated using (public.is_member(business_id)) with check (public.is_member(business_id));
-- Açık kasa (current) kapanınca geçmişe taşınır ve silinir: çalışan yalnızca 'current' satırını silebilir.
create policy "sahip siler"      on public.registers for delete to authenticated using (public.is_owner(business_id) or (id = 'current' and public.is_member(business_id)));
revoke all on public.registers from anon;
grant select, insert, update, delete on public.registers to authenticated;
drop trigger if exists touch on public.registers;
create trigger touch before insert or update on public.registers for each row execute function public.touch_row();
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'registers') then
    alter publication supabase_realtime add table public.registers;
  end if;
end $$;

-- ============================================================
-- Atomik stok farkı
-- Satışta stok, cihazdaki değer üzerine yazılmaz; sunucuda "stok = stok + fark" olarak eklenir.
-- Böylece telefon ve bilgisayar aynı anda satış yapsa da düşümler birbirini ezmez.
-- p_op: işlem kimliği. Bağlantı koptuğu için tekrar gönderilen aynı işlem ikinci kez uygulanmaz.
create table if not exists public.stock_ops (
  business_id uuid not null references public.businesses(id) on delete cascade,
  op_id       text not null,
  at          timestamptz not null default now(),
  primary key (business_id, op_id)
);
alter table public.stock_ops enable row level security;
revoke all on public.stock_ops from anon, authenticated;

create or replace function public.adjust_stock(p_business uuid, p_id text, p_delta numeric, p_op text default null)
returns numeric language plpgsql security definer set search_path = public as $$
declare v numeric;
begin
  if not public.is_member(p_business) then raise exception 'yetki yok' using errcode = '42501'; end if;
  if p_op is not null then
    insert into stock_ops (business_id, op_id) values (p_business, p_op) on conflict do nothing;
    if not found then return null; end if;                     -- bu işlem daha önce uygulanmış
    if random() < 0.01 then delete from stock_ops where business_id = p_business and at < now() - interval '30 days'; end if;
  end if;
  update ingredients
     set data = jsonb_set(data, '{stock}', to_jsonb(round(coalesce((data->>'stock')::numeric, 0) + p_delta, 2)))
   where business_id = p_business and id = p_id
  returning (data->>'stock')::numeric into v;
  return v;
end $$;
revoke all on function public.adjust_stock(uuid, text, numeric, text) from public, anon;
grant execute on function public.adjust_stock(uuid, text, numeric, text) to authenticated;
