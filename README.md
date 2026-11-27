# Portal Biodata MIS Al-Husna
Prototipe Flask + SQLite, satu biodata per akun wali. Tidak memuat data siswa asli.

## Uji lokal (Windows PowerShell)
```
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
$env:SECRET_KEY = (.venv\Scripts\python -c "import secrets; print(secrets.token_hex(32))")
$env:ADMIN_EMAIL = 'admin@example.com'
$env:ADMIN_PASSWORD = 'GANTI-DENGAN-SANDI-UNIK-PANJANG'
.venv\Scripts\python app.py
```
Buka http://127.0.0.1:5000. Daftar akun wali dengan email fiktif untuk pengujian. Admin dibuat saat pertama kali aplikasi dimulai; perubahan variabel sandi tidak mengubah akun lama.

## GitHub dan hosting
Unggah hanya kode, bukan Excel asli, database, atau rahasia. GitHub Pages tidak menjalankan Flask. Hosting Python dengan penyimpanan persisten diperlukan. Gunakan gunicorn app:app pada Linux, SECRET_KEY tetap dan acak, DB_PATH pada volume privat, HTTPS=1 di balik HTTPS. Jangan gunakan data nyata sebelum audit keamanan, verifikasi email, pembatasan percobaan login, reset sandi, kontrol akses dan retensi data, backup terenkripsi, kebijakan privasi serta persetujuan wali yang disahkan madrasah. Data SQLite belum terenkripsi di tingkat aplikasi. Gunakan data fiktif selama pengembangan. Kolom kesehatan dan identitas opsional perlu ditinjau kebutuhan dan dasar pemrosesannya oleh madrasah. Umur dihitung saat ekspor. Struktur mengacu pada sheet 2024-2025 dengan tambahan kelas/rombel dari Matriks; status verifikasi terpisah dari status biodata. 
