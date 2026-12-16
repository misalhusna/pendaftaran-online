# Pendaftaran Online — RA dan Madrasah (V2.2)

Upload seluruh file ke root GitHub Pages. **Mode demo**: tanpa login/database nyata; data dan file dokumen hanya ada di memori tab dan hilang saat halaman dimuat ulang. Gunakan data fiktif saja.

## Isi formulir (9 bagian)
1. Data siswa · 2. Tempat tinggal · 3. Transportasi & kontak · 4. Data keluarga (KK) · 5. Data ayah kandung · 6. Data ibu kandung · 7. Data saudara / wali (bisa "sama dengan ayah / ibu kandung") · 8. Bantuan sosial (KKS & PKH) · 9. Upload dokumen (Formulir Pendaftaran, KK, Akte Kelahiran, Ijazah/SKTL, Pas Foto) + persetujuan.

- Tanggal memakai tiga menu **TAHUN / BULAN / TANGGAL** (contoh `2000/OKTOBER/19`), disimpan sebagai tahun-bulan-tanggal.
- Provinsi → Kabupaten/Kota → Kecamatan → Kelurahan/Desa diambil dari API publik `emsifa.github.io/api-wilayah-indonesia` (butuh internet; jika gagal, kolom berubah menjadi isian teks).
- Status orang tua HIDUP / MENINGGAL / TIDAK DIKETAHUI menentukan kolom yang tampil dan wajib diisi.
- Dokumen: PDF/JPG/PNG (pas foto: JPG/PNG), maks. 5 MB (foto 2 MB); isi file diperiksa, bukan hanya ekstensinya. Batas ada di `LIMITS` pada `fields.js`.

## Verifikasi
Pendaftar menekan **Kirim untuk verifikasi** → status *Dikirim* (isian terkunci). Admin memeriksa data dan membuka tiap dokumen, mencentang yang sesuai, lalu **Verifikasi** atau **Minta perbaikan** (dengan catatan; dokumen yang tidak dicentang diminta diganti). Status *Perlu perbaikan* membuka kembali formulir bagi pendaftar.

## Excel
Template (`Download Template Excel`) dibuat otomatis dari kolom formulir: sheet **Biodata** (satu siswa di baris 2) dan sheet **Petunjuk** (format tiap kolom). Excel diproses di browser dengan SheetJS dari CDN. Isi NIK/KK/NISN sebagai teks.

## Berkas
`fields.js` skema & validasi (ubah kolom di sini) · `app.js` tampilan · `excel.js` template/impor · `app.py` backend Flask versi lama (**belum** mengikuti format baru).
