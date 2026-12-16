/* =====================================================================
   excel.js — Template & impor Excel (SheetJS dari CDN, butuh internet)
   Satu baris = satu siswa. Kolom dibuat otomatis dari skema di fields.js,
   sehingga selalu sama dengan formulir. Dokumen (KK, akte, dst.) tidak
   bisa diimpor dan tetap diunggah lewat formulir.
   ===================================================================== */
const XL_SHEET = 'Biodata', XL_HELP = 'Petunjuk';
const XL_PREFIX = { ayah: 'AYAH KANDUNG - ', ibu: 'IBU KANDUNG - ', wali: 'SAUDARA / WALI - ' };

const xlFields = ALL_FIELDS;
function xlHeader(f) {
  if (f.key === 'wali_pilihan') return 'PILIHAN SAUDARA / WALI';
  if (!f.group) return f.label;
  return XL_PREFIX[f.group] + f.label.replace(/\s+(AYAH KANDUNG|IBU KANDUNG|AYAH|IBU|SAUDARA \/ WALI)$/, '');
}
const XL_HEADERS = xlFields.map(xlHeader);
if (new Set(XL_HEADERS).size !== XL_HEADERS.length) throw new Error('Judul kolom Excel tidak unik');

function xlFormatHelp(f) {
  if (f.type === 'date') return 'TAHUN/BULAN/TANGGAL, contoh 2000/OKTOBER/19 (format 2000-10-19 juga diterima)';
  if (f.type === 'select') return 'Pilih salah satu: ' + f.options.join(' | ');
  if (f.type === 'region') return 'Nama wilayah persis seperti di dropdown formulir (huruf besar)';
  if (f.type === 'number') return `Angka ${f.min}–${f.max}${f.suffix ? ' (' + f.suffix + ')' : ''}`;
  if (f.digits) return `${f.digits} digit angka (format kolom TEKS)`;
  if (f.key.endsWith('hp') || f.key === 'hp') return 'Contoh 081234567890';
  return 'Teks';
}
const xlRequired = f => (typeof f.req === 'function' ? 'Bersyarat' : f.req ? 'Wajib' : 'Opsional');

function downloadTemplate() {
  if (!window.XLSX) { alert('Pustaka Excel belum tersedia (butuh internet).'); return; }
  const ws = XLSX.utils.aoa_to_sheet([XL_HEADERS, XL_HEADERS.map(() => '')]);
  ws['!cols'] = XL_HEADERS.map(h => ({ wch: Math.max(18, h.length + 2) }));
  for (let c = 0; c < XL_HEADERS.length; c++) ws[XLSX.utils.encode_cell({ r: 1, c })] = { t: 's', v: '', z: '@' }; // sel isian berformat teks
  ws['!ref'] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: 1, c: XL_HEADERS.length - 1 } });
  const help = XLSX.utils.aoa_to_sheet([
    ['KOLOM', 'WAJIB?', 'FORMAT / PILIHAN'],
    ...xlFields.map((f, i) => [XL_HEADERS[i], xlRequired(f), xlFormatHelp(f)]),
    [],
    ['Catatan', '', 'Isi tepat SATU siswa pada baris ke-2 sheet "Biodata". Jangan ubah judul kolom. Kolom bantuan orang tua yang berstatus MENINGGAL / TIDAK DIKETAHUI boleh dikosongkan. Gunakan data fiktif untuk uji coba.'],
  ]);
  help['!cols'] = [{ wch: 48 }, { wch: 12 }, { wch: 110 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, XL_SHEET);
  XLSX.utils.book_append_sheet(wb, help, XL_HELP);
  XLSX.writeFile(wb, 'Template-Biodata-MIS.xlsx');
}

/* ---------- Konversi nilai sel → nilai formulir ---------- */
const xlNorm = v => String(v ?? '').toUpperCase().replace(/\s+/g, ' ').trim();

