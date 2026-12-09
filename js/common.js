/**
 * ====================================================================
 * Spare Parts QCM - Common Module (js/common.js)
 * ====================================================================
 * Core configuration, authentication, multi-language dictionary,
 * notifications, navigation, system settings, and data synchronization.
 */

const API_URL = 'https://script.google.com/macros/s/AKfycby4-NV1kd0YHLMvvFRG_ByGfYMg80KCM8n9fS4pn6JMrGa7hKG2oOR3H1brsQDtrcs1/exec';
const FIREBASE_DB_URL = 'https://pricelist-qcm-default-rtdb.asia-southeast1.firebasedatabase.app/.json';
const LS_CACHE_KEY = 'spareparts_qcm_cache_v2';

// ป้องกันปัญหาแคชค้างจากโปรเจกต์อื่น (เช่น LDT) บน origin/localhost เดียวกัน
try {
    localStorage.removeItem('spareparts_cache_v1');
    localStorage.removeItem('spareparts_qcm_cache_v1');
} catch (_) {}


function ensureArray(val) {
    if (!val) return [];
    if (Array.isArray(val)) return val;
    if (typeof val === 'object') {
        if (val.email || val.transaction_id || (val.id && val.name)) {
            return [val];
        }
        return Object.keys(val)
            .sort((a, b) => Number(a) - Number(b))
            .map(k => val[k]);
    }
    return [];
}

async function sha256(message) {
    const msgBuffer = new TextEncoder().encode(message);
    const hashBuffer = await crypto.subtle.digest('SHA-256', msgBuffer);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

function getFormattedDateTimeString() {
    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
}

// ==========================================
// Image Processing, Optimization & Error Fallback
// ==========================================
const NO_IMAGE_SVG = "data:image/svg+xml;charset=utf-8,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 400 300' width='400' height='300'%3E%3Crect width='400' height='300' fill='%23f8fafc'/%3E%3Cg fill='%23cbd5e1'%3E%3Ccircle cx='160' cy='115' r='20'/%3E%3Cpath d='M80 210h240l-75-90-55 65-35-40-75 65z'/%3E%3C/g%3E%3Ctext x='50%25' y='245' text-anchor='middle' font-family='sans-serif, system-ui' font-size='15' font-weight='600' fill='%2394a3b8'%3E%E0%B9%84%E0%B8%A1%E0%B9%88%E0%B8%A1%E0%B8%B5%E0%B8%A3%E0%B8%B9%E0%B8%9B%E0%B8%A0%E0%B8%B2%E0%B8%9E%3C/text%3E%3C/svg%3E";

function extractGoogleDriveFileId(url) {
    if (!url || typeof url !== 'string') return null;
    const str = url.trim();
    // 1. lh3.googleusercontent.com/d/{id} (อาจมี =s... ต่อท้าย)
    const m1 = str.match(/lh3\.googleusercontent\.com\/d\/([a-zA-Z0-9_-]+)/);
    if (m1) return m1[1];
    // 2. drive.google.com/file/d/{id}
    const m2 = str.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/);
    if (m2) return m2[1];
    // 3. drive.google.com/... id={id}
    const m3 = str.match(/[?&]id=([a-zA-Z0-9_-]+)/);
    if (m3 && (str.includes('drive.google.com') || str.includes('googleusercontent.com'))) {
        return m3[1];
    }
    return null;
}

function formatImageUrl(url, size = 400) {
    if (!url || typeof url !== 'string' || !url.trim()) {
        return NO_IMAGE_SVG;
    }
    const trimmed = url.trim();
    if (trimmed.startsWith('data:image/')) {
        return trimmed;
    }
    const fileId = extractGoogleDriveFileId(trimmed);
    if (fileId) {
        return `https://lh3.googleusercontent.com/d/${fileId}=s${size}`;
    }
    return trimmed;
}

function handleImgError(img, originalUrl) {
    if (!img) return;
    const rawUrl = originalUrl || img.dataset.origSrc || img.getAttribute('src') || '';
    const fileId = extractGoogleDriveFileId(rawUrl);
    let retries = parseInt(img.dataset.retries || '0', 10);
    
    img.dataset.origSrc = rawUrl;
    img.dataset.retries = String(retries + 1);

    if (fileId && retries < 3) {
        setTimeout(() => {
            if (retries === 0) {
                // ทางเลือกที่ 1: Google Drive Thumbnail API
                img.src = `https://drive.google.com/thumbnail?id=${fileId}&sz=w400`;
            } else if (retries === 1) {
                // ทางเลือกที่ 2: lh3 แบบ Cache-Buster ป้องกันแคชค้าง
                img.src = `https://lh3.googleusercontent.com/d/${fileId}?cb=${Date.now()}`;
            } else if (retries === 2) {
                // ทางเลือกที่ 3: Google Drive UC Export View
                img.src = `https://drive.google.com/uc?export=view&id=${fileId}`;
            }
        }, retries * 500 + 350);
        return;
    }

    // กรณีโหลดซ้ำไม่สำเร็จ หรือไม่มีไฟล์ในไดรฟ์
    img.onerror = null; // ป้องกัน infinite loop
    img.src = NO_IMAGE_SVG;
    img.classList.add('img-load-fallback');
    img.setAttribute('title', 'คลิกเพื่อลองโหลดภาพใหม่');
    img.style.cursor = 'pointer';
    img.onclick = function(e) {
        e.stopPropagation();
        retryLoadImage(img, rawUrl);
    };
}

function retryLoadImage(img, url) {
    if (!img) return;
    const targetUrl = url || img.dataset.origSrc || '';
    if (!targetUrl) return;
    img.dataset.retries = '0';
    img.onerror = function() { handleImgError(img, targetUrl); };
    const sep = targetUrl.includes('?') ? '&' : '?';
    img.src = formatImageUrl(targetUrl, 400) + sep + 't=' + Date.now();
}

let currentLastUpdated = 0;
let isSyncingFromGoogleSheets = false;
let isManualBackingUp = false;
let isReloadingFullData = false;
let pendingReloadTimestamp = null;
let syncRealtimeDebounceTimer = null;
let lastRealtimeNotificationTs = 0;
let updateViewsDebounceTimer = null;

let _invalidateCacheTimer = null;
window.isBulkErpSyncing = false;

function findKhaoYoiBranchEntry(product) {
    if (!product || !Array.isArray(product.branch_stocks) || product.branch_stocks.length === 0) return null;
    return product.branch_stocks.find(b => {
        const label = String((b && (b.name || b.shortName)) || '').trim();
        return label.includes('เขาย้อย') || label.includes('เพชรบุรี');
    }) || null;
}
window.findKhaoYoiBranchEntry = findKhaoYoiBranchEntry;

function getKhaoYoiStockQty(product) {
    if (!product) return 0;
    const ky = findKhaoYoiBranchEntry(product);
    if (ky) {
        return Math.round((parseFloat(ky.onHand) || 0) * 1000) / 1000;
    }
    return Math.round((parseFloat(product.stock_qty) || 0) * 1000) / 1000;
}
window.getKhaoYoiStockQty = getKhaoYoiStockQty;

function applyKhaoYoiStockDelta(product, delta) {
    if (!product) return 0;
    const d = parseFloat(delta) || 0;
    const ky = findKhaoYoiBranchEntry(product);
    if (ky) {
        const nextOnHand = Math.round(((parseFloat(ky.onHand) || 0) + d) * 1000) / 1000;
        ky.onHand = nextOnHand;
        ky.available = Math.round((nextOnHand - (parseFloat(ky.reserved) || 0)) * 1000) / 1000;
        product.stock_qty = nextOnHand;
        return nextOnHand;
    }
    const nextStock = Math.round(((parseFloat(product.stock_qty) || 0) + d) * 1000) / 1000;
    product.stock_qty = nextStock;
    return nextStock;
}
window.applyKhaoYoiStockDelta = applyKhaoYoiStockDelta;

function scheduleUpdateViews() {
    if (window.isBulkErpSyncing) return;
    if (updateViewsDebounceTimer) clearTimeout(updateViewsDebounceTimer);
    updateViewsDebounceTimer = setTimeout(() => {
        updateAllViews();
    }, 150);
}

function invalidateLocalCacheNow() {
    if (_invalidateCacheTimer) {
        clearTimeout(_invalidateCacheTimer);
        _invalidateCacheTimer = null;
    }
    try {
        localStorage.setItem(LS_CACHE_KEY, JSON.stringify({ data: db, lastUpdated: currentLastUpdated, ts: Date.now() }));
    } catch(e) {}
}
window.invalidateLocalCacheNow = invalidateLocalCacheNow;

function invalidateLocalCache() {
    if (window.isBulkErpSyncing) return;
    if (_invalidateCacheTimer) clearTimeout(_invalidateCacheTimer);
    _invalidateCacheTimer = setTimeout(() => {
        _invalidateCacheTimer = null;
        try {
            localStorage.setItem(LS_CACHE_KEY, JSON.stringify({ data: db, lastUpdated: currentLastUpdated, ts: Date.now() }));
        } catch(e) {}
    }, 350);
}
        
        let db = { products: [], machines: [], mappings: [] };
        let isShowCostInCatalog = false;
        let isShowPriceBForGuest = false;
        let isShowPriceCForGuest = false;
        let selectedMappingProducts = new Set();
        let currentSelectedMachineForMapping = '';
        let isMobileCartOpen = false;

        let catalogCategories = [];
        let catalogMachines = [];
        let currentCatalogMode = 'products'; // 'products' หรือ 'machines'

        let currentCatalogPage = 1;
        let currentMapProductPage = 1;
        const MAP_PRODUCT_LIMIT = 50;

