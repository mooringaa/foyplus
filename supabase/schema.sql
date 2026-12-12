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

-- ============================================================
-- QR menü ve masadan sipariş (giriş yapmamış müşteri)
-- Müşteri tablolara doğrudan erişemez; yalnızca bu iki fonksiyonu çağırabilir.
--   public_menu(işletme): QR menü açıksa ad, kategori, fiyat ve seçenekleri döndürür (reçete/maliyet asla).
--   qr_order(işletme, masa, ürünler, not): QR sipariş açıksa siparişi online_orders'a "new" olarak yazar.
--     Fiyatlar sunucuda menüden hesaplanır (müşterinin gönderdiği fiyata güvenilmez); masa başına 2 dakikada en fazla 3 sipariş.
-- happy hour yüzdesi (settings.happy kuralları, işletme saat dilimine göre); yalnızca fonksiyonların içinden kullanılır
create or replace function public.happy_pct(s jsonb, p_cat text)
returns numeric language plpgsql stable set search_path = public as $$
declare lt timestamp := now() at time zone coalesce(s->>'tz', 'Europe/Istanbul'); dow int; mins int; r jsonb; a int; b int;
begin
  dow := extract(isodow from lt); mins := extract(hour from lt) * 60 + extract(minute from lt);
  for r in select value from jsonb_array_elements(coalesce(s->'happy', '[]'::jsonb)) loop
    continue when (r->>'on') = 'false' or coalesce((r->>'pct')::numeric, 0) <= 0;
    continue when jsonb_array_length(coalesce(r->'days', '[]'::jsonb)) > 0 and not (r->'days' @> to_jsonb(dow));
    continue when jsonb_array_length(coalesce(r->'cats', '[]'::jsonb)) > 0 and not (r->'cats' ? p_cat);
    a := split_part(coalesce(r->>'from', '0:0'), ':', 1)::int * 60 + coalesce(nullif(split_part(r->>'from', ':', 2), ''), '0')::int;
    b := split_part(coalesce(r->>'to', '0:0'), ':', 1)::int * 60 + coalesce(nullif(split_part(r->>'to', ':', 2), ''), '0')::int;
    if (a <= b and mins >= a and mins < b) or (a > b and (mins >= a or mins < b)) then return least(90, (r->>'pct')::numeric); end if;
  end loop;
  return 0;
end $$;
revoke all on function public.happy_pct(jsonb, text) from public, anon, authenticated;

