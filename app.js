function toggleDrawer(open) {
  document.getElementById('side-drawer')?.classList.toggle('open', open);
  document.getElementById('drawer-backdrop')?.classList.toggle('open', open);
}
 
const SUPABASE_URL = 'https://npwyqnvvjomklbejytbs.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_Q4DNGtD-sntv1TzWorp0eA_swJmg-Hj';
const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

let cachedPlans = [], cachedMembers = [];
let cachedPayments = [];
let currentAttendanceMap = new Map(), selectedAttendanceIds = new Set();
let attStatusFilter = 'all', memberStatusFilter = 'all';
let lastReportRows = [], lastReportHeaders = [];
let compressedPhotoBase64 = null;
let editPhotoBase64 = undefined;

const todayStr = new Date().toISOString().split('T')[0];
const firstOfMonthStr = todayStr.slice(0, 8) + '01';
document.getElementById('m-join').value = todayStr;
document.getElementById('att-date').value = todayStr;
document.getElementById('rep-from').value = firstOfMonthStr;
document.getElementById('rep-to').value = todayStr;
// --- SETTINGS ---
function getGymSettings() {
  return {
    gymName: localStorage.getItem('gym_manager_name') || 'Gym',
    gymAddress: localStorage.getItem('gym_manager_address') || '',
    countryCode: localStorage.getItem('gym_manager_cc') || '91',
    dueDays: Number(localStorage.getItem('gym_manager_due_days')) || 3,
    upiId: localStorage.getItem('gym_manager_upi') || '',
    waFooter: localStorage.getItem('gym_manager_wa_footer') || ''
  };
}
function applyGymSettings() {
  const { gymName } = getGymSettings();
  document.getElementById('header-gym-name').textContent = gymName;
  document.getElementById('login-gym-title').textContent = gymName;
  document.title = gymName + ' Manager';
}
function openSettingsModal() {
  const s = getGymSettings();
  document.getElementById('set-gym-name').value = s.gymName;
  document.getElementById('set-gym-address').value = s.gymAddress;
  document.getElementById('set-country-code').value = s.countryCode;
  document.getElementById('set-due-days').value = s.dueDays;
  document.getElementById('set-upi-id').value = s.upiId;
  document.getElementById('set-wa-footer').value = s.waFooter;
  document.getElementById('settings-modal').classList.remove('hidden');
}
function closeSettingsModal() {
  document.getElementById('settings-modal').classList.add('hidden');
}
function saveGymSettings() {
  localStorage.setItem('gym_manager_name', document.getElementById('set-gym-name').value.trim() || 'Gym');
  localStorage.setItem('gym_manager_address', document.getElementById('set-gym-address').value.trim());
  localStorage.setItem('gym_manager_cc', document.getElementById('set-country-code').value.replace(/\D/g, '') || '91');
  localStorage.setItem('gym_manager_due_days', Math.max(1, Number(document.getElementById('set-due-days').value) || 3));
  localStorage.setItem('gym_manager_upi', document.getElementById('set-upi-id').value.trim());
  localStorage.setItem('gym_manager_wa_footer', document.getElementById('set-wa-footer').value.trim());
  applyGymSettings();
  closeSettingsModal();
  loadMembers();
}
applyGymSettings();

// --- PHOTO COMPRESSION ---
function previewPhoto(event) {
  const file = event.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = function(e) {
    const img = new Image();
    img.onload = function() {
      const canvas = document.createElement('canvas');
      const size = 200;
      canvas.width = size; canvas.height = size;
      const ctx = canvas.getContext('2d');
      const minSide = Math.min(img.width, img.height);
      const sx = (img.width - minSide) / 2;
      const sy = (img.height - minSide) / 2;
      ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
      compressedPhotoBase64 = canvas.toDataURL('image/jpeg', 0.75);
      document.getElementById('photo-preview-img').src = compressedPhotoBase64;
      document.getElementById('photo-preview-wrap').classList.remove('hidden');
    };
    img.src = e.target.result;
  };
  reader.readAsDataURL(file);
}

function clearSelectedPhoto() {
  compressedPhotoBase64 = null;
  document.getElementById('m-photo').value = '';
  document.getElementById('photo-preview-wrap').classList.add('hidden');
}