let transactions = [];
        // ===== Auth System =====
        let isLoggedIn = false;
        let currentUser = null; // { fullName, department, phone, email, role }
        
        const ROLE_PERMISSIONS = {
            'user': ['view-catalog', 'view-manual'],
            'Technician': ['view-catalog', 'view-manual', 'view-pos', 'view-transactions'],
            'Manager': ['view-catalog', 'view-pos', 'view-transactions', 'view-add-product', 'view-edit-products', 'view-restock', 'view-report', 'view-restock-history', 'view-settings', 'view-manage-manuals', 'view-manual', 'view-user-management'],
            'ADMIN': ['view-catalog', 'view-pos', 'view-transactions', 'view-add-product', 'view-machines', 'view-mapping', 'view-edit-products', 'view-edit-mapping', 'view-restock', 'view-report', 'view-restock-history', 'view-settings', 'view-manage-manuals', 'view-manual', 'view-user-management']
        };

        function hasApprovalPermission(user) {
            if (!user) return false;
            // ตรวจสอบสิทธิ์อนุมัติเอกสาร (canApprove) โดยตรง
            if (user.canApprove === true || String(user.canApprove).toLowerCase() === 'true' || user.canApprove === 1 || user.canApprove === '1') {
                return true;
            }
            if (user.canApprove === false || String(user.canApprove).toLowerCase() === 'false' || user.canApprove === 0 || user.canApprove === '0') {
                return false;
            }
            // กรณีเป็น Admin ที่ไม่ได้ระบุค่า canApprove (Legacy) ให้ถือว่ามีสิทธิ์
            if (user.role === 'ADMIN' && (user.canApprove === undefined || user.canApprove === null)) {
                return true;
            }
            return false;
        }

        function hasAccess(viewId) {
            if (!isLoggedIn || !currentUser) return false;
            if (currentUser.role === 'ADMIN') return true;
            if (viewId === 'view-approval') {
                return hasApprovalPermission(currentUser);
            }
            if (viewId === 'view-user-management') {
                return currentUser.role === 'ADMIN' || currentUser.role === 'Manager';
            }
            if (viewId === 'view-manage-manuals') {
                return currentUser.role === 'ADMIN' || currentUser.role === 'Manager' || (Array.isArray(currentUser.allowedViews) && currentUser.allowedViews.includes('view-manage-manuals'));
            }
            if (['view-mapping', 'view-edit-products', 'view-edit-mapping', 'view-machines', 'view-add-product'].includes(viewId)) {
                return currentUser.role === 'ADMIN' || (currentUser.role === 'Manager' && viewId !== 'view-mapping' && viewId !== 'view-edit-mapping' && viewId !== 'view-machines');
            }
            if (viewId === 'view-restock-history') {
                return hasAccess('view-restock') || currentUser.role === 'ADMIN' || currentUser.role === 'Manager';
            }

            // ตรวจสอบสิทธิ์เฉพาะรายบุคคล (Custom allowedViews)
            if (Array.isArray(currentUser.allowedViews) && currentUser.allowedViews.length > 0) {
                return currentUser.allowedViews.includes(viewId);
            }
            const allowedViews = ROLE_PERMISSIONS[currentUser.role] || ['view-catalog', 'view-manual'];
            return allowedViews.includes(viewId);
        }

        document.addEventListener('DOMContentLoaded', () => { 
            const savedUser = sessionStorage.getItem('currentUser');
            if (savedUser) {
                try {
                    currentUser = JSON.parse(savedUser);
                    if (!currentUser.allowedViews) {
                        currentUser.allowedViews = (currentUser.role === 'ADMIN') ? ROLE_PERMISSIONS['ADMIN'] : (ROLE_PERMISSIONS[currentUser.role] || ['view-catalog', 'view-manual']);
                    }
                    isLoggedIn = true;
                } catch (e) {
                    currentUser = null;
                    isLoggedIn = false;
                }
            }

            if (!isLoggedIn) {
                document.querySelectorAll('.view-section').forEach(el => el.classList.add('hidden'));
                const guestWall = document.getElementById('view-guest-wall');
                if (guestWall) guestWall.classList.remove('hidden');
            } else {
                const targetView = (currentUser.allowedViews && currentUser.allowedViews.includes('view-catalog')) 
                    ? 'view-catalog' 
                    : (currentUser.allowedViews && currentUser.allowedViews[0] ? currentUser.allowedViews[0] : 'view-catalog');
                switchView(targetView);
            }

            fetchData(false); 
            updateAuthUI(); 
            refreshPendingUsersBadge();

            if (isLoggedIn && currentUser && currentUser.mustChangePassword) {
                setTimeout(() => {
                    promptForceChangePassword();
                }, 250);
            }
        });

        document.addEventListener('click', function(event) {
            const inputCat = document.getElementById('input_filterCategory');
            if (inputCat) {
                const catContainer = inputCat.parentElement.parentElement;
                if (!catContainer.contains(event.target)) {
                    document.getElementById('dropdown_filterCategory').classList.add('hidden');
                    const hiddenCat = document.getElementById('filterCategory');
                    if(hiddenCat.value === 'all') inputCat.value = '';
                    else if(catalogCategories.includes(hiddenCat.value)) inputCat.value = hiddenCat.value;
                }
            }
            
            const inputMach = document.getElementById('input_filterMachine');
            if (inputMach) {
                const machContainer = inputMach.parentElement.parentElement;
                if (!machContainer.contains(event.target)) {
                    document.getElementById('dropdown_filterMachine').classList.add('hidden');
                    const hiddenMach = document.getElementById('filterMachine');
                    if(hiddenMach.value === 'all') inputMach.value = '';
                    else {
                        const m = catalogMachines.find(x => x.id === hiddenMach.value);
                        if(m) inputMach.value = m.id + ' : ' + m.name;
                    }
                }
            }
            
            const inputPosCat = document.getElementById('input_posCategoryFilter');
            if (inputPosCat) {
                const posCatContainer = inputPosCat.parentElement.parentElement;
                if (!posCatContainer.contains(event.target)) {
                    document.getElementById('dropdown_posCategoryFilter').classList.add('hidden');
                    const hiddenPosCat = document.getElementById('posCategoryFilter');
                    if (hiddenPosCat.value === 'all') inputPosCat.value = '';
                    else inputPosCat.value = hiddenPosCat.value;
                }
            }
            
            const inputPosMach = document.getElementById('input_posMachineFilter');
            if (inputPosMach) {
                const posMachContainer = inputPosMach.parentElement.parentElement;
                if (!posMachContainer.contains(event.target)) {
                    document.getElementById('dropdown_posMachineFilter').classList.add('hidden');
                    const hiddenPosMach = document.getElementById('posMachineFilter');
                    if (hiddenPosMach.value === 'all') inputPosMach.value = '';
                    else {
                        const m = db.machines.find(x => String(x.id) === hiddenPosMach.value);
                        if (m) inputPosMach.value = m.name;
                    }
                }
            }
            
            const mapMachContainer = document.getElementById('map_machine_search');
            if (mapMachContainer && !mapMachContainer.parentElement.contains(event.target)) hideMachineSuggestions();
            
            const restockProductInput = document.getElementById('restock_product_input');
            if (restockProductInput) {
                const restockContainer = restockProductInput.parentElement.parentElement;
                if (!restockContainer.contains(event.target)) {
                    document.getElementById('dropdown_restock_product').classList.add('hidden');
                }
            }

            const reportCatContainer = document.getElementById('report_filter_cat_input');
            if (reportCatContainer && !reportCatContainer.parentElement.contains(event.target)) {
                document.getElementById('report_filter_cat_dropdown').classList.add('hidden');
            }
            const reportMachContainer = document.getElementById('report_filter_mach_input');
            if (reportMachContainer && !reportMachContainer.parentElement.contains(event.target)) {
                document.getElementById('report_filter_mach_dropdown').classList.add('hidden');
            }
            const reportReqContainer = document.getElementById('report_filter_req_input');
            if (reportReqContainer && !reportReqContainer.parentElement.contains(event.target)) {
                document.getElementById('report_filter_req_dropdown').classList.add('hidden');
            }
            const reportDocContainer = document.getElementById('report_filter_doc_input');
            if (reportDocContainer && !reportDocContainer.parentElement.contains(event.target)) {
                document.getElementById('report_filter_doc_dropdown').classList.add('hidden');
            }
        });

        function escapeHTML(str) {
            if (str === null || str === undefined) return '';
            return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
        }

        function escapeForJS(str) {
            if (str === null || str === undefined) return '';
            return String(str).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        }

        function fNumber(val, fallbackCalc) {
            let num = parseFloat(val);
            // แก้บัค 3: เช็คเฉพาะ NaN หรือ null/undefined ไม่รวม 0 เพื่อให้ราคา 0 บาทแสดงได้ถูกต้อง
            if (isNaN(num) || val === '' || val === null || val === undefined) {
                num = parseFloat(fallbackCalc);
            }
            if (isNaN(num)) num = 0; 
            return num.toLocaleString('th-TH', {minimumFractionDigits: 2, maximumFractionDigits: 2});
        }

        // fNumberM: เหมือน fNumber แต่ treat ราคา 0 เป็น "ยังไม่ได้กำหนด" → fallback คำนวณจาก cost
        // ใช้กับหมวดหมู่เครื่องจักร เพื่อให้พฤติกรรมเหมือนหมวดหมู่อะไหล่
        function fNumberM(val, fallbackCalc) {
            let num = parseFloat(val);
            if (isNaN(num) || val === '' || val === null || val === undefined || num === 0) {
                num = parseFloat(fallbackCalc);
            }
            if (isNaN(num)) num = 0;
            return num.toLocaleString('th-TH', {minimumFractionDigits: 2, maximumFractionDigits: 2});
        }

        function autoCalcMachinePrices(prefix) {
            const cost = parseFloat(document.getElementById(`${prefix}_cost`).value) || 0;
            if (cost > 0) {
                document.getElementById(`${prefix}_price_a`).value = (cost * 2.1).toFixed(2);
                document.getElementById(`${prefix}_price_b`).value = (cost * 1.7).toFixed(2);
                document.getElementById(`${prefix}_price_c`).value = (cost * 1.3).toFixed(2);
            } else {
                document.getElementById(`${prefix}_price_a`).value = '';
                document.getElementById(`${prefix}_price_b`).value = '';
                document.getElementById(`${prefix}_price_c`).value = '';
            }
        }

        function autoCalcSparePartPrices(prefix) {
            const cost = parseFloat(document.getElementById(`${prefix}_cost`).value) || 0;
            if (cost > 0) {
                document.getElementById(`${prefix}_price_a`).value = (cost * 2.1).toFixed(2);
                document.getElementById(`${prefix}_price_b`).value = (cost * 1.7).toFixed(2);
                document.getElementById(`${prefix}_price_c`).value = (cost * 1.3).toFixed(2);
            } else {
                document.getElementById(`${prefix}_price_a`).value = '';
                document.getElementById(`${prefix}_price_b`).value = '';
                document.getElementById(`${prefix}_price_c`).value = '';
            }
        }

        function toggleSidebar() {
            if (!isLoggedIn) return;
            const sidebar = document.getElementById('sidebar');
            const backdrop = document.getElementById('sidebarBackdrop');
            if (sidebar.classList.contains('-translate-x-full')) {
                sidebar.classList.remove('-translate-x-full');
                backdrop.classList.remove('hidden');
                document.body.style.overflow = 'hidden'; 
            } else {
                sidebar.classList.add('-translate-x-full');
                backdrop.classList.add('hidden');
                document.body.style.overflow = '';
            }
        }

        function switchView(viewId, element = null) {
            if (!isLoggedIn) {
                showLoginDialog(() => switchView(viewId, element));
                return;
            }
            if (!hasAccess(viewId)) {
                showToast("คุณไม่มีสิทธิ์เข้าถึงส่วนงานนี้", "error");
                return;
            }
            document.querySelectorAll('.view-section').forEach(el => el.classList.add('hidden'));
            const targetEl = document.getElementById(viewId);
            if (targetEl) targetEl.classList.remove('hidden');

            if (viewId === 'view-restock') {
                initRestockView();
            }
            if (viewId === 'view-approval') {
                initApprovalView();
            }
            if (viewId === 'view-mapping') {
                if (typeof initMappingView === 'function') initMappingView();
            }
            if (viewId === 'view-edit-mapping') {
                if (typeof initEditMappingView === 'function') initEditMappingView();
            }
            if (viewId === 'view-manual') {
                initManualView();
            }
            if (viewId === 'view-manage-manuals') {
                initManageManualsView();
            }
            if (viewId === 'view-user-management') {
                fetchAndRenderUsersList();
            }

            if (element) {
                document.querySelectorAll('.menu-item').forEach(el => {
                    el.classList.remove('bg-blue-600', 'text-white', 'shadow-md', 'shadow-blue-900/20');
                    el.classList.add('text-gray-300');
                });
                element.classList.remove('text-gray-300');
                element.classList.add('bg-blue-600', 'text-white', 'shadow-md', 'shadow-blue-900/20');
            } else {
                const subSettingsViews = ['view-mapping', 'view-edit-products', 'view-edit-mapping', 'view-manage-manuals', 'view-user-management'];
                if (subSettingsViews.includes(viewId)) {
                    const settingsLink = document.querySelector('[data-view="view-settings"] a');
                    if (settingsLink) {
                        document.querySelectorAll('.menu-item').forEach(el => {
                            el.classList.remove('bg-blue-600', 'text-white', 'shadow-md', 'shadow-blue-900/20');
                            el.classList.add('text-gray-300');
                        });
                        settingsLink.classList.remove('text-gray-300');
                        settingsLink.classList.add('bg-blue-600', 'text-white', 'shadow-md', 'shadow-blue-900/20');
                    }
                }
            }
            if (window.innerWidth < 768) {
                const sidebar = document.getElementById('sidebar');
                if (!sidebar.classList.contains('-translate-x-full')) toggleSidebar();
            }
        }

        function showRegisterDialog() {
            Swal.fire({
                title: '<i class="fa-solid fa-user-plus text-blue-500 mr-2"></i>สมัครสมาชิกใหม่',
                html: `
                    <div class="space-y-3 text-left mt-1 text-xs">
                        <div>
                            <label class="block font-semibold text-gray-600 mb-1">ชื่อ-สกุล <span class="text-red-500">*</span></label>
                            <input type="text" id="reg-fullname" class="swal2-input !mx-0 !w-full !text-xs !h-9" placeholder="เช่น นายสมชาย ใจดี">
                        </div>
                        <div>
                            <label class="block font-semibold text-gray-600 mb-1">แผนก/ฝ่ายงาน <span class="text-red-500">*</span></label>
                            <input type="text" id="reg-department" class="swal2-input !mx-0 !w-full !text-xs !h-9" placeholder="เช่น ซ่อมบำรุง (Maintenance)">
                        </div>
                        <div class="grid grid-cols-2 gap-2.5">
                            <div>
                                <label class="block font-semibold text-gray-600 mb-1">เบอร์โทรศัพท์ <span class="text-red-500">*</span></label>
                                <input type="text" id="reg-phone" class="swal2-input !mx-0 !w-full !text-xs !h-9" placeholder="เช่น 0891234567">
                            </div>
                            <div>
                                <label class="block font-semibold text-gray-600 mb-1">อีเมล <span class="text-red-500">*</span></label>
                                <input type="email" id="reg-email" class="swal2-input !mx-0 !w-full !text-xs !h-9" placeholder="เช่น somchai@gmail.com">
                            </div>
                        </div>
                        <div class="grid grid-cols-2 gap-2.5">
                            <div>
                                <label class="block font-semibold text-gray-600 mb-1">รหัสผ่าน <span class="text-red-500">*</span></label>
                                <input type="password" id="reg-password" class="swal2-input !mx-0 !w-full !text-xs !h-9" placeholder="รหัสผ่าน 6 ตัวขึ้นไป">
                            </div>
                            <div>
                                <label class="block font-semibold text-gray-600 mb-1">ยืนยันรหัสผ่าน <span class="text-red-500">*</span></label>
                                <input type="password" id="reg-confirm-password" class="swal2-input !mx-0 !w-full !text-xs !h-9" placeholder="พิมพ์อีกครั้ง">
                            </div>
                        </div>
                        <div>
                            <label class="block font-semibold text-gray-600 mb-1">ประเภทบุคคล (Personnel Type) <span class="text-red-500">*</span></label>
                            <select id="reg-usertype" class="w-full px-3 py-2 border border-gray-300 rounded-xl text-xs text-gray-800 bg-white cursor-pointer shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500/50 focus:border-blue-500">
                                <option value="" disabled selected>-- เลือกประเภทบุคคล --</option>
                                <option value="insource">Insource (บุคลากรภายใน)</option>
                                <option value="outsource">Outsource (บุคลากรภายนอก)</option>
                            </select>
                        </div>
                        <div class="bg-amber-50 border border-amber-200 rounded-xl p-2.5 text-[11px] text-amber-800 flex items-start gap-2">
                            <i class="fa-solid fa-shield-halved text-amber-500 mt-0.5 flex-shrink-0"></i>
                            <span>หลังสมัครสมาชิก บัญชีของคุณจะต้อง<b>รอการอนุมัติจากผู้ดูแลระบบ (ADMIN)</b> ก่อนจึงจะสามารถเข้าสู่ระบบใช้งานได้</span>
                        </div>
                    </div>
                `,
                confirmButtonText: 'สมัครสมาชิก',
                confirmButtonColor: '#10b981',
                showCancelButton: true,
                cancelButtonText: 'ย้อนกลับไปล็อกอิน',
                cancelButtonColor: '#6b7280',
                reverseButtons: true,
                customClass: {
                    popup: 'rounded-2xl',
                    confirmButton: 'rounded-xl font-semibold !text-xs',
                    cancelButton: 'rounded-xl font-semibold !text-xs',
                },
                preConfirm: () => {
                    const fullName = document.getElementById('reg-fullname').value.trim();
                    const department = document.getElementById('reg-department').value.trim();
                    const phone = document.getElementById('reg-phone').value.trim();
                    const email = document.getElementById('reg-email').value.trim();
                    const password = document.getElementById('reg-password').value;
                    const confirmPassword = document.getElementById('reg-confirm-password').value;
                    const userType = document.getElementById('reg-usertype').value;
                    
                    if (!fullName || !department || !phone || !email || !password || !confirmPassword || !userType) {
                        Swal.showValidationMessage('กรุณากรอกข้อมูลและเลือกประเภทบุคคลให้ครบถ้วนทุกช่อง');
                        return false;
                    }
                    if (password.length < 6) {
                        Swal.showValidationMessage('รหัสผ่านต้องมีความยาวอย่างน้อย 6 ตัวอักษร');
                        return false;
                    }
                    if (password !== confirmPassword) {
                        Swal.showValidationMessage('รหัสผ่านและการยืนยันรหัสผ่านไม่ตรงกัน');
                        return false;
                    }
                    
                    return {
                        fullName: fullName,
                        department: department,
                        phone: phone,
                        email: email,
                        password: password,
                        userType: userType
                    };
                }
            }).then((result) => {
                if (result.isConfirmed) {
                    showLoading('กำลังลงทะเบียนบัญชีผู้ใช้...');
                    fetch(API_URL, {
                        method: 'POST',
                        body: JSON.stringify({
                            action: 'registerUser',
                            payload: result.value
                        })
                    }).then(res => res.json())
                    .then(resData => {
                        hideLoading();
                        if (resData.status === 'success') {
                            Swal.fire({
                                icon: 'info',
                                title: 'ส่งคำขอสมัครสมาชิกสำเร็จ!',
                                html: `
                                    <div class="text-xs text-slate-600 space-y-2">
                                        <p class="font-bold text-amber-700 bg-amber-50 border border-amber-200 rounded-xl p-3">
                                            <i class="fa-solid fa-user-clock mr-1"></i> บัญชีของคุณอยู่ในสถานะ "รอการอนุมัติ"
                                        </p>
                                        <p>กรุณารอผู้ดูแลระบบ (ADMIN) ตรวจสอบและอนุมัติบัญชีของคุณก่อน จึงจะสามารถเข้าสู่ระบบด้วยอีเมลหรือเบอร์โทรศัพท์ได้</p>
                                    </div>
                                `,
                                confirmButtonText: 'รับทราบ',
                                confirmButtonColor: '#2563eb',
                                customClass: { popup: 'rounded-2xl' }
                            });
                        } else {
                            Swal.fire({
                                icon: 'error',
                                title: 'ลงทะเบียนล้มเหลว',
                                text: resData.message || 'ข้อมูลไม่ถูกต้อง',
                                confirmButtonText: 'ลองใหม่'
                            }).then(() => {
                                showRegisterDialog();
                            });
                        }
                    }).catch(err => {
                        hideLoading();
                        console.error(err);
                        showToast('เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์', 'error');
                    });
                } else if (result.dismiss === Swal.DismissReason.cancel) {
                    showLoginDialog();
                }
            });
        }

        function showLoginDialog(onSuccess = null) {
            Swal.fire({
                title: '<i class="fa-solid fa-lock text-blue-500 mr-2"></i>เข้าสู่ระบบ',
                html: `
                    <div class="space-y-3 text-left mt-1 text-xs">
                        <div>
                            <label class="block font-semibold text-gray-600 mb-1.5">อีเมล หรือ เบอร์โทรศัพท์</label>
                            <input type="text" id="swal-username"
                                class="swal2-input !mx-0 !w-full !text-xs !h-9"
                                placeholder="ระบุอีเมลหรือเบอร์โทรศัพท์"
                                autocomplete="username">
                        </div>
                        <div>
                            <label class="block font-semibold text-gray-600 mb-1.5">รหัสผ่าน (Password)</label>
                            <input type="password" id="swal-password"
                                class="swal2-input !mx-0 !w-full !text-xs !h-9"
                                placeholder="••••••••"
                                autocomplete="current-password">
                        </div>
                        <div class="text-center pt-2">
                            <a href="#" onclick="event.preventDefault(); Swal.close(); showRegisterDialog();" class="text-xs text-blue-600 hover:text-blue-500 font-bold hover:underline">
                                <i class="fa-solid fa-user-plus mr-1"></i> ยังไม่มีบัญชี? สมัครสมาชิกใหม่
                            </a>
                        </div>
                    </div>
                `,
                confirmButtonText: '<i class="fa-solid fa-right-to-bracket mr-2"></i>เข้าสู่ระบบ',
                confirmButtonColor: '#2563eb',
                showCancelButton: true,
                cancelButtonText: 'ยกเลิก',
                cancelButtonColor: '#6b7280',
                reverseButtons: true,
                focusConfirm: false,
                customClass: {
                    popup: 'rounded-2xl',
                    confirmButton: 'rounded-xl font-semibold !text-xs',
                    cancelButton: 'rounded-xl font-semibold !text-xs',
                },
                didOpen: () => {
                    document.getElementById('swal-password').addEventListener('keydown', (e) => {
                        if (e.key === 'Enter') Swal.clickConfirm();
                    });
                },
                showLoaderOnConfirm: true,
                preConfirm: () => {
                    const username = document.getElementById('swal-username').value.trim();
                    const password = document.getElementById('swal-password').value;
                    
                    if (!username || !password) {
                        Swal.showValidationMessage('กรุณากรอกทั้งข้อมูลชื่อผู้ใช้และรหัสผ่าน');
                        return false;
                    }
                    
                    return fetch(API_URL, {
                        method: 'POST',
                        body: JSON.stringify({
                            action: 'loginUser',
                            payload: { username: username, password: password }
                        })
                    }).then(res => {
                        if (!res.ok) {
                            throw new Error('การเชื่อมต่อเซิร์ฟเวอร์ล้มเหลว');
                        }
                        return res.json();
                    }).then(resData => {
                        if (resData.status !== 'success') {
                            throw new Error(resData.message || 'อีเมล/เบอร์โทรศัพท์ หรือรหัสผ่านไม่ถูกต้อง');
                        }
                        return resData.data; // User info object
                    }).catch(error => {
                        Swal.showValidationMessage(`<i class="fa-solid fa-circle-exclamation mr-2"></i>${error.message}`);
                    });
                },
                allowOutsideClick: () => !Swal.isLoading()
            }).then((result) => {
                if (result.isConfirmed && result.value) {
                    isLoggedIn = true;
                    currentUser = result.value; // Save full user object
                    if (!currentUser.allowedViews) {
                        currentUser.allowedViews = (currentUser.role === 'ADMIN') ? ROLE_PERMISSIONS['ADMIN'] : (ROLE_PERMISSIONS[currentUser.role] || ['view-catalog', 'view-manual']);
                    }
                    sessionStorage.setItem('currentUser', JSON.stringify(currentUser));
                    updateAuthUI();
                    refreshPendingUsersBadge();
                    const targetView = (currentUser.allowedViews && currentUser.allowedViews.includes('view-catalog')) 
                        ? 'view-catalog' 
                        : (currentUser.allowedViews && currentUser.allowedViews[0] ? currentUser.allowedViews[0] : 'view-catalog');
                    switchView(targetView);

                    if (currentUser.mustChangePassword) {
                        promptForceChangePassword(onSuccess);
                    } else {
                        showToast(`ยินดีต้อนรับ ${currentUser.fullName}!`, 'success');
                        if (onSuccess) onSuccess();
                    }
                }
            });
        }

        function promptForceChangePassword(onComplete) {
            if (!isLoggedIn || !currentUser || !currentUser.email) return;

            Swal.fire({
                title: '<div class="flex items-center justify-center gap-2 text-amber-600"><i class="fa-solid fa-key"></i><span>ตั้งรหัสผ่านใหม่</span></div>',
                html: `
                    <div class="text-left space-y-3 mt-1">
                        <div class="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-800 flex items-start gap-2.5">
                            <i class="fa-solid fa-shield-halved text-amber-500 text-base mt-0.5 flex-shrink-0"></i>
                            <div>
                                <div class="font-bold">รหัสผ่านของคุณถูกรีเซตโดยผู้ดูแลระบบ</div>
                                <div class="text-amber-700 mt-0.5">กรุณาตั้งรหัสผ่านใหม่สำหรับบัญชี <b>${escapeHTML(currentUser.fullName)}</b> (${escapeHTML(currentUser.email)}) ก่อนเข้าใช้งานระบบ</div>
                            </div>
                        </div>
                        <div>
                            <label class="block text-xs font-bold text-slate-700 mb-1">รหัสผ่านใหม่ <span class="text-red-500">*</span></label>
                            <div class="relative">
                                <input type="password" id="swal-force-new-pass" placeholder="อย่างน้อย 4 ตัวอักษร (ห้ามใช้ 0000)" class="w-full px-3.5 py-2.5 pr-10 border border-slate-300 rounded-xl text-sm focus:ring-2 focus:ring-amber-500/40 focus:border-amber-500 outline-none">
                                <button type="button" onclick="const el=document.getElementById('swal-force-new-pass'); el.type=el.type==='password'?'text':'password'; this.querySelector('i').classList.toggle('fa-eye'); this.querySelector('i').classList.toggle('fa-eye-slash');" class="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600">
                                    <i class="fa-solid fa-eye text-xs"></i>
                                </button>
                            </div>
                        </div>
                        <div>
                            <label class="block text-xs font-bold text-slate-700 mb-1">ยืนยันรหัสผ่านใหม่ <span class="text-red-500">*</span></label>
                            <div class="relative">
                                <input type="password" id="swal-force-confirm-pass" placeholder="กรอกรหัสผ่านใหม่อีกครั้ง" class="w-full px-3.5 py-2.5 pr-10 border border-slate-300 rounded-xl text-sm focus:ring-2 focus:ring-amber-500/40 focus:border-amber-500 outline-none">
                                <button type="button" onclick="const el=document.getElementById('swal-force-confirm-pass'); el.type=el.type==='password'?'text':'password'; this.querySelector('i').classList.toggle('fa-eye'); this.querySelector('i').classList.toggle('fa-eye-slash');" class="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600">
                                    <i class="fa-solid fa-eye text-xs"></i>
                                </button>
                            </div>
                        </div>
                    </div>
                `,
                confirmButtonText: '<i class="fa-solid fa-check mr-1.5"></i> บันทึกรหัสผ่านใหม่',
                confirmButtonColor: '#059669',
                showCancelButton: true,
                cancelButtonText: 'ออกจากระบบ',
                cancelButtonColor: '#94a3b8',
                allowOutsideClick: false,
                allowEscapeKey: false,
                showLoaderOnConfirm: true,
                customClass: {
                    popup: 'rounded-2xl shadow-2xl',
                    confirmButton: 'rounded-xl font-bold text-sm px-5 py-2.5',
                    cancelButton: 'rounded-xl font-semibold text-sm px-4 py-2.5'
                },
                didOpen: () => {
                    const p1 = document.getElementById('swal-force-new-pass');
                    const p2 = document.getElementById('swal-force-confirm-pass');
                    if (p1) p1.focus();
                    if (p2) {
                        p2.addEventListener('keydown', (e) => {
                            if (e.key === 'Enter') Swal.clickConfirm();
                        });
                    }
                },
                preConfirm: () => {
                    const newPassword = (document.getElementById('swal-force-new-pass')?.value || '').trim();
                    const confirmPassword = (document.getElementById('swal-force-confirm-pass')?.value || '').trim();

                    if (!newPassword || !confirmPassword) {
                        Swal.showValidationMessage('กรุณากรอกรหัสผ่านใหม่และยืนยันรหัสผ่านให้ครบถ้วน');
                        return false;
                    }
                    if (newPassword.length < 4) {
                        Swal.showValidationMessage('รหัสผ่านใหม่ต้องมีอย่างน้อย 4 ตัวอักษร');
                        return false;
                    }
                    if (newPassword === '0000') {
                        Swal.showValidationMessage('กรุณาตั้งรหัสผ่านใหม่ที่ไม่ใช่ "0000"');
                        return false;
                    }
                    if (newPassword !== confirmPassword) {
                        Swal.showValidationMessage('รหัสผ่านใหม่และยืนยันรหัสผ่านไม่ตรงกัน');
                        return false;
                    }

                    return fetch(API_URL, {
                        method: 'POST',
                        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                        body: JSON.stringify({
                            action: 'completeForcePasswordChange',
                            payload: {
                                currentEmail: currentUser.email,
                                newPassword: newPassword
                            }
                        })
                    }).then(res => res.json()).then(resData => {
                        if (resData.status !== 'success') {
                            throw new Error(resData.message || 'ไม่สามารถบันทึกรหัสผ่านใหม่ได้');
                        }
                        return true;
                    }).catch(err => {
                        Swal.showValidationMessage(`<i class="fa-solid fa-circle-exclamation mr-1.5"></i>${err.message}`);
                    });
                }
            }).then((res) => {
                if (res.isConfirmed) {
                    currentUser.mustChangePassword = false;
                    sessionStorage.setItem('currentUser', JSON.stringify(currentUser));
                    showToast('ตั้งรหัสผ่านใหม่เรียบร้อยแล้ว! ยินดีต้อนรับเข้าสู่ระบบ', 'success');
                    if (typeof onComplete === 'function') onComplete();
                } else {
                    // หากผู้ใช้กดยกเลิก/ออกจากระบบโดยยังไม่เปลี่ยนรหัสผ่าน ให้ล็อกเอาต์ทันทีเพื่อความปลอดภัย
                    isLoggedIn = false;
                    currentUser = null;
                    sessionStorage.removeItem('currentUser');
                    updateAuthUI();
                    document.querySelectorAll('.view-section').forEach(el => el.classList.add('hidden'));
                    const guestWall = document.getElementById('view-guest-wall');
                    if (guestWall) guestWall.classList.remove('hidden');
                    showToast('กรุณาเข้าสู่ระบบและตั้งรหัสผ่านใหม่เพื่อใช้งาน', 'info');
                }
            });
        }
        window.promptForceChangePassword = promptForceChangePassword;

        function logout() {
            confirmAction(`ยืนยันการออกจากระบบ?`, () => {
                isLoggedIn = false;
                currentUser = null;
                sessionStorage.removeItem('currentUser');
                updateAuthUI();
                document.querySelectorAll('.view-section').forEach(el => el.classList.add('hidden'));
                const guestWall = document.getElementById('view-guest-wall');
                if (guestWall) guestWall.classList.remove('hidden');
                document.querySelectorAll('.menu-item').forEach(el => {
                    el.classList.remove('bg-blue-600', 'text-white', 'shadow-md', 'shadow-blue-900/20');
                    el.classList.add('text-gray-300');
                });
                showToast('ออกจากระบบเรียบร้อยแล้ว', 'info');
            }, { showLoading: false });
        }

        function updateAuthUI() {
            const sidebar = document.getElementById('sidebar');
            if (sidebar) {
                sidebar.style.display = isLoggedIn ? 'flex' : 'none';
            }

            const mobileSidebarToggle = document.getElementById('mobileSidebarToggle');
            if (mobileSidebarToggle) {
                mobileSidebarToggle.style.display = isLoggedIn ? '' : 'none';
            }

            const backdrop = document.getElementById('sidebarBackdrop');
            if (backdrop && !isLoggedIn) {
                backdrop.classList.add('hidden');
                document.body.style.overflow = '';
            }

            document.querySelectorAll('.protected-nav-item').forEach(el => {
                if (!isLoggedIn) {
                    el.classList.add('hidden');
                } else {
                    const viewId = el.getAttribute('data-view');
                    if (viewId === 'divider-admin') {
                        el.classList.toggle('hidden', currentUser.role !== 'ADMIN' && currentUser.role !== 'Manager');
                    } else if (viewId === 'divider-pos') {
                        const canSeePos = hasAccess('view-pos') || hasAccess('view-approval') || hasAccess('view-transactions') || hasAccess('view-restock');
                        el.classList.toggle('hidden', !canSeePos);
                    } else {
                        el.classList.toggle('hidden', !hasAccess(viewId));
                    }
                }
            });
            
            initSettingsView();
            
            const dbBtn = document.querySelector('[onclick="initDatabase()"]');
            if (dbBtn) {
                dbBtn.classList.toggle('hidden', !isLoggedIn || currentUser.role !== 'ADMIN');
            }

            document.getElementById('auth-login-prompt').classList.toggle('hidden', isLoggedIn);
            document.getElementById('auth-user-info').classList.toggle('hidden', !isLoggedIn);
            if (isLoggedIn && currentUser) {
                let roleColor = 'bg-gray-500';
                if (currentUser.role === 'ADMIN') roleColor = 'bg-red-600';
                else if (currentUser.role === 'Manager') roleColor = 'bg-amber-600';
                else if (currentUser.role === 'Technician') roleColor = 'bg-purple-600';
                
                let userTypeLabel = '';
                if (currentUser.role !== 'ADMIN' && currentUser.role !== 'Manager') {
                    userTypeLabel = currentUser.userType === 'outsource' ? ' (Outsource)' : ' (Insource)';
                }
                
                document.getElementById('auth-username-display').innerHTML = `
                    <div class="flex flex-col text-left">
                        <span class="font-bold text-white text-xs truncate">${escapeHTML(currentUser.fullName)}</span>
                        <span class="text-[9px] text-gray-400 truncate mt-0.5">${escapeHTML(currentUser.department)}</span>
                        <div class="flex items-center gap-1 mt-1 flex-wrap">
                            <span class="text-[8px] font-extrabold text-white px-1.5 py-0.5 rounded ${roleColor} w-max uppercase">${currentUser.role}${userTypeLabel}</span>
                            ${currentUser.canApprove ? '<span class="text-[8px] font-extrabold text-emerald-300 bg-emerald-950/70 border border-emerald-500/50 px-1.5 py-0.5 rounded w-max" title="มีสิทธิ์อนุมัติเอกสาร"><i class="fa-solid fa-stamp mr-0.5 text-[7px]"></i>ผู้อนุมัติ</span>' : ''}
                        </div>
                    </div>
                `;
            } else {
                closeProductDetailModal();
                if (typeof closeProductMachinesModal === 'function') closeProductMachinesModal();
            }
            if (typeof db !== 'undefined' && db && db.products && db.products.length > 0) {
                renderCatalog();
            }
            if (typeof updateApprovalBadge === 'function') {
                updateApprovalBadge();
            }
        }

        function updateUserUI() {
            updateAuthUI();
        }

        // ===== SweetAlert2 Notification System =====
        const SwalToast = Swal.mixin({
            toast: true,
            position: 'top-end',
            showConfirmButton: false,
            timer: 3500,
            timerProgressBar: true,
            didOpen: (toast) => {
                toast.onmouseenter = Swal.stopTimer;
                toast.onmouseleave = Swal.resumeTimer;
            }
        });

        function showLoading(text = 'กำลังโหลดข้อมูล...') {
            const existingPopup = Swal.isVisible() ? Swal.getPopup() : null;
            const isClosingOrToast = !existingPopup || existingPopup.classList.contains('swal2-hide') || existingPopup.classList.contains('swal2-toast');
            if (!isClosingOrToast) {
                const titleEl = Swal.getTitle();
                if (titleEl) titleEl.textContent = text;
                const htmlEl = Swal.getHtmlContainer();
                if (htmlEl) {
                    htmlEl.innerHTML = `
                        <div class="flex flex-col items-center justify-center py-3">
                            <i class="fa-solid fa-circle-notch fa-spin text-4xl text-blue-600 mb-3"></i>
                            <span class="text-slate-600 text-sm font-medium">กรุณารอสักครู่ ระบบกำลังประมวลผล...</span>
                        </div>
                    `;
                }
                const iconEl = Swal.getIcon();
                if (iconEl) iconEl.style.display = 'none';
                const actions = Swal.getActions();
                if (actions) actions.style.display = 'none';
            } else {
                Swal.fire({
                    title: text,
                    html: `
                        <div class="flex flex-col items-center justify-center py-3">
                            <i class="fa-solid fa-circle-notch fa-spin text-4xl text-blue-600 mb-3"></i>
                            <span class="text-slate-600 text-sm font-medium">กรุณารอสักครู่ ระบบกำลังประมวลผล...</span>
                        </div>
                    `,
                    allowOutsideClick: false,
                    allowEscapeKey: false,
                    showConfirmButton: false,
                    customClass: {
                        popup: 'rounded-2xl shadow-2xl'
                    }
                });
            }
        }

        function hideLoading() {
            if (Swal.isVisible()) {
                const popup = Swal.getPopup();
                if (popup && !popup.classList.contains('swal2-toast')) {
                    Swal.close();
                }
            }
        }

        function showToast(message, type = 'success') {
            const iconMap = { success: 'success', error: 'error', info: 'info' };
            SwalToast.fire({
                icon: iconMap[type] || 'success',
                title: message
            });
        }

        function confirmAction(message, callback, customOptions = {}) {
            return Swal.fire({
                title: customOptions.title || 'ยืนยันการดำเนินการ',
                html: escapeHTML(message).replace(/\n/g, '<br>'),
                icon: 'warning',
                showCancelButton: true,
                confirmButtonColor: '#dc2626',
                cancelButtonColor: '#6b7280',
                confirmButtonText: customOptions.confirmButtonText || '<i class="fa-solid fa-check mr-1"></i> ยืนยัน',
                cancelButtonText: customOptions.cancelButtonText || 'ยกเลิก',
                reverseButtons: true,
                allowOutsideClick: false,
                allowEscapeKey: false,
                customClass: {
                    popup: 'rounded-2xl shadow-2xl',
                    confirmButton: 'rounded-xl font-semibold px-5',
                    cancelButton: 'rounded-xl font-semibold px-5',
                },
                preConfirm: () => {
                    if (customOptions.showLoading === false) {
                        return true;
                    }

                    // สลับหน้าต่างเป็นสถานะ Loading ทันทีในเสี้ยววินาที (< 10ms) ป้องกันอาการค้าง
                    const titleEl = Swal.getTitle();
                    if (titleEl) titleEl.textContent = customOptions.loadingText || 'กำลังดำเนินการ...';

                    const htmlEl = Swal.getHtmlContainer();
                    if (htmlEl) {
                        htmlEl.innerHTML = `
                            <div class="flex flex-col items-center justify-center py-3">
                                <i class="fa-solid fa-circle-notch fa-spin text-4xl text-blue-600 mb-3"></i>
                                <span class="text-slate-600 text-sm font-medium">กรุณารอสักครู่ ระบบกำลังประมวลผล...</span>
                            </div>
                        `;
                    }

                    const iconEl = Swal.getIcon();
                    if (iconEl) iconEl.style.display = 'none';

                    const actions = Swal.getActions();
                    if (actions) actions.style.display = 'none';

                    // สั่งให้ callback เริ่มทำงานใน microtask เพื่อให้เบราว์เซอร์ Render หน้าต่างหมุนทันทีก่อนเริ่มประมวลผล
                    setTimeout(async () => {
                        if (typeof callback === 'function') {
                            try {
                                const res = callback();
                                if (res && typeof res.then === 'function') {
                                    await res;
                                }
                            } catch (err) {
                                console.error("confirmAction callback error:", err);
                                showToast("เกิดข้อผิดพลาด: " + (err.message || 'ระบบขัดข้อง'), 'error');
                            } finally {
                                hideLoading();
                            }
                        }
                    }, 10);

                    // ป้องกัน SweetAlert2 ปิด popup อัตโนมัติ โดยจะปิดเมื่อ callback ทำงานเสร็จ
                    return false;
                }
            }).then((result) => {
                if (result.isConfirmed && customOptions.showLoading === false && typeof callback === 'function') {
                    callback();
                }
            });
        }

        // ===== Settings & User Management System =====

        function initSettingsView() {
            if (!isLoggedIn || !currentUser) return;
            
            const cardAdmin = document.getElementById('card-admin-user-mgmt');
            if (cardAdmin) cardAdmin.classList.toggle('hidden', !hasAccess('view-user-management'));
            
            const cardMapping = document.getElementById('card-settings-mapping');
            if (cardMapping) cardMapping.classList.toggle('hidden', !hasAccess('view-mapping'));
            
            const cardEditProducts = document.getElementById('card-settings-edit-products');
            if (cardEditProducts) cardEditProducts.classList.toggle('hidden', !hasAccess('view-edit-products'));
            
            const cardEditMapping = document.getElementById('card-settings-edit-mapping');
            if (cardEditMapping) cardEditMapping.classList.toggle('hidden', !hasAccess('view-edit-mapping'));

            const cardRestockHistory = document.getElementById('card-settings-restock-history');
            if (cardRestockHistory) cardRestockHistory.classList.toggle('hidden', !hasAccess('view-restock-history'));

            const cardManageManuals = document.getElementById('card-settings-manage-manuals');
            if (cardManageManuals) cardManageManuals.classList.toggle('hidden', !hasAccess('view-manage-manuals'));

            const cardMachines = document.getElementById('card-settings-machines');
if (cardMachines) cardMachines.classList.toggle('hidden', !hasAccess('view-machines'));

            const cardBackup = document.getElementById('card-settings-backup');
            if (cardBackup) {
                const isAdmin = isLoggedIn && currentUser && currentUser.role === 'ADMIN';
                cardBackup.classList.toggle('hidden', !isAdmin);
            }

            const cardSyncSheets = document.getElementById('card-settings-sync-sheets');
            if (cardSyncSheets) {
                const canManage = isLoggedIn && currentUser && (currentUser.role === 'ADMIN' || currentUser.role === 'Manager');
                cardSyncSheets.classList.toggle('hidden', !canManage);
            }

            const cardErpSync = document.getElementById('card-settings-erp-sync');
            if (cardErpSync) {
                const canSync = isLoggedIn && currentUser && (currentUser.role === 'ADMIN' || currentUser.role === 'Manager' || currentUser.role === 'StoreOfficer' || hasAccess('view-restock'));
                cardErpSync.classList.toggle('hidden', !canSync);
            }

            refreshPendingUsersBadge();
        }

        let _pendingUsersListenerAttached = false;
        function updatePendingUsersBadgesUI(pendingCount) {
            const count = Number(pendingCount) || 0;
            const isAdmin = isLoggedIn && currentUser && currentUser.role === 'ADMIN';
            const sidebarBadge = document.getElementById('sidebar-pending-users-badge');
            const cardBadge = document.getElementById('card-pending-users-badge');

            if (sidebarBadge) {
                if (isAdmin && count > 0) {
                    sidebarBadge.textContent = count > 99 ? '99+' : String(count);
                    sidebarBadge.title = `มีสมาชิกใหม่รออนุมัติ ${count} คน`;
                    sidebarBadge.classList.remove('hidden');
                } else {
                    sidebarBadge.classList.add('hidden');
                }
            }
            if (cardBadge) {
                if (isAdmin && count > 0) {
                    cardBadge.innerHTML = `<i class="fa-solid fa-user-clock"></i> รออนุมัติ ${count} คน`;
                    cardBadge.classList.remove('hidden');
                } else {
                    cardBadge.classList.add('hidden');
                }
            }
        }

        async function refreshPendingUsersBadge() {
            const isAdmin = isLoggedIn && currentUser && currentUser.role === 'ADMIN';
            if (!isAdmin) {
                updatePendingUsersBadgesUI(0);
                return;
            }
            try {
                if (typeof firebase !== 'undefined' && firebase.database) {
                    if (!_pendingUsersListenerAttached) {
                        _pendingUsersListenerAttached = true;
                        firebase.database().ref('users').on('value', (snap) => {
                            const list = ensureArray(snap.val());
                            const pendingCnt = list.filter(u => u && u.accountStatus === 'pending').length;
                            updatePendingUsersBadgesUI(pendingCnt);
                        });
                    } else {
                        const snap = await firebase.database().ref('users').get();
                        const list = ensureArray(snap.val());
                        const pendingCnt = list.filter(u => u && u.accountStatus === 'pending').length;
                        updatePendingUsersBadgesUI(pendingCnt);
                    }
                }
            } catch (e) {}
        }
        window.refreshPendingUsersBadge = refreshPendingUsersBadge;

        async function syncFromGoogleSheetToSystem() {
            if (isSyncingFromGoogleSheets) {
                showToast('ระบบกำลังดำเนินการอัปเดตข้อมูลอยู่แล้ว กรุณารอสักครู่...', 'info');
                return;
            }
            if (!isLoggedIn || !currentUser || (currentUser.role !== 'ADMIN' && currentUser.role !== 'Manager')) {
                showToast('คุณไม่มีสิทธิ์เข้าถึงส่วนนี้ (เฉพาะผู้ดูแลระบบ)', 'error');
                return;
            }

            const htmlContent = `
                <div class="text-left text-xs space-y-2 max-h-64 overflow-y-auto p-3 border border-slate-100 rounded-2xl bg-slate-50/50">
                    <p class="text-slate-600 mb-3 font-semibold text-sm">เลือกหมวดหมู่ที่ต้องการดึงจาก Google Sheet มาอัปเดต:</p>
                    <label class="flex items-center space-x-2.5 p-2 rounded-xl hover:bg-white transition cursor-pointer">
                        <input type="checkbox" id="sync-products" checked class="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 w-4 h-4">
                        <span class="text-slate-700 font-medium">📦 สินค้าและอะไหล่ (Products)</span>
                    </label>
                    <label class="flex items-center space-x-2.5 p-2 rounded-xl hover:bg-white transition cursor-pointer">
                        <input type="checkbox" id="sync-machines" checked class="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 w-4 h-4">
                        <span class="text-slate-700 font-medium">⚙️ เครื่องจักร (Machines)</span>
                    </label>
                    <label class="flex items-center space-x-2.5 p-2 rounded-xl hover:bg-white transition cursor-pointer">
                        <input type="checkbox" id="sync-mappings" checked class="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 w-4 h-4">
                        <span class="text-slate-700 font-medium">🔗 การจับคู่เครื่องจักร-อะไหล่ (Mappings)</span>
                    </label>
                    <label class="flex items-center space-x-2.5 p-2 rounded-xl hover:bg-white transition cursor-pointer">
                        <input type="checkbox" id="sync-lots" checked class="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 w-4 h-4">
                        <span class="text-slate-700 font-medium">📊 ล็อตสินค้า (Lots)</span>
                    </label>
                    <label class="flex items-center space-x-2.5 p-2 rounded-xl hover:bg-white transition cursor-pointer">
                        <input type="checkbox" id="sync-manuals" checked class="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 w-4 h-4">
                        <span class="text-slate-700 font-medium">📚 คู่มือการใช้งาน (Manuals)</span>
                    </label>
                    <label class="flex items-center space-x-2.5 p-2 rounded-xl hover:bg-white transition cursor-pointer">
                        <input type="checkbox" id="sync-settings" checked class="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 w-4 h-4">
                        <span class="text-slate-700 font-medium">🔧 การตั้งค่าระบบ (Settings)</span>
                    </label>
                    <label class="flex items-center space-x-2.5 p-2 rounded-xl hover:bg-white transition cursor-pointer">
                        <input type="checkbox" id="sync-users" class="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 w-4 h-4">
                        <span class="text-slate-700 font-medium">👥 ข้อมูลผู้ใช้งาน (Users)</span>
                    </label>
                </div>
                <p class="text-[11px] text-emerald-700 mt-3 text-left bg-emerald-50 p-2.5 rounded-xl border border-emerald-100">
                    <i class="fa-solid fa-circle-check mr-1 text-emerald-600"></i> ดึงข้อมูลจาก Google Sheet มาอัปเดตลงเว็บโดยตรง ไม่ต้องเปิดชีตและไม่ต้องกดยืนยันสิทธิ์
                </p>
            `;

            Swal.fire({
                title: '🔄 อัปเดตข้อมูลจาก Google Sheet',
                html: htmlContent,
                icon: 'question',
                showCancelButton: true,
                confirmButtonColor: '#059669',
                cancelButtonColor: '#6b7280',
                confirmButtonText: 'ยืนยันการอัปเดต',
                cancelButtonText: 'ยกเลิก',
                allowOutsideClick: false,
                allowEscapeKey: false,
                customClass: {
                    popup: 'rounded-3xl max-w-md',
                    confirmButton: 'rounded-xl font-semibold !text-xs !py-2.5 !px-5',
                    cancelButton: 'rounded-xl font-semibold !text-xs !py-2.5 !px-5',
                },
                preConfirm: () => {
                    const targets = [];
                    const keys = ['products', 'machines', 'mappings', 'lots', 'manuals', 'settings', 'users'];
                    keys.forEach(k => {
                        const el = document.getElementById('sync-' + k);
                        if (el && el.checked) targets.push(k);
                    });
                    if (targets.length === 0) {
                        Swal.showValidationMessage('กรุณาเลือกหมวดหมู่ที่ต้องการอัปเดตอย่างน้อย 1 รายการ');
                        return false;
                    }

                    if (isSyncingFromGoogleSheets) return false;
                    isSyncingFromGoogleSheets = true;

                    // ปรับเปลี่ยนหน้าต่างเป็นสถานะ Loading ทันทีในเสี้ยววินาที (< 10ms)
                    const titleEl = Swal.getTitle();
                    if (titleEl) titleEl.innerHTML = '<span class="text-emerald-700 font-bold">กำลังอัปเดตข้อมูลจาก Google Sheet</span>';

                    const htmlEl = Swal.getHtmlContainer();
                    if (htmlEl) {
                        htmlEl.innerHTML = `
                            <div class="flex flex-col items-center justify-center py-6">
                                <div class="relative w-16 h-16 mb-4">
                                    <div class="w-16 h-16 rounded-full border-4 border-emerald-100 border-t-emerald-600 animate-spin"></div>
                                    <i class="fa-solid fa-file-excel text-emerald-600 text-xl absolute inset-0 flex items-center justify-center"></i>
                                </div>
                                <p class="text-slate-800 text-sm font-bold mb-1.5">กำลังดึงข้อมูลล่าสุดจาก Google Sheet...</p>
                                <p class="text-slate-500 text-xs text-center max-w-xs leading-relaxed">ระบบกำลังอ่านข้อมูลและซิงค์ฐานข้อมูล กรุณารอสักครู่ (อาจใช้เวลาประมาณ 10-25 วินาที)</p>
                            </div>
                        `;
                    }

                    const iconEl = Swal.getIcon();
                    if (iconEl) iconEl.style.display = 'none';

                    const actions = Swal.getActions();
                    if (actions) actions.style.display = 'none';

                    // สั่งให้เริ่มดึงข้อมูลใน microtask เพื่อให้หน้าจอแสดง Spinner ทันที
                    setTimeout(async () => {
                        try {
                            const res = await fetch(API_URL, {
                                method: 'POST',
                                body: JSON.stringify({
                                    action: 'uploadSheetsToFirebase',
                                    payload: { targets: targets }
                                })
                            });
                            if (!res.ok) throw new Error('HTTP ' + res.status);
                            const resData = await res.json();
                            if (resData.status === 'success') {
                                invalidateLocalCache();
                                await reloadFullDataFromFirebase();
                                updateAllViews();
                                Swal.fire({
                                    icon: 'success',
                                    title: 'อัปเดตข้อมูลสำเร็จ!',
                                    text: 'ข้อมูลล่าสุดจาก Google Sheet ได้ถูกนำมาอัปเดตเข้าระบบเรียบร้อยแล้ว',
                                    timer: 2500,
                                    showConfirmButton: false,
                                    customClass: { popup: 'rounded-3xl' }
                                });
                            } else {
                                throw new Error(resData.message || 'เกิดข้อผิดพลาดในการอัปเดต');
                            }
                        } catch (error) {
                            Swal.fire({
                                icon: 'error',
                                title: 'อัปเดตไม่สำเร็จ',
                                text: error.message,
                                customClass: { popup: 'rounded-3xl' }
                            });
                        } finally {
                            isSyncingFromGoogleSheets = false;
                        }
                    }, 20);

                    // ส่ง false เพื่อไม่ให้ SweetAlert2 ปิดหน้าต่างจนกว่ากระบวนการซิงค์จะเสร็จ
                    return false;
                }
            }).then((result) => {
                if (result && result.isDismissed) {
                    isSyncingFromGoogleSheets = false;
                }
            });
        }

        async function runManualBackup(type) {
            if (isManualBackingUp) {
                showToast('กำลังดำเนินการสำรองข้อมูลอยู่แล้ว กรุณารอสักครู่...', 'info');
                return;
            }
            if (!isLoggedIn || !currentUser || currentUser.role !== 'ADMIN') {
                showToast('คุณไม่มีสิทธิ์เข้าถึงส่วนนี้', 'error');
                return;
            }
            
            const action = type === 'json' ? 'backupFirebaseToDrive' : 'backupFirebaseToSheets';
            const titleMsg = type === 'json' ? 'สำรองข้อมูล Firebase -> JSON Drive' : 'สำรองข้อมูล Firebase -> Google Sheet';
            
            const htmlContent = `
                <div class="text-left text-xs space-y-2 max-h-60 overflow-y-auto p-2 border border-slate-100 rounded-2xl">
                    <p class="text-slate-500 mb-2 font-medium">กรุณาเลือกประเภทข้อมูลที่ต้องการสำรอง:</p>
                    <label class="flex items-center space-x-2.5 p-2 rounded hover:bg-slate-50 cursor-pointer">
                        <input type="checkbox" id="backup-products" checked class="rounded border-slate-300 text-blue-600 focus:ring-blue-500">
                        <span class="text-slate-700">📦 ข้อมูลสินค้าและอะไหล่ (Products)</span>
                    </label>
                    <label class="flex items-center space-x-2.5 p-2 rounded hover:bg-slate-50 cursor-pointer">
                        <input type="checkbox" id="backup-machines" checked class="rounded border-slate-300 text-blue-600 focus:ring-blue-500">
                        <span class="text-slate-700">⚙️ เครื่องจักร (Machines)</span>
                    </label>
                    <label class="flex items-center space-x-2.5 p-2 rounded hover:bg-slate-50 cursor-pointer">
                        <input type="checkbox" id="backup-mappings" checked class="rounded border-slate-300 text-blue-600 focus:ring-blue-500">
                        <span class="text-slate-700">🔗 การจับคู่สินค้า-เครื่องจักร (Mappings)</span>
                    </label>
                    <label class="flex items-center space-x-2.5 p-2 rounded hover:bg-slate-50 cursor-pointer">
                        <input type="checkbox" id="backup-transactions" checked class="rounded border-slate-300 text-blue-600 focus:ring-blue-500">
                        <span class="text-slate-700">📝 ประวัติการทำรายการ (Transactions)</span>
                    </label>
                    <label class="flex items-center space-x-2.5 p-2 rounded hover:bg-slate-50 cursor-pointer">
                        <input type="checkbox" id="backup-lots" checked class="rounded border-slate-300 text-blue-600 focus:ring-blue-500">
                        <span class="text-slate-700">📊 ประวัติล็อตสินค้า (Lots)</span>
                    </label>
                    <label class="flex items-center space-x-2.5 p-2 rounded hover:bg-slate-50 cursor-pointer">
                        <input type="checkbox" id="backup-manuals" checked class="rounded border-slate-300 text-blue-600 focus:ring-blue-500">
                        <span class="text-slate-700">📚 คู่มือการใช้งาน (Manuals)</span>
                    </label>
                    <label class="flex items-center space-x-2.5 p-2 rounded hover:bg-slate-50 cursor-pointer">
                        <input type="checkbox" id="backup-users" checked class="rounded border-slate-300 text-blue-600 focus:ring-blue-500">
                        <span class="text-slate-700">👥 ข้อมูลผู้ใช้งาน (Users)</span>
                    </label>
                    <label class="flex items-center space-x-2.5 p-2 rounded hover:bg-slate-50 cursor-pointer">
                        <input type="checkbox" id="backup-settings" checked class="rounded border-slate-300 text-blue-600 focus:ring-blue-500">
                        <span class="text-slate-700">🔧 การตั้งค่าระบบ (Settings)</span>
                    </label>
                </div>
            `;
                
            Swal.fire({
                title: titleMsg,
                html: htmlContent,
                icon: 'info',
                showCancelButton: true,
                confirmButtonColor: '#3085d6',
                cancelButtonColor: '#6b7280',
                confirmButtonText: 'ยืนยันการสำรองข้อมูล',
                cancelButtonText: 'ยกเลิก',
                allowOutsideClick: false,
                allowEscapeKey: false,
                customClass: {
                    popup: 'rounded-3xl max-w-sm',
                    confirmButton: 'rounded-xl font-semibold !text-[11px]',
                    cancelButton: 'rounded-xl font-semibold !text-[11px]',
                },
                preConfirm: () => {
                    const targets = [];
                    const keys = ['products', 'machines', 'mappings', 'transactions', 'lots', 'manuals', 'users', 'settings'];
                    keys.forEach(k => {
                        const el = document.getElementById('backup-' + k);
                        if (el && el.checked) {
                            targets.push(k);
                        }
                    });
                    
                    if (targets.length === 0) {
                        Swal.showValidationMessage('กรุณาเลือกข้อมูลอย่างน้อย 1 รายการ');
                        return false;
                    }

                    if (isManualBackingUp) return false;
                    isManualBackingUp = true;

                    // ปรับเปลี่ยนหน้าต่างเป็นสถานะ Loading ทันที
                    const titleEl = Swal.getTitle();
                    if (titleEl) titleEl.textContent = 'กำลังสำรองข้อมูล...';

                    const htmlEl = Swal.getHtmlContainer();
                    if (htmlEl) {
                        htmlEl.innerHTML = `
                            <div class="flex flex-col items-center justify-center py-6">
                                <i class="fa-solid fa-circle-notch fa-spin text-4xl text-blue-600 mb-3"></i>
                                <p class="text-slate-800 text-sm font-bold mb-1.5">กำลังนำข้อมูลส่งไปสำรอง...</p>
                                <p class="text-slate-500 text-xs text-center max-w-xs leading-relaxed">กรุณารอสักครู่ ระบบกำลังประมวลผลข้อมูล</p>
                            </div>
                        `;
                    }

                    const iconEl = Swal.getIcon();
                    if (iconEl) iconEl.style.display = 'none';

                    const actions = Swal.getActions();
                    if (actions) actions.style.display = 'none';

                    setTimeout(async () => {
                        try {
                            const res = await fetch(API_URL, {
                                method: 'POST',
                                body: JSON.stringify({
                                    action: action,
                                    payload: { 
                                        requesterEmail: currentUser.email,
                                        targets: targets
                                    }
                                })
                            });
                            
                            if (!res.ok) throw new Error('HTTP ' + res.status);
                            const resData = await res.json();
                            
                            if (resData.status === 'success') {
                                Swal.fire({
                                    icon: 'success',
                                    title: 'สำรองข้อมูลสำเร็จ!',
                                    text: resData.message || 'บันทึกข้อมูลสำรองเรียบร้อยแล้ว',
                                    timer: 2500,
                                    showConfirmButton: false,
                                    customClass: { popup: 'rounded-3xl' }
                                });
                            } else {
                                throw new Error(resData.message || 'เกิดข้อผิดพลาดในการสำรองข้อมูล');
                            }
                        } catch (error) {
                            showToast('เกิดข้อผิดพลาด: ' + error.message, 'error');
                            Swal.fire({
                                icon: 'error',
                                title: 'สำรองข้อมูลไม่สำเร็จ',
                                text: error.message,
                                customClass: { popup: 'rounded-3xl' }
                            });
                        } finally {
                            isManualBackingUp = false;
                        }
                    }, 20);

                    return false;
                }
            }).then((result) => {
                if (result && result.isDismissed) {
                    isManualBackingUp = false;
                }
            });
        }

        function openSelfSettingsModal() {
            if (!isLoggedIn || !currentUser) return;
            
            document.getElementById('self_fullName').value = currentUser.fullName || '';
            document.getElementById('self_department').value = currentUser.department || '';
            document.getElementById('self_phone').value = currentUser.phone || '';
            document.getElementById('self_email').value = currentUser.email || '';
            
            document.getElementById('self_password').value = '';
            document.getElementById('self_confirmPassword').value = '';

            if (typeof renderSelfSignaturePreview === 'function') {
                renderSelfSignaturePreview();
            }
            
            document.getElementById('selfSettingsModal').classList.remove('hidden');
            document.body.style.overflow = 'hidden';
        }

        function closeSelfSettingsModal() {
            document.getElementById('selfSettingsModal').classList.add('hidden');
            document.body.style.overflow = '';
        }

        async function submitSelfSettings(e) {
            e.preventDefault();
            if (!isLoggedIn || !currentUser) return;
            
            const fullName = document.getElementById('self_fullName').value.trim();
            const department = document.getElementById('self_department').value.trim();
            const phone = document.getElementById('self_phone').value.trim();
            const email = document.getElementById('self_email').value.trim();
            const password = document.getElementById('self_password').value;
            const confirmPassword = document.getElementById('self_confirmPassword').value;
            
            if (!fullName || !department || !phone || !email) {
                showToast("กรุณากรอกข้อมูลให้ครบถ้วน", "error");
                return;
            }
            
            if (password) {
                if (password.length < 6) {
                    showToast("รหัสผ่านใหม่ต้องมีความยาวอย่างน้อย 6 ตัวอักษร", "error");
                    return;
                }
                if (password !== confirmPassword) {
                    showToast("รหัสผ่านใหม่และการยืนยันรหัสผ่านไม่ตรงกัน", "error");
                    return;
                }
            }
            
            showLoading("กำลังบันทึกข้อมูลส่วนตัว...");
            try {
                const res = await fetch(API_URL, {
                    method: 'POST',
                    body: JSON.stringify({
                        action: 'updateSelfProfile',
                        payload: {
                            currentEmail: currentUser.email,
                            fullName: fullName,
                            department: department,
                            phone: phone,
                            email: email,
                            password: password
                        }
                    })
                });
                const result = await res.json();
                hideLoading();
                
                if (result.status === 'success') {
                    currentUser = result.data;
                    sessionStorage.setItem('currentUser', JSON.stringify(currentUser));
                    updateAuthUI();
                    closeSelfSettingsModal();
                    showToast("ปรับปรุงข้อมูลส่วนตัวของคุณเรียบร้อยแล้ว", "success");
                } else {
                    showToast(result.message || "ปรับปรุงข้อมูลล้มเหลว", "error");
                }
            } catch (err) {
                hideLoading();
                console.error(err);
                showToast("เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์", "error");
            }
        }

        let allFetchedUsers = [];

        function openUserManagementModal() {
            switchView('view-user-management');
        }

        function closeUserManagementModal() {
            switchView('view-settings');
        }

        async function fetchAndRenderUsersList() {
            const tableBody = document.getElementById('usersListTableBody');
            if (!tableBody) return;
            
            tableBody.innerHTML = `
                <tr>
                    <td colspan="8" class="p-8 text-center text-gray-500">
                        <div class="flex flex-col items-center justify-center gap-2">
                            <div class="small-spinner"></div>
                            <span class="text-xs">กำลังโหลดรายชื่อผู้ใช้...</span>
                        </div>
                    </td>
                </tr>
            `;
            
            try {
                const res = await fetch(API_URL, {
                    method: 'POST',
                    body: JSON.stringify({
                        action: 'getUsersList',
                        payload: { requesterEmail: currentUser.email }
                    })
                });
                const result = await res.json();
                
                if (result.status === 'success') {
                    allFetchedUsers = result.data || [];
                    updateUsersFilterSummaryUI();
                    filterUsersListTable();
                } else {
                    tableBody.innerHTML = `
                        <tr>
                            <td colspan="8" class="p-8 text-center text-red-500 text-xs">ดึงข้อมูลล้มเหลว: ${escapeHTML(result.message)}</td>
                        </tr>
                    `;
                }
            } catch (err) {
                console.error(err);
                tableBody.innerHTML = `
                    <tr>
                        <td colspan="8" class="p-8 text-center text-red-500 text-xs">เกิดข้อผิดพลาดในการโหลดข้อมูล</td>
                    </tr>
                `;
            }
        }

        let currentUsersStatusFilter = 'all';

        function setUsersStatusFilter(status) {
            currentUsersStatusFilter = status || 'all';
            updateUsersFilterSummaryUI();
            filterUsersListTable();
        }
        window.setUsersStatusFilter = setUsersStatusFilter;

        function updateUsersFilterSummaryUI() {
            const list = Array.isArray(allFetchedUsers) ? allFetchedUsers : [];
            const pendingCount = list.filter(u => u && u.accountStatus === 'pending').length;
            const approvedCount = list.length - pendingCount;

            const cAll = document.getElementById('countUsersAll');
            const cPending = document.getElementById('countUsersPending');
            const cApproved = document.getElementById('countUsersApproved');
            if (cAll) cAll.textContent = String(list.length);
            if (cPending) {
                cPending.textContent = String(pendingCount);
                cPending.className = pendingCount > 0
                    ? 'ml-1 px-1.5 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-500 text-white'
                    : 'ml-1 px-1.5 py-0.5 rounded-full text-[10px] bg-slate-100 text-slate-600';
            }
            if (cApproved) cApproved.textContent = String(approvedCount);

            const alertBanner = document.getElementById('pendingUsersAlertBanner');
            const alertCount = document.getElementById('pendingUsersAlertCount');
            if (alertBanner) {
                if (pendingCount > 0) {
                    if (alertCount) alertCount.textContent = String(pendingCount);
                    alertBanner.classList.remove('hidden');
                } else {
                    alertBanner.classList.add('hidden');
                }
            }

            const btnAll = document.getElementById('btnFilterUsersAll');
            const btnPending = document.getElementById('btnFilterUsersPending');
            const btnApproved = document.getElementById('btnFilterUsersApproved');
            if (btnAll) {
                btnAll.className = currentUsersStatusFilter === 'all'
                    ? 'px-3 py-1.5 rounded-xl text-xs font-bold border transition bg-slate-800 text-white border-slate-800'
                    : 'px-3 py-1.5 rounded-xl text-xs font-bold border transition bg-white text-slate-600 border-slate-200 hover:bg-slate-50';
            }
            if (btnPending) {
                btnPending.className = currentUsersStatusFilter === 'pending'
                    ? 'px-3 py-1.5 rounded-xl text-xs font-bold border transition bg-amber-600 text-white border-amber-600'
                    : 'px-3 py-1.5 rounded-xl text-xs font-bold border transition bg-white text-slate-600 border-slate-200 hover:bg-amber-50';
            }
            if (btnApproved) {
                btnApproved.className = currentUsersStatusFilter === 'approved'
                    ? 'px-3 py-1.5 rounded-xl text-xs font-bold border transition bg-emerald-600 text-white border-emerald-600'
                    : 'px-3 py-1.5 rounded-xl text-xs font-bold border transition bg-white text-slate-600 border-slate-200 hover:bg-emerald-50';
            }

            updatePendingUsersBadgesUI(pendingCount);
        }

        function filterUsersListTable() {
            const searchVal = (document.getElementById('user_management_search')?.value || '').trim().toLowerCase();
            let filtered = (allFetchedUsers || []).slice();

            if (currentUsersStatusFilter === 'pending') {
                filtered = filtered.filter(u => u && u.accountStatus === 'pending');
            } else if (currentUsersStatusFilter === 'approved') {
                filtered = filtered.filter(u => !u || u.accountStatus !== 'pending');
            }

            if (searchVal) {
                filtered = filtered.filter(u => {
                    const name = (u.fullName || '').toLowerCase();
                    const dept = (u.department || '').toLowerCase();
                    const email = (u.email || '').toLowerCase();
                    const phone = (u.phone || '').toLowerCase();
                    const role = (u.role || '').toLowerCase();
                    const approverStr = u.canApprove ? 'อนุมัติได้ approver มีสิทธิ์' : 'ไม่มีสิทธิ์';
                    const statusStr = u.accountStatus === 'pending' ? 'รออนุมัติ pending' : 'ใช้งานได้ approved';
                    return name.includes(searchVal) || dept.includes(searchVal) || email.includes(searchVal) || phone.includes(searchVal) || role.includes(searchVal) || approverStr.includes(searchVal) || statusStr.includes(searchVal);
                });
            }

            // ดันรายชื่อที่ "รออนุมัติ" ขึ้นบนสุดเสมอ เพื่อให้ ADMIN ตรวจสอบได้ทันที
            filtered.sort((a, b) => {
                const aPending = (a && a.accountStatus === 'pending') ? 1 : 0;
                const bPending = (b && b.accountStatus === 'pending') ? 1 : 0;
                return bPending - aPending;
            });

            renderUsersListTable(filtered);
        }

        function renderUsersListTable(users) {
            const tableBody = document.getElementById('usersListTableBody');
            if (!tableBody) return;
            
            if (!users || users.length === 0) {
                tableBody.innerHTML = `
                    <tr>
                        <td colspan="8" class="p-8 text-center text-gray-500 text-xs">ไม่พบผู้ใช้งานในระบบ</td>
                    </tr>
                `;
                return;
            }
            
            tableBody.innerHTML = '';
            users.forEach(u => {
                let roleColor = 'bg-gray-100 text-gray-700';
                if (u.role === 'ADMIN') roleColor = 'bg-red-50 text-red-700 border border-red-150';
                else if (u.role === 'Manager') roleColor = 'bg-amber-50 text-amber-700 border border-amber-150';
                else if (u.role === 'Technician') roleColor = 'bg-purple-50 text-purple-700 border border-purple-150';
                
                let userTypeBadge = '';
                if (u.role !== 'ADMIN' && u.role !== 'Manager') {
                    const isOutsource = (u.userType === 'outsource');
                    userTypeBadge = isOutsource
                        ? `<span class="inline-block mt-0.5 text-[9px] font-bold px-1.5 py-0.5 rounded bg-orange-50 text-orange-600 border border-orange-200">Outsource (ภายนอก)</span>`
                        : `<span class="inline-block mt-0.5 text-[9px] font-bold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-600 border border-emerald-200">Insource (ภายใน)</span>`;
                }

                // สิทธิ์เข้าถึงเมนู
                let menuBadgesHtml = '';
                if (u.role === 'ADMIN') {
                    menuBadgesHtml = `<span class="inline-flex items-center gap-1 text-[10px] font-extrabold px-2 py-0.5 rounded-md bg-purple-50 text-purple-700 border border-purple-200"><i class="fa-solid fa-crown text-[9px] text-purple-500"></i>ทุกเมนู (Full Access)</span>`;
                } else if (u.role === 'Manager') {
                    menuBadgesHtml = `<span class="inline-flex items-center gap-1 text-[10px] font-extrabold px-2 py-0.5 rounded-md bg-amber-50 text-amber-700 border border-amber-200"><i class="fa-solid fa-user-tie text-[9px] text-amber-500"></i>เมนูระดับผู้จัดการ</span>`;
                } else {
                    const userViews = Array.isArray(u.allowedViews) && u.allowedViews.length > 0
                        ? u.allowedViews
                        : (ROLE_PERMISSIONS[u.role] || ['view-catalog', 'view-manual']);
                    
                    const menuNames = {
                        'view-catalog': { label: 'แคตตาล็อก', icon: 'fa-box-open', color: 'bg-blue-50 text-blue-700 border-blue-200' },
                        'view-manual': { label: 'คู่มือ', icon: 'fa-book', color: 'bg-purple-50 text-purple-700 border-purple-200' },
                        'view-pos': { label: 'POS', icon: 'fa-calculator', color: 'bg-amber-50 text-amber-700 border-amber-200' },
                        'view-transactions': { label: 'ประวัติเบิก', icon: 'fa-receipt', color: 'bg-slate-50 text-slate-700 border-slate-200' },
                        'view-restock': { label: 'เติมสต็อก', icon: 'fa-boxes-stacked', color: 'bg-sky-50 text-sky-700 border-sky-200' },
                        'view-report': { label: 'Report', icon: 'fa-chart-pie', color: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
                        'view-settings': { label: 'ตั้งค่า', icon: 'fa-cog', color: 'bg-gray-50 text-gray-700 border-gray-200' }
                    };

                    const chips = userViews.map(v => {
                        const item = menuNames[v];
                        if (!item) return '';
                        return `<span class="inline-flex items-center gap-1 text-[9px] font-bold px-1.5 py-0.5 rounded ${item.color} border"><i class="fa-solid ${item.icon} text-[8px]"></i>${item.label}</span>`;
                    }).filter(Boolean);

                    menuBadgesHtml = `
                        <div class="flex flex-wrap gap-1 justify-center max-w-[210px] mx-auto">
                            ${chips.length > 0 ? chips.join('') : '<span class="text-[10px] text-gray-400">ยังไม่ระบุ</span>'}
                        </div>
                    `;
                }

                const canApproveChecked = !!u.canApprove;
                const isSystemAdmin = u.email === 'nakyeet@gmail.com';

                let priceName = 'A (ราคากลาง)';
                if (u.priceLevel === 'B') priceName = 'B (ราคาตัวแทน)';
                else if (u.priceLevel === 'C') priceName = 'C (ราคาในเครือ)';
                else if (u.priceLevel === 'COST') priceName = 'COST (ราคาต้นทุน)';
                
                const isSelf = u.email === currentUser.email;
                const isAdminOperator = currentUser && currentUser.role === 'ADMIN';
                const isPendingAccount = u.accountStatus === 'pending';
                const pendingBadgeHtml = isPendingAccount
                    ? `<div class="mt-0.5 flex flex-wrap items-center gap-1">
                            <span class="inline-flex items-center gap-1 text-[9.5px] font-extrabold px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 border border-rose-200 animate-pulse"><i class="fa-solid fa-user-clock text-[8px]"></i>รออนุมัติเข้าใช้งาน</span>
                            ${u.registeredAt ? `<span class="text-[9.5px] text-slate-400 font-normal">สมัคร: ${escapeHTML(u.registeredAt)}</span>` : ''}
                       </div>`
                    : '';
                const resetBadgeHtml = (!isPendingAccount && u.mustChangePassword)
                    ? `<div class="mt-0.5"><span class="inline-flex items-center gap-1 text-[9.5px] font-bold px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200"><i class="fa-solid fa-key text-[8px]"></i>รอตั้งรหัสผ่านใหม่ (0000)</span></div>`
                    : '';
                
                let actionsHtml = '';
                if (isSystemAdmin) {
                    actionsHtml = `<span class="text-[10px] text-gray-400 font-semibold italic">ผู้สร้างระบบ</span>`;
                } else if (isPendingAccount) {
                    actionsHtml = isAdminOperator
                        ? `
                            <div class="flex flex-wrap justify-center gap-1.5">
                                <button onclick="approveUserByAdmin('${escapeForJS(u.email)}')" class="px-3 py-1.5 bg-emerald-600 text-white hover:bg-emerald-700 transition rounded-lg text-xs font-bold shadow-xs" title="อนุมัติให้เข้าใช้งานระบบ">
                                    <i class="fa-solid fa-check mr-1"></i> อนุมัติ
                                </button>
                                <button onclick="rejectPendingUserByAdmin('${escapeForJS(u.email)}')" class="px-2.5 py-1.5 bg-red-50 text-red-600 hover:bg-red-600 hover:text-white transition rounded-lg text-xs font-semibold" title="ไม่อนุมัติและลบคำขอสมัคร">
                                    <i class="fa-solid fa-xmark mr-1"></i> ปฏิเสธ/ลบ
                                </button>
                            </div>
                        `
                        : `<span class="text-[10px] font-bold text-amber-600 bg-amber-50 px-2 py-1 rounded-lg border border-amber-200">รอ ADMIN อนุมัติ</span>`;
                } else {
                    actionsHtml = `
                        <div class="flex flex-wrap justify-center gap-1.5">
                            <button onclick="editUserRoleAndPrice('${escapeForJS(u.email)}')" class="px-2.5 py-1.5 bg-blue-50 text-blue-600 hover:bg-blue-600 hover:text-white transition rounded-lg text-xs font-semibold" title="แก้ไขสิทธิ์และข้อมูลผู้ใช้">
                                <i class="fa-solid fa-edit mr-1"></i> แก้ไข
                            </button>
                            ${(isAdminOperator && !isSelf) ? `
                            <button onclick="resetUserPasswordByAdmin('${escapeForJS(u.email)}')" class="px-2.5 py-1.5 bg-amber-50 text-amber-600 hover:bg-amber-500 hover:text-white transition rounded-lg text-xs font-semibold" title="รีเซตรหัสผ่านเป็น 0000">
                                <i class="fa-solid fa-key mr-1"></i> รีเซตรหัส
                            </button>
                            ` : ''}
                            ${isSelf ? '' : `
                            <button onclick="deleteUserByAdmin('${escapeForJS(u.email)}')" class="px-2.5 py-1.5 bg-red-50 text-red-600 hover:bg-red-600 hover:text-white transition rounded-lg text-xs font-semibold" title="ลบผู้ใช้งาน">
                                <i class="fa-solid fa-trash-can mr-1"></i> ลบ
                            </button>
                            `}
                        </div>
                    `;
                }

                const rowHtml = `
                    <tr class="${isPendingAccount ? 'bg-amber-50/40 hover:bg-amber-50/80' : 'hover:bg-slate-50'} transition border-b border-gray-100">
                        <td class="px-4 py-3 font-semibold text-slate-800">
                            <div>${escapeHTML(u.fullName)}</div>
                            ${pendingBadgeHtml}
                            ${resetBadgeHtml}
                        </td>
                        <td class="px-4 py-3 text-slate-500 text-xs">${escapeHTML(u.department)}</td>
                        <td class="px-4 py-3 text-xs font-mono text-slate-600">
                            <div><i class="fa-solid fa-phone text-slate-400 mr-1"></i>${escapeHTML(u.phone)}</div>
                            <div class="mt-0.5"><i class="fa-solid fa-envelope text-slate-400 mr-1"></i>${escapeHTML(u.email)}</div>
                        </td>
                        <td class="px-4 py-3 text-center">
                            <div class="flex flex-col items-center justify-center">
                                <span class="text-[10px] font-bold px-2 py-0.5 rounded-md uppercase ${roleColor}">${u.role}</span>
                                ${userTypeBadge}
                            </div>
                        </td>
                        <td class="px-4 py-3 text-center">
                            ${menuBadgesHtml}
                        </td>
                        <td class="px-4 py-3 text-center">
                            <div class="inline-flex items-center justify-center">
                                <label class="relative inline-flex items-center cursor-pointer select-none group/toggle" title="คลิกติ๊กเพื่อเปิด/ปิดสิทธิ์อนุมัติเอกสาร">
                                    <input type="checkbox" ${canApproveChecked ? 'checked' : ''} 
                                           onchange="handleToggleApprovalPermission('${escapeForJS(u.email)}', this.checked, this)" 
                                           class="sr-only peer">
                                    <div class="w-10 h-5 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-emerald-500 shadow-inner"></div>
                                    <span class="toggle-label ml-2 text-xs font-semibold ${canApproveChecked ? 'text-emerald-700' : 'text-gray-400'}">
                                        ${canApproveChecked ? '<i class="fa-solid fa-circle-check text-emerald-500 mr-1"></i>อนุมัติได้' : 'ไม่มีสิทธิ์'}
                                    </span>
                                </label>
                            </div>
                        </td>
                        <td class="px-4 py-3 text-center font-bold text-slate-700 text-xs">${priceName}</td>
                        <td class="px-4 py-3 text-center">${actionsHtml}</td>
                    </tr>
                `;
                tableBody.insertAdjacentHTML('beforeend', rowHtml);
            });
        }

        async function handleToggleApprovalPermission(targetEmail, newCanApprove, checkboxEl) {
            if (!currentUser || (currentUser.role !== 'ADMIN' && currentUser.role !== 'Manager')) {
                showToast("คุณไม่มีสิทธิ์จัดการข้อมูลผู้ใช้งาน", "error");
                if (checkboxEl) checkboxEl.checked = !newCanApprove;
                return;
            }

            const targetUser = allFetchedUsers.find(u => String(u.email).toLowerCase() === String(targetEmail).toLowerCase());
            const oldCanApprove = targetUser ? !!targetUser.canApprove : !newCanApprove;

            if (checkboxEl) checkboxEl.disabled = true;

            try {
                // Call API
                const res = await fetch(API_URL, {
                    method: 'POST',
                    body: JSON.stringify({
                        action: 'updateUserApprovalPermission',
                        payload: {
                            requesterEmail: currentUser.email,
                            targetEmail: targetEmail,
                            canApprove: newCanApprove
                        }
                    })
                });
                const resData = await res.json();
                
                let isSuccess = (resData.status === 'success');
                // Fallback to updateUserByAdmin if action not found on older backend deployment
                if (!isSuccess && resData.message && (resData.message.includes('ไม่พบ') || resData.message.includes('Action'))) {
                    const fallbackRes = await fetch(API_URL, {
                        method: 'POST',
                        body: JSON.stringify({
                            action: 'updateUserByAdmin',
                            payload: {
                                requesterEmail: currentUser.email,
                                targetEmail: targetEmail,
                                newRole: targetUser ? targetUser.role : 'user',
                                newPriceLevel: targetUser ? targetUser.priceLevel : 'A',
                                newUserType: targetUser ? targetUser.userType : 'insource',
                                canApprove: newCanApprove
                            }
                        })
                    });
                    const fallbackData = await fallbackRes.json();
                    isSuccess = (fallbackData.status === 'success');
                }

                if (isSuccess) {
                    if (targetUser) targetUser.canApprove = newCanApprove;
                    const labelSpan = checkboxEl?.parentElement?.querySelector('.toggle-label');
                    if (labelSpan) {
                        labelSpan.className = `toggle-label ml-2 text-xs font-semibold ${newCanApprove ? 'text-emerald-700' : 'text-gray-400'}`;
                        labelSpan.innerHTML = newCanApprove ? '<i class="fa-solid fa-circle-check text-emerald-500 mr-1"></i>อนุมัติได้' : 'ไม่มีสิทธิ์';
                    }
                    if (currentUser && String(currentUser.email).toLowerCase() === String(targetEmail).toLowerCase()) {
                        currentUser.canApprove = newCanApprove;
                        sessionStorage.setItem('currentUser', JSON.stringify(currentUser));
                        updateUserUI();
                    }
                    showToast(newCanApprove ? `เปิดสิทธิ์อนุมัติเอกสารให้ ${targetUser ? targetUser.fullName : targetEmail} แล้ว` : `ปิดสิทธิ์อนุมัติเอกสารของ ${targetUser ? targetUser.fullName : targetEmail} แล้ว`, 'success');
                } else {
                    throw new Error(resData.message || "อัปเดตสิทธิ์ล้มเหลว");
                }
            } catch (err) {
                console.error(err);
                showToast(err.message || "เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์", "error");
                if (checkboxEl) {
                    checkboxEl.checked = oldCanApprove;
                    const labelSpan = checkboxEl.parentElement?.querySelector('.toggle-label');
                    if (labelSpan) {
                        labelSpan.className = `toggle-label ml-2 text-xs font-semibold ${oldCanApprove ? 'text-emerald-700' : 'text-gray-400'}`;
                        labelSpan.innerHTML = oldCanApprove ? '<i class="fa-solid fa-circle-check text-emerald-500 mr-1"></i>อนุมัติได้' : 'ไม่มีสิทธิ์';
                    }
                }
            } finally {
                if (checkboxEl) checkboxEl.disabled = false;
            }
        }

        function approveUserByAdmin(targetEmail) {
            if (!isLoggedIn || !currentUser || currentUser.role !== 'ADMIN') {
                showToast('เฉพาะ ADMIN เท่านั้นที่สามารถอนุมัติสมาชิกใหม่ได้', 'error');
                return;
            }
            const targetUser = (allFetchedUsers || []).find(u => String(u.email || '').toLowerCase() === String(targetEmail || '').toLowerCase());
            if (!targetUser) {
                showToast('ไม่พบข้อมูลผู้สมัครในระบบ', 'error');
                return;
            }
            const typeLabel = targetUser.userType === 'outsource' ? 'Outsource (บุคลากรภายนอก)' : 'Insource (บุคลากรภายใน)';

            Swal.fire({
                title: 'อนุมัติผู้ใช้งานใหม่?',
                html: `
                    <div class="text-left text-xs space-y-2 bg-slate-50 border border-slate-200 rounded-xl p-3.5 mt-1">
                        <div><span class="text-slate-500">ชื่อ-นามสกุล:</span> <b class="text-slate-800">${escapeHTML(targetUser.fullName)}</b></div>
                        <div><span class="text-slate-500">แผนก/ฝ่าย:</span> <b class="text-slate-700">${escapeHTML(targetUser.department || '-')}</b></div>
                        <div><span class="text-slate-500">เบอร์โทร:</span> <span class="font-mono text-slate-700">${escapeHTML(targetUser.phone || '-')}</span></div>
                        <div><span class="text-slate-500">อีเมล:</span> <span class="font-mono text-slate-700">${escapeHTML(targetUser.email)}</span></div>
                        <div><span class="text-slate-500">ประเภท:</span> <span class="font-semibold text-slate-700">${escapeHTML(typeLabel)}</span></div>
                        ${targetUser.registeredAt ? `<div><span class="text-slate-500">วันที่สมัคร:</span> <span class="font-mono text-slate-600">${escapeHTML(targetUser.registeredAt)}</span></div>` : ''}
                        <div class="pt-2 border-t border-slate-200 text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg p-2.5">
                            <i class="fa-solid fa-circle-check mr-1"></i> หลังอนุมัติ ผู้ใช้จะสามารถล็อกอินเข้าใช้งานเมนูเริ่มต้น (<b>แคตตาล็อก</b> และ <b>คู่มือ</b>) ได้ทันที และสามารถกด "แก้ไข" เพื่อเพิ่มสิทธิ์เมนูอื่นได้ภายหลัง
                        </div>
                    </div>
                `,
                icon: 'question',
                showCancelButton: true,
                confirmButtonText: '<i class="fa-solid fa-check mr-1.5"></i> ยืนยันอนุมัติเข้าใช้งาน',
                cancelButtonText: 'ยกเลิก',
                confirmButtonColor: '#059669',
                cancelButtonColor: '#94a3b8',
                reverseButtons: true,
                showLoaderOnConfirm: true,
                customClass: {
                    popup: 'rounded-2xl shadow-2xl',
                    confirmButton: 'rounded-xl font-bold text-xs px-4 py-2.5',
                    cancelButton: 'rounded-xl font-semibold text-xs px-4 py-2.5'
                },
                preConfirm: () => {
                    return fetch(API_URL, {
                        method: 'POST',
                        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                        body: JSON.stringify({
                            action: 'approveUserByAdmin',
                            payload: {
                                requesterEmail: currentUser.email,
                                targetEmail: targetUser.email
                            }
                        })
                    }).then(res => res.json()).then(resData => {
                        if (resData.status !== 'success') {
                            throw new Error(resData.message || 'อนุมัติสมาชิกไม่สำเร็จ');
                        }
                        return resData;
                    }).catch(err => {
                        Swal.showValidationMessage(`<i class="fa-solid fa-circle-exclamation mr-1.5"></i>${err.message}`);
                    });
                },
                allowOutsideClick: () => !Swal.isLoading()
            }).then((result) => {
                if (result.isConfirmed) {
                    showToast(`อนุมัติบัญชี ${targetUser.fullName} เรียบร้อยแล้ว`, 'success');
                    fetchAndRenderUsersList();
                }
            });
        }
        window.approveUserByAdmin = approveUserByAdmin;

        function rejectPendingUserByAdmin(targetEmail) {
            if (!isLoggedIn || !currentUser || currentUser.role !== 'ADMIN') {
                showToast('เฉพาะ ADMIN เท่านั้นที่สามารถปฏิเสธ/ลบคำขอสมัครได้', 'error');
                return;
            }
            const targetUser = (allFetchedUsers || []).find(u => String(u.email || '').toLowerCase() === String(targetEmail || '').toLowerCase());
            if (!targetUser) {
                showToast('ไม่พบข้อมูลผู้สมัครในระบบ', 'error');
                return;
            }

            Swal.fire({
                title: 'ปฏิเสธและลบคำขอสมัคร?',
                html: `
                    <div class="text-left text-xs space-y-1.5 bg-rose-50 border border-rose-200 rounded-xl p-3.5 text-rose-800">
                        <div><b>ชื่อ-นามสกุล:</b> ${escapeHTML(targetUser.fullName)}</div>
                        <div><b>แผนก:</b> ${escapeHTML(targetUser.department || '-')}</div>
                        <div><b>อีเมล:</b> <span class="font-mono">${escapeHTML(targetUser.email)}</span></div>
                        <div class="pt-1.5 text-[11px] text-rose-600">บัญชีนี้จะถูกลบออกจากระบบทันทีและไม่สามารถเข้าสู่ระบบได้</div>
                    </div>
                `,
                icon: 'warning',
                showCancelButton: true,
                confirmButtonText: '<i class="fa-solid fa-trash-can mr-1.5"></i> ปฏิเสธและลบทิ้ง',
                cancelButtonText: 'ยกเลิก',
                confirmButtonColor: '#dc2626',
                cancelButtonColor: '#94a3b8',
                reverseButtons: true,
                showLoaderOnConfirm: true,
                customClass: {
                    popup: 'rounded-2xl shadow-2xl',
                    confirmButton: 'rounded-xl font-bold text-xs px-4 py-2.5',
                    cancelButton: 'rounded-xl font-semibold text-xs px-4 py-2.5'
                },
                preConfirm: () => {
                    return fetch(API_URL, {
                        method: 'POST',
                        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                        body: JSON.stringify({
                            action: 'deleteUserByAdmin',
                            payload: {
                                requesterEmail: currentUser.email,
                                targetEmail: targetUser.email
                            }
                        })
                    }).then(res => res.json()).then(resData => {
                        if (resData.status !== 'success') {
                            throw new Error(resData.message || 'ลบคำขอสมัครไม่สำเร็จ');
                        }
                        return resData;
                    }).catch(err => {
                        Swal.showValidationMessage(`<i class="fa-solid fa-circle-exclamation mr-1.5"></i>${err.message}`);
                    });
                },
                allowOutsideClick: () => !Swal.isLoading()
            }).then((result) => {
                if (result.isConfirmed) {
                    showToast(`ลบคำขอสมัครของ ${targetUser.fullName} เรียบร้อยแล้ว`, 'info');
                    fetchAndRenderUsersList();
                }
            });
        }
        window.rejectPendingUserByAdmin = rejectPendingUserByAdmin;

        function resetUserPasswordByAdmin(targetEmail) {
            if (!isLoggedIn || !currentUser || currentUser.role !== 'ADMIN') {
                showToast('เฉพาะ ADMIN เท่านั้นที่สามารถรีเซตรหัสผ่านได้', 'error');
                return;
            }
            const targetUser = (allFetchedUsers || []).find(u => String(u.email || '').toLowerCase() === String(targetEmail || '').toLowerCase());
            if (!targetUser) {
                showToast('ไม่พบข้อมูลผู้ใช้งาน', 'error');
                return;
            }
            if (targetUser.email === 'nakyeet@gmail.com') {
                showToast('ไม่สามารถรีเซตรหัสผ่านผู้สร้างระบบได้', 'error');
                return;
            }

            Swal.fire({
                title: 'ยืนยันการรีเซตรหัสผ่าน?',
                html: `
                    <div class="text-left text-xs space-y-2.5 bg-slate-50 border border-slate-200 rounded-xl p-3.5 mt-1">
                        <div><span class="text-slate-500">ชื่อผู้ใช้งาน:</span> <b class="text-slate-800">${escapeHTML(targetUser.fullName)}</b></div>
                        <div><span class="text-slate-500">อีเมล:</span> <span class="font-mono text-slate-700">${escapeHTML(targetUser.email)}</span></div>
                        <div class="pt-2 border-t border-slate-200 text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-2.5">
                            <i class="fa-solid fa-key mr-1"></i> รหัสผ่านจะถูกรีเซตเป็น <b class="font-mono text-sm px-1.5 py-0.5 bg-white border border-amber-300 rounded">0000</b><br>
                            <span class="text-[11px] text-amber-600 mt-1 block">เมื่อผู้ใช้เข้าสู่ระบบด้วยรหัสผ่าน 0000 ระบบจะให้ตั้งรหัสผ่านใหม่ทันที</span>
                        </div>
                    </div>
                `,
                icon: 'warning',
                showCancelButton: true,
                confirmButtonText: '<i class="fa-solid fa-key mr-1.5"></i> ยืนยันรีเซตเป็น 0000',
                cancelButtonText: 'ยกเลิก',
                confirmButtonColor: '#d97706',
                cancelButtonColor: '#94a3b8',
                reverseButtons: true,
                showLoaderOnConfirm: true,
                customClass: {
                    popup: 'rounded-2xl shadow-2xl',
                    confirmButton: 'rounded-xl font-bold text-xs px-4 py-2.5',
                    cancelButton: 'rounded-xl font-semibold text-xs px-4 py-2.5'
                },
                preConfirm: () => {
                    return fetch(API_URL, {
                        method: 'POST',
                        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                        body: JSON.stringify({
                            action: 'resetUserPasswordByAdmin',
                            payload: {
                                requesterEmail: currentUser.email,
                                targetEmail: targetUser.email
                            }
                        })
                    }).then(res => res.json()).then(resData => {
                        if (resData.status !== 'success') {
                            throw new Error(resData.message || 'รีเซตรหัสผ่านไม่สำเร็จ');
                        }
                        return resData;
                    }).catch(err => {
                        Swal.showValidationMessage(`<i class="fa-solid fa-circle-exclamation mr-1.5"></i>${err.message}`);
                    });
                },
                allowOutsideClick: () => !Swal.isLoading()
            }).then((result) => {
                if (result.isConfirmed) {
                    Swal.fire({
                        icon: 'success',
                        title: 'รีเซตรหัสผ่านสำเร็จ!',
                        html: `
                            <div class="text-xs text-slate-600 space-y-1.5">
                                <p>รีเซตรหัสผ่านของ <b>${escapeHTML(targetUser.fullName)}</b> เรียบร้อยแล้ว</p>
                                <p>รหัสผ่านชั่วคราวคือ <b class="font-mono text-base text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded-lg">0000</b></p>
                                <p class="text-[11px] text-slate-500">กรุณาแจ้งให้ผู้ใช้เข้าสู่ระบบด้วยรหัสนี้และตั้งรหัสผ่านใหม่</p>
                            </div>
                        `,
                        confirmButtonText: 'ตกลง',
                        confirmButtonColor: '#059669',
                        customClass: { popup: 'rounded-2xl' }
                    });
                    fetchAndRenderUsersList();
                }
            });
        }
        window.resetUserPasswordByAdmin = resetUserPasswordByAdmin;

        function editUserRoleAndPrice(targetEmail) {
            const targetUser = allFetchedUsers.find(u => String(u.email).toLowerCase() === String(targetEmail).toLowerCase()) || {};
            const currentRole = targetUser.role || 'user';
            const currentPriceLevel = targetUser.priceLevel || 'A';
            const currentUserType = targetUser.userType || 'insource';
            const canApproveVal = (targetUser.canApprove === true || targetUser.canApprove === 'true');
            const isNonAdminManager = (currentRole !== 'ADMIN' && currentRole !== 'Manager');
            const initialAllowedViews = Array.isArray(targetUser.allowedViews) && targetUser.allowedViews.length > 0
                ? targetUser.allowedViews
                : (ROLE_PERMISSIONS[currentRole] || ['view-catalog', 'view-manual']);

            const isChecked = (viewId) => initialAllowedViews.includes(viewId) ? 'checked' : '';

            Swal.fire({
                title: 'แก้ไขสิทธิ์และระดับราคาสมาชิก',
                html: `
                    <div class="space-y-4 text-left mt-1 text-xs">
                        <div class="bg-slate-50 p-3 rounded-xl border border-gray-150 flex gap-2.5 items-center mb-1">
                            <div class="w-8 h-8 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center flex-shrink-0">
                                <i class="fa-solid fa-user"></i>
                            </div>
                            <div class="min-w-0">
                                <p class="text-[10px] text-gray-400">ชื่อผู้ใช้: <span class="font-bold text-gray-700">${escapeHTML(targetUser.fullName || '')}</span></p>
                                <p class="font-mono font-bold text-slate-700 truncate">${escapeHTML(targetEmail)}</p>
                            </div>
                        </div>

                        <div>
                            <label class="block font-semibold text-gray-600 mb-1.5">สิทธิ์การใช้งาน (User Role)</label>
                            <select id="swal-edit-role" class="w-full px-3 py-2 border border-gray-300 rounded-xl text-xs text-gray-800 bg-white cursor-pointer shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500/50 focus:border-blue-500">
                                <option value="user" ${currentRole === 'user' ? 'selected' : ''}>user (สมาชิกทั่วไป)</option>
                                <option value="Technician" ${currentRole === 'Technician' ? 'selected' : ''}>Technician (ช่างเทคนิค)</option>
                                <option value="Manager" ${currentRole === 'Manager' ? 'selected' : ''}>Manager (ผู้บริหารจัดการ - คลัง & ประวัติ)</option>
                                <option value="ADMIN" ${currentRole === 'ADMIN' ? 'selected' : ''}>ADMIN (ผู้ดูแลระบบสูงสุด)</option>
                            </select>
                        </div>

                        <div id="swal-user-type-box" class="${isNonAdminManager ? '' : 'hidden'}">
                            <label class="block font-semibold text-gray-600 mb-1.5">ประเภทบุคคล (Personnel Type)</label>
                            <select id="swal-edit-user-type" class="w-full px-3 py-2 border border-gray-300 rounded-xl text-xs text-gray-800 bg-white cursor-pointer shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500/50 focus:border-blue-500">
                                <option value="insource" ${(currentUserType || 'insource') === 'insource' ? 'selected' : ''}>Insource (บุคลากรภายใน)</option>
                                <option value="outsource" ${(currentUserType || 'insource') === 'outsource' ? 'selected' : ''}>Outsource (บุคลากรภายนอก)</option>
                            </select>
                        </div>

                        <!-- Menu Permissions Checklist Section -->
                        <div class="border border-blue-150 rounded-xl p-3 bg-blue-50/40">
                            <div class="flex items-center justify-between mb-1.5">
                                <label class="block font-bold text-gray-800 text-xs">
                                    <i class="fa-solid fa-layer-group text-blue-600 mr-1"></i> เมนูที่อนุญาตให้เข้าถึง (Menu Access)
                                </label>
                                <div class="flex gap-1" id="swal-preset-buttons">
                                    <button type="button" onclick="window.setMenuPreset('basic')" class="text-[9px] px-2 py-0.5 rounded bg-blue-100 text-blue-700 hover:bg-blue-200 font-semibold transition" title="แคตตาล็อก + คู่มือ">เริ่มต้น</button>
                                    <button type="button" onclick="window.setMenuPreset('pos')" class="text-[9px] px-2 py-0.5 rounded bg-emerald-100 text-emerald-700 hover:bg-emerald-200 font-semibold transition" title="+ระบบเบิกจ่าย & ประวัติ">+เบิกจ่าย</button>
                                    <button type="button" onclick="window.setMenuPreset('all')" class="text-[9px] px-2 py-0.5 rounded bg-purple-100 text-purple-700 hover:bg-purple-200 font-semibold transition" title="เลือกทุกเมนู">ทั้งหมด</button>
                                </div>
                            </div>
                            <p class="text-[10px] text-gray-500 mb-2.5">กำหนดเมนูที่ผู้ใช้นี้สามารถมองเห็นและเปิดใช้งานได้:</p>
                            
                            <div id="swal-menu-checkboxes-grid" class="grid grid-cols-2 gap-2 text-xs">
                                <label class="flex items-center gap-2 p-2 rounded-lg bg-white border border-gray-200 hover:bg-blue-50/70 cursor-pointer transition select-none">
                                    <input type="checkbox" name="swal-allowed-view" value="view-catalog" ${isChecked('view-catalog')} class="rounded text-blue-600 focus:ring-blue-500">
                                    <span class="font-medium text-gray-700 text-[11px]"><i class="fa-solid fa-box-open text-blue-500 mr-1"></i>แคตตาล็อก</span>
                                </label>
                                <label class="flex items-center gap-2 p-2 rounded-lg bg-white border border-gray-200 hover:bg-blue-50/70 cursor-pointer transition select-none">
                                    <input type="checkbox" name="swal-allowed-view" value="view-manual" ${isChecked('view-manual')} class="rounded text-blue-600 focus:ring-blue-500">
                                    <span class="font-medium text-gray-700 text-[11px]"><i class="fa-solid fa-book text-purple-500 mr-1"></i>คู่มือการใช้งาน</span>
                                </label>
                                <label class="flex items-center gap-2 p-2 rounded-lg bg-white border border-gray-200 hover:bg-blue-50/70 cursor-pointer transition select-none">
                                    <input type="checkbox" name="swal-allowed-view" value="view-pos" ${isChecked('view-pos')} class="rounded text-blue-600 focus:ring-blue-500">
                                    <span class="font-medium text-gray-700 text-[11px]"><i class="fa-solid fa-calculator text-amber-500 mr-1"></i>ระบบเบิกจ่าย (POS)</span>
                                </label>
                                <label class="flex items-center gap-2 p-2 rounded-lg bg-white border border-gray-200 hover:bg-blue-50/70 cursor-pointer transition select-none">
                                    <input type="checkbox" name="swal-allowed-view" value="view-transactions" ${isChecked('view-transactions')} class="rounded text-blue-600 focus:ring-blue-500">
                                    <span class="font-medium text-gray-700 text-[11px]"><i class="fa-solid fa-receipt text-slate-500 mr-1"></i>ประวัติการเบิกจ่าย</span>
                                </label>
                                <label class="flex items-center gap-2 p-2 rounded-lg bg-white border border-gray-200 hover:bg-blue-50/70 cursor-pointer transition select-none">
                                    <input type="checkbox" name="swal-allowed-view" value="view-restock" ${isChecked('view-restock')} class="rounded text-blue-600 focus:ring-blue-500">
                                    <span class="font-medium text-gray-700 text-[11px]"><i class="fa-solid fa-boxes-stacked text-sky-500 mr-1"></i>เติมสต็อกอะไหล่</span>
                                </label>
                                <label class="flex items-center gap-2 p-2 rounded-lg bg-white border border-gray-200 hover:bg-blue-50/70 cursor-pointer transition select-none">
                                    <input type="checkbox" name="swal-allowed-view" value="view-report" ${isChecked('view-report')} class="rounded text-blue-600 focus:ring-blue-500">
                                    <span class="font-medium text-gray-700 text-[11px]"><i class="fa-solid fa-chart-pie text-emerald-500 mr-1"></i>รายงาน (Report)</span>
                                </label>
                                <label class="flex items-center gap-2 p-2 rounded-lg bg-white border border-gray-200 hover:bg-blue-50/70 cursor-pointer transition select-none col-span-2">
                                    <input type="checkbox" name="swal-allowed-view" value="view-settings" ${isChecked('view-settings')} class="rounded text-blue-600 focus:ring-blue-500">
                                    <span class="font-medium text-gray-700 text-[11px]"><i class="fa-solid fa-cog text-gray-500 mr-1"></i>ตั้งค่าระบบ (ข้อมูลส่วนตัว/ระบบ)</span>
                                </label>
                            </div>
                            <div id="swal-admin-menu-note" class="hidden mt-2 p-2 rounded-lg bg-purple-100/70 text-purple-800 text-[10px]">
                                <i class="fa-solid fa-info-circle mr-1"></i> สิทธิ์ ADMIN สามารถเข้าถึงได้ทุกเมนูโดยอัตโนมัติ
                            </div>
                        </div>

                        <div class="bg-amber-50/60 p-3 rounded-xl border border-amber-200/80">
                            <div class="flex items-center justify-between">
                                <div class="pr-2">
                                    <label for="swal-edit-can-approve" class="block font-bold text-gray-800 text-xs mb-0.5 cursor-pointer">
                                        <i class="fa-solid fa-stamp text-amber-600 mr-1"></i> สิทธิ์อนุมัติเอกสาร (Document Approver)
                                    </label>
                                    <p class="text-[10px] text-gray-500 leading-tight">ติ๊กเปิดเพื่อให้ผู้ใช้นี้สามารถกดอนุมัติเอกสารหรือใบเบิกในระบบได้</p>
                                </div>
                                <label class="relative inline-flex items-center cursor-pointer select-none flex-shrink-0">
                                    <input type="checkbox" id="swal-edit-can-approve" ${canApproveVal ? 'checked' : ''} class="sr-only peer">
                                    <div class="w-10 h-5 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-emerald-500 shadow-inner"></div>
                                </label>
                            </div>
                        </div>

                        <div>
                            <label class="block font-semibold text-gray-600 mb-1.5">ระดับราคาสินค้าที่ได้รับ (Price Tier)</label>
                            <select id="swal-edit-price" class="w-full px-3 py-2 border border-gray-300 rounded-xl text-xs text-gray-800 bg-white cursor-pointer shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500/50 focus:border-blue-500">
                                <option value="A" ${currentPriceLevel === 'A' ? 'selected' : ''}>ระดับ A (ราคากลาง / Standard)</option>
                                <option value="B" ${currentPriceLevel === 'B' ? 'selected' : ''}>ระดับ B (ราคาตัวแทน / Agent)</option>
                                <option value="C" ${currentPriceLevel === 'C' ? 'selected' : ''}>ระดับ C (ราคาในเครือ / Affiliate)</option>
                                <option value="COST" ${currentPriceLevel === 'COST' ? 'selected' : ''}>ระดับ COST (ราคาต้นทุน / Cost)</option>
                            </select>
                        </div>
                    </div>
                `,
                confirmButtonText: 'บันทึกการแก้ไข',
                confirmButtonColor: '#10b981',
                showCancelButton: true,
                cancelButtonText: 'ยกเลิก',
                cancelButtonColor: '#6b7280',
                reverseButtons: true,
                customClass: {
                    popup: 'rounded-2xl',
                    confirmButton: 'rounded-xl font-semibold !text-xs',
                    cancelButton: 'rounded-xl font-semibold !text-xs',
                },
                didOpen: () => {
                    window.setMenuPreset = function(preset) {
                        const checkboxes = document.querySelectorAll('input[name="swal-allowed-view"]');
                        checkboxes.forEach(cb => {
                            if (preset === 'basic') {
                                cb.checked = (cb.value === 'view-catalog' || cb.value === 'view-manual');
                            } else if (preset === 'pos') {
                                cb.checked = (cb.value === 'view-catalog' || cb.value === 'view-manual' || cb.value === 'view-pos' || cb.value === 'view-transactions');
                            } else if (preset === 'all') {
                                cb.checked = true;
                            }
                        });
                    };

                    const roleSelect = document.getElementById('swal-edit-role');
                    const typeBox = document.getElementById('swal-user-type-box');
                    const adminNote = document.getElementById('swal-admin-menu-note');
                    const updateRoleUI = () => {
                        const selected = roleSelect.value;
                        if (selected === 'ADMIN' || selected === 'Manager') {
                            if (typeBox) typeBox.classList.add('hidden');
                        } else {
                            if (typeBox) typeBox.classList.remove('hidden');
                        }
                        if (selected === 'ADMIN') {
                            if (adminNote) adminNote.classList.remove('hidden');
                            window.setMenuPreset('all');
                        } else {
                            if (adminNote) adminNote.classList.add('hidden');
                        }
                    };

                    if (roleSelect) {
                        roleSelect.addEventListener('change', updateRoleUI);
                        updateRoleUI();
                    }
                },
                preConfirm: () => {
                    const newRole = document.getElementById('swal-edit-role').value;
                    const newPrice = document.getElementById('swal-edit-price').value;
                    const typeSelect = document.getElementById('swal-edit-user-type');
                    const newUserType = (newRole === 'ADMIN' || newRole === 'Manager')
                        ? 'insource'
                        : (typeSelect ? typeSelect.value : 'insource');
                    const newCanApprove = document.getElementById('swal-edit-can-approve')?.checked || false;
                    const allowedCheckboxes = document.querySelectorAll('input[name="swal-allowed-view"]:checked');
                    const newAllowedViews = Array.from(allowedCheckboxes).map(cb => cb.value);
                    return { newRole, newPrice, newUserType, newCanApprove, newAllowedViews };
                }
            }).then(async (result) => {
                if (result.isConfirmed) {
                    showLoading("กำลังปรับปรุงข้อมูลสิทธิ์สมาชิก...");
                    try {
                        const res = await fetch(API_URL, {
                            method: 'POST',
                            body: JSON.stringify({
                                action: 'updateUserByAdmin',
                                payload: {
                                    requesterEmail: currentUser.email,
                                    targetEmail: targetEmail,
                                    newRole: result.value.newRole,
                                    newPriceLevel: result.value.newPrice,
                                    newUserType: result.value.newUserType,
                                    canApprove: result.value.newCanApprove,
                                    allowedViews: result.value.newAllowedViews
                                }
                            })
                        });
                        const resData = await res.json();
                        hideLoading();
                        
                        if (resData.status === 'success') {
                            showToast("แก้ไขข้อมูลสิทธิ์และระดับราคาสำเร็จ", "success");
                            if (targetUser) {
                                targetUser.role = result.value.newRole;
                                targetUser.priceLevel = result.value.newPrice;
                                targetUser.userType = result.value.newUserType;
                                targetUser.canApprove = result.value.newCanApprove;
                                targetUser.allowedViews = result.value.newAllowedViews;
                            }
                            if (currentUser && String(currentUser.email).toLowerCase() === String(targetEmail).toLowerCase()) {
                                currentUser.role = result.value.newRole;
                                currentUser.priceLevel = result.value.newPrice;
                                currentUser.userType = result.value.newUserType;
                                currentUser.canApprove = result.value.newCanApprove;
                                currentUser.allowedViews = result.value.newAllowedViews;
                                sessionStorage.setItem('currentUser', JSON.stringify(currentUser));
                                updateUserUI();
                            }
                            fetchAndRenderUsersList();
                        } else {
                            showToast(resData.message || "ล้มเหลว", "error");
                        }
                    } catch (err) {
                        hideLoading();
                        console.error(err);
                        showToast("เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์", "error");
                    }
                }
            });
        }

        function deleteUserByAdmin(targetEmail) {
            confirmAction(`คุณต้องการลบผู้ใช้งาน "${targetEmail}" ออกจากระบบใช่หรือไม่?\nการดำเนินการนี้ไม่สามารถย้อนคืนได้`, async () => {
                showLoading("กำลังลบผู้ใช้งาน...");
                try {
                    const res = await fetch(API_URL, {
                        method: 'POST',
                        body: JSON.stringify({
                            action: 'deleteUserByAdmin',
                            payload: {
                                requesterEmail: currentUser.email,
                                targetEmail: targetEmail
                            }
                        })
                    });
                    const resData = await res.json();
                    hideLoading();
                    
                    if (resData.status === 'success') {
                        showToast("ลบผู้ใช้สำเร็จ", "success");
                        fetchAndRenderUsersList();
                    } else {
                        showToast(resData.message || "ล้มเหลว", "error");
                    }
                } catch (err) {
                    hideLoading();
                    console.error(err);
                    showToast("เชื่อมต่อเซิร์ฟเวอร์ล้มเหลว", "error");
                }
            }, { loadingText: 'กำลังลบผู้ใช้งาน...' });
        }

        function closeConfirmModal() { Swal.close(); }

        async function initDatabase() {
            showLoading('กำลังตรวจสอบโครงสร้างฐานข้อมูล...');
            try {
                let res = await fetch(API_URL, { method: 'POST', body: JSON.stringify({ action: 'initDatabase' }) });
                let result = await res.json();
                showToast(result.message, result.status);
            } catch (error) { showToast('การเชื่อมต่อล้มเหลว', 'error'); }
            hideLoading();
        }

        // LS_CACHE_KEY is defined globally at top of file
        let isFirebaseListenerInitialized = false;
        let firebaseListenerPromise = null;
        let resolveFirstFetch = null;

        async function fetchData(forceRefresh = false) {
            // 1. ดึงข้อมูลจาก Cache ใน LocalStorage ขึ้นมาแสดงก่อนทันทีใน 0 ms
            let hasLoadedFromCache = false;
            try {
                const raw = localStorage.getItem(LS_CACHE_KEY);
                if (raw) {
                    const cached = JSON.parse(raw);
                    const hasData = cached.data
                        && Array.isArray(cached.data.products)
                        && cached.data.products.length > 0;
                    if (hasData) {
                        db = cached.data;
                        currentLastUpdated = cached.lastUpdated || 0;
                        updateAllViews();
                        hasLoadedFromCache = true;
                    }
                }
            } catch (e) {
                try { localStorage.removeItem(LS_CACHE_KEY); } catch(_) {}
            }

            // 2. ถ้ามี forceRefresh หรือยังไม่มีข้อมูลในแคช ให้แสดง loading
            const hasNoData = !db || !db.products || db.products.length === 0;
            if (forceRefresh || hasNoData) {
                showLoading('กำลังซิงค์ข้อมูลระบบ...');
            }

            // 3. เริ่มต้นเปิด Smart Sync & Granular Real-time Listeners
            if (!isFirebaseListenerInitialized) {
                isFirebaseListenerInitialized = true;
                
                firebaseListenerPromise = new Promise(async (resolve, reject) => {
                    resolveFirstFetch = resolve;
                    try {
                        // เช็ค timestamp การอัปเดตล่าสุดจาก Firebase (ใช้เน็ตแค่ 8 Bytes!)
                        let serverLastUpdated = 0;
                        try {
                            const snap = await firebase.database().ref('appData/lastUpdated').get();
                            serverLastUpdated = Number(snap.val()) || 0;
                        } catch(e) {}

                        const isCacheValid = hasLoadedFromCache && currentLastUpdated && (currentLastUpdated === serverLastUpdated) && !forceRefresh;

                        if (!isCacheValid || hasNoData) {
                            console.log("[Firebase Smart Sync] Cache missing or updated. Fetching full dataset once...");
                            await reloadFullDataFromFirebase(serverLastUpdated);
                        } else {
                            console.log("[Firebase Smart Sync] Cache is fresh (0 bytes downloaded for catalog).");
                        }

                        // เปิดการดักฟังเฉพาะจุด (Granular Listeners) แบบ Deferred เพื่อให้หน้าเว็บโหลดเสร็จสมบูรณ์และแท็บหยุดหมุนทันที
                        setTimeout(() => {
                            setupGranularFirebaseListeners();
                        }, 500);
                    } catch (err) {
                        console.error("Firebase Smart Listener Setup Error:", err);
                        await _fetchFromBackupServer();
                    } finally {
                        if (resolveFirstFetch) {
                            resolveFirstFetch();
                            resolveFirstFetch = null;
                        }
                        hideLoading();
                    }
                });
            } else {
                if (forceRefresh) {
                    await reloadFullDataFromFirebase();
                    hideLoading();
                    showToast('ข้อมูลเป็นปัจจุบันแล้ว');
                }
            }

            if (firebaseListenerPromise) {
                await firebaseListenerPromise;
            }
        }

        async function reloadFullDataFromFirebase(knownTimestamp = null) {
            if (isReloadingFullData) {
                if (knownTimestamp) pendingReloadTimestamp = knownTimestamp;
                console.log("[reloadFullDataFromFirebase] Already reloading, queued next reload.");
                return;
            }
            isReloadingFullData = true;
            try {
                const [appDataSnap, mappingsSnap, lotsSnap, usersSnap] = await Promise.all([
                    firebase.database().ref('appData').get(),
                    firebase.database().ref('mappings').get(),
                    firebase.database().ref('lots').get(),
                    firebase.database().ref('users').get()
                ]);

                const appDataNode = appDataSnap.val() || {};
                const mappingsVal = mappingsSnap.val();
                const lotsVal = lotsSnap.val();
                const allUsers = ensureArray(usersSnap.val());
                const approvers = allUsers.filter(u => !!u.canApprove).map(u => ({
                    fullName: u.fullName || "",
                    email: u.email || "",
                    department: u.department || "",
                    role: u.role || "User"
                }));

                const consolidated = {
                    products: ensureArray(appDataNode.products),
                    machines: ensureArray(appDataNode.machines),
                    mappings: ensureArray((mappingsVal && Object.keys(mappingsVal).length > 0) ? mappingsVal : appDataNode.mappings),
                    settings: appDataNode.settings || {},
                    manuals: ensureArray(appDataNode.manuals),
                    lots: ensureArray((lotsVal && Object.keys(lotsVal).length > 0) ? lotsVal : appDataNode.lots),
                    approvers: approvers
                };

                if (consolidated.products && consolidated.products.length > 0) {
                    db = consolidated;
                    if (knownTimestamp) {
                        currentLastUpdated = knownTimestamp;
                    } else {
                        try {
                            const snap = await firebase.database().ref('appData/lastUpdated').get();
                            currentLastUpdated = Number(snap.val()) || Date.now();
                        } catch(_) {
                            currentLastUpdated = Date.now();
                        }
                    }
                    invalidateLocalCache();
                    updateAllViews();
                } else {
                    console.warn("Firebase ยังไม่มีข้อมูล กำลังดึงข้อมูลจาก Google Apps Script Backup...");
                    await _fetchFromBackupServer();
                }
            } catch(e) {
                console.error("reloadFullDataFromFirebase error:", e);
                await _fetchFromBackupServer();
            } finally {
                isReloadingFullData = false;
                if (pendingReloadTimestamp !== null) {
                    const nextTs = pendingReloadTimestamp;
                    pendingReloadTimestamp = null;
                    reloadFullDataFromFirebase(nextTs);
                }
            }
        }

        function setupGranularFirebaseListeners() {
            // 1. ดักฟังเฉพาะสินค้าที่เปลี่ยน (ส่งข้อมูลเฉพาะสินค้านั้น ~300 bytes แทนที่จะส่งทั้ง 570 KB)
            firebase.database().ref('appData/products').on('child_changed', (snap) => {
                if (window.isBulkErpSyncing) return;
                const updated = snap.val();
                if (!updated || !updated.id || !db || !Array.isArray(db.products)) return;
                const snapKeyNum = Number(snap.key);
                const pId = String(updated.id).trim();
                let idx = (!isNaN(snapKeyNum) && db.products[snapKeyNum] && String(db.products[snapKeyNum].id).trim() === pId)
                    ? snapKeyNum
                    : db.products.findIndex(p => p && String(p.id).trim() === pId);
                if (idx !== -1) {
                    db.products[idx] = updated;
                } else {
                    db.products.push(updated);
                }
                invalidateLocalCache();
                scheduleUpdateViews();
            });

            // 2. ดักฟังเครื่องจักรที่เปลี่ยน (~200 bytes)
            firebase.database().ref('appData/machines').on('child_changed', (snap) => {
                const updated = snap.val();
                if (!updated || !updated.id || !db || !Array.isArray(db.machines)) return;
                const mId = String(updated.id).trim();
                const idx = db.machines.findIndex(m => String(m.id).trim() === mId);
                if (idx !== -1) {
                    db.machines[idx] = updated;
                } else {
                    db.machines.push(updated);
                }
                invalidateLocalCache();
                scheduleUpdateViews();
            });

            // 3. ดักฟังการตั้งค่า (~50 bytes)
            firebase.database().ref('appData/settings').on('value', (snap) => {
                const newSettings = snap.val();
                if (newSettings && db) {
                    db.settings = newSettings;
                    invalidateLocalCache();
                    scheduleUpdateViews();
                }
            });

            // 3.5 ดักฟังการจับคู่เครื่องจักร-อะไหล่ (mappings) แบบ Real-time
            firebase.database().ref('mappings').on('value', (snap) => {
                const newMappings = ensureArray(snap.val());
                if (db) {
                    db.mappings = newMappings;
                    invalidateLocalCache();
                    scheduleUpdateViews();
                }
            });

            // 4. ดักฟังกรณีมีคนกด Sync ทั้งหมดจาก Google Sheets (ใช้เน็ตเพียง 8 bytes ในการแจ้งเตือน)
            firebase.database().ref('appData/lastUpdated').on('value', async (snap) => {
                const serverTs = Number(snap.val()) || 0;
                if (!serverTs || !currentLastUpdated || serverTs <= currentLastUpdated) {
                    return;
                }

                // หากเครื่องนี้เป็นคนกด Sync จาก Google Sheet หรือ ERP เอง มี Loading Modal & แจ้งเตือนของตัวเองอยู่แล้ว
                if (isSyncingFromGoogleSheets || window.isBulkErpSyncing) {
                    currentLastUpdated = serverTs;
                    return;
                }

                // Debounce ป้องกันกรณี Google Apps Script บันทึก lastUpdated รัวๆ หลายครั้ง (รอให้จบชุด 1.5 วินาที)
                clearTimeout(syncRealtimeDebounceTimer);
                syncRealtimeDebounceTimer = setTimeout(async () => {
                    if (isSyncingFromGoogleSheets) {
                        currentLastUpdated = serverTs;
                        return;
                    }
                    if (serverTs <= currentLastUpdated) return;

                    console.log("[Firebase Realtime] Full sync triggered from Google Sheets. Reloading data...");
                    currentLastUpdated = serverTs;

                    const now = Date.now();
                    if (now - lastRealtimeNotificationTs > 10000) {
                        lastRealtimeNotificationTs = now;
                        showToast('กำลังอัปเดตข้อมูลล่าสุดจาก Google Sheet...', 'info');
                    }

                    await reloadFullDataFromFirebase(serverTs);
                    showToast('อัปเดตข้อมูลจาก Google Sheet เรียบร้อยแล้ว', 'success');
                }, 1500);
            });
        }

        async function _fetchFromBackupServer() {
            try {
                const res = await fetch(API_URL + '?action=getAppData', { method: 'GET' });
                if (!res.ok) throw new Error('HTTP ' + res.status);
                const data = await res.json();
                
                if (data && Array.isArray(data.products)) {
                    db = data;
                    invalidateLocalCache();
                    updateAllViews();
                } else {
                    throw new Error('ข้อมูลที่ได้รับไม่ถูกต้อง');
                }
            } catch (error) {
                showToast('ไม่สามารถดึงข้อมูลได้: ' + error.message, 'error');
            }
            hideLoading();
        }

        function updateAllViews() {

            // กรองเอาเฉพาะ mapping ที่มีเครื่องจักรและสินค้าอยู่จริงในระบบ ป้องกันข้อมูลไม่ตรงกันหลังการลบ
            if (db && Array.isArray(db.mappings)) {
                const machineIds = new Set(db.machines.map(m => String(m.id).trim()));
                const productIds = new Set(db.products.map(p => String(p.id).trim()));
                db.mappings = db.mappings.filter(m => 
                    machineIds.has(String(m.machine_id).trim()) && 
                    productIds.has(String(m.product_id).trim())
                );
            }
            
            // ซิงค์การตั้งค่าจากเซิร์ฟเวอร์
            if (db && db.settings) {
                isShowPriceBForGuest = db.settings.isShowPriceBForGuest === true;
                isShowPriceCForGuest = db.settings.isShowPriceCForGuest === true;
                
                const toggleB = document.getElementById('showGuestPriceBToggle');
                if (toggleB) toggleB.checked = isShowPriceBForGuest;
                
                const toggleC = document.getElementById('showGuestPriceCToggle');
                if (toggleC) toggleC.checked = isShowPriceCForGuest;
            }

            buildFilters();
            renderCatalog();
            renderMachineTable();
            renderEditProductTable();
            renderRestockTable();
            if (typeof filterMapMachines === 'function') {
                if (currentSelectedMachineForMapping) {
                    filterMapProducts();
                } else {
                    filterMapMachines();
                }
            } 
            renderMappingTable();
            renderPublicManualsTable();
            renderManageManualsTable();
            populateDatalists();
        }

        function populateDatalists() {
            if (!db) return;
            
            // 0. ประเภทอะไหล่ (Product Categories)
            const productCategories = [...new Set(db.products.map(p => p.category).filter(Boolean))].sort();
            const dlProdCategories = document.getElementById('list_product_categories');
            if (dlProdCategories) {
                dlProdCategories.innerHTML = productCategories.map(c => `<option value="${escapeHTML(c)}">`).join('');
            }
            
            // 1. กลุ่มสินค้า (Product Groups)
            const productGroups = [...new Set(db.products.map(p => p.group).filter(Boolean))].sort();
            const dlProdGroups = document.getElementById('list_product_groups');
            if (dlProdGroups) {
                dlProdGroups.innerHTML = productGroups.map(g => `<option value="${escapeHTML(g)}">`).join('');
            }
            
            // 2. กลุ่มเครื่องจักร (Machine Groups)
            const machineGroups = [...new Set(db.machines.map(m => m.group).filter(Boolean))].sort();
            const dlMachGroups = document.getElementById('list_machine_groups');
            if (dlMachGroups) {
                dlMachGroups.innerHTML = machineGroups.map(g => `<option value="${escapeHTML(g)}">`).join('');
            }
            
            // 3. ซัพพลายเออร์ (Suppliers)
            const productSuppliers = [...new Set(db.products.map(p => p.supplier).filter(Boolean))].sort();
            const dlProdSuppliers = document.getElementById('list_product_suppliers');
            if (dlProdSuppliers) {
                dlProdSuppliers.innerHTML = productSuppliers.map(s => `<option value="${escapeHTML(s)}">`).join('');
            }
            
            const machineSuppliers = [...new Set(db.machines.map(m => m.supplier).filter(Boolean))].sort();
            const dlMachSuppliers = document.getElementById('list_machine_suppliers');
            if (dlMachSuppliers) {
                dlMachSuppliers.innerHTML = machineSuppliers.map(s => `<option value="${escapeHTML(s)}">`).join('');
            }
            
            // 4. พื้นที่จัดเก็บ (Storage Area)
            const productStorages = [...new Set(db.products.map(p => p.storage).filter(Boolean))].sort();
            const dlProdStorages = document.getElementById('list_product_storages');
            if (dlProdStorages) {
                dlProdStorages.innerHTML = productStorages.map(s => `<option value="${escapeHTML(s)}">`).join('');
            }
            
            const machineStorages = [...new Set(db.machines.map(m => m.storage).filter(Boolean))].sort();
            const dlMachStorages = document.getElementById('list_machine_storages');
            if (dlMachStorages) {
                dlMachStorages.innerHTML = machineStorages.map(s => `<option value="${escapeHTML(s)}">`).join('');
            }
        }

        function buildFilters() {
            const mapCatSelect = document.getElementById('map_category_filter');
            if(mapCatSelect) {
                mapCatSelect.innerHTML = '<option value="all">-- ทุกประเภทอะไหล่ --</option>';
                const categories = [...new Set(db.products.map(p => p.category))].filter(c => c && c.trim() !== '');
                categories.sort();
                categories.forEach(c => mapCatSelect.insertAdjacentHTML('beforeend', `<option value="${escapeHTML(c)}">${escapeHTML(c)}</option>`));
            }

            const mapMachSelect = document.getElementById('filterMappingMachine');
            if (mapMachSelect) {
                mapMachSelect.innerHTML = '<option value="all">-- ทุกเครื่องจักร --</option>';
                db.machines.forEach(m => mapMachSelect.insertAdjacentHTML('beforeend', `<option value="${escapeHTML(m.id)}">${escapeHTML(m.id)} : ${escapeHTML(m.name)}</option>`));
            }

            catalogCategories = [...new Set(db.products.map(p => p.category))].filter(c => c && c.trim() !== '');
            catalogCategories.sort();
            catalogMachines = db.machines;
            
            if(!document.getElementById('filterCategory').value) document.getElementById('filterCategory').value = 'all';
            if(!document.getElementById('filterMachine').value) document.getElementById('filterMachine').value = 'all';
        }



// ==========================================
// Firebase Direct Backend Bypass Interceptor
// ==========================================

const originalFetch = window.fetch;

function syncToAppsScriptInBackground(action, payload) {
    if (typeof API_URL === 'undefined' || !API_URL) return;
    try {
        const fetchFn = (typeof originalFetch === 'function') ? originalFetch : window.fetch;
        fetchFn(API_URL, {
            method: 'POST',
            mode: 'no-cors',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify({ action: action, payload: payload })
        }).catch(e => console.warn(`[Background Sync] Apps Script ${action} warning:`, e));
    } catch (err) {
        console.warn(`[Background Sync] Apps Script ${action} invoke error:`, err);
    }
}

function withPromiseTimeout(promise, ms, timeoutMessage = 'หมดเวลาการเชื่อมต่อกับเซิร์ฟเวอร์ กรุณาลองใหม่อีกครั้ง') {
    return new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error(timeoutMessage)), ms);
        Promise.resolve(promise).then(
            val => { clearTimeout(timer); resolve(val); },
            err => { clearTimeout(timer); reject(err); }
        );
    });
}

