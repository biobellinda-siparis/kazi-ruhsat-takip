# Kazı Ruhsat Takip – Kurulum

AYBİS erişilemediğinde kullanılmak üzere hazırlanmış, telefondan ve bilgisayardan açılan ruhsat takip uygulaması.

## Neler var

- **Giriş:** Girişte "Kurum" veya "İBB personeli" seçilir. Kurum kullanıcıları her girişte AYBİS kullanım taahhüdünü kabul eder; kabul kayıtları `taahhutler` tablosunda saklanır.
- **Kurum kullanıcısı:** Yalnızca kendi kurumunun ruhsatlarını görür, "Başvuru" durumundaki ruhsatı ekleyip düzenleyebilir. Ödeme, ruhsat no, görüş gibi alanları değiştiremez (veritabanı da engeller).
- **İBB personeli:** Tüm ruhsatlar, durum, ödeme (nakit/teminat, ödeme tipi, alındı), kurum görüşleri, poz fiyatları ve ayarlar.
- **Hesap:** `RUHSAT HESAPLAMA 2026.xlsx` "HESAPLAMA" sayfasının aynısı (YFZ seç, boy ve en gir → metraj, teminat, irat, %12 zayiat, %0,2 harç, kademeli kontrollük). Harçtan muaf kutusu var.
- **Ödeme:** Nakit kısım (kontrollük + irat + harç + zayiat) ve teminat ayrı ayrı; ödeme tipi (Toplu Nakit, Kredi Nakit, Teminat Nakit, Toplu Teminat) ve "Alındı" kutusu. Listede "Ödemesi alınmamış" filtresi.
- **Harita:** OpenStreetMap ve uydu görüntüsü üzerinde güzergah çizimi (uzunluk tranşe uzunluğuna yazılır). Yüklenen DXF dosyaları haritada gösterilir (varsayılan ITRF96 3° TM30; Ayarlar'dan değiştirilebilir).
- **Dosyalar:** Fotoğraf (telefonda kamera açılır), DWG, DXF, PDF vb. Bir görsel "Forma koy" ile ruhsat formundaki proje alanına basılır.
- **Ruhsat formu çıktısı:** Örnek ruhsat belgesi düzeninde 2 sayfa (A4 yatay): ruhsat formu ve taahhütname + mutabakat formu. Islak imza için yazdırılır.
- **Excel'e aktar:** Ruhsatlar ve YFZ kalemleri iki sayfa halinde.

## 1. Supabase (veritabanı, giriş, dosya deposu) – ücretsiz

1. https://supabase.com adresinde hesap açın, **New project** deyin (bölge olarak Frankfurt önerilir).
2. Soldaki **SQL Editor** > **New query** sayfasına `supabase-kurulum.sql` dosyasının tamamını yapıştırıp **Run** deyin.
3. **Authentication > Sign In / Providers** sayfasında **Allow new users to sign up** seçeneğini kapatın (kullanıcıları yalnızca siz eklersiniz).
4. **Project Settings > API** (Data API) sayfasından **Project URL** ve **anon public** anahtarını kopyalayıp `config.js` içine yazın. (anon anahtarı gizli değildir, sayfada görünmesi normaldir; veriyi giriş ve yetki kuralları korur.)

## 2. Kullanıcı ekleme

1. **Authentication > Users > Add user > Create new user**: e-posta ve şifre girin, **Auto Confirm User** işaretli olsun.
2. **SQL Editor**'da kullanıcının rolünü tanımlayın:

```sql
-- İBB personeli
insert into public.kullanicilar (id, email, rol, kurum_adi)
select id, email, 'ibb', null from auth.users where email = 'personel@ornek.gov.tr';

-- Kurum kullanıcısı (kurum adı, ruhsattaki "Talep sahibi" ile birebir aynı olmalı)
insert into public.kullanicilar (id, email, rol, kurum_adi)
select id, email, 'kurum', 'İSKİ GENEL MÜDÜRLÜĞÜ' from auth.users where email = 'tekniker@iski.gov.tr';
```

Rolü tanımlanmamış hesap giriş yapamaz.

## 3. GitHub Pages ile yayınlama

1. Depo **Settings > Pages** sayfasında **Source: Deploy from a branch**, **Branch: main / (root)** seçip kaydedin.
2. Birkaç dakika sonra adres `https://<kullanıcı-adı>.github.io/<depo-adı>/` olur. Bu adres telefondan da açılır; ana ekrana eklenebilir.

Not: Ücretsiz GitHub hesabında Pages yalnızca **herkese açık (public)** depolarda çalışır. Depoda gizli bilgi yoktur; veriler Supabase'de, giriş arkasındadır.

## Deneme modu

`config.js` boşken uygulama deneme modunda açılır: herhangi bir e-posta/şifre ile girilir, veriler yalnızca o tarayıcıda saklanır. Gerçek kullanım için Supabase bilgilerini girin.

## Yeni yıl fiyatları

İBB personeli **Poz fiyatları** ekranından birim fiyatları, zayiat ve harç oranlarını, kontrollük kademelerini ve formda yazacak isimleri (ruhsat şefi, müdür yardımcısı, müdür) günceller. Önceden kaydedilen ruhsatlar kaydedildiği andaki fiyatla kalır.