// --- DIGITAL ID CARD MODAL ---
function openIdCardModal(memberId) {
  const m = cachedMembers.find(x => x.id === memberId);
  if (!m) return;
  const { gymName } = getGymSettings();
  const isExpired = m.expiry_date && m.expiry_date < todayStr;
  const shortCode = '#' + m.id.slice(0, 6).toUpperCase();

  document.getElementById('id-gym-name').textContent = gymName.toUpperCase();
    const addrEl = document.getElementById('id-gym-address');
  if (addrEl) addrEl.textContent = getGymSettings().gymAddress;

  const tag = document.getElementById('id-status-tag');
  tag.textContent = isExpired ? 'EXPIRED' : 'ACTIVE';
  tag.style.background = isExpired ? 'var(--danger)' : 'var(--primary)';
  tag.style.color = isExpired ? '#fff' : '#090a0d';

  const imgEl = document.getElementById('id-photo-img');
  const initEl = document.getElementById('id-photo-init');
  if (m.photo_url) {
    imgEl.src = m.photo_url;
    imgEl.classList.remove('hidden');
    initEl.classList.add('hidden');
  } else {
    imgEl.classList.add('hidden');
    initEl.classList.remove('hidden');
    initEl.textContent = (m.full_name || 'M').charAt(0).toUpperCase();
  }

  document.getElementById('id-member-name').textContent = m.full_name;
  document.getElementById('id-member-code').textContent = shortCode;
  document.getElementById('id-member-phone').textContent = m.phone || '-';
  document.getElementById('id-member-plan').textContent = m.plans?.name || 'Standard';
  document.getElementById('id-join-date').textContent = m.join_date || '-';
  document.getElementById('id-expiry-date').textContent = m.expiry_date || 'No Expiry';

  document.getElementById('id-wa-btn').onclick = () => {
    const phone = formatWhatsAppPhone(m.phone);
    if (!phone) return alert('No valid phone number saved.');
    const msg = '*' + gymName.toUpperCase() + ' - DIGITAL MEMBER PASS*\n\nName: ' + m.full_name + '\nMember ID: ' + shortCode + '\nPlan: ' + (m.plans?.name || 'Membership') + '\nValid Until: ' + (m.expiry_date || '-') + '\n\nShow this pass at the front desk!';
window.open('https://wa.me' + String.fromCharCode(47) + phone + '?text=' + encodeURIComponent(msg), '_blank');
  };

  document.getElementById('idcard-modal').classList.remove('hidden');
}

function closeIdCardModal() {
  document.getElementById('idcard-modal').classList.add('hidden');
}


async function downloadIdCardPNG() {
  const cardEl = document.getElementById('printable-id-card');
  const name = document.getElementById('id-member-name').textContent.replace(/\s+/g, '-').toLowerCase();
  const canvas = await html2canvas(cardEl, { backgroundColor: '#090a0d', scale: 2, useCORS: true });
  const link = document.createElement('a');
  link.download = `${name}-gym-id.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}

// --- WHATSAPP ---
function formatWhatsAppPhone(rawPhone) {
  if (!rawPhone) return null;
  let digits = rawPhone.replace(/\D/g, '');
  if (!digits) return null;
  const { countryCode } = getGymSettings();
  if (digits.length === 10) digits = `${countryCode}${digits}`;
  return digits;
}

function sendWhatsAppReminder(memberId) {
  const member = cachedMembers.find(m => m.id === memberId);
  if (!member) return;
  const phone = formatWhatsAppPhone(member.phone);
  if (!phone) return alert('No valid phone number saved for ' + member.full_name + '.');
  const { gymName, upiId, waFooter } = getGymSettings();
  const planName = member.plans?.name || 'Gym Membership';
  const priceText = member.plans?.price ? ' (₹' + member.plans.price + ')' : '';
  const isExpired = member.expiry_date && member.expiry_date < todayStr;

  let msg = isExpired
    ? 'Hi ' + member.full_name + ', your ' + planName + priceText + ' at ' + gymName + ' Gym expired on ' + member.expiry_date + '. Renew today to keep your fitness streak going!'
    : 'Hi ' + member.full_name + ', friendly reminder from ' + gymName + ' Gym: your ' + planName + priceText + ' is due on ' + (member.expiry_date || 'soon') + '. Visit the front desk anytime to renew!';

  if (upiId) msg += '\n\nPay via UPI: ' + upiId;
  if (waFooter) msg += '\n' + waFooter;

  window.open('https://wa.me' + String.fromCharCode(47) + phone + '?text=' + encodeURIComponent(msg), '_blank');
}

function sendWhatsAppReceipt(memberName, rawPhone, planName, amount, method, payDate) {
  const phone = formatWhatsAppPhone(rawPhone);
  if (!phone) return alert('No valid phone number saved for ' + memberName + '.');
  const { gymName, gymAddress, waFooter } = getGymSettings();
  const titleLine = gymAddress ? gymName + ' Gym (' + gymAddress + ')' : gymName + ' Gym';

  let msg = 'Payment Receipt - ' + titleLine + '\n\nMember: ' + memberName + '\nPlan: ' + (planName || 'Membership') + '\nAmount Paid: ₹' + amount + '\nMethod: ' + method.toUpperCase() + '\nDate: ' + payDate + '\n\nThank you for training with us!';
  if (waFooter) msg += '\n' + waFooter;

  window.open('https://wa.me' + String.fromCharCode(47) + phone + '?text=' + encodeURIComponent(msg), '_blank');
}


// --- AUTH ---
async function checkSession() {
  const { data: { session } } = await db.auth.getSession();
  if (session) {
    document.getElementById('login-section').classList.add('hidden');
    document.getElementById('app-section').classList.remove('hidden');
    loadAllData();
  } else {
    document.getElementById('login-section').classList.remove('hidden');
    document.getElementById('app-section').classList.add('hidden');
  }
}
async function login() {
  const email = document.getElementById('login-email').value.trim();
  const password = document.getElementById('login-password').value;
  const { error } = await db.auth.signInWithPassword({ email, password });
  if (error) document.getElementById('login-error').textContent = error.message;
  else checkSession();
}
async function logout() { await db.auth.signOut(); checkSession(); }

let isHandlingPopState = false;

function showTab(tabName, fromPopState = false) {
  document.querySelectorAll('[id^="tab-"]').forEach(el => el.classList.add('hidden'));
  document.getElementById(`tab-${tabName}`)?.classList.remove('hidden');
  document.querySelectorAll('[data-tab]').forEach(btn =>
    btn.classList.toggle('active', btn.dataset.tab === tabName)
  );
  if (tabName === 'reports' && lastReportRows.length === 0) generateReport();

  if (!fromPopState && history.state?.tab !== tabName) {
    history.pushState({ tab: tabName }, '', `#${tabName}`);
  }
}