function normalizeManualMachineIds(payload, oldEntry = null) {
    let rawIds = null;
    if (payload && Array.isArray(payload.machine_ids)) {
        rawIds = payload.machine_ids;
    } else if (payload && payload.machine_id !== undefined) {
        rawIds = payload.machine_id ? [payload.machine_id] : [];
    } else if (oldEntry) {
        if (Array.isArray(oldEntry.machine_ids)) rawIds = oldEntry.machine_ids;
        else if (oldEntry.machine_id) rawIds = [oldEntry.machine_id];
        else rawIds = [];
    } else {
        rawIds = [];
    }
    const unique = [];
    const seen = new Set();
    rawIds.forEach(item => {
        const s = String(item || '').trim();
        if (s && !seen.has(s)) {
            seen.add(s);
            unique.push(s);
        }
    });
    return unique;
}

function deduplicateManualsList(list) {
    const arr = ensureArray(list).filter(m => m && m.id);
    const map = new Map();
    for (const m of arr) {
        const key = String(m.id).trim();
        const prev = map.get(key);
        if (!prev) {
            map.set(key, m);
        } else {
            // ถ้ามีข้อมูลซ้ำ ให้เลือกรายการที่เป็นลิงก์ Google Drive (ไม่ใช่ Base64 ขนาดใหญ่)
            const prevIsBase64 = String(prev.file_url || '').startsWith('data:') ||
                (Array.isArray(prev.files) && prev.files.some(f => f && String(f.file_url || '').startsWith('data:')));
            const currIsBase64 = String(m.file_url || '').startsWith('data:') ||
                (Array.isArray(m.files) && m.files.some(f => f && String(f.file_url || '').startsWith('data:')));
            if (prevIsBase64 && !currIsBase64) {
                map.set(key, m);
            } else if (!prevIsBase64 && currIsBase64) {
                // keep prev (the clean Drive link)
            } else {
                map.set(key, m);
            }
        }
    }
    return Array.from(map.values());
}