create or replace function public.public_menu(p_business uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare s jsonb; bname text;
begin
  select data into s from settings where business_id = p_business and id = 'main';
  if s is null or coalesce((s->'qr'->>'menu')::boolean, false) = false then return null; end if;
  select name into bname from businesses where id = p_business;
  return jsonb_build_object(
    'name', bname,
    'order', coalesce((s->'qr'->>'order')::boolean, false),
    'tables', coalesce((s->>'tableCount')::int, 0),
    'welcome', coalesce(s->'qr'->>'welcome', ''),
    'happy', coalesce(s->'happy', '[]'::jsonb),
    'review', case when coalesce((s->'review'->>'menu')::boolean, true) and coalesce(s->'review'->>'url', '') ~ '^https://' then s->'review'->>'url' end,
    'logo', case when coalesce(s->'brand'->>'logo', '') ~ '^https://' then s->'brand'->>'logo' end,
    'cover', case when coalesce(s->'brand'->>'cover', '') ~ '^https://' then s->'brand'->>'cover' end,
    'products', coalesce((
      select jsonb_agg(jsonb_build_object(
          'id', p.id, 'name', p.data->>'name', 'cat', coalesce(nullif(p.data->>'cat', ''), 'Diğer'),
          'price', coalesce((p.data->>'price')::numeric, 0), 'desc', coalesce(p.data->>'desc', ''),
          'img', case when coalesce(p.data->>'img', '') ~ '^https://' then p.data->>'img' end,
          'allergens', coalesce((select jsonb_agg(e) from jsonb_array_elements_text(case when jsonb_typeof(p.data->'allergens') = 'array' then p.data->'allergens' else '[]'::jsonb end) e where e ~ '^[a-z_]{2,20}$'), '[]'::jsonb),
          'diet', coalesce((select jsonb_agg(e) from jsonb_array_elements_text(case when jsonb_typeof(p.data->'diet') = 'array' then p.data->'diet' else '[]'::jsonb end) e where e ~ '^[a-z_]{2,20}$'), '[]'::jsonb),
          'out', coalesce((p.data->>'soldOut')::boolean, false) or (coalesce((s->>'autoSoldOut')::boolean, false) and exists (
                   select 1 from jsonb_array_elements(coalesce(p.data->'recipe', '[]'::jsonb)) r
                   join ingredients i on i.business_id = p_business and i.id = r.value->>'ing'
                   where coalesce((i.data->>'stock')::numeric, 0) <= 0)),
          'variants', coalesce((select jsonb_agg(jsonb_build_object('name', e.value->>'name', 'priceDelta', coalesce((e.value->>'priceDelta')::numeric, 0)))
                                from jsonb_array_elements(coalesce(p.data->'variants', '[]'::jsonb)) e), '[]'::jsonb))
        order by coalesce(nullif(p.data->>'cat', ''), 'Diğer'), (p.data->>'sort')::numeric nulls last, p.data->>'name')
      from products p where p.business_id = p_business and coalesce((p.data->>'qrHidden')::boolean, false) = false), '[]'::jsonb));
end $$;

create or replace function public.qr_order(p_business uuid, p_table int, p_items jsonb, p_note text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s jsonb; it jsonb; p jsonb; v jsonb; q int; price numeric; items jsonb := '[]'::jsonb; total numeric := 0;
        oid text; code text; recent int; now_ms bigint := (extract(epoch from clock_timestamp()) * 1000)::bigint;
begin
  select data into s from settings where business_id = p_business and id = 'main';
  if s is null or coalesce((s->'qr'->>'order')::boolean, false) = false then raise exception 'QR sipariş kapalı' using errcode = '42501'; end if;
  if p_table is null or p_table < 1 or p_table > coalesce((s->>'tableCount')::int, 0) then raise exception 'Geçersiz masa' using errcode = '22023'; end if;
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 30 then raise exception 'Geçersiz sipariş' using errcode = '22023'; end if;
  select count(*) into recent from online_orders
   where business_id = p_business and ts > now_ms - 120000 and data->>'platform' = 'qr' and data->>'table' = p_table::text;
  if recent >= 3 then raise exception 'Çok sık sipariş gönderildi; lütfen garsona seslenin' using errcode = '54000'; end if;

  for it in select value from jsonb_array_elements(p_items) loop
    select data into p from products where business_id = p_business and id = it->>'pid';
    if p is null or coalesce((p->>'qrHidden')::boolean, false) or coalesce((p->>'soldOut')::boolean, false) then continue; end if;
    if coalesce((s->>'autoSoldOut')::boolean, false) and exists (select 1 from jsonb_array_elements(coalesce(p->'recipe', '[]'::jsonb)) r
         join ingredients i on i.business_id = p_business and i.id = r.value->>'ing' where coalesce((i.data->>'stock')::numeric, 0) <= 0) then continue; end if;
    q := least(20, greatest(1, coalesce((it->>'qty')::int, 1)));
    price := coalesce((p->>'price')::numeric, 0); v := null;
    if coalesce(it->>'variant', '') <> '' then
      select e.value into v from jsonb_array_elements(coalesce(p->'variants', '[]'::jsonb)) e where e.value->>'name' = it->>'variant' limit 1;
      if v is not null then price := price + coalesce((v->>'priceDelta')::numeric, 0); end if;
    end if;
    price := round(price * (100 - public.happy_pct(s, coalesce(nullif(p->>'cat', ''), 'Diğer'))) / 100, 2);
    items := items || jsonb_build_array(jsonb_build_object('pid', it->>'pid', 'name', p->>'name', 'variant', coalesce(v->>'name', ''),
      'qty', q, 'price', price, 'note', left(coalesce(it->>'note', ''), 80)));
    total := total + price * q;
  end loop;
  if jsonb_array_length(items) = 0 then raise exception 'Ürünler tükendi ya da bulunamadı' using errcode = '22023'; end if;

  oid := 'qr_' || substr(md5(random()::text || clock_timestamp()::text), 1, 14);
  code := lpad(floor(random() * 10000)::int::text, 4, '0');
  insert into online_orders (business_id, id, data, ts) values (p_business, oid, jsonb_build_object(
    'id', oid, 'ts', now_ms, 'platform', 'qr', 'table', p_table, 'extId', oid, 'code', code, 'status', 'new',
    'items', items, 'total', total, 'payment', 'masada', 'delivery', 'masa',
    'customer', jsonb_build_object('note', left(coalesce(p_note, ''), 160))), now_ms);
  return jsonb_build_object('id', oid, 'code', code, 'total', total);
end $$;

revoke all on function public.public_menu(uuid) from public;
revoke all on function public.qr_order(uuid, int, jsonb, text) from public;
grant execute on function public.public_menu(uuid) to anon, authenticated;
grant execute on function public.qr_order(uuid, int, jsonb, text) to anon, authenticated;

-- ============================================================
-- Eski Telegram gün sonu raporu kaldırıldı (rapor artık uygulamada PDF + WhatsApp).
-- Daha önce kurulmuş veritabanlarında kalıntıları temizler; tekrar çalıştırmak güvenlidir.
drop trigger if exists day_report on public.registers;
drop function if exists public.registers_report();
drop function if exists public.report_test_result(uuid, bigint);
drop function if exists public.report_test(uuid);
drop function if exists public.delete_report_channel(uuid);
drop function if exists public.report_channel_status(uuid);
drop function if exists public.set_report_channel(uuid, text, text, text, boolean);
drop function if exists public.send_report(uuid, text);
drop function if exists public.day_report_text(uuid, jsonb);
drop function if exists public.fmt_tl(numeric);
drop table if exists public.report_log;
drop table if exists public.report_channels;

-- ============================================================
-- Gün sonu raporu (WhatsApp/PDF): kasayı çalışan kapatırsa, sahibin izniyle (settings.report.staff)
-- yalnızca az önce kapanan kasa gününün fişleri raporu hazırlamak için okunabilir.
create or replace function public.register_orders(p_business uuid, p_open bigint, p_close bigint)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare s jsonb;
begin
  if not public.is_member(p_business) then raise exception 'yetki yok' using errcode = '42501'; end if;
  if not public.is_owner(p_business) then
    select data into s from settings where business_id = p_business and id = 'main';
    if coalesce((s->'report'->>'staff')::boolean, false) = false then raise exception 'Rapor gönderme izni yok' using errcode = '42501'; end if;
    if p_close < (extract(epoch from now()) * 1000)::bigint - 86400000 then raise exception 'Yalnızca son 24 saatte kapanan kasa' using errcode = '42501'; end if;
    if not exists (select 1 from registers where business_id = p_business and id like 'r\_%'
                     and (data->>'openedAt')::bigint = p_open and (data->>'closedAt')::bigint = p_close) then
      raise exception 'Kasa kaydı bulunamadı' using errcode = '22023';
    end if;
  end if;
  return coalesce((select jsonb_agg(data) from orders where business_id = p_business and ts >= p_open and ts <= p_close + 1), '[]'::jsonb);
end $$;
revoke all on function public.register_orders(uuid, bigint, bigint) from public, anon;
grant execute on function public.register_orders(uuid, bigint, bigint) to authenticated;

-- ============================================================
-- Müşterinin kendi sadakat kartı (giriş gerektirmez)
-- Kart, müşteriye WhatsApp'tan gönderilen kişisel bağlantıdaki tahmin edilemez anahtarla (customers.data.key) açılır;
-- telefon numarasıyla sorgu yoktur. Yalnızca ad (ilk kelime), damga, ödül ve davet kodu döner.
create or replace function public.loyalty_card(p_business uuid, p_key text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare c jsonb; s jsonb; bname text; refs int;
begin
  if p_key is null or length(p_key) < 16 then return null; end if;
  select data into c from customers where business_id = p_business and data->>'key' = p_key limit 1;
  if c is null then return null; end if;
  select data into s from settings where business_id = p_business and id = 'main';
  if s is null or coalesce((s->'loyalty'->>'enabled')::boolean, false) = false then return null; end if;
  select name into bname from businesses where id = p_business;
  select count(*) into refs from customers where business_id = p_business and data->>'referredBy' = c->>'id' and data ? 'refDone';
  return jsonb_build_object(
    'biz', bname, 'name', split_part(coalesce(c->>'name', ''), ' ', 1),
    'logo', case when coalesce(s->'brand'->>'logo', '') ~ '^https://' then s->'brand'->>'logo' end,
    'mkt', (c ? 'mkt') and not (c ? 'mktOff'),
    'kvkk', jsonb_build_object('owner', coalesce(s->'kvkk'->>'owner', ''), 'address', coalesce(s->'kvkk'->>'address', ''), 'contact', coalesce(s->'kvkk'->>'contact', '')),
    'stamps', coalesce((c->>'stamps')::numeric, 0)::int, 'need', coalesce((s->'loyalty'->>'need')::int, 9),
    'rewards', coalesce((c->>'rewards')::numeric, 0)::int, 'visits', coalesce((c->>'visits')::numeric, 0)::int,
    'cats', coalesce(s->'loyalty'->'cats', '[]'::jsonb), 'refs', refs,
    'ref', case when coalesce((s->'loyalty'->'ref'->>'enabled')::boolean, false) then c->>'ref' end,
    'inviter', coalesce((s->'loyalty'->'ref'->>'inviter')::int, 2), 'invitee', coalesce((s->'loyalty'->'ref'->>'invitee')::int, 1));
end $$;
revoke all on function public.loyalty_card(uuid, text) from public;
grant execute on function public.loyalty_card(uuid, text) to anon, authenticated;

-- =====================================================================
-- Fotoğraflar (ürün fotoğrafı, logo, kapak)
-- Herkese açık okunur (QR menüde görünsün diye); yalnızca işletme üyeleri
-- kendi işletme klasörüne (<business_id>/...) yükler, değiştirir, siler.
-- =====================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', true, 1048576, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create or replace function public.media_owner(p_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select case when split_part(p_name, '/', 1) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
              then public.is_member(split_part(p_name, '/', 1)::uuid) else false end
$$;
revoke all on function public.media_owner(text) from public;
grant execute on function public.media_owner(text) to authenticated;

drop policy if exists "media uye gorur" on storage.objects;
drop policy if exists "media uye ekler" on storage.objects;
drop policy if exists "media uye gunceller" on storage.objects;
drop policy if exists "media uye siler" on storage.objects;
create policy "media uye gorur"     on storage.objects for select to authenticated using (bucket_id = 'media' and public.media_owner(name));
create policy "media uye ekler"     on storage.objects for insert to authenticated with check (bucket_id = 'media' and public.media_owner(name));
create policy "media uye gunceller" on storage.objects for update to authenticated using (bucket_id = 'media' and public.media_owner(name)) with check (bucket_id = 'media' and public.media_owner(name));
create policy "media uye siler"     on storage.objects for delete to authenticated using (bucket_id = 'media' and public.media_owner(name));

-- =====================================================================
-- KVKK: müşteri kendi kart sayfasından kampanya iznini açar/kapatır, kartını siler.
-- Yalnızca kartın gizli anahtarını (kart bağlantısı) bilen kişi yapabilir.
-- =====================================================================
create or replace function public.loyalty_pref(p_business uuid, p_key text, p_mkt boolean)
returns boolean language plpgsql security definer set search_path = public as $$
declare now_ms bigint := (extract(epoch from now()) * 1000)::bigint;
begin
  if p_key is null or length(p_key) < 16 then return false; end if;
  update customers set
    data = case when p_mkt
      then (data - 'mktOff') || jsonb_build_object('mkt', jsonb_build_object('at', now_ms, 'ch', 'whatsapp', 'src', 'kart'))
      else data || jsonb_build_object('mktOff', now_ms) end,
    ts = now_ms
  where business_id = p_business and data->>'key' = p_key;
  return found;
end $$;

create or replace function public.loyalty_forget(p_business uuid, p_key text)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if p_key is null or length(p_key) < 16 then return false; end if;
  delete from customers where business_id = p_business and data->>'key' = p_key;
  return found;
end $$;

revoke all on function public.loyalty_pref(uuid, text, boolean) from public;
revoke all on function public.loyalty_forget(uuid, text) from public;
grant execute on function public.loyalty_pref(uuid, text, boolean) to anon, authenticated;
grant execute on function public.loyalty_forget(uuid, text) to anon, authenticated;

-- =====================================================================
-- Kafe sayfası (kafe.html): herkese açık tanıtım sayfası. Ayarlar'da açılmadıysa null döner.
-- =====================================================================
create or replace function public.public_page(p_business uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare s jsonb; pg jsonb; bname text;
begin
  select data into s from settings where business_id = p_business and id = 'main';
  pg := s->'page';
  if s is null or pg is null or coalesce((pg->>'on')::boolean, false) = false then return null; end if;
  select name into bname from businesses where id = p_business;
  return jsonb_build_object(
    'name', bname,
    'about', left(coalesce(pg->>'about', ''), 600),
    'address', left(coalesce(pg->>'address', ''), 200),
    'maps', case when coalesce(pg->>'maps', '') ~ '^https://' then pg->>'maps' end,
    'phone', left(regexp_replace(coalesce(pg->>'phone', ''), '[^0-9+]', '', 'g'), 16),
    'instagram', left(regexp_replace(coalesce(pg->>'instagram', ''), '[^A-Za-z0-9._]', '', 'g'), 40),
    'hours', case when jsonb_typeof(pg->'hours') = 'object' then pg->'hours' else '{}'::jsonb end,
    'logo', case when coalesce(s->'brand'->>'logo', '') ~ '^https://' then s->'brand'->>'logo' end,
    'cover', case when coalesce(s->'brand'->>'cover', '') ~ '^https://' then s->'brand'->>'cover' end,
    'happy', coalesce(s->'happy', '[]'::jsonb),
    'review', case when coalesce(s->'review'->>'url', '') ~ '^https://' then s->'review'->>'url' end,
    'menu', coalesce((s->'qr'->>'menu')::boolean, false),
    'loyalty', case when coalesce((s->'loyalty'->>'enabled')::boolean, false)
                    then jsonb_build_object('need', coalesce((s->'loyalty'->>'need')::int, 9), 'cats', coalesce(s->'loyalty'->'cats', '[]'::jsonb)) end,
    'picks', coalesce((select jsonb_agg(x) from (
        select jsonb_build_object('name', p.data->>'name', 'price', coalesce((p.data->>'price')::numeric, 0), 'img', p.data->>'img', 'cat', coalesce(nullif(p.data->>'cat', ''), 'Diğer')) x
        from products p
        where p.business_id = p_business and coalesce((p.data->>'qrHidden')::boolean, false) = false and coalesce(p.data->>'img', '') ~ '^https://'
        order by (p.data->>'sort')::numeric nulls last, p.data->>'name' limit 8) q), '[]'::jsonb));
end $$;
revoke all on function public.public_page(uuid) from public;
grant execute on function public.public_page(uuid) to anon, authenticated;
