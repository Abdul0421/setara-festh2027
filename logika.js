// Aturan inti SETARA. Berkas ini tidak menyentuh layar, jadi bisa diuji terpisah (lihat uji-logika.mjs).

export const POS = [
  { id: 1, nama: 'Warna dasar' },
  { id: 2, nama: 'Water glass' },
  { id: 3, nama: 'Motif malam' },
  { id: 4, nama: 'Warna kedua' },
  { id: 5, nama: 'Bilas' },
  { id: 6, nama: 'Rebus' },
];

// 7 langkah di 6 pos: water glass didatangi dua kali.
// dampingi = langkah dengan bahan panas atau kimia, selalu dikerjakan bersama pendamping.
export const LANGKAH_AWAL = [
  { id: 'l1', pos: 1, teks: 'Celupkan kain ke warna dasar.', dampingi: false },
  { id: 'l2', pos: 2, teks: 'Kunci warna dengan water glass.', dampingi: true },
  { id: 'l3', pos: 3, teks: 'Cipratkan malam ke kain.', dampingi: true },
  { id: 'l4', pos: 4, teks: 'Celupkan kain ke warna kedua.', dampingi: false },
  { id: 'l5', pos: 2, teks: 'Kunci warna sekali lagi.', dampingi: true },
  { id: 'l6', pos: 5, teks: 'Bilas kain dengan air.', dampingi: false },
  { id: 'l7', pos: 6, teks: 'Rebus kain sampai malam lepas.', dampingi: true },
];

export const AMBANG_YAKIN = 0.8;
const JEDA_KAIN_KEDUA = 3; // kain biru mulai setelah kain merah selesai 3 langkah

export function buatUrutan(jumlahLangkah, duaKain) {
  const satu = (kain) => Array.from({ length: jumlahLangkah }, (_, i) => ({ kain, langkah: i }));
  if (!duaKain) return satu('hijau');
  const merah = satu('merah');
  const biru = satu('biru');
  const urutan = merah.splice(0, JEDA_KAIN_KEDUA);
  while (merah.length || biru.length) {
    if (biru.length) urutan.push(biru.shift());
    if (merah.length) urutan.push(merah.shift());
  }
  return urutan;
}

// Tingkat 3: lampu dan suara. Tingkat 2: lampu saja. Tingkat 1: mandiri, bantuan muncul jika diminta.
export function bantuanUntuk(tingkat, dimintaBantuan = false) {
  if (dimintaBantuan || tingkat === 3) return { lampu: true, suara: true };
  if (tingkat === 2) return { lampu: true, suara: false };
  return { lampu: false, suara: false };
}

// Kamera hanya memberi pendapat. Keputusan akhir tetap pada tombol yang ditekan pekerja.
export function periksaLangkah({ harapan, tebakan, yakin, kameraAktif }) {
  if (!kameraAktif) return 'lanjut';
  if (tebakan == null || !(yakin >= AMBANG_YAKIN)) return 'tanya';
  return String(tebakan) === String(harapan) ? 'lanjut' : 'beda';
}

// Gawang ponsel bisa goyang saat meja tersenggol. Tebakan baru dipercaya jika dua gambar berturut-turut sama.
export function tenangkan(sebelum, sesudah) {
  if (!sebelum || !sesudah) return null;
  if (sebelum.label !== sesudah.label) return { label: sesudah.label, yakin: 0 };
  return { label: sesudah.label, yakin: Math.min(sebelum.yakin, sesudah.yakin) };
}

function persentil(urut, p) {
  const i = (urut.length - 1) * p;
  const bawah = Math.floor(i);
  const atas = Math.ceil(i);
  return urut[bawah] + (urut[atas] - urut[bawah]) * (i - bawah);
}

export const MINIMAL_HARI = 3;

export function kecepatan(riwayat) {
  const nilai = riwayat.map((r) => Number(r.jumlah)).filter((n) => Number.isFinite(n) && n >= 0).sort((a, b) => a - b);
  const total = nilai.reduce((a, b) => a + b, 0);
  if (nilai.length < MINIMAL_HARI || total === 0) return null;
  const rata = total / nilai.length;
  return { biasa: persentil(nilai, 0.5) || rata, aman: persentil(nilai, 0.25) || Math.min(rata, persentil(nilai, 0.5) || rata), hari: nilai.length };
}

export const keTanggal = (iso) => { const [t, b, h] = iso.split('-').map(Number); return new Date(t, b - 1, h, 12); };
export const keIso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// Hari pertama kerja dihitung sebagai hari ke-1. hariKerja memakai angka getDay(): 0 = Minggu.
export function tambahHariKerja(mulaiIso, jumlahHari, hariKerja) {
  if (!hariKerja.length || jumlahHari < 1) return null;
  const d = keTanggal(mulaiIso);
  let sisa = jumlahHari;
  for (;;) {
    if (hariKerja.includes(d.getDay()) && --sisa === 0) return keIso(d);
    d.setDate(d.getDate() + 1);
  }
}

// Tenggat mengikuti kecepatan nyata: "aman" memakai hari-hari yang lebih lambat (kuartil bawah).
export function hitungTenggat({ jumlah, antrean = 0, riwayat, hariKerja, mulai, diminta }) {
  const laju = kecepatan(riwayat);
  if (!laju || !(jumlah > 0) || !hariKerja.length || !mulai) return null;
  const beban = Number(jumlah) + Math.max(0, Number(antrean) || 0);
  const hariBiasa = Math.ceil(beban / laju.biasa);
  const hariAman = Math.ceil(beban / laju.aman);
  const hasil = {
    laju, hariBiasa, hariAman,
    tanggalBiasa: tambahHariKerja(mulai, hariBiasa, hariKerja),
    tanggalAman: tambahHariKerja(mulai, hariAman, hariKerja),
  };
  if (diminta) {
    hasil.sanggup = hasil.tanggalAman <= diminta;
    let hari = 0;
    for (const d = keTanggal(mulai); keIso(d) <= diminta; d.setDate(d.getDate() + 1)) if (hariKerja.includes(d.getDay())) hari++;
    hasil.jumlahSanggup = Math.max(0, Math.floor(hari * laju.aman) - Math.max(0, Number(antrean) || 0));
  }
  return hasil;
}

export function ringkas(catatan) {
  return {
    langkah: catatan.length,
    beda: catatan.filter((c) => c.beda).length,
    bantuan: catatan.filter((c) => c.bantuan).length,
    detik: catatan.length ? Math.round(catatan.reduce((a, c) => a + c.detik, 0) / catatan.length) : 0,
  };
}

export function keCsv(catatan) {
  const kolom = ['waktu', 'sesi', 'kain', 'langkah', 'pos', 'detik', 'beda', 'bantuan', 'tingkat'];
  const sel = (v) => { const s = String(v ?? ''); return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return '\ufeff' + [kolom.join(';'), ...catatan.map((c) => kolom.map((k) => sel(typeof c[k] === 'boolean' ? (c[k] ? 1 : 0) : c[k])).join(';'))].join('\r\n');
}
