// Penyimpanan di perangkat ini saja. Tidak ada data yang dikirim ke server.
import { LANGKAH_AWAL } from './logika.js';

const KUNCI = 'setara-v1';
const awal = () => ({
  langkah: structuredClone(LANGKAH_AWAL),
  tingkat: 3,
  riwayatTingkat: [],
  riwayat: [], // { tanggal, jumlah } kain selesai per hari
  catatan: [], // satu baris per langkah
  pakaiContoh: true,
  hariKerja: [1, 2, 3, 4, 5],
});

export const data = (() => {
  try { return { ...awal(), ...JSON.parse(localStorage.getItem(KUNCI) || '{}') }; } catch { return awal(); }
})();

export function simpan() {
  try { localStorage.setItem(KUNCI, JSON.stringify(data)); return true; } catch { return false; }
}

const buka = new Promise((ya, tidak) => {
  const r = indexedDB.open('setara', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('berkas');
  r.onsuccess = () => ya(r.result);
  r.onerror = () => tidak(r.error);
});
async function toko(mode, kerja) {
  const db = await buka;
  return new Promise((ya, tidak) => {
    const t = db.transaction('berkas', mode);
    const r = kerja(t.objectStore('berkas'));
    t.oncomplete = () => ya(r.result);
    t.onerror = () => tidak(t.error);
  });
}
export const ambilBerkas = (k) => toko('readonly', (s) => s.get(k));
export const taruhBerkas = (k, v) => toko('readwrite', (s) => s.put(v, k));
export const buangBerkas = (k) => toko('readwrite', (s) => s.delete(k));

export async function hapusSemua() {
  localStorage.removeItem(KUNCI);
  await toko('readwrite', (s) => s.clear());
}