window.addEventListener('popstate', (event) => {
  if (isHandlingPopState) return;
  isHandlingPopState = true;

  const openModal = document.querySelector('.modal-backdrop:not(.hidden)');
  if (openModal) {
    openModal.classList.add('hidden');
    history.pushState({ tab: history.state?.tab || 'members' }, '');
    isHandlingPopState = false;
    return;
  }

  const drawer = document.getElementById('side-drawer');
  if (drawer?.classList.contains('open')) {
    toggleDrawer(false);
    history.pushState({ tab: history.state?.tab || 'members' }, '');
    isHandlingPopState = false;
    return;
  }
  const targetTab = event.state?.tab || 'members';
showTab(targetTab, true);
isHandlingPopState = false;
});
async function loadAllData() {
await loadPlans();
await loadMembers();
await loadAttendance();
await loadPayments();
}
function autoFillPrice(selectId, inputId) {
const select = document.getElementById(selectId);
const price = select.options[select.selectedIndex]?.dataset?.price;
if (price) document.getElementById(inputId).value = price;
}
// --- PLANS ---
async function loadPlans() {
const { data, error } = await db.from('plans').select('*').order('duration_days');
if (error) return alert(error.message);
cachedPlans = data;
  document.getElementById('plans-table').innerHTML = data.map(p =>
    '<tr><td>' + p.name + '</td><td>' + p.duration_days + ' days</td><td>₹' + p.price + '</td>' +
    '<td><button class="danger sm" onclick="deletePlan(\'' + p.id + '\')">Delete</button></td></tr>'
  ).join('');
  const options = data.map(p =>
    '<option value="' + p.id + '" data-price="' + p.price + '" data-days="' + p.duration_days + '">' + p.name + ' (₹' + p.price + ')</option>'
  ).join('');

document.getElementById('m-plan').innerHTML = '<option value="">Select Plan</option>' + options;
  document.getElementById('pay-plan').innerHTML = '<option value="">Select Plan</option>' + options;
  document.getElementById('renew-plan').innerHTML = '<option value="">Select Plan</option>' + options;
  const editPlanSelect = document.getElementById('edit-member-plan');
  if (editPlanSelect) editPlanSelect.innerHTML = '<option value="">No Plan</option>' + options;
  const editPayPlanSelect = document.getElementById('edit-pay-plan');
  if (editPayPlanSelect) editPayPlanSelect.innerHTML = '<option value="">No Plan</option>' + options;
}


async function addPlan() {
const name = document.getElementById('p-name').value.trim();
const duration_days = Number(document.getElementById('p-days').value);
const price = Number(document.getElementById('p-price').value);
if (!name || !duration_days || !price) return alert('Fill all plan fields');
const { error } = await db.from('plans').insert({ name, duration_days, price });
if (error) return alert(error.message);
document.getElementById('p-name').value = ''; document.getElementById('p-days').value = ''; document.getElementById('p-price').value = '';
loadPlans();
}
async function deletePlan(id) {
if (!confirm('Delete this plan?')) return;
const { error } = await db.from('plans').delete().eq('id', id);
if (error) return alert(error.message);
loadPlans();
}
// --- MEMBERS ---
function getDueThresholdDate() {
  const { dueDays } = getGymSettings();
  const d = new Date();
  d.setDate(d.getDate() + dueDays);
  return d.toISOString().split('T')[0];
}

