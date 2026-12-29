import * as L from './logika.js';
import { data, simpan, ambilBerkas, taruhBerkas, buangBerkas, hapusSemua } from './simpan.js';
import * as lampu from './lampu.js';
import * as kamera from './kamera.js';

const isi = document.getElementById('isi');
const video = document.getElementById('kamera');
const NAMA_KAIN = { hijau: 'Kain', merah: 'Kain merah', biru: 'Kain biru' };
const hariIni = () => L.keIso(new Date());
const tanggalPanjang = (iso) => L.keTanggal(iso).toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const namaPos = (id) => L.POS.find((p) => p.id === id)?.nama ?? '';

// ---------- alat bantu tampilan ----------
function el(tag, sifat = {}, ...anak) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(sifat)) {
    if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (k in n && k !== 'list') n[k] = v;
    else n.setAttribute(k, v);
  }
  n.append(...anak.flat().filter((a) => a != null && a !== false));
  return n;
}
const tombol = (teks, onclick, kelas = '', lain = {}) => el('button', { type: 'button', className: kelas, onclick, ...lain }, teks);
let jamPesan;
function pesan(teks) {
  document.getElementById('pesan').textContent = teks;
  clearTimeout(jamPesan);
  jamPesan = setTimeout(() => { document.getElementById('pesan').textContent = ''; }, 5000);
}
function simpanAtauPeringatkan() { if (!simpan()) pesan('Penyimpanan penuh. Hapus beberapa foto langkah.'); }

function meja({ pos = null, kain = 'hijau', kedip = false } = {}) {
  const ns = 'http://www.w3.org/2000/svg';
  const s = (t, a, teks) => { const n = document.createElementNS(ns, t); for (const k in a) n.setAttribute(k, a[k]); if (teks) n.textContent = teks; return n; };
  const svg = s('svg', { viewBox: '0 0 720 300', class: 'meja', role: 'img', 'aria-label': pos ? `Lampu menyala di pos ${pos}, ${namaPos(pos)}` : 'Meja kerja dengan enam pos' });
  svg.append(s('rect', { x: 4, y: 4, width: 712, height: 292, rx: 18, class: 'alas' }));
  const titik = [[86, 216], [176, 104], [298, 82], [422, 82], [544, 104], [634, 216]];
  L.POS.forEach((p, i) => {
    const [x, y] = titik[i];
    const g = s('g', { class: p.id === pos ? `menyala ${kain}${kedip ? ' kedip' : ''}` : '' });
    g.append(s('circle', { cx: x, cy: y, r: 74, class: 'cahaya' }), s('rect', { x: x - 48, y: y - 44, width: 96, height: 88, rx: 10, class: 'nampan' }),
      s('text', { x, y: y + 16 }, String(p.id)));
    svg.append(g);
  });
  return svg;
}

// ---------- suara ----------
let pemutar = null;
function diam() { pemutar?.pause(); pemutar = null; window.speechSynthesis?.cancel(); }
async function ucapkan(teks, idLangkah) {
  diam();
  const rekaman = idLangkah ? await ambilBerkas(`suara:${idLangkah}`).catch(() => null) : null;
  if (rekaman) {
    const url = URL.createObjectURL(rekaman);
    pemutar = new Audio(url);
    pemutar.onended = () => URL.revokeObjectURL(url);
    return pemutar.play().catch(() => {});
  }
  if (!window.speechSynthesis) return;
  const u = new SpeechSynthesisUtterance(teks);
  u.lang = 'id-ID'; u.rate = 0.9;
  const suara = speechSynthesis.getVoices().find((v) => v.lang.replace('_', '-').startsWith('id'));
  if (suara) u.voice = suara;
  speechSynthesis.speak(u);
}

