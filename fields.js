/* =====================================================================
   fields.js — Skema kolom biodata siswa (satu-satunya sumber kebenaran)
   Dipakai oleh: app.js (formulir, validasi, review admin) dan excel.js.
   ===================================================================== */

const LIMITS = { doc: 5 * 1024 * 1024, photo: 2 * 1024 * 1024 }; // batas ukuran upload (byte)
const MONTHS = ['JANUARI', 'FEBRUARI', 'MARET', 'APRIL', 'MEI', 'JUNI', 'JULI', 'AGUSTUS', 'SEPTEMBER', 'OKTOBER', 'NOVEMBER', 'DESEMBER'];

const HIDUP = 'HIDUP', MENINGGAL = 'MENINGGAL', TIDAK_TAHU = 'TIDAK DIKETAHUI';
const WALI_AYAH = 'SAMA DENGAN AYAH KANDUNG', WALI_IBU = 'SAMA DENGAN IBU KANDUNG', WALI_LAIN = 'DATA SAUDARA / WALI LAINNYA';

const OPT = {
  warga: ['WNI', 'WNA'],
  jk: ['LAKI-LAKI', 'PEREMPUAN'],
  agama: ['ISLAM'],
  kelas: ['I', 'II', 'III', 'IV', 'V', 'VI'],
  status: [HIDUP, MENINGGAL, TIDAK_TAHU],
  transport: ['JALAN KAKI', 'SEPEDA', 'SEPEDA MOTOR', 'MOBIL PRIBADI', 'ANTAR JEMPUT SEKOLAH', 'ANGKUTAN UMUM', 'OJEK', 'PERAHU / LAINNYA'],
  biaya: ['ORANG TUA', 'WALI', 'SISWA SENDIRI', 'BEASISWA / LEMBAGA', 'LAINNYA'],
  pendidikan: ['TIDAK SEKOLAH', 'SD / MI', 'SMP / MTS', 'SMA / MA / SMK', 'D1 / D2 / D3', 'D4 / S1', 'S2', 'S3'],
  penghasilan: ['TIDAK BERPENGHASILAN', 'KURANG DARI Rp 500.000', 'Rp 500.000 - Rp 999.999', 'Rp 1.000.000 - Rp 1.999.999', 'Rp 2.000.000 - Rp 4.999.999', 'Rp 5.000.000 - Rp 20.000.000', 'LEBIH DARI Rp 20.000.000'],
  wali: [WALI_AYAH, WALI_IBU, WALI_LAIN],
  pekerjaan: ['TIDAK BEKERJA', 'PETANI', 'PETERNAK', 'NELAYAN', 'BURUH', 'PEDAGANG / WIRASWASTA', 'KARYAWAN SWASTA', 'PNS', 'GURU / DOSEN', 'TNI / POLRI', 'SOPIR', 'PENSIUNAN', 'LAINNYA'],
};

