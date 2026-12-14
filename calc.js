// Ruhsat hesaplama (RUHSAT HESAPLAMA 2026.xlsx "HESAPLAMA" sayfasının aynısı)
(function (root) {
  const VARSAYILAN_AYAR = {
    zayiat_orani: 0.12,      // Malzeme zayiat (yıpranma) oranı
    harc_orani: 0.002,       // Harç = (Teminat + İrat) x oran
    k1_ust: 30, k1: 1324.7,  // 0 < tranşe <= 30 m
    k2_ust: 100, k2: 2644.35,// 30 < tranşe <= 100 m
    k3_baz: 2107, k3_birim: 17.58 // 100 m üstü: baz + (tranşe - 100) x birim
  };

  // Excel "POZ FİYATLARI" sayfası + HESAPLAMA sayfasındaki teminat/irat ve zayiat kuralları
  const VARSAYILAN_POZLAR = [
    ["YFZ 01(ASFALT 7+5 CM BİNDER)", 3347, "irat", true],
    ["YFZ 01(ASFALT 7+5 CM BİNDER) T", 3347, "teminat", true],
    ["YFZ 02(Asfalt altı beton)", 875, "teminat", false],
    ["YFZ 03(Kilit Taşı)", 1701, "teminat", true],
    ["YFZ 04 (Stabilize Malzeme)", 1989, "teminat", false],
    ["YFZ 05 (Tuvanen Kum)", 813, "teminat", false],
    ["YFZ 06 (Stabilize Serilmesi)", 1358, "teminat", false],
    ["YFZ 07(Tretuar Beton)", 1522, "teminat", false],
    ["YFZ 07(Tretuar Beton) İRAT", 1522, "irat", true],
    ["YFZ 09(Parke Altı Beton)", 875, "teminat", false],
    ["YFZ 11(Granit Kaplama)", 5059, "teminat", true],
    ["YFZ 11(Granit Kaplama) İRAT", 5059, "irat", true],
    ["YFZ 13(KüpTaş Kaplama)", 3211, "teminat", true],
    ["YFZ 13(KüpTaş Kaplama) İRAT", 3211, "irat", true],
    ["YFZ 14(Andezit Kaplama)", 4396, "teminat", true],
    ["YFZ 14(Andezit Kaplama) İRAT", 4396, "irat", true],
    ["YFZ 20(Yağmur suyu Oluğu)", 1084, "teminat", true],
    ["YFZ 21(Bordür Beton)", 991, "teminat", true],
    ["YFZ 25(Hazır Çim Kaplama)", 633, "teminat", false],
    ["YFZ 26(Yol Çizgisi 1,5mm)", 454, "teminat", false],
    ["YFZ 26(Yol Çizgisi 1,5mm) İRAT", 454, "irat", false],
    ["YFZ 27(Yaya Geçiti 2mm)", 1546, "teminat", true],
    ["YFZ 34(Yol Geçişi Asfalt)", 3347, "irat", true],
    ["YFZ 34(Yol Geçişi Asfalt) T", 3347, "teminat", true],
    ["YFZ 36(Asfalt Kaplama)", 2132, "irat", true],
    ["YFZ 36(Asfalt Kaplama) T", 2132, "teminat", true],
    ["YFZ 37(Kırmataş)", 1358, "teminat", false],
    ["YFZ 39(Minarel Taşlı Kaplama)", 2965, "teminat", true],
    ["YFZ 33 Yatay Delgi", 4705, "teminat", false]
  ].map((p, i) => ({ sira: i + 1, ad: p[0], birim_fiyat: p[1], tur: p[2], zayiat: p[3], aktif: true }));

  const n = (v) => { const x = parseFloat(String(v ?? "").replace(",", ".")); return isFinite(x) ? x : 0; };
  const yuvarla = (x) => Math.round(x * 100) / 100;

  function kontrolluk(transe, a) {
    const L = n(transe);
    if (L <= 0) return 0;
    if (L <= a.k1_ust) return n(a.k1);
    if (L <= a.k2_ust) return n(a.k2);
    return n(a.k3_baz) + (L - n(a.k2_ust)) * n(a.k3_birim);
  }

  // kalemler: [{poz_ad, birim_fiyat, tur, zayiat, boy, en}] (poz bilgisi kaydedildiği andaki haliyle saklanır)
  function hesapla(kalemler, transe, ayar) {
    const a = Object.assign({}, VARSAYILAN_AYAR, ayar || {});
    const satirlar = (kalemler || []).map((k) => {
      const metraj = n(k.boy) * n(k.en);
      const tutar = metraj * n(k.birim_fiyat);
      const teminat = k.tur === "teminat" ? tutar : 0;
      const irat = k.tur === "irat" ? tutar : 0;
      const zayiat = k.zayiat ? tutar * n(a.zayiat_orani) : 0;
      return Object.assign({}, k, { metraj, teminat, irat, zayiat });
    });
    const t = satirlar.reduce((s, r) => ({
      metraj: s.metraj + r.metraj, teminat: s.teminat + r.teminat,
      irat: s.irat + r.irat, zayiat: s.zayiat + r.zayiat
    }), { metraj: 0, teminat: 0, irat: 0, zayiat: 0 });
    t.harc = (t.teminat + t.irat) * n(a.harc_orani);
    t.kontrolluk = kontrolluk(transe, a);
    t.toplam = t.teminat + t.irat + t.zayiat + t.harc + t.kontrolluk;
    Object.keys(t).forEach((k) => (t[k] = yuvarla(t[k])));
    return { satirlar, toplam: t };
  }

  const api = { VARSAYILAN_AYAR, VARSAYILAN_POZLAR, hesapla, kontrolluk, n };
  if (typeof module !== "undefined") module.exports = api; else root.RuhsatHesap = api;
})(this);
