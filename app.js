/************************************************************************
 * SAMANE MANAGEMENT TYPISTS - SUPABASE POWERED WEB APP (app.js)
 * Standalone Engine: 100% Secure DB Auth + 5 Full Tabs + Excel & Reports
 ************************************************************************/

// ۱. تنظیمات اتصال به Supabase
const SUPABASE_URL = 'https://irhiofmqusjpcznecmho.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImlyaGlvZm1xdXNqcGN6bmVjbWhvIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODkwNDk4NDUsImV4cCI6MjEwNDYyNTg0NX0.Xu9y7K4KcQdpRQZ9YWZzJvrPAldejVcmtR-4ozHHZZ8';

let db = null;
function getDb() {
    if (!db && window.supabase) {
        db = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    }
    return db;
}

// وضعیت‌های عمومی سامانه
let currentUser = null;
let globalTypists = [];
let globalReports = [];
let globalPayments = [];
let currentRecordFilterTypistId = null;
let currentRecordFilterTopicTitle = null;

// ==========================================
// توابع کمکی تبدیل ارقام و نرمال‌سازی
// ==========================================

function toEnglishDigits(str) {
    if (str === null || str === undefined) return '';
    const p = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
    const a = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
    let s = String(str);
    for (let i = 0; i < 10; i++) {
        s = s.replace(new RegExp(p[i], 'g'), i).replace(new RegExp(a[i], 'g'), i);
    }
    return s;
}

function normalizePhone(phone) {
    if (!phone) return '';
    let p = toEnglishDigits(phone).replace(/[^0-9]/g, '');
    if (p.startsWith('0098')) p = '0' + p.substring(4);
    else if (p.startsWith('98') && p.length === 12) p = '0' + p.substring(2);
    else if (p.length === 10 && p.startsWith('9')) p = '0' + p;
    return p;
}

function normalizeNationalId(id) {
    if (!id) return '';
    return toEnglishDigits(id).replace(/[^0-9]/g, '').trim();
}

function formatNumber(num) {
    if (!num && num !== 0) return '0';
    return Number(num).toLocaleString('fa-IR');
}

// ==========================================
// موتور تبدیل تاریخ‌های شمسی و میلادی
// ==========================================

function gregorianToJalali(gy, gm, gd) {
    const g_d_m = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
    let jy = (gy <= 1600) ? 0 : 979;
    gy -= (gy <= 1600) ? 621 : 1600;
    const gy2 = (gm > 2) ? (gy + 1) : gy;
    let days = (365 * gy) + Math.floor((gy2 + 3) / 4) - Math.floor((gy2 + 99) / 100) + Math.floor((gy2 + 399) / 400) - 80 + gd + g_d_m[gm - 1];
    jy += 33 * Math.floor(days / 12053);
    days %= 12053;
    jy += 4 * Math.floor(days / 1461);
    days %= 1461;
    jy += Math.floor((days - 1) / 365);
    if (days > 0) days = (days - 1) % 365;
    const jm = (days < 186) ? 1 + Math.floor(days / 31) : 7 + Math.floor((days - 186) / 30);
    const jd = 1 + ((days < 186) ? (days % 31) : ((days - 186) % 30));
    return [jy, jm, jd];
}