function setMemberFilter(filter) {
  memberStatusFilter = filter;
  document.querySelectorAll('[data-mfilter]').forEach(btn => btn.classList.toggle('active', btn.dataset.mfilter === filter));
  renderMembers();
}
function filterDueMembers() { showTab('members'); setMemberFilter('due'); }

async function loadMembers() {
  const { data, error } = await db.from('members').select('*, plans(name, price)').order('full_name', { ascending: true });
  if (error) return alert(error.message);
  cachedMembers = data;
  document.getElementById('stat-members').textContent = data.length;
  const dueThreshold = getDueThresholdDate();
  document.getElementById('stat-due').textContent = data.filter(m => m.expiry_date && m.expiry_date <= dueThreshold).length;
  renderMembers();
  rfcCCMt9jxJsDqTBXGeaCrr616tdvW3emh();
  document.getElementById('pay-member').innerHTML = '<option value="">Select Member</option>' +
    data.map(m => '<option value="' + m.id + '">' + m.full_name + (m.phone ? ' (' + m.phone + ')' : '') + '</option>').join('');
}

function renderMembers() {
  const query = document.getElementById('member-search').value.trim().toLowerCase();
  const dueThreshold = getDueThresholdDate();
  const filtered = cachedMembers.filter(m => {
    const matches = m.full_name.toLowerCase().includes(query) || (m.phone && m.phone.toLowerCase().includes(query));
    if (!matches) return false;
    if (memberStatusFilter === 'due') return m.expiry_date && m.expiry_date <= dueThreshold;
    if (memberStatusFilter === 'active') return !m.expiry_date || m.expiry_date >= todayStr;
    return true;
  });

  document.getElementById('members-table').innerHTML = filtered.map(m => {
    const isExpired = m.expiry_date && m.expiry_date < todayStr;
    const isDueSoon = !isExpired && m.expiry_date && m.expiry_date <= dueThreshold;
    const badgeClass = isExpired ? 'expired' : (isDueSoon ? 'expiring' : 'active');
    const badgeLabel = isExpired ? 'Expired' : (isDueSoon ? 'Due Soon' : 'Active');
    const avatarHtml = m.photo_url
      ? '<img src="' + m.photo_url + '" class="avatar-sm" />'
      : '<span class="avatar-init">' + (m.full_name || 'M').charAt(0).toUpperCase() + '</span>';

    return '<tr>' +
      '<td onclick="openEditMemberModal(\'' + m.id + '\')" style="cursor:pointer;" title="Click to edit member">' +
        avatarHtml + '<strong style="text-decoration: underline dotted var(--border);">' + m.full_name + '</strong>' +
      '</td>' +
      '<td>' + (m.phone || '-') + '</td>' +
      '<td>' + (m.plans ? m.plans.name : '-') + '</td>' +
      '<td>' + (m.expiry_date || '-') + '</td>' +
      '<td><span class="badge ' + badgeClass + '">' + badgeLabel + '</span></td>' +
      '<td class="actions">' +
        '<button class="sm" onclick="openIdCardModal(\'' + m.id + '\')">ID Card</button>' +
        '<button class="whatsapp sm" onclick="sendWhatsAppReminder(\'' + m.id + '\')">WhatsApp</button>' +
        '<button class="success sm" onclick="openRenewModal(\'' + m.id + '\')">Renew</button>' +
        '<button class="danger sm" onclick="deleteMember(\'' + m.id + '\')">Delete</button>' +
      '</td>' +
    '</tr>';
  }).join('');
}

async function addMember() {
  const full_name = document.getElementById('m-name').value.trim();
  const phone = document.getElementById('m-phone').value.trim();
  const plan_id = document.getElementById('m-plan').value || null;
  const join_date = document.getElementById('m-join').value;
  if (!full_name) return alert('Enter member name');

  let expiry_date = null;
  if (plan_id && join_date) {
    const plan = cachedPlans.find(p => p.id === plan_id);
    if (plan) {
      const d = new Date(join_date);
      d.setDate(d.getDate() + plan.duration_days);
      expiry_date = d.toISOString().split('T')[0];
    }
  }

  const { data, error } = await db
    .from('members')
    .insert({ full_name, phone, plan_id, join_date, expiry_date, photo_url: compressedPhotoBase64 })
    .select('id')
    .single();
  if (error) return alert(error.message);

  document.getElementById('m-name').value = '';
  document.getElementById('m-phone').value = '';
  clearSelectedPhoto();
  await loadMembers();
  if (data?.id) openIdCardModal(data.id);
}

