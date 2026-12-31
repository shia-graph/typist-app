/************************************************************************
 * SAMANE MANAGEMENT TYPISTS - SUPABASE POWERED WEB APP (app.js)
 * نسخه جامع و حرفه‌ای: ۷ تب کامل + مدیریت بایگانی + پروژه‌ها + خروجی‌ها
 ************************************************************************/

// ==========================================
// ۱. تنظیمات اتصال به پایگاه داده Supabase
// ==========================================
const SUPABASE_URL = 'https://irhiofmqusjpcznecmho.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImlyaGlvZm1xdXNqcGN6bmVjbWhvIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODkwNDk4NDUsImV4cCI6MjEwNDYyNTg0NX0.Xu9y7K4KcQdpRQZ9YWZzJvrPAldejVcmtR-4ozHHZZ8';
// ایجاد کلاینت با تنظیمات ایمن برای جلوگیری از بلاک شدن توسط Tracking Prevention
let supabaseClient = null;

try {
    if (window.supabase) {
        supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
            auth: {
                persistSession: false,      // غیرفعال کردن ذخیره سشن در استوریج مرورگر
                autoRefreshToken: false,
                detectSessionInUrl: false
            }
        });
        // قرار دادن در شیء سراسری window جهت دسترسی آسان
        window.supabaseClient = supabaseClient;
        console.log("✅ Supabase Client با موفقیت راه‌اندازی شد.");
    } else {
        console.error("❌ کتابخانه سوبابیس (CDN) بارگذاری نشده است.");
    }
} catch (err) {
    console.error("❌ خطا در راه‌اندازی کلاینت Supabase:", err);
}
let db = null;

function getDb() {
    if (!db && window.supabase) {
        db = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    }
    return db;
}

// وضعیت‌های سراسری سامانه
let currentUser = null;
let globalTypistsAll = [];        // همه مقررین دیتابیس
let globalTypists = [];           // فقط مقررین فعال (غیر بایگانی)
let globalArchivedTypists = [];   // فقط مقررین بایگانی‌شده
let globalReports = [];           // تمام سوابق کارکرد
let globalPayments = [];          // تمام پرداختی‌ها

// متغیرهای وضعیت فیلتر ریز گزارشات
let currentRecordFilterTypistId = null;
let currentRecordFilterTopicTitle = null;

// آرایه پشتیبان لوکال برای بایگانی (در صورت عدم وجود فیلد در دیتابیس)
let localArchivedIds = [];
try {
    localArchivedIds = JSON.parse(localStorage.getItem('archived_typists_local') || '[]');
} catch (e) {
    localArchivedIds = [];
}

// ==========================================
// ۲. توابع کمکی تبدیل ارقام و نرمال‌سازی داده‌ها
// ==========================================
function toEnglishDigits(str) {
    if (str === null || str === undefined) {
        return '';
    }
    const persian = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
    const arabic = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
    let result = String(str);
    for (let i = 0; i < 10; i++) {
        result = result.replace(new RegExp(persian[i], 'g'), i);
        result = result.replace(new RegExp(arabic[i], 'g'), i);
    }
    return result;
}

function normalizePhone(phone) {
    if (!phone) {
        return '';
    }
    let p = toEnglishDigits(phone).replace(/[^0-9]/g, '');
    if (p.startsWith('0098')) {
        p = '0' + p.substring(4);
    } else if (p.startsWith('98') && p.length === 12) {
        p = '0' + p.substring(2);
    } else if (p.length === 10 && p.startsWith('9')) {
        p = '0' + p;
    }
    return p;
}

function normalizeNationalId(id) {
    if (!id) {
        return '';
    }
    return toEnglishDigits(id).replace(/[^0-9]/g, '').trim();
}

function formatNumber(num) {
    if (!num && num !== 0) {
        return '0';
    }
    return Number(num).toLocaleString('fa-IR');
}

// ==========================================
// ۳. موتور تبدیل تاریخ‌های شمسی و میلادی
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
    if (days > 0) {
        days = (days - 1) % 365;
    }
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
        if (days >= 365) {
            days++;
        }
    }
    gy += 4 * Math.floor(days / 1461);
    days %= 1461;
    if (days > 365) {
        gy += Math.floor((days - 1) / 365);
        days = (days - 1) % 365;
    }
    gd = days + 1;
    sal_a = [0, 31, ((gy % 4 === 0 && gy % 100 !== 0) || (gy % 400 === 0)) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    for (gm = 0; gm < 13 && gd > sal_a[gm]; gm++) {
        gd -= sal_a[gm];
    }
    return [gy, gm, gd];
}

function parseDateToJsDate(dateInput) {
    if (!dateInput) {
        return null;
    }
    if (dateInput instanceof Date) {
        return dateInput;
    }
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
    if (input) {
        input.value = getTodayJalaliString();
    }
}

function formatJalali(dateInput) {
    if (!dateInput) {
        return '---';
    }
    if (typeof dateInput === 'string' && (dateInput.includes('/') || dateInput.length <= 10) && !dateInput.includes('T')) {
        return toEnglishDigits(dateInput);
    }
    const dateObj = new Date(dateInput);
    if (isNaN(dateObj.getTime())) {
        return '---';
    }
    const [jy, jm, jd] = gregorianToJalali(dateObj.getFullYear(), dateObj.getMonth() + 1, dateObj.getDate());
    const m = jm < 10 ? '0' + jm : jm;
    const d = jd < 10 ? '0' + jd : jd;
    return `${jy}/${m}/${d}`;
}

function showAlert(message, isError = false) {
    const alertBox = document.getElementById('alertBox');
    if (!alertBox) {
        return;
    }
    alertBox.textContent = message;
    alertBox.className = `mb-5 p-4 rounded-2xl shadow-sm text-sm font-bold transition-all flex items-center justify-between ${
        isError ? 'bg-red-100 text-red-800 border border-red-200' : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
    }`;
    alertBox.classList.remove('hidden');
    setTimeout(() => {
        alertBox.classList.add('hidden');
    }, 5000);
}

// ==========================================
// ۴. توابع استخراج، انتساب و اعتبارسنجی
// ==========================================
function getTypistName(typist) {
    if (!typist) {
        return 'نامشخص';
    }
    if (typist.name && typist.name.trim() !== '') {
        return typist.name;
    }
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
    if (!record || !typistId) {
        return false;
    }
    const tid = String(typistId);
    return String(record.typist_id) === tid || String(record.person_id) === tid;
}

function isTypistArchived(typist) {
    if (!typist) {
        return false;
    }
    if (typist.is_archived === true || typist.archived === true) {
        return true;
    }
    if (localArchivedIds.includes(String(typist.id))) {
        return true;
    }
    return false;
}

function getTypistProjectStatus(typist) {
    if (!typist) {
        return 'in_progress';
    }
    if (typist.project_status === 'completed' || typist.project_status === 'done' || typist.project_status === 'finished') {
        return 'completed';
    }
    if (typist.project_status === 'in_progress' || typist.project_status === 'active' || typist.project_status === 'doing') {
        return 'in_progress';
    }
    if (typist.completed === true) {
        return 'completed';
    }
    return 'in_progress';
}

function calculateTypistFinancials(typist) {
    const myRecords = globalReports.filter(r => isRecordBelongsToTypist(r, typist.id));
    const totalWords = myRecords.reduce((sum, r) => sum + getRecordWordsCount(r), 0);
    const totalPages = myRecords.reduce((sum, r) => sum + getRecordPageCount(r), 0);

    const wordRate = Number(typist.rate_per_word !== undefined && typist.rate_per_word !== null ? typist.rate_per_word : (typist.default_word_rate || 15));
    const pageRate = Number(typist.page_rate !== undefined && typist.page_rate !== null ? typist.page_rate : (typist.default_page_rate || 0));

    const myPayments = globalPayments.filter(p => String(p.typist_id) === String(typist.id));
    const totalPaid = myPayments.reduce((sum, p) => sum + Number(p.amount || 0), 0);

    let grossAmount = 0;
    myRecords.forEach(r => {
        const w = getRecordWordsCount(r);
        const p = getRecordPageCount(r);
        if (w > 0 && wordRate > 0) {
            grossAmount += (w * wordRate);
        } else if (p > 0 && pageRate > 0) {
            grossAmount += (p * pageRate);
        } else if (w > 0) {
            grossAmount += (w * wordRate);
        } else {
            grossAmount += (p * pageRate);
        }
    });

    const netPayable = grossAmount - totalPaid;

    return {
        records: myRecords,
        totalWords: totalWords,
        totalPages: totalPages,
        wordRate: wordRate,
        pageRate: pageRate,
        grossAmount: grossAmount,
        totalPaid: totalPaid,
        netPayable: netPayable
    };
}

async function insertWorkRecord(typistId, words, pages, title) {
    const client = getDb();
    if (!client) {
        return { success: false, error: { message: 'ارتباط با پایگاه داده برقرار نشد.' } };
    }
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
    if (!error) {
        return { success: true };
    }

    // فال‌بک در صورت تفاوت در ستون‌های جدول
    const fallbackPayload = {
        typist_id: typistId,
        words_count: words,
        page_count: pages,
        title: title || 'گزارش کارکرد',
        created_at: nowIso
    };
    const { error: fallbackErr } = await client.from('work_records').insert([fallbackPayload]);
    if (!fallbackErr) {
        return { success: true };
    }

    return { success: false, error: error || fallbackErr };
}