function xlParseDate(raw, ssf) {
  let y, m, d;
  if (typeof raw === 'number') {
    const p = ssf && ssf.parse_date_code(raw);
    if (!p) return null;
    ({ y, m, d } = p);
  } else {
    const t = String(raw).trim();
    const month = s => (/^\d{1,2}$/.test(s) ? +s : MONTHS.indexOf(s.toUpperCase()) + 1);
    let a = t.match(/^(\d{4})\s*[\/.\- ]\s*([A-Za-z]+|\d{1,2})\s*[\/.\- ]\s*(\d{1,2})$/);
    if (a) { y = +a[1]; m = month(a[2]); d = +a[3]; }
    else if ((a = t.match(/^(\d{1,2})\s*[\/.\- ]\s*([A-Za-z]+|\d{1,2})\s*[\/.\- ]\s*(\d{4})$/))) { d = +a[1]; m = month(a[2]); y = +a[3]; }
    else return null;
  }
  const v = { y: String(y), m: String(m), d: String(d) };
  return dateObj(v) ? v : null;
}

const XL_ALIAS = { L: 'LAKI-LAKI', P: 'PEREMPUAN', 'LAKI LAKI': 'LAKI-LAKI', 'WARGA NEGARA INDONESIA': 'WNI', 'WARGA NEGARA ASING': 'WNA' };

/* Murni (tanpa DOM) agar mudah diuji. cell(i) = nilai sel pada kolom ke-i. */
function xlRowToData(cell, ssf) {
  const out = {}, warnings = [];
  xlFields.forEach((f, i) => {
    const raw = cell(i), h = XL_HEADERS[i];
    if (raw === '' || raw == null || String(raw).trim() === '') { out[f.key] = blankOf(f); return; }
    if (f.type === 'date') {
      const v = xlParseDate(raw, ssf);
      if (!v) warnings.push(h + ' (tanggal tidak terbaca)');
      out[f.key] = v || blankDate();
    } else if (f.type === 'select') {
      const n = xlNorm(raw), hit = f.options.find(o => xlNorm(o) === n) || f.options.find(o => o === XL_ALIAS[n]);
      if (!hit) warnings.push(h + ' (pilihan tidak dikenal)');
      out[f.key] = hit || '';
    } else {
      let s = typeof raw === 'number' ? (Number.isInteger(raw) ? raw.toFixed(0) : String(raw)) : String(raw).trim();
      if (f.digits && typeof raw === 'number') warnings.push(h + ' (disimpan sebagai angka; ubah format kolom ke TEKS agar tidak terpotong)');
      if (f.digits) s = s.replace(/[\s.-]/g, '');
      if (f.type === 'number') s = s.replace(',', '.');
      out[f.key] = s;
    }
  });
  return { data: out, warnings };
}

async function importExcel(file) {
  if (!window.XLSX) throw Error('Pustaka Excel belum tersedia (butuh internet).');
  if (file.size > 5000000) throw Error('Maksimal 5 MB.');
  const wb = XLSX.read(await file.arrayBuffer());
  const ws = wb.Sheets[XL_SHEET] || wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '', blankrows: false, raw: true });
  const hr = rows.findIndex(r => xlNorm(r[0]) === xlNorm(XL_HEADERS[0]));
  if (hr < 0) throw Error('Format tidak cocok dengan template: judul kolom tidak ditemukan.');
  const idx = XL_HEADERS.map(h => rows[hr].findIndex(c => xlNorm(c) === xlNorm(h)));
  const missing = XL_HEADERS.filter((_, i) => idx[i] < 0);
  if (missing.length) throw Error('Format tidak cocok dengan template. Kolom hilang: ' + missing.slice(0, 3).join(', ') + (missing.length > 3 ? ', …' : ''));
  const records = rows.slice(hr + 1).filter(r => r.some(c => String(c).trim() !== ''));
  if (records.length !== 1) throw Error('Isi tepat satu siswa per file untuk portal pendaftar.');
  return xlRowToData(i => records[0][idx[i]], XLSX.SSF);
}