// ---------- lampu ----------
function statusLampu() {
  document.getElementById('status-lampu').textContent = lampu.tersambung() ? 'Lampu tersambung' : 'Lampu di layar';
}
lampu.dengarkan({ status: () => { statusLampu(); if (!sesi) gambar(); else if (!lampu.tersambung()) pesan('Lampu terputus. Ikuti lampu di layar.'); }, tombol: (jenis) => { if (sesi) (jenis === 'bantu' ? mintaBantuan() : tekanSelesai()); } });
async function sambungLampu() {
  try { await lampu.sambung(); pesan('Lampu tersambung.'); gambar(); }
  catch (e) { if (e.name !== 'NotFoundError') pesan('Lampu belum tersambung. Pastikan alat menyala dan dekat.'); }
}

// ---------- halaman Kerja ----------
let sesi = null;
let pengintai = null;
let kunciLayar = null;
// Ponsel menghadap ke bawah saat dipakai, jadi layarnya tidak boleh mati di tengah kerja.
async function jagaLayar() {
  if (sesi && document.visibilityState === 'visible') kunciLayar = await navigator.wakeLock?.request('screen').catch(() => null);
}
document.addEventListener('visibilitychange', jagaLayar);

function halamanKerja() {
  const pilihan = el('fieldset', {}, el('legend', {}, 'Berapa kain?'),
    el('label', { className: 'pilih' }, el('input', { type: 'radio', name: 'kain', value: '1', checked: true }), 'Satu kain'),
    el('label', { className: 'pilih' }, el('input', { type: 'radio', name: 'kain', value: '2' }), 'Dua kain bergantian, merah dan biru'));
  return el('div', { className: 'halaman' },
    el('section', { className: 'blok' }, el('h1', {}, 'Ikuti lampunya, satu langkah setiap kali'), meja({ pos: 1 }),
      el('ol', { className: 'daftar-pos' }, L.POS.map((p) => el('li', {}, p.nama))),
      el('p', { className: 'redup' }, `${data.langkah.length} langkah. Tingkat bantuan: ${NAMA_TINGKAT[data.tingkat][0].toLowerCase()}.`)),
    el('section', { className: 'blok' }, pilihan,
      el('div', { className: 'deret' },
        tombol('Mulai kerja', () => mulaiKerja(pilihan.querySelector('input:checked').value === '2'), 'utama', { disabled: !data.langkah.length }),
        lampu.didukung() && !lampu.tersambung() && tombol('Sambungkan lampu', sambungLampu)),
      !lampu.didukung() && el('p', { className: 'redup kecil' }, 'Peramban ini tidak bisa menyambung ke lampu. Lampu tetap tampil di layar. Untuk alatnya, pakai Chrome di Android.')));
}

async function mulaiKerja(duaKain) {
  sesi = { id: new Date().toISOString(), urutan: L.buatUrutan(data.langkah.length, duaKain), i: 0, mulai: Date.now(), dibantu: false, tanya: null, beda: false, tebakan: null };
  document.body.classList.add('bekerja');
  jagaLayar();
  tampilLangkah();
  const ini = sesi;
  try {
    if (await ambilBerkas('model')) {
      pesan('Kamera sedang disiapkan.');
      await kamera.siapkanModel();
      if (sesi !== ini) return; // sesi sudah dihentikan saat model masih dimuat
      await kamera.nyalakan(video);
      if (sesi !== ini) return sesi || kamera.matikan();
      pesan('Kamera siap.');
      let lalu = null;
      pengintai = setInterval(async () => {
        const h = await kamera.kenali(video).catch(() => null);
        if (sesi === ini) sesi.tebakan = L.tenangkan(lalu, h);
        lalu = h;
      }, 600);
    }
  } catch { pesan('Kamera tidak aktif. Tombol tetap bisa dipakai.'); }
}

const sekarang = () => { const u = sesi.urutan[sesi.i]; return { ...u, l: data.langkah[u.langkah] }; };