async function uploadManualViaAppsScript(action, payload) {
    const fetchFn = (typeof originalFetch === 'function') ? originalFetch : window.fetch;
    if (typeof showLoading === 'function') {
        showLoading('กำลังอัพโหลดไฟล์ไปยัง Google Drive...');
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 120000); // 120 วินาที
    let resData;
    try {
        const res = await fetchFn(API_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify({ action: action, payload: payload }),
            signal: controller.signal
        });
        const text = await res.text();
        try {
            resData = JSON.parse(text);
        } catch (parseErr) {
            throw new Error('เซิร์ฟเวอร์ตอบกลับไม่ถูกต้อง กรุณาลองใหม่อีกครั้ง');
        }
    } catch (err) {
        if (err && err.name === 'AbortError') {
            throw new Error('หมดเวลาในการอัพโหลดไฟล์ (เกิน 2 นาที) กรุณาตรวจสอบขนาดไฟล์หรืออินเทอร์เน็ตแล้วลองใหม่');
        }
        throw err;
    } finally {
        clearTimeout(timer);
    }

    if (!resData || resData.status !== 'success') {
        throw new Error((resData && resData.message) || 'อัพโหลดไฟล์ไปยัง Google Drive ไม่สำเร็จ');
    }

    const returned = resData.data || {};
    const uploadedFiles = Array.isArray(returned.files) && returned.files.length > 0
        ? returned.files
        : (Array.isArray(payload.files) ? payload.files : []);
    const uploadedUrl = returned.file_url || (uploadedFiles.length > 0 ? uploadedFiles[0].file_url : '') || '';

    // ตรวจสอบว่าไม่หลงเหลือ Base64 ขนาดใหญ่ก่อนเขียนลง Firebase Realtime Database
    const stillHasBase64 = String(uploadedUrl).startsWith('data:') ||
        uploadedFiles.some(f => f && typeof f.file_url === 'string' && f.file_url.startsWith('data:'));
    if (stillHasBase64) {
        throw new Error('ไม่สามารถอัพโหลดไฟล์ขึ้น Google Drive ได้ (ไฟล์ไม่ได้ถูกแปลงเป็นลิงก์ Drive) กรุณาตรวจสอบสิทธิ์ Google Drive ใน Apps Script');
    }

    const targetId = String(returned.id || payload.id || ('MAN-' + String(Date.now()).slice(-6))).trim();
    const nowStr = new Date().toISOString().split('T')[0];

    const snapshot = await withPromiseTimeout(
        firebase.database().ref('appData/manuals').get(),
        20000,
        'หมดเวลาเชื่อมต่อฐานข้อมูล Firebase'
    );
    let manuals = deduplicateManualsList(snapshot.val());
    const idx = manuals.findIndex(m => String(m.id).trim() === targetId);
    const oldEntry = idx !== -1 ? manuals[idx] : {};

    const normalizedMachineIds = normalizeManualMachineIds(payload, oldEntry);

    const cleanEntry = {
        id: targetId,
        title: payload.title !== undefined ? payload.title : (oldEntry.title || ''),
        description: payload.description !== undefined ? payload.description : (oldEntry.description || ''),
        machine_ids: normalizedMachineIds,
        machine_id: normalizedMachineIds[0] || '',
        video_url: payload.video_url !== undefined ? payload.video_url : (oldEntry.video_url || ''),
        files: uploadedFiles,
        file_url: uploadedUrl,
        file_type: payload.file_type || (uploadedFiles.length > 0 ? uploadedFiles[0].file_type : (oldEntry.file_type || 'application/pdf')),
        uploaded_at: oldEntry.uploaded_at || nowStr,
        updated_at: nowStr
    };

    if (idx !== -1) {
        manuals[idx] = cleanEntry;
    } else {
        manuals.push(cleanEntry);
    }

    await withPromiseTimeout(
        firebase.database().ref('appData/manuals').set(manuals),
        20000,
        'หมดเวลาบันทึกข้อมูลคู่มือลง Firebase'
    );
    const newTs = Date.now();
    currentLastUpdated = newTs;
    await withPromiseTimeout(firebase.database().ref('appData/lastUpdated').set(newTs), 10000).catch(() => {});

    db.manuals = manuals;
    invalidateLocalCache();
    return { status: 'success', data: cleanEntry, message: resData.message || 'บันทึกคู่มือสำเร็จ' };
}