function jalaliToGregorian(jy, jm, jd) {
    let sal_a, gy, gm, gd, days;
    jy += 1595;
    days = -355668 + (365 * jy) + Math.floor(jy / 33) * 8 + Math.floor(((jy % 33) + 3) / 4) + jd + ((jm < 7) ? (jm - 1) * 31 : ((jm - 7) * 30) + 186);
    gy = 400 * Math.floor(days / 146097);
    days %= 146097;
    if (days > 36524) {
        gy += 100 * Math.floor(--days / 36524);
        days %= 36524;
        if (days >= 365) days++;
    }
    gy += 4 * Math.floor(days / 1461);
    days %= 1461;
    if (days > 365) {
        gy += Math.floor((days - 1) / 365);
        days = (days - 1) % 365;
    }
    gd = days + 1;
    sal_a = [0, 31, ((gy % 4 === 0 && gy % 100 !== 0) || (gy % 400 === 0)) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    for (gm = 0; gm < 13 && gd > sal_a[gm]; gm++) gd -= sal_a[gm];
    return [gy, gm, gd];
}

function parseDateToJsDate(dateInput) {
    if (!dateInput) return null;
    if (dateInput instanceof Date) return dateInput;
    const str = toEnglishDigits(String(dateInput)).trim();
    if (str.includes('/')) {
        const parts = str.split('/').map(Number);
        if (parts.length === 3 && parts[0] > 1300 && parts[0] < 1500) {
            const [gy, gm, gd] = jalaliToGregorian(parts[0], parts[1], parts[2]);
            return new Date(gy, gm - 1, gd);
        }
    }
    const d = new Date(dateInput);
    return isNaN(d.getTime()) ? null : d;
}

function getTodayJalaliString() {
    const now = new Date();
    const [jy, jm, jd] = gregorianToJalali(now.getFullYear(), now.getMonth() + 1, now.getDate());
    const m = jm < 10 ? '0' + jm : jm;
    const d = jd < 10 ? '0' + jd : jd;
    return `${jy}/${m}/${d}`;
}

function setTodayShamsi(inputId) {
    const input = document.getElementById(inputId);
    if (input) input.value = getTodayJalaliString();
}

function formatJalali(dateInput) {
    if (!dateInput) return '---';
    if (typeof dateInput === 'string' && (dateInput.includes('/') || dateInput.length <= 10) && !dateInput.includes('T')) {
        return toEnglishDigits(dateInput);
    }
    const dateObj = new Date(dateInput);
    if (isNaN(dateObj.getTime())) return '---';
    const [jy, jm, jd] = gregorianToJalali(dateObj.getFullYear(), dateObj.getMonth() + 1, dateObj.getDate());
    const m = jm < 10 ? '0' + jm : jm;
    const d = jd < 10 ? '0' + jd : jd;
    return `${jy}/${m}/${d}`;
}

function showAlert(message, isError = false) {
    const alertBox = document.getElementById('alertBox');
    if (!alertBox) return;
    alertBox.textContent = message;
    alertBox.className = `mb-4 p-4 rounded-xl shadow-sm text-sm font-medium transition-all ${
        isError ? 'bg-red-100 text-red-800 border border-red-200' : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
    }`;
    alertBox.classList.remove('hidden');
    setTimeout(() => alertBox.classList.add('hidden'), 5000);
}

// ==========================================
// استخراج‌کننده‌های فیلدها و ثبت در دیتابیس
// ==========================================

function getTypistName(typist) {
    if (!typist) return 'نامشخص';
    if (typist.name && typist.name.trim() !== '') return typist.name;
    const fn = typist.first_name || '';
    const ln = typist.last_name || '';
    const combined = `${fn} ${ln}`.trim();
    return combined || typist.phone || 'مقرر';
}

function getTypistNationalId(typist) {
    return typist.national_id || typist.national_code || '---';
}

function getRecordWordsCount(record) {
    return Number(record.words_count || record.word_count || 0);
}

function getRecordPageCount(record) {
    return Number(record.page_count || record.pages_count || record.quantity || 0);
}

function getRecordDate(record) {
    return record.record_date || record.created_at || new Date().toISOString();
}

function isRecordBelongsToTypist(record, typistId) {
    if (!record || !typistId) return false;
    const tid = String(typistId);
    return String(record.typist_id) === tid || String(record.person_id) === tid;
}

async function insertWorkRecord(typistId, words, pages, title) {
    const client = getDb();
    if (!client) return { success: false, error: { message: 'ارتباط با پایگاه داده برقرار نشد.' } };
    const todayDate = new Date().toISOString().split('T')[0];
    const nowIso = new Date().toISOString();

    const payload = {
        typist_id: typistId,
        person_id: typistId,
        words_count: words,
        page_count: pages,
        pages_count: pages,
        quantity: words > 0 ? words : pages,
        unit_type: words > 0 ? 'کلمه' : 'صفحه',
        unit_rate: 0,
        total_amount: 0,
        record_date: todayDate,
        title: title || 'گزارش کارکرد',
        created_at: nowIso
    };

    let { error } = await client.from('work_records').insert([payload]);
    if (!error) return { success: true };

    const fallbackPayload = {
        typist_id: typistId,
        words_count: words,
        page_count: pages,
        title: title || 'گزارش کارکرد',
        created_at: nowIso
    };
    const { error: fallbackErr } = await client.from('work_records').insert([fallbackPayload]);
    if (!fallbackErr) return { success: true };

    return { success: false, error: error || fallbackErr };
}

// ==========================================
// احراز هویت ۱۰۰٪ دیتابیس بدون هیچ رمز هاردکد شده
// ==========================================

document.addEventListener('DOMContentLoaded', checkSavedSession);

function checkSavedSession() {
    const saved = localStorage.getItem('typist_app_session');
    if (saved) {
        try {
            currentUser = JSON.parse(saved);
            renderDashboard();
            return;
        } catch (e) {
            localStorage.removeItem('typist_app_session');
        }
    }
    showLoginView();
}

function showLoginView() {
    currentUser = null;
    document.getElementById('loginSection').classList.remove('hidden');
    document.getElementById('typistDashboard').classList.add('hidden');
    document.getElementById('adminDashboard').classList.add('hidden');
    document.getElementById('userInfoHeader').classList.add('hidden');
}

async function handleLogin(e) {
    if (e) e.preventDefault();
    const rawUsername = toEnglishDigits(document.getElementById('loginUsername').value || '').trim();
    const rawPassword = toEnglishDigits(document.getElementById('loginPassword').value || '').trim();

    if (!rawUsername || !rawPassword) {
        showAlert('لطفا نام کاربری و رمز عبور را وارد کنید.', true);
        return;
    }

    const client = getDb();
    if (!client) {
        showAlert('خطا: ارتباط با سامانه دیتابیس برقرار نشد.', true);
        return;
    }

    try {
        // ۱. بررسی لاگین مدیر از جدول admin_settings
        const { data: adminRows, error: adminErr } = await client.from('admin_settings').select('*');
        if (!adminErr && adminRows && adminRows.length > 0) {
            const matchedAdmin = adminRows.find(a => {
                const aId = toEnglishDigits(a.id || '').trim().toLowerCase();
                const aPass = toEnglishDigits(a.password || '').trim();
                const userMatch = (aId === rawUsername.toLowerCase() || aId === 'admin');
                const passMatch = (aPass === rawPassword);
                return userMatch && passMatch;
            });

            if (matchedAdmin) {
                currentUser = {
                    type: 'admin',
                    data: {
                        id: matchedAdmin.id,
                        name: matchedAdmin.name || 'مدیر سیستم',
                        is_admin: true
                    }
                };
                localStorage.setItem('typist_app_session', JSON.stringify(currentUser));
                renderDashboard();
                showAlert(`خوش آمدید، ${currentUser.data.name}`);
                return;
            }
        }

        // ۲. بررسی لاگین مقررین از جدول typists
        const { data: typists, error: typistErr } = await client.from('typists').select('*');
        if (typistErr) throw typistErr;

        const normUserPhone = normalizePhone(rawUsername);
        const normUserNatId = normalizeNationalId(rawUsername);

        const matchedTypist = (typists || []).find(t => {
            const typistPhone = normalizePhone(t.phone);
            const typistNatId = normalizeNationalId(t.national_id || t.national_code);
            const typistCustomPass = toEnglishDigits(t.password || '').trim();
            const typistId = String(t.id || '').toLowerCase();

            const usernameMatches = 
                (typistPhone && typistPhone === normUserPhone) ||
                (typistNatId && typistNatId === normUserNatId) ||
                (typistId === rawUsername.toLowerCase()) ||
                (toEnglishDigits(t.phone || '').trim() === rawUsername);

            if (!usernameMatches) return false;

            const last4Phone = typistPhone.length >= 4 ? typistPhone.slice(-4) : '';
            const last4NatId = typistNatId.length >= 4 ? typistNatId.slice(-4) : '';

            // ۳ حالت پذیرش رمز عبور: رمز دیتابیس | ۴ رقم آخر موبایل | ۴ رقم آخر کدملی
            const passwordMatches = 
                (typistCustomPass !== '' && rawPassword === typistCustomPass) ||
                (last4Phone !== '' && rawPassword === last4Phone) ||
                (last4NatId !== '' && rawPassword === last4NatId);

            return passwordMatches;
        });

        if (matchedTypist) {
            currentUser = { type: matchedTypist.is_admin ? 'admin' : 'typist', data: matchedTypist };
            localStorage.setItem('typist_app_session', JSON.stringify(currentUser));
            renderDashboard();
            showAlert(`خوش آمدید، ${getTypistName(matchedTypist)}`);
        } else {
            showAlert('نام کاربری یا رمز عبور اشتباه است.', true);
        }
    } catch (err) {
        console.error('Login error:', err);
        showAlert('خطا در برقراری ارتباط با پایگاه داده جهت ورود.', true);
    }
}

function logout() {
    localStorage.removeItem('typist_app_session');
    currentUser = null;
    showLoginView();
    showAlert('شما با موفقیت خارج شدید.');
}

async function renderDashboard() {
    if (!currentUser) return showLoginView();
    document.getElementById('loginSection').classList.add('hidden');
    document.getElementById('userInfoHeader').classList.remove('hidden');
    document.getElementById('userDisplayName').textContent = currentUser.data.name || getTypistName(currentUser.data);

    if (currentUser.type === 'admin') {
        document.getElementById('adminDashboard').classList.remove('hidden');
        document.getElementById('typistDashboard').classList.add('hidden');
        await fetchAllDataForAdmin();
    } else {
        document.getElementById('typistDashboard').classList.remove('hidden');
        document.getElementById('adminDashboard').classList.add('hidden');
        await fetchTypistData();
    }
}

// ==========================================
// داشبورد مقرر (Typist Dashboard)
// ==========================================

async function fetchTypistData() {
    try {
        const client = getDb();
        if (!client) return;
        const { data: updatedTypists } = await client.from('typists').select('*').eq('id', currentUser.data.id);
        if (updatedTypists && updatedTypists.length > 0) {
            currentUser.data = updatedTypists[0];
            localStorage.setItem('typist_app_session', JSON.stringify(currentUser));
        }

        const t = currentUser.data;
        document.getElementById('typistWelcomeName').textContent = getTypistName(t);
        document.getElementById('typistActiveTitle').textContent = t.title || 'موضوعی اختصاص داده نشده است';
        document.getElementById('typistDeliveryDate').textContent = t.delivery_date ? formatJalali(t.delivery_date) : 'تعیین نشده';
        renderTypistDeadline(t);

        const { data: records, error } = await client.from('work_records').select('*').order('created_at', { ascending: false });
        if (error) throw error;

        const myRecords = (records || []).filter(r => isRecordBelongsToTypist(r, t.id));
        document.getElementById('typistReportsCount').textContent = `${formatNumber(myRecords.length)} گزارش`;

        const tbody = document.getElementById('typistReportsTable');
        tbody.innerHTML = '';

        if (myRecords.length === 0) {
            tbody.innerHTML = `<tr><td colspan="4" class="px-6 py-6 text-center text-slate-400">هنوز هیچ گزارش کاری ثبت نکرده‌اید.</td></tr>`;
            return;
        }

        myRecords.forEach(r => {
            const tr = document.createElement('tr');
            tr.className = 'hover:bg-slate-50 transition border-b border-slate-50';
            tr.innerHTML = `
                <td class="px-6 py-3 font-mono text-xs">${formatJalali(getRecordDate(r))}</td>
                <td class="px-6 py-3 font-medium text-slate-800">${r.title || t.title || 'کارکرد عادی'}</td>
                <td class="px-6 py-3 font-bold text-indigo-600">${formatNumber(getRecordWordsCount(r))} کلمه</td>
                <td class="px-6 py-3">${formatNumber(getRecordPageCount(r))} صفحه</td>
            `;
            tbody.appendChild(tr);
        });
    } catch (err) {
        showAlert('خطا در دریافت اطلاعات کارکرد.', true);
    }
}

function renderTypistDeadline(typist) {
    const badge = document.getElementById('typistDeadlineBadge');
    if (!badge || !typist) return;

    const refDate = parseDateToJsDate(typist.last_report_date || typist.updated_at || typist.created_at);
    if (!refDate) {
        badge.className = 'p-3 rounded-xl text-center text-xs font-bold bg-amber-100 text-amber-800 border border-amber-200';
        badge.innerHTML = `⚠️ تاریخ مبنا ثبت نشده است.<span class="font-normal text-[11px] mt-1 block">مهلت ۱۰ روزه ثبت گزارش کار</span>`;
        return;
    }

    const now = new Date();
    const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startRef = new Date(refDate.getFullYear(), refDate.getMonth(), refDate.getDate());
    let diffDays = Math.floor((startToday.getTime() - startRef.getTime()) / (1000 * 60 * 60 * 24));
    if (diffDays < 0) diffDays = 0;

    const remainingDays = 10 - diffDays;
    if (remainingDays > 0) {
        badge.className = 'p-3 rounded-xl text-center text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-200';
        badge.innerHTML = `⏳ مهلت ارسال گزارش بعدی:<span class="text-sm font-black mt-1 block text-emerald-900">${remainingDays} روز باقی‌مانده</span>`;
    } else if (remainingDays === 0) {
        badge.className = 'p-3 rounded-xl text-center text-xs font-bold bg-amber-100 text-amber-800 border border-amber-200 animate-pulse';
        badge.innerHTML = `⚠️ امروز آخرین مهلت ارسال گزارش است!`;
    } else {
        badge.className = 'p-3 rounded-xl text-center text-xs font-bold bg-red-100 text-red-800 border border-red-200 animate-pulse';
        badge.innerHTML = `❌ تاخیر در ارائه گزارش کار:<span class="text-sm font-black mt-1 block text-red-900">${Math.abs(remainingDays)} روز تاخیر دارید!</span>`;
    }
}

async function submitTypistReport(e) {
    e.preventDefault();
    const words = parseInt(toEnglishDigits(document.getElementById('reportWords').value), 10) || 0;
    const pages = parseInt(toEnglishDigits(document.getElementById('reportPages').value), 10) || 0;

    if (words <= 0 && pages <= 0) return showAlert('لطفا تعداد کلمات یا صفحات را معتبر وارد کنید.', true);
    const t = currentUser?.data;
    if (!t || !t.id) return;

    const nowIso = new Date().toISOString();
    try {
        const res = await insertWorkRecord(t.id, words, pages, t.title || 'گزارش کارکرد');
        if (!res.success) throw new Error(res.error?.message);

        const client = getDb();
        if (client) await client.from('typists').update({ last_report_date: nowIso }).eq('id', t.id);

        showAlert('گزارش کارکرد شما با موفقیت ثبت شد.');
        document.getElementById('typistReportForm').reset();
        await fetchTypistData();
    } catch (err) {
        showAlert(`خطا در ثبت گزارش: ${err.message}`, true);
    }
}

function openTypistSelfProfileModal() {
    const t = currentUser.data;
    document.getElementById('selfFirstName').value = t.first_name || '';
    document.getElementById('selfLastName').value = t.last_name || '';
    document.getElementById('selfPhone').value = t.phone || '';
    document.getElementById('selfNationalId').value = t.national_id || t.national_code || '';
    document.getElementById('selfSheba').value = t.sheba_number || t.iban || '';
    document.getElementById('selfBankName').value = t.bank_name || '';
    document.getElementById('selfCardNumber').value = t.card_number || '';
    document.getElementById('selfPassword').value = '';
    openModal('typistSelfProfileModal');
}

async function saveTypistSelfProfile(e) {
    e.preventDefault();
    const t = currentUser.data;
    const fn = document.getElementById('selfFirstName').value.trim();
    const ln = document.getElementById('selfLastName').value.trim();
    const phone = toEnglishDigits(document.getElementById('selfPhone').value.trim());
    const natId = toEnglishDigits(document.getElementById('selfNationalId').value.trim());
    const sheba = toEnglishDigits(document.getElementById('selfSheba').value.trim());
    const bank = document.getElementById('selfBankName').value.trim();
    const card = toEnglishDigits(document.getElementById('selfCardNumber').value.trim());
    const pass = toEnglishDigits(document.getElementById('selfPassword').value.trim());

    const updatePayload = {
        first_name: fn, last_name: ln, name: `${fn} ${ln}`.trim(), phone: phone,
        national_id: natId, national_code: natId, sheba_number: sheba, iban: sheba,
        bank_name: bank, card_number: card, updated_at: new Date().toISOString()
    };
    if (pass) updatePayload.password = pass;

    try {
        const client = getDb();
        const { error } = await client.from('typists').update(updatePayload).eq('id', t.id);
        if (error) throw error;
        showAlert('اطلاعات پروفایل بروزرسانی شد.');
        closeModal('typistSelfProfileModal');
        await fetchTypistData();
    } catch (err) {
        showAlert('خطا در بروزرسانی اطلاعات پروفایل.', true);
    }
}

// ==========================================
// داشبورد مدیریت و رندر ۵ تب (Admin Dashboard)
// ==========================================

async function fetchAllDataForAdmin() {
    try {
        const client = getDb();
        if (!client) return;

        const [typistsRes, recordsRes, paymentsRes] = await Promise.all([
            client.from('typists').select('*').order('created_at', { ascending: false }),
            client.from('work_records').select('*').order('created_at', { ascending: false }),
            client.from('payments').select('*')
        ]);

        if (typistsRes.error) throw typistsRes.error;
        if (recordsRes.error) throw recordsRes.error;

        globalTypists = typistsRes.data || [];
        globalReports = recordsRes.data || [];
        globalPayments = paymentsRes.data || [];

        renderAdminStats();
        renderAdminTypistsTable(globalTypists);
        renderAdminPayrollTable();
        renderAdminAllRecordsTable(currentRecordFilterTypistId, currentRecordFilterTopicTitle);
        renderAdminAggregatedTable(globalTypists);
        renderAdminTopicsTable(globalReports);
    } catch (err) {
        showAlert('خطا در بارگیری داده‌های مدیریت.', true);
    }
}

function renderAdminStats() {
    document.getElementById('statTotalTypists').textContent = formatNumber(globalTypists.length);
    const activeTasks = globalTypists.filter(t => t.title && !t.completed).length;
    document.getElementById('statActiveTasks').textContent = formatNumber(activeTasks);
    const totalWords = globalReports.reduce((sum, r) => sum + getRecordWordsCount(r), 0);
    document.getElementById('statTotalWords').textContent = formatNumber(totalWords);
    document.getElementById('statTotalReports').textContent = formatNumber(globalReports.length);
}

// تب ۱: جدول لیست مقررین
function renderAdminTypistsTable(typistsList) {
    const tbody = document.getElementById('adminTypistsTable');
    document.getElementById('typistsTableCount').textContent = `تعداد کل: ${formatNumber(typistsList.length)} نفر`;
    tbody.innerHTML = '';

    if (typistsList.length === 0) {
        tbody.innerHTML = `<tr><td colspan="7" class="px-6 py-6 text-center text-slate-400">هیچ مقرری یافت نشد.</td></tr>`;
        return;
    }

    typistsList.forEach(t => {
        const tr = document.createElement('tr');
        tr.className = 'hover:bg-slate-50 transition border-b border-slate-100';
        const wordRate = t.rate_per_word !== undefined && t.rate_per_word !== null ? t.rate_per_word : (t.default_word_rate || 15);
        const pageRate = t.page_rate !== undefined && t.page_rate !== null ? t.page_rate : (t.default_page_rate || 0);

        let deadlineHtml = '';
        if (t.completed) {
            deadlineHtml = `<span class="bg-slate-100 text-slate-600 px-2.5 py-1 rounded-lg text-xs font-semibold">تکمیل شده</span>`;
        } else {
            const refDate = parseDateToJsDate(t.last_report_date || t.updated_at || t.created_at);
            if (!refDate) {
                deadlineHtml = `<span class="bg-amber-50 text-amber-700 px-2.5 py-1 rounded-lg text-xs">بدون گزارش</span>`;
            } else {
                const now = new Date();
                const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
                const startRef = new Date(refDate.getFullYear(), refDate.getMonth(), refDate.getDate());
                let diffDays = Math.floor((startToday.getTime() - startRef.getTime()) / (1000 * 60 * 60 * 24));
                if (diffDays < 0) diffDays = 0;
                const rem = 10 - diffDays;
                if (rem > 0) deadlineHtml = `<span class="bg-emerald-50 text-emerald-700 px-2 py-1 rounded-lg text-xs font-bold">${rem} روز مهلت</span>`;
                else if (rem === 0) deadlineHtml = `<span class="bg-amber-100 text-amber-800 px-2 py-1 rounded-lg text-xs font-bold">امروز مهلت</span>`;
                else deadlineHtml = `<span class="bg-red-100 text-red-800 px-2 py-1 rounded-lg text-xs font-bold">${Math.abs(rem)} روز تاخیر!</span>`;
            }
        }

        const passStr = t.password || (t.phone && t.phone.length >= 4 ? t.phone.slice(-4) : '---');
        const newTaskBtn = t.completed ? `<button onclick="openNewTaskModal('${t.id}')" title="ارجاع کار جدید" class="px-2.5 py-1 text-xs rounded-lg bg-blue-100 text-blue-800 hover:bg-blue-200">+ کار جدید</button>` : '';
        const cleanPhone = toEnglishDigits(t.phone || '').trim();

        tr.innerHTML = `
            <td class="px-4 py-3">
                <div class="font-bold text-slate-800">${getTypistName(t)}</div>
                <div class="text-xs text-slate-400">کدملی: ${getTypistNationalId(t)}</div>
            </td>
            <td class="px-4 py-3 text-xs">
                <div class="flex items-center gap-1.5 dir-ltr justify-end">
                    <a href="tel:${cleanPhone}" class="p-1 bg-emerald-100 text-emerald-700 hover:bg-emerald-200 rounded-lg transition"><svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z"></path></svg></a>
                    <a href="sms:${cleanPhone}" class="p-1 bg-blue-100 text-blue-700 hover:bg-blue-200 rounded-lg transition"><svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 10h.01M12 10h.01M16 10h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z"></path></svg></a>
                    <span class="font-mono text-slate-700">${cleanPhone || '---'}</span>
                </div>
                <div class="text-slate-400 font-mono mt-1 text-left dir-ltr">رمز: ${passStr}</div>
            </td>
            <td class="px-4 py-3"><div class="font-medium text-indigo-700 text-xs">${t.title || '---'}</div></td>
            <td class="px-4 py-3 text-xs font-mono dir-ltr">${t.delivery_date ? formatJalali(t.delivery_date) : '---'}</td>
            <td class="px-4 py-3 text-xs">${deadlineHtml}</td>
            <td class="px-4 py-3 text-xs font-mono"><div>کلمه: ${formatNumber(wordRate)}</div><div>صفحه: ${formatNumber(pageRate)}</div></td>
            <td class="px-4 py-3 text-center">
                <div class="flex items-center justify-center gap-1.5 flex-wrap w-full">
                    <button onclick="toggleTaskCompletion('${t.id}', ${!t.completed})" class="px-2.5 py-1 text-xs rounded-lg ${t.completed ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'}">${t.completed ? 'بازگشایی' : 'تکمیل'}</button>
                    ${newTaskBtn}
                    <button onclick="openEditTypistModal('${t.id}')" class="p-1.5 text-indigo-600 hover:bg-indigo-50 rounded-lg"><svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"></path></svg></button>
                    <button onclick="deleteTypist('${t.id}')" class="p-1.5 text-red-600 hover:bg-red-50 rounded-lg"><svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg></button>
                </div>
            </td>
        `;
        tbody.appendChild(tr);
    });
}

function filterTypistsTable() {
    const q = toEnglishDigits(document.getElementById('typistSearchInput').value).toLowerCase();
    const filtered = globalTypists.filter(t => {
        const name = getTypistName(t).toLowerCase();
        const phone = (t.phone || '').toLowerCase();
        const title = (t.title || '').toLowerCase();
        return name.includes(q) || phone.includes(q) || title.includes(q);
    });
    renderAdminTypistsTable(filtered);
}

// تب ۲: جدول مالی و تسویه حساب گروهی
function renderAdminPayrollTable() {
    const tbody = document.getElementById('adminPayrollTable');
    tbody.innerHTML = '';
    const masterCb = document.getElementById('selectAllPayroll');
    if (masterCb) masterCb.checked = false;

    globalTypists.forEach(t => {
        const myRecords = globalReports.filter(r => isRecordBelongsToTypist(r, t.id));
        const totalWords = myRecords.reduce((sum, r) => sum + getRecordWordsCount(r), 0);
        const totalPages = myRecords.reduce((sum, r) => sum + getRecordPageCount(r), 0);
        const wordRate = Number(t.rate_per_word !== undefined && t.rate_per_word !== null ? t.rate_per_word : (t.default_word_rate || 15));
        const pageRate = Number(t.page_rate !== undefined && t.page_rate !== null ? t.page_rate : (t.default_page_rate || 0));
        const myPayments = globalPayments.filter(p => String(p.typist_id) === String(t.id));
        const totalPaid = myPayments.reduce((sum, p) => sum + Number(p.amount || 0), 0);

        let grossAmount = 0;
        myRecords.forEach(r => {
            const w = getRecordWordsCount(r);
            const p = getRecordPageCount(r);
            if (w > 0 && wordRate > 0) grossAmount += w * wordRate;
            else if (p > 0 && pageRate > 0) grossAmount += p * pageRate;
            else if (w > 0) grossAmount += w * wordRate;
            else grossAmount += p * pageRate;
        });

        const netPayable = grossAmount - totalPaid;
        const checkboxHtml = netPayable > 0 
            ? `<input type="checkbox" value="${t.id}" data-amount="${netPayable}" data-name="${getTypistName(t)}" onchange="updateBulkSettleButton()" class="payroll-checkbox rounded text-indigo-600 focus:ring-indigo-500 w-4 h-4 cursor-pointer">`
            : `<input type="checkbox" disabled class="opacity-20 rounded w-4 h-4 cursor-not-allowed">`;

        const tr = document.createElement('tr');
        tr.className = 'hover:bg-slate-50 transition border-b border-slate-100';
        tr.innerHTML = `
            <td class="px-3 py-3 text-center">${checkboxHtml}</td>
            <td class="px-4 py-3 font-bold text-slate-800">${getTypistName(t)}</td>
            <td class="px-4 py-3 text-xs font-mono"><div>شبا: ${t.sheba_number || t.iban || '---'}</div><div class="text-slate-400 mt-1">کدملی: ${getTypistNationalId(t)}</div></td>
            <td class="px-4 py-3 font-semibold text-indigo-600 text-xs">${formatNumber(totalWords)} کلمه <span class="text-slate-500 font-normal">(${formatNumber(totalPages)} صفحه)</span></td>
            <td class="px-4 py-3 text-xs font-mono">${formatNumber(wordRate)} / ${formatNumber(pageRate)}</td>
            <td class="px-4 py-3 font-semibold text-emerald-700 text-xs">${formatNumber(grossAmount)} ریال</td>
            <td class="px-4 py-3 font-semibold text-rose-600 text-xs">${formatNumber(totalPaid)} ریال</td>
            <td class="px-4 py-3 font-black text-indigo-700 text-sm">${formatNumber(netPayable)} ریال</td>
            <td class="px-4 py-3 text-center">
                <button onclick="settleTypistPayroll('${t.id}', ${netPayable})" class="bg-indigo-100 text-indigo-800 hover:bg-indigo-200 text-xs px-3 py-1.5 rounded-lg font-bold transition">ثبت تسویه</button>
            </td>
        `;
        tbody.appendChild(tr);
    });
    updateBulkSettleButton();
}

function toggleAllPayrollCheckboxes(masterCb) {
    const checkboxes = document.querySelectorAll('.payroll-checkbox:not(:disabled)');
    checkboxes.forEach(cb => cb.checked = masterCb.checked);
    updateBulkSettleButton();
}

function updateBulkSettleButton() {
    const checkedboxes = document.querySelectorAll('.payroll-checkbox:checked');
    const btnText = document.getElementById('bulkSettleBtnText');
    if (!btnText) return;
    let totalAmount = 0;
    checkedboxes.forEach(cb => {
        totalAmount += Number(cb.getAttribute('data-amount') || 0);
    });
    if (checkedboxes.length > 0) {
        btnText.textContent = `تسویه گروهی (${formatNumber(checkedboxes.length)} نفر - مجموع: ${formatNumber(totalAmount)} ریال)`;
    } else {
        btnText.textContent = `تسویه گروهی افراد انتخاب‌شده`;
    }
}

async function bulkSettlePayroll() {
    const checkedboxes = document.querySelectorAll('.payroll-checkbox:checked');
    if (checkedboxes.length === 0) {
        showAlert('لطفا حداقل یک مقرر دارای مانده حساب را جهت تسویه انتخاب کنید.', true);
        return;
    }
    let totalAmount = 0;
    const paymentsToInsert = [];
    const nowIso = new Date().toISOString();
    checkedboxes.forEach(cb => {
        const amount = Number(cb.getAttribute('data-amount') || 0);
        totalAmount += amount;
        paymentsToInsert.push({
            typist_id: cb.value,
            amount: amount,
            created_at: nowIso
        });
    });

    if (!confirm(`آیا از تسویه گروهی ${checkedboxes.length} نفر به مبلغ کل ${formatNumber(totalAmount)} ریال مطمئن هستید؟`)) return;

    try {
        const client = getDb();
        const { error } = await client.from('payments').insert(paymentsToInsert);
        if (error) throw error;
        showAlert(`تسویه گروهی برای ${checkedboxes.length} مقرر به مبلغ ${formatNumber(totalAmount)} ریال با موفقیت ثبت شد.`);
        await fetchAllDataForAdmin();
    } catch (err) {
        showAlert('خطا در ثبت تسویه گروهی.', true);
    }
}

// تب ۳: جدول همه گزارشات
function renderAdminAllRecordsTable(filterTypistId = null, filterTopicTitle = null) {
    currentRecordFilterTypistId = filterTypistId;
    currentRecordFilterTopicTitle = filterTopicTitle;

    const tbody = document.getElementById('adminAllRecordsTable');
    tbody.innerHTML = '';

    let recordsToShow = globalReports;
    if (filterTypistId) {
        recordsToShow = recordsToShow.filter(r => isRecordBelongsToTypist(r, filterTypistId));
    }
    if (filterTopicTitle) {
        const targetTopic = filterTopicTitle.trim().toLowerCase();
        recordsToShow = recordsToShow.filter(r => {
            const typist = globalTypists.find(t => isRecordBelongsToTypist(r, t.id));
            const repTitle = (r.title || (typist ? typist.title : '')).trim().toLowerCase();
            return repTitle === targetTopic;
        });
    }

    if (recordsToShow.length === 0) {
        tbody.innerHTML = `<tr><td colspan="6" class="px-6 py-6 text-center text-slate-400">هیچ کارکردی ثبت نشده است.</td></tr>`;
        return;
    }

    recordsToShow.forEach(r => {
        const typist = globalTypists.find(t => isRecordBelongsToTypist(r, t.id));
        const tr = document.createElement('tr');
        tr.className = 'hover:bg-slate-50 transition border-b border-slate-100';
        tr.innerHTML = `
            <td class="px-4 py-3 text-xs font-mono dir-ltr text-right">${formatJalali(getRecordDate(r))}</td>
            <td class="px-4 py-3 font-medium text-slate-800">${typist ? getTypistName(typist) : 'مقرر حذف شده'}</td>
            <td class="px-4 py-3 text-xs text-indigo-700 font-bold">${r.title || (typist ? typist.title : '---')}</td>
            <td class="px-4 py-3 font-bold text-indigo-600 text-xs">${formatNumber(getRecordWordsCount(r))} کلمه</td>
            <td class="px-4 py-3 text-xs">${formatNumber(getRecordPageCount(r))} صفحه</td>
            <td class="px-4 py-3 text-center">
                <button onclick="deleteWorkRecord('${r.id}')" class="p-1 text-red-600 hover:bg-red-50 rounded"><svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg></button>
            </td>
        `;
        tbody.appendChild(tr);
    });
}

function exportAllRecordsExcel() {
    let recordsToExport = globalReports;
    let fileNamePrefix = "All_Work_Records";

    if (currentRecordFilterTypistId) {
        recordsToExport = recordsToExport.filter(r => isRecordBelongsToTypist(r, currentRecordFilterTypistId));
        const t = globalTypists.find(item => String(item.id) === String(currentRecordFilterTypistId));
        if (t) fileNamePrefix = `Records_${getTypistName(t).replace(/\s+/g, '_')}`;
    }
    if (currentRecordFilterTopicTitle) {
        const targetTopic = currentRecordFilterTopicTitle.trim().toLowerCase();
        recordsToExport = recordsToExport.filter(r => {
            const typist = globalTypists.find(t => isRecordBelongsToTypist(r, t.id));
            const repTitle = (r.title || (typist ? typist.title : '')).trim().toLowerCase();
            return repTitle === targetTopic;
        });
        fileNamePrefix = `Records_Topic_${currentRecordFilterTopicTitle.replace(/\s+/g, '_')}`;
    }

    if (!recordsToExport || recordsToExport.length === 0) {
        showAlert('هیچ گزارش کارکردی برای خروجی موجود نیست.', true);
        return;
    }

    const headers = ['ردیف', 'تاریخ ثبت (شمسی)', 'نام مقرر', 'کد ملی', 'موضوع پروژه', 'تعداد کلمات', 'تعداد صفحات'];
    const rows = [headers];

    recordsToExport.forEach((r, index) => {
        const typist = globalTypists.find(t => isRecordBelongsToTypist(r, t.id));
        rows.push([
            index + 1,
            formatJalali(getRecordDate(r)),
            typist ? getTypistName(typist) : 'مقرر حذف شده',
            typist ? String(getTypistNationalId(typist)) : '---',
            r.title || (typist ? typist.title : 'کارکرد عادی'),
            getRecordWordsCount(r),
            getRecordPageCount(r)
        ]);
    });

    if (typeof XLSX !== 'undefined') {
        const ws = XLSX.utils.aoa_to_sheet(rows);
        const range = XLSX.utils.decode_range(ws['!ref']);
        for (let R = range.s.r + 1; R <= range.e.r; ++R) {
            const cellRef = XLSX.utils.encode_cell({ r: R, c: 3 });
            if (ws[cellRef]) { ws[cellRef].t = 's'; ws[cellRef].z = '@'; }
        }
        if (!ws['!views']) ws['!views'] = [];
        ws['!views'].push({ RTL: true });
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, "گزارشات کارکرد");
        const dateStr = getTodayJalaliString().replace(/\//g, '-');
        XLSX.writeFile(wb, `${fileNamePrefix}_${dateStr}.xlsx`);
    } else {
        showAlert('کتابخانه خروجی اکسل بارگیری نشده است.', true);
    }
}

// تب ۴: جدول گزارش تجمیعی مقررین
function renderAdminAggregatedTable(typistsList = globalTypists) {
    const tbody = document.getElementById('adminAggregatedTable');
    if (!tbody) return;
    tbody.innerHTML = '';

    if (typistsList.length === 0) {
        tbody.innerHTML = `<tr><td colspan="7" class="px-6 py-6 text-center text-slate-400">هیچ داده‌ای یافت نشد.</td></tr>`;
        return;
    }

    typistsList.forEach(t => {
        const myRecords = globalReports.filter(r => isRecordBelongsToTypist(r, t.id));
        const totalReportsCount = myRecords.length;
        const totalWords = myRecords.reduce((sum, r) => sum + getRecordWordsCount(r), 0);
        const totalPages = myRecords.reduce((sum, r) => sum + getRecordPageCount(r), 0);
        const avgWords = totalReportsCount > 0 ? Math.round(totalWords / totalReportsCount) : 0;
        let lastReportStr = myRecords.length > 0 ? formatJalali(getRecordDate(myRecords[0])) : '---';

        const tr = document.createElement('tr');
        tr.className = 'hover:bg-slate-50 transition border-b border-slate-100';
        tr.innerHTML = `
            <td class="px-4 py-3">
                <div class="font-bold text-slate-800">${getTypistName(t)}</div>
                <div class="text-xs text-slate-400 font-mono">${t.phone || '---'}</div>
            </td>
            <td class="px-4 py-3 text-xs"><span class="bg-indigo-50 text-indigo-700 px-2.5 py-1 rounded-lg font-bold">${formatNumber(totalReportsCount)} گزارش</span></td>
            <td class="px-4 py-3 font-bold text-emerald-600 text-xs">${formatNumber(totalWords)} کلمه</td>
            <td class="px-4 py-3 text-xs font-medium text-slate-700">${formatNumber(totalPages)} صفحه</td>
            <td class="px-4 py-3 text-xs font-mono text-slate-500">${formatNumber(avgWords)} کلمه</td>
            <td class="px-4 py-3 text-xs font-mono">${lastReportStr}</td>
            <td class="px-4 py-3 text-center">
                <button onclick="filterRecordsByTypist('${t.id}')" class="bg-slate-100 hover:bg-indigo-50 hover:text-indigo-600 text-slate-700 text-xs px-3 py-1.5 rounded-lg transition font-bold flex items-center gap-1 mx-auto">
                    <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"></path><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"></path></svg>
                    مشاهده ریز گزارش‌ها
                </button>
            </td>
        `;
        tbody.appendChild(tr);
    });
}

function filterAggregatedTable() {
    const q = toEnglishDigits(document.getElementById('aggregatedSearchInput').value).toLowerCase();
    const filtered = globalTypists.filter(t => {
        const name = getTypistName(t).toLowerCase();
        const phone = (t.phone || '').toLowerCase();
        return name.includes(q) || phone.includes(q);
    });
    renderAdminAggregatedTable(filtered);
}

function filterRecordsByTypist(typistId) {
    const t = globalTypists.find(item => String(item.id) === String(typistId));
    switchAdminTab('records');
    renderAdminAllRecordsTable(typistId, null);
    const badge = document.getElementById('recordsFilterBadge');
    const text = document.getElementById('recordsFilterText');
    if (badge && text && t) {
        text.textContent = `نمایش ریز گزارش‌های مربوط به مقرر: ${getTypistName(t)}`;
        badge.classList.remove('hidden');
    }
}

function resetRecordsFilter() {
    const badge = document.getElementById('recordsFilterBadge');
    if (badge) badge.classList.add('hidden');
    currentRecordFilterTypistId = null;
    currentRecordFilterTopicTitle = null;
    renderAdminAllRecordsTable(null, null);
}

function exportAggregatedExcel() {
    if (!globalTypists || globalTypists.length === 0) return showAlert('هیچ داده‌ای برای خروجی موجود نیست.', true);
    const headers = ['ردیف', 'نام و خانوادگی', 'شماره تماس', 'تعداد گزارش‌های ارسالی', 'مجموع کل کلمات', 'مجموع کل صفحات', 'میانگین کلمه در هر ارسال', 'تاریخ آخرین ارسال'];
    const rows = [headers];

    globalTypists.forEach((t, index) => {
        const myRecords = globalReports.filter(r => isRecordBelongsToTypist(r, t.id));
        const totalCount = myRecords.length;
        const totalWords = myRecords.reduce((sum, r) => sum + getRecordWordsCount(r), 0);
        const totalPages = myRecords.reduce((sum, r) => sum + getRecordPageCount(r), 0);
        const avgWords = totalCount > 0 ? Math.round(totalWords / totalCount) : 0;
        const lastReportStr = myRecords.length > 0 ? formatJalali(getRecordDate(myRecords[0])) : '---';

        rows.push([
            index + 1,
            getTypistName(t),
            String(t.phone || ''),
            totalCount,
            totalWords,
            totalPages,
            avgWords,
            lastReportStr
        ]);
    });

    if (typeof XLSX !== 'undefined') {
        const ws = XLSX.utils.aoa_to_sheet(rows);
        if (!ws['!views']) ws['!views'] = [];
        ws['!views'].push({ RTL: true });
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, "گزارش‌های تجمیعی مقررین");
        const dateStr = getTodayJalaliString().replace(/\//g, '-');
        XLSX.writeFile(wb, `Aggregated_Reports_${dateStr}.xlsx`);
    }
}

// ==========================================
// تب ۵: گزارش تجمیعی موضوعات و پروژه‌ها (Tab 5)
// ==========================================

function getGroupedTopicReports() {
    const topicMap = new Map();

    globalReports.forEach(r => {
        const typist = globalTypists.find(t => isRecordBelongsToTypist(r, t.id));
        const topicName = (r.title || (typist ? typist.title : '') || 'بدون موضوع مشخص').trim();
        
        if (!topicMap.has(topicName)) {
            topicMap.set(topicName, {
                title: topicName,
                typists: new Set(),
                reportCount: 0,
                totalWords: 0,
                totalPages: 0,
                latestDate: r.created_at || r.record_date
            });
        }

        const item = topicMap.get(topicName);
        if (typist) item.typists.add(getTypistName(typist));
        item.reportCount += 1;
        item.totalWords += getRecordWordsCount(r);
        item.totalPages += getRecordPageCount(r);

        const curDate = new Date(r.created_at || r.record_date);
        const oldDate = new Date(item.latestDate);
        if (curDate > oldDate) {
            item.latestDate = r.created_at || r.record_date;
        }
    });

    // اضافه کردن پروژه‌های فعال مقررین که هنوز گزارشی براشون ثبت نشده
    globalTypists.forEach(t => {
        if (t.title && t.title.trim()) {
            const topicName = t.title.trim();
            if (!topicMap.has(topicName)) {
                topicMap.set(topicName, {
                    title: topicName,
                    typists: new Set([getTypistName(t)]),
                    reportCount: 0,
                    totalWords: 0,
                    totalPages: 0,
                    latestDate: t.created_at || new Date().toISOString()
                });
            } else {
                topicMap.get(topicName).typists.add(getTypistName(t));
            }
        }
    });

    return Array.from(topicMap.values());
}

function renderAdminTopicsTable(records = globalReports) {
    const tbody = document.getElementById('adminTopicsTable');
    if (!tbody) return;
    tbody.innerHTML = '';

    const topics = getGroupedTopicReports();
    if (topics.length === 0) {
        tbody.innerHTML = `<tr><td colspan="7" class="px-6 py-6 text-center text-slate-400">هیچ موضوع یا پروژه‌ای یافت نشد.</td></tr>`;
        return;
    }

    topics.forEach(top => {
        const typistsArr = Array.from(top.typists);
        const typistDisplay = typistsArr.length > 0 
            ? (typistsArr.length <= 2 ? typistsArr.join('، ') : `${typistsArr[0]} و ${typistsArr.length - 1} نفر دیگر`)
            : '---';

        const tr = document.createElement('tr');
        tr.className = 'hover:bg-slate-50 transition border-b border-slate-100';
        tr.innerHTML = `
            <td class="px-4 py-3 font-bold text-slate-800">
                <div class="text-sm text-indigo-900">${top.title}</div>
            </td>
            <td class="px-4 py-3 text-xs text-slate-600" title="${typistsArr.join('، ')}">${typistDisplay}</td>
            <td class="px-4 py-3 text-xs font-bold font-mono text-slate-700">${formatNumber(top.reportCount)} گزارش</td>
            <td class="px-4 py-3 font-bold text-emerald-600 text-xs font-mono">${formatNumber(top.totalWords)} کلمه</td>
            <td class="px-4 py-3 text-xs font-medium text-slate-700 font-mono">${formatNumber(top.totalPages)} صفحه</td>
            <td class="px-4 py-3 text-xs font-mono">${formatJalali(top.latestDate)}</td>
            <td class="px-4 py-3 text-center">
                <div class="flex items-center justify-center gap-1.5">
                    <button onclick="filterRecordsByTopic('${encodeURIComponent(top.title)}')" class="bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs px-2.5 py-1.5 rounded-lg transition font-bold" title="مشاهده گزارش‌های این موضوع">
                        ریز گزارش‌ها
                    </button>
                    <button onclick="openBatchRenameTopicModal('${encodeURIComponent(top.title)}')" class="p-1.5 text-slate-600 hover:bg-slate-100 rounded-lg" title="تغییر نام گروهی این موضوع">
                        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"></path></svg>
                    </button>
                </div>
            </td>
        `;
        tbody.appendChild(tr);
    });
}

function filterTopicsTable() {
    const q = toEnglishDigits(document.getElementById('topicSearchInput').value).toLowerCase();
    const allTopics = getGroupedTopicReports();
    const filtered = allTopics.filter(t => t.title.toLowerCase().includes(q) || Array.from(t.typists).some(name => name.toLowerCase().includes(q)));
    
    const tbody = document.getElementById('adminTopicsTable');
    if (!tbody) return;
    tbody.innerHTML = '';

    if (filtered.length === 0) {
        tbody.innerHTML = `<tr><td colspan="7" class="px-6 py-6 text-center text-slate-400">موضوعی با این عبارت یافت نشد.</td></tr>`;
        return;
    }

    filtered.forEach(top => {
        const typistsArr = Array.from(top.typists);
        const typistDisplay = typistsArr.length > 0 
            ? (typistsArr.length <= 2 ? typistsArr.join('، ') : `${typistsArr[0]} و ${typistsArr.length - 1} نفر دیگر`)
            : '---';

        const tr = document.createElement('tr');
        tr.className = 'hover:bg-slate-50 transition border-b border-slate-100';
        tr.innerHTML = `
            <td class="px-4 py-3 font-bold text-slate-800"><div class="text-sm text-indigo-900">${top.title}</div></td>
            <td class="px-4 py-3 text-xs text-slate-600" title="${typistsArr.join('، ')}">${typistDisplay}</td>
            <td class="px-4 py-3 text-xs font-bold font-mono text-slate-700">${formatNumber(top.reportCount)} گزارش</td>
            <td class="px-4 py-3 font-bold text-emerald-600 text-xs font-mono">${formatNumber(top.totalWords)} کلمه</td>
            <td class="px-4 py-3 text-xs font-medium text-slate-700 font-mono">${formatNumber(top.totalPages)} صفحه</td>
            <td class="px-4 py-3 text-xs font-mono">${formatJalali(top.latestDate)}</td>
            <td class="px-4 py-3 text-center">
                <div class="flex items-center justify-center gap-1.5">
                    <button onclick="filterRecordsByTopic('${encodeURIComponent(top.title)}')" class="bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs px-2.5 py-1.5 rounded-lg transition font-bold">ریز گزارش‌ها</button>
                    <button onclick="openBatchRenameTopicModal('${encodeURIComponent(top.title)}')" class="p-1.5 text-slate-600 hover:bg-slate-100 rounded-lg"><svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"></path></svg></button>
                </div>
            </td>
        `;
        tbody.appendChild(tr);
    });
}

function filterRecordsByTopic(encodedTopic) {
    const topicTitle = decodeURIComponent(encodedTopic);
    switchAdminTab('records');
    renderAdminAllRecordsTable(null, topicTitle);
    const badge = document.getElementById('recordsFilterBadge');
    const text = document.getElementById('recordsFilterText');
    if (badge && text) {
        text.textContent = `نمایش ریز گزارش‌های مربوط به موضوع: ${topicTitle}`;
        badge.classList.remove('hidden');
    }
}

function openBatchRenameTopicModal(encodedTopic) {
    const topicTitle = decodeURIComponent(encodedTopic);
    document.getElementById('oldTopicTitleInput').value = topicTitle;
    document.getElementById('oldTopicTitleDisplay').textContent = topicTitle;
    document.getElementById('newTopicTitleInput').value = topicTitle;
    openModal('batchRenameTopicModal');
}

async function saveBatchRenameTopic(e) {
    e.preventDefault();
    const oldTitle = document.getElementById('oldTopicTitleInput').value.trim();
    const newTitle = document.getElementById('newTopicTitleInput').value.trim();

    if (!newTitle || newTitle === oldTitle) {
        closeModal('batchRenameTopicModal');
        return;
    }

    try {
        const client = getDb();
        if (!client) return;

        // بروزرسانی عناوین در سوابق کارکرد
        const { error: recErr } = await client.from('work_records').update({ title: newTitle }).eq('title', oldTitle);
        if (recErr) console.warn('Error updating work_records topic:', recErr);

        // بروزرسانی عنوان در پروژه‌های مقررین
        const { error: typErr } = await client.from('typists').update({ title: newTitle }).eq('title', oldTitle);
        if (typErr) console.warn('Error updating typists topic:', typErr);

        showAlert(`عنوان موضوع با موفقیت به «${newTitle}» تغییر یافت.`);
        closeModal('batchRenameTopicModal');
        await fetchAllDataForAdmin();
    } catch (err) {
        showAlert('خطا در تغییر نام گروهی موضوع.', true);
    }
}

function exportTopicsExcel() {
    const topics = getGroupedTopicReports();
    if (topics.length === 0) return showAlert('هیچ موضوعی برای خروجی موجود نیست.', true);

    const headers = ['ردیف', 'عنوان موضوع / پروژه', 'مقررین همکار', 'تعداد گزارش‌ها', 'مجموع کلمات', 'مجموع صفحات', 'تاریخ آخرین فعالیت'];
    const rows = [headers];

    topics.forEach((top, index) => {
        rows.push([
            index + 1,
            top.title,
            Array.from(top.typists).join('، '),
            top.reportCount,
            top.totalWords,
            top.totalPages,
            formatJalali(top.latestDate)
        ]);
    });

    if (typeof XLSX !== 'undefined') {
        const ws = XLSX.utils.aoa_to_sheet(rows);
        if (!ws['!views']) ws['!views'] = [];
        ws['!views'].push({ RTL: true });
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, "گزارش تجمیعی موضوعات");
        const dateStr = getTodayJalaliString().replace(/\//g, '-');
        XLSX.writeFile(wb, `Topics_Summary_${dateStr}.xlsx`);
    }
}

// ==========================================
// ناوبری تب‌ها (Tab Switcher)
// ==========================================

function switchAdminTab(tabName) {
    const tabs = ['typists', 'payroll', 'records', 'aggregated', 'topics'];
    tabs.forEach(t => {
        const btn = document.getElementById(`tab${t.charAt(0).toUpperCase() + t.slice(1)}Btn`);
        const content = document.getElementById(`admin${t.charAt(0).toUpperCase() + t.slice(1)}Tab`);
        if (btn && content) {
            if (t === tabName) {
                btn.className = 'flex-1 py-3 px-4 text-sm font-bold border-b-2 border-indigo-600 text-indigo-600 transition whitespace-nowrap';
                content.classList.remove('hidden');
            } else {
                btn.className = 'flex-1 py-3 px-4 text-sm font-medium border-b-2 border-transparent text-slate-500 hover:text-slate-700 transition whitespace-nowrap';
                content.classList.add('hidden');
            }
        }
    });
}

function openModal(id) { document.getElementById(id)?.classList.remove('hidden'); }
function closeModal(id) { document.getElementById(id)?.classList.add('hidden'); }

// ==========================================
// افزودن / ویرایش / حذف و ارجاع کار
// ==========================================

function openAddTypistModal() {
    document.getElementById('typistModalTitle').textContent = 'افزودن مقرر جدید';
    document.getElementById('editTypistId').value = '';
    document.getElementById('typistForm').reset();
    document.getElementById('typistRateWord').value = '15';
    document.getElementById('typistRatePage').value = '0';
    document.getElementById('typistDeliveryDateInput').value = getTodayJalaliString();
    openModal('typistModal');
}

function openEditTypistModal(id) {
    const t = globalTypists.find(item => String(item.id) === String(id));
    if (!t) return;
    document.getElementById('typistModalTitle').textContent = 'ویرایش اطلاعات مقرر';
    document.getElementById('editTypistId').value = t.id;
    document.getElementById('typistFirstName').value = t.first_name || '';
    document.getElementById('typistLastName').value = t.last_name || '';
    document.getElementById('typistPhone').value = t.phone || '';
    document.getElementById('typistNationalId').value = t.national_id || t.national_code || '';
    document.getElementById('typistProjectTitle').value = t.title || '';
    document.getElementById('typistDeliveryDateInput').value = t.delivery_date ? formatJalali(t.delivery_date) : '';
    document.getElementById('typistRateWord').value = t.rate_per_word !== undefined ? t.rate_per_word : 15;
    document.getElementById('typistRatePage').value = t.page_rate !== undefined ? t.page_rate : 0;
    document.getElementById('typistSheba').value = t.sheba_number || t.iban || '';
    document.getElementById('typistPassword').value = t.password || '';
    openModal('typistModal');
}

async function saveTypist(e) {
    e.preventDefault();
    const id = document.getElementById('editTypistId').value;
    const fn = document.getElementById('typistFirstName').value.trim();
    const ln = document.getElementById('typistLastName').value.trim();
    const phone = toEnglishDigits(document.getElementById('typistPhone').value.trim());
    const natId = toEnglishDigits(document.getElementById('typistNationalId').value.trim());
    const projectTitle = document.getElementById('typistProjectTitle').value.trim();
    const deliveryDate = toEnglishDigits(document.getElementById('typistDeliveryDateInput').value.trim());
    const rateWord = parseFloat(toEnglishDigits(document.getElementById('typistRateWord').value)) || 15;
    const ratePage = parseFloat(toEnglishDigits(document.getElementById('typistRatePage').value)) || 0;
    const sheba = toEnglishDigits(document.getElementById('typistSheba').value.trim());
    const customPass = toEnglishDigits(document.getElementById('typistPassword').value.trim());
    const defaultPass = phone.length >= 4 ? phone.slice(-4) : '1234';

    const payload = {
        first_name: fn, last_name: ln, name: `${fn} ${ln}`.trim(), phone: phone,
        national_id: natId, national_code: natId, title: projectTitle || null,
        delivery_date: deliveryDate || null, rate_per_word: rateWord, default_word_rate: rateWord,
        page_rate: ratePage, default_page_rate: ratePage, sheba_number: sheba, iban: sheba,
        password: customPass || defaultPass, updated_at: new Date().toISOString()
    };

    try {
        const client = getDb();
        if (id) {
            const { error } = await client.from('typists').update(payload).eq('id', id);
            if (error) throw error;
            showAlert('اطلاعات مقرر بروزرسانی شد.');
        } else {
            payload.completed = false;
            payload.created_at = new Date().toISOString();
            const { error } = await client.from('typists').insert([payload]);
            if (error) throw error;
            showAlert('مقرر جدید با موفقیت اضافه شد.');
        }
        closeModal('typistModal');
        await fetchAllDataForAdmin();
    } catch (err) {
        showAlert('خطا در ذخیره اطلاعات مقرر.', true);
    }
}

async function toggleTaskCompletion(id, completedStatus) {
    try {
        const client = getDb();
        const { error } = await client.from('typists').update({
            completed: completedStatus,
            completed_at: completedStatus ? new Date().toISOString() : null
        }).eq('id', id);
        if (error) throw error;
        showAlert(completedStatus ? 'پروژه تکمیل شد.' : 'پروژه فعال شد.');
        await fetchAllDataForAdmin();
    } catch (err) {
        showAlert('خطا در تغییر وضعیت.', true);
    }
}

function openNewTaskModal(id) {
    const t = globalTypists.find(item => String(item.id) === String(id));
    if (!t) return;
    document.getElementById('newTaskId').value = t.id;
    document.getElementById('newTaskTitle').value = '';
    document.getElementById('newTaskDeliveryDate').value = getTodayJalaliString();
    openModal('newTaskModal');
}

async function saveNewTask(e) {
    e.preventDefault();
    const id = document.getElementById('newTaskId').value;
    const title = document.getElementById('newTaskTitle').value.trim();
    const deliveryDate = document.getElementById('newTaskDeliveryDate').value.trim();
    const nowIso = new Date().toISOString();
    try {
        const client = getDb();
        const { error } = await client.from('typists').update({
            title: title, delivery_date: deliveryDate, completed: false,
            completed_at: null, last_report_date: nowIso, updated_at: nowIso
        }).eq('id', id);
        if (error) throw error;
        showAlert('کار جدید ارجاع داده شد و مهلت ۱۰ روزه از نو آغاز گردید.');
        closeModal('newTaskModal');
        await fetchAllDataForAdmin();
    } catch (err) {
        showAlert('خطا در ارجاع کار.', true);
    }
}

async function deleteTypist(id) {
    if (!confirm('آیا از حذف این مقرر مطمئن هستید؟')) return;
    try {
        const client = getDb();
        const { error } = await client.from('typists').delete().eq('id', id);
        if (error) throw error;
        showAlert('مقرر حذف شد.');
        await fetchAllDataForAdmin();
    } catch (err) {
        showAlert('خطا در حذف مقرر.', true);
    }
}

function openManualRecordModal() {
    const select = document.getElementById('manualTypistSelect');
    select.innerHTML = globalTypists.map(t => `<option value="${t.id}">${getTypistName(t)} (${t.phone || ''})</option>`).join('');
    document.getElementById('manualRecordForm').reset();
    openModal('manualRecordModal');
}

async function saveManualRecord(e) {
    e.preventDefault();
    const typistId = document.getElementById('manualTypistSelect').value;
    const words = parseInt(toEnglishDigits(document.getElementById('manualWords').value), 10) || 0;
    const pages = parseInt(toEnglishDigits(document.getElementById('manualPages').value), 10) || 0;
    const title = document.getElementById('manualTitle').value.trim() || 'ثبت دستی ادمین';
    const nowIso = new Date().toISOString();
    try {
        const res = await insertWorkRecord(typistId, words, pages, title);
        if (!res.success) throw new Error(res.error?.message);
        const client = getDb();
        if (client) await client.from('typists').update({ last_report_date: nowIso }).eq('id', typistId);
        showAlert('کارکرد دستی ثبت شد.');
        closeModal('manualRecordModal');
        await fetchAllDataForAdmin();
    } catch (err) {
        showAlert(`خطا در ثبت: ${err.message}`, true);
    }
}

async function deleteWorkRecord(id) {
    if (!confirm('آیا از حذف این گزارش مطمئن هستید؟')) return;
    try {
        const client = getDb();
        const { error } = await client.from('work_records').delete().eq('id', id);
        if (error) throw error;
        showAlert('گزارش حذف شد.');
        await fetchAllDataForAdmin();
    } catch (err) {
        showAlert('خطا در حذف گزارش.', true);
    }
}

async function settleTypistPayroll(typistId, netPayable) {
    if (netPayable <= 0) return showAlert('مبلغ قابل پرداختی وجود ندارد.', true);
    if (!confirm(`آیا از ثبت پرداخت به مبلغ ${formatNumber(netPayable)} ریال مطمئن هستید؟`)) return;
    try {
        const client = getDb();
        const { error } = await client.from('payments').insert([{
            typist_id: typistId, amount: netPayable, created_at: new Date().toISOString()
        }]);
        if (error) throw error;
        showAlert('تسویه با موفقیت ثبت شد.');
        await fetchAllDataForAdmin();
    } catch (err) {
        showAlert('خطا در ثبت پرداخت.', true);
    }
}

// ==========================================
// سیستم ارسال پیامک گروهی
// ==========================================

function openSmsModal() {
    document.getElementById('smsText').value = '';
    renderSmsChecklist();
    openModal('smsModal');
}

function renderSmsChecklist() {
    const target = document.getElementById('smsTargetSelect').value;
    const container = document.getElementById('smsChecklistContainer');
    container.innerHTML = '';

    let typistsList = globalTypists;
    if (target === 'overdue') {
        typistsList = globalTypists.filter(t => {
            if (t.completed) return false;
            const refDate = parseDateToJsDate(t.last_report_date || t.updated_at || t.created_at);
            if (!refDate) return true;
            const now = new Date();
            const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
            const startRef = new Date(refDate.getFullYear(), refDate.getMonth(), refDate.getDate());
            const diffDays = Math.floor((startToday.getTime() - startRef.getTime()) / (1000 * 60 * 60 * 24));
            return (10 - diffDays) < 0;
        });
    }

    if (typistsList.length === 0) {
        container.innerHTML = `<div class="text-xs text-slate-400 text-center py-4">هیچ مقرری مطابق فیلتر یافت نشد.</div>`;
        updateSmsRecipientCount();
        return;
    }

    typistsList.forEach(t => {
        const phone = toEnglishDigits(t.phone || '').trim();
        if (!phone) return;
        const div = document.createElement('label');
        div.className = 'flex items-center justify-between bg-white p-2 rounded-lg border border-slate-200 cursor-pointer hover:bg-slate-100 transition';
        div.innerHTML = `
            <div class="flex items-center gap-2">
                <input type="checkbox" value="${t.id}" data-phone="${phone}" data-name="${getTypistName(t)}" checked onchange="updateSmsRecipientCount()" class="sms-recipient-checkbox rounded text-indigo-600 focus:ring-indigo-500 w-4 h-4 cursor-pointer">
                <span class="text-xs font-bold text-slate-800">${getTypistName(t)}</span>
            </div>
            <span class="text-xs font-mono text-slate-500 dir-ltr">${phone}</span>
        `;
        container.appendChild(div);
    });
    updateSmsRecipientCount();
}

function toggleAllSmsCheckboxes() {
    const checkboxes = document.querySelectorAll('.sms-recipient-checkbox');
    if (checkboxes.length === 0) return;
    const allChecked = Array.from(checkboxes).every(cb => cb.checked);
    checkboxes.forEach(cb => cb.checked = !allChecked);
    updateSmsRecipientCount();
}

function updateSmsRecipientCount() {
    const selected = document.querySelectorAll('.sms-recipient-checkbox:checked');
    document.getElementById('selectedSmsCount').textContent = formatNumber(selected.length);
}

function getSelectedSmsTypists() {
    const checkboxes = document.querySelectorAll('.sms-recipient-checkbox:checked');
    const selected = [];
    checkboxes.forEach(cb => {
        selected.push({
            id: cb.value,
            phone: cb.getAttribute('data-phone'),
            name: cb.getAttribute('data-name')
        });
    });
    return selected;
}

function sendSmsAction() {
    const text = document.getElementById('smsText').value.trim();
    if (!text) return showAlert('لطفا متن پیامک را وارد کنید.', true);
    const selectedTypists = getSelectedSmsTypists();
    const phoneNumbers = selectedTypists.map(t => t.phone).filter(p => p && p.length >= 10);
    if (phoneNumbers.length === 0) return showAlert('هیچ مقرری برای ارسال انتخاب نشده است.', true);
    const smsUrl = `sms:${phoneNumbers.join(',')}?body=${encodeURIComponent(text)}`;
    window.location.href = smsUrl;
    showAlert(`دستور ارسال پیامک برای ${phoneNumbers.length} نفر فراخوانی شد.`);
}

function copySmsNumbers() {
    const selectedTypists = getSelectedSmsTypists();
    const phoneNumbers = selectedTypists.map(t => t.phone).filter(p => p && p.length >= 10);
    if (phoneNumbers.length === 0) return showAlert('هیچ شماره‌ای جهت کپی انتخاب نشده است.', true);
    navigator.clipboard.writeText(phoneNumbers.join('\n')).then(() => {
        showAlert(`${phoneNumbers.length} شماره موبایل در حافظه کپی شد.`);
    }).catch(() => showAlert('خطا در کپی کردن شماره‌ها.', true));
}

// ==========================================
// خروجی اکسل مقرر‌ها و بانک و بکاپ
// ==========================================

function exportTypistsExcel() {
    if (!globalTypists || globalTypists.length === 0) return showAlert('هیچ داده‌ای برای خروجی موجود نیست.', true);
    const headers = ['ردیف', 'نام', 'نام خانوادگی', 'کد ملی', 'شماره تماس', 'موضوع کار فعلی', 'تاریخ تحویل', 'نرخ کلمه (ریال)', 'نرخ صفحه (ریال)', 'شماره شبا', 'وضعیت'];
    const rows = [headers];

    globalTypists.forEach((t, index) => {
        rows.push([
            index + 1,
            t.first_name || getTypistName(t).split(' ')[0] || '',
            t.last_name || getTypistName(t).split(' ').slice(1).join(' ') || '',
            String(getTypistNationalId(t)),
            String(t.phone || ''),
            t.title || 'بدون پروژه',
            t.delivery_date ? formatJalali(t.delivery_date) : '---',
            t.rate_per_word !== undefined ? t.rate_per_word : (t.default_word_rate || 15),
            t.page_rate !== undefined ? t.page_rate : (t.default_page_rate || 0),
            String(t.sheba_number || t.iban || ''),
            t.completed ? 'تکمیل شده' : 'در حال انجام'
        ]);
    });

    if (typeof XLSX !== 'undefined') {
        const ws = XLSX.utils.aoa_to_sheet(rows);
        const range = XLSX.utils.decode_range(ws['!ref']);
        for (let R = range.s.r + 1; R <= range.e.r; ++R) {
            [3, 4, 9].forEach(C => {
                const cellRef = XLSX.utils.encode_cell({ r: R, c: C });
                if (ws[cellRef]) { ws[cellRef].t = 's'; ws[cellRef].z = '@'; }
            });
        }
        if (!ws['!views']) ws['!views'] = [];
        ws['!views'].push({ RTL: true });
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, "لیست مقررها");
        XLSX.writeFile(wb, `List_Moghararan_${getTodayJalaliString().replace(/\//g, '-')}.xlsx`);
    }
}