/* ---------- Pemeriksaan nilai (dipakai validasi & impor Excel) ---------- */
const nowYear = new Date().getFullYear();
const digits = n => v => (new RegExp(`^\\d{${n}}$`).test(v) ? '' : `Harus ${n} digit angka.`);
const NAME_RE = /^[\p{L}][\p{L}\s.'’`-]{1,99}$/u;
const nameCheck = v => (NAME_RE.test(v) ? '' : 'Hanya huruf, spasi, titik, apostrof atau strip (min. 2 karakter).');
const phoneCheck = v => (/^(?:\+?62|0)8\d{8,12}$/.test(v.replace(/[\s-]/g, '')) ? '' : 'Nomor HP tidak valid (contoh: 081234567890).');
const nikCheck = digits(16);

/* ---------- Tanggal: disimpan sebagai {y, m, d} (string), tampil 2000/OKTOBER/19 ---------- */
const blankDate = () => ({ y: '', m: '', d: '' });
const daysIn = (y, m) => new Date(Number(y) || 2000, Number(m) || 1, 0).getDate();
function dateObj(v) {
  if (!v || !v.y || !v.m || !v.d) return null;
  const y = +v.y, m = +v.m, d = +v.d;
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d ? dt : null;
}
const dateText = v => (v && v.y && v.m && v.d ? `${v.y}/${MONTHS[v.m - 1]}/${Number(v.d)}` : '');
const isDateField = f => f.type === 'date';
const emptyDate = v => !v || (!v.y && !v.m && !v.d);

/* ---------- Pembuat kolom data orang (ayah / ibu / wali) ---------- */
function personFields(p, title) {
  const st = d => d[p + '_status'];
  const isWali = p === 'wali';
  const base = d => !isWali || d.wali_pilihan === WALI_LAIN; // wali: tampil jika memilih data lain
  const showIn = list => d => base(d) && list.includes(st(d));
  const reqIn = list => d => list.includes(st(d));
  const HM = [HIDUP, MENINGGAL], HMT = [HIDUP, MENINGGAL, TIDAK_TAHU];
  const notWNA = d => d[p + '_warga'] !== 'WNA';
  const group = p;
  return [
    { key: p + '_status', group, label: 'STATUS', type: 'select', options: OPT.status, req: true, rerender: true, show: base },
    { key: p + '_nama', group, label: `NAMA LENGKAP ${title}`, type: 'text', req: reqIn(HM), show: showIn(HMT), check: nameCheck },
    { key: p + '_warga', group, label: 'KEWARGANEGARAAN', type: 'select', options: OPT.warga, req: reqIn([HIDUP]), rerender: true, show: showIn(HM) },
    { key: p + '_nik', group, label: 'NIK', type: 'text', digits: 16, req: d => st(d) === HIDUP && notWNA(d), show: showIn(HM), check: nikCheck, hint: 'Opsional bagi WNA.' },
    { key: p + '_tempat', group, label: 'TEMPAT LAHIR', type: 'text', req: reqIn([HIDUP]), show: showIn(HM), check: nameCheck },
    { key: p + '_tgl', group, label: 'TANGGAL LAHIR', type: 'date', years: [nowYear - 90, nowYear - 15], req: reqIn([HIDUP]), show: showIn(HM) },
    { key: p + '_pendidikan', group, label: 'PENDIDIKAN TERAKHIR', type: 'select', options: OPT.pendidikan, req: reqIn([HIDUP]), show: showIn(HM) },
    { key: p + '_pekerjaan', group, label: 'PEKERJAAN', type: 'text', list: OPT.pekerjaan, req: reqIn([HIDUP]), show: showIn(HM), hint: 'Ketik atau pilih dari saran.' },
    { key: p + '_penghasilan', group, label: 'PENGHASILAN RATA-RATA', type: 'select', options: OPT.penghasilan, hint: 'Per bulan.', req: reqIn([HIDUP]), show: showIn([HIDUP]) },
    { key: p + '_hp', group, label: `NO HP ${title.replace(' KANDUNG', '')}`, type: 'tel', req: reqIn([HIDUP]), show: showIn([HIDUP]), check: phoneCheck },
    { key: p + '_alamat', group, label: 'ALAMAT LENGKAP', type: 'textarea', req: reqIn([HIDUP]), show: showIn([HIDUP]), copyFrom: 'alamat', wide: true },
  ];
}
const PERSON_SUFFIXES = ['status', 'nama', 'warga', 'nik', 'tempat', 'tgl', 'pendidikan', 'pekerjaan', 'penghasilan', 'hp', 'alamat'];

/* ---------- Bagian-bagian formulir ---------- */
const SECTIONS = [
  {
    id: 'siswa', title: 'Data siswa', fields: [
      { key: 'nama', label: 'NAMA LENGKAP', type: 'text', req: true, wide: true, check: nameCheck },
      { key: 'nis', label: 'NIS', type: 'text', digits: 10, check: v => (/^\d{4,10}$/.test(v) ? '' : 'Angka 4–10 digit.'), hint: 'Nomor Induk Siswa dari madrasah. Kosongkan jika belum ada.' },
      { key: 'nisn', label: 'NISN', type: 'text', digits: 10, req: true, check: digits(10), hint: 'Nomor Induk Siswa Nasional, 10 digit.' },
      { key: 'tempat', label: 'TEMPAT LAHIR', type: 'text', req: true, check: nameCheck },
      { key: 'tgl', label: 'TANGGAL LAHIR', type: 'date', years: [nowYear - 25, nowYear], req: true },
      { key: 'masuk', label: 'TANGGAL MASUK', type: 'date', years: [nowYear - 10, nowYear + 1], req: true },
      { key: 'kelas', label: 'KELAS', type: 'select', options: OPT.kelas, req: true },
      { key: 'warga', label: 'KEWARGANEGARAAN', type: 'select', options: OPT.warga, req: true, rerender: true },
      { key: 'nik', label: 'NIK', type: 'text', digits: 16, req: d => d.warga !== 'WNA', check: nikCheck, hint: 'Opsional bagi WNA.' },
      { key: 'jk', label: 'JENIS KELAMIN', type: 'select', options: OPT.jk, req: true },
      { key: 'agama', label: 'AGAMA', type: 'select', options: OPT.agama, req: true },
      { key: 'cita', label: 'CITA-CITA', type: 'text', req: true },
      { key: 'anak_ke', label: 'ANAK KE-', type: 'number', min: 1, max: 30, req: true },
      { key: 'saudara', label: 'JUMLAH SAUDARA', type: 'number', min: 0, max: 30, req: true, hint: 'Tidak termasuk diri sendiri.',
        check: (v, d) => (d.anak_ke && +d.anak_ke > +v + 1 ? 'Tidak sesuai: anak ke-' + d.anak_ke + ' berarti saudara minimal ' + (d.anak_ke - 1) + '.' : '') },
    ],
  },
  {
    id: 'tinggal', title: 'Tempat tinggal', fields: [
      { key: 'provinsi', label: 'PROVINSI', type: 'region', level: 0, req: true },
      { key: 'kabupaten', label: 'KABUPATEN / KOTA', type: 'region', level: 1, req: true },
      { key: 'kecamatan', label: 'KECAMATAN', type: 'region', level: 2, req: true },
      { key: 'kelurahan', label: 'KELURAHAN / DESA', type: 'region', level: 3, req: true },
      { key: 'alamat', label: 'ALAMAT LENGKAP', type: 'textarea', req: true, wide: true, hint: 'Jalan, RT/RW, dusun / blok, nomor rumah.' },
      { key: 'kodepos', label: 'KODE POS', type: 'text', req: true, digits: 5, check: digits(5) },
    ],
  },
  {
    id: 'akses', title: 'Transportasi & kontak', fields: [
      { key: 'transport', label: 'TRANSPORTASI KE MADRASAH', type: 'select', options: OPT.transport, req: true },
      { key: 'jarak', label: 'JARAK DARI RUMAH KE MADRASAH', type: 'select', options: ['Kurang dari 5 km', 'Antara 5 – 10 km', 'Antara 11 – 20 km', 'Antara 21 – 30 km', 'Lebih dari 30 km'], req: true },
      { key: 'waktu', label: 'WAKTU TEMPUH', type: 'select', options: ['1-10 menit', '10-19 menit', '20-29 menit', '30-39 menit', '1-2 jam', '> 2 jam'], req: true },
      { key: 'hp', label: 'NO HP SISWA', type: 'tel', req: true, check: phoneCheck, hint: 'Boleh nomor orang tua jika siswa belum punya.' },
      { key: 'biaya', label: 'YANG MEMBIAYAI SEKOLAH', type: 'select', options: OPT.biaya, req: true },
    ],
  },
  {
    id: 'keluarga', title: 'Data keluarga', fields: [
      { key: 'kk', label: 'NO KK', type: 'text', digits: 16, req: true, check: digits(16) },
      { key: 'kepala', label: 'NAMA KEPALA KELUARGA', type: 'text', req: true, check: nameCheck },
    ],
  },
  { id: 'ayah', title: 'Data ayah kandung', fields: personFields('ayah', 'AYAH KANDUNG') },
  { id: 'ibu', title: 'Data ibu kandung', fields: personFields('ibu', 'IBU KANDUNG') },
  {
    id: 'wali', title: 'Data saudara / wali', fields: [
      { key: 'wali_pilihan', group: 'wali', label: 'DATA SAUDARA / WALI', type: 'select', options: OPT.wali, req: true, rerender: true, wide: true },
      ...personFields('wali', 'SAUDARA / WALI'),
    ],
  },
  {
    id: 'bantuan', title: 'Bantuan sosial (KKS & PKH)', fields: [
      { key: 'kks', label: 'NOMOR KKS', type: 'text', hint: 'Kosongkan jika tidak punya.', check: v => (/^[A-Za-z0-9-]{5,25}$/.test(v) ? '' : 'Hanya huruf/angka/strip, 5–25 karakter.') },
      { key: 'pkh', label: 'NOMOR PKH', type: 'text', hint: 'Kosongkan jika tidak punya.', check: v => (/^[A-Za-z0-9-]{5,25}$/.test(v) ? '' : 'Hanya huruf/angka/strip, 5–25 karakter.') },
    ],
  },
  { id: 'dokumen', title: 'Upload dokumen', docs: true, fields: [] },
];

/* ---------- Dokumen wajib ---------- */
const DOCS = [
  { key: 'doc_formulir', label: 'FORMULIR PENDAFTARAN', types: ['pdf', 'jpg', 'png'], max: LIMITS.doc, hint: 'Formulir pendaftaran yang sudah diisi dan ditandatangani.' },
  { key: 'doc_kk', label: 'KARTU KELUARGA (KK)', types: ['pdf', 'jpg', 'png'], max: LIMITS.doc },
  { key: 'doc_akte', label: 'AKTE KELAHIRAN', types: ['pdf', 'jpg', 'png'], max: LIMITS.doc },
  { key: 'doc_ijazah', label: 'IJAZAH / SKTL', types: ['pdf', 'jpg', 'png'], max: LIMITS.doc },
  { key: 'doc_foto', label: 'PAS FOTO SISWA', types: ['jpg', 'png'], max: LIMITS.photo, hint: 'Latar polos, rasio 3×4, wajah terlihat jelas.' },
];

const ALL_FIELDS = SECTIONS.flatMap(s => s.fields);
const FIELD = Object.fromEntries(ALL_FIELDS.map(f => [f.key, f]));

/* ---------- Nilai kosong sesuai tipe ---------- */
const blankOf = f => (isDateField(f) ? blankDate() : '');
const isEmpty = (f, v) => (isDateField(f) ? emptyDate(v) : v == null || String(v).trim() === '');

/* ---------- Data "final": wali disalin dari ayah/ibu, kolom tersembunyi dikosongkan ---------- */
function resolveData(d) {
  const r = { ...d };
  ALL_FIELDS.filter(f => !f.key.startsWith('wali_')).forEach(f => {
    if (f.show && !f.show(d)) r[f.key] = blankOf(f);
  });
  const src = d.wali_pilihan === WALI_AYAH ? 'ayah' : d.wali_pilihan === WALI_IBU ? 'ibu' : null;
  PERSON_SUFFIXES.forEach(s => {
    const f = FIELD['wali_' + s];
    if (src) r['wali_' + s] = r[src + '_' + s];
    else if (f.show && !f.show(d)) r['wali_' + s] = blankOf(f);
  });
  return r;
}

/* ---------- Validasi seluruh isian. Mengembalikan {kunci: pesan} ---------- */
function validateAll(d, files, kelasOptions=OPT.kelas) {
  const err = {};
  const needs = f => (typeof f.req === 'function' ? f.req(d) : !!f.req);
  ALL_FIELDS.forEach(f => {
    if (f.show && !f.show(d)) return;
    const v = d[f.key];
    if (isEmpty(f, v)) {
      if (isDateField(f) && !emptyDate(v)) err[f.key] = 'Lengkapi tahun, bulan, dan tanggal.';
      else if (needs(f)) err[f.key] = 'Wajib diisi.';
      return;
    }
    if (isDateField(f)) {
      const dt = dateObj(v);
      if (!dt) err[f.key] = 'Tanggal tidak valid.';
      else if (dt > new Date()) err[f.key] = 'Tanggal tidak boleh di masa depan.';
      return;
    }
    const s = String(v).trim();
    if (f.type === 'select' && !(f.key==='kelas'?kelasOptions:f.options).includes(s)) { err[f.key] = 'Pilihan tidak valid.'; return; }
    if (f.type === 'number') {
      const n = Number(s);
      if (!Number.isFinite(n) || n < f.min || n > f.max) { err[f.key] = `Isi angka ${f.min}–${f.max}.`; return; }
      if (f.step == null && !Number.isInteger(n)) { err[f.key] = 'Harus bilangan bulat.'; return; }
    }
    const msg = f.check ? f.check(s, d) : '';
    if (msg) err[f.key] = msg;
  });
  const lahir = dateObj(d.tgl), masuk = dateObj(d.masuk);
  if (lahir && masuk && masuk < lahir && !err.masuk) err.masuk = 'Tanggal masuk tidak boleh sebelum tanggal lahir.';
  DOCS.forEach(doc => { if (!files[doc.key]) err[doc.key] = 'Dokumen wajib diunggah.'; });
  if (!d.setuju) err.setuju = 'Centang pernyataan persetujuan.';
  return err;
}

/* ---------- Pemeriksaan file upload (ekstensi, ukuran, dan tanda tangan isi file) ---------- */
async function checkFile(file, doc) {
  const ext = (file.name.split('.').pop() || '').toLowerCase().replace('jpeg', 'jpg');
  if (!doc.types.includes(ext)) return `Format harus ${doc.types.join(', ').toUpperCase()}.`;
  if (file.size > doc.max) return `Ukuran maksimal ${doc.max / 1024 / 1024} MB.`;
  if (file.size === 0) return 'File kosong.';
  const b = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  const kind = b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff ? 'jpg'
    : b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 ? 'png'
    : b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46 ? 'pdf' : '';
  if (kind !== ext) return 'Isi file tidak sesuai dengan format ' + ext.toUpperCase() + '.';
  return '';
}