// ==========================================
// ۵. احراز هویت و مدیریت نشست کاربری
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
    if (e) {
        e.preventDefault();
    }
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
        // ۱. بررسی ورود مدیر از جدول admin_settings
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

        // ۲. بررسی ورود مقررین از جدول typists
        const { data: typists, error: typistErr } = await client.from('typists').select('*');
        if (typistErr) {
            throw typistErr;
        }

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

            if (!usernameMatches) {
                return false;
            }

            const last4Phone = typistPhone.length >= 4 ? typistPhone.slice(-4) : '';
            const last4NatId = typistNatId.length >= 4 ? typistNatId.slice(-4) : '';

            const passwordMatches = 
                (typistCustomPass !== '' && rawPassword === typistCustomPass) ||
                (last4Phone !== '' && rawPassword === last4Phone) ||
                (last4NatId !== '' && rawPassword === last4NatId);

            return passwordMatches;
        });

        if (matchedTypist) {
            if (isTypistArchived(matchedTypist) && !matchedTypist.is_admin) {
                showAlert('حساب کاربری شما بایگانی شده است. لطفاً با مدیر سیستم تماس بگیرید.', true);
                return;
            }

            currentUser = {
                type: matchedTypist.is_admin ? 'admin' : 'typist',
                data: matchedTypist
            };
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
    if (!currentUser) {
        return showLoginView();
    }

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
// ۶. داشبورد اختصاصی مقرر (Typist Dashboard)
// ==========================================
async function fetchTypistData() {
    try {
        const client = getDb();
        if (!client) {
            return;
        }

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
        if (error) {
            throw error;
        }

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
                <td class="px-4 py-3 font-mono text-[11px]">${formatJalali(getRecordDate(r))}</td>
                <td class="px-4 py-3 font-medium text-slate-800">${r.title || t.title || 'کارکرد عادی'}</td>
                <td class="px-4 py-3 font-bold text-indigo-600">${formatNumber(getRecordWordsCount(r))} کلمه</td>
                <td class="px-4 py-3">${formatNumber(getRecordPageCount(r))} صفحه</td>
            `;
            tbody.appendChild(tr);
        });
    } catch (err) {
        showAlert('خطا در دریافت اطلاعات کارکرد.', true);
    }
}

function renderTypistDeadline(typist) {
    const badge = document.getElementById('typistDeadlineBadge');
    if (!badge || !typist) {
        return;
    }

    const refDate = parseDateToJsDate(typist.last_report_date || typist.updated_at || typist.created_at);
    if (!refDate) {
        badge.innerHTML = `
            <div class="w-full p-3 rounded-2xl text-center text-xs font-bold bg-amber-100 text-amber-800 border border-amber-200">
                ⚠️ تاریخ مبنا ثبت نشده است.
                <span class="font-normal text-[11px] mt-1 block">مهلت ۱۰ روزه ثبت گزارش کار</span>
            </div>
        `;
        return;
    }

    const now = new Date();
    const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startRef = new Date(refDate.getFullYear(), refDate.getMonth(), refDate.getDate());
    let diffDays = Math.floor((startToday.getTime() - startRef.getTime()) / (1000 * 60 * 60 * 24));
    if (diffDays < 0) {
        diffDays = 0;
    }

    const remainingDays = 10 - diffDays;

    if (remainingDays > 0) {
        badge.innerHTML = `
            <div class="w-full p-4 rounded-2xl text-center bg-emerald-50 border border-emerald-200">
                <div class="text-[11px] font-bold text-emerald-700">⏳ مهلت ارسال گزارش بعدی</div>
                <div class="text-lg font-black text-emerald-900 mt-1">${remainingDays} روز باقی‌مانده</div>
            </div>
        `;
    } else if (remainingDays === 0) {
        badge.innerHTML = `
            <div class="w-full p-4 rounded-2xl text-center bg-amber-100 border border-amber-300 animate-pulse text-xs font-bold text-amber-900">
                ⚠️ امروز آخرین مهلت ارسال گزارش است!
            </div>
        `;
    } else {
        badge.innerHTML = `
            <div class="w-full p-4 rounded-2xl text-center bg-red-50 border border-red-200 animate-pulse">
                <div class="text-[11px] font-bold text-red-700">❌ تاخیر در ارائه گزارش کار</div>
                <div class="text-lg font-black text-red-900 mt-1">${Math.abs(remainingDays)} روز تاخیر دارید!</div>
            </div>
        `;
    }
}

async function submitTypistReport(e) {
    e.preventDefault();
    const words = parseInt(toEnglishDigits(document.getElementById('reportWords').value), 10) || 0;
    const pages = parseInt(toEnglishDigits(document.getElementById('reportPages').value), 10) || 0;

    if (words <= 0 && pages <= 0) {
        return showAlert('لطفا تعداد کلمات یا صفحات را به صورت معتبر وارد کنید.', true);
    }

    const t = currentUser?.data;
    if (!t || !t.id) {
        return;
    }

    const nowIso = new Date().toISOString();

    try {
        const res = await insertWorkRecord(t.id, words, pages, t.title || 'گزارش کارکرد');
        if (!res.success) {
            throw new Error(res.error?.message);
        }

        const client = getDb();
        if (client) {
            await client.from('typists').update({ last_report_date: nowIso }).eq('id', t.id);
        }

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
        first_name: fn,
        last_name: ln,
        name: `${fn} ${ln}`.trim(),
        phone: phone,
        national_id: natId,
        national_code: natId,
        sheba_number: sheba,
        iban: sheba,
        bank_name: bank,
        card_number: card,
        updated_at: new Date().toISOString()
    };

    if (pass) {
        updatePayload.password = pass;
    }

    try {
        const client = getDb();
        const { error } = await client.from('typists').update(updatePayload).eq('id', t.id);
        if (error) {
            throw error;
        }

        showAlert('اطلاعات حساب کاربری شما با موفقیت بروزرسانی شد.');
        closeModal('typistSelfProfileModal');
        await fetchTypistData();
    } catch (err) {
        showAlert('خطا در بروزرسانی اطلاعات پروفایل.', true);
    }
}

// ==========================================
// ۷. دریافت سراسری داده‌ها و بارگذاری پنل مدیریت
// ==========================================
async function fetchAllDataForAdmin() {
    try {
        const client = getDb();
        if (!client) {
            return;
        }

        const [typistsRes, recordsRes, paymentsRes] = await Promise.all([
            client.from('typists').select('*').order('created_at', { ascending: false }),
            client.from('work_records').select('*').order('created_at', { ascending: false }),
            client.from('payments').select('*')
        ]);

        if (typistsRes.error) throw typistsRes.error;
        if (recordsRes.error) throw recordsRes.error;

        const allTypists = typistsRes.data || [];
        globalTypistsAll = allTypists;

        // تفکیک مقررین فعال و بایگانی‌شده
        globalTypists = allTypists.filter(t => !isTypistArchived(t));
        globalArchivedTypists = allTypists.filter(t => isTypistArchived(t));

        globalReports = recordsRes.data || [];
        globalPayments = paymentsRes.data || [];

        // رندر کارت‌های آمار و جداول ۷ تب
        renderAdminStats();
        renderAdminTypistsTable(globalTypists);
        renderAdminProjectsTable();
        renderAdminPayrollTable();
        renderAdminAllRecordsTable(currentRecordFilterTypistId, currentRecordFilterTopicTitle);
        renderAdminAggregatedTable(globalTypists);
        renderAdminTopicsTable();
        renderAdminArchiveTable();
    } catch (err) {
        console.error(err);
        showAlert('خطا در بارگیری داده‌های مدیریت.', true);
    }
}

function renderAdminStats() {
    const setElemText = (id, val) => {
        const el = document.getElementById(id);
        if (el) el.textContent = val;
    };

    setElemText('statTotalTypists', formatNumber(globalTypists.length));

    const activeTasks = globalTypists.filter(t => t.title && getTypistProjectStatus(t) === 'in_progress').length;
    setElemText('statActiveTasks', formatNumber(activeTasks));

    const completedTasks = globalTypistsAll.filter(t => getTypistProjectStatus(t) === 'completed').length;
    setElemText('statCompletedTasks', formatNumber(completedTasks));

    const totalWords = globalReports.reduce((sum, r) => sum + getRecordWordsCount(r), 0);
    setElemText('statTotalWords', formatNumber(totalWords));

    setElemText('statTotalReports', formatNumber(globalReports.length));
    setElemText('badgeTypistsCount', formatNumber(globalTypists.length));
    setElemText('badgeArchiveCount', formatNumber(globalArchivedTypists.length));
}

// ==========================================
// تب ۱: لیست مقررین فعال
// ==========================================
function renderAdminTypistsTable(typistsList) {
    const tbody = document.getElementById('adminTypistsTable');
    if (!tbody) return;

    const list = (typistsList || []).filter(t => !isTypistArchived(t));
    const countBadge = document.getElementById('typistsTableCount');
    if (countBadge) {
        countBadge.textContent = `تعداد کل: ${formatNumber(list.length)} نفر`;
    }

    tbody.innerHTML = '';
    if (list.length === 0) {
        tbody.innerHTML = `<tr><td colspan="7" class="px-6 py-6 text-center text-slate-400">هیچ مقرری یافت نشد.</td></tr>`;
        return;
    }

    list.forEach(t => {
        const tr = document.createElement('tr');
        tr.className = 'hover:bg-slate-50 transition border-b border-slate-100';

        const wordRate = t.rate_per_word !== undefined && t.rate_per_word !== null ? t.rate_per_word : (t.default_word_rate || 15);
        const pageRate = t.page_rate !== undefined && t.page_rate !== null ? t.page_rate : (t.default_page_rate || 0);
        const projectStatus = getTypistProjectStatus(t);

        let deadlineHtml = '';
        if (projectStatus === 'completed') {
            deadlineHtml = `<span class="bg-emerald-100 text-emerald-800 px-2.5 py-1 rounded-lg text-[11px] font-bold">✅ تکمیل‌شده</span>`;
        } else {
            const refDate = parseDateToJsDate(t.last_report_date || t.updated_at || t.created_at);
            if (!refDate) {
                deadlineHtml = `<span class="bg-amber-50 text-amber-700 px-2.5 py-1 rounded-lg text-[11px]">بدون گزارش</span>`;
            } else {
                const now = new Date();
                const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
                const startRef = new Date(refDate.getFullYear(), refDate.getMonth(), refDate.getDate());
                let diffDays = Math.floor((startToday.getTime() - startRef.getTime()) / (1000 * 60 * 60 * 24));
                if (diffDays < 0) diffDays = 0;
                const rem = 10 - diffDays;
                if (rem > 0) {
                    deadlineHtml = `<span class="bg-blue-50 text-blue-700 px-2 py-1 rounded-lg text-[11px] font-bold">${rem} روز مهلت</span>`;
                } else if (rem === 0) {
                    deadlineHtml = `<span class="bg-amber-100 text-amber-800 px-2 py-1 rounded-lg text-[11px] font-bold">امروز مهلت</span>`;
                } else {
                    deadlineHtml = `<span class="bg-red-100 text-red-800 px-2 py-1 rounded-lg text-[11px] font-bold">${Math.abs(rem)} روز تاخیر!</span>`;
                }
            }
        }

        const passStr = t.password || (t.phone && t.phone.length >= 4 ? String(t.phone).slice(-4) : '---');
        const cleanPhone = toEnglishDigits(t.phone || '').trim();
        const newTaskBtn = projectStatus === 'completed' 
            ? `<button onclick="openNewTaskModal('${t.id}')" title="ارجاع کار جدید" class="px-2.5 py-1 text-[11px] rounded-lg bg-blue-600 text-white hover:bg-blue-700 font-bold">+ کار جدید</button>` 
            : '';

        tr.innerHTML = `
            <td class="px-4 py-3">
                <div class="font-bold text-slate-800 text-xs">${getTypistName(t)}</div>
                <div class="text-[11px] text-slate-400 font-mono">کدملی: ${getTypistNationalId(t)}</div>
            </td>
            <td class="px-4 py-3 text-[11px]">
                <div class="flex items-center gap-1.5 dir-ltr justify-end">
                    <a href="tel:${cleanPhone}" class="p-1 bg-emerald-100 text-emerald-700 hover:bg-emerald-200 rounded-lg transition" title="تماس">📞</a>
                    <a href="sms:${cleanPhone}" class="p-1 bg-blue-100 text-blue-700 hover:bg-blue-200 rounded-lg transition" title="پیامک">✉️</a>
                    <span class="font-mono text-slate-700">${cleanPhone || '---'}</span>
                </div>
                <div class="text-slate-400 font-mono mt-1 text-left dir-ltr">رمز: ${passStr}</div>
            </td>
            <td class="px-4 py-3">
                <div class="font-bold text-indigo-700 text-[11px] max-w-[180px] truncate" title="${t.title || ''}">${t.title || '---'}</div>
            </td>
            <td class="px-4 py-3 text-[11px] font-mono dir-ltr">${t.delivery_date ? formatJalali(t.delivery_date) : '---'}</td>
            <td class="px-4 py-3">${deadlineHtml}</td>
            <td class="px-4 py-3 text-[11px] font-mono">
                <div>کلمه: ${formatNumber(wordRate)}</div>
                <div>صفحه: ${formatNumber(pageRate)}</div>
            </td>
            <td class="px-4 py-3 text-center">
                <div class="flex items-center justify-center gap-1 flex-wrap">
                    <button onclick="toggleTaskCompletion('${t.id}', ${projectStatus !== 'completed'})" class="px-2 py-1 text-[11px] rounded-lg font-bold ${projectStatus === 'completed' ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'}">
                        ${projectStatus === 'completed' ? 'بازگشایی' : 'تکمیل'}
                    </button>
                    ${newTaskBtn}
                    <button onclick="openEditTypistModal('${t.id}')" title="ویرایش اطلاعات" class="p-1.5 text-indigo-600 hover:bg-indigo-50 rounded-lg">✏️</button>
                    <button onclick="archiveTypist('${t.id}')" title="انتقال به بایگانی" class="p-1.5 text-amber-600 hover:bg-amber-50 rounded-lg">📦</button>
                    <button onclick="deleteTypist('${t.id}')" title="حذف دائم" class="p-1.5 text-red-600 hover:bg-red-50 rounded-lg">🗑️</button>
                </div>
            </td>
        `;
        tbody.appendChild(tr);
    });
}

function filterTypistsTable() {
    const q = (toEnglishDigits(document.getElementById('typistSearchInput').value) || '').toLowerCase();
    const filtered = globalTypists.filter(t => {
        const name = getTypistName(t).toLowerCase();
        const phone = (t.phone || '').toLowerCase();
        const title = (t.title || '').toLowerCase();
        const natId = String(getTypistNationalId(t)).toLowerCase();
        return name.includes(q) || phone.includes(q) || title.includes(q) || natId.includes(q);
    });
    renderAdminTypistsTable(filtered);
}

// ==========================================
// تب ۲: وضعیت پروژه‌ها (در حال انجام / تکمیل‌شده)
// ==========================================
function renderAdminProjectsTable() {
    const tbody = document.getElementById('adminProjectsTable');
    if (!tbody) return;

    const q = ((document.getElementById('projectSearchInput')?.value) || '').toLowerCase();
    const statusFilter = document.getElementById('projectStatusFilter')?.value || 'all';

    let list = [...globalTypists];

    if (statusFilter !== 'all') {
        list = list.filter(t => getTypistProjectStatus(t) === statusFilter);
    }

    if (q) {
        list = list.filter(t => {
            const title = (t.title || '').toLowerCase();
            const name = getTypistName(t).toLowerCase();
            return title.includes(q) || name.includes(q);
        });
    }

    tbody.innerHTML = '';
    if (list.length === 0) {
        tbody.innerHTML = `<tr><td colspan="6" class="px-6 py-6 text-center text-slate-400">پروژه‌ای با شرایط مورد نظر یافت نشد.</td></tr>`;
        return;
    }

    list.forEach(t => {
        const fin = calculateTypistFinancials(t);
        const status = getTypistProjectStatus(t);

        const badgeHtml = status === 'completed'
            ? `<span class="bg-emerald-100 text-emerald-800 px-3 py-1 rounded-full text-[11px] font-black">🟢 تکمیل‌شده</span>`
            : `<span class="bg-amber-100 text-amber-800 px-3 py-1 rounded-full text-[11px] font-black">🟡 در حال انجام</span>`;

        const actionBtnHtml = status === 'completed'
            ? `<button onclick="toggleProjectStatus('${t.id}')" class="bg-amber-500 hover:bg-amber-600 text-white px-3 py-1.5 rounded-xl text-[11px] font-bold transition shadow-sm">بازگشایی پروژه</button>`
            : `<button onclick="toggleProjectStatus('${t.id}')" class="bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 rounded-xl text-[11px] font-bold transition shadow-sm">✅ اتمام و تحویل</button>`;

        const tr = document.createElement('tr');
        tr.className = 'hover:bg-slate-50 transition border-b border-slate-100';
        tr.innerHTML = `
            <td class="px-4 py-3 font-bold text-indigo-900 text-xs max-w-[220px] truncate" title="${t.title || ''}">
                ${t.title || '<span class="text-slate-400">بدون عنوان مشخص</span>'}
            </td>
            <td class="px-4 py-3 text-xs font-bold">
                ${getTypistName(t)}
                <div class="text-[11px] font-mono text-slate-400 font-normal">${t.phone || ''}</div>
            </td>
            <td class="px-4 py-3 text-[11px] font-mono">${t.delivery_date ? formatJalali(t.delivery_date) : '---'}</td>
            <td class="px-4 py-3 text-[11px] font-bold text-slate-700">
                ${formatNumber(fin.totalWords)} کلمه
                <span class="text-slate-400 font-normal">(${formatNumber(fin.records.length)} گزارش)</span>
            </td>
            <td class="px-4 py-3">${badgeHtml}</td>
            <td class="px-4 py-3 text-center">
                <div class="flex gap-1 justify-center">
                    ${actionBtnHtml}
                    <button onclick="openEditTypistModal('${t.id}')" class="bg-slate-100 hover:bg-slate-200 text-slate-700 px-2.5 py-1.5 rounded-xl text-[11px] font-bold transition">ویرایش</button>
                </div>
            </td>
        `;
        tbody.appendChild(tr);
    });
}

function filterProjectsTable() {
    renderAdminProjectsTable();
}

async function toggleProjectStatus(id) {
    const t = globalTypistsAll.find(x => String(x.id) === String(id));
    if (!t) return;
    const currentStatus = getTypistProjectStatus(t);
    await toggleTaskCompletion(id, currentStatus !== 'completed');
}

// ==========================================
// تب ۳: مالی و تسویه‌حساب (با امکان تسویه گروهی)
// ==========================================
function renderAdminPayrollTable() {
    const tbody = document.getElementById('adminPayrollTable');
    if (!tbody) return;

    tbody.innerHTML = '';
    const masterCb = document.getElementById('selectAllPayroll');
    if (masterCb) masterCb.checked = false;

    if (globalTypists.length === 0) {
        tbody.innerHTML = `<tr><td colspan="9" class="px-6 py-6 text-center text-slate-400">هیچ داده مالی برای نمایش وجود ندارد.</td></tr>`;
        return;
    }

    globalTypists.forEach(t => {
        const fin = calculateTypistFinancials(t);
        const safeName = getTypistName(t).replace(/"/g, '');

        const checkboxHtml = fin.netPayable > 0 
            ? `<input type="checkbox" value="${t.id}" data-amount="${fin.netPayable}" data-name="${safeName}" onchange="updateBulkSettleButton()" class="payroll-checkbox rounded text-indigo-600 focus:ring-indigo-500 w-4 h-4 cursor-pointer">`
            : `<input type="checkbox" disabled class="opacity-20 rounded w-4 h-4 cursor-not-allowed">`;

        const tr = document.createElement('tr');
        tr.className = 'hover:bg-slate-50 transition border-b border-slate-100';
        tr.innerHTML = `
            <td class="px-3 py-3 text-center">${checkboxHtml}</td>
            <td class="px-4 py-3 font-bold text-xs text-slate-800">${getTypistName(t)}</td>
            <td class="px-4 py-3 text-[11px] font-mono">
                <div>شبا: ${t.sheba_number || t.iban || '---'}</div>
                <div class="text-slate-400 mt-0.5">کدملی: ${getTypistNationalId(t)}</div>
            </td>
            <td class="px-4 py-3 text-[11px] font-bold text-indigo-600">
                ${formatNumber(fin.totalWords)} کلمه
                <span class="text-slate-400 font-normal">(${formatNumber(fin.totalPages)} ص)</span>
            </td>
            <td class="px-4 py-3 text-[11px] font-mono">${formatNumber(fin.wordRate)} / ${formatNumber(fin.pageRate)}</td>
            <td class="px-4 py-3 text-[11px] font-bold text-emerald-700">${formatNumber(fin.grossAmount)} ریال</td>
            <td class="px-4 py-3 text-[11px] font-bold text-rose-600">${formatNumber(fin.totalPaid)} ریال</td>
            <td class="px-4 py-3 font-black text-indigo-700 text-xs">${formatNumber(fin.netPayable)} ریال</td>
            <td class="px-4 py-3 text-center">
                <button onclick="settleTypistPayroll('${t.id}', ${fin.netPayable})" class="bg-indigo-100 hover:bg-indigo-200 text-indigo-800 text-[11px] px-3 py-1.5 rounded-lg font-bold transition">
                    ثبت تسویه
                </button>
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
    const checked = document.querySelectorAll('.payroll-checkbox:checked');
    let total = 0;
    checked.forEach(cb => {
        total += Number(cb.getAttribute('data-amount') || 0);
    });

    const text = checked.length > 0 
        ? `تسویه گروهی (${formatNumber(checked.length)} نفر - ${formatNumber(total)} ریال)`
        : `تسویه گروهی افراد انتخاب‌شده`;

    const btnText = document.getElementById('bulkSettleBtnText');
    if (btnText) {
        btnText.textContent = text;
    } else {
        const btn = document.getElementById('bulkSettleBtn');
        if (btn) btn.innerHTML = `✅ ${text}`;
    }
}

async function bulkSettlePayroll() {
    const checked = document.querySelectorAll('.payroll-checkbox:checked');
    if (checked.length === 0) {
        showAlert('لطفا حداقل یک مقرر دارای مانده حساب را جهت تسویه انتخاب کنید.', true);
        return;
    }

    let totalAmount = 0;
    const paymentsToInsert = [];
    const nowIso = new Date().toISOString();

    checked.forEach(cb => {
        const amount = Number(cb.getAttribute('data-amount') || 0);
        totalAmount += amount;
        paymentsToInsert.push({
            typist_id: cb.value,
            amount: amount,
            created_at: nowIso
        });
    });

    if (!confirm(`آیا از ثبت تسویه گروهی برای ${checked.length} نفر به مبلغ کل ${formatNumber(totalAmount)} ریال اطمینان دارید؟`)) {
        return;
    }

    try {
        const client = getDb();
        const { error } = await client.from('payments').insert(paymentsToInsert);
        if (error) throw error;

        showAlert(`تسویه گروهی برای ${checked.length} نفر با موفقیت ثبت گردید.`);
        await fetchAllDataForAdmin();
    } catch (err) {
        showAlert('خطا در ثبت تسویه گروهی.', true);
    }
}

// ==========================================
// تب ۴: ریز گزارشات ثبت‌شده + فیلتر و جستجو
// ==========================================
function renderAdminAllRecordsTable(filterTypistId = null, filterTopicTitle = null) {
    currentRecordFilterTypistId = filterTypistId;
    currentRecordFilterTopicTitle = filterTopicTitle;

    const tbody = document.getElementById('adminAllRecordsTable');
    if (!tbody) return;

    tbody.innerHTML = '';
    let list = [...globalReports];

    if (filterTypistId) {
        list = list.filter(r => isRecordBelongsToTypist(r, filterTypistId));
    }

    if (filterTopicTitle) {
        const target = filterTopicTitle.trim().toLowerCase();
        list = list.filter(r => {
            const typist = globalTypistsAll.find(t => isRecordBelongsToTypist(r, t.id));
            const recordTitle = ((r.title || (typist ? typist.title : '')) || '').trim().toLowerCase();
            return recordTitle === target;
        });
    }

    const q = ((document.getElementById('recordsSearchInput')?.value) || '').toLowerCase().trim();
    if (q) {
        list = list.filter(r => {
            const typist = globalTypistsAll.find(t => isRecordBelongsToTypist(r, t.id));
            const name = (typist ? getTypistName(typist) : '').toLowerCase();
            const title = ((r.title || (typist ? typist.title : '')) || '').toLowerCase();
            return name.includes(q) || title.includes(q);
        });
    }

    if (list.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="6" class="px-6 py-6 text-center text-slate-400">
                    هیچ گزارشی یافت نشد. 
                    ${filterTypistId || filterTopicTitle ? '<button onclick="resetRecordsFilter()" class="text-indigo-600 font-bold underline mr-2">نمایش همه گزارشات</button>' : ''}
                </td>
            </tr>
        `;
        return;
    }

    list.forEach(r => {
        const typist = globalTypistsAll.find(t => isRecordBelongsToTypist(r, t.id));
        const tr = document.createElement('tr');
        tr.className = 'hover:bg-slate-50 transition border-b border-slate-100';

        tr.innerHTML = `
            <td class="px-4 py-3 text-[11px] font-mono">${formatJalali(getRecordDate(r))}</td>
            <td class="px-4 py-3 text-xs font-bold">
                ${typist ? getTypistName(typist) : 'مقرر حذف‌شده'}
                ${typist && isTypistArchived(typist) ? '<span class="text-[10px] bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded mr-1">بایگانی</span>' : ''}
            </td>
            <td class="px-4 py-3 text-[11px] text-indigo-700 font-bold max-w-[200px] truncate">
                ${r.title || (typist ? typist.title : '---')}
            </td>
            <td class="px-4 py-3 text-[11px] font-bold text-indigo-600">${formatNumber(getRecordWordsCount(r))} کلمه</td>
            <td class="px-4 py-3 text-[11px]">${formatNumber(getRecordPageCount(r))} صفحه</td>
            <td class="px-4 py-3 text-center">
                <button onclick="deleteWorkRecord('${r.id}')" class="text-red-600 hover:bg-red-50 p-1.5 rounded-lg transition" title="حذف گزارش">🗑️</button>
            </td>
        `;
        tbody.appendChild(tr);
    });
}

function filterRecordsTable() {
    renderAdminAllRecordsTable(currentRecordFilterTypistId, currentRecordFilterTopicTitle);
}

function resetRecordsFilter() {
    currentRecordFilterTypistId = null;
    currentRecordFilterTopicTitle = null;
    const searchInput = document.getElementById('recordsSearchInput');
    if (searchInput) searchInput.value = '';
    renderAdminAllRecordsTable(null, null);
}

function filterRecordsByTypist(id) {
    const t = globalTypistsAll.find(x => String(x.id) === String(id));
    switchAdminTab('records');
    const searchInput = document.getElementById('recordsSearchInput');
    if (searchInput) searchInput.value = '';
    renderAdminAllRecordsTable(id, null);
    if (t) {
        showAlert(`در حال نمایش گزارش‌های مربوط به: ${getTypistName(t)}`);
    }
}

function filterRecordsByTopic(encodedTopic) {
    const title = decodeURIComponent(encodedTopic);
    switchAdminTab('records');
    const searchInput = document.getElementById('recordsSearchInput');
    if (searchInput) searchInput.value = '';
    renderAdminAllRecordsTable(null, title);
    showAlert(`در حال نمایش گزارش‌های موضوع: ${title}`);
}

// ==========================================
// تب ۵: گزارش تجمیعی مقررین
// ==========================================
function renderAdminAggregatedTable(list = globalTypists) {
    const tbody = document.getElementById('adminAggregatedTable');
    if (!tbody) return;

    tbody.innerHTML = '';
    if (list.length === 0) {
        tbody.innerHTML = `<tr><td colspan="7" class="px-6 py-6 text-center text-slate-400">هیچ داده‌ای یافت نشد.</td></tr>`;
        return;
    }

    list.forEach(t => {
        const myRecords = globalReports.filter(r => isRecordBelongsToTypist(r, t.id));
        const totalWords = myRecords.reduce((sum, r) => sum + getRecordWordsCount(r), 0);
        const totalPages = myRecords.reduce((sum, r) => sum + getRecordPageCount(r), 0);
        const avgWords = myRecords.length > 0 ? Math.round(totalWords / myRecords.length) : 0;
        const lastDate = myRecords.length > 0 ? formatJalali(getRecordDate(myRecords[0])) : '---';

        const tr = document.createElement('tr');
        tr.className = 'hover:bg-slate-50 transition border-b border-slate-100';
        tr.innerHTML = `
            <td class="px-4 py-3">
                <div class="font-bold text-xs">${getTypistName(t)}</div>
                <div class="text-[11px] font-mono text-slate-400">${t.phone || ''}</div>
            </td>
            <td class="px-4 py-3 text-[11px]">
                <span class="bg-indigo-50 text-indigo-700 px-2.5 py-1 rounded-lg font-bold">${formatNumber(myRecords.length)} گزارش</span>
            </td>
            <td class="px-4 py-3 text-[11px] font-bold text-emerald-600">${formatNumber(totalWords)} کلمه</td>
            <td class="px-4 py-3 text-[11px]">${formatNumber(totalPages)} صفحه</td>
            <td class="px-4 py-3 text-[11px] font-mono text-slate-500">${formatNumber(avgWords)}</td>
            <td class="px-4 py-3 text-[11px] font-mono">${lastDate}</td>
            <td class="px-4 py-3 text-center">
                <button onclick="filterRecordsByTypist('${t.id}')" class="bg-slate-100 hover:bg-indigo-50 hover:text-indigo-600 text-[11px] px-3 py-1.5 rounded-lg font-bold transition">
                    👁️ ریز گزارش‌ها
                </button>
            </td>
        `;
        tbody.appendChild(tr);
    });
}

function filterAggregatedTable() {
    const q = (toEnglishDigits(document.getElementById('aggregatedSearchInput').value) || '').toLowerCase();
    const filtered = globalTypists.filter(t => {
        const name = getTypistName(t).toLowerCase();
        const phone = (t.phone || '').toLowerCase();
        return name.includes(q) || phone.includes(q);
    });
    renderAdminAggregatedTable(filtered);
}

// ==========================================
// تب ۶: گزارش تجمیعی موضوعات / پروژه‌ها
// ==========================================
function getGroupedTopicReports() {
    const map = new Map();

    globalReports.forEach(r => {
        const typist = globalTypistsAll.find(t => isRecordBelongsToTypist(r, t.id));
        const name = ((r.title || (typist ? typist.title : '')) || 'بدون موضوع مشخص').trim();

        if (!map.has(name)) {
            map.set(name, {
                title: name,
                typists: new Set(),
                reportCount: 0,
                totalWords: 0,
                totalPages: 0,
                latestDate: r.created_at || r.record_date
            });
        }

        const item = map.get(name);
        if (typist) {
            item.typists.add(getTypistName(typist));
        }
        item.reportCount += 1;
        item.totalWords += getRecordWordsCount(r);
        item.totalPages += getRecordPageCount(r);

        if (new Date(r.created_at || r.record_date) > new Date(item.latestDate)) {
            item.latestDate = r.created_at || r.record_date;
        }
    });

    globalTypistsAll.forEach(t => {
        if (t.title && t.title.trim()) {
            const name = t.title.trim();
            if (!map.has(name)) {
                map.set(name, {
                    title: name,
                    typists: new Set([getTypistName(t)]),
                    reportCount: 0,
                    totalWords: 0,
                    totalPages: 0,
                    latestDate: t.created_at || new Date().toISOString()
                });
            } else {
                map.get(name).typists.add(getTypistName(t));
            }
        }
    });

    return Array.from(map.values());
}

function getTopicStatus(title) {
    const related = globalTypistsAll.filter(t => (t.title || '').trim() === title.trim());
    if (related.length === 0) return 'completed';
    return related.some(t => getTypistProjectStatus(t) === 'in_progress') ? 'in_progress' : 'completed';
}

function renderAdminTopicsTable() {
    const tbody = document.getElementById('adminTopicsTable');
    if (!tbody) return;

    const q = ((document.getElementById('topicSearchInput')?.value) || '').toLowerCase();
    let topics = getGroupedTopicReports();

    if (q) {
        topics = topics.filter(t => {
            const title = t.title.toLowerCase();
            const typists = Array.from(t.typists).some(n => n.toLowerCase().includes(q));
            return title.includes(q) || typists;
        });
    }

    tbody.innerHTML = '';
    if (topics.length === 0) {
        tbody.innerHTML = `<tr><td colspan="7" class="px-6 py-6 text-center text-slate-400">هیچ موضوع یا پروژه‌ای یافت نشد.</td></tr>`;
        return;
    }

    topics.forEach(top => {
        const arr = Array.from(top.typists);
        const display = arr.length <= 2 ? arr.join('، ') : `${arr[0]} و ${arr.length - 1} نفر دیگر`;
        const status = getTopicStatus(top.title);

        const badgeHtml = status === 'completed'
            ? `<span class="bg-emerald-100 text-emerald-800 px-2 py-1 rounded-full text-[11px] font-bold">🟢 تمام‌شده</span>`
            : `<span class="bg-amber-100 text-amber-800 px-2 py-1 rounded-full text-[11px] font-bold">🟡 در حال انجام</span>`;

        const tr = document.createElement('tr');
        tr.className = 'hover:bg-slate-50 transition border-b border-slate-100';
        tr.innerHTML = `
            <td class="px-4 py-3 font-bold text-indigo-900 text-xs max-w-[220px] truncate" title="${top.title}">${top.title}</td>
            <td class="px-4 py-3 text-[11px] text-slate-600" title="${arr.join('، ')}">${display || '---'}</td>
            <td class="px-4 py-3 text-[11px] font-bold">${formatNumber(top.reportCount)}</td>
            <td class="px-4 py-3 text-[11px] font-bold text-emerald-600">${formatNumber(top.totalWords)}</td>
            <td class="px-4 py-3 text-[11px]">${formatNumber(top.totalPages)}</td>
            <td class="px-4 py-3">
                ${badgeHtml}
                <div class="text-[10px] text-slate-400 font-mono mt-1">${formatJalali(top.latestDate)}</div>
            </td>
            <td class="px-4 py-3 text-center">
                <div class="flex gap-1 justify-center">
                    <button onclick="filterRecordsByTopic('${encodeURIComponent(top.title)}')" class="bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[11px] px-2.5 py-1.5 rounded-lg font-bold transition">ریز گزارش‌ها</button>
                    <button onclick="openBatchRenameTopicModal('${encodeURIComponent(top.title)}')" class="p-1.5 text-slate-600 hover:bg-slate-100 rounded-lg transition" title="تغییر نام گروهی">✏️</button>
                </div>
            </td>
        `;
        tbody.appendChild(tr);
    });
}

function filterTopicsTable() {
    renderAdminTopicsTable();
}

function openBatchRenameTopicModal(encodedTopic) {
    const title = decodeURIComponent(encodedTopic);
    document.getElementById('oldTopicTitleInput').value = title;
    document.getElementById('oldTopicTitleDisplay').textContent = title;
    document.getElementById('newTopicTitleInput').value = title;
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
        if (client) {
            await client.from('work_records').update({ title: newTitle }).eq('title', oldTitle);
            await client.from('typists').update({ title: newTitle }).eq('title', oldTitle);
        }

        showAlert(`عنوان موضوع با موفقیت به «${newTitle}» تغییر یافت.`);
        closeModal('batchRenameTopicModal');
        await fetchAllDataForAdmin();
    } catch (err) {
        showAlert('خطا در تغییر نام گروهی موضوع.', true);
    }
}

// ==========================================
// تب ۷: بایگانی و افراد غیرفعال
// ==========================================
function renderAdminArchiveTable() {
    const tbody = document.getElementById('adminArchiveTable');
    if (!tbody) return;

    tbody.innerHTML = '';
    if (globalArchivedTypists.length === 0) {
        tbody.innerHTML = `<tr><td colspan="6" class="px-6 py-8 text-center text-slate-400">📦 بایگانی در حال حاضر خالی است.</td></tr>`;
        return;
    }

    globalArchivedTypists.forEach(t => {
        const fin = calculateTypistFinancials(t);
        const finBadge = fin.netPayable > 0 
            ? `<span class="bg-red-50 text-red-700 px-2 py-1 rounded-lg text-[11px] font-bold">بدهکار: ${formatNumber(fin.netPayable)}</span>`
            : `<span class="bg-emerald-50 text-emerald-700 px-2 py-1 rounded-lg text-[11px] font-bold">تسویه کامل ✅</span>`;

        const tr = document.createElement('tr');
        tr.className = 'hover:bg-amber-50/50 transition border-b border-slate-100 bg-amber-50/20';
        tr.innerHTML = `
            <td class="px-4 py-3">
                <div class="font-bold text-xs text-slate-800">${getTypistName(t)}</div>
                <div class="text-[11px] font-mono text-slate-400">${getTypistNationalId(t)}</div>
            </td>
            <td class="px-4 py-3 text-[11px] font-mono dir-ltr text-right">${t.phone || '---'}</td>
            <td class="px-4 py-3 text-[11px] max-w-[200px] truncate text-slate-700">${t.title || '---'}</td>
            <td class="px-4 py-3 text-[11px] font-bold">${formatNumber(fin.totalWords)} کلمه</td>
            <td class="px-4 py-3">${finBadge}</td>
            <td class="px-4 py-3 text-center">
                <div class="flex gap-1 justify-center">
                    <button onclick="restoreTypist('${t.id}')" class="bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 rounded-xl text-[11px] font-bold transition shadow-sm">
                        ↩️ بازگردانی
                    </button>
                    <button onclick="deleteTypist('${t.id}')" class="bg-red-50 hover:bg-red-100 text-red-700 px-2.5 py-1.5 rounded-xl text-[11px] font-bold transition">
                        حذف دائم
                    </button>
                </div>
            </td>
        `;
        tbody.appendChild(tr);
    });
}

async function archiveTypist(id) {
    const t = globalTypistsAll.find(x => String(x.id) === String(id));
    const name = t ? getTypistName(t) : '';

    if (!confirm(`آیا از انتقال «${name}» به بایگانی مطمئن هستید؟\nاین شخص از لیست کاری روزانه خارج می‌شود اما تمام سوابق کاری و مالی او حفظ خواهد شد.`)) {
        return;
    }

    try {
        const client = getDb();
        let updatedInDb = false;

        if (client) {
            try {
                const res1 = await client.from('typists').update({ is_archived: true, updated_at: new Date().toISOString() }).eq('id', id);
                if (!res1.error) updatedInDb = true;
                else {
                    const res2 = await client.from('typists').update({ archived: true }).eq('id', id);
                    if (!res2.error) updatedInDb = true;
                }
            } catch (e) {
                // اگر ستون وجود نداشت، از متغیر لوکال استفاده می‌شود
            }
        }

        if (!updatedInDb && !localArchivedIds.includes(String(id))) {
            localArchivedIds.push(String(id));
            localStorage.setItem('archived_typists_local', JSON.stringify(localArchivedIds));
        }

        showAlert(`مقرر «${name}» به بایگانی منتقل شد.`);
        await fetchAllDataForAdmin();
    } catch (err) {
        showAlert('خطا در انتقال مقرر به بایگانی.', true);
    }
}

async function restoreTypist(id) {
    try {
        const client = getDb();
        if (client) {
            try {
                await client.from('typists').update({ is_archived: false, archived: false }).eq('id', id);
            } catch (e) {}
        }

        localArchivedIds = localArchivedIds.filter(x => x !== String(id));
        localStorage.setItem('archived_typists_local', JSON.stringify(localArchivedIds));

        showAlert('مقرر با موفقیت از بایگانی خارج و به لیست فعال بازگشت.');
        await fetchAllDataForAdmin();
    } catch (err) {
        showAlert('خطا در بازگردانی از بایگانی.', true);
    }
}

// ==========================================
// ۸. سوییچ بین تب‌ها و کنترل مودال‌ها
// ==========================================
function switchAdminTab(tabName) {
    const tabs = ['typists', 'projects', 'payroll', 'records', 'aggregated', 'topics', 'archive'];

    tabs.forEach(t => {
        const cap = t.charAt(0).toUpperCase() + t.slice(1);
        const btn = document.getElementById(`tab${cap}Btn`);
        const content = document.getElementById(`admin${cap}Tab`);

        if (btn && content) {
            if (t === tabName) {
                btn.classList.add('tab-active');
                content.classList.remove('hidden');
            } else {
                btn.classList.remove('tab-active');
                content.classList.add('hidden');
            }
        }
    });

    if (tabName === 'projects') {
        renderAdminProjectsTable();
    }
    if (tabName === 'archive') {
        renderAdminArchiveTable();
    }
}

function openModal(id) {
    document.getElementById(id)?.classList.remove('hidden');
}

function closeModal(id) {
    document.getElementById(id)?.classList.add('hidden');
}

// ==========================================
// ۹. عملیات ایجاد، ویرایش و حذف
// ==========================================
function openAddTypistModal() {
    document.getElementById('typistModalTitle').textContent = 'افزودن مقرر جدید';
    document.getElementById('editTypistId').value = '';
    document.getElementById('typistForm').reset();
    document.getElementById('typistRateWord').value = '15';
    document.getElementById('typistRatePage').value = '0';
    document.getElementById('typistDeliveryDateInput').value = getTodayJalaliString();

    const statusInput = document.getElementById('typistProjectStatusInput');
    if (statusInput) statusInput.value = 'in_progress';

    openModal('typistModal');
}

function openEditTypistModal(id) {
    const t = globalTypistsAll.find(x => String(x.id) === String(id));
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

    const statusInput = document.getElementById('typistProjectStatusInput');
    if (statusInput) statusInput.value = getTypistProjectStatus(t);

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

    const statusSel = document.getElementById('typistProjectStatusInput')?.value || 'in_progress';
    const isCompleted = (statusSel === 'completed');

    const payload = {
        first_name: fn,
        last_name: ln,
        name: `${fn} ${ln}`.trim(),
        phone: phone,
        national_id: natId,
        national_code: natId,
        title: projectTitle || null,
        delivery_date: deliveryDate || null,
        rate_per_word: rateWord,
        default_word_rate: rateWord,
        page_rate: ratePage,
        default_page_rate: ratePage,
        sheba_number: sheba,
        iban: sheba,
        password: customPass || (phone.length >= 4 ? phone.slice(-4) : '1234'),
        completed: isCompleted,
        project_status: isCompleted ? 'completed' : 'in_progress',
        completed_at: isCompleted ? new Date().toISOString() : null,
        updated_at: new Date().toISOString()
    };

    try {
        const client = getDb();
        if (id) {
            let { error } = await client.from('typists').update(payload).eq('id', id);
            if (error && String(error.message).includes('project_status')) {
                delete payload.project_status;
                const r2 = await client.from('typists').update(payload).eq('id', id);
                if (r2.error) throw r2.error;
            } else if (error) {
                throw error;
            }
            showAlert('اطلاعات مقرر با موفقیت بروزرسانی شد.');
        } else {
            payload.created_at = new Date().toISOString();
            payload.is_archived = false;
            let { error } = await client.from('typists').insert([payload]);
            if (error && (String(error.message).includes('project_status') || String(error.message).includes('is_archived'))) {
                delete payload.project_status;
                delete payload.is_archived;
                const r2 = await client.from('typists').insert([payload]);
                if (r2.error) throw r2.error;
            } else if (error) {
                throw error;
            }
            showAlert('مقرر جدید با موفقیت اضافه گردید.');
        }

        closeModal('typistModal');
        await fetchAllDataForAdmin();
    } catch (err) {
        console.error(err);
        showAlert('خطا در ذخیره اطلاعات مقرر.', true);
    }
}

async function toggleTaskCompletion(id, completedStatus) {
    try {
        const client = getDb();
        const payload = {
            completed: completedStatus,
            project_status: completedStatus ? 'completed' : 'in_progress',
            completed_at: completedStatus ? new Date().toISOString() : null,
            updated_at: new Date().toISOString()
        };

        let { error } = await client.from('typists').update(payload).eq('id', id);
        if (error && String(error.message).includes('project_status')) {
            const { error: e2 } = await client.from('typists').update({
                completed: completedStatus,
                completed_at: payload.completed_at
            }).eq('id', id);
            if (e2) throw e2;
        } else if (error) {
            throw error;
        }

        showAlert(completedStatus ? '✅ پروژه به عنوان تکمیل‌شده علامت‌گذاری شد.' : '🟡 پروژه مجدداً فعال گردید.');
        await fetchAllDataForAdmin();
    } catch (err) {
        showAlert('خطا در تغییر وضعیت پروژه.', true);
    }
}

function openNewTaskModal(id) {
    document.getElementById('newTaskId').value = id;
    document.getElementById('newTaskTitle').value = '';
    document.getElementById('newTaskDeliveryDate').value = getTodayJalaliString();
    openModal('newTaskModal');
}

async function saveNewTask(e) {
    e.preventDefault();
    const id = document.getElementById('newTaskId').value;
    const title = document.getElementById('newTaskTitle').value.trim();
    const deliveryDate = toEnglishDigits(document.getElementById('newTaskDeliveryDate').value.trim());

    try {
        const client = getDb();
        const payload = {
            title: title,
            delivery_date: deliveryDate,
            completed: false,
            project_status: 'in_progress',
            completed_at: null,
            last_report_date: new Date().toISOString(),
            updated_at: new Date().toISOString()
        };

        let { error } = await client.from('typists').update(payload).eq('id', id);
        if (error) {
            delete payload.project_status;
            const { error: e2 } = await client.from('typists').update(payload).eq('id', id);
            if (e2) throw e2;
        }

        showAlert('کار جدید با موفقیت ارجاع داده شد و مهلت ۱۰ روزه فعال گردید.');
        closeModal('newTaskModal');
        await fetchAllDataForAdmin();
    } catch (err) {
        showAlert('خطا در ارجاع کار جدید.', true);
    }
}

async function deleteTypist(id) {
    if (!confirm('آیا از حذف دائم این مقرر مطمئن هستید؟ تمامی سوابق مربوطه نیز ممکن است حذف گردند.')) {
        return;
    }

    try {
        const client = getDb();
        const { error } = await client.from('typists').delete().eq('id', id);
        if (error) throw error;

        localArchivedIds = localArchivedIds.filter(x => x !== String(id));
        localStorage.setItem('archived_typists_local', JSON.stringify(localArchivedIds));

        showAlert('مقرر با موفقیت حذف گردید.');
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
    const title = document.getElementById('manualTitle').value.trim() || 'ثبت دستی توسط مدیر';

    try {
        const res = await insertWorkRecord(typistId, words, pages, title);
        if (!res.success) {
            throw new Error(res.error?.message);
        }

        const client = getDb();
        if (client) {
            await client.from('typists').update({ last_report_date: new Date().toISOString() }).eq('id', typistId);
        }

        showAlert('کارکرد دستی با موفقیت ثبت شد.');
        closeModal('manualRecordModal');
        await fetchAllDataForAdmin();
    } catch (err) {
        showAlert(`خطا در ثبت: ${err.message}`, true);
    }
}

async function deleteWorkRecord(id) {
    if (!confirm('آیا از حذف این رکورد گزارش مطمئن هستید؟')) {
        return;
    }

    try {
        const client = getDb();
        const { error } = await client.from('work_records').delete().eq('id', id);
        if (error) throw error;

        showAlert('گزارش با موفقیت حذف گردید.');
        await fetchAllDataForAdmin();
    } catch (err) {
        showAlert('خطا در حذف گزارش.', true);
    }
}

async function settleTypistPayroll(typistId, netPayable) {
    if (netPayable <= 0) {
        return showAlert('مبلغی برای تسویه حساب وجود ندارد.', true);
    }

    if (!confirm(`آیا از ثبت پرداخت به مبلغ ${formatNumber(netPayable)} ریال مطمئن هستید؟`)) {
        return;
    }

    try {
        const client = getDb();
        const { error } = await client.from('payments').insert([{
            typist_id: typistId,
            amount: netPayable,
            created_at: new Date().toISOString()
        }]);

        if (error) throw error;

        showAlert('تسویه مالی با موفقیت ثبت شد.');
        await fetchAllDataForAdmin();
    } catch (err) {
        showAlert('خطا در ثبت پرداخت مالی.', true);
    }
}

// ==========================================
// ۱۰. ارسال پیامک اطلاع‌رسانی
// ==========================================
// بانک قالب‌های آماده پیامک بر اساس دسته‌بندی
const SMS_TEMPLATES = {
    finance: [
        {
            title: "اعلام تسویه حساب و واریز دستمزد",
            text: "همکار گرامی {نام}، دستمزد کارکرد شما به مبلغ {طلب} تومان به حساب شما واریز گردید. با تشکر از همکاری شما."
        },
        {
            title: "درخواست ارسال شماره شبا / کارت",
            text: "همکار گرامی {نام}، جهت تسویه حساب دستمزد، لطفاً شماره شبای معتبر خود را در پنل سامانه ثبت یا ارسال فرمایید."
        },
        {
            title: "اعلام بستانکاری و آماده بودن تسویه",
            text: "همکار گرامی {نام}، مبلغ طلب شما ({طلب} تومان) محاسبه شده و در نوبت واریز قرار گرفت."
        }
    ],
    deadline: [
        {
            title: "هشدار مهلت تحویل فایل‌ها (۱۰ روز)",
            text: "همکار محترم {نام}، یادآوری می‌شود مهلت مقرر برای تحویل فایل‌های صوتی رو به اتمام است. لطفاً فایل‌های نهایی را ارسال نمایید."
        },
        {
            title: "پیگیری فایل‌های دارای تاخیر",
            text: "همکار گرامی {نام}، لطفاً آخرین وضعیت فایل‌های در دست پیاده‌سازی خود را جهت هماهنگی به مدیر سامانه گزارش فرمایید."
        }
    ],
    project: [
        {
            title: "تخصیص و شروع پروژه جدید",
            text: "همکار گرامی {نام}، فایل‌های صوتی جدید به شما اختصاص یافت. لطفاً جهت دریافت فایل‌ها به پنل مراجعه فرمایید."
        },
        {
            title: "اعلام نیاز به مقرر جدید",
            text: "همکار گرامی {نام}، در صورت آمادگی برای پذیرش کارهای جدید پیاده‌سازی صوتی، لطفاً اطلاع دهید."
        }
    ],
    general: [
        {
            title: "اطلاعیه تعطیلات رسمی",
            text: "همکاران محترم، به اطلاع می‌رساند سامانه در روزهای تعطیل پیش‌رو فعال بوده و امکان ثبت گزارش کار مهیا می‌باشد."
        },
        {
            title: "بروزرسانی تعرفه پیاده‌سازی",
            text: "همکاران گرامی، تعرفه جدید حق‌الزحمه پیاده‌سازی در سامانه اعمال گردید. جهت مشاهده به پنل کاربری خود مراجعه کنید."
        }
    ]
};

// باز کردن مودال پیامک و آماده‌سازی داده‌ها
function openSmsModal() {
    const modal = document.getElementById("smsModal");
    if (!modal) return;
    
    modal.classList.remove("hidden");
    
    // ریست فیلدها
    document.getElementById("smsCategorySelect").value = "custom";
    onSmsCategoryChange();
    document.getElementById("smsRecipientFilter").value = "active";
    document.getElementById("smsRecipientSearch").value = "";
    
    // فیلتر و رندر لیست مخاطبان
    filterSmsRecipients();
    updateSmsCharCount();
}

function closeSmsModal() {
    const modal = document.getElementById("smsModal");
    if (modal) modal.classList.add("hidden");
}

// تغییر دسته‌بندی قالب پیامک
function onSmsCategoryChange() {
    const catSelect = document.getElementById("smsCategorySelect");
    const tplSelect = document.getElementById("smsTemplateSelect");
    const category = catSelect.value;

    tplSelect.innerHTML = "";

    if (category === "custom" || !SMS_TEMPLATES[category]) {
        tplSelect.disabled = true;
        tplSelect.innerHTML = '<option value="">-- حالت متن دلخواه (بدون قالب) --</option>';
        return;
    }

    tplSelect.disabled = false;
    tplSelect.innerHTML = '<option value="">-- انتخاب یکی از قالب‌های آماده --</option>';
    
    SMS_TEMPLATES[category].forEach((tpl, idx) => {
        const opt = document.createElement("option");
        opt.value = idx;
        opt.textContent = tpl.title;
        tplSelect.appendChild(opt);
    });
}

// اعمال متن قالب روی جعبه پیامک
function applySmsTemplate() {
    const cat = document.getElementById("smsCategorySelect").value;
    const tplIdx = document.getElementById("smsTemplateSelect").value;
    const textarea = document.getElementById("smsMessageText");

    if (cat && SMS_TEMPLATES[cat] && tplIdx !== "") {
        textarea.value = SMS_TEMPLATES[cat][parseInt(tplIdx)].text;
        updateSmsCharCount();
    }
}

// درج تگ‌های متغیر مثل {نام} و {طلب}
function insertSmsTag(tag) {
    const textarea = document.getElementById("smsMessageText");
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const text = textarea.value;
    textarea.value = text.substring(0, start) + tag + text.substring(end);
    textarea.focus();
    textarea.selectionStart = textarea.selectionEnd = start + tag.length;
    updateSmsCharCount();
}

// شمارش کاراکتر و صفحات پیامک
function updateSmsCharCount() {
    const text = document.getElementById("smsMessageText").value;
    const len = text.length;
    let pages = 1;
    
    // محاسبه استاندارد پیامک فارسی (صفحه اول ۷۰ کاراکتر، صفحات بعد ۶۷)
    if (len > 70) {
        pages = Math.ceil((len - 70) / 67) + 1;
    }
    
    const countEl = document.getElementById("smsCharCount");
    if (countEl) {
        countEl.textContent = `تعداد کاراکتر: ${len} (${pages} پیامک فارسی)`;
    }
}

// فیلتر هوشمند گیرندگان پیامک بر اساس دسته‌بندی و جستجو
function filterSmsRecipients() {
    const filterType = document.getElementById("smsRecipientFilter").value;
    const searchVal = (document.getElementById("smsRecipientSearch").value || "").trim().toLowerCase();
    const listContainer = document.getElementById("smsRecipientsList");
    
    if (!listContainer || !window.allTypists) return;

    // ۱. فیلتر نوع دسته‌بندی
    let filtered = window.allTypists.filter(t => {
        const isArchived = t.is_archived || t.archived || false;
        
        if (filterType === "active") return !isArchived;
        if (filterType === "archived") return isArchived;
        if (filterType === "in_progress") return !isArchived && t.project_status === "in_progress";
        
        if (filterType === "has_balance") {
            // محاسبه بستانکاری
            const typistRecords = (window.allRecords || []).filter(r => r.typist_id === t.id);
            const totalEarned = typistRecords.reduce((sum, r) => sum + (Number(r.total_amount) || 0), 0);
            const typistPayments = (window.allPayments || []).filter(p => p.typist_id === t.id);
            const totalPaid = typistPayments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
            const balance = totalEarned - totalPaid;
            return !isArchived && balance > 0;
        }
        
        return true; // all
    });

    // ۲. فیلتر جستجوی متنی
    if (searchVal) {
        filtered = filtered.filter(t => 
            (t.name && t.name.toLowerCase().includes(searchVal)) ||
            (t.phone && t.phone.includes(searchVal))
        );
    }

    // رندر در لیست با چک‌باکس
    listContainer.innerHTML = "";

    if (filtered.length === 0) {
        listContainer.innerHTML = '<div class="text-center py-4 text-xs text-slate-400">مقرری با این مشخصات یافت نشد.</div>';
        updateSelectedSmsCount();
        return;
    }

    filtered.forEach(t => {
        const phone = t.phone || "بدون شماره";
        const hasPhone = !!t.phone;
        
        const item = document.createElement("label");
        item.className = `flex items-center justify-between p-2 rounded-lg text-xs cursor-pointer hover:bg-slate-100 transition ${!hasPhone ? 'opacity-50' : ''}`;
        
        item.innerHTML = `
            <div class="flex items-center gap-2.5">
                <input type="checkbox" value="${t.id}" data-phone="${t.phone || ''}" data-name="${t.name || ''}" class="sms-recipient-checkbox rounded text-blue-600 focus:ring-blue-500 w-4 h-4 cursor-pointer" ${hasPhone ? 'checked' : 'disabled'} onchange="updateSelectedSmsCount()">
                <span class="font-bold text-slate-800">${t.name}</span>
            </div>
            <div class="flex items-center gap-2">
                <span class="font-mono text-slate-500">${phone}</span>
                ${t.project_status === 'in_progress' ? '<span class="px-1.5 py-0.5 bg-amber-100 text-amber-700 rounded text-[10px]">در حال انجام</span>' : ''}
            </div>
        `;
        listContainer.appendChild(item);
    });

    updateSelectedSmsCount();
}

// انتخاب / لغو انتخاب همه
function toggleSelectAllSmsRecipients() {
    const checkboxes = document.querySelectorAll(".sms-recipient-checkbox:not(:disabled)");
    const allChecked = Array.from(checkboxes).every(cb => cb.checked);
    checkboxes.forEach(cb => cb.checked = !allChecked);
    
    const btn = document.getElementById("smsToggleAllBtn");
    if (btn) btn.textContent = allChecked ? "انتخاب همه" : "لغو انتخاب همه";
    
    updateSelectedSmsCount();
}

// به‌روزرسانی شمارنده تعداد انتخابی
function updateSelectedSmsCount() {
    const checked = document.querySelectorAll(".sms-recipient-checkbox:checked");
    const countEl = document.getElementById("smsSelectedCount");
    if (countEl) {
        countEl.textContent = `${checked.length} نفر انتخاب شده`;
    }
}

// کپی شماره تلفن‌ها در کلیپ‌بورد
function copySmsNumbers() {
    const checked = document.querySelectorAll(".sms-recipient-checkbox:checked");
    const phones = Array.from(checked).map(cb => cb.dataset.phone).filter(p => p && p !== "بدون شماره");
    
    if (phones.length === 0) {
        alert("هیچ شماره‌ای انتخاب نشده است.");
        return;
    }

    navigator.clipboard.writeText(phones.join(", ")).then(() => {
        alert(`تعداد ${phones.length} شماره با موفقیت در حافظه کپی شد.`);
    });
}

// ارسال یا پردازش نهایی پیامک‌ها
function submitSendSms() {
    const text = document.getElementById("smsMessageText").value.trim();
    if (!text) {
        alert("لطفاً متن پیامک را وارد کنید.");
        return;
    }

    const checked = document.querySelectorAll(".sms-recipient-checkbox:checked");
    if (checked.length === 0) {
        alert("لطفاً حداقل یک مقرر دارای شماره تماس را انتخاب کنید.");
        return;
    }

    const recipients = Array.from(checked).map(cb => ({
        id: cb.value,
        name: cb.dataset.name,
        phone: cb.dataset.phone
    }));

    if (confirm(`آیا از ارسال پیامک برای ${recipients.length} نفر اطمینان دارید؟`)) {
        console.log("در حال ارسال پیامک به:", recipients);
        console.log("متن الگو:", text);
        
        // در صورت اتصال به پنل پیامکی مانند کاوه‌نگار یا sms.ir کد وب‌سرویس اینجا فراخوانی می‌شود
        alert(`✅ درخواست ارسال پیامک برای ${recipients.length} نفر با موفقیت ثبت شد.`);
        closeSmsModal();
    }
}

// ==========================================
// ۱۱. موتور خروجی‌های اکسل (اختصاصی برای هر تب)
// ==========================================
function downloadExcel(rows, sheetName, fileName, textColumnsIndices = []) {
    if (typeof XLSX === 'undefined') {
        showAlert('کتابخانه ساخت فایل اکسل بارگیری نشده است.', true);
        return;
    }

    const ws = XLSX.utils.aoa_to_sheet(rows);
    const range = XLSX.utils.decode_range(ws['!ref']);

    for (let R = range.s.r + 1; R <= range.e.r; ++R) {
        textColumnsIndices.forEach(C => {
            const cellRef = XLSX.utils.encode_cell({ r: R, c: C });
            if (ws[cellRef]) {
                ws[cellRef].t = 's';
                ws[cellRef].z = '@';
            }
        });
    }

    if (!ws['!views']) ws['!views'] = [];
    ws['!views'].push({ RTL: true });

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, sheetName);
    XLSX.writeFile(wb, fileName);
}

function exportTypistsExcel() {
    if (!globalTypists.length) {
        return showAlert('هیچ اطلاعاتی برای خروجی موجود نیست.', true);
    }

    const headers = ['ردیف', 'نام', 'نام خانوادگی', 'کد ملی', 'شماره موبایل', 'پروژه جاری', 'تاریخ تحویل', 'وضعیت پروژه', 'نرخ کلمه (ریال)', 'نرخ صفحه (ریال)', 'شماره شبا'];
    const rows = [headers];

    globalTypists.forEach((t, i) => {
        const st = getTypistProjectStatus(t) === 'completed' ? 'تکمیل‌شده' : 'در حال انجام';
        rows.push([
            i + 1,
            t.first_name || '',
            t.last_name || '',
            String(getTypistNationalId(t)),
            String(t.phone || ''),
            t.title || 'بدون پروژه',
            t.delivery_date ? formatJalali(t.delivery_date) : '---',
            st,
            t.rate_per_word !== undefined ? t.rate_per_word : 15,
            t.page_rate !== undefined ? t.page_rate : 0,
            String(t.sheba_number || t.iban || '')
        ]);
    });

    const dateStr = getTodayJalaliString().replace(/\//g, '-');
    downloadExcel(rows, "مقرران فعال", `Typists_Active_${dateStr}.xlsx`, [3, 4, 10]);
}

function exportProjectsExcel() {
    if (!globalTypists.length) {
        return showAlert('هیچ پروژه‌ای برای خروجی موجود نیست.', true);
    }

    const headers = ['ردیف', 'عنوان پروژه / موضوع', 'مقرر مسئول', 'شماره تماس', 'تاریخ تحویل', 'تعداد گزارشات ثبت‌شده', 'مجموع کلمات', 'مجموع صفحات', 'وضعیت پیشرفت'];
    const rows = [headers];

    globalTypists.forEach((t, i) => {
        const fin = calculateTypistFinancials(t);
        const st = getTypistProjectStatus(t) === 'completed' ? 'تکمیل‌شده' : 'در حال انجام';

        rows.push([
            i + 1,
            t.title || 'بدون پروژه',
            getTypistName(t),
            String(t.phone || ''),
            t.delivery_date ? formatJalali(t.delivery_date) : '---',
            fin.records.length,
            fin.totalWords,
            fin.totalPages,
            st
        ]);
    });

    const dateStr = getTodayJalaliString().replace(/\//g, '-');
    downloadExcel(rows, "وضعیت پروژه‌ها", `Projects_Status_${dateStr}.xlsx`, [3]);
}

function exportPayrollExcel() {
    if (!globalTypists.length) {
        return showAlert('هیچ اطلاعات مالی برای خروجی موجود نیست.', true);
    }

    const headers = ['ردیف', 'نام و نام خانوادگی', 'شماره تماس', 'شماره شبا', 'کد ملی', 'مجموع کلمات', 'مجموع صفحات', 'نرخ کلمه', 'نرخ صفحه', 'درآمد ناخالص (ریال)', 'واریزی‌های قبلی (ریال)', 'مانده خالص قابل پرداخت (ریال)'];
    const rows = [headers];

    globalTypists.forEach((t, i) => {
        const fin = calculateTypistFinancials(t);
        rows.push([
            i + 1,
            getTypistName(t),
            String(t.phone || ''),
            String(t.sheba_number || t.iban || ''),
            String(getTypistNationalId(t)),
            fin.totalWords,
            fin.totalPages,
            fin.wordRate,
            fin.pageRate,
            fin.grossAmount,
            fin.totalPaid,
            fin.netPayable
        ]);
    });

    const dateStr = getTodayJalaliString().replace(/\//g, '-');
    downloadExcel(rows, "مالی و تسویه", `Payroll_${dateStr}.xlsx`, [2, 3, 4]);
}

function exportAllRecordsExcel() {
    let list = [...globalReports];

    if (currentRecordFilterTypistId) {
        list = list.filter(r => isRecordBelongsToTypist(r, currentRecordFilterTypistId));
    }

    if (currentRecordFilterTopicTitle) {
        const tt = currentRecordFilterTopicTitle.trim().toLowerCase();
        list = list.filter(r => {
            const typist = globalTypistsAll.find(t => isRecordBelongsToTypist(r, t.id));
            return ((r.title || (typist ? typist.title : '')) || '').trim().toLowerCase() === tt;
        });
    }

    const q = ((document.getElementById('recordsSearchInput')?.value) || '').toLowerCase().trim();
    if (q) {
        list = list.filter(r => {
            const typist = globalTypistsAll.find(t => isRecordBelongsToTypist(r, t.id));
            const name = (typist ? getTypistName(typist) : '').toLowerCase();
            const title = ((r.title || (typist ? typist.title : '')) || '').toLowerCase();
            return name.includes(q) || title.includes(q);
        });
    }

    if (!list.length) {
        return showAlert('هیچ گزارشی برای خروجی اکسل یافت نشد.', true);
    }

    const headers = ['ردیف', 'تاریخ ثبت (شمسی)', 'نام مقرر', 'کد ملی', 'موضوع پروژه', 'تعداد کلمات', 'تعداد صفحات'];
    const rows = [headers];

    list.forEach((r, i) => {
        const typist = globalTypistsAll.find(t => isRecordBelongsToTypist(r, t.id));
        rows.push([
            i + 1,
            formatJalali(getRecordDate(r)),
            typist ? getTypistName(typist) : 'مقرر حذف‌شده',
            typist ? String(getTypistNationalId(typist)) : '---',
            r.title || (typist ? typist.title : 'کارکرد عادی'),
            getRecordWordsCount(r),
            getRecordPageCount(r)
        ]);
    });

    const dateStr = getTodayJalaliString().replace(/\//g, '-');
    downloadExcel(rows, "ریز گزارشات", `Work_Records_${dateStr}.xlsx`, [3]);
}

function exportAggregatedExcel() {
    if (!globalTypists.length) {
        return showAlert('هیچ داده‌ای برای خروجی موجود نیست.', true);
    }

    const headers = ['ردیف', 'نام و نام خانوادگی', 'شماره تماس', 'تعداد گزارش‌های ارسالی', 'مجموع کل کلمات', 'مجموع کل صفحات', 'میانگین کلمه در هر ارسال', 'تاریخ آخرین فعالیت'];
    const rows = [headers];

    globalTypists.forEach((t, i) => {
        const myRecords = globalReports.filter(r => isRecordBelongsToTypist(r, t.id));
        const totalWords = myRecords.reduce((sum, r) => sum + getRecordWordsCount(r), 0);
        const totalPages = myRecords.reduce((sum, r) => sum + getRecordPageCount(r), 0);
        const avg = myRecords.length > 0 ? Math.round(totalWords / myRecords.length) : 0;
        const last = myRecords.length > 0 ? formatJalali(getRecordDate(myRecords[0])) : '---';

        rows.push([
            i + 1,
            getTypistName(t),
            String(t.phone || ''),
            myRecords.length,
            totalWords,
            totalPages,
            avg,
            last
        ]);
    });

    const dateStr = getTodayJalaliString().replace(/\//g, '-');
    downloadExcel(rows, "تجمیعی مقررین", `Aggregated_Typists_${dateStr}.xlsx`, [2]);
}

function exportTopicsExcel() {
    const topics = getGroupedTopicReports();
    if (!topics.length) {
        return showAlert('هیچ موضوعی برای خروجی موجود نیست.', true);
    }

    const headers = ['ردیف', 'عنوان موضوع / پروژه', 'مقررین مشارکت‌کننده', 'تعداد کل گزارش‌ها', 'مجموع کلمات ثبت‌شده', 'مجموع صفحات', 'وضعیت کلی', 'تاریخ آخرین فعالیت'];
    const rows = [headers];

    topics.forEach((top, i) => {
        rows.push([
            i + 1,
            top.title,
            Array.from(top.typists).join('، '),
            top.reportCount,
            top.totalWords,
            top.totalPages,
            getTopicStatus(top.title) === 'completed' ? 'تمام‌شده' : 'در حال انجام',
            formatJalali(top.latestDate)
        ]);
    });

    const dateStr = getTodayJalaliString().replace(/\//g, '-');
    downloadExcel(rows, "تجمیعی موضوعات", `Topics_${dateStr}.xlsx`, []);
}

function exportArchiveExcel() {
    if (!globalArchivedTypists.length) {
        return showAlert('بایگانی در حال حاضر خالی است.', true);
    }

    const headers = ['ردیف', 'نام و نام خانوادگی', 'شماره تماس', 'کد ملی', 'آخرین موضوع پروژه', 'مجموع کل کلمات', 'مجموع صفحات', 'کل کارکرد مالی (ریال)', 'واریز شده (ریال)', 'مانده بدهی (ریال)'];
    const rows = [headers];

    globalArchivedTypists.forEach((t, i) => {
        const fin = calculateTypistFinancials(t);
        rows.push([
            i + 1,
            getTypistName(t),
            String(t.phone || ''),
            String(getTypistNationalId(t)),
            t.title || '---',
            fin.totalWords,
            fin.totalPages,
            fin.grossAmount,
            fin.totalPaid,
            fin.netPayable
        ]);
    });

    const dateStr = getTodayJalaliString().replace(/\//g, '-');
    downloadExcel(rows, "بایگانی مقررین", `Archive_${dateStr}.xlsx`, [2, 3]);
}

function exportBankCSV() {
    const headers = ['ردیف', 'نام', 'نام خانوادگی', 'شماره ملی', 'شماره تماس', 'شماره شبا', 'مبلغ قابل واریز (ریال)'];
    const rows = [headers];
    let rowIndex = 1;

    globalTypists.forEach(t => {
        const fin = calculateTypistFinancials(t);
        if (fin.netPayable > 0) {
            const nameStr = getTypistName(t);
            rows.push([
                rowIndex++,
                t.first_name || nameStr.split(' ')[0] || '',
                t.last_name || nameStr.split(' ').slice(1).join(' ') || '',
                String(getTypistNationalId(t)),
                String(t.phone || ''),
                String(t.sheba_number || t.iban || ''),
                fin.netPayable
            ]);
        }
    });

    if (rows.length <= 1) {
        return showAlert('تمامی مقررین در حال حاضر تسویه هستند و مانده‌ای وجود ندارد.', true);
    }

    const dateStr = getTodayJalaliString().replace(/\//g, '-');
    downloadExcel(rows, "لیست تسویه بانک", `Bank_Payments_${dateStr}.xlsx`, [3, 4, 5]);
}

async function downloadBackupJSON() {
    try {
        const data = {
            export_date: new Date().toISOString(),
            typists: globalTypistsAll,
            work_records: globalReports,
            payments: globalPayments
        };

        const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `Database_Backup_${getTodayJalaliString().replace(/\//g, '-')}.json`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);

        showAlert('فایل پشتیبان کامل دیتابیس با موفقیت دانلود گردید.');
    } catch (err) {
        showAlert('خطا در دریافت فایل پشتیبان.', true);
    }
}