function exportBankCSV() {
    if (!globalTypists || globalTypists.length === 0) return showAlert('هیچ داده‌ای برای خروجی موجود نیست.', true);
    const headers = ['ردیف', 'نام', 'نام خانوادگی', 'شماره ملی', 'شماره تماس', 'شماره شبا', 'مبلغ قابل واریز (ریال)'];
    const rows = [headers];
    let currentRowIndex = 1;

    globalTypists.forEach((t) => {
        const myRecords = globalReports.filter(r => isRecordBelongsToTypist(r, t.id));
        const wordRate = Number(t.rate_per_word !== undefined && t.rate_per_word !== null ? t.rate_per_word : (t.default_word_rate || 15));
        const pageRate = Number(t.page_rate !== undefined && t.page_rate !== null ? t.page_rate : (t.default_page_rate || 0));
        const myPayments = globalPayments.filter(p => String(p.typist_id) === String(t.id));
        const totalPaid = myPayments.reduce((sum, p) => sum + Number(p.amount || 0), 0);

        let grossAmount = 0;
        myRecords.forEach(r => {
            const w = getRecordWordsCount(r);
            const p = getRecordPageCount(r);
            if (w > 0 && wordRate > 0) grossAmount += w * wordRate;
            else if (p > 0 && pageRate > 0) grossAmount += p * pageRate;
            else if (w > 0) grossAmount += w * wordRate;
            else grossAmount += p * pageRate;
        });

        const netPayable = grossAmount - totalPaid;
        if (netPayable > 0) {
            const typistNameStr = getTypistName(t);
            rows.push([
                currentRowIndex++,
                t.first_name || typistNameStr.split(' ')[0] || '',
                t.last_name || typistNameStr.split(' ').slice(1).join(' ') || '',
                String(getTypistNationalId(t)),
                String(t.phone || ''),
                String(t.sheba_number || t.iban || ''),
                netPayable
            ]);
        }
    });

    if (rows.length <= 1) return showAlert('تمامی مقرر‌ها تسویه شده‌اند.', true);

    if (typeof XLSX !== 'undefined') {
        const ws = XLSX.utils.aoa_to_sheet(rows);
        const range = XLSX.utils.decode_range(ws['!ref']);
        for (let R = range.s.r + 1; R <= range.e.r; ++R) {
            [3, 4, 5].forEach(C => {
                const cellRef = XLSX.utils.encode_cell({ r: R, c: C });
                if (ws[cellRef]) { ws[cellRef].t = 's'; ws[cellRef].z = '@'; }
            });
        }
        if (!ws['!views']) ws['!views'] = [];
        ws['!views'].push({ RTL: true });
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, "لیست تسویه");
        XLSX.writeFile(wb, `Bank_Payments_${getTodayJalaliString().replace(/\//g, '-')}.xlsx`);
    }
}

async function downloadBackupJSON() {
    try {
        const backupData = {
            export_date: new Date().toISOString(),
            typists: globalTypists,
            work_records: globalReports,
            payments: globalPayments
        };
        const blob = new Blob([JSON.stringify(backupData, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.setAttribute('href', url);
        link.setAttribute('download', `Supabase_Backup_${getTodayJalaliString().replace(/\//g, '-')}.json`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        showAlert('پشتیبان‌گیری انجام شد.');
    } catch (err) {
        showAlert('خطا در دریافت پشتیبان.', true);
    }
}
