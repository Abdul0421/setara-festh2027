// Sambungan ke lampu ESP32 lewat Web Bluetooth (Chrome di Android atau laptop, lewat HTTPS atau localhost).
// Kode UUID harus sama dengan di ../alat/setara/setara.ino.
const LAYANAN = '5e7a0001-8b1d-4c2e-9f3a-2f6d1c0a7b10';
const PERINTAH = '5e7a0002-8b1d-4c2e-9f3a-2f6d1c0a7b10';
const TOMBOL = '5e7a0003-8b1d-4c2e-9f3a-2f6d1c0a7b10';
const WARNA = { hijau: 0, merah: 1, biru: 2 };

let perintah = null;
let perangkat = null;
let antre = Promise.resolve();
const pendengar = { tombol: () => {}, status: () => {} };

export const didukung = () => 'bluetooth' in navigator;
export const tersambung = () => perintah !== null;
export function dengarkan(f) { Object.assign(pendengar, f); }

function kirim(byte) {
  // Bluetooth hanya melayani satu perintah pada satu waktu, jadi perintah diantrekan.
  antre = antre.then(() => perintah?.writeValueWithResponse(Uint8Array.from(byte))).catch(() => {});
  return antre;
}

export async function sambung() {
  perangkat = await navigator.bluetooth.requestDevice({ filters: [{ services: [LAYANAN] }] });
  perangkat.addEventListener('gattserverdisconnected', () => { perintah = null; pendengar.status(); }, { once: true });
  const server = await perangkat.gatt.connect();
  const layanan = await server.getPrimaryService(LAYANAN);
  const tombol = await layanan.getCharacteristic(TOMBOL);
  await tombol.startNotifications();
  tombol.addEventListener('characteristicvaluechanged', (e) => {
    const nilai = e.target.value.getUint8(0);
    if (nilai === 1) pendengar.tombol('selesai');
    if (nilai === 2) pendengar.tombol('bantu');
  });
  perintah = await layanan.getCharacteristic(PERINTAH);
  padam();
  pendengar.status();
}

export const putus = () => perangkat?.gatt.disconnect();
export const padam = () => kirim([0, 0, 0]);
export const nyala = (pos, kain, kedip = false) => kirim([kedip ? 2 : 1, pos, WARNA[kain] ?? 0]);
export const rayakan = () => kirim([3, 0, 0]);
