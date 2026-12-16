import os, sqlite3, json, secrets, re, io
from datetime import date
from flask import Flask, request, session, redirect, render_template_string, abort, send_file
from werkzeug.security import generate_password_hash, check_password_hash
from openpyxl import Workbook
app=Flask(__name__)
app.secret_key=os.environ.get('SECRET_KEY') or secrets.token_hex(32)
app.config.update(SESSION_COOKIE_HTTPONLY=True, SESSION_COOKIE_SAMESITE='Lax', SESSION_COOKIE_SECURE=os.environ.get('HTTPS')=='1')
DB=os.environ.get('DB_PATH','private.sqlite3')
def db():
 c=sqlite3.connect(DB); c.row_factory=sqlite3.Row; return c
with db() as c:
 c.executescript('CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,email TEXT UNIQUE,password TEXT,admin INTEGER DEFAULT 0); CREATE TABLE IF NOT EXISTS forms(id INTEGER PRIMARY KEY,user_id INTEGER UNIQUE,data TEXT,status TEXT);')
 if os.environ.get('ADMIN_EMAIL') and os.environ.get('ADMIN_PASSWORD'):
  c.execute('INSERT OR IGNORE INTO users(email,password,admin) VALUES(?,?,1)',(os.environ['ADMIN_EMAIL'].lower(),generate_password_hash(os.environ['ADMIN_PASSWORD'])))
groups=[('Identitas siswa',['Nama lengkap','Nama panggilan','NIS','NISN','NIK','Jenis kelamin','Agama','Tempat lahir','Tanggal lahir']),('Administrasi sekolah',['Nomor ijazah','Asal sekolah','Kelas / rombel','Tanggal masuk']),('Keluarga',['Nomor KK','Nama kepala keluarga','Alamat','Nomor HP','Anak ke-','Jumlah saudara','Status orang tua masih hidup / tidak','Status']),('Data ayah', [x+' ayah' for x in ['Nama','NIK','Tempat lahir','Tanggal lahir','Pendidikan terakhir','Pekerjaan','Penghasilan']]),('Data ibu',[x+' ibu' for x in ['Nama','NIK','Tempat lahir','Tanggal lahir','Pendidikan terakhir','Pekerjaan','Penghasilan']]),('Data tambahan',['Golongan darah','Tinggi badan (cm)','Berat badan (kg)','Hobi','Bahasa sehari-hari','Riwayat penyakit'])]
fields=[x for _,xs in groups for x in xs]
required=['Nama lengkap','Jenis kelamin','Tempat lahir','Tanggal lahir','Alamat','Nama ibu','Nomor HP']
@app.before_request
def csrf():
 if 'csrf' not in session: session['csrf']=secrets.token_hex(24)
 if request.method=='POST' and request.form.get('csrf')!=session['csrf']: abort(400)
@app.after_request
def headers(r):
 r.headers['Cache-Control']='no-store'; r.headers['X-Content-Type-Options']='nosniff'; r.headers['X-Frame-Options']='DENY'; return r