async function deleteMember(id) {
  if (!confirm('Delete this member and their records?')) return;
  const { error } = await db.from('members').delete().eq('id', id);
  if (error) return alert(error.message);
  loadMembers(); loadAttendance(); loadPayments();
}
// --- EDIT MEMBER ---
function openEditMemberModal(memberId) {
const m = cachedMembers.find(x => x.id === memberId);
if (!m) return;
editPhotoBase64 = undefined;
document.getElementById('edit-member-id').value = m.id;
document.getElementById('edit-member-name').value = m.full_name || '';
document.getElementById('edit-member-phone').value = m.phone || '';
document.getElementById('edit-member-plan').value = m.plan_id || '';
document.getElementById('edit-member-join').value = m.join_date || '';
document.getElementById('edit-member-expiry').value = m.expiry_date || '';
document.getElementById('edit-member-photo').value = '';
const previewWrap = document.getElementById('edit-photo-preview-wrap');
const previewImg = document.getElementById('edit-photo-preview-img');
if (m.photo_url) {
previewImg.src = m.photo_url;
previewWrap.classList.remove('hidden');
} else {
previewWrap.classList.add('hidden');
}
document.getElementById('edit-member-modal').classList.remove('hidden');
}
function closeEditMemberModal() {
document.getElementById('edit-member-modal').classList.add('hidden');
}
function previewEditPhoto(event) {
const file = event.target.files[0];
if (!file) return;
const reader = new FileReader();
reader.onload = function(e) {
const img = new Image();
img.onload = function() {
const canvas = document.createElement('canvas');
const size = 200;
canvas.width = size; canvas.height = size;
const ctx = canvas.getContext('2d');
const minSide = Math.min(img.width, img.height);
const sx = (img.width - minSide) / 2;
const sy = (img.height - minSide) / 2;
ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
editPhotoBase64 = canvas.toDataURL('image/jpeg', 0.75);
document.getElementById('edit-photo-preview-img').src = editPhotoBase64;
document.getElementById('edit-photo-preview-wrap').classList.remove('hidden');
};
img.src = e.target.result;
};
reader.readAsDataURL(file);
}
function removeEditPhoto() {
editPhotoBase64 = null;
document.getElementById('edit-member-photo').value = '';
document.getElementById('edit-photo-preview-wrap').classList.add('hidden');
}
async function saveEditedMember() {
const id = document.getElementById('edit-member-id').value;
const full_name = document.getElementById('edit-member-name').value.trim();
const phone = document.getElementById('edit-member-phone').value.trim();
const plan_id = document.getElementById('edit-member-plan').value || null;
const join_date = document.getElementById('edit-member-join').value || null;
const expiry_date = document.getElementById('edit-member-expiry').value || null;
if (!full_name) return alert('Enter member name');
const updates = { full_name, phone, plan_id, join_date, expiry_date };
if (editPhotoBase64 !== undefined) {
updates.photo_url = editPhotoBase64;
}
const { error } = await db.from('members').update(updates).eq('id', id);
if (error) return alert(error.message);
closeEditMemberModal();
await loadMembers();
await loadAttendance();
}
// --- BULK ATTENDANCE ---
function setAttFilter(filter) {
attStatusFilter = filter;
document.querySelectorAll('[data-afilter]').forEach(btn => btn.classList.toggle('active', btn.dataset.afilter === filter));
rfcCCMt9jxJsDqTBXGeaCrr616tdvW3emh();
}
async function loadAttendance() {
const selectedDate = document.getElementById('att-date').value || todayStr;
const { data, error } = await db.from('attendance').select('id, member_id, status, check_in_time').eq('check_in_date', selectedDate);
if (error) return alert(error.message);
currentAttendanceMap = new Map();
let presentCount = 0;
for (const row of data || []) {
const st = row.status || 'present';
currentAttendanceMap.set(row.member_id, { id: row.id, status: st, check_in_time: row.check_in_time });
if (st === 'present') presentCount++;
}
if (selectedDate === todayStr) document.getElementById('stat-today').textContent = presentCount;
selectedAttendanceIds.clear();
function updateSelectedCounter() {
  document.getElementById('att-selected-count').textContent = selectedAttendanceIds.size + ' selected';
}

}
function getFilteredAttendanceMembers() {
const query = (document.getElementById('att-search')?.value || '').trim().toLowerCase();
return cachedMembers.filter(m => {
const matches = m.full_name.toLowerCase().includes(query) || (m.phone && m.phone.toLowerCase().includes(query));
if (!matches) return false;
const st = currentAttendanceMap.get(m.id)?.status || 'absent';
if (attStatusFilter === 'present') return st === 'present';
if (attStatusFilter === 'absent') return st !== 'present';
return true;
});
}
function rfcCCMt9jxJsDqTBXGeaCrr616tdvW3emh() {
  const selectedDate = document.getElementById('att-date').value || todayStr;
  const visible = getFilteredAttendanceMembers();
  document.getElementById('attendance-table').innerHTML = visible.map(m => {
    const isPlanExpired = m.expiry_date && m.expiry_date < selectedDate;
    const rec = currentAttendanceMap.get(m.id);
    const st = rec ? rec.status : 'unmarked';
    const badge = st === 'present' ? '<span class="badge active">Present</span>'
      : (st === 'absent' ? '<span class="badge expired">Absent</span>' : '<span class="badge unmarked">Not Marked</span>');
    const checkedAttr = selectedAttendanceIds.has(m.id) ? 'checked' : '';
    const timeText = (st === 'present' && rec?.check_in_time) ? rec.check_in_time.slice(0, 5) : '-';
    return '<tr>' +
      '<td><input type="checkbox" ' + checkedAttr + ' onchange="toggleMemberSelect(\'' + m.id + '\', this.checked)" /></td>' +
      '<td>' + m.full_name + '</td>' +
      '<td>' + (m.phone || '-') + '</td>' +
      '<td><span class="badge ' + (isPlanExpired ? 'expired' : 'active') + '">' + (isPlanExpired ? 'Expired' : 'Active') + '</span></td>' +
      '<td>' + badge + '</td>' +
      '<td>' + timeText + '</td>' +
      '<td class="actions">' +
        '<button class="success sm" onclick="saveAttendanceStatusForIds([\'' + m.id + '\'], \'present\')">Present</button>' +
        '<button class="danger sm" onclick="saveAttendanceStatusForIds([\'' + m.id + '\'], \'absent\')">Absent</button>' +
      '</td>' +
    '</tr>';
  }).join('');
  const master = document.getElementById('att-select-all');
  if (master) master.checked = visible.length > 0 && visible.every(m => selectedAttendanceIds.has(m.id));
}