function tampilLangkah() {
  const { kain, l } = sekarang();
  const b = L.bantuanUntuk(data.tingkat, sesi.dibantu || sesi.tanya === 'beda');
  if (b.lampu) lampu.nyala(l.pos, kain, sesi.tanya === 'beda'); else lampu.padam();
  if (sesi.tanya === 'beda') ucapkan(`Coba cek lagi. Langkah ini di pos ${l.pos}. Kalau sudah benar, tekan tombol.`);
  else if (sesi.tanya === 'tanya') ucapkan('Sudah selesai? Kalau sudah, tekan tombol sekali lagi.');
  else if (b.suara) ucapkan(`${NAMA_KAIN[kain]}. Pos ${l.pos}. ${l.teks}${l.dampingi ? ' Kerjakan bersama pendamping.' : ''}`, l.id);
  else if (l.dampingi) ucapkan('Langkah ini bersama pendamping.');
  gambar();
}

function layarKerja() {
  const { kain, l } = sekarang();
  const b = L.bantuanUntuk(data.tingkat, sesi.dibantu || sesi.tanya === 'beda');
  const judul = sesi.tanya === 'beda' ? 'Coba cek lagi' : sesi.tanya === 'tanya' ? 'Sudah selesai?' : b.lampu ? l.teks : 'Kerjakan langkah berikutnya';
  const dua = sesi.urutan.some((u) => u.kain === 'biru');
  return el('div', { className: 'kerja' },
    el('div', { className: 'kerja-atas' }, dua ? el('p', { className: `tanda-kain ${kain}` }, el('i'), NAMA_KAIN[kain]) : el('p', { className: 'kemajuan redup' }, `Langkah ${sesi.i + 1} dari ${sesi.urutan.length}`),
      tombol('Berhenti', () => { if (confirm('Berhenti bekerja? Kain ini belum dihitung selesai.')) akhiriKerja(); })),
    meja(b.lampu ? { pos: l.pos, kain, kedip: sesi.tanya === 'beda' } : {}),
    el('div', { className: 'perintah', role: 'status' },
      b.lampu && !sesi.tanya && el('p', { className: 'nama-pos' }, `Pos ${l.pos}`),
      b.lampu && !sesi.tanya && l.foto && el('img', { src: l.foto, alt: `Contoh langkah: ${l.teks}` }),
      el('h1', {}, judul),
      sesi.tanya === 'beda' && el('p', {}, `Langkah ini di pos ${l.pos}, ${namaPos(l.pos).toLowerCase()}. Kalau sudah benar, tekan Sudah benar.`),
      !b.lampu && !sesi.tanya && el('p', { className: 'redup' }, 'Tekan Bantu kalau perlu.'),
      l.dampingi && el('p', { className: 'dampingi' }, 'Bersama pendamping')),
    el('div', { className: 'kaki' },
      sesi.tanya ? tombol('Belum', () => { sesi.tanya = null; tampilLangkah(); }) : tombol('Bantu', mintaBantuan),
      tombol(sesi.tanya === 'beda' ? 'Sudah benar' : sesi.tanya ? 'Sudah' : 'Selesai', tekanSelesai, 'utama', { id: 'selesai' })));
}

function mintaBantuan() { sesi.dibantu = true; sesi.tanya = null; tampilLangkah(); }

let tekanTerakhir = 0;
function tekanSelesai() {
  if (!sesi || Date.now() - tekanTerakhir < 400) return; // cegah tekan ganda
  tekanTerakhir = Date.now();
  const { l } = sekarang();
  if (!sesi.tanya) {
    const hasil = L.periksaLangkah({ harapan: l.pos, tebakan: sesi.tebakan?.label, yakin: sesi.tebakan?.yakin, kameraAktif: pengintai !== null });
    if (hasil === 'beda') sesi.beda = true;
    if (hasil !== 'lanjut') { sesi.tanya = hasil; return tampilLangkah(); }
  }
  catatLangkah();
}