BASE='''<!doctype html><html lang="id"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Portal Biodata | RA dan Madrasah</title><style>*{box-sizing:border-box}body{margin:0;background:#f1f6f3;color:#17382e;font:16px system-ui}header{background:#104d3b;color:white;padding:22px 6%;display:flex;justify-content:space-between;align-items:center}main{max-width:1050px;margin:35px auto;padding:0 18px}section{background:white;border:1px solid #dce7df;border-radius:18px;padding:26px;margin:18px 0;box-shadow:0 5px 20px #1232}h1{font-size:32px;margin:8px 0}h2{font-size:20px}small,p{color:#587368}label{display:block;font-size:14px;font-weight:600}input,select{display:block;width:100%;padding:12px;border:1px solid #b9ccc1;border-radius:8px;margin:7px 0 14px;font:inherit}button,.btn{background:#13734f;color:white;border:0;border-radius:9px;padding:12px 19px;font:inherit;text-decoration:none;cursor:pointer;display:inline-block}a{color:#13734f}header a{color:white}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:10px 20px}.auth{max-width:460px;margin:45px auto}.notice{background:#e1f2e7;padding:14px;border-radius:9px}.err{color:#a22}table{width:100%;border-collapse:collapse}td,th{text-align:left;padding:12px;border-bottom:1px solid #ddd}.scroll{overflow:auto}footer{text-align:center;padding:25px;color:#587368}</style><header><div><b>RA dan Madrasah</b><br><small style="color:#c8e4d7">PORTAL BIODATA SISWA</small></div>{% if session.get('uid') %}<form method="post" action="/logout"><input type="hidden" name="csrf" value="{{session.csrf}}"><button>Keluar</button></form>{% endif %}</header><main>BODY</main><footer>RA dan Madrasah · Sistem Administrasi Madrasah</footer></html>'''
def page(body,**kw):return render_template_string(BASE.replace('BODY',body),**kw)
TOKEN='<input type="hidden" name="csrf" value="{{session.csrf}}">'
@app.route('/login',methods=['GET','POST'])
@app.route('/register',methods=['GET','POST'])
def auth():
 reg=request.path=='/register'; error=''
 if request.method=='POST':
  email=request.form.get('email','').strip().lower(); pw=request.form.get('password','')
  with db() as c:
   if reg:
    if len(pw)<12 or not re.fullmatch(r'[^@\s]+@[^@\s]+\.[^@\s]+',email):error='Email tidak valid atau sandi kurang dari 12 karakter.'
    else:
     try:c.execute('INSERT INTO users(email,password) VALUES(?,?)',(email,generate_password_hash(pw)));return redirect('/login')
     except sqlite3.IntegrityError:error='Akun tidak dapat dibuat.'
   else:
    u=c.execute('SELECT * FROM users WHERE email=?',(email,)).fetchone()
    if u and check_password_hash(u['password'],pw):session.clear();session['uid']=u['id'];return redirect('/')
    error='Email atau kata sandi salah.'
 return page('''<section class="auth"><small>SELAMAT DATANG</small><h1>{{'Daftar akun' if reg else 'Masuk ke portal'}}</h1><p>Gunakan akun orang tua atau wali untuk mengisi biodata.</p><p class="err">{{error}}</p><form method="post">'''+TOKEN+'''<label>Email<input name="email" type="email" required></label><label>Kata sandi<input name="password" type="password" required></label><button>{{'Daftar' if reg else 'Masuk'}}</button></form><p><a href="{{'/login' if reg else '/register'}}">{{'Sudah punya akun? Masuk' if reg else 'Belum punya akun? Daftar'}}</a></p></section>''',reg=reg,error=error)
def user():
 with db() as c:return c.execute('SELECT * FROM users WHERE id=?',(session.get('uid'),)).fetchone()
@app.post('/logout')
def logout():session.clear();return redirect('/login')
@app.route('/',methods=['GET','POST'])
def home():
 u=user()
 if not u:return redirect('/login')
 if u['admin']:return redirect('/admin')
 error=''
 with db() as c:
  row=c.execute('SELECT * FROM forms WHERE user_id=?',(u['id'],)).fetchone(); data=json.loads(row['data']) if row else {}; status=row['status'] if row else 'Draf'
  if request.method=='POST':
   if status not in ['Draf','Perlu perbaikan']:abort(403)
   data={f:request.form.get(f,'').strip()[:1000] for f in fields}; submit=request.form.get('action')=='submit'
   if submit:
    if any(not data[f] for f in required):error='Lengkapi kolom wajib.'
    elif not request.form.get('consent'):error='Persetujuan wali diperlukan.'
    elif any(data[f] and not re.fullmatch(r'\d{16}',data[f]) for f in ['NIK','Nomor KK','NIK ayah','NIK ibu']):error='NIK dan KK harus 16 digit.'
    elif data['NISN'] and not re.fullmatch(r'\d{10}',data['NISN']):error='NISN harus 10 digit.'
    else:
     try:
      if date.fromisoformat(data['Tanggal lahir'])>date.today():raise ValueError()
     except ValueError:error='Tanggal lahir tidak valid.'
   status='Dikirim' if submit and not error else 'Draf'
   c.execute('INSERT INTO forms(user_id,data,status) VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET data=excluded.data,status=excluded.status',(u['id'],json.dumps(data),status))
   if not error:return redirect('/')
 locked=status not in ['Draf','Perlu perbaikan']
 return page('''<small>PORTAL PENDAFTAR</small><h1>Lengkapi biodata siswa</h1><p>Isi sesuai dokumen resmi. Kolom bertanda * wajib saat pengiriman.</p><div class="notice">Status: <b>{{status}}</b> · {{filled}}/{{total}} kolom terisi</div><p class="err">{{error}}</p><form method="post">'''+TOKEN+'''{% for group,fs in groups %}<section><h2>{{loop.index}}. {{group}}</h2><div class="grid">{% for f in fs %}<label>{{f}}{{' *' if f in required else ''}}{% if f=='Jenis kelamin' %}<select name="{{f}}" {{'disabled' if locked else ''}}><option value="">Pilih</option>{% for v in ['Laki-laki','Perempuan'] %}<option {{'selected' if data.get(f)==v else ''}}>{{v}}</option>{% endfor %}</select>{% else %}<input name="{{f}}" value="{{data.get(f,'')}}" type="{{'date' if f.startswith('Tanggal') else 'text'}}" {{'readonly' if locked else ''}}>{% endif %}</label>{% endfor %}</div></section>{% endfor %}{% if not locked %}<section><label><input style="width:auto;display:inline" type="checkbox" name="consent"> Saya orang tua/wali yang berwenang dan menyetujui pemrosesan data untuk administrasi madrasah.</label><button name="action" value="draft">Simpan draf</button> <button name="action" value="submit">Kirim biodata</button></section>{% endif %}</form>''',groups=groups,required=required,data=data,status=status,locked=locked,error=error,filled=sum(bool(v) for v in data.values()),total=len(fields))
