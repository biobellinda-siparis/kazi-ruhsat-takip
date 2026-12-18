-- Kazı Ruhsat Takip - Supabase kurulum betiği
-- Supabase > SQL Editor > New query içine yapıştırıp "Run" deyin. (Bir kez çalıştırmanız yeterli.)

create table if not exists public.ruhsatlar (
  id uuid primary key default gen_random_uuid(),
  ruhsat_no text,
  kurum_adi text,
  ruhsat_tipi text,
  basvuru_tarihi date,
  guzergah text,
  konum_link text,
  baslangic date,
  bitis date,
  durum text default 'Başvuru',
  transe_uzunlugu numeric,
  kalemler jsonb not null default '[]'::jsonb,
  toplamlar jsonb not null default '{}'::jsonb,
  yps_no text,
  birim_no text,
  kayit_tarihi date,
  talep_no text,
  kurum_birimi text,
  kurum_yetkili text,
  kurum_yetkili_unvan text,
  ilce text,
  mahalle text,
  cadde_sokak text,
  bina text,
  kazi_nedeni text,
  cizim jsonb,
  gorusler jsonb not null default '[]'::jsonb,
  bolge_sorumlusu text,
  harc_muaf boolean not null default false,
  form_notu text,
  proje_dosya text,
  nakit_odeme_tipi text,
  nakit_alindi boolean not null default false,
  teminat_odeme_tipi text,
  teminat_alindi boolean not null default false,
  notlar text,
  olusturan text,
  guncelleyen text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.poz_fiyatlari (
  id bigint generated always as identity primary key,
  sira int not null default 0,
  ad text not null,
  birim_fiyat numeric not null default 0,
  tur text not null check (tur in ('teminat','irat')),
  zayiat boolean not null default false,
  aktif boolean not null default true
);

create table if not exists public.ayarlar (
  id int primary key default 1 check (id = 1),
  deger jsonb not null
);

-- Kullanıcılar: rol = 'ibb' (Altyapı Koordinasyon personeli) veya 'kurum' (İSKİ, İGDAŞ, BEDAŞ vb.)
create table if not exists public.kullanicilar (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  rol text not null default 'kurum' check (rol in ('ibb','kurum')),
  kurum_adi text
);

-- Kurum kullanıcılarının AYBİS taahhüdü kabul kayıtları
create table if not exists public.taahhutler (
  id bigint generated always as identity primary key,
  kullanici_id uuid not null default auth.uid(),
  email text,
  kurum_adi text,
  metin text not null,
  kabul_zamani timestamptz not null default now()
);

create or replace function public.benim_rolum() returns text language sql stable security definer set search_path = public as
$$ select rol from public.kullanicilar where id = auth.uid() $$;
create or replace function public.benim_kurumum() returns text language sql stable security definer set search_path = public as
$$ select kurum_adi from public.kullanicilar where id = auth.uid() $$;

alter table public.ruhsatlar enable row level security;
alter table public.poz_fiyatlari enable row level security;
alter table public.ayarlar enable row level security;
alter table public.kullanicilar enable row level security;
alter table public.taahhutler enable row level security;

drop policy if exists "ekip_ruhsat" on public.ruhsatlar;
drop policy if exists "ibb_ruhsat" on public.ruhsatlar;
create policy "ibb_ruhsat" on public.ruhsatlar for all to authenticated
  using (public.benim_rolum() = 'ibb') with check (public.benim_rolum() = 'ibb');
-- Kurum: yalnızca kendi kurumunun ruhsatlarını görür; "Başvuru" durumundayken ekler/düzenler, silemez
drop policy if exists "kurum_ruhsat_oku" on public.ruhsatlar;
create policy "kurum_ruhsat_oku" on public.ruhsatlar for select to authenticated
  using (public.benim_rolum() = 'kurum' and kurum_adi = public.benim_kurumum());
drop policy if exists "kurum_ruhsat_ekle" on public.ruhsatlar;
create policy "kurum_ruhsat_ekle" on public.ruhsatlar for insert to authenticated
  with check (public.benim_rolum() = 'kurum' and kurum_adi = public.benim_kurumum() and durum = 'Başvuru');
drop policy if exists "kurum_ruhsat_guncelle" on public.ruhsatlar;
create policy "kurum_ruhsat_guncelle" on public.ruhsatlar for update to authenticated
  using (public.benim_rolum() = 'kurum' and kurum_adi = public.benim_kurumum() and durum = 'Başvuru')
  with check (public.benim_rolum() = 'kurum' and kurum_adi = public.benim_kurumum() and durum = 'Başvuru');

-- Kurum kullanıcıları ödeme ve onay alanlarını değiştiremez
create or replace function public.kurum_alan_koru() returns trigger language plpgsql as $$
begin
  if public.benim_rolum() = 'kurum' then
    if tg_op = 'INSERT' then
      new.nakit_alindi := false; new.teminat_alindi := false;
      new.nakit_odeme_tipi := null; new.teminat_odeme_tipi := null;
      new.ruhsat_no := null; new.yps_no := null; new.birim_no := null; new.bolge_sorumlusu := null;
    else
      new.nakit_alindi := old.nakit_alindi; new.teminat_alindi := old.teminat_alindi;
      new.nakit_odeme_tipi := old.nakit_odeme_tipi; new.teminat_odeme_tipi := old.teminat_odeme_tipi;
      new.ruhsat_no := old.ruhsat_no; new.yps_no := old.yps_no; new.birim_no := old.birim_no;
      new.bolge_sorumlusu := old.bolge_sorumlusu; new.gorusler := old.gorusler; new.form_notu := old.form_notu;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists kurum_alan_koru on public.ruhsatlar;
create trigger kurum_alan_koru before insert or update on public.ruhsatlar for each row execute function public.kurum_alan_koru();

drop policy if exists "ekip_poz" on public.poz_fiyatlari;
drop policy if exists "poz_oku" on public.poz_fiyatlari;
create policy "poz_oku" on public.poz_fiyatlari for select to authenticated using (true);
drop policy if exists "poz_yaz" on public.poz_fiyatlari;
create policy "poz_yaz" on public.poz_fiyatlari for all to authenticated using (public.benim_rolum() = 'ibb') with check (public.benim_rolum() = 'ibb');
drop policy if exists "ekip_ayar" on public.ayarlar;
drop policy if exists "ayar_oku" on public.ayarlar;
create policy "ayar_oku" on public.ayarlar for select to authenticated using (true);
drop policy if exists "ayar_yaz" on public.ayarlar;
create policy "ayar_yaz" on public.ayarlar for all to authenticated using (public.benim_rolum() = 'ibb') with check (public.benim_rolum() = 'ibb');

drop policy if exists "kullanici_oku" on public.kullanicilar;
create policy "kullanici_oku" on public.kullanicilar for select to authenticated using (id = auth.uid() or public.benim_rolum() = 'ibb');
drop policy if exists "kullanici_yonet" on public.kullanicilar;
create policy "kullanici_yonet" on public.kullanicilar for all to authenticated using (public.benim_rolum() = 'ibb') with check (public.benim_rolum() = 'ibb');

drop policy if exists "taahhut_ekle" on public.taahhutler;
create policy "taahhut_ekle" on public.taahhutler for insert to authenticated with check (kullanici_id = auth.uid());
drop policy if exists "taahhut_oku" on public.taahhutler;
create policy "taahhut_oku" on public.taahhutler for select to authenticated using (kullanici_id = auth.uid() or public.benim_rolum() = 'ibb');

-- Dosya/fotoğraf deposu (gizli). Klasör adı = ruhsat id
insert into storage.buckets (id, name, public) values ('ruhsat-dosyalari','ruhsat-dosyalari', false)
on conflict (id) do nothing;
create or replace function public.ruhsat_dosya_yetkisi(yol text) returns boolean language sql stable security definer set search_path = public as $$
  select public.benim_rolum() = 'ibb' or exists (
    select 1 from public.ruhsatlar r
    where r.id::text = split_part(yol, '/', 1) and public.benim_rolum() = 'kurum' and r.kurum_adi = public.benim_kurumum())
$$;
drop policy if exists "ekip_dosya_oku" on storage.objects;
create policy "ekip_dosya_oku" on storage.objects for select to authenticated using (bucket_id = 'ruhsat-dosyalari' and public.ruhsat_dosya_yetkisi(name));
drop policy if exists "ekip_dosya_yaz" on storage.objects;
create policy "ekip_dosya_yaz" on storage.objects for insert to authenticated with check (bucket_id = 'ruhsat-dosyalari' and public.ruhsat_dosya_yetkisi(name));
drop policy if exists "ekip_dosya_sil" on storage.objects;
create policy "ekip_dosya_sil" on storage.objects for delete to authenticated using (bucket_id = 'ruhsat-dosyalari' and public.benim_rolum() = 'ibb');

-- Erişim izinleri ("Grant API access to new tables automatically" kapalı olsa da çalışması için)
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.ruhsatlar, public.poz_fiyatlari, public.ayarlar, public.kullanicilar, public.taahhutler to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant execute on function public.benim_rolum(), public.benim_kurumum(), public.ruhsat_dosya_yetkisi(text) to authenticated;
revoke all on public.ruhsatlar, public.poz_fiyatlari, public.ayarlar, public.kullanicilar, public.taahhutler from anon;

-- Ruhsat numarası otomatik
create sequence if not exists public.ruhsat_no_seq start 1;
grant usage, select on sequence public.ruhsat_no_seq to authenticated;

-- Numarası olmayan eski kayıtlara kayıt sırasıyla numara ver
do $$
declare r record;
begin
  for r in select id from public.ruhsatlar where ruhsat_no is null or ruhsat_no = '' order by created_at loop
    update public.ruhsatlar set ruhsat_no = nextval('public.ruhsat_no_seq')::text where id = r.id;
  end loop;
end $$;

-- Elle girilmiş sayısal numaralar varsa sıradaki numara onların üstünden devam etsin
select setval('public.ruhsat_no_seq', greatest(
  coalesce((select max(ruhsat_no::bigint) from public.ruhsatlar where ruhsat_no ~ '^[0-9]+$'), 0),
  (select case when is_called then last_value else last_value - 1 end from public.ruhsat_no_seq), 0) + 1, false);

-- Yeni kayıtta numarayı veritabanı verir (aynı anda kaydedilse de çakışmaz); sonradan değiştirilemez
create or replace function public.ruhsat_no_ver() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.ruhsat_no := nextval('public.ruhsat_no_seq')::text;
  else
    new.ruhsat_no := old.ruhsat_no;
  end if;
  return new;
end $$;
drop trigger if exists ruhsat_no_ver on public.ruhsatlar;
-- "z_" öneki: kurum_alan_koru tetikleyicisinden sonra çalışsın
drop trigger if exists z_ruhsat_no_ver on public.ruhsatlar;
create trigger z_ruhsat_no_ver before insert or update on public.ruhsatlar for each row execute function public.ruhsat_no_ver();

-- 2026 ayarları ve poz fiyatları (RUHSAT HESAPLAMA 2026.xlsx)
insert into public.ayarlar (id, deger) values (1, '{"zayiat_orani":0.12,"harc_orani":0.002,"k1_ust":30,"k1":1324.7,"k2_ust":100,"k2":2644.35,"k3_baz":2107,"k3_birim":17.58,"koordinat":"EPSG:5254","ruhsat_sefi":"","mudur_yardimcisi":"","mudur":"","mudurluk":"ALTYAPI KOORDİNASYON ŞUBE MÜDÜRLÜĞÜ","kurum_basligi":"BÜYÜKŞEHİR BELEDİYE BAŞKANLIĞINA"}')
on conflict (id) do nothing;

insert into public.poz_fiyatlari (sira, ad, birim_fiyat, tur, zayiat)
select * from (values
  (1,'YFZ 01(ASFALT 7+5 CM BİNDER)',3347,'irat',true),
  (2,'YFZ 01(ASFALT 7+5 CM BİNDER) T',3347,'teminat',true),
  (3,'YFZ 02(Asfalt altı beton)',875,'teminat',false),
  (4,'YFZ 03(Kilit Taşı)',1701,'teminat',true),
  (5,'YFZ 04 (Stabilize Malzeme)',1989,'teminat',false),
  (6,'YFZ 05 (Tuvanen Kum)',813,'teminat',false),
  (7,'YFZ 06 (Stabilize Serilmesi)',1358,'teminat',false),
  (8,'YFZ 07(Tretuar Beton)',1522,'teminat',false),
  (9,'YFZ 07(Tretuar Beton) İRAT',1522,'irat',true),
  (10,'YFZ 09(Parke Altı Beton)',875,'teminat',false),
  (11,'YFZ 11(Granit Kaplama)',5059,'teminat',true),
  (12,'YFZ 11(Granit Kaplama) İRAT',5059,'irat',true),
  (13,'YFZ 13(KüpTaş Kaplama)',3211,'teminat',true),
  (14,'YFZ 13(KüpTaş Kaplama) İRAT',3211,'irat',true),
  (15,'YFZ 14(Andezit Kaplama)',4396,'teminat',true),
  (16,'YFZ 14(Andezit Kaplama) İRAT',4396,'irat',true),
  (17,'YFZ 20(Yağmur suyu Oluğu)',1084,'teminat',true),
  (18,'YFZ 21(Bordür Beton)',991,'teminat',true),
  (19,'YFZ 25(Hazır Çim Kaplama)',633,'teminat',false),
  (20,'YFZ 26(Yol Çizgisi 1,5mm)',454,'teminat',false),
  (21,'YFZ 26(Yol Çizgisi 1,5mm) İRAT',454,'irat',false),
  (22,'YFZ 27(Yaya Geçiti 2mm)',1546,'teminat',true),
  (23,'YFZ 34(Yol Geçişi Asfalt)',3347,'irat',true),
  (24,'YFZ 34(Yol Geçişi Asfalt) T',3347,'teminat',true),
  (25,'YFZ 36(Asfalt Kaplama)',2132,'irat',true),
  (26,'YFZ 36(Asfalt Kaplama) T',2132,'teminat',true),
  (27,'YFZ 37(Kırmataş)',1358,'teminat',false),
  (28,'YFZ 39(Minarel Taşlı Kaplama)',2965,'teminat',true),
  (29,'YFZ 33 Yatay Delgi',4705,'teminat',false)
) v(sira, ad, birim_fiyat, tur, zayiat)
where not exists (select 1 from public.poz_fiyatlari);

-- AYBİS takibi ve kullanıcı başvurusu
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

-- KULLANICI EKLEME
-- Kullanıcılar giriş ekranındaki "Hesap başvurusu" ile kendileri kayıt olur; İBB personeli uygulamadaki
-- "Kullanıcılar" ekranından kurumunu seçip onaylar. Yalnızca İLK İBB kullanıcısını buradan yetkilendirin:
-- update public.kullanicilar set rol = 'ibb' where email = 'personel@ornek.gov.tr';
