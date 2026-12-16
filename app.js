function portalNotice(ok,title,message,button=ok?'OK':'Perbaiki',details=[]){return new Promise(resolve=>{const d=document.createElement('dialog');d.setAttribute('aria-labelledby','portal-notice-title');d.style.cssText='border:0;border-radius:16px;padding:30px;width:460px;max-width:calc(100vw - 32px);max-height:85vh;overflow:auto;text-align:center;color:#17382e;box-shadow:0 16px 70px #0004';const color=ok?'#58a64c':'#c43b3b';d.innerHTML='<style>dialog::backdrop{background:#0007}@keyframes noticePop{from{transform:scale(.65);opacity:0}to{transform:scale(1);opacity:1}}</style><div aria-hidden="true" style="margin:0 auto 20px;width:76px;height:76px;border:3px solid '+color+';border-radius:50%;display:grid;place-items:center;color:'+color+';font-size:48px;animation:noticePop .35s ease-out">'+(ok?'✓':'×')+'</div><h2 id="portal-notice-title">'+esc(title)+'</h2><p>'+esc(message)+'</p>'+(details.length?'<ul style="text-align:left;max-height:30vh;overflow:auto">'+details.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>':'')+'<button type="button">'+esc(button)+'</button>';document.body.append(d);d.querySelector('button').onclick=()=>d.close();d.addEventListener('cancel',e=>e.preventDefault());d.addEventListener('close',()=>{d.remove();resolve();},{once:true});d.showModal();});}
/* =====================================================================
   app.js — Portal biodata siswa (MODE DEMO: data hanya di memori tab)
   Bergantung pada fields.js (skema) dan excel.js (template / impor).
   ===================================================================== */
const app = document.querySelector('#app'), exitBtn = document.querySelector('#exit');

/* ---------------- State ---------------- */
let data = {};            // isian formulir (kunci dari fields.js)
let files = {};           // {doc_kk: File, ...} — hanya di memori
let errors = {};          // {kunci: pesan} hasil validasi terakhir
let step = 0;
let status = 'Draf';      // Draf → Dikirim → Terverifikasi | Perlu perbaikan
let adminNote = '';       // catatan perbaikan dari admin
let flagged = new Set();  // dokumen yang diminta diganti
let docOk = {};           // centang pemeriksaan dokumen oleh admin
let flash = '';           // pesan sekali tampil
let role = null;
const urls = {};          // object URL pratinjau file

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const notice = '<p class="notice">Sistem online dalam pengujian. Gunakan data fiktif sampai pengujian keamanan selesai.</p>';
const isLocked = () => status === 'Dikirim' || status === 'Terverifikasi';
const fmtSize = n => (n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB');
const badge = s => `<span class="badge ${s.replace(/\s/g, '-').toLowerCase()}">${esc(s)}</span>`;

function docUrl(key) {
  if (!files[key]) return '';
  if (!urls[key] || urls[key].file !== files[key]) {
    if (urls[key]) URL.revokeObjectURL(urls[key].href);
    urls[key] = { file: files[key], href: URL.createObjectURL(files[key]) };
  }
  return urls[key].href;
}

/* ---------------- Wilayah (provinsi → kelurahan) dari API publik ---------------- */
const REGION_API = 'https://emsifa.github.io/api-wilayah-indonesia/api';
const REGION_KEYS = ['provinsi', 'kabupaten', 'kecamatan', 'kelurahan'];
const regionCache = {};
let regionFail = false; // jika API tak terjangkau, kolom berubah jadi isian teks

function regionState(level) {
  let url = REGION_API + '/provinces.json';
  if (level > 0) {
    const ps = regionState(level - 1);
    if (ps.state !== 'ready') return { state: ps.state === 'loading' ? 'loading' : 'wait' };
    const parent = ps.items.find(i => i.name === data[REGION_KEYS[level - 1]]);
    if (!parent) return { state: 'wait' };
    url = `${REGION_API}/${['', 'regencies', 'districts', 'villages'][level]}/${parent.id}.json`;
  }
  const c = regionCache[url];
  if (c && c.items) return { state: 'ready', items: c.items };
  if (!c) {
    regionCache[url] = {};
    fetch(url).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(items => { regionCache[url].items = items; refreshIfRegion(); })
      .catch(() => { regionFail = true; refreshIfRegion(); });
  }
  return { state: 'loading' };
}
const refreshIfRegion = () => { if (role === 'student' && SECTIONS[step].id === 'tinggal') form(); };

/* ---------------- Pembuat kontrol per kolom ---------------- */
function optionsHtml(list, selected, placeholder = 'Pilih') {
  const known = list.includes(selected) || !selected;
  return `<option value="">${esc(placeholder)}</option>` +
    list.map(o => `<option value="${esc(o)}" ${o === selected ? 'selected' : ''}>${esc(o)}</option>`).join('') +
    (known ? '' : `<option value="${esc(selected)}" selected>${esc(selected)}</option>`);
}

function controlHtml(f, id, locked) {
  const v = data[f.key] ?? '';
  const dis = locked ? 'disabled' : '';
  const common = `id="${id}" data-key="${f.key}" ${dis}`;
  if (f.type === 'select') return `<select ${common}>${optionsHtml(f.options, v)}</select>`;
  if (f.type === 'textarea') {
    const copy = f.copyFrom && !locked ? `<button type="button" class="link" data-action="copy" data-key="${f.key}" data-from="${f.copyFrom}">Samakan dengan alamat siswa</button>` : '';
    return `<textarea ${common} rows="3" maxlength="300">${esc(v)}</textarea>${copy}`;
  }
  if (f.type === 'date') {
    const dv = data[f.key] || blankDate();
    const [y0, y1] = f.years;
    const years = []; for (let y = y1; y >= y0; y--) years.push(y);
    const days = []; for (let d = 1; d <= daysIn(dv.y, dv.m); d++) days.push(d);
    const opt = (list, sel, ph, label) => `<option value="">${ph}</option>` + list.map((x, i) => { const val = label ? i + 1 : x; return `<option value="${val}" ${String(val) === String(sel) ? 'selected' : ''}>${label ? x : val}</option>`; }).join('');
    return `<div class="date3" role="group" aria-label="${esc(f.label)}">
      <select id="${id}" data-date="${f.key}" data-part="y" aria-label="Tahun" ${dis}>${opt(years, dv.y, 'TAHUN')}</select>
      <select data-date="${f.key}" data-part="m" aria-label="Bulan" ${dis}>${opt(MONTHS, dv.m, 'BULAN', true)}</select>
      <select data-date="${f.key}" data-part="d" aria-label="Tanggal" ${dis}>${opt(days, dv.d, 'TANGGAL')}</select></div>
      <p class="hint">${dateText(dv) ? 'Terpilih: ' + esc(dateText(dv)) : 'Format: TAHUN/BULAN/TANGGAL, contoh 2000/OKTOBER/19'}</p>`;
  }
  if (f.type === 'region') {
    if (regionFail) return `<input ${common} type="text" value="${esc(v)}" placeholder="Ketik manual">`;
    const rs = regionState(f.level);
    if (rs.state === 'ready') return `<select id="${id}" data-region="${f.level}" ${dis}>${optionsHtml(rs.items.map(i => i.name), v)}</select>`;
    const ph = rs.state === 'loading' ? 'Memuat…' : 'Pilih ' + SECTIONS[1].fields[f.level - 1].label.toLowerCase() + ' dahulu';
    return `<select id="${id}" disabled><option>${esc(ph)}</option></select>`;
  }
  // text | tel | number
  const attrs = [
    `type="${f.type === 'number' ? 'number' : f.type === 'tel' ? 'tel' : 'text'}"`,
    f.type === 'number' ? `min="${f.min}" max="${f.max}" step="${f.step || 1}" inputmode="${f.step ? 'decimal' : 'numeric'}"` : '',
    f.digits ? `inputmode="numeric" maxlength="${f.digits}" data-digits="1"` : '',
    f.list ? `list="dl_${f.key}"` : '',
    f.type === 'text' && !f.digits ? 'maxlength="100"' : '',
    'autocomplete="off"',
  ].join(' ');
  const input = `<input ${common} ${attrs} value="${esc(v)}">`;
  const list = f.list ? `<datalist id="dl_${f.key}">${f.list.map(o => `<option value="${esc(o)}">`).join('')}</datalist>` : '';
  return (f.suffix ? `<div class="suffix">${input}<span>${esc(f.suffix)}</span></div>` : input) + list;
}

function classOptions(id){return String(schools.find(x=>x.id===id)?.level||'').trim().toUpperCase()==='RA'?['KELOMPOK A','KELOMPOK B']:OPT.kelas;}
function fieldHtml(f, locked) {
  if(f.key==='kelas')f={...f,options:classOptions(schoolId)};
  if (f.show && !f.show(data)) return '';
  const id = 'f_' + f.key, err = errors[f.key] || (flagged.has(f.key)?'Admin meminta perbaikan kolom ini.':'');
  const req = typeof f.req === 'function' ? f.req(data) : f.req;
  return `<div class="field${f.wide ? ' wide' : ''}${f.type === 'date' ? ' span2' : ''}${err ? ' has-error' : ''}" data-field="${f.key}">
    <label for="${id}">${esc(f.label)}${req ? ' <span class="req">*</span>' : ''}</label>
    ${controlHtml(f, id, locked)}
    ${f.hint && f.type !== 'date' ? `<p class="hint">${esc(f.hint)}</p>` : ''}
    <p class="error" ${err ? '' : 'hidden'}>${esc(err || '')}</p></div>`;
}

function docsHtml(locked) {
  const cards = DOCS.map(doc => {
    const file = files[doc.key], err = errors[doc.key], isImg = file && /^image\//.test(file.type);
    const preview = !file ? '' : isImg
      ? `<img class="thumb" src="${docUrl(doc.key)}" alt="Pratinjau ${esc(doc.label)}">`
      : `<div class="thumb pdf">PDF</div>`;
    return `<div class="doc${err ? ' has-error' : ''}${flagged.has(doc.key) ? ' flagged' : ''}" data-field="${doc.key}">
      <h3>${esc(doc.label)} <span class="req">*</span></h3>
      <p class="hint">${doc.types.join(', ').toUpperCase()} · maks. ${doc.max / 1024 / 1024} MB${doc.hint ? ' · ' + esc(doc.hint) : ''}</p>
      ${flagged.has(doc.key) ? '<p class="error">Admin meminta dokumen ini diganti.</p>' : ''}
      <div class="docrow">${preview}<div>${file ? `<b>${esc(file.name)}</b><br><small class="nocaps">${fmtSize(file.size)}</small>` : '<span class="muted">Belum ada file</span>'}</div></div>
      ${locked ? '' : `<input type="file" id="in_${doc.key}" data-doc="${doc.key}" accept="${doc.types.map(t => '.' + t).join(',')}" hidden>
      <div class="actions"><button type="button" class="secondary" data-action="pick" data-key="${doc.key}">${file ? 'Ganti file' : 'Pilih file'}</button>${file ? `<button type="button" class="secondary" data-action="unpick" data-key="${doc.key}">Hapus</button>` : ''}</div>`}
      <p class="error" ${err ? '' : 'hidden'}>${esc(err || '')}</p></div>`;
  }).join('');
  const consent = `<div class="consent${errors.setuju ? ' has-error' : ''}" data-field="setuju"><label class="check"><input type="checkbox" data-key="setuju" ${data.setuju ? 'checked' : ''} ${locked ? 'disabled' : ''}>
    <span>Saya menyatakan bahwa data dan dokumen yang diunggah adalah benar, dan menyetujui pemrosesan data untuk administrasi madrasah.</span></label>
    <p class="error" ${errors.setuju ? '' : 'hidden'}>${esc(errors.setuju || '')}</p></div>`;
  return `<div class="docs">${cards}</div>${consent}`;
}

/* ---------------- Halaman: landing ---------------- */
function landing(mode='home') {
 role=null; exitBtn.hidden=true;
 const hero='<div class="hero"><span class="eyebrow">LAYANAN DIGITAL MADRASAH</span><h1>Portal Pendaftaran Online<br>Siswa RA dan Madrasah</h1><p>Administrasi siswa yang terintegrasi, tertib dan mudah diakses.</p><div class="hero-motto">BERILMU · BERAKHLAK · BERPRESTASI</div></div>';
 const register=mode==='register', admin=mode==='admin';
 const panel=mode==='home'?'<h1>Selamat datang</h1><p>Pilih layanan yang Anda perlukan.</p><div style="display:grid;gap:12px"><button data-access="register">Pendaftaran siswa baru</button><small>Buat akun untuk mengisi biodata siswa.</small><button data-access="student" class="secondary">Login peserta didik</button><small>Lanjutkan biodata dan cek status pendaftaran.</small><button data-access="admin" class="secondary">Login administrator</button></div><p id="authmsg" role="status"></p>':'<h1>'+(register?'Daftar akun peserta didik':admin?'Login administrator':'Login peserta didik')+'</h1><p class="muted">'+(register?'Gunakan email aktif milik orang tua/wali atau pendaftar.':'Masuk menggunakan akun terdaftar.')+'</p><form id="login"><label>Email<input name="email" type="email" required autocomplete="username"></label><label>Password<span style="display:flex;align-items:center;gap:6px"><input name="password" type="password" required autocomplete="'+(register?'new-password':'current-password')+'" minlength="8" style="flex:1;min-width:0"><button type="button" id="toggle-password" aria-label="Lihat password" aria-pressed="false" class="secondary" style="width:44px;padding:10px;flex-shrink:0"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/><path id="eye-slash" d="M3 3l18 18" style="display:none"/></svg></button></span></label><button type="submit">'+(register?'Buat akun':'Masuk')+'</button><button type="button" class="secondary" data-access="home">Kembali</button><p id="authmsg" role="status"></p></form>';
 app.innerHTML='<div class="landing premium-login">'+hero+'<section class="auth"><span class="eyebrow">AKSES PORTAL</span>'+notice+panel+'</section></div>';
 app.querySelectorAll('[data-access]').forEach(b=>b.onclick=()=>landing(b.dataset.access));
 const toggle=document.querySelector('#toggle-password');if(toggle)toggle.onclick=()=>{const p=document.querySelector('#login input[name="password"]');const visible=p.type==='password';p.type=visible?'text':'password';toggle.setAttribute('aria-pressed',String(visible));toggle.setAttribute('aria-label',visible?'Sembunyikan password':'Lihat password');toggle.querySelector('#eye-slash').style.display=visible?'':'none';};
 const f=document.querySelector('#login');if(f)f.onsubmit=async e=>{e.preventDefault();await authAction(register,f,admin);};
}
function registrationSuccess(){return new Promise(resolve=>{const d=document.createElement('dialog');d.setAttribute('aria-labelledby','registration-title');d.style.cssText='border:0;border-radius:16px;padding:32px;max-width:calc(100vw - 32px);width:430px;text-align:center;box-shadow:0 16px 70px #0004;color:#17382e';d.innerHTML='<style>dialog::backdrop{background:rgba(0,0,0,.48)}@keyframes portalCheck{from{transform:scale(.65);opacity:0}to{transform:scale(1);opacity:1}}</style><div style="margin:0 auto 20px;width:76px;height:76px;border:3px solid #b9dfaa;border-radius:50%;display:grid;place-items:center;color:#58a64c;font-size:48px;animation:portalCheck .35s ease-out">✓</div><h2 id="registration-title">Pendaftaran Akun Berhasil!</h2><p>Akun Anda telah aktif. Silakan lanjutkan pengisian biodata peserta didik.</p><button type="button">Lanjutkan</button>';document.body.append(d);d.querySelector('button').onclick=()=>d.close();d.addEventListener('close',()=>{d.remove();resolve();},{once:true});d.showModal();});}
function submissionSuccess(){return new Promise(resolve=>{const d=document.createElement('dialog');d.setAttribute('aria-labelledby','submission-title');d.style.cssText='border:0;border-radius:16px;padding:32px;max-width:calc(100vw - 32px);width:430px;text-align:center;box-shadow:0 16px 70px #0004;color:#17382e';d.innerHTML='<style>dialog::backdrop{background:rgba(0,0,0,.48)}@keyframes portalCheck{from{transform:scale(.65);opacity:0}to{transform:scale(1);opacity:1}}</style><div style="margin:0 auto 20px;width:76px;height:76px;border:3px solid #b9dfaa;border-radius:50%;display:grid;place-items:center;color:#58a64c;font-size:48px;animation:portalCheck .35s ease-out">✓</div><h2 id="submission-title">DATA BERHASIL DIKIRIM!</h2><p>Alhamdulillah, data Anda berhasil terkirim kepada admin dan saat ini menunggu proses verifikasi. Silakan menunggu hingga seluruh data siswa/i selesai diverifikasi oleh admin.</p><p style="background:#e8f2ff;color:#24568d;padding:12px;border-radius:8px">Status: Menunggu Verifikasi</p><button type="button">OK, SAYA MENGERTI</button>';document.body.append(d);d.querySelector('button').onclick=()=>d.close();d.addEventListener('close',()=>{d.remove();resolve();},{once:true});d.showModal();});}
async function authAction(register,f,admin){
 const msg=document.querySelector('#authmsg'); const buttons=f.querySelectorAll('button'); buttons.forEach(b=>b.disabled=true);
 try{const credentials={email:f.email.value.trim(),password:f.password.value}; const result=register?await db.auth.signUp(credentials):await db.auth.signInWithPassword(credentials); if(result.error)throw result.error; if(result.data.session){const user=result.data.session.user;let membership;try{membership=await checked(db.from('admin_members').select('user_id').eq('user_id',user.id).maybeSingle());if(Boolean(membership)!==admin)throw Error(membership?'Akun administrator tidak dapat masuk melalui menu peserta didik. Silakan gunakan Login administrator.':'Akun peserta didik tidak memiliki akses administrator. Silakan gunakan Login peserta didik.');}catch(accessError){await checked(db.auth.signOut({scope:'local'}));throw accessError;}if(register)await registrationSuccess();else await portalNotice(true,'LOGIN BERHASIL','Akun Anda berhasil diautentikasi.');await startSession(result.data.session.user);}else msg.textContent='Periksa email untuk konfirmasi akun.';}catch(e){const m=String(e.message||'');const wait=m.match(/(\d+)\s*seconds?/i);msg.textContent=wait?'Mohon tunggu '+wait[1]+' detik sebelum mencoba kembali. Sistem membatasi permintaan untuk keamanan akun.':/rate limit|too many requests/i.test(m)?'Batas permintaan sementara tercapai. Silakan coba kembali nanti.':/invalid login credentials/i.test(m)?'Email atau password tidak sesuai.':/email not confirmed/i.test(m)?'Email belum dikonfirmasi. Silakan periksa kotak masuk dan spam.':m;await portalNotice(false,register?'PENDAFTARAN GAGAL':'LOGIN GAGAL',msg.textContent,'Perbaiki');}finally{buttons.forEach(b=>b.disabled=false);}
}
/* ---------------- Halaman: formulir pendaftar ---------------- */
const stepHasError = i => {
  const s = SECTIONS[i];
  return s.docs ? DOCS.some(d => errors[d.key]) || !!errors.setuju : s.fields.some(f => errors[f.key]);
};

function form() {
  role = 'student';
  const locked = isLocked(), sec = SECTIONS[step], last = step === SECTIONS.length - 1;
  const nErr = Object.keys(errors).length;
  const banner = status === 'Perlu perbaikan' && (adminNote || flagged.size)
    ? `<section style="border:2px solid #c99b42;background:#fffaf0;border-radius:14px;padding:22px;margin:18px 0"><h2 style="color:#805b19">Catatan Perbaikan dari Admin</h2><p style="white-space:pre-wrap">${esc(adminNote || "Silakan perbaiki bagian berikut.")}</p>${flagged.size?`<ul>${[...flagged].map(k=>`<li>${esc((DOCS.find(d=>d.key===k)||FIELD[k]||{label:k}).label)}</li>`).join("")}</ul>`:""}<p>Perbaiki hanya bagian yang diminta, lalu kirim kembali untuk verifikasi.</p></section>`
    : status === 'Dikirim' ? '<div role="status" style="border:2px solid #21845c;background:#e7f5ec;border-radius:14px;padding:24px;margin:20px 0;color:#155e46"><h2 style="font-size:clamp(20px,3vw,26px);margin:0 0 12px">✓ BIODATA BERHASIL DIKIRIM</h2><p style="font-size:18px;font-weight:600;line-height:1.6">Alhamdulillah, biodata Anda berhasil dikirim kepada admin dan sedang menunggu proses verifikasi.</p><p style="font-size:17px;line-height:1.6">Silakan menunggu hingga data siswa/i selesai diverifikasi oleh admin. Pengisian biodata dikunci sementara selama proses verifikasi.</p><p style="font-size:17px;font-weight:700;border-top:1px solid #b5d9c5;padding-top:12px;margin-bottom:0">Status: Menunggu Verifikasi Admin</p></div>'
    : status === 'Terverifikasi' ? '<div role="status" style="border:2px solid #21845c;background:#e7f5ec;border-radius:14px;padding:24px;margin:20px 0;color:#155e46"><h2 style="font-size:clamp(22px,3vw,28px);margin:0 0 12px">✓ BIODATA BERHASIL DIVERIFIKASI!</h2><p style="font-size:20px;font-weight:700;line-height:1.6">Alhamdulillah, akun Anda telah berhasil disetujui oleh admin.</p><p style="font-size:18px;line-height:1.6">Silakan melakukan konfirmasi kepada pihak madrasah terkait agenda dan tahapan selanjutnya.</p><p style="font-size:17px;line-height:1.6">Terima kasih telah melengkapi seluruh data dan dokumen pendaftaran.</p><p style="font-size:18px;font-weight:700;border-top:1px solid #b5d9c5;padding-top:12px;margin-bottom:0">Status pendaftaran: TERVERIFIKASI</p></div>' : '';
  app.innerHTML = `${notice}<h1>Biodata siswa</h1><p>Sekolah: <b>${esc(schoolName(schoolId))}</b></p>${banner}
    ${status === "Terverifikasi" ? "" : '<p class="muted">Silakan lengkapi biodata secara manual pada setiap bagian formulir.</p>'}
    <p>Status: ${badge(status)} · Bagian ${step + 1} dari ${SECTIONS.length}</p>
    <progress max="${SECTIONS.length}" value="${step + 1}"></progress>
    <div class="steps">${SECTIONS.map((s, i) => `<button type="button" class="${i === step ? '' : 'secondary'}${stepHasError(i) ? ' haserr' : ''}" data-step="${i}">${i + 1}. ${esc(s.title)}</button>`).join('')}</div>
    ${nErr ? `<div class="banner err" role="alert">Masih ada <b>${nErr}</b> isian yang belum benar. Bagian bertanda merah perlu diperbaiki.</div>` : ''}
    <section><h2>${esc(sec.title)}</h2>
      ${sec.docs ? docsHtml(locked) : `<div class="grid">${sec.fields.map(f => fieldHtml(f, locked)).join('')}</div>`}
      <div class="actions">
        <button type="button" class="secondary" data-action="prev" ${step === 0 ? 'hidden' : ''}>Sebelumnya</button>
        <button type="button" data-action="next" ${last ? 'hidden' : ''}>Selanjutnya</button>
        ${locked ? '' : `<button type="button" class="secondary" data-action="draft">Simpan draf</button>${last ? '<button type="button" data-action="send">Kirim untuk verifikasi</button>' : ''}`}
      </div>
      <p id="msg" role="status">${esc(flash)}</p></section>`;
  flash = '';
}

function goStep(i) { step = i; form(); window.scrollTo({ top: 0 }); }

function clearError(key) {
  if(FIELD[key]) flagged.delete(key);
  if (!errors[key]) return;
  delete errors[key];
  const box = document.querySelector(`[data-field="${key}"]`);
  if (box) { box.classList.remove('has-error'); const p = box.querySelector('.error'); if (p) p.hidden = true; }
}

async function compressDocument(file,key){
 if(file.size<=350*1024||!/\.(jpe?g|png)$/i.test(file.name))return file;
 let bitmap;
 try{
 bitmap=await createImageBitmap(file);
 const max=key==='doc_foto'?1600:2600;
 const scale=Math.min(1,max/Math.max(bitmap.width,bitmap.height));
 const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
 const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
 const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.88));
 if(!blob||blob.size>=file.size)return file;
 return new File([blob],file.name.replace(/\.[^.]+$/,'.jpg'),{type:'image/jpeg'});
 }catch(e){return file;}finally{bitmap?.close();}
}
async function pickFile(key, file) {
  const doc = DOCS.find(d => d.key === key), msg = await checkFile(file, doc);
  if (msg) { errors[key] = msg; flash = ''; form(); return; }
  const originalSize=file.size;file=await compressDocument(file,key);files[key] = file; flagged.delete(key); delete errors[key]; if(file.size<originalSize)flash='Dokumen dikompres: '+fmtSize(originalSize)+' menjadi '+fmtSize(file.size)+'.';form();
}

async function submitForm() {
  errors = validateAll(data, files, classOptions(schoolId));
  flagged.forEach(k => { if (FIELD[k]) return; if (DOCS.some(d=>d.key===k) && !errors[k]) errors[k] = 'Perbaiki bagian ini sesuai catatan admin.'; });
  const keys = Object.keys(errors);
  if (keys.length) {
    const first = SECTIONS.findIndex((_, i) => stepHasError(i));
    flash = 'Periksa kembali isian yang ditandai merah.';
    step = first < 0 ? step : first; form();
    await portalNotice(false,'DATA BELUM LENGKAP ATAU BELUM VALID','Masih ada '+keys.length+' bagian yang perlu diperbaiki. Silakan lengkapi isian dan dokumen berikut.','Perbaiki',keys.map(k=>((FIELD[k]||DOCS.find(d=>d.key===k)||{label:k==='setuju'?'Persetujuan':k}).label)+': '+errors[k]));
    document.querySelector('.has-error')?.scrollIntoView({ block: 'center' });
    return;
  }
  if(saving)return; const send=document.querySelector('[data-action="send"]');if(send){send.disabled=true;send.textContent='Mengirim data...';} try { await saveApplication('Dikirim'); } catch(e) { flash=/fetch|network/i.test(e.message)?'Koneksi ke server terputus. Data tetap di halaman ini. Silakan coba kirim kembali tanpa refresh.':e.message; form(); await portalNotice(false,'PENGIRIMAN GAGAL',flash||e.message,'Perbaiki'); return; } status = 'Dikirim'; errors = {};
  step = 0; form(); window.scrollTo({ top: 0 });
  await submissionSuccess();
}

/* ---------------- Event: formulir ---------------- */
app.addEventListener('input', e => {
  const t=e.target; if(t.matches('textarea,input:not([type]),input[type="text"],input[type="search"]') && !['email','password'].includes(t.name) && !/email|password/i.test(t.dataset.key||'')){const p=t.selectionStart,q=t.selectionEnd;const upper=t.value.toLocaleUpperCase('id-ID');if(t.value!==upper){t.value=upper;if(p!==null&&q!==null)t.setSelectionRange(p,q);}}
  const el = e.target, k = el.dataset.key;
  if (!k || el.tagName === 'SELECT' || el.type === 'checkbox') return;
  if (el.dataset.digits) el.value = el.value.replace(/\D/g, '');
  data[k] = el.value; clearError(k);
});

app.addEventListener('change', async e => {
  const el = e.target;
  if (el.id === 'excelFile') return importFromInput(el);
  if (el.dataset.doc) { if (el.files[0]) await pickFile(el.dataset.doc, el.files[0]); return; }
  if (el.dataset.date) {
    const k = el.dataset.date, dv = { ...(data[k] || blankDate()), [el.dataset.part]: el.value };
    if (dv.d && +dv.d > daysIn(dv.y, dv.m)) dv.d = '';
    data[k] = dv; clearError(k); return form();
  }
  if (el.dataset.region != null) {
    const lv = +el.dataset.region; data[REGION_KEYS[lv]] = el.value;
    REGION_KEYS.slice(lv + 1).forEach(k => { data[k] = ''; });
    clearError(REGION_KEYS[lv]); return form();
  }
  const k = el.dataset.key;
  if (!k) return;
  if (el.type === 'checkbox') { data[k] = el.checked; clearError(k); return; }
  data[k] = el.value; clearError(k);
  if (FIELD[k]?.rerender) form();
});

app.addEventListener('click', async e => {
  const b = e.target.closest('button');
  if (!b) return;
  const act = b.dataset.action;
  if (b.dataset.step != null) return goStep(+b.dataset.step);
  if (act === 'prev') return goStep(step - 1);
  if (act === 'next') return goStep(step + 1);
  if (act === 'draft') { try { await saveApplication(status); flash='Draf tersimpan online.'; } catch(e){flash=e.message;} return form(); }
  if (act === 'send') return submitForm();
  if (act === 'pick') return document.querySelector('#in_' + b.dataset.key).click();
  if (act === 'unpick') { delete files[b.dataset.key]; return form(); }
  if (act === 'copy') { data[b.dataset.key] = data[b.dataset.from] || ''; clearError(b.dataset.key); return form(); }
  if (b.id === 'template') return downloadTemplate();
  if (b.id === 'import') return document.querySelector('#excelFile').click();
  adminClick(b);
});

async function importFromInput(input) {
  const file = input.files[0]; input.value = '';
  try {
    if (!file) return;
    const res = await importExcel(file);
    if (!confirm('Ganti biodata saat ini dengan isi Excel?')) return;
    data = { ...data, ...res.data }; errors = {}; step = 0;
    flash = 'Import berhasil. Periksa kembali semua kolom, khususnya tanggal dan nomor identitas.' + (res.warnings.length ? ' Dilewati: ' + res.warnings.join('; ') : '');
    form();
  } catch (err) { flash = err.message; form(); }
}

/* ---------------- Halaman: admin ---------------- */
let adminMenu='dashboard', adminRows=[], schools=[], schoolId=null, adminSchool='';
const schoolName=id=>schools.find(x=>x.id===id)?.name||'Belum ditentukan';
const schoolOptions=()=>schools.map(x=>'<option value="'+esc(x.id)+'">'+esc(x.name)+' — '+esc(x.npsn)+'</option>').join('');
const adminMenus=[['dashboard','Dashboard'],['schools','Data sekolah'],['all','Seluruh pendaftaran'],['Dikirim','Menunggu verifikasi'],['Terverifikasi','Terverifikasi'],['Perlu perbaikan','Perlu perbaikan'],['Draf','Draf pendaftaran']];
function adminShell(content){
 return '<div class="admin-layout"><aside class="admin-sidebar"><small>ADMINISTRATOR</small><h2>Portal Multi-Sekolah</h2><nav>'+adminMenus.map(([key,label])=>'<button type="button" data-menu="'+esc(key)+'" class="'+(adminMenu===key?'active':'')+'">'+esc(label)+(key==='dashboard'?'':' <span>'+adminRows.filter(r=>key==='all'||r.status===key).length+'</span>')+'</button>').join('')+'</nav></aside><div class="admin-content">'+notice+content+'</div></div>';
}
function bindAdminNav(){app.querySelectorAll('[data-menu]').forEach(b=>b.onclick=()=>{adminMenu=b.dataset.menu;if(adminMenu==='Dikirim')adminSchool='';adminHome();});}
async function adminHome(){
 role='admin'; app.innerHTML=notice+'<p>Memuat data...</p>';
 try{adminRows=await checked(db.from('applications').select('id,biodata,status,created_at,school_id').order('created_at',{ascending:false}));schools=await checked(db.from('schools').select('*').order('name'));if(adminMenu==='schools')renderSchools();else renderAdminList();}catch(e){app.textContent=e.message;}
}
function renderSchools(){
 app.innerHTML=adminShell('<h1>Master data sekolah</h1><section><form id="school-form"><label>Nama sekolah<input name="name" required></label><label>NPSN<input name="npsn" pattern="[0-9]{8}" required></label><label>Jenjang<select name="level">'+['RA','TK','SD','MI','SMP','MTs','SMA','MA','SMK','Lainnya'].map(x=>'<option>'+x+'</option>').join('')+'</select></label><label>Alamat<input name="address"></label><button>Tambah sekolah</button><p id="school-msg"></p></form></section><section>'+schools.map(x=>'<p><b>'+esc(x.name)+'</b> — '+esc(x.npsn)+' — '+esc(x.level)+' <button data-school="'+esc(x.id)+'">Lihat siswa</button></p>').join('')+'</section>');bindAdminNav();app.querySelectorAll('[data-school]').forEach(b=>b.onclick=()=>{adminSchool=b.dataset.school;adminMenu='all';renderAdminList();});document.querySelector('#school-form').onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target);try{await checked(db.from('schools').insert(Object.fromEntries(f)));adminHome();}catch(err){document.querySelector('#school-msg').textContent=err.message;}};
}
function renderAdminList(){
 const label=adminMenus.find(m=>m[0]===adminMenu)?.[1]||'Dashboard';
 const rows=adminRows.filter(r=>['all','dashboard'].includes(adminMenu)||r.status===adminMenu);
 const stats=adminMenu==='dashboard'?'<div class="admin-stats">'+adminMenus.slice(1).map(([key,title])=>'<button type="button" data-menu="'+esc(key)+'"><small>'+esc(title)+'</small><strong>'+adminRows.filter(r=>key==='all'||r.status===key).length+'</strong></button>').join('')+'</div>':'';
 app.innerHTML=adminShell('<h1>'+esc(label)+'</h1>'+stats+'<section><h2>Data pendaftaran</h2><div class="admin-filters"><select id="admin-school"><option value="">'+(adminMenu==='Dikirim'?'Semua sekolah':'Pilih sekolah')+'</option><option value="legacy">Belum ditentukan</option>'+schoolOptions()+'</select><input id="admin-search" placeholder="Cari nama siswa" aria-label="Cari nama siswa"><select id="admin-class" aria-label="Filter kelas"><option value="">Semua kelas</option>'+(adminSchool?classOptions(adminSchool):[...new Set([...OPT.kelas,'KELOMPOK A','KELOMPOK B'])]).map(k=>'<option>'+esc(k)+'</option>').join('')+'</select></div><div class="admin-table"><table><thead><tr><th>Nama siswa</th><th>Nama sekolah</th><th>Kelas</th><th>Tanggal</th><th>Status</th><th>Aksi</th></tr></thead><tbody id="admin-rows"></tbody></table></div></section>');
 bindAdminNav();document.querySelector('#admin-school').value=adminSchool;
 function draw(){const q=document.querySelector('#admin-search').value.toLowerCase(),k=document.querySelector('#admin-class').value;const selected=document.querySelector('#admin-school').value;adminSchool=selected;const filtered=rows.filter(r=>(!selected?adminMenu==='Dikirim':(selected==='legacy'?!r.school_id:r.school_id===selected))).filter(r=>String(r.biodata.nama||'').toLowerCase().includes(q)&&(!k||r.biodata.kelas===k));document.querySelector('#admin-rows').innerHTML=filtered.map(r=>'<tr><td>'+esc(r.biodata.nama||'Belum diisi')+'</td><td>'+esc(schoolName(r.school_id))+'</td><td>'+esc(r.biodata.kelas||'—')+'</td><td>'+esc(new Date(r.created_at).toLocaleDateString('id-ID'))+'</td><td>'+badge(r.status)+'</td><td><button type="button" data-review="'+esc(r.id)+'">Periksa</button></td></tr>').join('')||'<tr><td colspan="6">Belum ada data yang sesuai.</td></tr>';app.querySelectorAll('[data-review]').forEach(b=>b.onclick=async()=>{try{await loadApplication(b.dataset.review);adminReview();}catch(e){alert(e.message);}});}
 document.querySelector('#admin-school').onchange=()=>{const c=document.querySelector('#admin-class');c.innerHTML='<option value="">Semua kelas</option>'+(document.querySelector('#admin-school').value?classOptions(document.querySelector('#admin-school').value):[...new Set([...OPT.kelas,'KELOMPOK A','KELOMPOK B'])]).map(k=>'<option>'+esc(k)+'</option>').join('');draw();};document.querySelector('#admin-search').oninput=draw;document.querySelector('#admin-class').onchange=draw;draw();
}
function reviewValue(f, v) {
  if (isDateField(f)) return dateText(v) || '—';
  return String(v ?? '').trim() || '—';
}

function adminReview() {
  const r = resolveData(data), copied = data.wali_pilihan !== WALI_LAIN;
  const sections = SECTIONS.filter(s => !s.docs).map(s => {
    const rows = s.fields.filter(f => {
      if (copied && f.key.startsWith('wali_') && f.key !== 'wali_pilihan') return !isEmpty(f, r[f.key]);
      return !f.show || f.show(data);
    }).map(f => `<div class="${f.wide ? 'wide' : ''}"><small class="nocaps">${esc(f.label)}</small><p>${esc(reviewValue(f, r[f.key]))}</p></div>`).join('');
    return `<section id="review-${SECTIONS.indexOf(s)}"><h2>${esc(s.title)}</h2><div class="grid">${rows}</div></section>`;
  }).join('');
  const editable = status === 'Dikirim';
  const docs = DOCS.map(d => {
    const file = files[d.key], isImg = file && /^image\//.test(file.type);
    return `<div class="doc"><h3>${esc(d.label)}</h3>
      ${isImg ? `<a href="${docUrl(d.key)}" target="_blank" rel="noopener"><img class="thumb big" src="${docUrl(d.key)}" alt="${esc(d.label)}"></a>` : `<div class="thumb pdf">PDF</div>`}
      <p><b>${esc(file?.name || 'Belum tersedia')}</b> · ${file ? fmtSize(file.size) : '—'}<br><a href="${docUrl(d.key)}" target="_blank" rel="noopener">Buka dokumen</a></p>
      ${editable ? `<label class="check"><input type="checkbox" data-ok="${d.key}" ${docOk[d.key] ? 'checked' : ''}><span>Dokumen sesuai dengan data</span></label><label class="check"><input type="checkbox" data-fix="${d.key}"><span>Minta ganti dokumen ini</span></label>` : ''}</div>`;
  }).join('');
  app.innerHTML = adminShell(`<p><button type="button" class="secondary" data-action="back">← Kembali</button></p><h1>Periksa biodata</h1><p>Sekolah: ${esc(schoolName(schoolId))}</p><p>Status: ${badge(status)}</p>
    <nav class="review-nav">${SECTIONS.filter(s=>!s.docs).map(s=>`<a href="#review-${SECTIONS.indexOf(s)}">${esc(s.title)}</a>`).join("")}<a href="#review-docs">Dokumen</a></nav>${sections}<section id="review-docs"><h2>Dokumen</h2><div class="docs">${docs}</div></section>
    ${editable ? `<section><h2>Keputusan verifikasi</h2>
      <label for="note">Catatan perbaikan (tuliskan biodata yang perlu diperbaiki; tandai dokumen hanya jika perlu diganti)</label>
      <textarea id="note" rows="3" maxlength="500">${esc(adminNote)}</textarea>
      <div class="actions"><button type="button" data-action="approve">Verifikasi</button><button type="button" class="secondary" data-action="fix">Minta perbaikan</button></div>
      <p id="msg" role="status">${esc(flash)}</p></section>` : ''}`);
  bindAdminNav();
  flash = '';
}

async function adminClick(b) {
  const act = b.dataset.action;
  if (act === 'review') { return adminReview(); }
  if (act === 'back') return adminHome();
  const noteEl = document.querySelector('#note');
  if (noteEl) adminNote = noteEl.value.trim().toLocaleUpperCase('id-ID'); // jangan hilang saat tampilan dimuat ulang
  if (act === 'approve') {
    if (document.querySelector('[data-fix]:checked')) { flash = 'Masih ada dokumen yang diminta diganti. Hapus tanda tersebut atau pilih Minta perbaikan.'; document.querySelector('#msg').textContent=flash; await portalNotice(false,'VERIFIKASI BELUM DAPAT DILAKUKAN',flash,'Perbaiki'); return; }
    try{await checked(db.from('applications').update({status:'Terverifikasi',admin_note:'',flagged:[],doc_ok:docOk}).eq('id',applicationId).select('id').single());await portalNotice(true,'VERIFIKASI BERHASIL','Data siswa berhasil diverifikasi.');return adminHome();}catch(e){flash=e.message;await portalNotice(false,'VERIFIKASI GAGAL',e.message,'Perbaiki');return adminReview();}
  }
  if (act === 'fix') {
    const note = adminNote.toLocaleUpperCase('id-ID'), bad = [...document.querySelectorAll('[data-fix]:checked')].map(el=>el.dataset.fix);
    if (!note && !bad.length) { flash = 'Isi catatan perbaikan.'; await portalNotice(false,'CATATAN BELUM LENGKAP',flash,'Perbaiki'); return adminReview(); }
    try{await checked(db.from('applications').update({status:'Perlu perbaikan',admin_note:note,flagged:bad,doc_ok:docOk}).eq('id',applicationId).select('id').single());await portalNotice(true,'PERMINTAAN PERBAIKAN TERKIRIM','Catatan perbaikan berhasil dikirim kepada peserta.');return adminHome();}catch(e){flash=e.message;await portalNotice(false,'PENGIRIMAN GAGAL',e.message,'Perbaiki');return adminReview();}
  }
}
app.addEventListener('change', e => { if (e.target.dataset.ok) docOk[e.target.dataset.ok] = e.target.checked; });

const db=window.supabase.createClient('https://uompxifhnvdzzhcgeaov.supabase.co','sb_publishable_JlYinzTRletuatCTaOxQFw_IdMzNyjj');
let currentUser=null, applicationId=null, storedDocs={}, saving=false;
async function checked(p){const r=await p;if(r.error)throw r.error;return r.data;}
function resetData(){Object.values(urls).forEach(u=>URL.revokeObjectURL(u.href));Object.keys(urls).forEach(k=>delete urls[k]);data={};files={};errors={};step=0;status='Draf';adminNote='';flagged=new Set();docOk={};storedDocs={};applicationId=null;schoolId=null;}
async function loadApplication(id){
 resetData();const row=await checked(db.from('applications').select('*').eq('id',id).single());applicationId=row.id;schoolId=row.school_id;data=row.biodata;status=row.status;adminNote=row.admin_note;flagged=new Set(row.flagged);docOk=row.doc_ok;
 const bucket=db.storage.from('student-documents');const objects=await checked(bucket.list(id));
 for(const doc of DOCS){const item=objects.find(o=>o.name===doc.key);if(!item)continue;const blob=await checked(bucket.download(id+'/'+doc.key));const ext=blob.type==='application/pdf'?'pdf':blob.type==='image/png'?'png':'jpg';files[doc.key]=new File([blob],doc.key+'.'+ext,{type:blob.type});storedDocs[doc.key]=files[doc.key];}
}
async function startSession(user){
 resetData();currentUser=user;exitBtn.hidden=false;
 const membership=await checked(db.from('admin_members').select('user_id').eq('user_id',user.id).maybeSingle());
 if(membership)return adminHome();
 const rows=await checked(db.from('applications').select('id').eq('user_id',user.id).order('created_at',{ascending:false}).limit(1));if(rows.length)await loadApplication(rows[0].id);schools=await checked(db.from('schools').select('*').order('name'));if(!schoolId&&!isLocked())chooseSchool();else form();
}
function chooseSchool(){
 app.innerHTML=notice+'<section><h1>Cari sekolah Anda</h1><form id="choose-school"><label for="school-query">Nama sekolah atau NPSN</label><input id="school-query" type="search" autocomplete="off" placeholder="KETIK NAMA SEKOLAH ATAU NPSN"><p class="hint">Ketik minimal 3 karakter untuk mencari sekolah.</p><div id="school-results" aria-live="polite"></div><p id="school-selected" role="status"></p><p>Jika sekolah belum tersedia, hubungi administrator pusat.</p><button id="school-next" disabled>Lanjutkan</button></form></section>';
 const q=document.querySelector('#school-query'),results=document.querySelector('#school-results'),selected=document.querySelector('#school-selected'),next=document.querySelector('#school-next');let choice=null;
 q.addEventListener('input',()=>{choice=null;next.disabled=true;selected.textContent='';results.replaceChildren();const term=q.value.trim().toUpperCase();if(term.length<3)return;const matches=schools.filter(x=>String(x.name||'').toUpperCase().includes(term)||String(x.npsn||'').includes(term)).slice(0,10);if(!matches.length){results.textContent='Sekolah tidak ditemukan.';return;}for(const x of matches){const btn=document.createElement('button');btn.type='button';btn.className='secondary';btn.style.cssText='display:block;width:100%;text-align:left;margin:6px 0';btn.textContent=x.name+' — '+x.npsn;btn.onclick=()=>{choice=x.id;q.value=x.name;results.replaceChildren();selected.textContent='✓ Sekolah dipilih: '+x.name;next.disabled=false;};results.append(btn);}});
 document.querySelector('#choose-school').onsubmit=e=>{e.preventDefault();if(!choice)return;schoolId=choice;form();};
}
async function saveApplication(nextStatus){if(!schoolId)throw Error('Pilih sekolah terlebih dahulu.');
 if(saving)throw Error('Penyimpanan sedang berlangsung.');saving=true;
 try{
 if(!applicationId){const row=await checked(db.from('applications').insert({user_id:currentUser.id,biodata:data,school_id:schoolId}).select('id').single());applicationId=row.id;}
 const bucket=db.storage.from('student-documents');
 for(const doc of DOCS){const k=doc.key;if(files[k]&&files[k]!==storedDocs[k]){try{await checked(bucket.upload(applicationId+'/'+k,files[k],{upsert:true,contentType:files[k].type}));}catch(e){throw Error('Upload '+doc.label+': '+e.message);}storedDocs[k]=files[k];}else if(!files[k]&&storedDocs[k]){await checked(bucket.remove([applicationId+'/'+k]));delete storedDocs[k];}}
 await checked(db.from('applications').update({biodata:data,status:nextStatus,school_id:schoolId}).eq('id',applicationId).select('id').single());
 }finally{saving=false;}
}
exitBtn.onclick=async()=>{try{await checked(db.auth.signOut());resetData();currentUser=null;landing();}catch(e){alert(e.message);}};
(async()=>{try{const session=await checked(db.auth.getSession());if(session.session)await startSession(session.session.user);else landing();}catch(e){landing();document.querySelector('#authmsg').textContent=e.message;}})();