async function callAppsScript(action, payload) {
    // สำหรับ addManual / editManual ที่มีไฟล์ Base64 ใหม่: อัพโหลดขึ้น Google Drive ผ่าน Apps Script ก่อนเสมอ (ห้ามเก็บ Base64 ลง Firebase RTDB)
    if ((action === 'addManual' || action === 'editManual') && payload) {
        const hasNewBase64 = (typeof payload.file_url === 'string' && payload.file_url.startsWith('data:')) ||
            (Array.isArray(payload.files) && payload.files.some(f => f && typeof f.file_url === 'string' && f.file_url.startsWith('data:')));
        if (hasNewBase64) {
            return await uploadManualViaAppsScript(action, payload);
        }
    }

    if (BYPASS_ACTIONS.includes(action)) {
        const result = await handleActionDirectlyOnFirebase(action, payload);
        if (result && result.status === 'error') {
            throw new Error(result.message || 'ดำเนินการไม่สำเร็จ');
        }
        syncToAppsScriptInBackground(action, payload);
        return result;
    }
    const fetchFn = (typeof originalFetch === 'function') ? originalFetch : window.fetch;
    const res = await fetchFn(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: action, payload: payload })
    });
    return await res.json();
}
window.callAppsScript = callAppsScript;

const BYPASS_ACTIONS = [
    'addProduct',
    'editProduct',
    'deleteProduct',
    'addMachine',
    'editMachine',
    'deleteMachine',
    'addManual',
    'editManual',
    'deleteManual',
    'getTransactions',
    'checkoutOrder',
    'restockProduct',
    'cancelTransaction',
    'updateApprovalStatus',
    'deleteTransaction',
    'addMapping',
    'deleteMapping',
    'saveSettings',
    'getUsersList',
    'loginUser',
    'registerUser',
    'updateUserByAdmin',
    'deleteUserByAdmin',
    'approveUserByAdmin',
    'resetUserPasswordByAdmin',
    'completeForcePasswordChange',
    'updateSelfProfile',
    'saveUserSignature',
    'updateUserApprovalPermission',
    'getApprovers'
];

