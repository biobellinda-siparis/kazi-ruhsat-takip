-- Güncelleme 2: AYBİS aktarma takibi + kullanıcı başvurusu ve onayı
-- Supabase > SQL Editor > New query içine yapıştırıp "Run" deyin. Bir kez çalıştırmanız yeterli (tekrar çalıştırmak zarar vermez).

-- AYBİS'e aktarma bilgileri
alter table public.ruhsatlar add column if not exists aybis_girildi boolean not null default false;
alter table public.ruhsatlar add column if not exists aybis_no text;
alter table public.ruhsatlar add column if not exists aybis_tarihi date;

-- Kullanıcı başvurusu: yeni kayıt olan herkes "bekliyor" durumunda başlar, İBB onaylayana kadar hiçbir veriyi göremez
alter table public.kullanicilar drop constraint if exists kullanicilar_rol_check;
alter table public.kullanicilar add constraint kullanicilar_rol_check check (rol in ('ibb','kurum','bekliyor','pasif'));
alter table public.kullanicilar add column if not exists ad_soyad text;
alter table public.kullanicilar add column if not exists telefon text;
alter table public.kullanicilar add column if not exists talep_kurum text;
alter table public.kullanicilar add column if not exists created_at timestamptz not null default now();

create or replace function public.yeni_kullanici() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.kullanicilar (id, email, rol, kurum_adi, ad_soyad, telefon, talep_kurum)
  values (new.id, new.email, 'bekliyor', null,
          left(new.raw_user_meta_data->>'ad_soyad', 120), left(new.raw_user_meta_data->>'telefon', 40), left(new.raw_user_meta_data->>'kurum', 160))
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists yeni_kullanici on auth.users;
create trigger yeni_kullanici after insert on auth.users for each row execute function public.yeni_kullanici();

-- Daha önce SQL ile eklenip kullanicilar tablosunda satırı olmayan hesaplar da listede görünsün
insert into public.kullanicilar (id, email, rol)
select u.id, u.email, 'bekliyor' from auth.users u
where not exists (select 1 from public.kullanicilar k where k.id = u.id);