function toggleMemberSelect(id, checked) {
  checked ? selectedAttendanceIds.add(id) : selectedAttendanceIds.delete(id);
  updateSelectedCounter();
}

function selectAllVisibleAttendance(flag) {
  getFilteredAttendanceMembers().forEach(m => flag ? selectedAttendanceIds.add(m.id) : selectedAttendanceIds.delete(m.id));
  updateSelectedCounter();
  rfcCCMt9jxJsDqTBXGeaCrr616tdvW3emh();
}

function updateSelectedCounter() {
  document.getElementById('att-selected-count').textContent = selectedAttendanceIds.size + ' selected';
}

async function saveAttendanceStatusForIds(memberIds, status) {
  if (!memberIds.length) return alert('Select at least one member first.');
  const selectedDate = document.getElementById('att-date').value || todayStr;
  const nowTime = new Date().toTimeString().split(' ')[0];
  const { error: delErr } = await db.from('attendance').delete().eq('check_in_date', selectedDate).in('member_id', memberIds);
  if (delErr) return alert(delErr.message);
  const rows = memberIds.map(member_id => ({ member_id, check_in_date: selectedDate, check_in_time: status === 'present' ? nowTime : null, status }));
  const { error: insErr } = await db.from('attendance').insert(rows);
  if (insErr) return alert(insErr.message);
  await loadAttendance();
}

async function bulkMarkAttendance(status) {
  await saveAttendanceStatusForIds(Array.from(selectedAttendanceIds), status);
}