function catatLangkah() {
  const { kain, langkah, l } = sekarang();
  const detik = Math.round((Date.now() - sesi.mulai) / 1000);
  data.catatan.push({ waktu: new Date().toISOString(), sesi: sesi.id, kain: kain === 'hijau' ? 'satu' : kain, langkah: langkah + 1, pos: l.pos, detik, beda: sesi.beda, bantuan: sesi.dibantu, tingkat: data.tingkat });
  if (langkah === data.langkah.length - 1) {
    const h = data.riwayat.find((r) => r.tanggal === hariIni());
    if (h) h.jumlah += 1; else data.riwayat.push({ tanggal: hariIni(), jumlah: 1 });
  }
  simpanAtauPeringatkan();
  Object.assign(sesi, { i: sesi.i + 1, mulai: Date.now(), dibantu: false, tanya: null, beda: false });
  if (sesi.i < sesi.urutan.length) return tampilLangkah();
  lampu.rayakan();
  ucapkan('Selesai. Kain sudah jadi.');
  akhiriKerja();
  pesan('Selesai. Kain sudah jadi.');
}

function akhiriKerja() {
  if (sesi && sesi.i < sesi.urutan.length) { lampu.padam(); diam(); }
  clearInterval(pengintai); pengintai = null; sesi = null;
  kunciLayar?.release(); kunciLayar = null;
  kamera.matikan();
  document.body.classList.remove('bekerja');
  gambar();
}

// ---------- halaman Ajarkan ----------
let rekamContoh = null; // { mulai, hasil: [] }
let latihTerbuka = false;
let sibuk = false;
let perekam = null;

function layarKamera() {
  const v = el('video', { className: 'pandang', muted: true, playsInline: true, autoplay: true });
  v.srcObject = video.srcObject;
  // Kotak bantu: di sinilah pengenal mencari kain, jadi keenam nampan harus masuk ke kotaknya.
  return el('div', { className: 'bingkai' }, v, kamera.KOTAK.map((k, i) => el('span', { style: `left:${k.x * 100}%;top:${k.y * 100}%;width:${k.lebar * 100}%;height:${k.tinggi * 100}%` }, String(i + 1))));
}
async function bukaKamera() {
  try { await kamera.nyalakan(video); return true; }
  catch (e) { pesan(e.name === 'NotAllowedError' ? 'Izin kamera ditolak. Izinkan kamera di pengaturan peramban.' : e.name === 'NotFoundError' ? 'Kamera tidak ditemukan.' : e.message); return false; }
}

function halamanAjarkan() {
  return el('div', { className: 'halaman' },
    el('section', { className: 'blok' }, el('h1', {}, 'Ajarkan urutan kerjanya'),
      el('p', {}, 'Kerjakan satu contoh di depan kamera. Tekan Tandai langkah setiap kali satu langkah selesai. Yang disimpan hanya satu foto per langkah, bukan video.'),
      rekamContoh
        ? [layarKamera(), el('p', { className: 'kemajuan', role: 'status' }, `${rekamContoh.hasil.length} langkah ditandai`),
          el('div', { className: 'deret' }, tombol('Tandai langkah', tandaiLangkah, 'utama'), tombol('Selesai merekam', selesaiMerekam))]
        : el('div', { className: 'deret' }, tombol('Rekam contoh kerja', async () => { if (await bukaKamera()) { latihTerbuka = false; rekamContoh = { hasil: [] }; gambar(); } }, 'utama'))),
    el('section', { className: 'blok' }, el('h2', {}, `Urutan sekarang: ${data.langkah.length} langkah`),
      el('p', { className: 'redup' }, 'Pakai kalimat pendek. Suara pendamping yang sudah dikenal pekerja lebih baik daripada suara mesin.'),
      el('ol', { className: 'langkah' }, data.langkah.map(barisLangkah)),
      el('div', { className: 'deret' }, tombol('Tambah langkah', () => { data.langkah.push({ id: `l${Date.now()}`, pos: 1, teks: 'Langkah baru.', dampingi: false }); simpanAtauPeringatkan(); gambar(); }),
        tombol('Pakai urutan batik ciprat', async () => { if (confirm('Ganti semua langkah dengan urutan awal?')) { await buangSuara(); data.langkah = structuredClone(L.LANGKAH_AWAL); simpanAtauPeringatkan(); gambar(); } }))),
    bagianLatih());
}
const buangSuara = () => Promise.all(data.langkah.map((l) => buangBerkas(`suara:${l.id}`)));

