/* Kazı Ruhsat Takip - uygulama */
(function () {
  "use strict";
  const H = window.RuhsatHesap;
  const CFG = window.APP_CONFIG || {};
  const DURUMLAR = ["Başvuru", "Onaylandı", "Kazı sürüyor", "Tamamlandı", "İptal"];
  const ODEME_TIPLERI = ["Toplu Nakit", "Kredi Nakit", "Teminat Nakit", "Toplu Teminat"];
  const ALAN_TEXT = ["ruhsat_no", "yps_no", "birim_no", "talep_no", "kurum_adi", "kurum_birimi", "kurum_yetkili", "kurum_yetkili_unvan", "ruhsat_tipi", "durum", "ilce", "mahalle", "cadde_sokak", "bina", "kazi_nedeni", "guzergah", "bolge_sorumlusu", "form_notu", "notlar", "nakit_odeme_tipi", "teminat_odeme_tipi", "aybis_no"];
  const ALAN_TARIH = ["kayit_tarihi", "basvuru_tarihi", "baslangic", "bitis", "aybis_tarihi"];
  const TAAHHUT_METNI = "Bu uygulamayı yalnızca AYBİS sistemine erişim sağlanamadığı için kullandığımı; bu uygulama üzerinden yaptığım ruhsat başvurusunu AYBİS'e erişim sağlandığında AYBİS'e de gireceğimi; aksi halde bu uygulamaya girilen bilgilerin geçersiz sayılacağını ve kazı yapılan alanda ruhsatsız çalışma nedeniyle cezai işlem uygulanacağını okudum, anladım ve kabul ediyorum.";
  const TIPLER = ["Normal", "Acil", "Abone bağlantısı", "Yatay delgi"];
  const BUCKET = "ruhsat-dosyalari";
  const AYAR_ETIKET = {
    zayiat_orani: "Malzeme zayiat oranı", harc_orani: "Harç oranı",
    k1_ust: "Kontrollük 1. kademe üst sınır (m)", k1: "Kontrollük 1. kademe (TL)",
    k2_ust: "Kontrollük 2. kademe üst sınır (m)", k2: "Kontrollük 2. kademe (TL)",
    k3_baz: "Kontrollük 100 m üstü baz (TL)", k3_birim: "Kontrollük 100 m üstü metre başı (TL)"
  };

  const AYAR_METIN = {
    kurum_basligi: "Form başlığı (kime)", mudurluk: "Müdürlük adı",
    ruhsat_sefi: "Ruhsat şefi (ad soyad)", mudur_yardimcisi: "Müdür yardımcısı (ad soyad)", mudur: "Müdür (ad soyad)"
  };
  const KOORDINATLAR = {
    "EPSG:5254": ["ITRF96 / 3° TM30 (İstanbul geneli)", "+proj=tmerc +lat_0=0 +lon_0=30 +k=1 +x_0=500000 +y_0=0 +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs"],
    "EPSG:5253": ["ITRF96 / 3° TM27", "+proj=tmerc +lat_0=0 +lon_0=27 +k=1 +x_0=500000 +y_0=0 +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs"],
    "EPSG:5255": ["ITRF96 / 3° TM33", "+proj=tmerc +lat_0=0 +lon_0=33 +k=1 +x_0=500000 +y_0=0 +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs"],
    "EPSG:2320": ["ED50 / 3° TM30", "+proj=tmerc +lat_0=0 +lon_0=30 +k=1 +x_0=500000 +y_0=0 +ellps=intl +towgs84=-87,-98,-121,0,0,0,0 +units=m +no_defs"],
    "EPSG:4326": ["WGS84 enlem/boylam (derece)", "+proj=longlat +datum=WGS84 +no_defs"]
  };

  // ---------- yardımcılar ----------
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const tl = (x) => (Number(x) || 0).toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const sayi = (x) => (Number(x) || 0).toLocaleString("tr-TR", { maximumFractionDigits: 2 });
  const tarih = (d) => (d ? new Date(d + "T00:00:00").toLocaleDateString("tr-TR") : "");
  const bugun = () => new Date().toISOString().slice(0, 10);
  const guvenliLink = (u) => (/^https:\/\//i.test(u || "") ? u : "");
  function bildir(m, hata) {
    const b = $("#bildirim"); b.textContent = m; b.className = "bildirim" + (hata ? " hata" : ""); b.hidden = false;
    clearTimeout(bildir.t); bildir.t = setTimeout(() => (b.hidden = true), 3500);
  }
  function sablon(id) { const e = $("#ekran"); e.innerHTML = ""; e.appendChild($("#" + id).content.cloneNode(true)); return e; }
  const dosyaAdi = (ad) => Date.now() + "_" + ad.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ı/g, "i").replace(/[^A-Za-z0-9._-]+/g, "_");

  // ---------- veri katmanı: Supabase veya deneme (localStorage) ----------
  function supabaseArka() {
    const sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY);
    const kontrol = ({ data, error }) => { if (error) throw error; return data; };
    return {
      demo: false,
      async oturum() { const { data } = await sb.auth.getSession(); return data.session ? data.session.user.email : null; },
      async giris(e, s) { const { error } = await sb.auth.signInWithPassword({ email: e, password: s }); if (error) throw error; },
      async cikis() { await sb.auth.signOut(); },
      async profil() {
        const { data: u } = await sb.auth.getUser();
        if (!u || !u.user) return null;
        return kontrol(await sb.from("kullanicilar").select("rol, kurum_adi").eq("id", u.user.id).maybeSingle());
      },
      async taahhutKaydet(email, kurum) { kontrol(await sb.from("taahhutler").insert({ email, kurum_adi: kurum, metin: TAAHHUT_METNI })); },
      async kayitOl(email, sifre, meta) {
        const { data, error } = await sb.auth.signUp({ email, password: sifre, options: { data: meta } });
        if (error) throw error;
        if (data.session) await sb.auth.signOut();
        return { onayGerekli: !data.session };
      },
      async kullanicilar() { return kontrol(await sb.from("kullanicilar").select("*").order("created_at", { ascending: false })); },
      async kullaniciGuncelle(id, k) { kontrol(await sb.from("kullanicilar").update(k).eq("id", id)); },
      async ruhsatlar() { return kontrol(await sb.from("ruhsatlar").select("*").order("created_at", { ascending: false })); },
      async ruhsat(id) { return kontrol(await sb.from("ruhsatlar").select("*").eq("id", id).single()); },
      async ruhsatKaydet(r) {
        if (r.id) { const id = r.id; const k = Object.assign({}, r); delete k.id; return kontrol(await sb.from("ruhsatlar").update(k).eq("id", id).select().single()); }
        return kontrol(await sb.from("ruhsatlar").insert(r).select().single());
      },
      async ruhsatSil(id) {
        const d = await this.dosyalar(id);
        if (d.length) await sb.storage.from(BUCKET).remove(d.map((x) => id + "/" + x.ad));
        kontrol(await sb.from("ruhsatlar").delete().eq("id", id));
      },
      async pozlar() { return kontrol(await sb.from("poz_fiyatlari").select("*").order("sira")); },
      async pozlarKaydet(list) {
        for (const p of list) {
          const k = { sira: p.sira, ad: p.ad, birim_fiyat: p.birim_fiyat, tur: p.tur, zayiat: p.zayiat, aktif: p.aktif };
          if (p.id) kontrol(await sb.from("poz_fiyatlari").update(k).eq("id", p.id));
          else kontrol(await sb.from("poz_fiyatlari").insert(k));
        }
      },
      async ayarlar() { const d = kontrol(await sb.from("ayarlar").select("deger").eq("id", 1).maybeSingle()); return d ? d.deger : {}; },
      async ayarKaydet(a) { kontrol(await sb.from("ayarlar").upsert({ id: 1, deger: a })); },
      async dosyalar(id) {
        const d = kontrol(await sb.storage.from(BUCKET).list(id, { limit: 500, sortBy: { column: "created_at", order: "desc" } }));
        return d.filter((x) => x.name && x.id).map((x) => ({ ad: x.name, boyut: x.metadata ? x.metadata.size : 0, tip: x.metadata ? x.metadata.mimetype : "" }));
      },
      async dosyaYukle(id, file) { const ad = dosyaAdi(file.name); kontrol(await sb.storage.from(BUCKET).upload(id + "/" + ad, file, { contentType: file.type || "application/octet-stream" })); return ad; },
      async dosyaUrl(id, ad) { const d = kontrol(await sb.storage.from(BUCKET).createSignedUrl(id + "/" + ad, 3600)); return d.signedUrl; },
      async dosyaSil(id, ad) { kontrol(await sb.storage.from(BUCKET).remove([id + "/" + ad])); }
    };
  }

  function demoArka() {
    const oku = (k, v) => { try { return JSON.parse(localStorage.getItem("kr_" + k)) ?? v; } catch (e) { return v; } };
    const yaz = (k, v) => localStorage.setItem("kr_" + k, JSON.stringify(v));
    const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random());
    return {
      demo: true,
      async oturum() { return oku("oturum", null); },
      async giris(e, s, tur) { yaz("oturum", e); yaz("profil", { rol: tur || "ibb", kurum_adi: tur === "kurum" ? "DENEME KURUMU" : null }); },
      async cikis() { localStorage.removeItem("kr_oturum"); },
      async profil() { return oku("profil", { rol: "ibb", kurum_adi: null }); },
      async kayitOl(email, sifre, meta) { const l = oku("kullanicilar", []); l.unshift(Object.assign({ id: uuid(), email, rol: "bekliyor", talep_kurum: meta.kurum, created_at: new Date().toISOString() }, meta)); yaz("kullanicilar", l); return { onayGerekli: false }; },
      async kullanicilar() { return oku("kullanicilar", []); },
      async kullaniciGuncelle(id, k) { yaz("kullanicilar", oku("kullanicilar", []).map((u) => (u.id === id ? Object.assign({}, u, k) : u))); },
      async taahhutKaydet(email, kurum) { const l = oku("taahhutler", []); l.push({ email, kurum, metin: TAAHHUT_METNI, zaman: new Date().toISOString() }); yaz("taahhutler", l); },
      async ruhsatlar() { return oku("ruhsatlar", []).sort((a, b) => (b.created_at > a.created_at ? 1 : -1)); },
      async ruhsat(id) { return oku("ruhsatlar", []).find((r) => r.id === id); },
      async ruhsatKaydet(r) {
        const l = oku("ruhsatlar", []);
        if (r.id) { const i = l.findIndex((x) => x.id === r.id); l[i] = Object.assign({}, l[i], r, { ruhsat_no: l[i].ruhsat_no }); yaz("ruhsatlar", l); return l[i]; }
        const no = l.reduce((m, x) => Math.max(m, parseInt(x.ruhsat_no, 10) || 0), 0) + 1;
        const y = Object.assign({ id: uuid(), created_at: new Date().toISOString() }, r, { ruhsat_no: String(no) }); l.push(y); yaz("ruhsatlar", l); return y;
      },
      async ruhsatSil(id) { yaz("ruhsatlar", oku("ruhsatlar", []).filter((r) => r.id !== id)); localStorage.removeItem("kr_dosya_" + id); },
      async pozlar() { return oku("pozlar", null) || H.VARSAYILAN_POZLAR.map((p, i) => Object.assign({ id: i + 1 }, p)); },
      async pozlarKaydet(list) { let m = 0; list.forEach((p) => (m = Math.max(m, p.id || 0))); yaz("pozlar", list.map((p) => (p.id ? p : Object.assign({}, p, { id: ++m })))); },
      async ayarlar() { return oku("ayarlar", {}); },
      async ayarKaydet(a) { yaz("ayarlar", a); },
      async dosyalar(id) { return oku("dosya_" + id, []).map((d) => ({ ad: d.ad, boyut: d.boyut, tip: d.tip })); },
      async dosyaYukle(id, file) {
        const url = await new Promise((ok, red) => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.onerror = red; fr.readAsDataURL(file); });
        const ad = dosyaAdi(file.name);
        const l = oku("dosya_" + id, []); l.unshift({ ad, boyut: file.size, tip: file.type, url });
        try { yaz("dosya_" + id, l); return ad; } catch (e) { throw new Error("Deneme modunda tarayıcı hafızası doldu. Büyük dosyalar Supabase kurulumundan sonra yüklenebilir."); }
      },
      async dosyaUrl(id, ad) { const d = oku("dosya_" + id, []).find((x) => x.ad === ad); return d ? d.url : ""; },
      async dosyaSil(id, ad) { yaz("dosya_" + id, oku("dosya_" + id, []).filter((x) => x.ad !== ad)); }
    };
  }

  const db = CFG.SUPABASE_URL && CFG.SUPABASE_ANON_KEY && window.supabase ? supabaseArka() : demoArka();
  let BEKLEYEN_DOSYALAR = [];
  let KULLANICI = null, PROFIL = null, POZLAR = [], AYAR = {};
  const kurumMu = () => PROFIL && PROFIL.rol === "kurum";

  const hesapAyar = (muaf) => (muaf ? Object.assign({}, AYAR, { harc_orani: 0 }) : AYAR);

  async function veriYukle() {
    POZLAR = await db.pozlar();
    AYAR = Object.assign({}, H.VARSAYILAN_AYAR, { koordinat: "EPSG:5254", mudurluk: "ALTYAPI KOORDİNASYON ŞUBE MÜDÜRLÜĞÜ", kurum_basligi: "BÜYÜKŞEHİR BELEDİYE BAŞKANLIĞINA" }, await db.ayarlar());
  }

  // ---------- giriş ----------
  function girisEkrani() {
    $("#menu").hidden = true;
    sablon("t-giris");
    $("#girisForm").onsubmit = async (e) => {
      e.preventDefault();
      const f = e.target; $("#girisHata").textContent = "";
      const tur = f.tur.value;
      try { await db.giris(f.email.value.trim(), f.sifre.value, tur); }
      catch (err) { $("#girisHata").textContent = "Giriş yapılamadı: e-posta veya şifre hatalı."; return; }
      let pr = null;
      try { pr = await db.profil(); } catch (err) { /* aşağıda ele alınır */ }
      if (!pr || pr.rol === "bekliyor") { await db.cikis(); $("#girisHata").textContent = "Hesabınız henüz onaylanmadı. Onaylanınca giriş yapabilirsiniz."; return; }
      if (pr.rol === "pasif") { await db.cikis(); $("#girisHata").textContent = "Hesabınız devre dışı bırakılmış. Altyapı Koordinasyon ile iletişime geçin."; return; }
      if (pr.rol !== tur) { await db.cikis(); $("#girisHata").textContent = pr.rol === "kurum" ? "Bu hesap bir kurum hesabıdır. 'Kurum' seçerek giriş yapın." : "Bu hesap İBB personel hesabıdır. 'İBB personeli' seçerek giriş yapın."; return; }
      sessionStorage.removeItem("kr_taahhut");
      await basla();
    };
  }

  // ---------- hesap başvurusu ----------
  function kayitEkrani() {
    $("#menu").hidden = true;
    sablon("t-kayit");
    $("#kayitForm").onsubmit = async (e) => {
      e.preventDefault();
      const f = e.target, h = $("#kayitHata"); h.textContent = "";
      if (f.sifre.value !== f.sifre2.value) { h.textContent = "Şifreler aynı değil."; return; }
      const btn = $("button", f); btn.disabled = true;
      try {
        const s = await db.kayitOl(f.email.value.trim(), f.sifre.value, { ad_soyad: f.ad_soyad.value.trim(), kurum: f.kurum.value.trim(), telefon: f.telefon.value.trim() });
        const kart = $(".kart"); kart.innerHTML = "";
        const h2 = document.createElement("h2"); h2.textContent = "Başvurunuz alındı";
        const p1 = document.createElement("p");
        p1.textContent = (s.onayGerekli ? "E-posta adresinize gelen bağlantıya tıklayarak adresinizi doğrulayın. " : "") + "Hesabınız Altyapı Koordinasyon tarafından onaylanınca giriş yapabilirsiniz.";
        const a = document.createElement("a"); a.href = "#/"; a.textContent = "← Girişe dön";
        kart.append(h2, p1, a);
      } catch (err) {
        h.textContent = /registered|exists/i.test(err.message) ? "Bu e-posta ile zaten bir hesap var." : /signups not allowed|disabled/i.test(err.message) ? "Hesap başvurusu şu an kapalı. Altyapı Koordinasyon ile iletişime geçin." : "Başvuru yapılamadı: " + err.message;
        btn.disabled = false;
      }
    };
  }

  // ---------- kurum taahhüdü ----------
  function taahhutEkrani() {
    $("#menu").hidden = true;
    sablon("t-taahhut");
    $("#taahhutKurum").textContent = (PROFIL.kurum_adi || "") + " · " + KULLANICI;
    $("#taahhutMetin").textContent = TAAHHUT_METNI;
    $("#taahhutKabul").onchange = (e) => ($("#taahhutDevam").disabled = !e.target.checked);
    $("#taahhutVazgec").onclick = async () => { await db.cikis(); KULLANICI = null; girisEkrani(); };
    $("#taahhutDevam").onclick = async () => {
      $("#taahhutDevam").disabled = true;
      try { await db.taahhutKaydet(KULLANICI, PROFIL.kurum_adi); }
      catch (e) { bildir("Taahhüt kaydedilemedi: " + e.message, true); $("#taahhutDevam").disabled = false; return; }
      sessionStorage.setItem("kr_taahhut", KULLANICI);
      basla();
    };
  }

  // ---------- liste ----------
  const aybisBekliyor = (r) => !r.aybis_girildi && r.durum !== "İptal";
  function sureKalan(r) {
    if (!r.bitis || r.durum === "Tamamlandı" || r.durum === "İptal") return null;
    return Math.round((new Date(r.bitis) - new Date(bugun())) / 86400000);
  }
  function sureDurumu(r) {
    if (!r.bitis || r.durum === "Tamamlandı" || r.durum === "İptal") return "";
    const fark = Math.round((new Date(r.bitis) - new Date(bugun())) / 86400000);
    if (fark < 0) return '<span class="etiket kirmizi">Süresi geçti</span>';
    if (fark <= 3) return '<span class="etiket turuncu">' + fark + " gün kaldı</span>";
    return "";
  }

  // Nakit kısım = kontrollük + irat + harç + zayiat; teminat ayrı
  const nakitTutar = (t) => (Number(t.kontrolluk) || 0) + (Number(t.irat) || 0) + (Number(t.harc) || 0) + (Number(t.zayiat) || 0);
  function odemeEksik(r) {
    const t = r.toplamlar || {};
    return (nakitTutar(t) > 0 && !r.nakit_alindi) || ((Number(t.teminat) || 0) > 0 && !r.teminat_alindi);
  }
  function odemeEtiket(r) {
    const t = r.toplamlar || {}, e = [];
    if (nakitTutar(t) > 0) e.push(r.nakit_alindi ? '<span class="etiket yesil">Nakit alındı</span>' : '<span class="etiket kirmizi">Nakit alınmadı</span>');
    if ((Number(t.teminat) || 0) > 0) e.push(r.teminat_alindi ? '<span class="etiket yesil">Teminat alındı</span>' : '<span class="etiket kirmizi">Teminat alınmadı</span>');
    return e.join(" ");
  }

  async function listeEkrani() {
    sablon("t-liste");
    const sel = $("#durumFiltre");
    DURUMLAR.forEach((d) => sel.add(new Option(d, d)));
    sel.add(new Option("Ödemesi alınmamış", "_odenmedi"));
    sel.add(new Option("AYBİS'e girilmemiş", "_aybis"));
    sel.add(new Option("Süresi geçen / 3 gün kalan", "_sure"));
    sel.add(new Option("Devam eden kazılar", "_aktif"));
    $("#yeni").onclick = () => git("#/ruhsat/yeni");
    let hepsi = [];
    try { hepsi = await db.ruhsatlar(); } catch (e) { bildir("Kayıtlar yüklenemedi: " + e.message, true); }
    datalistDoldur(hepsi);
    $("#excel").onclick = () => excelAktar(hepsi);
    const ciz = () => {
      const q = $("#ara").value.toLocaleLowerCase("tr-TR"), d = sel.value;
      const l = hepsi.filter((r) => (!d || r.durum === d || (d === "_odenmedi" && odemeEksik(r)) || (d === "_aybis" && aybisBekliyor(r)) ||
          (d === "_sure" && sureKalan(r) !== null && sureKalan(r) <= 3) || (d === "_aktif" && r.durum === "Kazı sürüyor")) &&
        (!q || [r.ruhsat_no, r.kurum_adi, r.guzergah, r.ruhsat_tipi, r.ilce, r.mahalle, r.cadde_sokak, r.aybis_no].join(" ").toLocaleLowerCase("tr-TR").includes(q)));
      const top = l.reduce((s, r) => s + (Number((r.toplamlar || {}).toplam) || 0), 0);
      $("#ozet").textContent = l.length + " ruhsat · Toplam tutar: " + tl(top) + " TL";
      $("#liste").innerHTML = l.length ? l.map((r) => `
        <a class="kayit" href="#/ruhsat/${esc(r.id)}">
          <div class="k-ust"><b>${esc(r.ruhsat_no || "(no yok)")}</b> <span class="etiket">${esc(r.durum || "")}</span> ${sureDurumu(r)} ${odemeEtiket(r)} ${aybisBekliyor(r) ? '<span class="etiket kirmizi">AYBİS bekliyor</span>' : r.aybis_girildi ? '<span class="etiket yesil">AYBİS ✓</span>' : ""}</div>
          <div>${esc(r.kurum_adi || "")}${r.ruhsat_tipi ? " · " + esc(r.ruhsat_tipi) : ""}</div>
          <div class="kucuk">${esc([r.ilce, r.mahalle, r.cadde_sokak].filter(Boolean).join(" / "))}${r.guzergah ? " · " + esc(r.guzergah.slice(0, 100)) : ""}</div>
          <div class="kucuk">${r.baslangic ? "Kazı: " + tarih(r.baslangic) + " - " + tarih(r.bitis) + " · " : ""}Metraj: ${sayi((r.toplamlar || {}).metraj)} m² · Toplam: ${tl((r.toplamlar || {}).toplam)} TL</div>
        </a>`).join("") : '<p class="bos">Kayıt yok.</p>';
    };
    // özet panosu
    const say = (fn) => hepsi.filter(fn).length;
    const tutar = (fn) => hepsi.filter(fn).reduce((t, r) => t + (Number((r.toplamlar || {}).toplam) || 0), 0);
    const ay = bugun().slice(0, 7);
    const kartlar = [
      ["Devam eden kazı", say((r) => r.durum === "Kazı sürüyor"), "_aktif", ""],
      ["Süresi geçen / 3 gün kalan", say((r) => sureKalan(r) !== null && sureKalan(r) <= 3), "_sure", "kirmizi"],
      ["Ödemesi alınmamış", say(odemeEksik), "_odenmedi", "turuncu"],
      ["AYBİS'e girilmemiş", say(aybisBekliyor), "_aybis", "kirmizi"],
      ["Bu ay başvuru", say((r) => (r.basvuru_tarihi || "").startsWith(ay)), "", ""],
      ["Bu ay tutar (TL)", tl(tutar((r) => (r.basvuru_tarihi || "").startsWith(ay))), "", ""]
    ];
    const pano = $("#pano"); pano.innerHTML = "";
    kartlar.forEach(([ad, deger, filtre, renk]) => {
      const k = document.createElement(filtre ? "button" : "div"); k.type = "button";
      k.className = "pano-kart " + renk;
      const b = document.createElement("b"); b.textContent = deger; const sp = document.createElement("span"); sp.textContent = ad;
      k.append(b, sp);
      if (filtre) k.onclick = () => { sel.value = sel.value === filtre ? "" : filtre; ciz(); };
      pano.appendChild(k);
    });
    $("#ara").oninput = ciz; sel.onchange = ciz; ciz();
  }

  function datalistDoldur(l) {
    const kurumlar = [...new Set(l.map((r) => r.kurum_adi).filter(Boolean))].sort();
    const tipler = [...new Set(TIPLER.concat(l.map((r) => r.ruhsat_tipi).filter(Boolean)))];
    $("#kurumlar").innerHTML = kurumlar.map((k) => `<option value="${esc(k)}">`).join("");
    $("#tipler").innerHTML = tipler.map((k) => `<option value="${esc(k)}">`).join("");
  }

  // ---------- ruhsat formu ----------
  async function formEkrani(id) {
    sablon("t-form");
    const f = $("#ruhsatForm");
    DURUMLAR.forEach((d) => f.durum.add(new Option(d, d)));
    [f.nakit_odeme_tipi, f.teminat_odeme_tipi].forEach((s) => { s.add(new Option("Seçin...", "")); ODEME_TIPLERI.forEach((o) => s.add(new Option(o, o))); });
    $("#geri").onclick = () => git("#/");
    let r = { durum: "Başvuru", basvuru_tarihi: bugun(), kalemler: [] };
    if (id !== "yeni") {
      try { r = await db.ruhsat(id); } catch (e) { r = null; }
      if (!r) { bildir("Ruhsat bulunamadı", true); return git("#/"); }
    }
    let digerRuhsatlar = [];
    try { digerRuhsatlar = await db.ruhsatlar(); datalistDoldur(digerRuhsatlar); } catch (e) { /* önemli değil */ }
    $("#formBaslik").textContent = r.id ? "Ruhsat " + (r.ruhsat_no || "") : "Yeni ruhsat";
    ALAN_TEXT.concat(ALAN_TARIH, ["transe_uzunlugu"])
      .forEach((k) => { if (f[k]) f[k].value = r[k] ?? ""; });
    f.nakit_alindi.checked = !!r.nakit_alindi; f.teminat_alindi.checked = !!r.teminat_alindi; f.harc_muaf.checked = !!r.harc_muaf; f.aybis_girildi.checked = !!r.aybis_girildi;
    f.ruhsat_no.readOnly = true; f.ruhsat_no.placeholder = "Kaydedince otomatik verilir";
    if (r.id) $("#kayitBilgi").textContent = "Oluşturan: " + (r.olusturan || "-") + " · Son güncelleyen: " + (r.guncelleyen || "-") + (r.updated_at ? " (" + new Date(r.updated_at).toLocaleString("tr-TR") + ")" : "");
    $("#sil").hidden = !r.id;
    if (kurumMu()) {
      f.kurum_adi.value = PROFIL.kurum_adi || ""; f.kurum_adi.readOnly = true;
      f.durum.disabled = true;
      if (r.id && r.durum !== "Başvuru") {
        $$("input, select, textarea, button", f).forEach((el) => { if (el.id !== "yazdir") el.disabled = true; });
        ["#cizBasla", "#cizTemizle", "#kalemEkle"].forEach((s) => { const b = $(s); if (b) b.disabled = true; });
        const not = document.createElement("p"); not.className = "salt-okunur-not";
        not.textContent = "Bu ruhsat '" + r.durum + "' durumunda. Değişiklik için Altyapı Koordinasyon ile iletişime geçin.";
        f.prepend(not);
      }
    }

    const tbody = $("#kalemler");
    const pozSecenek = (secili) => {
      const aktif = POZLAR.filter((p) => p.aktif !== false);
      let h = '<option value="">YFZ seçin...</option>' + aktif.map((p) => `<option value="${esc(p.ad)}"${p.ad === secili ? " selected" : ""}>${esc(p.ad)} (${sayi(p.birim_fiyat)} TL)</option>`).join("");
      if (secili && !aktif.some((p) => p.ad === secili)) h += `<option value="${esc(secili)}" selected>${esc(secili)}</option>`;
      return h;
    };
    const satirEkle = (k) => {
      const tr = document.createElement("tr");
      tr.innerHTML = `<td><select class="poz">${pozSecenek(k && k.poz_ad)}</select></td>
        <td><input class="boy" inputmode="decimal" value="${esc(k ? k.boy : "")}"></td>
        <td><input class="en" inputmode="decimal" value="${esc(k ? k.en : "")}"></td>
        <td class="metraj sag"></td><td class="tem sag"></td><td class="irat sag"></td><td class="zay sag"></td>
        <td><button type="button" class="kaldir" title="Satırı sil">✕</button></td>`;
      // Kayıtlı satırın, kaydedildiği andaki fiyat bilgisini koru
      if (k) tr.dataset.kayit = JSON.stringify({ poz_ad: k.poz_ad, birim_fiyat: k.birim_fiyat, tur: k.tur, zayiat: k.zayiat });
      $(".poz", tr).onchange = () => { delete tr.dataset.kayit; guncelle(); };
      $(".kaldir", tr).onclick = () => { tr.remove(); guncelle(); };
      tbody.appendChild(tr);
    };
    const kalemleriOku = () => $$("tr", tbody).map((tr) => {
      const ad = $(".poz", tr).value; if (!ad) return null;
      const eski = tr.dataset.kayit ? JSON.parse(tr.dataset.kayit) : null;
      const p = eski && eski.poz_ad === ad ? eski : POZLAR.find((x) => x.ad === ad);
      if (!p) return null;
      return { poz_ad: ad, birim_fiyat: Number(p.birim_fiyat), tur: p.tur, zayiat: !!p.zayiat, boy: H.n($(".boy", tr).value), en: H.n($(".en", tr).value) };
    });
    const guncelle = () => {
      const kal = kalemleriOku();
      const sonuc = H.hesapla(kal.filter(Boolean), f.transe_uzunlugu.value, hesapAyar(f.harc_muaf.checked));
      let j = 0;
      $$("tr", tbody).forEach((tr, i) => {
        const s = kal[i] ? sonuc.satirlar[j++] : null;
        $(".metraj", tr).textContent = s ? sayi(s.metraj) : "";
        $(".tem", tr).textContent = s && s.teminat ? tl(s.teminat) : "";
        $(".irat", tr).textContent = s && s.irat ? tl(s.irat) : "";
        $(".zay", tr).textContent = s && s.zayiat ? tl(s.zayiat) : "";
      });
      const t = sonuc.toplam;
      const uyari = !H.n(f.transe_uzunlugu.value) && kal.some(Boolean) ? '<p class="hata">Kontrollük bedeli için tranşe uzunluğunu girin.</p>' : "";
      $("#toplamlar").innerHTML = `${uyari}<table>
        <tr><td>Toplam metraj</td><td class="sag">${sayi(t.metraj)} m²</td></tr>
        <tr><td>Teminat</td><td class="sag">${tl(t.teminat)} TL</td></tr>
        <tr><td>İrat</td><td class="sag">${tl(t.irat)} TL</td></tr>
        <tr><td>Malzeme zayiat (yıpranma)</td><td class="sag">${tl(t.zayiat)} TL</td></tr>
        <tr><td>Harç bedeli</td><td class="sag">${tl(t.harc)} TL</td></tr>
        <tr><td>Kontrollük hizmeti</td><td class="sag">${tl(t.kontrolluk)} TL</td></tr>
        <tr class="genel"><td>TOPLAM</td><td class="sag">${tl(t.toplam)} TL</td></tr></table>`;
      $("#nakitTutar").textContent = tl(nakitTutar(t)) + " TL";
      $("#teminatTutar").textContent = tl(t.teminat) + " TL";
      return sonuc;
    };
    // kurum görüşleri
    const gb = $("#gorusler");
    const gorusSatir = (g) => {
      const tr = document.createElement("tr");
      tr.innerHTML = `<td><input class="g-kurum"></td><td><textarea class="g-gorus" rows="2"></textarea></td><td><input class="g-yetkili"></td><td><button type="button" class="kaldir">✕</button></td>`;
      $(".g-kurum", tr).value = (g && g.kurum) || ""; $(".g-gorus", tr).value = (g && g.gorus) || ""; $(".g-yetkili", tr).value = (g && g.yetkili) || "";
      $(".kaldir", tr).onclick = () => tr.remove();
      gb.appendChild(tr);
    };
    const gorusleriOku = () => $$("tr", gb).map((tr) => ({ kurum: $(".g-kurum", tr).value.trim(), gorus: $(".g-gorus", tr).value.trim(), yetkili: $(".g-yetkili", tr).value.trim() })).filter((g) => g.kurum || g.gorus);
    (r.gorusler || []).forEach(gorusSatir);
    $("#gorusEkle").onclick = () => gorusSatir();

    // harita
    // Tranşe uzunluğunu yaz; YFZ satırlarında boş olan ya da eski uzunluğa eşit olan boyları da güncelle
    const transeUygula = (m) => {
      const yeni = String(Math.round(m * 100) / 100), eski = f.transe_uzunlugu.value.trim();
      f.transe_uzunlugu.value = yeni;
      $$("#kalemler tr").forEach((tr) => {
        const boy = $(".boy", tr);
        if ($(".poz", tr).value && (!H.n(boy.value) || (eski && H.n(boy.value) === H.n(eski)))) boy.value = yeni;
      });
      guncelle();
    };
    const cakismaKontrol = () => {
      try { cakismaYaz($("#cakisma"), cakismalar(Object.assign({}, r, { baslangic: f.baslangic.value, bitis: f.bitis.value }), harita ? harita.cizim() : r.cizim, digerRuhsatlar)); }
      catch (e) { /* çakışma kontrolü yapılamadı */ }
    };
    const harita = haritaKur(r, (m, kaynak) => {
      setTimeout(cakismaKontrol, 0);
      const yeni = String(Math.round(m * 100) / 100), eski = f.transe_uzunlugu.value.trim();
      if (!m || eski === yeni) return;
      if (kaynak !== "dxf" && eski && !window.confirm("Tranşe uzunluğu çizime göre " + sayi(m) + " m olarak güncellensin mi? (Şu an: " + eski + " m)")) return;
      transeUygula(m);
    });
    const adresDoldur = async (merkez) => {
      try {
        const u = "https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&addressdetails=1&accept-language=tr&lat=" + merkez[0] + "&lon=" + merkez[1];
        const j = (await (await fetch(u)).json()) || {};
        const a = j.address || {};
        // İlçe bazen farklı anahtarda gelir; yoksa tam adresten il adının hemen öncesindeki parçayı al
        let ilce = a.town || a.city_district || a.district || a.county || a.municipality || a.state_district;
        const il = a.province || a.state || a.city;
        if (!ilce && j.display_name && il) {
          const parcalar = j.display_name.split(",").map((x) => x.trim());
          const i = parcalar.indexOf(il);
          const aday = i > 0 ? parcalar[i - 1] : "";
          if (aday && !/mahalle|sokak|cadde|bulvar|^\d+$/i.test(aday) && aday !== a.suburb && aday !== a.road) ilce = aday;
        }
        if (!ilce && a.city && a.city !== il) ilce = a.city;
        const doldur = (alan, deger) => { if (deger && !f[alan].value.trim()) f[alan].value = String(deger).toLocaleUpperCase("tr-TR"); };
        doldur("ilce", ilce);
        doldur("mahalle", (a.suburb || a.neighbourhood || a.quarter || a.village || "").replace(/\s*Mahallesi$/i, ""));
        if (a.road && !f.cadde_sokak.value.trim()) f.cadde_sokak.value = a.road;
      } catch (e) { bildir("Adres bilgisi otomatik bulunamadı; elle girin.", true); }
    };
    const dxfIsle = async (info) => {
      if (info.katmanSecildi && info.uzunluk) { transeUygula(info.uzunluk); bildir("Güzergah çizimden alındı: " + sayi(info.uzunluk) + " m"); }
      else bildir("Çizimde güzergah katmanı bulunamadı. Haritanın altındaki listeden güzergah katmanını işaretleyin.", true);
      cakismaKontrol();
      if (info.merkez) await adresDoldur(info.merkez);
      f.requestSubmit();
    };

    (r.kalemler || []).forEach(satirEkle);
    if (!(r.kalemler || []).length) satirEkle();
    $("#kalemEkle").onclick = () => { satirEkle(); };
    f.oninput = guncelle; f.onchange = guncelle;
    f.baslangic.addEventListener("change", cakismaKontrol); f.bitis.addEventListener("change", cakismaKontrol);
    cakismaKontrol();
    guncelle();

    $("#yazdir").onclick = async () => {
      const g = Object.assign({}, r);
      ALAN_TEXT.forEach((k) => (g[k] = f[k].value.trim()));
      ALAN_TARIH.forEach((k) => (g[k] = f[k].value));
      g.transe_uzunlugu = f.transe_uzunlugu.value; g.gorusler = gorusleriOku(); g.harc_muaf = f.harc_muaf.checked;
      let projeUrl = "";
      if (r.id && r.proje_dosya) { try { projeUrl = await db.dosyaUrl(r.id, r.proje_dosya); } catch (e) { /* görselsiz yazdır */ } }
      formuYazdir(g, guncelle(), projeUrl);
    };

    f.onsubmit = async (e) => {
      e.preventDefault();
      const sonuc = guncelle();
      const kayit = {};
      ALAN_TEXT.forEach((k) => (kayit[k] = f[k].value.trim() || null));
      delete kayit.ruhsat_no; // numarayı veritabanı verir
      kayit.nakit_alindi = f.nakit_alindi.checked; kayit.teminat_alindi = f.teminat_alindi.checked; kayit.harc_muaf = f.harc_muaf.checked; kayit.aybis_girildi = f.aybis_girildi.checked;
      if (kayit.aybis_girildi && !kayit.aybis_tarihi) kayit.aybis_tarihi = bugun();
      kayit.gorusler = gorusleriOku();
      kayit.cizim = harita ? harita.cizim() : (r.cizim || null);
      ALAN_TARIH.forEach((k) => (kayit[k] = f[k].value || null));
      kayit.transe_uzunlugu = f.transe_uzunlugu.value.trim() ? H.n(f.transe_uzunlugu.value) : null;
      kayit.kalemler = kalemleriOku().filter(Boolean);
      kayit.toplamlar = sonuc.toplam;
      kayit.guncelleyen = KULLANICI;
      kayit.updated_at = new Date().toISOString();
      if (r.id) kayit.id = r.id; else kayit.olusturan = KULLANICI;
      const btn = $("button[type=submit]", f); btn.disabled = true;
      try {
        const y = await db.ruhsatKaydet(kayit);
        bildir("Kaydedildi");
        if (!r.id) return git("#/ruhsat/" + encodeURIComponent(y.id));
        r = y; formEkrani(r.id);
      } catch (err) { BEKLEYEN_DOSYALAR = []; bildir("Kaydedilemedi: " + err.message, true); }
      finally { btn.disabled = false; }
    };
    $("#sil").onclick = async () => {
      if (!r.id || !window.confirm("Bu ruhsat ve tüm dosyaları silinsin mi?")) return;
      try { await db.ruhsatSil(r.id); bildir("Silindi"); git("#/"); } catch (err) { bildir("Silinemedi: " + err.message, true); }
    };

    // Dosya yükleme: kaydedilmemiş ruhsatta önce kaydet, sonra yükle
    const yukleListe = async (files) => {
      let odak = null;
      for (const file of files) {
        bildir(file.name + " yükleniyor...");
        try { const ad = await db.dosyaYukle(r.id, file); if (/\.dxf$/i.test(file.name)) odak = ad; } catch (err) { bildir(file.name + " yüklenemedi: " + err.message, true); }
      }
      await dosyaListesi(r, harita, odak, dxfIsle);
      if (odak) return;
      if (files.length) bildir("Yükleme bitti");
    };
    const yukle = async (ev) => {
      const files = Array.from(ev.target.files || []); ev.target.value = "";
      if (!files.length) return;
      if (r.id) return yukleListe(files);
      if (!f.reportValidity()) { bildir("Dosya yüklemeden önce zorunlu alanları doldurun (kurum adı).", true); return; }
      BEKLEYEN_DOSYALAR = files;
      bildir("Ruhsat kaydediliyor, ardından dosyalar yüklenecek...");
      f.requestSubmit();
    };
    $("#foto").onchange = yukle; $("#dosya").onchange = yukle;
    $("#dxfYukle").onclick = () => $("#dosya").click();
    if (r.id) {
      dosyaListesi(r, harita);
      if (BEKLEYEN_DOSYALAR.length) { const fl = BEKLEYEN_DOSYALAR; BEKLEYEN_DOSYALAR = []; yukleListe(fl); }
    } else $("#dosyalar").innerHTML = '<p class="bos">Henüz dosya yok.</p>';
  }

  async function dosyaListesi(r, harita, odak, sonra) {
    const id = r.id;
    const kap = $("#dosyalar"); if (!kap) return;
    let l = [];
    try { l = await db.dosyalar(id); } catch (e) { kap.textContent = "Dosyalar yüklenemedi: " + e.message; return; }
    if (!l.length) { kap.innerHTML = '<p class="bos">Henüz dosya yok.</p>'; return; }
    kap.innerHTML = "";
    if (harita) harita.dxfTemizle();
    for (const d of l) {
      const resim = /^image\//.test(d.tip || "") || /\.(jpe?g|png|gif|webp|heic)$/i.test(d.ad);
      const kart = document.createElement("div"); kart.className = "dosya";
      const gorunen = d.ad.replace(/^\d+_/, "");
      kart.innerHTML = `<div class="onizleme">${resim ? "" : '<span class="uzanti"></span>'}</div><div class="ad"></div>
        <div class="dugmeler"><button type="button" class="ikincil ac">Aç / indir</button>${resim ? '<button type="button" class="ikincil proje">Forma koy</button>' : ""}<button type="button" class="tehlike sil">Sil</button></div>`;
      if (resim && r.proje_dosya === d.ad) { const b = $(".proje", kart); b.textContent = "✓ Formda"; b.disabled = true; }
      if (resim) $(".proje", kart).onclick = async () => {
        try { const y = await db.ruhsatKaydet({ id, proje_dosya: d.ad }); r.proje_dosya = y.proje_dosya; bildir("Bu görsel ruhsat formunda proje olarak basılacak"); dosyaListesi(r, harita); }
        catch (e) { bildir("Kaydedilemedi: " + e.message, true); }
      };
      if (harita && /\.dxf$/i.test(d.ad)) {
        const is = db.dosyaUrl(id, d.ad).then((u) => fetch(u)).then((x) => x.text()).then((t) => { const info = harita.dxfEkle(t, gorunen, d.ad, odak === d.ad); if (info && sonra) return sonra(info); })
          .catch((e) => bildir(gorunen + " haritada gösterilemedi: " + e.message, true));
        if (odak === d.ad) await is;
      }
      $(".ad", kart).textContent = gorunen + (d.boyut ? " (" + Math.ceil(d.boyut / 1024) + " KB)" : "");
      if (!resim) $(".uzanti", kart).textContent = (gorunen.split(".").pop() || "").toUpperCase();
      if (resim) db.dosyaUrl(id, d.ad).then((u) => { const img = new Image(); img.src = u; img.alt = gorunen; $(".onizleme", kart).appendChild(img); }).catch(() => {});
      $(".ac", kart).onclick = async () => {
        try {
          const u = await db.dosyaUrl(id, d.ad);
          const a = document.createElement("a"); a.href = u; a.download = gorunen; a.target = "_blank"; a.rel = "noopener"; document.body.appendChild(a); a.click(); a.remove();
        } catch (e) { bildir("Açılamadı: " + e.message, true); }
      };
      $(".sil", kart).onclick = async () => {
        if (!window.confirm(gorunen + " silinsin mi?")) return;
        try { await db.dosyaSil(id, d.ad); dosyaListesi(r, harita); } catch (e) { bildir("Silinemedi: " + e.message, true); }
      };
      kap.appendChild(kart);
    }
  }

  // ---------- güzergah geometrisi ve çakışma ----------
  const ruhsatGeo = (c) => (c ? [].concat(c.parcalar || [], c.dxf_geo || []).filter((p) => Array.isArray(p) && p.length > 1) : []);
  function cizgilerArasiMesafe(A, B) {
    // metre cinsinden yaklaşık en kısa mesafe (iki çoklu çizgi arasında)
    const lat0 = (A[0][0] + B[0][0]) / 2 * Math.PI / 180, kx = 111320 * Math.cos(lat0), ky = 110540;
    const xy = (p) => [p[1] * kx, p[0] * ky];
    const a = A.map(xy), b = B.map(xy);
    const nokta = (p, s1, s2) => {
      const dx = s2[0] - s1[0], dy = s2[1] - s1[1], l = dx * dx + dy * dy;
      let t = l ? ((p[0] - s1[0]) * dx + (p[1] - s1[1]) * dy) / l : 0; t = Math.max(0, Math.min(1, t));
      return Math.hypot(p[0] - s1[0] - t * dx, p[1] - s1[1] - t * dy);
    };
    const kesisir = (p1, p2, p3, p4) => {
      const d = (u, v, w) => (w[0] - u[0]) * (v[1] - u[1]) - (w[1] - u[1]) * (v[0] - u[0]);
      const d1 = d(p3, p4, p1), d2 = d(p3, p4, p2), d3 = d(p1, p2, p3), d4 = d(p1, p2, p4);
      return ((d1 > 0) !== (d2 > 0)) && ((d3 > 0) !== (d4 > 0));
    };
    let min = Infinity;
    for (let i = 1; i < a.length; i++) for (let j = 1; j < b.length; j++) {
      if (kesisir(a[i - 1], a[i], b[j - 1], b[j])) return 0;
      min = Math.min(min, nokta(a[i - 1], b[j - 1], b[j]), nokta(a[i], b[j - 1], b[j]), nokta(b[j - 1], a[i - 1], a[i]), nokta(b[j], a[i - 1], a[i]));
    }
    return min;
  }
  const CAKISMA_M = 15;
  function cakismalar(r, cizim, digerleri) {
    const g1 = ruhsatGeo(cizim); if (!g1.length) return [];
    const sonuc = [];
    digerleri.forEach((o) => {
      if (o.id === r.id || o.durum === "İptal" || o.durum === "Tamamlandı") return;
      const tarihli = r.baslangic && r.bitis && o.baslangic && o.bitis;
      if (tarihli && !(r.baslangic <= o.bitis && o.baslangic <= r.bitis)) return;
      const g2 = ruhsatGeo(o.cizim); if (!g2.length) return;
      let min = Infinity;
      g1.forEach((a) => g2.forEach((b) => { min = Math.min(min, cizgilerArasiMesafe(a, b)); }));
      if (min <= CAKISMA_M) sonuc.push({ r: o, mesafe: min, tarihli });
    });
    return sonuc;
  }
  function cakismaYaz(kap, liste) {
    if (!kap) return;
    kap.hidden = !liste.length; kap.innerHTML = "";
    if (!liste.length) return;
    const b = document.createElement("b"); b.textContent = "⚠ Güzergah çakışması: bu güzergahın " + CAKISMA_M + " m yakınında başka kazılar var";
    kap.appendChild(b);
    liste.forEach((c) => {
      const d = document.createElement("div");
      const a = document.createElement("a"); a.href = "#/ruhsat/" + encodeURIComponent(c.r.id); a.textContent = "Ruhsat " + (c.r.ruhsat_no || "-") + " · " + (c.r.kurum_adi || "");
      d.appendChild(a);
      d.appendChild(document.createTextNode(" · " + (c.r.baslangic ? tarih(c.r.baslangic) + " - " + tarih(c.r.bitis) : "tarih girilmemiş") + " · " + (c.mesafe < 1 ? "kesişiyor" : "≈ " + Math.round(c.mesafe) + " m")));
      kap.appendChild(d);
    });
  }

  async function genelHaritaEkrani() {
    sablon("t-genel-harita");
    let hepsi = [];
    try { hepsi = await db.ruhsatlar(); } catch (e) { bildir("Kayıtlar yüklenemedi: " + e.message, true); }
    const map = L.map("genelHarita").setView([41.015, 28.98], 10);
    const osm = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "© OpenStreetMap katkıcıları" }).addTo(map);
    const uydu = L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", { maxZoom: 19, attribution: "© Esri" });
    L.control.layers({ "Harita": osm, "Uydu": uydu }).addTo(map);
    const katman = L.featureGroup().addTo(map);
    const renk = (d) => (d === "Kazı sürüyor" ? "#d62828" : d === "Tamamlandı" ? "#2e7d32" : d === "İptal" ? "#777" : "#ef6c00");
    let ilk = true;
    const ciz = () => {
      katman.clearLayers();
      const aktif = $("#sadeceAktif").checked;
      const l = hepsi.filter((r) => !aktif || (r.durum !== "Tamamlandı" && r.durum !== "İptal" && (!r.bitis || r.bitis >= bugun())));
      l.forEach((r) => ruhsatGeo(r.cizim).forEach((g) => {
        const pl = L.polyline(g, { color: renk(r.durum), weight: 5, opacity: 0.85 }).addTo(katman);
        const div = document.createElement("div");
        const a = document.createElement("a"); a.href = "#/ruhsat/" + encodeURIComponent(r.id); a.textContent = "Ruhsat " + (r.ruhsat_no || "-");
        const t = document.createElement("div");
        t.textContent = [r.kurum_adi, r.durum, [r.ilce, r.mahalle, r.cadde_sokak].filter(Boolean).join(" / "), r.baslangic ? tarih(r.baslangic) + " - " + tarih(r.bitis) : ""].filter(Boolean).join(" · ");
        div.append(a, t); pl.bindPopup(div);
      }));
      const b = katman.getBounds();
      if (ilk && b.isValid()) { map.fitBounds(b.pad(0.1)); ilk = false; }
      // çakışan çiftler
      const ciftler = [];
      for (let i = 0; i < l.length; i++) cakismalar(l[i], l[i].cizim, l.slice(i + 1)).forEach((c) => ciftler.push([l[i], c]));
      const kap = $("#cakismaListe"); kap.innerHTML = "";
      if (ciftler.length) {
        const h = document.createElement("h3"); h.textContent = "⚠ Çakışan güzergahlar (" + ciftler.length + ")"; kap.appendChild(h);
        ciftler.forEach(([a, c]) => {
          const d = document.createElement("div"); d.className = "kucuk";
          const l1 = document.createElement("a"); l1.href = "#/ruhsat/" + encodeURIComponent(a.id); l1.textContent = "Ruhsat " + (a.ruhsat_no || "-") + " (" + (a.kurum_adi || "") + ")";
          const l2 = document.createElement("a"); l2.href = "#/ruhsat/" + encodeURIComponent(c.r.id); l2.textContent = "Ruhsat " + (c.r.ruhsat_no || "-") + " (" + (c.r.kurum_adi || "") + ")";
          d.append(l1, document.createTextNode(" ↔ "), l2, document.createTextNode(" · " + (c.mesafe < 1 ? "kesişiyor" : "≈ " + Math.round(c.mesafe) + " m")));
          kap.appendChild(d);
        });
      }
    };
    $("#sadeceAktif").onchange = ciz;
    ciz();
    setTimeout(() => map.invalidateSize(), 200);
    if (!katman.getLayers().length) bildir("Haritada gösterilecek güzergah yok. Güzergah, ruhsat ekranında çizilir ya da DXF ile yüklenir.");
  }

  // ---------- kullanıcılar ----------
  async function bekleyenSay() {
    try {
      const n = (await db.kullanicilar()).filter((u) => u.rol === "bekliyor").length;
      const r = $("#bekleyenSayi"); r.textContent = n; r.hidden = !n;
    } catch (e) { /* tablo henüz güncellenmemiş olabilir */ }
  }
  async function kullaniciEkrani() {
    sablon("t-kullanicilar");
    let l = [];
    try { l = await db.kullanicilar(); } catch (e) { bildir("Kullanıcılar yüklenemedi: " + e.message, true); return; }
    let kurumlar = [];
    try { kurumlar = (await db.ruhsatlar()).map((r) => r.kurum_adi); } catch (e) { /* önemli değil */ }
    datalistDoldur(kurumlar.map((k) => ({ kurum_adi: k })).concat(l.filter((u) => u.kurum_adi).map((u) => ({ kurum_adi: u.kurum_adi }))));
    const ROLLER = [["bekliyor", "Onay bekliyor"], ["kurum", "Kurum"], ["ibb", "İBB personeli"], ["pasif", "Devre dışı"]];
    const tb = $("#kullaniciSatirlar");
    l.sort((a, b) => (a.rol === "bekliyor" ? 0 : 1) - (b.rol === "bekliyor" ? 0 : 1));
    l.forEach((u) => {
      const tr = document.createElement("tr");
      if (u.rol === "bekliyor") tr.className = "bekliyor";
      tr.innerHTML = `<td><b class="ad"></b><div class="kucuk eposta"></div><div class="kucuk tel"></div></td><td class="talep"></td>
        <td><select class="rol">${ROLLER.map(([v, t]) => `<option value="${v}">${t}</option>`).join("")}</select></td>
        <td><input class="kurum" list="kurumlar"></td><td><button type="button" class="kaydet">Kaydet</button></td>`;
      $(".ad", tr).textContent = u.ad_soyad || ""; $(".eposta", tr).textContent = u.email || ""; $(".tel", tr).textContent = u.telefon || "";
      $(".talep", tr).textContent = u.talep_kurum || "";
      $(".rol", tr).value = u.rol; $(".kurum", tr).value = u.kurum_adi || (u.rol === "bekliyor" ? u.talep_kurum || "" : "");
      const kurumAlan = () => { $(".kurum", tr).disabled = $(".rol", tr).value !== "kurum"; };
      $(".rol", tr).onchange = kurumAlan; kurumAlan();
      $(".kaydet", tr).onclick = async () => {
        const rol = $(".rol", tr).value, kurum = $(".kurum", tr).value.trim();
        if (rol === "kurum" && !kurum) return bildir("Kurum rolü için kurum adını yazın.", true);
        if (u.email === KULLANICI && rol !== "ibb" && !window.confirm("Kendi yetkinizi kaldırıyorsunuz. Emin misiniz?")) return;
        try { await db.kullaniciGuncelle(u.id, { rol, kurum_adi: rol === "kurum" ? kurum : null }); bildir("Kaydedildi"); u.rol = rol; tr.classList.toggle("bekliyor", rol === "bekliyor"); bekleyenSay(); }
        catch (e) { bildir("Kaydedilemedi: " + e.message, true); }
      };
      tb.appendChild(tr);
    });
    if (!l.length) tb.innerHTML = '<tr><td colspan="5" class="bos">Kullanıcı yok.</td></tr>';
  }

  // ---------- harita ----------
  function haritaKur(r, uzunlukDegisti) {
    const kap = $("#harita");
    if (!window.L || !kap) { if (kap) kap.textContent = "Harita yüklenemedi."; return null; }
    const map = L.map(kap).setView([41.015, 28.98], 11);
    const osm = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "© OpenStreetMap katkıcıları" }).addTo(map);
    const uydu = L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", { maxZoom: 19, attribution: "© Esri" });
    L.control.layers({ "Harita": osm, "Uydu": uydu }).addTo(map);
    setTimeout(() => map.invalidateSize(), 200);

    let dxfSecim = (r.cizim && Array.isArray(r.cizim.dxf_secim)) ? r.cizim.dxf_secim.slice() : [];
    const dxfKatmanlar = {}; // anahtar -> {dosya, katman, uzunluk, cizgiler:[polyline], merkez}
    const dxfPanel = () => {
      const kap = $("#dxfKatmanlar"); if (!kap) return;
      const keys = Object.keys(dxfKatmanlar).filter((k) => dxfKatmanlar[k].uzunluk > 0);
      kap.hidden = !keys.length;
      if (!keys.length) return;
      kap.innerHTML = "<b>DXF katmanları</b> <span class='kucuk'>(güzergah olan katmanı işaretleyin; tranşe uzunluğu buna göre hesaplanır)</span>";
      keys.sort((a, b) => dxfKatmanlar[b].uzunluk - dxfKatmanlar[a].uzunluk).forEach((k) => {
        const d = dxfKatmanlar[k];
        const lb = document.createElement("label"); lb.className = "onay";
        const cb = document.createElement("input"); cb.type = "checkbox"; cb.checked = dxfSecim.includes(k);
        cb.onchange = () => { dxfSecim = cb.checked ? dxfSecim.concat([k]) : dxfSecim.filter((x) => x !== k); boya(); uzunlukDegisti(dxfUzunluk(), "dxf"); };
        lb.appendChild(cb); lb.appendChild(document.createTextNode(" " + d.katman + " · " + sayi(d.uzunluk) + " m" + " (" + d.dosya + ")"));
        kap.appendChild(lb);
      });
    };
    const boya = () => Object.keys(dxfKatmanlar).forEach((k) => {
      const sec = dxfSecim.includes(k);
      dxfKatmanlar[k].cizgiler.forEach((pl) => pl.setStyle({ color: sec ? "#d62828" : "#1f6fd1", weight: sec ? 5 : 2, opacity: sec ? 1 : 0.7 }));
    });
    const dxfUzunluk = () => dxfSecim.reduce((t, k) => t + (dxfKatmanlar[k] ? dxfKatmanlar[k].uzunluk : 0), 0);

    let parcalar = (r.cizim && Array.isArray(r.cizim.parcalar)) ? r.cizim.parcalar.map((p) => p.slice()) : [];
    let aktif = null; // çizilmekte olan parça
    const cizimKatmani = L.layerGroup().addTo(map);
    const dxfKatmani = L.featureGroup().addTo(map);
    const uzunluk = () => parcalar.concat(aktif ? [aktif] : []).reduce((t, p) => {
      for (let i = 1; i < p.length; i++) t += map.distance(p[i - 1], p[i]); return t; }, 0);
    const ciz = () => {
      cizimKatmani.clearLayers();
      parcalar.forEach((p) => L.polyline(p, { color: "#d62828", weight: 5 }).addTo(cizimKatmani));
      if (aktif) { L.polyline(aktif, { color: "#d62828", weight: 4, dashArray: "6 6" }).addTo(cizimKatmani); aktif.forEach((pt) => L.circleMarker(pt, { radius: 4, color: "#d62828" }).addTo(cizimKatmani)); }
      const m = uzunluk();
      $("#cizBilgi").textContent = m ? "Çizilen uzunluk: " + sayi(m) + " m" : "";
      return m;
    };
    const butonlar = (cizimde) => { $("#cizBasla").hidden = cizimde; $("#cizGeri").hidden = !cizimde; $("#cizBitir").hidden = !cizimde; kap.classList.toggle("cizimde", cizimde); };
    map.on("click", (e) => { if (!aktif) return; aktif.push([+e.latlng.lat.toFixed(7), +e.latlng.lng.toFixed(7)]); ciz(); });
    $("#cizBasla").onclick = () => { aktif = []; butonlar(true); bildir("Haritada güzergah boyunca noktalara tıklayın, bitince 'Çizimi bitir'e basın."); };
    $("#cizGeri").onclick = () => { if (aktif) { aktif.pop(); ciz(); } };
    $("#cizBitir").onclick = () => { if (aktif && aktif.length > 1) parcalar.push(aktif); aktif = null; butonlar(false); uzunlukDegisti(ciz()); };
    $("#cizTemizle").onclick = () => { if (!parcalar.length && !aktif) return; if (!window.confirm("Çizilen güzergah silinsin mi?")) return; parcalar = []; aktif = null; butonlar(false); ciz(); uzunlukDegisti(0, "temizle"); };
    ciz();
    if (parcalar.length) map.fitBounds(L.latLngBounds([].concat(...parcalar)).pad(0.3));

    const donustur = (x, y) => {
      const kod = AYAR.koordinat || "EPSG:5254";
      if (kod === "EPSG:4326") return [y, x];
      if (x > y) { const t = x; x = y; y = t; } // Saga/yukarı sırası ters girilmişse düzelt
      const [lng, lat] = proj4(KOORDINATLAR[kod][1], "EPSG:4326", [x, y]);
      return [lat, lng];
    };
    return {
      cizim: () => {
        if (!parcalar.length && !dxfSecim.length) return null;
        // Seçili DXF katmanlarının geometrisini de sakla (genel harita ve çakışma kontrolü için)
        const yuklu = dxfSecim.filter((k) => dxfKatmanlar[k]);
        const dxf_geo = yuklu.length ? [].concat(...yuklu.map((k) => dxfKatmanlar[k].cizgiler.map((pl) => pl.getLatLngs().map((p) => [+p.lat.toFixed(6), +p.lng.toFixed(6)])))).slice(0, 400)
          : (r.cizim && r.cizim.dxf_geo) || [];
        return { parcalar, uzunluk: Math.round(uzunluk() * 100) / 100, dxf_secim: dxfSecim, dxf_uzunluk: Math.round(dxfUzunluk() * 100) / 100, dxf_geo };
      },
      dxfTemizle: () => { dxfKatmani.clearLayers(); Object.keys(dxfKatmanlar).forEach((k) => delete dxfKatmanlar[k]); dxfPanel(); },
      dxfEkle(metin, ad, dosyaKey, odakla) {
        if (!window.DxfParser || !window.proj4) throw new Error("DXF okuyucu yüklenemedi");
        const dxf = new DxfParser().parseSync(metin);
        const derece = (AYAR.koordinat || "EPSG:5254") === "EPSG:4326";
        let adet = 0;
        const fb = L.featureGroup();
        const cizgi = (pts, katman) => {
          const ll = pts.map((v) => donustur(v.x, v.y)).filter((p) => isFinite(p[0]) && isFinite(p[1]));
          if (ll.length < 2) return;
          let m = 0;
          for (let i = 1; i < pts.length; i++) m += derece ? map.distance(ll[i - 1] || ll[0], ll[i] || ll[0]) : Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
          const k = dosyaKey + "|" + (katman || "0");
          const d = dxfKatmanlar[k] || (dxfKatmanlar[k] = { dosya: ad, katman: katman || "0", uzunluk: 0, cizgiler: [] });
          const pl = L.polyline(ll, { color: "#1f6fd1", weight: 2 }).bindTooltip(ad + " · " + (katman || "0")).addTo(dxfKatmani);
          pl.addTo(fb); d.cizgiler.push(pl); d.uzunluk += m; adet++;
        };
        (dxf.entities || []).forEach((en) => {
          if ((en.type === "LWPOLYLINE" || en.type === "POLYLINE") && en.vertices) cizgi(en.shape || en.closed ? en.vertices.concat([en.vertices[0]]) : en.vertices, en.layer);
          else if (en.type === "LINE" && en.vertices) cizgi(en.vertices, en.layer);
          else if ((en.type === "POINT" || en.type === "INSERT") && (en.position)) { const p = donustur(en.position.x, en.position.y); if (isFinite(p[0])) { L.circleMarker(p, { radius: 2, color: "#1f6fd1" }).addTo(dxfKatmani); adet++; } }
        });
        if (!adet) throw new Error("çizgi bulunamadı");
        // Yeni yüklenen dosyada güzergah katmanını tahmin et
        const benimkiler = Object.keys(dxfKatmanlar).filter((k) => k.startsWith(dosyaKey + "|") && dxfKatmanlar[k].uzunluk > 0);
        if (odakla && !dxfSecim.some((k) => k.startsWith(dosyaKey + "|"))) {
          let sec = benimkiler.filter((k) => /g[uü]z|hat|kaz[iı]|tran[sş]|proje|route|boru|kablo|atiksu|at[ıi]ksu|i[cç]me|dogalgaz|do[gğ]algaz/i.test(dxfKatmanlar[k].katman));
          if (!sec.length && benimkiler.length === 1) sec = benimkiler;
          dxfSecim = dxfSecim.concat(sec);
        }
        dxfPanel(); boya();
        const b = fb.getBounds();
        if (b.isValid()) {
          const c = b.getCenter();
          if (c.lat < 35 || c.lat > 43 || c.lng < 25 || c.lng > 45) bildir(ad + ": koordinatlar Türkiye dışına düşüyor. Ayarlar'dan koordinat sistemini kontrol edin.", true);
          if (odakla || (!parcalar.length && !dxfKatmani._odaklandi)) { map.fitBounds(b.pad(0.15)); dxfKatmani._odaklandi = true; }
        }
        if (odakla) {
          const secili = dxfSecim.filter((k) => dxfKatmanlar[k]);
          const sb2 = secili.length ? L.featureGroup([].concat(...secili.map((k) => dxfKatmanlar[k].cizgiler))).getBounds() : b;
          const c = sb2.isValid() ? sb2.getCenter() : null;
          return { uzunluk: dxfUzunluk(), merkez: c ? [c.lat, c.lng] : null, katmanSecildi: secili.length > 0 };
        }
        return null;
      }
    };
  }

  // ---------- ruhsat formu çıktısı ----------
  function formuYazdir(r, sonuc, projeUrl) {
    const t = sonuc.toplam, A = AYAR;
    const v = (x) => esc(x || "");
    const tlk = (x) => tl(x) + " ₺";
    const kalemSatir = sonuc.satirlar.map((k) => `<tr><td>${v(k.poz_ad)}</td><td>${sayi(k.boy)}</td><td>${sayi(k.en)}</td><td>${sayi(k.metraj)}</td>
      <td>${tlk(k.birim_fiyat)}</td><td>${k.zayiat ? tlk(k.birim_fiyat * H.n(A.zayiat_orani)) : "0 ₺"}</td><td>${tlk(k.teminat)}</td><td>${tlk(k.irat)}</td><td>${tlk(k.zayiat)}</td><td>${tlk(k.teminat + k.irat + k.zayiat)}</td></tr>`).join("");
    const bosSatir = Array(Math.max(0, 5 - sonuc.satirlar.length)).fill('<tr class="bos-satir">' + "<td></td>".repeat(10) + "</tr>").join("");
    const gorus = (r.gorusler || []).map((g) => `<tr><td class="kalin">${v(g.kurum)}</td><td>${v(g.gorus)}</td><td class="orta">${v(g.yetkili)}</td></tr>`).join("") +
      Array(Math.max(0, 6 - (r.gorusler || []).length)).fill('<tr class="bos-satir"><td></td><td></td><td></td></tr>').join("");
    const html = `
<div class="belge sayfa">
  <div class="b-sol">
    <div class="b-kutu b-baslik">ALTYAPI KAZI RUHSAT FORMU</div>
    <table class="b-tablo b-ust"><tr><th>RUHSAT NO</th><th>${v(A.mudurluk)}</th><th>YPS NUMARASI</th><th>BİRİM NUMARASI</th><th>KAYIT TARİHİ</th></tr>
      <tr><td>${v(r.ruhsat_no)}</td><td></td><td>${v(r.yps_no)}</td><td>${v(r.birim_no)}</td><td>${tarih(r.kayit_tarihi)}</td></tr></table>
    <table class="b-tablo"><tr><th>Talep Sahibi</th><td>${v(r.kurum_adi)}</td><th>Talep Tarihi</th><td>${tarih(r.basvuru_tarihi)}</td><th>Talep No</th><td>${v(r.talep_no)}</td><th>İLÇE</th><td>${v(r.ilce)}</td></tr></table>
    <div class="b-kutu b-baslik2">${v(A.kurum_basligi)}</div>
    <table class="b-tablo"><tr><th>MAHALLESİ</th><td>${v(r.mahalle)}</td><th>CADDE/SOKAK</th><td>${v(r.cadde_sokak)}</td></tr>
      <tr><th>KAZI NEDENİ</th><td>${v(r.kazi_nedeni)}</td><th>BİNA</th><td>${v(r.bina)}</td></tr></table>
    <div class="b-kutu b-proje"><b>Proje Ektedir</b>${projeUrl ? `<img src="${esc(projeUrl)}" alt="">` : `<div class="b-guz">${v(r.guzergah)}</div>`}</div>
    <table class="b-tablo"><tr><td class="b-dilek">${v(r.kurum_birimi)}<br>Yukarıda boyutları ve yeri yazılı tranşenin açılması müsaadelerinize arz olunur.</td>
      <td class="orta">İLGİLİ KURUM ADINA<br>${v(r.kurum_yetkili)}<br>${v(r.kurum_yetkili_unvan)}<br><br>İmza:</td></tr></table>
    <div class="b-alt-baslik">RUHSAT BEDELİ HESAPLAMA MODÜLÜ</div>
    <table class="b-tablo b-hesap"><tr><th>YFZ ADI</th><th>BOY</th><th>EN</th><th>METRAJ</th><th>BİRİM FİYATI</th><th>YIPRANMA BİRİM / ₺</th><th>TEMİNAT TUTAR</th><th>İRAT TUTAR</th><th>YIPRANMA TUTAR</th><th>TOPLAM TUTAR</th></tr>
      ${kalemSatir}${bosSatir}
      <tr class="kalin"><td colspan="3" class="sag">TOPLAM:</td><td>${sayi(r.transe_uzunlugu)} m</td><td></td><td></td><td>${tlk(t.teminat)}</td><td>${tlk(t.irat)}</td><td>${tlk(t.zayiat)}</td><td>${tlk(t.teminat + t.irat + t.zayiat)}</td></tr>
      <tr class="kalin"><td colspan="9" class="sag">HARÇ BEDELİ</td><td>${tlk(t.harc)}</td></tr>
      <tr class="kalin"><td colspan="9" class="sag">KONTROLLÜK HİZMETİ</td><td>${tlk(t.kontrolluk)}</td></tr>
      <tr class="kalin"><td colspan="9" class="sag">TOPLAM RUHSAT BEDELİ</td><td>${tlk(t.toplam)}</td></tr></table>
    <table class="b-tablo"><tr><th>Nakit kısım</th><td>${tlk(t.kontrolluk + t.irat + t.harc + t.zayiat)}${r.nakit_odeme_tipi ? " · " + v(r.nakit_odeme_tipi) : ""}</td><th>Teminat</th><td>${tlk(t.teminat)}${r.teminat_odeme_tipi ? " · " + v(r.teminat_odeme_tipi) : ""}</td></tr></table>
  </div>
  <div class="b-sag">
    <table class="b-tablo"><tr><th rowspan="2">${v(A.mudurluk)}</th><th colspan="2">ÇIKIŞ SAYISI</th><th rowspan="2">ÇIKIŞ TARİHİ</th></tr>
      <tr><td></td><th>BİRİM NUMARASI</th></tr><tr><td></td><td></td><td></td><td></td></tr></table>
    <table class="b-tablo"><tr><td class="dikey">HAVALE</td><td>Aşağıdaki işlemlerin sırasıyla yapılmasını rica ederim.<br><b>${v(A.mudurluk)}</b><br>………./………./……………</td><td class="orta">BÖLGE SORUMLUSU<br><br>${v(r.bolge_sorumlusu)}</td></tr></table>
    <table class="b-tablo b-gorus"><tr><th colspan="3">KURUM GÖRÜŞLERİ</th></tr>${gorus}</table>
    <table class="b-tablo"><tr><td class="dikey">UYARILAR</td><td class="kalin kucuk-yazi">
      1. Altyapı kazı çalışmalarına başlamadan önce mutlaka İGDAŞ 187 Doğalgaz Acil Çağrı Merkezinin aranması,<br>
      2. Altyapı kazı çalışmasının, yapılacağı güzergâhta bulunan mevcut altyapı tesislerine zarar verilmeden yapılması kaydıyla iş bu altyapı tesis çalışmasına ruhsat verilmiştir.<br>
      3. Bu form AYBİS erişim kesintisi sırasında düzenlenmiştir; ıslak imzalı olarak geçerlidir.</td></tr></table>
    <table class="b-tablo"><tr><td class="dikey" rowspan="3">${v(A.mudurluk)}<br>RUHSAT KOMİSYONU</td><td colspan="3" class="b-not">${v(r.form_notu).replace(/\n/g, "<br>")}<br><br>Yapılan teknik inceleme neticesinde;<br>
      Yukarıda boyut ve yeri belirlenmiş olan tranşe <b>${tarih(r.baslangic) || "………./………./……………"}</b> tarihi ile <b>${tarih(r.bitis) || "………./………./……………"}</b> tarihleri arasında kurumlar arası protokolle belirlenen kurallara uygun olarak açılabilir.</td></tr>
      <tr><th>BÖLGE SORUMLUSU</th><th>RUHSAT ŞEFİ</th><th>MÜDÜR YARDIMCISI</th></tr>
      <tr class="imza"><td>${v(r.bolge_sorumlusu)}<br><br><br>İmza</td><td>${v(A.ruhsat_sefi)}<br>Şef<br><br>İmza</td><td>${v(A.mudur_yardimcisi)}<br>Müdür Yardımcısı<br><br>İmza</td></tr></table>
    <table class="b-tablo"><tr class="imza"><td class="dikey">ONAY</td><td></td><td class="orta">${v(A.mudur)}<br>MÜDÜR<br><br>İmza</td></tr></table>
  </div>
</div>
<div class="belge sayfa">
  <div class="b-sol">
    <div class="b-kutu b-taahhut"><div class="orta kalin">TAAHHÜTNAME</div>
    <p class="kalin alti">${v(A.mudurluk)} TARAFINDAN ONAYLANMIŞ İŞ BU ALTYAPI KAZI RUHSATINA ESAS TEŞKİL EDEN ALTYAPI KAZI ÇALIŞMASI ESNASINDA;</p>
    <ol>
      <li>Altyapı kazı ruhsatı alınmış olsa da üst kaplamaları yeni olan cadde ve sokaklarda kazı çalışması yapmayacağımı,</li>
      <li>Kazı mahallinde, gece ve gündüz olmak üzere, çalışma başlangıç tarihinden çalışma bitiş tarihine kadar aşağıda belirtildiği üzere;
        <ol type="a"><li>Tranşe çalışmalarının başına ve sonuna "İşin Sahibi", "İşin Yüklenicisi", "İşin Başlangıç ve Bitiş Tarihleri" ile "Çalışma Yapan Kurumun Tam İsmini" gösteren tabela konulmasını,</li>
        <li>Tranşe çalışmalarının sağına ve soluna yaya ve araç trafiğini aksatmayacak şekilde bariyer konulmasını,</li>
        <li>Trafiği etkileyecek altyapı tesisi çalışmalarına başlamadan önce trafik işaretlerinin tranşe çalışma alanına uygun bir şekilde yerleştirilmesini,</li>
        <li>Altyapı kazı çalışması tamamlanana kadar çalışma mahallinde ilgili altyapı kurumunda görevli yetkili teknik personel bulundurulmasını,</li>
        <li>Hangi kurum adına altyapı çalışması yapılıyor ise çalışmayı yapan kurum personeline ilgili kurumun ambleminin de bulunduğu fosforlu iş elbiseleri giydirilmesini,</li>
        <li>Gece çalışmaları esnasında ışıklı ikaz fenerleri, akülü flaşör ve her türlü yansıtıcı işaret levhalarının çalışma mahallinde Karayolları İşaret Tekniğine göre uygulanmasını sağlayacağımı,</li></ol></li>
      <li>Altyapı çalışması için UTK Kararı gereği hazırlanan trafik sirkülasyon projesine uygun çalışıp gerekli tabela, uyarı ve işaret levhalarını hazırlayıp yerinde uygulayacağımı,</li>
      <li>Asfalt kaplamalı yollarda, asfalt kesme makinesi kullanacağımı,</li>
      <li>Parke kaplama yol ve tretuvarlarda yapılacak altyapı kazı çalışmalarında, kaplamaların tamamının sökülüp, renk ve desenlerine uygun olarak ve eski/kırık malzeme kullanılmamak kaydıyla tamamını tekrar yapacağımı,</li>
      <li>Kazıdan çıkan malzemeleri geri dolgu olarak kullanmayacağımı ve kazı mahallinde bırakmayarak döküm sahasına nakledeceğimi,</li>
      <li>Kazının tekniğine uygun dolgu malzemesi (kum, agrega, stabilize, plentmix vb.) kullanacağımı ve dolgu malzemesini 30 cm.lik tabakalar halinde serip, tekniğine uygun olarak sıkıştıracağımı,</li>
      <li>Asfalt kaplamalı yollarda, 7 cm asfalt payı kalacak şekilde asfalt altına 20 cm kalınlığında en az C20 olmak üzere beton atacağımı,</li>
      <li>Onaylı altyapı kazı ruhsat formunda ve ekli projesinde belirtilen güzergâh ve metrajlar dışında ilave bir kazı yapma gerekliliği oluşursa, altyapı kazı ruhsatı müracaatı için tekrar başvuracağımı; ruhsatlandırma yapmadığım takdirde ise uygulanacak cezai müeyyideleri kabul edeceğimi,</li>
      <li>Altyapı kazı çalışması sırasında ve sonrasında herhangi bir çökme, bozukluk veya hasar meydana gelmesi halinde ilgili Müdürlüklerce hesaplanacak hasar bedelini ödeyeceğimi; hasar bedelini ödemediğim takdirde hesaplanan meblağın teminatımdan kesilmesine itiraz etmeyeceğimi,</li>
      <li>T.C. Karayolları Genel Müdürlüğü, T.C. Devlet Demiryolları vb. kurum ve kuruluşların bakım-onarım ve sorumluluğunda bulunan yollarda kalan altyapı kazı çalışması güzergâhları için ilgili kurum ve kuruluşlardan ayrıca izin alacağımı,</li>
    </ol>
    <p class="kalin">YUKARIDAKİ MADDELERE UYGUN BİR ALTYAPI KAZI ÇALIŞMASI YAPMADIĞIM TAKDİRDE İLGİLİ MÜDÜRLÜKLERCE UYGULANACAK YAPTIRIMLARI KABUL EDECEĞİMİ…</p>
    <p class="kalin alti">OKUDUM, ANLADIM, KABUL ETTİM</p>
    <div class="b-kutu b-yetkili"><b>İLGİLİ KURUM YETKİLİSİ:</b><br>${v(r.kurum_yetkili)}<br>${v(r.kurum_yetkili_unvan)}<br><br>İmza:</div></div>
  </div>
  <div class="b-sag">
    <table class="b-tablo"><tr><td>İŞ BİTİMİ<br>TEMİNATI İADESİNE ESAS</td><th class="b-baslik">MUTABAKAT FORMU</th></tr></table>
    ${[1, 2, 3].map((no) => `<div class="b-kutu b-mutabakat"><span class="b-no">${no}</span>
      ${no === 1 ? "……………………………………………………………… Altyapı çalışması teknik kurallarına göre yapılmış olup, teminat iadesi uygundur." :
        no === 2 ? "……………………………………………………………… Altyapı çalışmasında belirtilen eksiklikler tespit edilmiş olup, ………./………./…………… tarihine kadar eksiklikleri gidermek için süre verilmiştir.<br>Ekler: Tespit Tutanağı (Tarih: ………./………./…………… Sayı: ……………) ve Fotoğraflar (…………… adet)." :
        "……………………………………………………………… Altyapı çalışmasında verilen süre ………./………./…………… tarihinde dolmuştur. Yeniden yapılan kontrollerde eksiklikler giderilmiş olup teminat iadesinde sakınca yoktur. / giderilmemiş olup hesap dökümü yapılan miktarın teminat bedelinden kesilmesi uygun görülmüştür.<br>Ekler: Tespit Tutanağı (Tarih: ………./………./…………… Sayı: ……………) ve Fotoğraflar (…………… adet)."}
      <br>Yukarıdaki karar oy çokluğu / birliği ile alınmıştır.
      <div class="b-imzalar">${Array(no === 2 ? 3 : 2).fill(`<div>${v(A.mudurluk)}<br>BÖLGE SORUMLUSU<br>İMZA<br><br><br>………./………./……………</div>`).join("")}</div></div>`).join("")}
    <table class="b-tablo"><tr><th>NOT:</th><td>Yatırılan Teminat: ………./………./…………… tarihi ve …………… sayılı makbuz.<br>İrat: ………./………./…………… tarihi ve …………… sayılı makbuz.</td></tr></table>
  </div>
</div>`;
    const alan = $("#yazdirAlan");
    alan.innerHTML = html;
    document.body.classList.add("yazdiriliyor");
    const bitir = () => { document.body.classList.remove("yazdiriliyor"); alan.innerHTML = ""; window.removeEventListener("afterprint", bitir); };
    window.addEventListener("afterprint", bitir);
    const img = $("img", alan);
    const yaz = () => setTimeout(() => window.print(), 50);
    if (img && !img.complete) { img.onload = yaz; img.onerror = yaz; } else yaz();
  }

  // ---------- poz fiyatları ----------
  function pozEkrani() {
    sablon("t-pozlar");
    const tb = $("#pozSatirlar");
    const satir = (p) => {
      const tr = document.createElement("tr");
      if (p.id) tr.dataset.id = p.id;
      tr.innerHTML = `<td><input class="sira kisa" inputmode="numeric"></td><td><input class="ad"></td><td><input class="fiyat" inputmode="decimal"></td>
        <td><select class="tur"><option value="teminat">Teminat</option><option value="irat">İrat</option></select></td>
        <td class="orta"><input type="checkbox" class="zayiat"></td><td class="orta"><input type="checkbox" class="aktif"></td>`;
      $(".sira", tr).value = p.sira ?? ""; $(".ad", tr).value = p.ad || ""; $(".fiyat", tr).value = p.birim_fiyat ?? "";
      $(".tur", tr).value = p.tur || "teminat"; $(".zayiat", tr).checked = !!p.zayiat; $(".aktif", tr).checked = p.aktif !== false;
      tb.appendChild(tr);
    };
    POZLAR.forEach(satir);
    $("#pozEkle").onclick = () => satir({ sira: POZLAR.length + 1, aktif: true, tur: "teminat" });
    $("#ayarAlanlar").innerHTML = Object.keys(AYAR_ETIKET).map((k) => `<label>${esc(AYAR_ETIKET[k])}<input data-k="${k}" inputmode="decimal" value="${esc(AYAR[k])}"></label>`).join("") +
      Object.keys(AYAR_METIN).map((k) => `<label>${esc(AYAR_METIN[k])}<input data-k="${k}" data-metin="1" value="${esc(AYAR[k] || "")}"></label>`).join("") +
      `<label>DXF koordinat sistemi<select data-k="koordinat" data-metin="1">${Object.keys(KOORDINATLAR).map((k) => `<option value="${k}"${(AYAR.koordinat || "EPSG:5254") === k ? " selected" : ""}>${esc(KOORDINATLAR[k][0])}</option>`).join("")}</select></label>`;
    $("#pozKaydet").onclick = async () => {
      const list = $$("tr", tb).map((tr) => ({
        id: tr.dataset.id ? Number(tr.dataset.id) : undefined, sira: parseInt($(".sira", tr).value, 10) || 0, ad: $(".ad", tr).value.trim(),
        birim_fiyat: H.n($(".fiyat", tr).value), tur: $(".tur", tr).value, zayiat: $(".zayiat", tr).checked, aktif: $(".aktif", tr).checked
      })).filter((p) => p.ad);
      const a = {}; $$("#ayarAlanlar [data-k]").forEach((i) => (a[i.dataset.k] = i.dataset.metin ? i.value.trim() : H.n(i.value)));
      try { await db.pozlarKaydet(list); await db.ayarKaydet(a); await veriYukle(); bildir("Fiyatlar kaydedildi"); pozEkrani(); }
      catch (e) { bildir("Kaydedilemedi: " + e.message, true); }
    };
  }

  // ---------- Excel ----------
  function excelAktar(l) {
    if (!window.XLSX) return bildir("Excel kütüphanesi yüklenemedi (internet bağlantısını kontrol edin).", true);
    l = l.slice().sort((a, b) => (parseInt(a.ruhsat_no, 10) || 1e12) - (parseInt(b.ruhsat_no, 10) || 1e12));
    const ana = l.map((r) => {
      const t = r.toplamlar || {};
      return { "Ruhsat No": parseInt(r.ruhsat_no, 10) || r.ruhsat_no, "Kurum": r.kurum_adi, "İlçe": r.ilce, "Mahalle": r.mahalle, "Cadde/Sokak": r.cadde_sokak, "Kazı Nedeni": r.kazi_nedeni, "Ruhsat Tipi": r.ruhsat_tipi, "Durum": r.durum,
        "Başvuru Tarihi": r.basvuru_tarihi, "Kazı Başlangıç": r.baslangic, "Kazı Bitiş": r.bitis, "Güzergah": r.guzergah,
        "Tranşe Uzunluğu (m)": r.transe_uzunlugu, "Metraj (m²)": t.metraj, "Teminat": t.teminat, "İrat": t.irat,
        "Malzeme Zayiat": t.zayiat, "Harç": t.harc, "Kontrollük": t.kontrolluk, "TOPLAM": t.toplam,
        "Nakit Kısım": nakitTutar(t), "Nakit Ödeme Tipi": r.nakit_odeme_tipi, "Nakit Alındı": r.nakit_alindi ? "Evet" : "Hayır",
        "Teminat Ödeme Tipi": r.teminat_odeme_tipi, "Teminat Alındı": r.teminat_alindi ? "Evet" : "Hayır",
        "AYBİS'e Girildi": r.aybis_girildi ? "Evet" : "Hayır", "AYBİS No": r.aybis_no, "AYBİS Giriş Tarihi": r.aybis_tarihi, "Notlar": r.notlar,
        "Oluşturan": r.olusturan, "Son Güncelleyen": r.guncelleyen };
    });
    const kal = [];
    l.forEach((r) => H.hesapla(r.kalemler || [], r.transe_uzunlugu, hesapAyar(r.harc_muaf)).satirlar.forEach((s) => kal.push({
      "Ruhsat No": r.ruhsat_no, "Kurum": r.kurum_adi, "YFZ": s.poz_ad, "Boy": s.boy, "En": s.en, "Metraj": s.metraj,
      "Birim Fiyat": s.birim_fiyat, "Teminat": s.teminat, "İrat": s.irat, "Zayiat": s.zayiat })));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(ana), "Ruhsatlar");
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(kal), "YFZ Kalemleri");
    XLSX.writeFile(wb, "ruhsat-defteri-" + bugun() + ".xlsx");
  }

  // ---------- yönlendirme ----------
  function git(h) { if (location.hash === h) yonlendir(); else location.hash = h; }
  function yonlendir() {
    const h = location.hash;
    if (!KULLANICI) return h.startsWith("#/kayit") ? kayitEkrani() : girisEkrani();
    const bolum = h.startsWith("#/pozlar") ? "pozlar" : h.startsWith("#/harita") ? "harita" : h.startsWith("#/kullanicilar") ? "kullanicilar" : "liste";
    $$("#menu button[data-git]").forEach((b) => b.classList.toggle("secili", b.dataset.git === bolum));
    const m = h.match(/^#\/ruhsat\/(.+)$/);
    if (m) return formEkrani(decodeURIComponent(m[1]));
    if (bolum === "pozlar" && !kurumMu()) return pozEkrani();
    if (bolum === "kullanicilar" && !kurumMu()) return kullaniciEkrani();
    if (bolum === "harita") return genelHaritaEkrani();
    listeEkrani();
  }

  async function basla() {
    $("#demoUyari").hidden = !db.demo;
    KULLANICI = await db.oturum();
    if (!KULLANICI) return yonlendir();
    try { PROFIL = await db.profil(); } catch (e) { PROFIL = null; }
    if (!PROFIL || (PROFIL.rol !== "ibb" && PROFIL.rol !== "kurum")) { await db.cikis(); KULLANICI = null; return girisEkrani(); }
    document.body.classList.toggle("rol-kurum", kurumMu());
    if (kurumMu() && sessionStorage.getItem("kr_taahhut") !== KULLANICI) return taahhutEkrani();
    try { await veriYukle(); } catch (e) { bildir("Fiyatlar yüklenemedi: " + e.message, true); }
    $("#menu").hidden = false;
    $("#kullanici").textContent = KULLANICI + (kurumMu() ? " · " + (PROFIL.kurum_adi || "") : "");
    if (!kurumMu()) bekleyenSay();
    yonlendir();
  }

  $$("#menu button[data-git]").forEach((b) => (b.onclick = () => git(b.dataset.git === "liste" ? "#/" : "#/" + b.dataset.git)));
  $("#cikis").onclick = async () => { await db.cikis(); sessionStorage.removeItem("kr_taahhut"); KULLANICI = null; PROFIL = null; document.body.classList.remove("rol-kurum"); location.hash = "#/"; girisEkrani(); };
  window.addEventListener("hashchange", yonlendir);
  basla();
  if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});
})();
