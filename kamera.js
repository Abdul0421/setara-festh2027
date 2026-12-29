// Pengenal posisi kain. MobileNet (model siap pakai) mengubah gambar tiap nampan menjadi ciri,
// lalu lapisan kecil yang dilatih dari foto Anda sendiri memutuskan nampan mana yang berisi kain.
// Semua dihitung di perangkat ini.
import { ambilBerkas, taruhBerkas, buangBerkas } from './simpan.js';

const SKRIP = [
  'https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.22.0/dist/tf.min.js',
  'https://cdn.jsdelivr.net/npm/@tensorflow-models/mobilenet@2.1.1/dist/mobilenet.min.js',
];
export const KEADAAN = ['1', '2', '3', '4', '5', '6', 'kosong'];

// Titik tengah keenam nampan di gambar kamera (0 sampai 1), dihitung dari model 3D meja.
const TENGAH = [[0.131, 0.696], [0.234, 0.504], [0.41, 0.433], [0.59, 0.433], [0.766, 0.504], [0.869, 0.696]];
const LEBAR = 0.24, TINGGI = 0.32; // kotak persegi pada gambar 4:3
export const KOTAK = TENGAH.map(([x, y]) => ({ x: x - LEBAR / 2, y: y - TINGGI / 2, lebar: LEBAR, tinggi: TINGGI }));

let aliran = null;
let model = null;
let memuat = null;
let contoh = {}; // label -> tensor [jumlah foto, ciri keenam kotak]
let otak = null; // hasil latihan; null berarti perlu dilatih lagi
let melatih = null;

const muatSkrip = (src) => new Promise((ya, tidak) => {
  const s = document.createElement('script');
  s.src = src; s.onload = ya; s.onerror = () => tidak(new Error('Gagal mengunduh pustaka AI. Periksa internet.'));
  document.head.append(s);
});

export async function siapkanModel() {
  memuat ??= (async () => {
    for (const s of SKRIP) await muatSkrip(s);
    model = await mobilenet.load({ version: 2, alpha: 0.5 });
    const panjang = tf.tidy(() => ciriNampan(tf.zeros([480, 640, 3])).shape[1]);
    const tersimpan = await ambilBerkas('model');
    if (!tersimpan) return;
    // Foto latih dari versi lama ukurannya lain dan tidak bisa dipakai lagi.
    if (Object.values(tersimpan).some(({ bentuk }) => bentuk[1] !== panjang)) return buangBerkas('model');
    contoh = Object.fromEntries(Object.entries(tersimpan).map(([k, { nilai, bentuk }]) => [k, tf.tensor2d(nilai, bentuk)]));
  })().catch((e) => { memuat = null; throw e; });
  return memuat;
}

function ciriNampan(foto) {
  const kotak = KOTAK.map((k) => [k.y, k.x, k.y + k.tinggi, k.x + k.lebar]);
  const potongan = tf.image.cropAndResize(foto.toFloat().expandDims(0), kotak, KOTAK.map(() => 0), [224, 224]);
  return model.infer(potongan, true).reshape([1, -1]);
}
const ambilCiri = (video) => tf.tidy(() => ciriNampan(tf.browser.fromPixels(video)));

export async function nyalakan(video) {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('Kamera hanya bisa dipakai lewat HTTPS atau localhost.');
  aliran ??= await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: 640, height: 480 }, audio: false });
  video.srcObject = aliran;
  await video.play();
}
export function matikan() { aliran?.getTracks().forEach((t) => t.stop()); aliran = null; }
export const menyala = () => aliran !== null;

export function jumlahContoh() { return Object.fromEntries(KEADAAN.map((k) => [k, contoh[k]?.shape[0] ?? 0])); }
export const siapMengenali = () => KEADAAN.every((k) => jumlahContoh()[k] >= 5);

async function simpanModel() {
  const isi = {};
  for (const [k, t] of Object.entries(contoh)) isi[k] = { nilai: await t.data(), bentuk: t.shape };
  await taruhBerkas('model', isi);
}
function lupakanLatihan() { if (otak) tf.dispose(Object.values(otak)); otak = null; }
export async function tambahContoh(video, label) {
  const ciri = ambilCiri(video);
  const lama = contoh[label];
  contoh[label] = lama ? tf.concat([lama, ciri]) : ciri;
  if (lama) tf.dispose([lama, ciri]);
  lupakanLatihan();
  await simpanModel();
}
export async function hapusContoh() { tf.dispose(Object.values(contoh)); contoh = {}; lupakanLatihan(); await buangBerkas('model'); }

const nilaiPos = (x, { rata, sebar, bobot, geser }) => x.sub(rata).div(sebar).reshape([-1, KOTAK.length, bobot.shape[2]]).mul(bobot).sum(2).add(geser);

// Tiap kotak belajar membedakan "ada kain" dan "tidak ada kain" dari foto yang sudah diambil.
async function latih() {
  const label = KEADAAN.flatMap((k) => Array(jumlahContoh()[k]).fill(k));
  const x = tf.concat(KEADAAN.map((k) => contoh[k]));
  const benar = tf.tensor2d(label.map((k) => KOTAK.map((_, i) => Number(k === String(i + 1)))));
  const berat = tf.tidy(() => benar.mul(KOTAK.length - 1).add(1)); // foto "ada kain" lebih sedikit, jadi bobotnya lebih besar
  const rata = tf.tidy(() => x.mean(0, true));
  const sebar = tf.tidy(() => x.sub(rata).square().mean(0, true).sqrt().add(0.05));
  const bobot = tf.variable(tf.zeros([1, KOTAK.length, x.shape[1] / KOTAK.length]));
  const geser = tf.variable(tf.zeros([1, KOTAK.length]));
  const calon = { rata, sebar, bobot, geser };
  const alat = tf.train.adam(0.003);
  for (let i = 0; i < 120; i++) {
    alat.minimize(() => tf.losses.sigmoidCrossEntropy(benar, nilaiPos(x, calon), berat).add(bobot.square().sum().mul(0.002)), false, [bobot, geser]);
    if (i % 10 === 9) await tf.nextFrame(); // beri kesempatan layar tetap bergerak
  }
  alat.dispose(); tf.dispose([x, benar, berat]);
  return calon;
}

export async function kenali(video) {
  if (!model || !siapMengenali() || video.readyState < 2) return null;
  if (!otak) {
    const dipakai = contoh, jumlah = JSON.stringify(jumlahContoh());
    melatih ??= latih().then((o) => { if (dipakai === contoh && jumlah === JSON.stringify(jumlahContoh())) otak = o; else tf.dispose(Object.values(o)); }).finally(() => { melatih = null; });
    await melatih;
    if (!otak) return null;
  }
  const p = tf.tidy(() => nilaiPos(ambilCiri(video), otak).sigmoid());
  const nilai = await p.data(); p.dispose();
  const ada = Math.max(...nilai);
  return ada >= 0.5 ? { label: String(nilai.indexOf(ada) + 1), yakin: ada } : { label: 'kosong', yakin: 1 - ada };
}

export function potret(video, lebar = 320) {
  const k = document.createElement('canvas');
  k.width = lebar; k.height = Math.round(lebar * video.videoHeight / video.videoWidth) || 240;
  k.getContext('2d').drawImage(video, 0, 0, k.width, k.height);
  return k.toDataURL('image/jpeg', 0.6);
}