function tandaiLangkah() {
  const n = rekamContoh.hasil.length;
  rekamContoh.hasil.push({ id: `l${Date.now()}`, pos: L.LANGKAH_AWAL[n]?.pos ?? 1, teks: L.LANGKAH_AWAL[n]?.teks ?? 'Langkah baru.', dampingi: L.LANGKAH_AWAL[n]?.dampingi ?? false, foto: kamera.potret(video) });
  gambar();
}
async function selesaiMerekam() {
  const { hasil } = rekamContoh;
  if (hasil.length && confirm(`Ganti urutan lama dengan ${hasil.length} langkah ini?`)) { await buangSuara(); data.langkah = hasil; simpanAtauPeringatkan(); pesan('Urutan baru disimpan. Periksa kalimat dan posnya.'); }
  rekamContoh = null; kamera.matikan(); gambar();
}

function barisLangkah(l, i) {
  const ubah = (k) => (e) => { l[k] = k === 'dampingi' ? e.target.checked : k === 'pos' ? Number(e.target.value) : e.target.value.trim() || l[k]; simpanAtauPeringatkan(); };
  const suara = el('span', { className: 'redup kecil' });
  ambilBerkas(`suara:${l.id}`).then((s) => { suara.textContent = s ? 'Suara pendamping tersimpan' : 'Memakai suara mesin'; }).catch(() => {});
  const rekam = tombol(perekam?.id === l.id ? 'Berhenti merekam' : 'Rekam suara', () => rekamSuara(l), '', { disabled: Boolean(perekam && perekam.id !== l.id) });
  return el('li', { className: 'baris-langkah' },
    el('div', { className: 'blok' }, el('strong', {}, `Langkah ${i + 1}`), l.foto && el('img', { src: l.foto, alt: `Foto langkah ${i + 1}` })),
    el('div', { className: 'blok' },
      el('div', { className: 'isian' },
        el('label', {}, 'Kalimat', el('input', { type: 'text', value: l.teks, maxLength: 60, onchange: ubah('teks') })),
        el('label', {}, 'Pos', el('select', { onchange: ubah('pos') }, L.POS.map((p) => el('option', { value: p.id, selected: p.id === l.pos }, `${p.id}. ${p.nama}`))))),
      el('label', { className: 'pilih' }, el('input', { type: 'checkbox', checked: l.dampingi, onchange: ubah('dampingi') }), 'Bahan panas atau kimia, harus bersama pendamping'),
      el('div', { className: 'deret' }, rekam, tombol('Dengarkan', () => ucapkan(`Pos ${l.pos}. ${l.teks}`, l.id)),
        tombol('Hapus', async () => { if (confirm(`Hapus langkah ${i + 1}?`)) { await buangBerkas(`suara:${l.id}`); data.langkah.splice(i, 1); simpanAtauPeringatkan(); gambar(); } }), suara)));
}

async function rekamSuara(l) {
  if (perekam) return perekam.alat.stop();
  try {
    const aliran = await navigator.mediaDevices.getUserMedia({ audio: true });
    const alat = new MediaRecorder(aliran);
    const potongan = [];
    alat.ondataavailable = (e) => potongan.push(e.data);
    alat.onstop = async () => {
      clearTimeout(perekam?.jam); perekam = null;
      aliran.getTracks().forEach((t) => t.stop());
      await taruhBerkas(`suara:${l.id}`, new Blob(potongan, { type: alat.mimeType }));
      pesan('Suara disimpan.'); gambar();
    };
    alat.start();
    perekam = { id: l.id, alat, jam: setTimeout(() => alat.state === 'recording' && alat.stop(), 8000) };
    gambar();
  } catch { pesan('Mikrofon tidak bisa dipakai. Periksa izinnya.'); }
}