async function handleActionDirectlyOnFirebase(action, payload) {
    try {
        switch (action) {
            case 'addProduct':
                const newProdData = await executeDirectAddProduct(payload);
                return { status: 'success', data: newProdData, message: 'เพิ่มอะไหล่สำเร็จ' };
            case 'editProduct':
                await executeDirectEditProduct(payload);
                return { status: 'success', message: 'บันทึกแก้ไขสินค้าสำเร็จ' };
            case 'deleteProduct':
                await executeDirectDeleteProduct(payload);
                return { status: 'success', message: 'ลบอะไหล่สำเร็จ' };
            case 'addMachine':
                const newMachData = await executeDirectAddMachine(payload);
                return { status: 'success', data: newMachData, message: 'เพิ่มเครื่องจักรสำเร็จ' };
            case 'editMachine':
                await executeDirectEditMachine(payload);
                return { status: 'success', message: 'บันทึกแก้ไขเครื่องจักรสำเร็จ' };
            case 'deleteMachine':
                await executeDirectDeleteMachine(payload);
                return { status: 'success', message: 'ลบเครื่องจักรสำเร็จ' };
            case 'addManual':
                const newManualData = await executeDirectAddManual(payload);
                return { status: 'success', data: newManualData, message: 'เพิ่มคู่มือสำเร็จ' };
            case 'editManual':
                const manualRes = await executeDirectEditManual(payload);
                return { status: 'success', data: manualRes, message: 'บันทึกแก้ไขคู่มือสำเร็จ' };
            case 'deleteManual':
                await executeDirectDeleteManual(payload);
                return { status: 'success', message: 'ลบคู่มือสำเร็จ' };
            case 'getTransactions':
                return { status: 'success', data: await executeDirectGetTransactions() };
            case 'loginUser':
                return { status: 'success', data: await executeDirectLogin(payload) };
            case 'registerUser':
                await executeDirectRegister(payload);
                return { status: 'success', message: 'สมัครสมาชิกสำเร็จ รอการอนุมัติสิทธิ์' };
            case 'getUsersList':
                return { status: 'success', data: await executeDirectGetUsersList(payload) };
            case 'updateUserByAdmin':
                await executeDirectUpdateUserByAdmin(payload);
                return { status: 'success', message: 'อัปเดตข้อมูลผู้ใช้สำเร็จ' };
            case 'deleteUserByAdmin':
                await executeDirectDeleteUserByAdmin(payload);
                return { status: 'success', message: 'ลบผู้ใช้สำเร็จ' };
            case 'approveUserByAdmin':
                await executeDirectApproveUserByAdmin(payload);
                return { status: 'success', message: 'อนุมัติผู้ใช้งานสำเร็จ' };
            case 'resetUserPasswordByAdmin':
                await executeDirectResetUserPasswordByAdmin(payload);
                return { status: 'success', message: 'รีเซตรหัสผ่านเป็น 0000 สำเร็จ' };
            case 'completeForcePasswordChange':
                await executeDirectCompleteForcePasswordChange(payload);
                return { status: 'success', message: 'ตั้งรหัสผ่านใหม่สำเร็จ' };
            case 'updateSelfProfile':
                return { status: 'success', data: await executeDirectUpdateSelfProfile(payload), message: 'อัปเดตโปรไฟล์สำเร็จ' };
            case 'saveUserSignature':
                return { status: 'success', data: await executeDirectSaveUserSignature(payload), message: 'บันทึกลายเซ็นสำเร็จ' };
            case 'updateUserApprovalPermission':
                const permRes = await executeDirectUpdateUserApprovalPermission(payload);
                return { status: 'success', data: permRes, message: 'อัปเดตสิทธิ์อนุมัติสำเร็จ' };
            case 'getApprovers':
                return { status: 'success', data: await executeDirectGetApprovers() };
            case 'checkoutOrder':
                return { status: 'success', data: await executeDirectCheckout(payload), message: 'บันทึกใบเบิกและหักสต็อกสำเร็จ' };
            case 'restockProduct':
                return { status: 'success', data: await executeDirectRestock(payload), message: 'เติมสต็อกสำเร็จ' };
            case 'cancelTransaction':
                await executeDirectCancelTransaction(payload);
                return { status: 'success', message: 'ยกเลิกใบเบิกและคืนสต็อกสำเร็จ' };
            case 'updateApprovalStatus':
                const appRes = await executeDirectUpdateApprovalStatus(payload);
                return { status: 'success', data: appRes, message: payload.approval_status === 'Approved' ? 'อนุมัติเอกสารสำเร็จ' : (payload.approval_status === 'Rejected' ? 'ปฏิเสธเอกสารและคืนสต็อกสำเร็จ' : 'บันทึกการแก้ไขรายการอะไหล่สำเร็จ') };
            case 'deleteTransaction':
                await executeDirectDeleteTransaction(payload);
                return { status: 'success', message: 'ลบประวัติใบเบิกสำเร็จ' };
            case 'addMapping':
                await executeDirectAddMapping(payload);
                return { status: 'success', message: 'บันทึกการจับคู่สำเร็จ' };
            case 'deleteMapping':
                await executeDirectDeleteMapping(payload);
                return { status: 'success', message: 'ลบการจับคู่สำเร็จ' };
            case 'saveSettings':
                await executeDirectSaveSettings(payload);
                return { status: 'success', message: 'บันทึกการตั้งค่าสำเร็จ' };
            default:
                throw new Error("Action not supported directly on Firebase");
        }
    } catch (e) {
        return { status: 'error', message: e.message };
    }
}

let transactionsCache = null;

async function executeDirectGetTransactions() {
    if (transactionsCache) {
        return transactionsCache;
    }
    const snapshot = await firebase.database().ref('transactions').limitToLast(500).get();
    transactionsCache = ensureArray(snapshot.val()).reverse();
    return transactionsCache;
}


async function executeDirectAddProduct(payload) {
    const pId = String(payload.id || "").trim();
    if (!pId) throw new Error("กรุณาระบุรหัสสินค้า");
    
    let products = (db && Array.isArray(db.products) && db.products.length > 0) ? db.products : [];
    if (products.length === 0) {
        const snap = await firebase.database().ref('appData/products').get();
        products = ensureArray(snap.val());
    }
    
    if (products.some(p => p && String(p.id).trim().toLowerCase() === pId.toLowerCase())) {
        throw new Error("รหัสสินค้า " + pId + " มีอยู่ในระบบแล้ว");
    }
    
    const cost = parseFloat(payload.cost) || 0;
    const pA = parseFloat(payload.price_a) > 0 ? parseFloat(payload.price_a) : Math.ceil(cost * 2.1);
    const pB = parseFloat(payload.price_b) > 0 ? parseFloat(payload.price_b) : Math.ceil(cost * 1.7);
    const pC = parseFloat(payload.price_c) > 0 ? parseFloat(payload.price_c) : Math.ceil(cost * 1.3);
    const stockQty = parseFloat(payload.stock_qty) || 0;
    const imgUrl = payload.image_url || payload.imageBase64 || "";

    const newProd = {
        id: payload.id, name: payload.name || "", unit: payload.unit || "", cost: cost,
        price_a: pA, price_b: pB, price_c: pC,
        category: payload.category || "", note: payload.note || "", image_url: imgUrl,
        stock_qty: stockQty, group: payload.group || "", supplier: payload.supplier || "", storage: payload.storage || ""
    };

    const nextIdx = products.length;
    await firebase.database().ref('appData/products/' + nextIdx).set(newProd);
    const newAddTs = Date.now();
    currentLastUpdated = newAddTs;
    await firebase.database().ref('appData/lastUpdated').set(newAddTs);
    products.push(newProd);
    db.products = products;
    invalidateLocalCache();

    if (typeof API_URL !== 'undefined' && API_URL) {
        originalFetch(API_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'addProduct', payload: payload })
        })
        .then(r => r.json())
        .then(res => {
            if (res && res.data && res.data.image_url) {
                firebase.database().ref('appData/products/' + nextIdx + '/image_url').set(res.data.image_url);
                if (db && Array.isArray(db.products) && db.products[nextIdx]) {
                    db.products[nextIdx].image_url = res.data.image_url;
                }
            }
        })
        .catch(e => console.warn('[Background Sync] Apps Script addProduct warning:', e));
    }
    return newProd;
}

async function executeDirectDeleteProduct(payload) {
    const pId = String(payload.id || payload.product_id || "").trim();
    if (!pId) throw new Error("กรุณาระบุรหัสสินค้าที่ต้องการลบ");
    
    let products = (db && Array.isArray(db.products) && db.products.length > 0) ? db.products : [];
    if (products.length === 0) {
        const snap = await firebase.database().ref('appData/products').get();
        products = ensureArray(snap.val());
    }
    
    const initialLen = products.length;
    products = products.filter(p => p && String(p.id).trim() !== pId);
    if (products.length === initialLen) throw new Error("ไม่พบรหัสสินค้า " + pId + " ในระบบ");
    
    const cleanProducts = products.filter(Boolean);
    await firebase.database().ref('appData/products').set(cleanProducts);
    const newDelTs = Date.now();
    currentLastUpdated = newDelTs;
    await firebase.database().ref('appData/lastUpdated').set(newDelTs);
    db.products = cleanProducts;
    invalidateLocalCache();

    // ลบการจับคู่เครื่องจักรที่เกี่ยวข้อง
    let mappings = (db && Array.isArray(db.mappings)) ? db.mappings : [];
    const origMapLen = mappings.length;
    mappings = mappings.filter(m => m && String(m.product_id).trim() !== pId);
    if (mappings.length !== origMapLen) {
        await firebase.database().ref('mappings').set(mappings);
        db.mappings = mappings;
    }

    // ซิงค์ลบข้อมูลบน Google Sheet (Apps Script) ในเบื้องหลัง
    syncToAppsScriptInBackground('deleteProduct', { id: pId });
}

async function executeDirectAddMachine(payload) {
    const mId = String(payload.id || "").trim();
    if (!mId) throw new Error("กรุณาระบุรหัสเครื่องจักร");
    
    let machines = (db && Array.isArray(db.machines) && db.machines.length > 0) ? db.machines : [];
    if (machines.length === 0) {
        const snap = await firebase.database().ref('appData/machines').get();
        machines = ensureArray(snap.val());
    }
    
    if (machines.some(m => m && String(m.id).trim().toLowerCase() === mId.toLowerCase())) {
        throw new Error("รหัสเครื่องจักร " + mId + " มีอยู่ในระบบแล้ว");
    }
    
    const imgUrl = payload.image_url || payload.imageBase64 || "";
    const newMach = {
        id: payload.id, name: payload.name || "", image_url: imgUrl,
        cost: parseFloat(payload.cost) || 0,
        price_a: parseFloat(payload.price_a) || 0,
        price_b: parseFloat(payload.price_b) || 0,
        price_c: parseFloat(payload.price_c) || 0,
        note: payload.note || "", group: payload.group || "", supplier: payload.supplier || "", storage: payload.storage || ""
    };

    const nextIdx = machines.length;
    await firebase.database().ref('appData/machines/' + nextIdx).set(newMach);
    const newMachTs = Date.now();
    currentLastUpdated = newMachTs;
    await firebase.database().ref('appData/lastUpdated').set(newMachTs);
    machines.push(newMach);
    db.machines = machines;
    invalidateLocalCache();

    syncToAppsScriptInBackground('addMachine', payload);
    return newMach;
}

async function executeDirectDeleteMachine(payload) {
    const mId = String(payload.id || payload.machine_id || "").trim();
    if (!mId) throw new Error("กรุณาระบุรหัสเครื่องจักรที่ต้องการลบ");
    
    let machines = (db && Array.isArray(db.machines) && db.machines.length > 0) ? db.machines : [];
    if (machines.length === 0) {
        const snap = await firebase.database().ref('appData/machines').get();
        machines = ensureArray(snap.val());
    }
    
    const initialLen = machines.length;
    machines = machines.filter(m => m && String(m.id).trim() !== mId);
    if (machines.length === initialLen) throw new Error("ไม่พบเครื่องจักรที่ต้องการลบ");
    
    const cleanMachines = machines.filter(Boolean);
    await firebase.database().ref('appData/machines').set(cleanMachines);
    const newDelMachTs = Date.now();
    currentLastUpdated = newDelMachTs;
    await firebase.database().ref('appData/lastUpdated').set(newDelMachTs);
    db.machines = cleanMachines;
    invalidateLocalCache();

    // ลบการจับคู่อะไหล่ที่เกี่ยวข้อง
    let mappings = (db && Array.isArray(db.mappings)) ? db.mappings : [];
    const origMapLen = mappings.length;
    mappings = mappings.filter(m => m && String(m.machine_id).trim() !== mId);
    if (mappings.length !== origMapLen) {
        await firebase.database().ref('mappings').set(mappings);
        db.mappings = mappings;
    }

    // ซิงค์ลบข้อมูลบน Google Sheet (Apps Script) ในเบื้องหลัง
    syncToAppsScriptInBackground('deleteMachine', { id: mId });
}

async function executeDirectEditProduct(payload) {
    const pId = String(payload.id).trim();
    // ดึง snapshot ล่าสุดจาก Firebase เสมอเพื่อหา index จริงใน Firebase ป้องกัน index คลาดเคลื่อน 100%
    const snapshot = await firebase.database().ref('appData/products').get();
    let products = ensureArray(snapshot.val());
    let index = products.findIndex(p => p && String(p.id).trim() === pId);
    if (index === -1) throw new Error("ไม่พบรหัสสินค้าที่ต้องการแก้ไขบนเซิร์ฟเวอร์");
    const oldProduct = products[index];
    const cost = parseFloat(payload.cost) || 0;
    
    const pA = parseFloat(payload.price_a) > 0 ? parseFloat(payload.price_a) : Math.ceil(cost * 2.1);
    const pB = parseFloat(payload.price_b) > 0 ? parseFloat(payload.price_b) : Math.ceil(cost * 1.7);
    const pC = parseFloat(payload.price_c) > 0 ? parseFloat(payload.price_c) : Math.ceil(cost * 1.3);
    const stockQty = (payload.stock_qty !== undefined && payload.stock_qty !== "") ? parseFloat(payload.stock_qty) : (parseFloat(oldProduct.stock_qty) || 0);
    
    const newImageUrl = (payload.image_url !== undefined && payload.image_url !== null && payload.image_url !== "")
        ? payload.image_url
        : ((payload.imageBase64 !== undefined && payload.imageBase64 !== null && payload.imageBase64 !== "")
            ? payload.imageBase64
            : (oldProduct.image_url || ""));

    const updated = {
        id: payload.id, name: payload.name, unit: payload.unit, cost: cost,
        price_a: pA, price_b: pB, price_c: pC,
        category: payload.category, note: payload.note, image_url: newImageUrl,
        stock_qty: stockQty, group: payload.group || "", supplier: payload.supplier || "", storage: payload.storage || ""
    };
    
    // อัปเดตเฉพาะรายการนี้ใน Firebase
    await firebase.database().ref('appData/products/' + index).set(updated);
    const newEditProdTs = Date.now();
    currentLastUpdated = newEditProdTs;
    await firebase.database().ref('appData/lastUpdated').set(newEditProdTs);
    if (db && Array.isArray(db.products)) {
        const localIdx = db.products.findIndex(p => p && String(p.id).trim() === pId);
        if (localIdx !== -1) db.products[localIdx] = updated;
    }
    invalidateLocalCache();

    // ซิงค์ส่งไปยัง Apps Script ในเบื้องหลัง (Background sync) เพื่ออัปเดตลง Google Sheets & Google Drive
    if (typeof API_URL !== 'undefined' && API_URL && payload.imageBase64) {
        originalFetch(API_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'editProduct', payload: payload })
        })
        .then(r => r.json())
        .then(res => {
            if (res && res.data && res.data.image_url) {
                firebase.database().ref('appData/products/' + index + '/image_url').set(res.data.image_url);
                if (db && Array.isArray(db.products) && db.products[index]) {
                    db.products[index].image_url = res.data.image_url;
                }
            }
        })
        .catch(e => console.warn('[Background Sync] Apps Script sync warning:', e));
    }
}