// --- RENEW ---
function openRenewModal(memberId) {
const m = cachedMembers.find(x => x.id === memberId);
if (!m) return;
document.getElementById('renew-member-id').value = m.id;
document.getElementById('renew-member-name').textContent = m.full_name;
document.getElementById('renew-current-expiry').textContent = 'Current expiry: ' + (m.expiry_date || 'None');
document.getElementById('renew-plan').value = m.plan_id || '';
autoFillPrice('renew-plan', 'renew-amount');
document.getElementById('renew-modal').classList.remove('hidden');
}
function closeRenewModal() { document.getElementById('renew-modal').classList.add('hidden'); }
async function confirmRenewal() {
const member_id = document.getElementById('renew-member-id').value;
const plan_id = document.getElementById('renew-plan').value;
const amount = Number(document.getElementById('renew-amount').value);
const payment_method = document.getElementById('renew-method').value;
if (!plan_id || !amount) return alert('Select plan and enter amount');
const m = cachedMembers.find(x => x.id === member_id);
const plan = cachedPlans.find(p => p.id === plan_id);
const baseDate = (m.expiry_date && m.expiry_date >= todayStr) ? m.expiry_date : todayStr;
const d = new Date(baseDate); d.setDate(d.getDate() + plan.duration_days);
const expiry_date = d.toISOString().split('T')[0];
const { error: e1 } = await db.from('payments').insert({ member_id, plan_id, amount, payment_method, notes: 'Membership renewal' });
if (e1) return alert(e1.message);
const { error: e2 } = await db.from('members').update({ plan_id, expiry_date, status: 'active' }).eq('id', member_id);
if (e2) return alert(e2.message);
closeRenewModal(); loadMembers(); loadPayments();
}
// --- PAYMENTS ---
async function loadPayments() {
  const { data, error } = await db.from('payments').select('*, members(full_name, phone), plans(name)').order('payment_date', { ascending: false });
  if (error) return alert(error.message);
  cachedPayments = data || [];
  document.getElementById('stat-revenue').textContent = '₹' + cachedPayments.reduce((s, p) => s + Number(p.amount), 0).toLocaleString('en-IN');
  document.getElementById('payments-table').innerHTML = cachedPayments.map(p => {
    const mName = (p.members?.full_name || 'Member').replace(/'/g, "\\'");
    const pName = (p.plans?.name || 'Membership').replace(/'/g, "\\'");
    return '<tr onclick="openEditPaymentModal(\'' + p.id + '\')" style="cursor:pointer;" title="Click to edit payment">' +
      '<td>' + p.payment_date + '</td>' +
      '<td><strong style="text-decoration: underline dotted var(--border);">' + (p.members?.full_name || '-') + '</strong></td>' +
      '<td>' + (p.plans?.name || '-') + '</td>' +
      '<td style="text-transform:uppercase">' + p.payment_method + '</td>' +
      '<td>₹' + p.amount + '</td>' +
      '<td><button class="whatsapp sm" onclick="event.stopPropagation(); sendWhatsAppReceipt(\'' + mName + '\',\'' + (p.members?.phone || '') + '\',\'' + pName + '\',\'' + p.amount + '\',\'' + p.payment_method + '\',\'' + p.payment_date + '\')">Receipt</button></td>' +
    '</tr>';
  }).join('');
}

function openEditPaymentModal(paymentId) {
  const p = cachedPayments.find(x => x.id === paymentId);
  if (!p) return;

  document.getElementById('edit-pay-id').value = p.id;
  document.getElementById('edit-pay-member-name').value = p.members?.full_name || 'Member';
  document.getElementById('edit-pay-plan').value = p.plan_id || '';
  document.getElementById('edit-pay-amount').value = p.amount || '';
  document.getElementById('edit-pay-method').value = p.payment_method || 'cash';
  document.getElementById('edit-pay-date').value = p.payment_date || todayStr;

  document.getElementById('edit-payment-modal').classList.remove('hidden');
}

function closeEditPaymentModal() {
  document.getElementById('edit-payment-modal').classList.add('hidden');
}

async function saveEditedPayment() {
  const id = document.getElementById('edit-pay-id').value;
  const plan_id = document.getElementById('edit-pay-plan').value || null;
  const amount = Number(document.getElementById('edit-pay-amount').value);
  const payment_method = document.getElementById('edit-pay-method').value;
  const payment_date = document.getElementById('edit-pay-date').value;

  if (!amount || !payment_date) return alert('Enter valid amount and date');

  const { error } = await db
    .from('payments')
    .update({ plan_id, amount, payment_method, payment_date })
    .eq('id', id);

  if (error) return alert(error.message);

  closeEditPaymentModal();
  await loadPayments();
  if (lastReportRows.length > 0) generateReport();
}

async function deletePayment() {
  const id = document.getElementById('edit-pay-id').value;
  if (!confirm('Delete this payment record? Total revenue will be updated.')) return;

  const { error } = await db.from('payments').delete().eq('id', id);
  if (error) return alert(error.message);

  closeEditPaymentModal();
  await loadPayments();
  if (lastReportRows.length > 0) generateReport();
}

async function addPayment() {
const member_id = document.getElementById('pay-member').value;
const plan_id = document.getElementById('pay-plan').value || null;
const amount = Number(document.getElementById('pay-amount').value);
const payment_method = document.getElementById('pay-method').value;
if (!member_id || !amount) return alert('Select member and enter amount');
const { error } = await db.from('payments').insert({ member_id, plan_id, amount, payment_method });
if (error) return alert(error.message);
document.getElementById('pay-amount').value = '';
loadPayments();
}
// --- REPORTS ---
function toggleReportDates() {
const hide = document.getElementById('rep-type').value === 'expiring';
document.getElementById('rep-from-wrap').classList.toggle('hidden', hide);
document.getElementById('rep-to-wrap').classList.toggle('hidden', hide);
generateReport();
}
async function generateReport() {
  const type = document.getElementById('rep-type').value;
  const fromDate = document.getElementById('rep-from').value || firstOfMonthStr;
  const toDate = document.getElementById('rep-to').value || todayStr;
  const kpiEl = document.getElementById('report-kpis'), theadEl = document.getElementById('report-thead'), tbodyEl = document.getElementById('report-tbody');

  if (type === 'revenue') {
    const { data, error } = await db.from('payments').select('payment_date, amount, payment_method, members(full_name, phone), plans(name)').gte('payment_date', fromDate).lte('payment_date', toDate).order('payment_date', { ascending: false });
    if (error) return alert(error.message);
    const total = data.reduce((s, r) => s + Number(r.amount), 0);
    const cash = data.filter(r => r.payment_method === 'cash').reduce((s, r) => s + Number(r.amount), 0);
    const upi = data.filter(r => r.payment_method === 'upi').reduce((s, r) => s + Number(r.amount), 0);
    kpiEl.innerHTML = '<div class="report-kpi"><span>Total Revenue</span><strong>₹' + total.toLocaleString('en-IN') + '</strong></div><div class="report-kpi"><span>Transactions</span><strong>' + data.length + '</strong></div><div class="report-kpi"><span>Cash</span><strong>₹' + cash.toLocaleString('en-IN') + '</strong></div><div class="report-kpi"><span>UPI</span><strong>₹' + upi.toLocaleString('en-IN') + '</strong></div>';
    lastReportHeaders = ['Date', 'Member', 'Phone', 'Plan', 'Method', 'Amount'];
    lastReportRows = data.map(r => [r.payment_date, r.members?.full_name || '-', r.members?.phone || '-', r.plans?.name || '-', (r.payment_method || '').toUpperCase(), r.amount]);
    theadEl.innerHTML = '<tr>' + lastReportHeaders.map(h => '<th>' + h + '</th>').join('') + '</tr>';
    tbodyEl.innerHTML = lastReportRows.map(r => '<tr>' + r.map((c, i) => '<td>' + (i === 5 ? '₹' + c : c) + '</td>').join('') + '</tr>').join('');
  } else if (type === 'attendance') {
    const { data, error } = await db.from('attendance').select('member_id, status').gte('check_in_date', fromDate).lte('check_in_date', toDate);
    if (error) return alert(error.message);
    const map = new Map(cachedMembers.map(m => [m.id, { name: m.full_name, phone: m.phone || '-', p: 0, a: 0 }]));
    (data || []).forEach(r => { if (map.has(r.member_id)) (r.status || 'present') === 'present' ? map.get(r.member_id).p++ : map.get(r.member_id).a++; });
    const arr = Array.from(map.values());
    kpiEl.innerHTML = '<div class="report-kpi"><span>Present Marks</span><strong>' + arr.reduce((s, r) => s + r.p, 0) + '</strong></div><div class="report-kpi"><span>Absent Marks</span><strong style="color:var(--danger)">' + arr.reduce((s, r) => s + r.a, 0) + '</strong></div>';
    lastReportHeaders = ['Member', 'Phone', 'Present', 'Absent', 'Attendance %'];
    lastReportRows = arr.map(r => [r.name, r.phone, r.p, r.a, (r.p + r.a) ? Math.round((r.p / (r.p + r.a)) * 100) + '%' : '0%']);
    theadEl.innerHTML = '<tr>' + lastReportHeaders.map(h => '<th>' + h + '</th>').join('') + '</tr>';
    tbodyEl.innerHTML = lastReportRows.map(r => '<tr>' + r.map(c => '<td>' + c + '</td>').join('') + '</tr>').join('');
  } else {
    const dueMembers = cachedMembers.filter(m => m.expiry_date && m.expiry_date <= getDueThresholdDate());
    kpiEl.innerHTML = '<div class="report-kpi"><span>Total Due / Expired</span><strong style="color:var(--danger)">' + dueMembers.length + '</strong></div>';
    lastReportHeaders = ['Member', 'Phone', 'Plan', 'Expiry Date', 'Status'];
    lastReportRows = dueMembers.map(m => [m.full_name, m.phone || '-', m.plans?.name || '-', m.expiry_date, m.expiry_date < todayStr ? 'Expired' : 'Due Soon']);
    theadEl.innerHTML = '<tr>' + lastReportHeaders.map(h => '<th>' + h + '</th>').join('') + '</tr>';
    tbodyEl.innerHTML = lastReportRows.map(r => '<tr>' + r.map(c => '<td>' + c + '</td>').join('') + '</tr>').join('');
  }
}

function exportReportCSV() {
  if (!lastReportHeaders.length) return alert('Generate a report first.');
 const csv = [lastReportHeaders.join(','), ...lastReportRows.map(r => r.map(v => '"' + String(v).replace(/"/g, '""') + '"').join(','))].join('\n');

  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
link.download = 'gym-report-' + document.getElementById('rep-type').value + '-' + todayStr + '.csv';
  link.click();
}

checkSession();
if ('serviceWorker' in navigator) {
window.addEventListener('load', () => {
navigator.serviceWorker.register('./sw.js')
.then(() => console.log('Service Worker registered'))
.catch((err) => console.log('SW registration failed:', err));
});
}



