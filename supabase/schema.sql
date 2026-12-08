-- FöyPlus veritabanı şeması (Supabase / PostgreSQL)
-- Supabase panelinde: SQL Editor → New query → bu dosyanın tamamını yapıştır → Run
--
-- Her koleksiyon bir tablo. Satır: id (metin), data (uygulamanın belgesi, jsonb),
-- ts (zaman damgası, ms; fiş, alım ve giderlerde dönem sorguları için).
-- Uygulama kodu belgeleri olduğu gibi okur/yazar; şema değişmeden yeni alan eklenebilir.

do $$
declare t text;
begin
  foreach t in array array['ingredients','products','tables','settings','orders','purchases','expenses'] loop
    execute format($f$
      create table if not exists public.%1$I (
        id         text primary key,
        data       jsonb not null,
        ts         bigint,
        updated_at timestamptz not null default now(),
        updated_by uuid default auth.uid()
      );
      create index if not exists %1$s_ts_idx on public.%1$I (ts);

      -- Satır düzeyinde güvenlik: yalnızca giriş yapmış kullanıcılar okur/yazar.
      -- Kayıt olma panelden kapatıldığı için giriş yapabilen herkes senin eklediğin kişidir.
      alter table public.%1$I enable row level security;
      drop policy if exists "uyeler okur" on public.%1$I;
      drop policy if exists "uyeler yazar" on public.%1$I;
      create policy "uyeler okur"  on public.%1$I for select to authenticated using (true);
      create policy "uyeler yazar" on public.%1$I for all    to authenticated using (true) with check (true);

      -- anon (giriş yapmamış) rolün hiçbir yetkisi olmasın
      revoke all on public.%1$I from anon;
      grant select, insert, update, delete on public.%1$I to authenticated;
    $f$, t);

    -- canlı senkron (telefon ↔ bilgisayar)
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- updated_at ve updated_by her yazmada güncellensin (kim, ne zaman değiştirdi)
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