async function executeDirectEditMachine(payload) {
    const mId = String(payload.id).trim();
    const snapshot = await firebase.database().ref('appData/machines').get();
    let machines = ensureArray(snapshot.val());
    let index = machines.findIndex(m => m && String(m.id).trim() === mId);
    if (index === -1) throw new Error("ไม่พบเครื่องจักรที่ต้องการแก้ไขบนเซิร์ฟเวอร์");
    const oldMachine = machines[index];
    const newImageUrl = (payload.image_url !== undefined && payload.image_url !== null && payload.image_url !== "")
        ? payload.image_url
        : ((payload.imageBase64 !== undefined && payload.imageBase64 !== null && payload.imageBase64 !== "")
            ? payload.imageBase64
            : (oldMachine.image_url || ""));

    const updated = {
        id: payload.id, name: payload.name, image_url: newImageUrl, cost: parseFloat(payload.cost) || 0,
        price_a: parseFloat(payload.price_a) || 0, price_b: parseFloat(payload.price_b) || 0, price_c: parseFloat(payload.price_c) || 0,
        note: payload.note || "", group: payload.group || "", supplier: payload.supplier || "", storage: payload.storage || ""
    };
    // อัปเดตเฉพาะรายการนี้ใน Firebase
    await firebase.database().ref('appData/machines/' + index).set(updated);
    const newEditMachTs = Date.now();
    currentLastUpdated = newEditMachTs;
    await firebase.database().ref('appData/lastUpdated').set(newEditMachTs);
    if (db && Array.isArray(db.machines)) {
        const localIdx = db.machines.findIndex(m => m && String(m.id).trim() === mId);
        if (localIdx !== -1) db.machines[localIdx] = updated;
    }
    invalidateLocalCache();

    // ซิงค์ส่งไปยัง Apps Script ในเบื้องหลัง (Background sync) เพื่ออัปเดตลง Google Sheets & Google Drive
    if (typeof API_URL !== 'undefined' && API_URL && payload.imageBase64) {
        originalFetch(API_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'editMachine', payload: payload })
        })
        .then(r => r.json())
        .then(res => {
            if (res && res.data && res.data.image_url) {
                firebase.database().ref('appData/machines/' + index + '/image_url').set(res.data.image_url);
                if (db && Array.isArray(db.machines) && db.machines[index]) {
                    db.machines[index].image_url = res.data.image_url;
                }
            }
        })
        .catch(e => console.warn('[Background Sync] Apps Script sync warning:', e));
    }
}

async function executeDirectAddManual(payload) {
    const id = String(payload.id || ('MAN-' + String(Date.now()).slice(-6))).trim();
    const nowStr = new Date().toISOString().split('T')[0];
    
    // Normalize files array
    let filesArr = [];
    if (Array.isArray(payload.files)) {
        filesArr = payload.files;
    } else if (payload.file_url) {
        filesArr = [{
            title: payload.title || 'เอกสารคู่มือ',
            file_url: payload.file_url,
            file_type: payload.file_type || 'application/pdf',
            file_name: payload.file_name || ''
        }];
    }

    const normalizedMachineIds = normalizeManualMachineIds(payload, null);

    const newManual = {
        id: id,
        title: payload.title || "",
        description: payload.description || "",
        machine_ids: normalizedMachineIds,
        machine_id: normalizedMachineIds[0] || "",
        video_url: payload.video_url || "",
        files: filesArr,
        file_url: (filesArr.length > 0 && filesArr[0].file_url) ? filesArr[0].file_url : (payload.file_url || ""),
        file_type: (filesArr.length > 0 && filesArr[0].file_type) ? filesArr[0].file_type : (payload.file_type || "application/pdf"),
        uploaded_at: nowStr,
        updated_at: nowStr
    };

    const snapshot = await withPromiseTimeout(firebase.database().ref('appData/manuals').get(), 20000);
    let manuals = deduplicateManualsList(snapshot.val());
    const existingIdx = manuals.findIndex(m => String(m.id).trim() === id);
    if (existingIdx !== -1) {
        manuals[existingIdx] = newManual;
    } else {
        manuals.push(newManual);
    }
    await withPromiseTimeout(firebase.database().ref('appData/manuals').set(manuals), 20000);
    const newTs = Date.now();
    currentLastUpdated = newTs;
    await withPromiseTimeout(firebase.database().ref('appData/lastUpdated').set(newTs), 10000).catch(() => {});
    db.manuals = manuals;
    invalidateLocalCache();
    return newManual;
}

async function executeDirectEditManual(payload) {
    const manId = String(payload.id).trim();
    const snapshot = await withPromiseTimeout(firebase.database().ref('appData/manuals').get(), 20000);
    let manuals = deduplicateManualsList(snapshot.val());
    let index = manuals.findIndex(m => String(m.id).trim() === manId);
    if (index === -1) throw new Error("ไม่พบคู่มือที่ต้องการแก้ไข");
    const oldManual = manuals[index] || {};

    let filesArr = [];
    if (Array.isArray(payload.files)) {
        filesArr = payload.files;
    } else if (payload.file_url) {
        filesArr = [{
            title: payload.title || 'เอกสารคู่มือ',
            file_url: payload.file_url,
            file_type: payload.file_type || 'application/pdf',
            file_name: payload.file_name || ''
        }];
    } else if (Array.isArray(oldManual.files)) {
        filesArr = oldManual.files;
    } else if (oldManual.file_url) {
        filesArr = [{
            title: oldManual.title || 'เอกสารคู่มือ',
            file_url: oldManual.file_url,
            file_type: oldManual.file_type || 'application/pdf',
            file_name: oldManual.file_name || ''
        }];
    }

    const normalizedMachineIds = normalizeManualMachineIds(payload, oldManual);

    const updated = {
        id: manId,
        title: payload.title !== undefined ? payload.title : (oldManual.title || ""),
        description: payload.description !== undefined ? payload.description : (oldManual.description || ""),
        machine_ids: normalizedMachineIds,
        machine_id: normalizedMachineIds[0] || "",
        video_url: payload.video_url !== undefined ? payload.video_url : (oldManual.video_url || ""),
        files: filesArr,
        file_url: (filesArr.length > 0 && filesArr[0].file_url) ? filesArr[0].file_url : (payload.file_url || oldManual.file_url || ""),
        file_type: (filesArr.length > 0 && filesArr[0].file_type) ? filesArr[0].file_type : (payload.file_type || oldManual.file_type || ""),
        uploaded_at: oldManual.uploaded_at || new Date().toISOString().split('T')[0],
        updated_at: new Date().toISOString().split('T')[0]
    };
    
    manuals[index] = updated;
    await withPromiseTimeout(firebase.database().ref('appData/manuals').set(manuals), 20000);
    const newTs = Date.now();
    currentLastUpdated = newTs;
    await withPromiseTimeout(firebase.database().ref('appData/lastUpdated').set(newTs), 10000).catch(() => {});
    db.manuals = manuals;
    invalidateLocalCache();
    return updated;
}

async function executeDirectDeleteManual(payload) {
    const manId = String(payload.id).trim();
    const snapshot = await withPromiseTimeout(firebase.database().ref('appData/manuals').get(), 20000);
    let manuals = deduplicateManualsList(snapshot.val());
    manuals = manuals.filter(m => String(m.id).trim() !== manId);
    await withPromiseTimeout(firebase.database().ref('appData/manuals').set(manuals), 20000);
    const newTs = Date.now();
    currentLastUpdated = newTs;
    await withPromiseTimeout(firebase.database().ref('appData/lastUpdated').set(newTs), 10000).catch(() => {});
    db.manuals = manuals;
    invalidateLocalCache();
    return { status: 'success' };
}

function getDefaultUsersList() {
    return [
        {
            fullName: "Admin Nakyeet",
            department: "IT",
            phone: "0999999999",
            email: "nakyeet@gmail.com",
            passwordHash: "15e2b0d3c33891ebb0f1ef609ec419420c20e320ce94c65fbc8c3312448eb225", // SHA-256 for "123456789"
            role: "ADMIN",
            priceLevel: "A",
            userType: "insource",
            canApprove: true,
            allowedViews: ['view-catalog', 'view-pos', 'view-transactions', 'view-add-product', 'view-machines', 'view-mapping', 'view-edit-products', 'view-edit-mapping', 'view-restock', 'view-report', 'view-restock-history', 'view-settings', 'view-manage-manuals', 'view-manual', 'view-user-management']
        }
    ];
}

async function executeDirectLogin(payload) {
    const username = String(payload.username).trim().toLowerCase();
    const password = String(payload.password);
    if (!username || !password) throw new Error("กรุณากรอกข้อมูลการเข้าสู่ระบบ");
    
    const snapshot = await firebase.database().ref('users').get();
    let users = ensureArray(snapshot.val());
    if (users.length === 0) {
        users = getDefaultUsersList();
        await firebase.database().ref('users').set(users);
    } else if (!users.some(u => String(u.email || "").toLowerCase() === 'nakyeet@gmail.com')) {
        users.push(...getDefaultUsersList());
        await firebase.database().ref('users').set(users);
    }

    const hash = await sha256(password);
    
    const user = users.find(u => (String(u.email || "").toLowerCase() === username || String(u.phone || "").trim() === username));
    if (!user) throw new Error("ไม่พบชื่อผู้ใช้ (อีเมลหรือเบอร์โทรศัพท์) ในระบบ");
    if (user.passwordHash !== hash) throw new Error("รหัสผ่านไม่ถูกต้อง");
    if (user.accountStatus === 'pending') {
        throw new Error("บัญชีของคุณอยู่ระหว่างรอการอนุมัติจากผู้ดูแลระบบ (ADMIN) กรุณาติดต่อผู้ดูแลระบบเพื่อเปิดใช้งาน");
    }
    if (user.accountStatus === 'rejected') {
        throw new Error("บัญชีของคุณไม่ได้รับการอนุมัติให้เข้าใช้งานระบบ");
    }
    
    return {
        fullName: user.fullName,
        department: user.department,
        phone: user.phone,
        email: user.email,
        role: user.role,
        priceLevel: user.priceLevel || "A",
        userType: user.userType || "insource",
        canApprove: !!user.canApprove,
        allowedViews: user.allowedViews || (user.role === 'ADMIN' ? ROLE_PERMISSIONS['ADMIN'] : (ROLE_PERMISSIONS[user.role] || ['view-catalog', 'view-manual'])),
        signature: user.signature || "",
        mustChangePassword: !!user.mustChangePassword
    };
}

async function executeDirectRegister(payload) {
    const fullName = String(payload.fullName || "").trim();
    const department = String(payload.department || "").trim();
    const phone = String(payload.phone || "").trim();
    const email = String(payload.email || "").trim().toLowerCase();
    const password = String(payload.password || "");
    const userType = payload.userType ? String(payload.userType).trim() : "";
    if (!fullName || !department || !phone || !email || !password || !userType) {
        throw new Error("กรุณากรอกข้อมูลและเลือกประเภทบุคคลให้ครบถ้วน");
    }
    
    const snapshot = await firebase.database().ref('users').get();
    let users = ensureArray(snapshot.val());
    if (users.length === 0) {
        users = getDefaultUsersList();
    }
    
    if (users.some(u => String(u.email || "").toLowerCase() === email)) throw new Error("อีเมลนี้ถูกใช้สมัครสมาชิกแล้ว");
    if (users.some(u => String(u.phone || "").trim() === phone)) throw new Error("เบอร์โทรศัพท์นี้ถูกใช้สมัครสมาชิกแล้ว");
    
    const newUser = {
        fullName: fullName,
        department: department,
        phone: phone,
        email: email,
        passwordHash: await sha256(password),
        role: "user",
        priceLevel: "A",
        userType: userType,
        canApprove: false,
        accountStatus: "pending",
        registeredAt: getFormattedDateTimeString(),
        allowedViews: ['view-catalog', 'view-manual']
    };
    users.push(newUser);
    await firebase.database().ref('users').set(users);
    invalidateLocalCache();
}

async function executeDirectGetUsersList(payload) {
    const snapshot = await firebase.database().ref('users').get();
    let users = ensureArray(snapshot.val());
    if (users.length === 0) {
        users = getDefaultUsersList();
        await firebase.database().ref('users').set(users);
    }
    return users.map(u => ({
        fullName: u.fullName,
        department: u.department,
        phone: u.phone,
        email: u.email,
        role: u.role,
        priceLevel: u.priceLevel || "A",
        userType: u.userType || "insource",
        canApprove: !!u.canApprove,
        mustChangePassword: !!u.mustChangePassword,
        accountStatus: u.accountStatus || "approved",
        registeredAt: u.registeredAt || "",
        allowedViews: u.allowedViews || (u.role === 'ADMIN' ? ROLE_PERMISSIONS['ADMIN'] : (ROLE_PERMISSIONS[u.role] || ['view-catalog', 'view-manual']))
    }));
}

async function executeDirectUpdateUserByAdmin(payload) {
    const email = String(payload.targetEmail || payload.email || "").trim().toLowerCase();
    const snapshot = await firebase.database().ref('users').get();
    const users = ensureArray(snapshot.val());
    
    const index = users.findIndex(u => String(u.email || "").toLowerCase() === email);
    if (index === -1) throw new Error("ไม่พบอีเมลผู้ใช้ที่ต้องการแก้ไข");
    
    users[index].fullName = String(payload.fullName || users[index].fullName).trim();
    users[index].department = String(payload.department || users[index].department).trim();
    users[index].phone = String(payload.phone || users[index].phone).trim();
    users[index].role = String(payload.newRole || payload.role || users[index].role).trim();
    users[index].priceLevel = String(payload.newPriceLevel || payload.priceLevel || users[index].priceLevel || "A").trim();
    users[index].userType = String(payload.newUserType || payload.userType || users[index].userType || "insource").trim();
    if (payload.canApprove !== undefined) {
        users[index].canApprove = !!payload.canApprove;
    }
    if (payload.allowedViews !== undefined) {
        users[index].allowedViews = Array.isArray(payload.allowedViews) ? payload.allowedViews : [];
    }
    
    if (payload.password) {
        users[index].passwordHash = await sha256(payload.password);
        users[index].mustChangePassword = false;
    }
    await firebase.database().ref('users').set(users);
    invalidateLocalCache();
}

async function executeDirectDeleteUserByAdmin(payload) {
    const email = String(payload.targetEmail || payload.email || "").trim().toLowerCase();
    const snapshot = await firebase.database().ref('users').get();
    let users = ensureArray(snapshot.val());
    
    users = users.filter(u => String(u.email || "").toLowerCase() !== email);
    await firebase.database().ref('users').set(users);
    invalidateLocalCache();
}

async function executeDirectApproveUserByAdmin(payload) {
    const requesterEmail = String(payload.requesterEmail || "").trim().toLowerCase();
    const targetEmail = String(payload.targetEmail || payload.email || "").trim().toLowerCase();
    if (!targetEmail) throw new Error("ไม่พบอีเมลผู้ใช้ที่ต้องการอนุมัติ");

    const snapshot = await firebase.database().ref('users').get();
    const users = ensureArray(snapshot.val());

    const reqUser = users.find(u => String(u.email || "").toLowerCase() === requesterEmail);
    if (!reqUser || reqUser.role !== 'ADMIN') {
        throw new Error("เฉพาะ ADMIN เท่านั้นที่สามารถอนุมัติผู้ใช้งานใหม่ได้");
    }

    const index = users.findIndex(u => String(u.email || "").toLowerCase() === targetEmail);
    if (index === -1) throw new Error("ไม่พบข้อมูลผู้สมัครในระบบ");

    users[index].accountStatus = "approved";
    users[index].approvedBy = reqUser.fullName || requesterEmail;
    users[index].approvedAt = getFormattedDateTimeString();
    await firebase.database().ref('users').set(users);
    invalidateLocalCache();
}

async function executeDirectResetUserPasswordByAdmin(payload) {
    const requesterEmail = String(payload.requesterEmail || "").trim().toLowerCase();
    const targetEmail = String(payload.targetEmail || payload.email || "").trim().toLowerCase();
    if (!targetEmail) throw new Error("ไม่พบอีเมลผู้ใช้ที่ต้องการรีเซตรหัสผ่าน");
    if (targetEmail === 'nakyeet@gmail.com') throw new Error("ไม่สามารถรีเซตรหัสผ่านผู้สร้างระบบได้");

    const snapshot = await firebase.database().ref('users').get();
    const users = ensureArray(snapshot.val());

    const reqUser = users.find(u => String(u.email || "").toLowerCase() === requesterEmail);
    if (!reqUser || reqUser.role !== 'ADMIN') {
        throw new Error("เฉพาะ ADMIN เท่านั้นที่สามารถรีเซตรหัสผ่านผู้ใช้งานได้");
    }

    const index = users.findIndex(u => String(u.email || "").toLowerCase() === targetEmail);
    if (index === -1) throw new Error("ไม่พบข้อมูลผู้ใช้งานในระบบ");

    users[index].passwordHash = await sha256("0000");
    users[index].mustChangePassword = true;
    await firebase.database().ref('users').set(users);
    invalidateLocalCache();
}

async function executeDirectCompleteForcePasswordChange(payload) {
    const currentEmail = String(payload.currentEmail || "").trim().toLowerCase();
    const newPassword = String(payload.newPassword || "").trim();
    if (!currentEmail) throw new Error("ไม่พบข้อมูลบัญชีผู้ใช้งาน");
    if (!newPassword || newPassword.length < 4) throw new Error("รหัสผ่านใหม่ต้องมีอย่างน้อย 4 ตัวอักษร");
    if (newPassword === '0000') throw new Error('กรุณาตั้งรหัสผ่านใหม่ที่ไม่ใช่ "0000"');

    const snapshot = await firebase.database().ref('users').get();
    const users = ensureArray(snapshot.val());
    const index = users.findIndex(u => String(u.email || "").toLowerCase() === currentEmail);
    if (index === -1) throw new Error("ไม่พบข้อมูลบัญชีผู้ใช้ในระบบ");

    users[index].passwordHash = await sha256(newPassword);
    users[index].mustChangePassword = false;
    await firebase.database().ref('users').set(users);
    invalidateLocalCache();
}

async function executeDirectUpdateSelfProfile(payload) {
    const currentEmail = String(payload.currentEmail || "").trim().toLowerCase();
    const snapshot = await firebase.database().ref('users').get();
    const users = ensureArray(snapshot.val());
    
    const index = users.findIndex(u => String(u.email || "").toLowerCase() === currentEmail);
    if (index === -1) throw new Error("ไม่พบข้อมูลบัญชีผู้ใช้ในระบบ");
    
    const newEmail = String(payload.email || "").trim().toLowerCase();
    if (newEmail !== currentEmail && users.some(u => String(u.email || "").toLowerCase() === newEmail)) {
        throw new Error("อีเมลใหม่นี้ถูกใช้งานแล้ว");
    }
    
    users[index].fullName = String(payload.fullName || users[index].fullName).trim();
    users[index].department = String(payload.department || users[index].department).trim();
    users[index].phone = String(payload.phone || users[index].phone).trim();
    users[index].email = newEmail;
    
    if (payload.password) {
        users[index].passwordHash = await sha256(payload.password);
        users[index].mustChangePassword = false;
    }
    if (payload.signature !== undefined) {
        users[index].signature = payload.signature;
    }
    
    await firebase.database().ref('users').set(users);
    invalidateLocalCache();
    
    return {
        fullName: users[index].fullName,
        department: users[index].department,
        phone: users[index].phone,
        email: users[index].email,
        role: users[index].role,
        priceLevel: users[index].priceLevel || "A",
        userType: users[index].userType || "insource",
        canApprove: !!users[index].canApprove,
        signature: users[index].signature || ""
    };
}

async function executeDirectSaveUserSignature(payload) {
    const email = String(payload.email || "").trim().toLowerCase();
    const signature = String(payload.signature || "");
    if (!email) return { signature };

    const snapshot = await firebase.database().ref('users').get();
    const users = ensureArray(snapshot.val());
    const index = users.findIndex(u => String(u.email || "").toLowerCase() === email);
    if (index !== -1) {
        users[index].signature = signature;
        await firebase.database().ref(`users/${index}/signature`).set(signature);
        invalidateLocalCache();
    }
    return { signature };
}

async function executeDirectUpdateUserApprovalPermission(payload) {
    const targetEmail = String(payload.targetEmail || payload.email || "").trim().toLowerCase();
    const canApprove = !!payload.canApprove;
    const snapshot = await firebase.database().ref('users').get();
    let users = ensureArray(snapshot.val());
    
    const index = users.findIndex(u => String(u.email || "").toLowerCase() === targetEmail);
    if (index === -1) throw new Error("ไม่พบข้อมูลผู้ใช้งานที่ต้องการแก้ไข");
    
    users[index].canApprove = canApprove;
    
    // บันทึกเฉพาะฟิลด์ canApprove ใน users/{index}
    await firebase.database().ref(`users/${index}/canApprove`).set(canApprove);
    
    // อัปเดตรายชื่อผู้อนุมัติใน db.approvers ทันที
    const approvers = users.filter(u => !!u.canApprove).map(u => ({
        fullName: u.fullName || "",
        email: u.email || "",
        department: u.department || "",
        role: u.role || "User"
    }));
    if (db) db.approvers = approvers;
    
    invalidateLocalCache();
    return { status: 'success', canApprove: canApprove };
}

async function executeDirectGetApprovers() {
    const snapshot = await firebase.database().ref('users').get();
    const users = ensureArray(snapshot.val());
    const approvers = users.filter(u => !!u.canApprove).map(u => ({
        fullName: u.fullName || "",
        email: u.email || "",
        department: u.department || "",
        role: u.role || "User"
    }));
    if (db) db.approvers = approvers;
    return approvers;
}