function bagianLatih() {
  const isiLatih = [];
  if (latihTerbuka) {
    const n = kamera.jumlahContoh();
    const hasil = el('p', { className: 'kemajuan', role: 'status' }, kamera.siapMengenali() ? 'Letakkan kain untuk mencoba.' : 'Ambil minimal 5 foto tiap keadaan untuk mencoba. Targetnya 30.');
    const jam = setInterval(async () => {
      if (!hasil.isConnected) return clearInterval(jam);
      const h = await kamera.kenali(video).catch(() => null);
      if (h) hasil.textContent = h.yakin < L.AMBANG_YAKIN ? 'Belum yakin' : `Terlihat: ${h.label === 'kosong' ? 'tidak ada kain' : `pos ${h.label}`} (${Math.round(h.yakin * 100)}%)`;
    }, 700);
    isiLatih.push(layarKamera(), hasil,
      el('div', { className: 'contoh' }, kamera.KEADAAN.map((k) => tombol([k === 'kosong' ? 'Tidak ada kain' : `Kain di pos ${k}`, el('span', {}, `${n[k]} dari 30 foto`)], async () => {
        if (sibuk) return; sibuk = true;
        try { await kamera.tambahContoh(video, k); } catch { pesan('Foto gagal disimpan.'); } finally { sibuk = false; }
        gambar();
      }))),
      el('div', { className: 'deret' }, tombol('Tutup kamera', () => { latihTerbuka = false; kamera.matikan(); gambar(); }),
        tombol('Hapus semua foto latih', async () => { if (confirm('Hapus semua foto latih?')) { await kamera.hapusContoh(); gambar(); } })));
  }
  return el('section', { className: 'blok' }, el('h2', {}, 'Latih kamera mengenali posisi kain'),
    el('p', {}, 'Geser dudukan ponsel sampai keenam nampan masuk ke kotaknya. Lalu letakkan satu kain dan tekan tombol posnya untuk mengambil satu foto. Geser kain dan ubah cahaya di antara foto.'),
    latihTerbuka ? isiLatih : el('div', { className: 'deret' }, tombol(sibuk ? 'Menyiapkan…' : 'Buka kamera', async () => {
      sibuk = true; gambar();
      try { if (await bukaKamera()) { await kamera.siapkanModel(); latihTerbuka = true; } } catch (e) { pesan(e.message); kamera.matikan(); }
      sibuk = false; gambar();
    }, '', { disabled: sibuk || Boolean(rekamContoh) })));
}

// ---------- halaman Pendamping ----------
const NAMA_TINGKAT = { 3: ['Lampu dan suara', 'Untuk urutan yang baru dipelajari.'], 2: ['Lampu saja', 'Untuk urutan yang sudah dikenal.'], 1: ['Mandiri', 'Lampu muncul saat pekerja menekan Bantu, atau saat kamera melihat kain di pos lain.'] };

