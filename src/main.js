import { createClient } from '@supabase/supabase-js';

// ضع بيانات مشروع Supabase في ملف .env.local كما هو موضح في README.
const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;
const configured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
const supabase = configured ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY) : null;

const $ = (id) => document.getElementById(id);
const loginView = $('loginView');
const appView = $('appView');
const fields = ['full_name','family_members','phone','national_id','spouse_name','spouse_phone','status','notes'];
let families = [];
let editingId = null;
let toastTimer;

function toast(message, error=false) {
  const el = $('toast');
  el.textContent = message;
  el.className = `toast show${error ? ' error' : ''}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.className = 'toast', 3500);
}
function showLogin() { loginView.classList.remove('hidden'); appView.classList.add('hidden'); }
function showApp() { loginView.classList.add('hidden'); appView.classList.remove('hidden'); }
function escapeHTML(value='') {
  return String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
function value(id) { return $(id).value.trim(); }

async function checkSession() {
  if (!configured) {
    $('loginHint').textContent = 'لم يتم ربط قاعدة البيانات بعد. أضف مفاتيح Supabase باتباع ملف README ثم أعد تشغيل الموقع.';
    $('connectionLabel').textContent = 'قاعدة البيانات غير مهيأة';
    $('loginForm').querySelector('button').disabled = true;
    $('loginForm').querySelector('button').textContent = 'أكمل إعداد قاعدة البيانات أولاً';
    return;
  }
  const { data: { session } } = await supabase.auth.getSession();
  if (session) { showApp(); await loadFamilies(); }
  else showLogin();
  supabase.auth.onAuthStateChange((_event, sessionNow) => {
    if (sessionNow) { showApp(); loadFamilies(); } else showLogin();
  });
}
$('loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!configured) return;
  const button = e.currentTarget.querySelector('button');
  button.disabled = true; button.textContent = 'جارٍ تسجيل الدخول...';
  const { error } = await supabase.auth.signInWithPassword({ email: value('email'), password: $('password').value });
  button.disabled = false; button.textContent = 'تسجيل الدخول';
  if (error) toast('تعذر تسجيل الدخول: ' + error.message, true);
});
$('logoutBtn').addEventListener('click', async () => {
  if (supabase) await supabase.auth.signOut();
  showLogin();
});

async function loadFamilies() {
  $('connectionLabel').textContent = 'متصل بقاعدة البيانات';
  $('familiesBody').innerHTML = '<tr><td colspan="10" class="empty-cell">جاري تحميل البيانات...</td></tr>';
  const { data, error } = await supabase.from('families').select('*').order('serial_no', {ascending:true});
  if (error) { toast('تعذر تحميل السجلات: ' + error.message, true); $('familiesBody').innerHTML = '<tr><td colspan="10" class="empty-cell">حدث خطأ أثناء تحميل البيانات.</td></tr>'; return; }
  families = data || [];
  renderFamilies();
  updateStats();
}
function updateStats() {
  $('totalFamilies').textContent = families.length.toLocaleString('ar-EG');
  const total = families.reduce((sum, row) => sum + Number(row.family_members || 0), 0);
  $('totalMembers').textContent = total.toLocaleString('ar-EG');
  const latest = families.map(x => x.updated_at || x.created_at).filter(Boolean).sort().at(-1);
  $('lastUpdate').textContent = latest ? new Date(latest).toLocaleDateString('ar-EG') : 'لا يوجد';
}
function renderFamilies() {
  const q = value('searchInput').toLocaleLowerCase('ar');
  const filtered = families.filter(row => Object.values(row).some(v => String(v ?? '').toLocaleLowerCase('ar').includes(q)));
  $('familiesBody').innerHTML = filtered.length ? filtered.map(row => `
    <tr>
      <td>${escapeHTML(row.serial_no)}</td><td><strong>${escapeHTML(row.full_name)}</strong></td>
      <td>${escapeHTML(row.family_members)}</td><td>${escapeHTML(row.phone)}</td>
      <td>${escapeHTML(row.national_id)}</td><td>${escapeHTML(row.spouse_name)}</td>
      <td>${escapeHTML(row.spouse_phone)}</td><td>${escapeHTML(row.status)}</td>
      <td>${escapeHTML(row.notes)}</td>
      <td><button class="table-action" data-edit="${row.id}">تعديل</button><button class="table-action delete" data-delete="${row.id}">حذف</button></td>
    </tr>`).join('') : '<tr><td colspan="10" class="empty-cell">لا توجد نتائج مطابقة.</td></tr>';
  $('resultCount').textContent = `عدد النتائج: ${filtered.length} من ${families.length}`;
}
$('searchInput').addEventListener('input', renderFamilies);
$('familiesBody').addEventListener('click', async (e) => {
  const edit = e.target.closest('[data-edit]')?.dataset.edit;
  const del = e.target.closest('[data-delete]')?.dataset.delete;
  if (edit) startEdit(edit);
  if (del) {
    const row = families.find(x => String(x.id) === String(del));
    if (!row || !confirm(`هل أنت متأكد من حذف سجل الأسرة: ${row.full_name}؟`)) return;
    const { error } = await supabase.from('families').delete().eq('id', del);
    if (error) toast('فشل الحذف: ' + error.message, true);
    else { toast('تم حذف السجل.'); await loadFamilies(); }
  }
});
function resetForm() {
  $('familyForm').reset(); $('recordId').value = ''; editingId = null;
  $('formTitle').textContent = 'تسجيل أسرة جديدة'; $('saveBtn').textContent = 'حفظ بيانات الأسرة';
  $('cancelEdit').classList.add('hidden');
}
function startEdit(id) {
  const row = families.find(x => String(x.id) === String(id));
  if (!row) return;
  editingId = id; $('recordId').value = id;
  fields.forEach(key => $(key).value = row[key] ?? '');
  $('formTitle').textContent = 'تعديل بيانات الأسرة'; $('saveBtn').textContent = 'حفظ التعديلات';
  $('cancelEdit').classList.remove('hidden');
  showSection('formSection');
}
$('cancelEdit').addEventListener('click', resetForm);
$('familyForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const payload = {};
  fields.forEach(key => payload[key] = value(key));
  payload.family_members = Number(payload.family_members);
  if (!payload.full_name || !payload.family_members || payload.family_members < 1) { toast('أدخل الاسم وعدد الأفراد بشكل صحيح.', true); return; }
  const button = $('saveBtn'); button.disabled = true; button.textContent = 'جارٍ الحفظ...';
  let result;
  if (editingId) result = await supabase.from('families').update(payload).eq('id', editingId);
  else result = await supabase.from('families').insert(payload);
  button.disabled = false; button.textContent = editingId ? 'حفظ التعديلات' : 'حفظ بيانات الأسرة';
  if (result.error) { toast('تعذر حفظ البيانات: ' + result.error.message, true); return; }
  toast(editingId ? 'تم تحديث بيانات الأسرة.' : 'تم تسجيل الأسرة بنجاح.');
  resetForm(); await loadFamilies(); showSection('familiesSection');
});
function showSection(id) {
  document.querySelectorAll('.page-section').forEach(s => s.classList.toggle('hidden', s.id !== id));
  document.querySelectorAll('.nav-item').forEach(b => b.classList.toggle('active', b.dataset.target === id));
  const titles = {dashboardSection:'لوحة التحكم',familiesSection:'سجل الأسر',formSection:editingId?'تعديل بيانات الأسرة':'تسجيل أسرة جديدة'};
  $('pageTitle').textContent = titles[id] || 'إدارة الأسر';
  if (id === 'formSection' && !editingId) resetForm();
  window.scrollTo({top:0,behavior:'smooth'});
}
document.querySelectorAll('.nav-item').forEach(b => b.addEventListener('click', () => showSection(b.dataset.target)));
document.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => showSection(b.dataset.go)));
$('addFromList').addEventListener('click', () => { resetForm(); showSection('formSection'); });
$('exportBtn').addEventListener('click', () => {
  const headers = ['م','الاسم','عدد الأفراد','رقم الهاتف','الرقم القومي','اسم الزوج','رقم الزوج','الحالة','ملاحظات'];
  const keys = ['serial_no',...fields];
  const csv = [headers, ...families.map(row => keys.map(k => row[k] ?? ''))]
    .map(line => line.map(v => `"${String(v).replace(/"/g,'""')}"`).join(',')).join('\n');
  const blob = new Blob(['\uFEFF' + csv], {type:'text/csv;charset=utf-8;'});
  const url = URL.createObjectURL(blob); const a = document.createElement('a');
  a.href = url; a.download = 'سجل-أسر-جمعية-أحمد-ابن-حنبل.csv'; a.click(); URL.revokeObjectURL(url);
});
$('printBtn').addEventListener('click', () => { showSection('familiesSection'); window.print(); });
checkSession();