async function executeDirectCheckout(payload) {
    let products = (db && Array.isArray(db.products) && db.products.length > 0) ? db.products : [];
    const promises = [
        firebase.database().ref('lots').get(),
        firebase.database().ref('transactions').get()
    ];
    if (products.length === 0) {
        promises.push(firebase.database().ref('appData/products').get());
    }
    const [lotsSnap, txSnap, optionalProdSnap] = await Promise.all(promises);
    if (optionalProdSnap) {
        products = ensureArray(optionalProdSnap.val());
    }
    let lots = ensureArray(lotsSnap.val());
    let transactions = ensureArray(txSnap.val());
    
    // ตรวจสอบสต็อกล่าสุดเฉพาะสินค้าในตะกร้า (ดึงทั้ง stock_qty และ branch_stocks เพื่อให้ยอดสาขาเขาย้อยแม่นยำ)
    for (const item of (payload.cart || [])) {
        const pId = String(item.id).trim();
        const pIdx = products.findIndex(p => String(p.id).trim() === pId);
        if (pIdx !== -1) {
            try {
                const [freshStockSnap, freshBranchSnap] = await Promise.all([
                    firebase.database().ref(`appData/products/${pIdx}/stock_qty`).get(),
                    firebase.database().ref(`appData/products/${pIdx}/branch_stocks`).get()
                ]);
                if (freshStockSnap.exists()) {
                    products[pIdx].stock_qty = freshStockSnap.val();
                }
                if (freshBranchSnap.exists()) {
                    products[pIdx].branch_stocks = freshBranchSnap.val();
                }
            } catch(_) {}
        }
    }
    
    const cart = payload.cart;
    const prodMap = {};
    products.forEach(p => { prodMap[String(p.id).trim()] = p; });
    
    // ตรวจสอบสต็อก (ยึดยอดสาขาเขาย้อยเพชรบุรีสำหรับระบบเบิก POS)
    const initialLotsLen = lots.length;
    cart.forEach(item => {
        const pId = String(item.id).trim();
        const product = prodMap[pId];
        if (!product) throw new Error("ไม่พบอะไหล่รหัส " + pId + " ในระบบ");
        
        const stockQty = getKhaoYoiStockQty(product);
        
        // หาก product มีสต็อกคงเหลือ และ Lot ยังน้อยกว่า stock_qty ให้สร้าง Lot สำรองให้อัตโนมัติ (ปลดล็อกให้เบิกได้แม้สต็อกไม่พอหรือเป็น 0)
        if (stockQty > 0) {
            const prodLots = lots.filter(l => String(l.product_id).trim() === pId && (parseFloat(l.remaining_qty) || 0) > 0);
            const totalLotQty = prodLots.reduce((sum, l) => sum + (parseFloat(l.remaining_qty) || 0), 0);
            if (totalLotQty < stockQty) {
                const diff = stockQty - totalLotQty;
                lots.push({
                    lot_id: "LOT-SUPP-" + pId + "-" + Date.now(),
                    product_id: pId,
                    cost: parseFloat(product.cost) || 0,
                    price_a: parseFloat(product.price_a) || 0,
                    price_b: parseFloat(product.price_b) || 0,
                    price_c: parseFloat(product.price_c) || 0,
                    initial_qty: diff,
                    remaining_qty: diff,
                    created_at: getFormattedDateTimeString(),
                    note: "Lot สำรองคงเหลือ"
                });
            }
        }
    });
    
    // ตัดสต็อก FIFO
    const checkoutItems = [];
    const modifiedProdIndices = new Set();
    const modifiedLotsMap = new Map();
    
    cart.forEach(item => {
        const pId = String(item.id).trim();
        const product = prodMap[pId];
        const pIndex = products.findIndex(p => String(p.id).trim() === pId);
        if (pIndex !== -1) modifiedProdIndices.add(pIndex);
        
        let neededQty = item.qty;
        
        const availableLotsWithIndex = lots
            .map((lot, idx) => ({ lot, idx }))
            .filter(o => String(o.lot.product_id).trim() === pId && (parseFloat(o.lot.remaining_qty) || 0) > 0)
            .sort((a, b) => new Date(a.lot.created_at || 0) - new Date(b.lot.created_at || 0));
        
        availableLotsWithIndex.forEach(({ lot, idx }) => {
            if (neededQty <= 0) return;
            const remaining = parseFloat(lot.remaining_qty) || 0;
            const takeQty = Math.min(remaining, neededQty);
            
            lot.remaining_qty = remaining - takeQty;
            modifiedLotsMap.set(idx, lot.remaining_qty);
            neededQty -= takeQty;
            
            let lotPrice = item.price;
            if (item.priceLevel === 'A' && lot.price_a) lotPrice = parseFloat(lot.price_a) || 0;
            else if (item.priceLevel === 'B' && lot.price_b) lotPrice = parseFloat(lot.price_b) || 0;
            else if (item.priceLevel === 'C' && lot.price_c) lotPrice = parseFloat(lot.price_c) || 0;
            
            checkoutItems.push({
                detail_id: "",
                product_id: pId,
                lot_id: lot.lot_id,
                qty: takeQty,
                unit_cost: parseFloat(lot.cost) || 0,
                price: lotPrice,
                subtotal: takeQty * lotPrice
            });
        });
        
        // หากยังมีจำนวนที่เบิกเกินสต็อกคงเหลือ (ยอดติดลบ / Backorder)
        if (neededQty > 0) {
            let fallbackPrice = item.price;
            if (item.priceLevel === 'A' && product.price_a) fallbackPrice = parseFloat(product.price_a) || 0;
            else if (item.priceLevel === 'B' && product.price_b) fallbackPrice = parseFloat(product.price_b) || 0;
            else if (item.priceLevel === 'C' && product.price_c) fallbackPrice = parseFloat(product.price_c) || 0;
            
            checkoutItems.push({
                detail_id: "",
                product_id: pId,
                lot_id: "LOT-BACKORDER-" + pId,
                qty: neededQty,
                unit_cost: parseFloat(product.cost) || 0,
                price: fallbackPrice,
                subtotal: neededQty * fallbackPrice,
                is_backorder: true
            });
        }
        
        applyKhaoYoiStockDelta(product, -(parseFloat(item.qty) || 0));
    });
    
    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const datePrefix = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`;
    const dateStr = getFormattedDateTimeString();
    
    // ค้นหาเลขที่เอกสารสูงสุดของวันนี้จากทุกรายการ (ป้องกันปัญหา array สลับลำดับหรือมีประเภทอื่นคั่น)
    const existingIds = new Set(transactions.map(t => (t && t.id ? String(t.id).trim() : "")));
    let maxCounter = 0;
    const reqRegex = new RegExp(`^QCM-${datePrefix}-(\\d+)$`);
    
    transactions.forEach(t => {
        if (!t || !t.id) return;
        const match = String(t.id).trim().match(reqRegex);
        if (match) {
            const num = parseInt(match[1], 10);
            if (!isNaN(num) && num > maxCounter) {
                maxCounter = num;
            }
        }
    });
    
    let counter = maxCounter + 1;
    let txId = `QCM-${datePrefix}-${String(counter).padStart(4, '0')}`;
    while (existingIds.has(txId)) {
        counter++;
        txId = `QCM-${datePrefix}-${String(counter).padStart(4, '0')}`;
    }
    
    let calcTotalPrice = 0;
    checkoutItems.forEach((it, idx) => {
        it.detail_id = txId + "-" + (idx + 1);
        calcTotalPrice += it.subtotal;
    });
    
    const laborCost = parseFloat(payload.labor_cost) || 0;
    const partsTotal = parseFloat(payload.parts_total) || calcTotalPrice;
    const grandTotal = parseFloat(payload.total_price) || (calcTotalPrice + laborCost);
    
    const newTransaction = {
        id: txId,
        date: dateStr,
        requester: payload.requester || "",
        department: payload.department || "",
        approver: payload.approver || "",
        approver_email: payload.approver_email || "",
        customer_type: payload.customer_type || "",
        price_tier: payload.price_tier || "",
        machine_model: payload.machine_model || "",
        repair_level: payload.repair_level || "",
        labor_cost: laborCost,
        parts_total: partsTotal,
        machine_id: payload.machine_id,
        serial_number: payload.serial_number || "",
        total_price: grandTotal,
        note: payload.note || "",
        job_details: payload.job_details || "",
        requester_signature: payload.requester_signature || "",
        status: "Success",
        approval_status: payload.approval_status || "Pending",
        items: checkoutItems
    };
    transactions.push(newTransaction);
    
    // Multi-Path Granular Update (ส่งเฉพาะจุดที่เปลี่ยน ประหยัดเน็ต 99%+)
    const updates = {};
    modifiedProdIndices.forEach(pIdx => {
        updates[`appData/products/${pIdx}/stock_qty`] = products[pIdx].stock_qty;
        if (Array.isArray(products[pIdx].branch_stocks)) {
            updates[`appData/products/${pIdx}/branch_stocks`] = products[pIdx].branch_stocks;
        }
    });
    modifiedLotsMap.forEach((qty, lIdx) => {
        if (lIdx < initialLotsLen) {
            updates[`lots/${lIdx}/remaining_qty`] = qty;
        }
    });
    for (let i = initialLotsLen; i < lots.length; i++) {
        updates[`lots/${i}`] = lots[i];
    }
    updates[`transactions/${transactions.length - 1}`] = newTransaction;
    
    await firebase.database().ref().update(updates);
    transactionsCache = null;
    
    db.products = products;
    db.lots = lots;
    db.transactions = transactions;
    invalidateLocalCache();
    scheduleUpdateViews();
    
    return { transaction_id: txId, items: checkoutItems };
}

async function executeDirectRestock(payload) {
    let products = (db && Array.isArray(db.products) && db.products.length > 0) ? db.products : [];
    const promises = [
        firebase.database().ref('lots').get(),
        firebase.database().ref('transactions').get()
    ];
    if (products.length === 0) {
        promises.push(firebase.database().ref('appData/products').get());
    }
    const [lotsSnap, txSnap, optionalProdSnap] = await Promise.all(promises);
    if (optionalProdSnap) {
        products = ensureArray(optionalProdSnap.val());
    }
    let lots = ensureArray(lotsSnap.val());
    let transactions = ensureArray(txSnap.val());
    
    const pId = String(payload.id).trim();
    const pIndex = products.findIndex(p => String(p.id).trim() === pId);
    if (pIndex === -1) throw new Error("ไม่พบของที่ต้องการปรับปรุงสต็อก");
    const product = products[pIndex];
    
    const qty = parseFloat(payload.qty) || 0;
    const cost = (payload.cost !== undefined && payload.cost !== "") ? parseFloat(payload.cost) : (parseFloat(product.cost) || 0);
    const pA = (payload.price_a !== undefined && payload.price_a !== "") ? parseFloat(payload.price_a) : (parseFloat(product.price_a) || 0);
    const pB = (payload.price_b !== undefined && payload.price_b !== "") ? parseFloat(payload.price_b) : (parseFloat(product.price_b) || 0);
    const pC = (payload.price_c !== undefined && payload.price_c !== "") ? parseFloat(payload.price_c) : (parseFloat(product.price_c) || 0);
    
    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const datePrefix = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`;
    const dateStr = getFormattedDateTimeString();
    
    const lotId = "LOT-" + datePrefix + "-" + String(Date.now()).slice(-6);
    const newLot = {
        lot_id: lotId,
        product_id: pId,
        cost: cost,
        price_a: pA,
        price_b: pB,
        price_c: pC,
        initial_qty: qty,
        remaining_qty: qty,
        created_at: dateStr,
        note: payload.note || "เติมสต็อกอะไหล่"
    };
    
    const newStock = applyKhaoYoiStockDelta(product, qty);
    product.cost = cost;
    product.price_a = pA;
    product.price_b = pB;
    product.price_c = pC;
    
    const existingIds = new Set(transactions.map(t => (t && t.id ? String(t.id).trim() : "")));
    let maxCounter = 0;
    const reRegex = new RegExp(`^QCM-RE-${datePrefix}-(\\d+)$`);
    
    transactions.forEach(t => {
        if (!t || !t.id) return;
        const match = String(t.id).trim().match(reRegex);
        if (match) {
            const num = parseInt(match[1], 10);
            if (!isNaN(num) && num > maxCounter) {
                maxCounter = num;
            }
        }
    });
    
    let counter = maxCounter + 1;
    let txId = `QCM-RE-${datePrefix}-${String(counter).padStart(4, '0')}`;
    while (existingIds.has(txId)) {
        counter++;
        txId = `QCM-RE-${datePrefix}-${String(counter).padStart(4, '0')}`;
    }
    
    const newRestockTx = {
        id: txId,
        date: dateStr,
        requester: payload.requester || "ระบบเติมสต็อก",
        department: payload.department || "สโตร์ (Restock)",
        machine_id: "",
        serial_number: "",
        total_price: qty * cost,
        note: payload.note || ("เติมสต็อก (Lot: " + lotId + ")"),
        status: "Restock",
        items: [{
            detail_id: txId + "-1",
            product_id: pId,
            lot_id: lotId,
            qty: qty,
            unit_cost: cost,
            price: pA,
            subtotal: qty * cost
        }]
    };
    
    // Multi-path granular write - ส่งเฉพาะข้อมูลที่เปลี่ยน ประหยัดเน็ต 99.9%
    const updates = {};
    updates[`appData/products/${pIndex}/stock_qty`] = newStock;
    if (Array.isArray(product.branch_stocks)) {
        updates[`appData/products/${pIndex}/branch_stocks`] = product.branch_stocks;
    }
    updates[`appData/products/${pIndex}/cost`] = cost;
    updates[`appData/products/${pIndex}/price_a`] = pA;
    updates[`appData/products/${pIndex}/price_b`] = pB;
    updates[`appData/products/${pIndex}/price_c`] = pC;
    updates[`lots/${lots.length}`] = newLot;
    updates[`transactions/${transactions.length}`] = newRestockTx;
    await firebase.database().ref().update(updates);
    
    lots.push(newLot);
    transactions.push(newRestockTx);
    transactionsCache = null;
    
    db.products = products;
    db.lots = lots;
    db.transactions = transactions;
    invalidateLocalCache();
    scheduleUpdateViews();
    
    return { new_stock: newStock, transaction_id: txId, lot_id: lotId };
}

async function executeDirectCancelTransaction(payload) {
    let products = (db && Array.isArray(db.products) && db.products.length > 0) ? db.products : [];
    const promises = [
        firebase.database().ref('lots').get(),
        firebase.database().ref('transactions').get()
    ];
    if (products.length === 0) {
        promises.push(firebase.database().ref('appData/products').get());
    }
    const [lotsSnap, txSnap, optionalProdSnap] = await Promise.all(promises);
    if (optionalProdSnap) {
        products = ensureArray(optionalProdSnap.val());
    }
    let lots = ensureArray(lotsSnap.val());
    let transactions = ensureArray(txSnap.val());
    
    const txId = String(payload.transaction_id).trim();
    const txIndex = transactions.findIndex(t => String(t.id).trim() === txId);
    if (txIndex === -1) throw new Error("ไม่พบรายการใบเบิกที่ต้องการยกเลิก");
    const tx = transactions[txIndex];
    if (tx.status === "Cancelled") throw new Error("ใบเบิกนี้ถูกยกเลิกไปแล้ว");
    
    const updates = {};
    const modifiedProdIndices = new Set();
    const modifiedLotsMap = new Map();
    
    // คืนสต็อก
    if (Array.isArray(tx.items)) {
        tx.items.forEach(it => {
            const pId = String(it.product_id).trim();
            const pIndex = products.findIndex(p => String(p.id).trim() === pId);
            if (pIndex !== -1) {
                applyKhaoYoiStockDelta(products[pIndex], parseFloat(it.qty) || 0);
                modifiedProdIndices.add(pIndex);
            }
            if (it.lot_id) {
                const lIndex = lots.findIndex(l => String(l.lot_id).trim() === String(it.lot_id).trim());
                if (lIndex !== -1) {
                    lots[lIndex].remaining_qty = (parseFloat(lots[lIndex].remaining_qty) || 0) + (parseFloat(it.qty) || 0);
                    modifiedLotsMap.set(lIndex, lots[lIndex].remaining_qty);
                }
            }
        });
    }
    
    tx.status = "Cancelled";
    updates[`transactions/${txIndex}/status`] = "Cancelled";
    
    modifiedProdIndices.forEach(pIdx => {
        updates[`appData/products/${pIdx}/stock_qty`] = products[pIdx].stock_qty;
        if (Array.isArray(products[pIdx].branch_stocks)) {
            updates[`appData/products/${pIdx}/branch_stocks`] = products[pIdx].branch_stocks;
        }
    });
    modifiedLotsMap.forEach((remQty, lIdx) => {
        updates[`lots/${lIdx}/remaining_qty`] = remQty;
    });
    
    await firebase.database().ref().update(updates);
    transactionsCache = null;
    
    db.products = products;
    db.lots = lots;
    db.transactions = transactions;
    invalidateLocalCache();
    scheduleUpdateViews();
}

async function executeDirectUpdateApprovalStatus(payload) {
    let products = (db && Array.isArray(db.products) && db.products.length > 0) ? db.products : [];
    const promises = [
        firebase.database().ref('lots').get(),
        firebase.database().ref('transactions').get()
    ];
    if (products.length === 0) {
        promises.push(firebase.database().ref('appData/products').get());
    }
    const [lotsSnap, txSnap, optionalProdSnap] = await Promise.all(promises);
    if (optionalProdSnap) {
        products = ensureArray(optionalProdSnap.val());
    }
    let lots = ensureArray(lotsSnap.val());
    let transactions = ensureArray(txSnap.val());
    
    const txId = String(payload.transaction_id).trim();
    const txIndex = transactions.findIndex(t => String(t.id).trim() === txId);
    if (txIndex === -1) throw new Error("ไม่พบรหัสใบเบิก " + txId);
    
    const targetTx = transactions[txIndex];
    if (targetTx.approval_status === "Approved" || targetTx.approval_status === "Rejected") {
        throw new Error("เอกสารนี้ได้รับการพิจารณาไปแล้ว (" + targetTx.approval_status + ")");
    }
    
    const newStatus = payload.approval_status;
    const note = payload.approval_note || "";
    const approverName = payload.approved_by || "";
    const approverEmail = payload.approved_by_email || "";
    const dateStr = getFormattedDateTimeString();
    const hasUpdatedItems = Array.isArray(payload.updated_items) && payload.updated_items.length > 0;
    
    const updates = {};
    const modifiedProdIndices = new Set();
    const modifiedLotsMap = new Map();
    const initialLotsLen = lots.length;
    
    if (newStatus === "Rejected") {
        targetTx.approval_status = "Rejected";
        targetTx.approval_date = dateStr;
        targetTx.approval_by = approverName;
        targetTx.approval_by_email = approverEmail;
        if (!targetTx.approver || !String(targetTx.approver).trim() || String(targetTx.approver).trim() === '-') {
            targetTx.approver = approverName;
            targetTx.approver_email = approverEmail;
        }
        targetTx.approval_note = note;
        targetTx.status = "Cancelled";
        
        // คืนสต็อกและล็อตเดิม
        if (Array.isArray(targetTx.items)) {
            targetTx.items.forEach(it => {
                const pId = String(it.product_id).trim();
                const pIndex = products.findIndex(p => String(p.id).trim() === pId);
                if (pIndex !== -1) {
                    applyKhaoYoiStockDelta(products[pIndex], parseFloat(it.qty) || 0);
                    modifiedProdIndices.add(pIndex);
                }
                if (it.lot_id) {
                    const lIndex = lots.findIndex(l => String(l.lot_id).trim() === String(it.lot_id).trim());
                    if (lIndex !== -1) {
                        lots[lIndex].remaining_qty = (parseFloat(lots[lIndex].remaining_qty) || 0) + (parseFloat(it.qty) || 0);
                        modifiedLotsMap.set(lIndex, lots[lIndex].remaining_qty);
                    }
                }
            });
        }
        updates[`transactions/${txIndex}`] = targetTx;
    } else {
        // 'Approved' หรือ 'Pending' (แก้ไขรายการ)
        if (hasUpdatedItems) {
            // 1. คืนสต็อกและล็อตเดิมชั่วคราวก่อนคำนวณใหม่
            if (Array.isArray(targetTx.items)) {
                targetTx.items.forEach(oldItem => {
                    const oldPid = String(oldItem.product_id).trim();
                    const pIndex = products.findIndex(p => String(p.id).trim() === oldPid);
                    if (pIndex !== -1) {
                        applyKhaoYoiStockDelta(products[pIndex], parseFloat(oldItem.qty) || 0);
                        modifiedProdIndices.add(pIndex);
                    }
                    if (oldItem.lot_id) {
                        const lIndex = lots.findIndex(l => String(l.lot_id).trim() === String(oldItem.lot_id).trim());
                        if (lIndex !== -1) {
                            lots[lIndex].remaining_qty = (parseFloat(lots[lIndex].remaining_qty) || 0) + (parseFloat(oldItem.qty) || 0);
                            modifiedLotsMap.set(lIndex, lots[lIndex].remaining_qty);
                        }
                    }
                });
            }
            
            // 2. ตรวจสอบสต็อกสำหรับรายการใหม่
            const prodMap = {};
            products.forEach(p => { prodMap[String(p.id).trim()] = p; });
            
            payload.updated_items.forEach(item => {
                const pId = String(item.product_id || item.id).trim();
                const q = parseFloat(item.qty) || 0;
                if (q <= 0) throw new Error("จำนวนอะไหล่ต้องมากกว่า 0");
                const product = prodMap[pId];
                if (!product) throw new Error("ไม่พบรหัสสินค้า " + pId + " ในระบบ");
                const stockQty = getKhaoYoiStockQty(product);
                if (stockQty > 0) {
                    const prodLots = lots.filter(l => String(l.product_id).trim() === pId && (parseFloat(l.remaining_qty) || 0) > 0);
                    const totalLotQty = prodLots.reduce((sum, l) => sum + (parseFloat(l.remaining_qty) || 0), 0);
                    if (totalLotQty < stockQty) {
                        const diff = stockQty - totalLotQty;
                        lots.push({
                            lot_id: "LOT-SUPP-" + pId + "-" + Date.now(),
                            product_id: pId,
                            cost: parseFloat(product.cost) || 0,
                            price_a: parseFloat(product.price_a) || 0,
                            price_b: parseFloat(product.price_b) || 0,
                            price_c: parseFloat(product.price_c) || 0,
                            initial_qty: diff,
                            remaining_qty: diff,
                            created_at: getFormattedDateTimeString(),
                            note: "Lot สำรองคงเหลือ"
                        });
                    }
                }
            });
            
            // 3. หักสต็อกและจัดสรร Lot ใหม่
            const newItems = [];
            payload.updated_items.forEach(item => {
                const pId = String(item.product_id || item.id).trim();
                const product = prodMap[pId];
                const pIndex = products.findIndex(p => String(p.id).trim() === pId);
                if (pIndex !== -1) modifiedProdIndices.add(pIndex);
                
                let neededQty = parseFloat(item.qty) || 0;
                
                const availableLotsWithIndex = lots
                    .map((lot, idx) => ({ lot, idx }))
                    .filter(o => String(o.lot.product_id).trim() === pId && (parseFloat(o.lot.remaining_qty) || 0) > 0)
                    .sort((a, b) => new Date(a.lot.created_at || 0) - new Date(b.lot.created_at || 0));
                
                availableLotsWithIndex.forEach(({ lot, idx }) => {
                    if (neededQty <= 0) return;
                    const remaining = parseFloat(lot.remaining_qty) || 0;
                    const takeQty = Math.min(remaining, neededQty);
                    
                    lot.remaining_qty = remaining - takeQty;
                    modifiedLotsMap.set(idx, lot.remaining_qty);
                    neededQty -= takeQty;
                    
                    const price = parseFloat(item.price) || (parseFloat(lot.price_a) || 0);
                    newItems.push({
                        detail_id: targetTx.id + "-" + (newItems.length + 1),
                        product_id: pId,
                        lot_id: lot.lot_id,
                        qty: takeQty,
                        unit_cost: parseFloat(lot.cost) || 0,
                        price: price,
                        subtotal: takeQty * price
                    });
                });
                
                // หากยังมีจำนวนที่เบิกเกินสต็อกคงเหลือ (ยอดติดลบ / Backorder)
                if (neededQty > 0) {
                    const fallbackPrice = parseFloat(item.price) || (parseFloat(product.price_a) || 0);
                    newItems.push({
                        detail_id: targetTx.id + "-" + (newItems.length + 1),
                        product_id: pId,
                        lot_id: "LOT-BACKORDER-" + pId,
                        qty: neededQty,
                        unit_cost: parseFloat(product.cost) || 0,
                        price: fallbackPrice,
                        subtotal: neededQty * fallbackPrice,
                        is_backorder: true
                    });
                }
                
                applyKhaoYoiStockDelta(product, -(parseFloat(item.qty) || 0));
            });
            
            const calcPartsTotal = newItems.reduce((sum, it) => sum + (it.subtotal || 0), 0);
            const laborCost = parseFloat(targetTx.labor_cost) || 0;
            targetTx.items = newItems;
            targetTx.parts_total = calcPartsTotal;
            targetTx.total_price = calcPartsTotal + laborCost;
        }
        
        targetTx.approval_status = newStatus;
        targetTx.approval_date = dateStr;
        targetTx.approval_by = approverName;
        targetTx.approval_by_email = approverEmail;
        if (newStatus === "Approved" && (!targetTx.approver || !String(targetTx.approver).trim() || String(targetTx.approver).trim() === '-')) {
            targetTx.approver = approverName;
            targetTx.approver_email = approverEmail;
        }
        if (payload.approver_signature) {
            targetTx.approver_signature = payload.approver_signature;
        }
        targetTx.approval_note = note;
        updates[`transactions/${txIndex}`] = targetTx;
    }
    
    modifiedProdIndices.forEach(pIdx => {
        updates[`appData/products/${pIdx}/stock_qty`] = products[pIdx].stock_qty;
        if (Array.isArray(products[pIdx].branch_stocks)) {
            updates[`appData/products/${pIdx}/branch_stocks`] = products[pIdx].branch_stocks;
        }
    });
    modifiedLotsMap.forEach((remQty, lIdx) => {
        if (lIdx < initialLotsLen) {
            updates[`lots/${lIdx}/remaining_qty`] = remQty;
        }
    });
    for (let i = initialLotsLen; i < lots.length; i++) {
        updates[`lots/${i}`] = lots[i];
    }
    
    await firebase.database().ref().update(updates);
    transactionsCache = null;
    
    db.products = products;
    db.lots = lots;
    db.transactions = transactions;
    invalidateLocalCache();
    scheduleUpdateViews();
    
    return { status: "success", transaction: targetTx };
}

async function executeDirectDeleteTransaction(payload) {
    const txId = String(payload.transaction_id || payload.id).trim();
    const snapshot = await firebase.database().ref('transactions').get();
    let transactions = ensureArray(snapshot.val());
    transactions = transactions.filter(t => String(t.id).trim() !== txId);
    await firebase.database().ref('transactions').set(transactions);
    transactionsCache = null;
    db.transactions = transactions;
    invalidateLocalCache();
}

async function executeDirectAddMapping(payload) {
    const machId = String(payload.machine_id).trim();
    const productIds = Array.isArray(payload.product_ids) ? payload.product_ids : (payload.product_id ? [payload.product_id] : []);
    let mappings = (db && Array.isArray(db.mappings)) ? db.mappings : [];
    if (mappings.length === 0) {
        const snap = await firebase.database().ref('mappings').get();
        mappings = ensureArray(snap.val());
    }
    let added = false;
    productIds.forEach(pid => {
        const pStr = String(pid).trim();
        if (pStr && !mappings.some(m => String(m.machine_id).trim() === machId && String(m.product_id).trim() === pStr)) {
            mappings.push({ machine_id: machId, product_id: pStr });
            added = true;
        }
    });
    if (added) {
        const newMapTs = Date.now();
        currentLastUpdated = newMapTs;
        await Promise.all([
            firebase.database().ref('mappings').set(mappings),
            firebase.database().ref('appData/mappings').set(mappings),
            firebase.database().ref('appData/lastUpdated').set(newMapTs)
        ]);
        db.mappings = mappings;
        invalidateLocalCache();
        scheduleUpdateViews();
        syncToAppsScriptInBackground('addMapping', payload);
    }
}

async function executeDirectDeleteMapping(payload) {
    const machId = String(payload.machine_id).trim();
    const prodId = String(payload.product_id).trim();
    let mappings = (db && Array.isArray(db.mappings)) ? db.mappings : [];
    if (mappings.length === 0) {
        const snap = await firebase.database().ref('mappings').get();
        mappings = ensureArray(snap.val());
    }
    const idx = mappings.findIndex(m => String(m.machine_id).trim() === machId && String(m.product_id).trim() === prodId);
    if (idx !== -1) {
        mappings.splice(idx, 1);
        const newMapTs = Date.now();
        currentLastUpdated = newMapTs;
        await Promise.all([
            firebase.database().ref('mappings').set(mappings),
            firebase.database().ref('appData/mappings').set(mappings),
            firebase.database().ref('appData/lastUpdated').set(newMapTs)
        ]);
        db.mappings = mappings;
        invalidateLocalCache();
        scheduleUpdateViews();
        syncToAppsScriptInBackground('deleteMapping', payload);
    }
}

async function executeDirectSaveSettings(payload) {
    const snapshot = await firebase.database().ref('appData/settings').get();
    let settings = snapshot.val() || {};
    settings.isShowPriceBForGuest = Boolean(payload.isShowPriceBForGuest);
    settings.isShowPriceCForGuest = Boolean(payload.isShowPriceCForGuest);
    await firebase.database().ref('appData/settings').set(settings);
    db.settings = settings;
    invalidateLocalCache();
}

// Global Fetch Interceptor to bypass Apps Script
window.fetch = async function (url, options) {
    if (options && options.headers && (options.headers['X-Skip-Interceptor'] || options.headers['X-Background-Sync'])) {
        return originalFetch.apply(this, arguments);
    }
    if (typeof url === 'string' && url.includes(API_URL) && options && options.method === 'POST') {
        try {
            const body = JSON.parse(options.body);
            const action = body.action;
            const payload = body.payload;
            
            if (BYPASS_ACTIONS.includes(action)) {
                if ((action === 'addManual' || action === 'editManual') && payload) {
                    const hasNewBase64 = (typeof payload.file_url === 'string' && payload.file_url.startsWith('data:')) ||
                        (Array.isArray(payload.files) && payload.files.some(f => f && typeof f.file_url === 'string' && f.file_url.startsWith('data:')));
                    if (hasNewBase64) {
                        const upResult = await uploadManualViaAppsScript(action, payload);
                        return new Response(JSON.stringify(upResult), {
                            status: 200,
                            headers: { 'Content-Type': 'application/json' }
                        });
                    }
                }
                console.log("[Firebase Bypass] Intercepting action: " + action);
                const result = await handleActionDirectlyOnFirebase(action, payload);
                syncToAppsScriptInBackground(action, payload);
                return new Response(JSON.stringify(result), {
                    status: 200,
                    headers: { 'Content-Type': 'application/json' }
                });
            }
        } catch (e) {
            console.error("Fetch interceptor parse error: ", e);
        }
    }
    return originalFetch.apply(this, arguments);
};

console.log("[Firebase Bypass] Interceptor activated successfully.");