function halamanPendamping() {
  const terakhir = data.catatan.slice(-data.langkah.length * 3);
  const r = L.ringkas(terakhir);
  const setuju = ['Pendamping setuju', 'Pekerja sudah ditanya dan setuju'].map((t) => el('label', { className: 'pilih' }, el('input', { type: 'checkbox', onchange: () => perbarui() }), t));
  const pilihan = [3, 2, 1].map((t) => el('label', { className: 'pilih' }, el('input', { type: 'radio', name: 'tingkat', value: t, checked: t === data.tingkat, onchange: () => perbarui() }), el('span', {}, el('strong', {}, NAMA_TINGKAT[t][0]), el('br'), NAMA_TINGKAT[t][1])));
  const dipilih = () => Number(pilihan.map((p) => p.querySelector('input')).find((i) => i.checked).value);
  const ganti = tombol('Ganti tingkat bantuan', () => {
    data.riwayatTingkat.push({ tanggal: hariIni(), dari: data.tingkat, ke: dipilih() });
    data.tingkat = dipilih(); simpanAtauPeringatkan(); pesan(`Tingkat bantuan sekarang: ${NAMA_TINGKAT[data.tingkat][0].toLowerCase()}.`); gambar();
  }, 'utama', { disabled: true });
  const perbarui = () => { ganti.disabled = dipilih() === data.tingkat || !setuju.every((s) => s.querySelector('input').checked); };
  return el('div', { className: 'halaman' },
    el('section', { className: 'blok' }, el('h1', {}, 'Atur bantuan bersama pekerja'),
      el('p', {}, 'SETARA tidak pernah mengubah tingkat bantuan sendiri. Langkah dengan bahan panas atau kimia tetap didampingi di semua tingkat.'),
      el('fieldset', {}, el('legend', {}, 'Tingkat bantuan'), pilihan), el('fieldset', {}, el('legend', {}, 'Persetujuan'), setuju), el('div', { className: 'deret' }, ganti)),
    el('section', { className: 'blok' }, el('h2', {}, 'Catatan kerja terakhir'),
      r.langkah ? el('div', { className: 'gulir' }, el('table', {}, el('tbody', {},
        [['Langkah tercatat', r.langkah], ['Kamera melihat pos berbeda', r.beda], ['Meminta bantuan', r.bantuan], ['Rata-rata per langkah', `${r.detik} detik`]].map(([a, b]) => el('tr', {}, el('th', { scope: 'row' }, a), el('td', {}, String(b)))))))
        : el('p', { className: 'redup' }, 'Belum ada catatan. Catatan muncul setelah satu langkah selesai.'),
      el('p', { className: 'redup' }, 'Catatan ini untuk memilih bantuan yang pas. Jangan dipakai untuk memotong upah atau membandingkan pekerja.'),
      el('div', { className: 'deret' }, tombol('Unduh catatan (CSV)', unduhCatatan, '', { disabled: !data.catatan.length }),
        tombol('Hapus semua data', async () => { if (confirm('Hapus semua langkah, suara, foto latih, dan catatan di perangkat ini?')) { await hapusSemua(); location.reload(); } }))),
    el('section', { className: 'blok' }, el('h2', {}, 'Lampu meja'),
      el('p', {}, lampu.tersambung() ? 'Lampu tersambung. Tekan nomor untuk mencoba.' : 'Lampu belum tersambung. Saat ini lampu tampil di layar.'),
      el('div', { className: 'deret' }, lampu.tersambung() ? [L.POS.map((p) => tombol(String(p.id), () => lampu.nyala(p.id, 'hijau'), '', { ariaLabel: `Nyalakan pos ${p.id}` })), tombol('Padamkan', lampu.padam), tombol('Putuskan', lampu.putus)]
        : tombol('Sambungkan lampu', sambungLampu, '', { disabled: !lampu.didukung() }))));
}
function unduhCatatan() {
  const a = el('a', { href: URL.createObjectURL(new Blob([L.keCsv(data.catatan)], { type: 'text/csv' })), download: `catatan-setara-${hariIni()}.csv` });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// ---------- halaman Pesanan ----------
const CONTOH = [4, 5, 2, 3, 4, 3, 2, 5, 4, 3].map((jumlah) => ({ jumlah }));
const HARI = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const pesanan = { jumlah: 20, antrean: 0, mulai: hariIni(), diminta: '' };

function halamanPesanan() {
  const hasil = el('div', { className: 'blok', role: 'status' });
  const hitung = () => hasil.replaceChildren(...hasilPesanan());
  const isian = (nama, k, sifat) => el('label', {}, nama, el('input', { value: pesanan[k], oninput: (e) => { pesanan[k] = e.target.value; hitung(); }, ...sifat }));
  hitung();
  return el('div', { className: 'halaman' },
    el('section', { className: 'blok' }, el('h1', {}, 'Tenggat yang mengikuti kecepatan pekerja'),
      el('label', { className: 'pilih' }, el('input', { type: 'checkbox', checked: data.pakaiContoh, onchange: (e) => { data.pakaiContoh = e.target.checked; simpanAtauPeringatkan(); hitung(); } }), 'Pakai data simulasi')),
    el('section', { className: 'blok' },
      el('div', { className: 'isian' }, isian('Jumlah pesanan (lembar)', 'jumlah', { type: 'number', min: 1, inputMode: 'numeric' }), isian('Pesanan yang masih antre (lembar)', 'antrean', { type: 'number', min: 0, inputMode: 'numeric' }),
        isian('Mulai dikerjakan', 'mulai', { type: 'date' }), isian('Tanggal yang diminta pelanggan', 'diminta', { type: 'date' })),
      el('fieldset', {}, el('legend', {}, 'Hari kerja'), el('div', { className: 'deret' }, HARI.map((h, i) => el('label', { className: 'pilih' }, el('input', { type: 'checkbox', checked: data.hariKerja.includes(i), onchange: (e) => { data.hariKerja = e.target.checked ? [...data.hariKerja, i] : data.hariKerja.filter((x) => x !== i); simpanAtauPeringatkan(); hitung(); } }), h))))),
    hasil);
}
function hasilPesanan() {
  const riwayat = data.pakaiContoh ? CONTOH : data.riwayat.slice(-10);
  const tanda = data.pakaiContoh ? el('p', { className: 'simulasi' }, 'Simulasi, bukan data nyata') : null;
  const t = L.hitungTenggat({ ...pesanan, jumlah: Number(pesanan.jumlah), riwayat, hariKerja: data.hariKerja });
  if (!t) return [tanda, el('p', {}, L.kecepatan(riwayat) ? 'Isi jumlah pesanan, tanggal mulai, dan minimal satu hari kerja.' : `Data belum cukup. Perlu catatan minimal ${L.MINIMAL_HARI} hari kerja; sekarang ada ${riwayat.length}.`)].filter(Boolean);
  const angka = (n) => n.toLocaleString('id-ID', { maximumFractionDigits: 1 });
  const teks = `Pesanan ${pesanan.jumlah} lembar batik ciprat siap mulai ${tanggalPanjang(t.tanggalAman)}.`;
  return [tanda,
    el('div', { className: 'tenggat' }, el('span', {}, 'Tenggat yang bisa dijanjikan'), el('strong', {}, tanggalPanjang(t.tanggalAman)),
      el('span', { className: 'redup' }, `${t.hariAman} hari kerja, dihitung dari hari-hari yang lebih lambat (${angka(t.laju.aman)} lembar per hari).`)),
    el('p', {}, `Pada hari biasa, pekerja menyelesaikan ${angka(t.laju.biasa)} lembar. Dengan laju itu, pesanan selesai ${tanggalPanjang(t.tanggalBiasa)}.`),
    pesanan.diminta && (t.sanggup ? el('p', {}, el('strong', {}, 'Tanggal pelanggan bisa dipenuhi.'))
      : el('p', {}, el('strong', {}, 'Tanggal pelanggan terlalu dekat.'), ` Tawarkan tanggal di atas, atau terima ${t.jumlahSanggup} lembar untuk tanggal itu.`)),
    el('div', { className: 'deret' }, tombol('Salin kalimat pre-order', () => navigator.clipboard.writeText(teks).then(() => pesan('Kalimat disalin.'), () => pesan(teks)))),
  ].filter(Boolean);
}

// ---------- perpindahan halaman ----------
const HALAMAN = { kerja: halamanKerja, ajarkan: halamanAjarkan, pendamping: halamanPendamping, pesanan: halamanPesanan };
const halamanAktif = () => (location.hash.slice(1) in HALAMAN ? location.hash.slice(1) : 'kerja');
function gambar() {
  const y = scrollY;
  isi.replaceChildren(sesi ? layarKerja() : HALAMAN[halamanAktif()]());
  for (const a of document.querySelectorAll('.menu a')) a.toggleAttribute('aria-current', a.hash === `#${halamanAktif()}`);
  statusLampu();
  scrollTo(0, sesi ? 0 : y);
}
addEventListener('hashchange', () => {
  if (sesi) return akhiriKerja();
  diam(); rekamContoh = null; latihTerbuka = false; if (kamera.menyala()) kamera.matikan();
  gambar(); scrollTo(0, 0); isi.focus({ preventScroll: true });
});
addEventListener('pagehide', () => { lampu.padam(); kamera.matikan(); });
gambar();