def admin():
 u=user()
 if not u or not u['admin']:abort(403)
@app.route('/admin')
def dashboard():
 admin()
 with db() as c: rows=c.execute("SELECT * FROM forms WHERE status!='Draf' ORDER BY id DESC").fetchall()
 q=request.args.get('q','').lower(); items=[(r,json.loads(r['data'])) for r in rows]; items=[(r,d) for r,d in items if q in d.get('Nama lengkap','').lower()]
 return page('''<small>ADMINISTRATOR</small><h1>Dashboard pendaftaran</h1><section><h2>{{total}} biodata masuk</h2><a class="btn" href="/export">Ekspor Excel</a><form><input name="q" placeholder="Cari nama siswa" value="{{q}}"><button>Cari</button></form><div class="scroll"><table><tr><th>Nama siswa</th><th>Status</th><th>Aksi</th></tr>{% for r,d in items %}<tr><td>{{d.get('Nama lengkap')}}</td><td>{{r.status}}</td><td><a href="/review/{{r.id}}">Periksa</a></td></tr>{% endfor %}</table></div></section>''',items=items,total=len(rows),q=q)
@app.route('/review/<int:i>',methods=['GET','POST'])
def review(i):
 admin()
 with db() as c:
  r=c.execute("SELECT * FROM forms WHERE id=? AND status!='Draf'",(i,)).fetchone()
  if not r:abort(404)
  if request.method=='POST':
   s=request.form.get('status');
   if s not in ['Terverifikasi','Perlu perbaikan']:abort(400)
   c.execute('UPDATE forms SET status=? WHERE id=?',(s,i));return redirect('/admin')
 return page('''<a href="/admin">Kembali</a><h1>Periksa biodata</h1><section><div class="grid">{% for f,v in data.items() %}<div><small>{{f}}</small><p>{{v or '—'}}</p></div>{% endfor %}</div><form method="post">'''+TOKEN+'''<button name="status" value="Terverifikasi">Verifikasi</button> <button name="status" value="Perlu perbaikan">Minta perbaikan</button></form></section>''',data=json.loads(r['data']))
@app.get('/export')
def export():
 admin(); w=Workbook(); s=w.active;s.append(['NO']+fields+['Umur','Status verifikasi'])
 with db() as c:rows=c.execute("SELECT * FROM forms WHERE status!='Draf'").fetchall()
 for n,r in enumerate(rows,1):
  d=json.loads(r['data']); age=''
  try:b=date.fromisoformat(d['Tanggal lahir']);t=date.today();age=t.year-b.year-((t.month,t.day)<(b.month,b.day))
  except (ValueError,KeyError):pass
  s.append([n]+[d.get(f,'') for f in fields]+[age,r['status']]);
  for cell in s[s.max_row]:
   if isinstance(cell.value,str):cell.data_type='s'
 out=io.BytesIO();w.save(out);out.seek(0);return send_file(out,download_name='biodata.xlsx',as_attachment=True)
if __name__=='__main__':app.run()
