/**
 * ====================================================================
 * Spare Parts QCM - Catalog Module (js/catalog.js)
 * ====================================================================
 * Product & machine catalog display, search/filters, product details modal,
 * machine mapping, product/machine CRUD, QR Code generator, and manual system.
 */

        function openCustomSelect(type) {
            const dropdown = document.getElementById('dropdown_filter' + (type === 'category' ? 'Category' : 'Machine'));
            dropdown.classList.remove('hidden');
            renderCustomSelect(type, true);
            setTimeout(() => { document.getElementById('input_filter' + (type === 'category' ? 'Category' : 'Machine')).select(); }, 10);
        }

        function filterCustomSelect(type) {
            const dropdown = document.getElementById('dropdown_filter' + (type === 'category' ? 'Category' : 'Machine'));
            dropdown.classList.remove('hidden');
            renderCustomSelect(type, false);
        }

        function renderCustomSelect(type, forceShowAll = false) {
            const isCat = type === 'category';
            const inputId = isCat ? 'input_filterCategory' : 'input_filterMachine';
            const dropdownId = isCat ? 'dropdown_filterCategory' : 'dropdown_filterMachine';
            
            const keywordString = forceShowAll ? '' : document.getElementById(inputId).value.toLowerCase();
            const keywords = keywordString.split(/\s+/).filter(k => k.length > 0);
            const dropdown = document.getElementById(dropdownId);
            dropdown.innerHTML = '';
            
            let allOptionHtml = `
                <div class="px-4 py-2.5 hover:bg-blue-50 cursor-pointer border-b border-gray-100 transition text-gray-800 font-medium bg-gray-50" 
                     onclick="selectCustomOption('${type}', 'all', '')">
                    -- ${isCat ? 'ทุกประเภทอะไหล่' : 'ทุกเครื่องจักร'} --
                </div>`;
            dropdown.insertAdjacentHTML('beforeend', allOptionHtml);

            let matchCount = 0;
            if (isCat) {
                catalogCategories.forEach(c => {
                    const textToSearch = c.toLowerCase();
                    if (keywords.length === 0 || keywords.every(kw => textToSearch.includes(kw))) {
                        dropdown.insertAdjacentHTML('beforeend', `<div class="px-4 py-2.5 hover:bg-blue-50 cursor-pointer border-b border-gray-100 transition text-gray-700" onclick="selectCustomOption('category', '${escapeForJS(c)}', '${escapeForJS(c)}')">${escapeHTML(c)}</div>`);
                        matchCount++;
                    }
                });
            } else {
                const displayLimit = 50;
                catalogMachines.forEach(m => {
                    const textToSearch = `${m.id} ${m.name}`.toLowerCase();
                    if (keywords.length === 0 || keywords.every(kw => textToSearch.includes(kw))) {
                        if (matchCount < displayLimit) {
                            dropdown.insertAdjacentHTML('beforeend', `<div class="px-4 py-2.5 hover:bg-blue-50 cursor-pointer border-b border-gray-100 transition" onclick="selectCustomOption('machine', '${escapeForJS(m.id)}', '${escapeForJS(m.id)} : ${escapeForJS(m.name)}')"><span class="font-bold text-blue-700">${escapeHTML(m.id)}</span> : <span class="text-gray-700">${escapeHTML(m.name)}</span></div>`);
                        }
                        matchCount++;
                    }
                });
                if (matchCount > displayLimit) {
                    dropdown.insertAdjacentHTML('beforeend', `<div class="px-4 py-2 text-center bg-amber-50 text-xs text-amber-600 font-medium border-t border-amber-100"><i class="fa-solid fa-info-circle mr-1"></i>พบอีก ${matchCount - displayLimit} รายการ — พิมพ์เพิ่มเพื่อค้นหา</div>`);
                }
            }
            if (matchCount === 0 && keywords.length > 0) dropdown.insertAdjacentHTML('beforeend', `<div class="px-4 py-3 text-gray-400 text-sm text-center">ไม่พบข้อมูลที่ค้นหา</div>`);
        }

        function selectCustomOption(type, value, displayLabel) {
            const isCat = type === 'category';
            const inputId = isCat ? 'input_filterCategory' : 'input_filterMachine';
            const hiddenId = isCat ? 'filterCategory' : 'filterMachine';
            const dropdownId = isCat ? 'dropdown_filterCategory' : 'dropdown_filterMachine';
            
            document.getElementById(hiddenId).value = value;
            document.getElementById(inputId).value = displayLabel; 
            document.getElementById(dropdownId).classList.add('hidden');
            
            currentCatalogPage = 1;
            
            if(!isCat && value !== 'all') {
                setCatalogMode('products');
            } else {
                renderCatalog();
            }
        }


        function toggleShowCost(checkboxElement) {
            isShowCostInCatalog = checkboxElement.checked;
            renderCatalog(); 
        }

        async function toggleShowGuestPriceB(checkboxElement) {
            isShowPriceBForGuest = checkboxElement.checked;
            renderCatalog();
            await saveSettingsToServer();
        }

        async function toggleShowGuestPriceC(checkboxElement) {
            isShowPriceCForGuest = checkboxElement.checked;
            renderCatalog();
            await saveSettingsToServer();
        }

        async function saveSettingsToServer() {
            try {
                let payload = {
                    isShowPriceBForGuest: isShowPriceBForGuest,
                    isShowPriceCForGuest: isShowPriceCForGuest
                };
                let res = await fetch(API_URL, { method: 'POST', body: JSON.stringify({ action: 'saveSettings', payload: payload }) });
                let result = await res.json();
                if (result.status !== 'success') {
                    showToast('ไม่สามารถบันทึกการตั้งค่าไปยังเซิร์ฟเวอร์ได้: ' + result.message, 'error');
                }
            } catch (err) {
                showToast('เกิดข้อผิดพลาดในการเชื่อมต่อเพื่อบันทึกการตั้งค่า', 'error');
            }
        }

        async function toggleProductCancelStatus(id, isChecked) {
            const p = db.products.find(x => x.id == id);
            if (!p) return;
            
            let newNote = isChecked ? 'ยกเลิกใช้' : '';
            if (!isChecked && p.note) {
                newNote = p.note.replace('ยกเลิกใช้', '').trim();
            } else if (isChecked) {
                if (p.note && !p.note.includes('ยกเลิกใช้')) {
                    newNote = (p.note + '\nยกเลิกใช้').trim();
                } else {
                    newNote = 'ยกเลิกใช้';
                }
            }

            showLoading('กำลังบันทึกสถานะ...');
            try {
                let payload = { 
                    id: p.id, name: p.name, unit: p.unit, 
                    cost: p.cost, category: p.category, note: newNote, imageBase64: null,
                    price_a: p.price_a,
                    price_b: p.price_b,
                    price_c: p.price_c,
                    stock_qty: p.stock_qty
                };
                let res = await fetch(API_URL, { method: 'POST', body: JSON.stringify({ action: 'editProduct', payload: payload }) });
                let result = await res.json();
                if (result.status === 'success') { 
                    showToast('อัปเดตสถานะสำเร็จ'); 
                    fetchData(true);
                } else { 
                    showToast('เกิดข้อผิดพลาด: ' + result.message, 'error'); 
                    fetchData(true);
                }
            } catch (err) { 
                showToast('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้', 'error'); 
                fetchData(true);
            }
            hideLoading();
        }

        function getShortBranchLabel(name) {
            const s = String(name || '').trim();
            if (!s) return 'คลังหลัก';
            if (s.includes('เขาย้อย') || s.includes('เพชรบุรี')) return 'เขาย้อย';
            if (s.includes('กรุงเทพ') || s.includes('สำนักงานใหญ่')) return 'กรุงเทพฯ';
            return s.replace(/^สาขา\s*/, '').trim() || s;
        }

        function renderProductBranchStockBadges(p, compact = false) {
            if (!p || !Array.isArray(p.branch_stocks) || p.branch_stocks.length === 0) return '';
            const unitLabel = escapeHTML(p.unit || 'ชิ้น');

            if (compact) {
                const rowsHtml = p.branch_stocks.map(b => {
                    const label = b.shortName || getShortBranchLabel(b.name);
                    const qty = Number(b.onHand) || 0;
                    const reserved = Number(b.reserved) || 0;
                    const incoming = Number(b.incoming) || 0;
                    const avail = b.available !== undefined ? (Number(b.available) || 0) : Math.max(0, qty - reserved);
                    const cls = qty > 0
                        ? 'bg-emerald-50/90 text-emerald-700 border-emerald-200/80'
                        : 'bg-slate-50 text-slate-400 border-slate-200/80';
                    const tooltip = `${b.name || label}: คงเหลือ ${qty} | จอง ${reserved} | สั่งซื้อ ${incoming} | พร้อมขาย ${avail}`;
                    return `<div title="${escapeHTML(tooltip)}" class="flex items-center justify-between gap-2 px-2 py-0.5 rounded text-[10px] font-semibold border ${cls}"><span>${escapeHTML(label)}</span><b class="font-mono">${qty.toLocaleString()}</b></div>`;
                }).join('');
                return `<div class="flex flex-col gap-1 mt-1.5 min-w-[100px]">${rowsHtml}</div>`;
            }

            // หน้าแคตตาล็อก: แสดงยอดคงเหลือแยกแต่ละสาขาคนละบรรทัดชัดเจนในการ์ดเดียวกัน
            const linesHtml = p.branch_stocks.map((b, idx) => {
                const fullLabel = b.name || b.shortName || getShortBranchLabel(b.name);
                const qty = Number(b.onHand) || 0;
                const reserved = Number(b.reserved) || 0;
                const incoming = Number(b.incoming) || 0;
                const avail = b.available !== undefined ? (Number(b.available) || 0) : Math.max(0, qty - reserved);
                const tooltip = `${fullLabel}: คงเหลือ ${qty} | จอง ${reserved} | สั่งซื้อ ${incoming} | พร้อมขาย ${avail}`;
                const qtyColor = qty <= 0 ? 'text-slate-400' : (qty <= 5 ? 'text-amber-600' : 'text-emerald-700');
                const dotColor = qty <= 0 ? 'text-slate-300' : (qty <= 5 ? 'text-amber-500' : 'text-emerald-500');
                const borderTop = idx > 0 ? 'border-t border-emerald-100/80 pt-1.5' : '';
                return `
                    <div title="${escapeHTML(tooltip)}" class="flex items-center justify-between gap-2 text-xs ${borderTop}">
                        <span class="text-slate-600 font-medium flex items-center gap-1.5 min-w-0 truncate">
                            <i class="fa-solid fa-warehouse text-[10px] ${dotColor} flex-shrink-0"></i>
                            <span class="truncate">${escapeHTML(fullLabel)}</span>
                        </span>
                        <span class="font-bold font-mono ${qtyColor} whitespace-nowrap flex-shrink-0">
                            ${qty.toLocaleString()} <span class="text-[10px] font-normal text-slate-400">${unitLabel}</span>${incoming > 0 ? `<span class="text-[10px] font-semibold text-sky-600 ml-1">(+${incoming.toLocaleString()})</span>` : ''}
                        </span>
                    </div>`;
            }).join('');

            return `<div class="mb-3 bg-emerald-50/50 border border-emerald-100 rounded-xl px-3 py-2 space-y-1.5">${linesHtml}</div>`;
        }

        function setCatalogMode(mode) {
            currentCatalogPage = 1;
            currentCatalogMode = mode;
            const btnProd = document.getElementById('tabModeProducts');
            const btnMach = document.getElementById('tabModeMachines');
            
            if(mode === 'products') {
                btnProd.className = 'flex-1 sm:flex-none px-5 py-2 rounded-lg text-sm font-bold transition-all shadow-sm bg-white text-blue-600';
                btnMach.className = 'flex-1 sm:flex-none px-5 py-2 rounded-lg text-sm font-bold transition-all text-gray-500 hover:text-gray-700';
                document.getElementById('filterCategoryContainer').classList.remove('hidden');
                document.getElementById('filterMachineContainer').classList.remove('hidden');
            } else {
                btnMach.className = 'flex-1 sm:flex-none px-5 py-2 rounded-lg text-sm font-bold transition-all shadow-sm bg-white text-blue-600';
                btnProd.className = 'flex-1 sm:flex-none px-5 py-2 rounded-lg text-sm font-bold transition-all text-gray-500 hover:text-gray-700';
                document.getElementById('filterCategoryContainer').classList.add('hidden');
                document.getElementById('filterMachineContainer').classList.add('hidden');
            }
            renderCatalog();
        }

        function renderMachineBanner(machineId) {
            const banner = document.getElementById('selectedMachineBanner');
            if (machineId === 'all') {
                banner.classList.add('hidden');
                return;
            }
            
            const m = db.machines.find(x => x.id == machineId);
            if (!m) {
                banner.classList.add('hidden');
                return;
            }

            banner.classList.remove('hidden');
            
            const imgSrc = formatImageUrl(m.image_url, 400);
            const costVal = parseFloat(String(m.cost).replace(/,/g, '')) || 0;
            const costStr = costVal.toLocaleString('th-TH', {minimumFractionDigits: 2, maximumFractionDigits: 2});
            const pA = fNumberM(m.price_a, costVal * 2.1);
            const pB = fNumberM(m.price_b, costVal * 1.7);
            const pC = fNumberM(m.price_c, costVal * 1.3);
            
            // คำนวณจำนวนอะไหล่ที่เชื่อมโยงกับเครื่องจักรนี้
            const validProductIds = new Set(db.products.map(p => String(p.id).trim()));
            let partsCount = 0;
            db.mappings.forEach(mapEntry => {
                if (String(mapEntry.machine_id).trim() === String(machineId).trim()) {
                    const pid = String(mapEntry.product_id).trim();
                    if (validProductIds.has(pid)) {
                        partsCount++;
                    }
                }
            });
            
            let costHtml = (isShowCostInCatalog && isLoggedIn) ? `<div class="bg-red-500/20 border border-red-400/30 px-3 py-1.5 rounded-lg text-red-200 text-sm font-medium">ต้นทุน: <span class="text-white font-bold text-base ml-1">฿${costStr}</span></div>` : '';
            
            let metaHtml = `
                <div class="flex flex-wrap gap-x-4 gap-y-1.5 mt-3 text-xs text-slate-300 border-t border-white/10 pt-3">
                    ${m.group ? `<span><i class="fa-solid fa-folder mr-1.5 text-purple-400"></i><strong>กลุ่มเครื่องจักร:</strong> ${escapeHTML(m.group)}</span>` : ''}
                    ${(isLoggedIn && m.supplier) ? `<span><i class="fa-solid fa-truck-field mr-1.5 text-blue-400"></i><strong>ซัพพลายเออร์:</strong> ${escapeHTML(m.supplier)}</span>` : ''}
                    ${m.storage ? `<span><i class="fa-solid fa-map-location-dot mr-1.5 text-emerald-400"></i><strong>พื้นที่จัดเก็บ:</strong> ${escapeHTML(m.storage)}</span>` : ''}
                </div>
            `;

            banner.innerHTML = `
                <div class="absolute -right-10 -top-10 text-9xl text-white opacity-5 pointer-events-none"><i class="fa-solid fa-cogs"></i></div>
                <div class="flex flex-col md:flex-row gap-6 items-start relative z-10">
                    <div class="flex-shrink-0 bg-white/10 p-2 rounded-xl border border-white/20 flex items-center justify-center overflow-hidden self-center md:self-start">
                        <img src="${escapeHTML(imgSrc)}" referrerpolicy="no-referrer" class="max-w-[140px] max-h-[140px] md:max-w-[160px] md:max-h-[160px] w-auto h-auto object-contain rounded-lg bg-slate-100" onerror="handleImgError(this, '${escapeForJS(m.image_url || '')}')">
                    </div>
                    <div class="flex-1 w-full">
                        <div class="flex flex-wrap items-center gap-3 mb-2">
                            <span class="bg-blue-500 text-white text-xs font-bold px-2.5 py-1 rounded-md tracking-wider shadow-sm">${escapeHTML(m.id)}</span>
                            <h3 class="text-2xl md:text-3xl font-bold text-white tracking-tight">${escapeHTML(m.name)}</h3>
                        </div>
                        <p class="text-slate-300 text-sm mb-4 line-clamp-2 leading-relaxed max-w-2xl">${escapeHTML(m.note || 'ไม่มีข้อมูลรายละเอียดเพิ่มเติม')}</p>
                        
                        <div class="flex flex-wrap gap-3 mt-auto">
                            ${costHtml}
                            ${(isLoggedIn && currentUser && currentUser.role !== 'ADMIN' && currentUser.role !== 'Manager') ? `
                                ${(currentUser.priceLevel === 'B') ? `
                                    <div class="bg-white/10 border border-white/10 px-3 py-1.5 rounded-lg text-green-200 text-sm">ราคา: <span class="text-white font-bold ml-1">฿${pB}</span></div>
                                ` : (currentUser.priceLevel === 'C') ? `
                                    <div class="bg-white/10 border border-white/10 px-3 py-1.5 rounded-lg text-orange-200 text-sm">ราคา: <span class="text-white font-bold ml-1">฿${pC}</span></div>
                                ` : (currentUser.priceLevel === 'COST') ? `
                                    <div class="bg-white/10 border border-white/10 px-3 py-1.5 rounded-lg text-purple-200 text-sm">ราคา: <span class="text-white font-bold ml-1">฿${p.cost}</span></div>
                                ` : `
                                    <div class="bg-white/10 border border-white/10 px-3 py-1.5 rounded-lg text-blue-200 text-sm">ราคา: <span class="text-white font-bold ml-1">฿${pA}</span></div>
                                `}
                            ` : `
                                <div class="bg-white/10 border border-white/10 px-3 py-1.5 rounded-lg text-blue-200 text-sm">${(isLoggedIn || isShowPriceBForGuest || isShowPriceCForGuest) ? 'กลาง:' : 'ราคา:'} <span class="text-white font-bold ml-1">฿${pA}</span></div>
                                ${(isLoggedIn || isShowPriceBForGuest) ? `
                                <div class="bg-white/10 border border-white/10 px-3 py-1.5 rounded-lg text-green-200 text-sm">ตัวแทน: <span class="text-white font-bold ml-1">฿${pB}</span></div>
                                ` : ''}
                                ${(isLoggedIn || isShowPriceCForGuest) ? `
                                <div class="bg-white/10 border border-white/10 px-3 py-1.5 rounded-lg text-orange-200 text-sm">เครือ: <span class="text-white font-bold ml-1">฿${pC}</span></div>
                                ` : ''}
                            `}
                            <div class="bg-white/10 border border-white/10 px-3 py-1.5 rounded-lg text-slate-200 text-sm font-medium"><i class="fa-solid fa-gears mr-1"></i>Spare Parts จำนวน: <span class="text-white font-bold ml-1">${partsCount}</span> ชิ้น</div>
                        </div>
                        ${metaHtml}
                    </div>
                    <div class="absolute top-0 right-0 hidden md:block">
                        <button onclick="document.getElementById('filterMachine').value='all'; document.getElementById('input_filterMachine').value=''; renderCatalog();" class="text-slate-400 hover:text-white bg-slate-800 hover:bg-red-500/80 transition-all p-2 rounded-lg text-xs font-medium border border-slate-600 shadow-sm"><i class="fa-solid fa-times mr-1"></i> ล้างการกรอง</button>
                    </div>
                </div>
            `;
        }

        function renderCatalog() {
            const grid = document.getElementById('productGrid');
            const searchKeywordString = document.getElementById('searchInput').value.toLowerCase();
            const searchKeywords = searchKeywordString.split(/\s+/).filter(k => k.length > 0);
            grid.innerHTML = '';

            const limit = parseInt(document.getElementById('catalogLimit').value) || 200;

            if (currentCatalogMode === 'products') {
                const selectedCategory = document.getElementById('filterCategory').value;
                const selectedMachine = document.getElementById('filterMachine').value;
                
                renderMachineBanner(selectedMachine);

                // สร้าง Set สำหรับ lookup O(1) เวลากรองตามเครื่องจักร
                let mappedProductIds = new Set();
                if (selectedMachine !== 'all') {
                    const selMachStr = String(selectedMachine).trim();
                    db.mappings.forEach(m => {
                        if (String(m.machine_id).trim() === selMachStr) {
                            mappedProductIds.add(String(m.product_id).trim());
                        }
                    });
                }

                let filteredProducts = db.products.filter(p => {
                    const textToSearch = `${p.id} ${p.name} ${p.group || ''} ${p.supplier || ''} ${p.storage || ''}`.toLowerCase();
                    const matchSearch = searchKeywords.length === 0 || searchKeywords.every(kw => textToSearch.includes(kw));
                    let matchCategory = selectedCategory === 'all' || p.category === selectedCategory;
                    let matchMachine = selectedMachine === 'all' || mappedProductIds.has(String(p.id).trim());
                    return matchSearch && matchCategory && matchMachine;
                });

                filteredProducts.sort((a, b) => {
                    const aCancelled = a.note && (a.note.trim() === 'ยกเลิกใช้' || a.note.includes('ยกเลิกใช้'));
                    const bCancelled = b.note && (b.note.trim() === 'ยกเลิกใช้' || b.note.includes('ยกเลิกใช้'));
                    if (aCancelled && !bCancelled) return 1;
                    if (!aCancelled && bCancelled) return -1;
                    return 0;
                });

                if (filteredProducts.length === 0) {
                    grid.innerHTML = `<div class="col-span-full py-16 flex flex-col items-center justify-center text-gray-400"><i class="fa-solid fa-box-open text-5xl mb-4 opacity-50"></i><p class="text-lg">ไม่พบข้อมูลสินค้าที่ตรงกับเงื่อนไข</p></div>`;
                    renderCatalogPagination(0);
                    return;
                }

                // สร้าง machineMap สำหรับ O(1) lookup เครื่องจักรจาก mapping
                const machineMap = new Map();
                db.machines.forEach(m => machineMap.set(String(m.id).trim(), m));
                const productToMachinesMap = new Map();
                db.mappings.forEach(m => {
                    const pid = String(m.product_id).trim();
                    const mac = machineMap.get(String(m.machine_id).trim());
                    if (mac) {
                        if (!productToMachinesMap.has(pid)) productToMachinesMap.set(pid, []);
                        productToMachinesMap.get(pid).push(mac);
                    }
                });

                const totalItems = filteredProducts.length;
                const totalPages = Math.ceil(totalItems / limit);
                
                if (currentCatalogPage > totalPages) currentCatalogPage = totalPages;
                if (currentCatalogPage < 1) currentCatalogPage = 1;
                
                const startIndex = (currentCatalogPage - 1) * limit;
                const endIndex = startIndex + limit;
                const pageProducts = filteredProducts.slice(startIndex, endIndex);

                pageProducts.forEach(p => {
                    const relatedMachines = productToMachinesMap.get(String(p.id).trim()) || [];
                    const machineCount = relatedMachines.length;
                    let machineBtnHtml = '';
                    if (machineCount > 0) {
                        machineBtnHtml = `
                            <button type="button" 
                                    onclick="event.stopPropagation(); openProductMachinesModal('${escapeForJS(p.id)}')" 
                                    class="w-full py-2.5 px-3.5 rounded-xl bg-slate-50 hover:bg-blue-50/80 active:bg-blue-100/70 border border-slate-200/80 hover:border-blue-300 text-slate-700 hover:text-blue-700 font-medium text-xs flex items-center justify-between transition-all duration-200 group/btn shadow-xs">
                                <span class="flex items-center gap-2">
                                    <span class="w-6 h-6 rounded-lg bg-blue-100/70 text-blue-600 flex items-center justify-center text-[11px] group-hover/btn:bg-blue-600 group-hover/btn:text-white transition-colors">
                                        <i class="fa-solid fa-industry"></i>
                                    </span>
                                    <span class="font-semibold text-slate-700 group-hover/btn:text-blue-700">ใช้กับเครื่องจักร</span>
                                </span>
                                <span class="inline-flex items-center gap-1.5 bg-white group-hover/btn:bg-blue-600 group-hover/btn:text-white px-2.5 py-1 rounded-lg text-xs font-bold text-blue-600 border border-blue-200/60 group-hover/btn:border-blue-600 transition-all shadow-xs">
                                    <span>${machineCount} เครื่อง</span>
                                    <i class="fa-solid fa-chevron-right text-[10px] group-hover/btn:translate-x-0.5 transition-transform"></i>
                                </span>
                            </button>
                        `;
                    } else {
                        machineBtnHtml = `
                            <div class="w-full py-2.5 px-3.5 rounded-xl bg-gray-50 border border-dashed border-gray-200 text-gray-400 text-xs flex items-center justify-between">
                                <span class="flex items-center gap-2">
                                    <span class="w-6 h-6 rounded-lg bg-gray-100 text-gray-400 flex items-center justify-center text-[11px]">
                                        <i class="fa-solid fa-industry"></i>
                                    </span>
                                    <span class="font-normal text-gray-400">ใช้กับเครื่องจักร</span>
                                </span>
                                <span class="text-xs text-gray-400 italic">ยังไม่ระบุ</span>
                            </div>
                        `;
                    }

                    let imgSource = formatImageUrl(p.image_url, 400);

                    const costVal = parseFloat(String(p.cost).replace(/,/g, '')) || 0;
                    const costStr = costVal.toLocaleString('th-TH', {minimumFractionDigits: 2, maximumFractionDigits: 2});
                    const pA = fNumber(p.price_a, costVal * 2.1);
                    const pB = fNumber(p.price_b, costVal * 1.7);
                    const pC = fNumber(p.price_c, costVal * 1.3);

                    let costLineHtml = (isShowCostInCatalog && isLoggedIn) ? `<div class="flex justify-between items-center text-sm bg-red-50 px-2 py-1.5 rounded-lg mb-3 border border-red-100"><span class="text-red-700 font-medium">ราคาต้นทุน:</span><span class="font-bold text-red-600 text-base">฿${costStr} ต่อ ${escapeHTML(p.unit || 'ชิ้น')}</span></div>` : '';

                    const isCancelled = p.note && (p.note.trim() === 'ยกเลิกใช้' || p.note.includes('ยกเลิกใช้'));

                    const noteHtml = p.note ? `
                                <div class="mb-3 flex items-start gap-1.5 ${isCancelled ? 'bg-red-50 border border-red-100 text-red-800' : 'bg-amber-50 border border-amber-100 text-amber-800'} rounded-lg px-2.5 py-2">
                                    <i class="fa-solid ${isCancelled ? 'fa-circle-xmark text-red-500' : 'fa-note-sticky text-amber-400'} text-xs mt-0.5 flex-shrink-0"></i>
                                    <p class="text-xs ${isCancelled ? 'font-semibold text-red-700' : 'text-amber-800'} line-clamp-2 leading-relaxed" title="${escapeHTML(p.note)}">${escapeHTML(p.note)}</p>
                                </div>` : '';

                    let card = `
                        <div onclick="openProductDetailModal('${escapeForJS(p.id)}')" class="${isCancelled ? 'bg-red-50/20 border-red-200 hover:border-red-300' : 'bg-white border-gray-100 hover:border-blue-200'} rounded-2xl shadow-sm border overflow-hidden hover:shadow-lg transition-all duration-300 group flex flex-col h-full transform hover:-translate-y-1 cursor-pointer">
                            <div class="h-48 sm:h-52 bg-slate-50 overflow-hidden relative flex-shrink-0 flex items-center justify-center">
                                <img src="${escapeHTML(imgSource)}" alt="${escapeHTML(p.name)}" loading="lazy" decoding="async" referrerpolicy="no-referrer" class="max-w-full max-h-full object-contain p-2 group-hover:scale-105 transition duration-500 ${isCancelled ? 'opacity-50 grayscale-[30%]' : ''}" onerror="handleImgError(this, '${escapeForJS(p.image_url || '')}')">
                                <div class="absolute top-3 left-3 bg-white/90 backdrop-blur px-2.5 py-1 rounded-md text-xs font-bold text-gray-800 shadow-sm border border-gray-100">${escapeHTML(p.id)}</div>
                                <button class="img-zoom-btn" onclick="event.stopPropagation(); openImageLightbox('${escapeForJS(p.image_url || imgSource)}', '${escapeForJS(p.name)}')">
                                    <i class="fa-solid fa-magnifying-glass-plus"></i> ขยายภาพ
                                </button>
                                ${isCancelled ? `
                                <div class="absolute top-0 right-0 overflow-hidden w-24 h-24 pointer-events-none z-20">
                                    <div class="absolute bg-red-600 text-white text-[10px] font-bold text-center py-1 w-[140px] top-[22px] -right-[35px] rotate-45 shadow-sm uppercase tracking-wider">
                                        ยกเลิกใช้
                                    </div>
                                </div>
                                ` : ''}
                            </div>
                            <div class="p-5 flex flex-col flex-1">
                                <h3 class="text-lg font-bold ${isCancelled ? 'text-gray-400 line-through decoration-red-500 decoration-2' : 'text-gray-800'} mb-1 line-clamp-2 leading-tight group-hover:text-blue-600 transition-colors" title="${escapeHTML(p.name)}">${escapeHTML(p.name)}</h3>
                                <div class="flex flex-wrap gap-2 mb-3">
                                    <span class="text-xs font-medium text-blue-500 bg-blue-50 px-2 py-0.5 rounded border border-blue-100">${escapeHTML(p.category) || 'ไม่ระบุประเภท'}</span>
                                    <span class="text-xs font-medium text-slate-600 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">หน่วย: ${escapeHTML(p.unit) || 'ชิ้น'}</span>
                                    ${(Array.isArray(p.branch_stocks) && p.branch_stocks.length > 0) ? '' : (
                                      p.stock_qty < 0 ? 
                                        `<span class="text-xs font-bold text-red-600 bg-red-50 px-2 py-0.5 rounded border border-red-200"><i class="fa-solid fa-triangle-exclamation mr-1"></i>ติดลบ: ${p.stock_qty}</span>` : 
                                      (p.stock_qty == 0 ? 
                                        `<span class="text-xs font-bold text-amber-600 bg-amber-50 px-2 py-0.5 rounded border border-amber-200"><i class="fa-solid fa-circle-exclamation mr-1"></i>หมดสต็อก</span>` : 
                                      (p.stock_qty <= 5 ? 
                                        `<span class="text-xs font-bold text-amber-600 bg-amber-50 px-2 py-0.5 rounded border border-amber-100"><i class="fa-solid fa-circle-exclamation mr-1"></i>เหลือน้อย: ${p.stock_qty}</span>` : 
                                        `<span class="text-xs font-bold text-green-600 bg-green-50 px-2 py-0.5 rounded border border-green-100"><i class="fa-solid fa-circle-check mr-1"></i>คงเหลือ: ${p.stock_qty}</span>`)))}
                                </div>
                                ${renderProductBranchStockBadges(p, false)}
                                <div class="mb-4">
                                    ${costLineHtml}
                                    <div class="space-y-2 bg-slate-50 p-3.5 rounded-xl border border-slate-100">
                                        ${(isLoggedIn && currentUser && currentUser.role === 'user') ? `
                                            ${(currentUser.priceLevel === 'B') ? `
                                                <div class="flex justify-between items-center text-sm"><span class="text-gray-500">ราคา:</span><span class="font-bold text-green-600 text-base">฿${pB} ต่อ ${escapeHTML(p.unit || 'ชิ้น')}</span></div>
                                            ` : (currentUser.priceLevel === 'C') ? `
                                                <div class="flex justify-between items-center text-sm"><span class="text-gray-500">ราคา:</span><span class="font-bold text-orange-600 text-base">฿${pC} ต่อ ${escapeHTML(p.unit || 'ชิ้น')}</span></div>
                                            ` : (currentUser.priceLevel === 'COST') ? `
                                                <div class="flex justify-between items-center text-sm"><span class="text-gray-500">ราคา:</span><span class="font-bold text-purple-600 text-base">฿${fNumber(p.cost, p.cost)} ต่อ ${escapeHTML(p.unit || 'ชิ้น')}</span></div>
                                            ` : `
                                                <div class="flex justify-between items-center text-sm"><span class="text-gray-500">ราคา:</span><span class="font-bold text-blue-600 text-base">฿${pA} ต่อ ${escapeHTML(p.unit || 'ชิ้น')}</span></div>
                                            `}
                                        ` : `
                                            <div class="flex justify-between items-center text-sm"><span class="text-gray-500">${(isLoggedIn || isShowPriceBForGuest || isShowPriceCForGuest) ? 'ราคากลาง:' : 'ราคา:'}</span><span class="font-bold text-blue-600 text-base">฿${pA} ต่อ ${escapeHTML(p.unit || 'ชิ้น')}</span></div>
                                            ${(isLoggedIn || isShowPriceBForGuest) ? `
                                            <div class="flex justify-between items-center text-sm"><span class="text-gray-500">ราคาตัวแทน:</span><span class="font-bold text-green-600 text-base">฿${pB} ต่อ ${escapeHTML(p.unit || 'ชิ้น')}</span></div>
                                            ` : ''}
                                            ${(isLoggedIn || isShowPriceCForGuest) ? `
                                            <div class="flex justify-between items-center text-sm"><span class="text-gray-500">ราคาในเครือ:</span><span class="font-bold text-orange-600 text-base">฿${pC} ต่อ ${escapeHTML(p.unit || 'ชิ้น')}</span></div>
                                            ` : ''}
                                        `}
                                    </div>
                                    <div class="flex flex-wrap gap-x-3 gap-y-1.5 mt-2.5 text-[11px] text-gray-500">
                                        ${p.group ? `<span><i class="fa-solid fa-folder mr-1 text-blue-500/80"></i><strong>กลุ่มสินค้า:</strong> ${escapeHTML(p.group)}</span>` : ''}
                                        ${(isLoggedIn && p.supplier) ? `<span><i class="fa-solid fa-truck-field mr-1 text-slate-500/85"></i><strong>ซัพพลายเออร์:</strong> ${escapeHTML(p.supplier)}</span>` : ''}
                                        ${p.storage ? `<span><i class="fa-solid fa-map-location-dot mr-1 text-emerald-600/80"></i><strong>พื้นที่จัดเก็บ:</strong> ${escapeHTML(p.storage)}</span>` : ''}
                                    </div>
                                </div>
                                ${noteHtml}
                                <div class="border-t border-gray-100 pt-3 mt-auto">
                                    ${machineBtnHtml}
                                </div>
                            </div>
                        </div>
                    `;
                    grid.insertAdjacentHTML('beforeend', card);
                });

                renderCatalogPagination(totalPages);

            } else {
                document.getElementById('selectedMachineBanner').classList.add('hidden');

                const validProductIds = new Set(db.products.map(p => String(p.id).trim()));
                const machinePartsCountMap = new Map();
                db.mappings.forEach(mapEntry => {
                    const pid = String(mapEntry.product_id).trim();
                    if (validProductIds.has(pid)) {
                        const mid = String(mapEntry.machine_id).trim();
                        machinePartsCountMap.set(mid, (machinePartsCountMap.get(mid) || 0) + 1);
                    }
                });

                let filteredMachines = db.machines.filter(m => {
                    const textToSearch = `${m.id} ${m.name} ${m.group || ''} ${m.supplier || ''} ${m.storage || ''}`.toLowerCase();
                    return searchKeywords.length === 0 || searchKeywords.every(kw => textToSearch.includes(kw));
                });

                if (filteredMachines.length === 0) {
                    grid.innerHTML = `<div class="col-span-full py-16 flex flex-col items-center justify-center text-gray-400"><i class="fa-solid fa-industry text-5xl mb-4 opacity-50"></i><p class="text-lg">ไม่พบข้อมูลเครื่องจักรที่ค้นหา</p></div>`;
                    renderCatalogPagination(0);
                    return;
                }

                const totalItemsM = filteredMachines.length;
                const totalPagesM = Math.ceil(totalItemsM / limit);
                
                if (currentCatalogPage > totalPagesM) currentCatalogPage = totalPagesM;
                if (currentCatalogPage < 1) currentCatalogPage = 1;
                
                const startIndexM = (currentCatalogPage - 1) * limit;
                const endIndexM = startIndexM + limit;
                const pageMachines = filteredMachines.slice(startIndexM, endIndexM);

                pageMachines.forEach(m => {
                    let imgSource = formatImageUrl(m.image_url, 400);
                    const clickAction = `openMachineDetailModal('${escapeForJS(m.id)}');`;
                    const partsCount = machinePartsCountMap.get(String(m.id).trim()) || 0;

                    const costVal = parseFloat(String(m.cost).replace(/,/g, '')) || 0;
                    const costStr = costVal.toLocaleString('th-TH', {minimumFractionDigits: 2, maximumFractionDigits: 2});
                    const pA = fNumberM(m.price_a, costVal * 2.1);
                    const pB = fNumberM(m.price_b, costVal * 1.7);
                    const pC = fNumberM(m.price_c, costVal * 1.3);

                    let costLineHtml = (isShowCostInCatalog && isLoggedIn) ? `<div class="flex justify-between items-center text-sm bg-red-50 px-2 py-1.5 rounded-lg mb-3 border border-red-100"><span class="text-red-700 font-medium">ราคาต้นทุน:</span><span class="font-bold text-red-600 text-base">฿${costStr}</span></div>` : '';

                    const isCancelledM = m.note && (m.note.trim() === 'ยกเลิกใช้' || m.note.includes('ยกเลิกใช้'));

                                const mManualsCount = (db && Array.isArray(db.manuals)) ? db.manuals.filter(man => isManualLinkedToMachine(man, m)).length : 0;

                                let card = `
                        <div onclick="${clickAction}" class="${isCancelledM ? 'bg-red-50/20 border-red-200 hover:border-red-300' : 'bg-white border-gray-200 hover:border-purple-300'} rounded-2xl shadow-sm border overflow-hidden hover:shadow-lg transition-all duration-300 group flex flex-col h-full transform hover:-translate-y-1 cursor-pointer">
                            <div class="h-56 bg-slate-800 overflow-hidden relative flex-shrink-0 flex items-center justify-center p-3">
                                <img src="${escapeHTML(imgSource)}" alt="${escapeHTML(m.name)}" loading="lazy" decoding="async" referrerpolicy="no-referrer" class="max-w-full max-h-full object-contain group-hover:scale-105 transition duration-500 rounded ${isCancelledM ? 'opacity-40 grayscale-[30%]' : ''}" onerror="handleImgError(this, '${escapeForJS(m.image_url || '')}')">
                                <div class="absolute inset-0 bg-gradient-to-t from-slate-900/80 to-transparent"></div>
                                <div class="absolute bottom-3 left-4 right-4">
                                    <span class="bg-purple-600 text-white text-[10px] font-bold px-2 py-0.5 rounded uppercase tracking-wider mb-1 inline-block">Machine</span>
                                    <h3 class="text-base font-bold text-white line-clamp-2 leading-snug group-hover:text-purple-300 transition-colors ${isCancelledM ? 'line-through decoration-red-500 decoration-2' : ''}">${escapeHTML(m.name)}</h3>
                                </div>
                                ${isCancelledM ? `
                                <div class="absolute top-0 right-0 overflow-hidden w-24 h-24 pointer-events-none z-20">
                                    <div class="absolute bg-red-600 text-white text-[10px] font-bold text-center py-1 w-[140px] top-[22px] -right-[35px] rotate-45 shadow-sm uppercase tracking-wider">
                                        ยกเลิกใช้
                                    </div>
                                </div>
                                ` : ''}
                            </div>
                            <div class="p-4 flex flex-col flex-1 bg-white">
                                <div class="flex items-center justify-between gap-2 mb-2 text-sm text-gray-500">
                                    <span><span class="font-bold text-gray-800">รหัส:</span> ${escapeHTML(m.id)}</span>
                                    <span class="text-xs font-medium text-slate-600 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">หน่วย: ${escapeHTML(m.unit) || 'เครื่อง'}</span>
                                </div>
                                
                                <div class="mb-4">
                                    ${costLineHtml}
                                    <div class="space-y-1.5 bg-purple-50 p-3 rounded-xl border border-purple-100">
                                        <div class="flex justify-between items-center text-xs"><span class="text-gray-500">${(isLoggedIn || isShowPriceBForGuest || isShowPriceCForGuest) ? 'ราคากลาง:' : 'ราคา:'}</span><span class="font-bold text-blue-600">฿${pA}</span></div>
                                        ${(isLoggedIn || isShowPriceBForGuest) ? `
                                        <div class="flex justify-between items-center text-xs"><span class="text-gray-500">ราคาตัวแทน:</span><span class="font-bold text-green-600">฿${pB}</span></div>
                                        ` : ''}
                                        ${(isLoggedIn || isShowPriceCForGuest) ? `
                                        <div class="flex justify-between items-center text-xs"><span class="text-gray-500">ราคาในเครือ:</span><span class="font-bold text-orange-600">฿${pC}</span></div>
                                        ` : ''}
                                    </div>
                                    <div class="flex flex-wrap gap-x-3 gap-y-1.5 mt-2.5 text-[11px] text-gray-500">
                                        ${m.group ? `<span><i class="fa-solid fa-folder mr-1 text-purple-600/80"></i><strong>กลุ่มเครื่องจักร:</strong> ${escapeHTML(m.group)}</span>` : ''}
                                        ${(isLoggedIn && m.supplier) ? `<span><i class="fa-solid fa-truck-field mr-1 text-slate-500/85"></i><strong>ซัพพลายเออร์:</strong> ${escapeHTML(m.supplier)}</span>` : ''}
                                        ${m.storage ? `<span><i class="fa-solid fa-map-location-dot mr-1 text-emerald-600/80"></i><strong>พื้นที่จัดเก็บ:</strong> ${escapeHTML(m.storage)}</span>` : ''}
                                    </div>
                                </div>

                                ${m.note ? `
                                <div class="mb-4 flex items-start gap-1.5 ${isCancelledM ? 'bg-red-50 border border-red-100 text-red-800' : 'bg-slate-50 border border-slate-100 text-gray-500'} rounded-lg px-2.5 py-2">
                                    <i class="fa-solid ${isCancelledM ? 'fa-circle-xmark text-red-500' : 'fa-circle-info text-slate-400'} text-xs mt-0.5 flex-shrink-0"></i>
                                    <p class="text-xs ${isCancelledM ? 'font-semibold text-red-700' : 'text-gray-500'} line-clamp-2 leading-relaxed flex-1" title="${escapeHTML(m.note)}">${escapeHTML(m.note)}</p>
                                </div>
                                ` : '<p class="text-xs text-gray-500 line-clamp-2 leading-relaxed mb-4 flex-1">ไม่มีรายละเอียดเพิ่มเติม</p>'}
                                <div class="mt-auto flex justify-between items-center pt-3 border-t border-gray-100">
                                    <span class="text-xs font-semibold text-purple-600 bg-purple-50 px-2.5 py-1 rounded-md group-hover:bg-purple-600 group-hover:text-white transition-colors">
                                        คลิกเพื่อดูอะไหล่ <i class="fa-solid fa-arrow-right ml-1 text-[10px]"></i>
                                    </span>
                                    <div class="flex items-center gap-1.5">
                                        ${mManualsCount > 0 ? `
                                        <span class="text-[11px] font-semibold text-purple-700 bg-purple-50 border border-purple-200 px-2 py-0.5 rounded-md flex items-center gap-1" title="มีคู่มือ/วิดีโอประจำเครื่อง">
                                            <i class="fa-solid fa-book-bookmark text-[9px] text-purple-500"></i>คู่มือ: <strong class="text-purple-800">${mManualsCount}</strong>
                                        </span>
                                        ` : ''}
                                        <span class="text-[11px] font-semibold text-slate-600 bg-slate-50 border border-slate-200 px-2 py-0.5 rounded-md flex items-center gap-1" title="จำนวนอะไหล่ที่เชื่อมโยงกับเครื่องจักรนี้">
                                            <i class="fa-solid fa-wrench text-[9px] text-slate-400"></i>อะไหล่: <strong class="text-slate-800">${partsCount}</strong> ชิ้น
                                        </span>
                                    </div>
                                </div>
                            </div>
                        </div>
                    `;
                    grid.insertAdjacentHTML('beforeend', card);
                });

                renderCatalogPagination(totalPagesM);
            }
        }

        function renderCatalogPagination(totalPages) {
            const container = document.getElementById('catalogPagination');
            container.innerHTML = '';
            
            if (totalPages <= 1) {
                container.classList.add('hidden');
                return;
            }
            container.classList.remove('hidden');
            
            const prevDisabled = currentCatalogPage === 1;
            let html = `
                <button onclick="changeCatalogPage(${currentCatalogPage - 1})" ${prevDisabled ? 'disabled' : ''} 
                        class="px-3.5 py-2 rounded-xl border text-sm font-semibold transition flex items-center justify-center gap-1.5 shadow-sm
                               ${prevDisabled ? 'bg-gray-50 border-gray-100 text-gray-300 cursor-not-allowed' : 'bg-white border-gray-200 text-gray-700 hover:bg-slate-50 active:scale-95'}">
                    <i class="fa-solid fa-chevron-left text-xs"></i> <<
                </button>
            `;
            
            const maxVisiblePages = 5;
            let startPage = Math.max(1, currentCatalogPage - 2);
            let endPage = Math.min(totalPages, startPage + maxVisiblePages - 1);
            if (endPage - startPage + 1 < maxVisiblePages) {
                startPage = Math.max(1, endPage - maxVisiblePages + 1);
            }
            
            if (startPage > 1) {
                html += `
                    <button onclick="changeCatalogPage(1)" class="w-10 h-10 rounded-xl border text-sm font-semibold transition bg-white border-gray-200 text-gray-700 hover:bg-slate-50 active:scale-95">1</button>
                `;
                if (startPage > 2) {
                    html += `<span class="text-gray-400 px-1">...</span>`;
                }
            }
            
            for (let i = startPage; i <= endPage; i++) {
                const isCurrent = i === currentCatalogPage;
                html += `
                    <button onclick="changeCatalogPage(${i})" 
                            class="w-10 h-10 rounded-xl border text-sm font-bold transition shadow-sm
                                   ${isCurrent ? 'bg-blue-600 border-blue-600 text-white' : 'bg-white border-gray-200 text-gray-700 hover:bg-slate-50 active:scale-95'}">
                        ${i}
                    </button>
                `;
            }
            
            if (endPage < totalPages) {
                if (endPage < totalPages - 1) {
                    html += `<span class="text-gray-400 px-1">...</span>`;
                }
                html += `
                    <button onclick="changeCatalogPage(${totalPages})" class="w-10 h-10 rounded-xl border text-sm font-semibold transition bg-white border-gray-200 text-gray-700 hover:bg-slate-50 active:scale-95">${totalPages}</button>
                `;
            }
            
            const nextDisabled = currentCatalogPage === totalPages;
            html += `
                <button onclick="changeCatalogPage(${currentCatalogPage + 1})" ${nextDisabled ? 'disabled' : ''} 
                        class="px-3.5 py-2 rounded-xl border text-sm font-semibold transition flex items-center justify-center gap-1.5 shadow-sm
                               ${nextDisabled ? 'bg-gray-50 border-gray-100 text-gray-300 cursor-not-allowed' : 'bg-white border-gray-200 text-gray-700 hover:bg-slate-50 active:scale-95'}">
                    >> <i class="fa-solid fa-chevron-right text-xs"></i>
                </button>
            `;
            
            container.innerHTML = html;
        }

        function renderMapProductPagination(totalPages) {
            const container = document.getElementById('mapProductPagination');
            container.innerHTML = '';
            
            if (totalPages <= 1) {
                container.classList.add('hidden');
                return;
            }
            container.classList.remove('hidden');
            
            const prevDisabled = currentMapProductPage === 1;
            let html = `
                <button type="button" onclick="changeMapProductPage(${currentMapProductPage - 1})" ${prevDisabled ? 'disabled' : ''} 
                        class="px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition flex items-center justify-center gap-1 shadow-sm
                               ${prevDisabled ? 'bg-gray-100 border-gray-100 text-gray-300 cursor-not-allowed' : 'bg-white border-gray-200 text-gray-700 hover:bg-slate-50 active:scale-95'}">
                    <i class="fa-solid fa-chevron-left text-[10px]"></i> <<
                </button>
            `;
            
            const maxVisiblePages = 5;
            let startPage = Math.max(1, currentMapProductPage - 2);
            let endPage = Math.min(totalPages, startPage + maxVisiblePages - 1);
            if (endPage - startPage + 1 < maxVisiblePages) {
                startPage = Math.max(1, endPage - maxVisiblePages + 1);
            }
            
            if (startPage > 1) {
                html += `
                    <button type="button" onclick="changeMapProductPage(1)" class="w-8 h-8 rounded-lg border text-xs font-semibold transition bg-white border-gray-200 text-gray-700 hover:bg-slate-50 active:scale-95">1</button>
                `;
                if (startPage > 2) {
                    html += `<span class="text-gray-400 px-1 text-xs">...</span>`;
                }
            }
            
            for (let i = startPage; i <= endPage; i++) {
                const isCurrent = i === currentMapProductPage;
                html += `
                    <button type="button" onclick="changeMapProductPage(${i})" 
                            class="w-8 h-8 rounded-lg border text-xs font-bold transition shadow-sm
                                   ${isCurrent ? 'bg-purple-600 border-purple-600 text-white' : 'bg-white border-gray-200 text-gray-700 hover:bg-slate-50 active:scale-95'}">
                        ${i}
                    </button>
                `;
            }
            
            if (endPage < totalPages) {
                if (endPage < totalPages - 1) {
                    html += `<span class="text-gray-400 px-1 text-xs">...</span>`;
                }
                html += `
                    <button type="button" onclick="changeMapProductPage(${totalPages})" class="w-8 h-8 rounded-lg border text-xs font-semibold transition bg-white border-gray-200 text-gray-700 hover:bg-slate-50 active:scale-95">${totalPages}</button>
                `;
            }
            
            const nextDisabled = currentMapProductPage === totalPages;
            html += `
                <button type="button" onclick="changeMapProductPage(${currentMapProductPage + 1})" ${nextDisabled ? 'disabled' : ''} 
                        class="px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition flex items-center justify-center gap-1 shadow-sm
                               ${nextDisabled ? 'bg-gray-100 border-gray-100 text-gray-300 cursor-not-allowed' : 'bg-white border-gray-200 text-gray-700 hover:bg-slate-50 active:scale-95'}">
                    >> <i class="fa-solid fa-chevron-right text-[10px]"></i>
                </button>
            `;
            
            container.innerHTML = html;
        }

        function changeCatalogPage(page) {
            currentCatalogPage = page;
            renderCatalog();
            document.getElementById('view-catalog').scrollIntoView({ behavior: 'smooth' });
        }

        function changeMapProductPage(page) {
            currentMapProductPage = page;
            filterMapProducts();
            document.getElementById('map_product_list').scrollTop = 0;
        }

        function openMachineDetailModal(id) {
            const m = db.machines.find(x => x.id === id || x.id == id);
            if (!m) return;

            document.getElementById('mdm_id').innerText = m.id;
            document.getElementById('mdm_name').innerText = m.name;
            document.getElementById('mdm_unit').innerText = 'หน่วย: ' + (m.unit || 'เครื่อง');
            document.getElementById('mdm_group').innerText = m.group || '-';
            document.getElementById('mdm_supplier').innerText = m.supplier || '-';
            document.getElementById('mdm_storage').innerText = m.storage || '-';
            
            const supContainer = document.getElementById('mdm_supplier_container');
            if (supContainer) {
                supContainer.classList.toggle('hidden', !isLoggedIn);
            }
            
            const mdmNoteEl = document.getElementById('mdm_note');
            mdmNoteEl.innerText = m.note || 'ไม่มีรายละเอียดเพิ่มเติม';
            
            const isCancelledM = m.note && (m.note.trim() === 'ยกเลิกใช้' || m.note.includes('ยกเลิกใช้'));
            if (isCancelledM) {
                mdmNoteEl.className = "text-red-700 font-semibold text-sm whitespace-pre-line leading-relaxed bg-red-50 border border-red-200 rounded-xl p-4";
                document.getElementById('mdm_name').className = "text-2xl sm:text-3xl font-extrabold text-gray-400 line-through decoration-red-500 decoration-2 leading-snug";
            } else {
                mdmNoteEl.className = "text-gray-700 text-sm whitespace-pre-line leading-relaxed bg-gray-50 border border-gray-100 rounded-xl p-4";
                document.getElementById('mdm_name').className = "text-2xl sm:text-3xl font-extrabold text-gray-900 leading-snug";
            }
            const mdmImg = document.getElementById('mdm_image');
            mdmImg.referrerPolicy = "no-referrer";
            mdmImg.dataset.retries = '0';
            mdmImg.dataset.origSrc = m.image_url || '';
            mdmImg.onerror = () => handleImgError(mdmImg, m.image_url);
            mdmImg.src = formatImageUrl(m.image_url, 800);

            const costVal = parseFloat(String(m.cost).replace(/,/g, '')) || 0;
            document.getElementById('mdm_cost').innerText = '฿' + costVal.toLocaleString('th-TH', {minimumFractionDigits: 2, maximumFractionDigits: 2});
            if (isShowCostInCatalog && isLoggedIn) document.getElementById('mdm_cost_box').classList.remove('hidden');
            else document.getElementById('mdm_cost_box').classList.add('hidden');
            const mdmPriceABox = document.getElementById('mdm_price_a_box');
            const mdmPriceBBox = document.getElementById('mdm_price_b_box');
            const mdmPriceCBox = document.getElementById('mdm_price_c_box');
            
            document.getElementById('mdm_price_a').innerText = '฿' + fNumberM(m.price_a, costVal * 2.1);
            document.getElementById('mdm_price_b').innerText = '฿' + fNumberM(m.price_b, costVal * 1.7);
            document.getElementById('mdm_price_c').innerText = '฿' + fNumberM(m.price_c, costVal * 1.3);
            
            if (isLoggedIn && currentUser && currentUser.role !== 'ADMIN' && currentUser.role !== 'Manager') {
                const userPriceLevel = currentUser.priceLevel || 'A';
                
                if (userPriceLevel === 'COST') {
                    mdmPriceABox.classList.remove('hidden');
                    mdmPriceBBox.classList.add('hidden');
                    mdmPriceCBox.classList.add('hidden');
                    document.getElementById('mdm_price_a_label').innerText = 'ราคา (ต้นทุน)';
                    document.getElementById('mdm_price_a').innerText = '฿' + costVal.toLocaleString('th-TH', {minimumFractionDigits: 2, maximumFractionDigits: 2});
                } else {
                    mdmPriceABox.classList.toggle('hidden', userPriceLevel !== 'A');
                    mdmPriceBBox.classList.toggle('hidden', userPriceLevel !== 'B');
                    mdmPriceCBox.classList.toggle('hidden', userPriceLevel !== 'C');
                    
                    document.getElementById('mdm_price_a_label').innerText = 'ราคา';
                    const bLabel = mdmPriceBBox.querySelector('p');
                    if (bLabel) bLabel.innerText = 'ราคา';
                    const cLabel = mdmPriceCBox.querySelector('p');
                    if (cLabel) cLabel.innerText = 'ราคา';
                    document.getElementById('mdm_price_a').innerText = '฿' + fNumberM(m.price_a, costVal * 2.1);
                }
            } else {
                mdmPriceABox.classList.remove('hidden');
                document.getElementById('mdm_price_a_label').innerText = (isLoggedIn || isShowPriceBForGuest || isShowPriceCForGuest) ? 'ราคากลาง' : 'ราคา';
                
                const bLabel = mdmPriceBBox.querySelector('p');
                if (bLabel) bLabel.innerText = 'ราคาตัวแทน';
                const cLabel = mdmPriceCBox.querySelector('p');
                if (cLabel) cLabel.innerText = 'ราคาในเครือ';
                
                if (isLoggedIn || isShowPriceBForGuest) {
                    mdmPriceBBox.classList.remove('hidden');
                } else {
                    mdmPriceBBox.classList.add('hidden');
                }
                
                if (isLoggedIn || isShowPriceCForGuest) {
                    mdmPriceCBox.classList.remove('hidden');
                } else {
                    mdmPriceCBox.classList.add('hidden');
                }
            }

            // ผูกปุ่มดูอะไหล่
            const viewBtn = document.getElementById('mdm_view_parts_btn');
            viewBtn.onclick = function() {
                closeMachineDetailModal();
                document.getElementById('filterMachine').value = m.id;
                document.getElementById('input_filterMachine').value = m.id + ' : ' + m.name;
                setCatalogMode('products');
            };

            // แสดงคู่มือและวิดีโอประจำเครื่อง
            renderMachineDetailManuals(m);

            document.getElementById('machineDetailModal').classList.remove('hidden');
            document.body.style.overflow = 'hidden';
        }

        function closeMachineDetailModal() {
            document.getElementById('machineDetailModal').classList.add('hidden');
            document.body.style.overflow = '';
        }

        function openProductDetailModal(id) {
            const p = db.products.find(x => x.id == id);
            if (!p) return;

            document.getElementById('pd_id').innerText = p.id;
            document.getElementById('pd_name').innerText = p.name;
            document.getElementById('pd_category').innerText = p.category || 'ไม่ระบุ';
            document.getElementById('pd_unit').innerText = 'หน่วย: ' + (p.unit || 'ชิ้น');
            document.getElementById('pd_group').innerText = p.group || '-';
            document.getElementById('pd_supplier').innerText = p.supplier || '-';
            document.getElementById('pd_storage').innerText = p.storage || '-';
            
            const supContainer = document.getElementById('pd_supplier_container');
            if (supContainer) {
                supContainer.classList.toggle('hidden', !isLoggedIn);
            }
            
            const pdStockEl = document.getElementById('pd_stock');
            const hasBranchStocks = Array.isArray(p.branch_stocks) && p.branch_stocks.length > 0;
            if (hasBranchStocks) {
                pdStockEl.className = "hidden";
                pdStockEl.innerText = "";
            } else if (p.stock_qty <= 0) {
                pdStockEl.className = "bg-red-100 text-red-700 text-xs font-bold px-3 py-1 rounded-full shadow-sm";
                pdStockEl.innerText = "หมดสต็อก";
            } else {
                pdStockEl.className = "bg-green-100 text-green-700 text-xs font-bold px-3 py-1 rounded-full shadow-sm";
                pdStockEl.innerText = "คงเหลือในคลัง: " + p.stock_qty + " " + (p.unit || 'ชิ้น');
            }

            // แสดงสต็อกแยกตามสาขา (ERP)
            const branchSection = document.getElementById('pd_branch_stocks_section');
            const branchGrid = document.getElementById('pd_branch_stocks_grid');
            const erpUpdatedEl = document.getElementById('pd_erp_updated_at');
            if (branchSection && branchGrid) {
                if (Array.isArray(p.branch_stocks) && p.branch_stocks.length > 0) {
                    branchSection.classList.remove('hidden');
                    if (erpUpdatedEl) {
                        if (p.erp_updated_at) {
                            erpUpdatedEl.innerHTML = `<i class="fa-regular fa-clock mr-1"></i>ข้อมูล ณ วันที่ ${escapeHTML(p.erp_updated_at)}`;
                            erpUpdatedEl.classList.remove('hidden');
                        } else {
                            erpUpdatedEl.classList.add('hidden');
                        }
                    }
                    const unitLabel = escapeHTML(p.unit || 'ชิ้น');
                    branchGrid.innerHTML = p.branch_stocks.map(b => {
                        const onHand = Number(b.onHand) || 0;
                        const reserved = Number(b.reserved) || 0;
                        const incoming = Number(b.incoming) || 0;
                        const avail = b.available !== undefined ? (Number(b.available) || 0) : Math.max(0, onHand - reserved);
                        const qtyColor = onHand > 0 ? 'text-emerald-600' : 'text-slate-400';
                        return `
                            <div class="bg-white border border-emerald-200/80 rounded-xl p-3.5 shadow-xs">
                                <div class="flex items-start justify-between gap-2">
                                    <div>
                                        <p class="text-xs font-bold text-slate-700">${escapeHTML(b.name || b.shortName || 'คลังสาขา')}</p>
                                        <p class="text-[11px] text-slate-400 mt-0.5">คงเหลือในคลัง</p>
                                    </div>
                                    <div class="text-right">
                                        <span class="text-2xl font-extrabold font-mono ${qtyColor}">${onHand.toLocaleString()}</span>
                                        <span class="text-[11px] text-slate-400 ml-0.5">${unitLabel}</span>
                                    </div>
                                </div>
                                <div class="grid grid-cols-3 gap-1.5 mt-3 pt-2.5 border-t border-slate-100 text-center text-[11px]">
                                    <div class="bg-slate-50 rounded-lg py-1 px-1.5">
                                        <div class="text-[10px] text-slate-400">พร้อมขาย</div>
                                        <div class="font-bold font-mono ${avail > 0 ? 'text-blue-600' : 'text-slate-400'}">${avail.toLocaleString()}</div>
                                    </div>
                                    <div class="bg-slate-50 rounded-lg py-1 px-1.5">
                                        <div class="text-[10px] text-slate-400">จอง</div>
                                        <div class="font-bold font-mono ${reserved > 0 ? 'text-amber-600' : 'text-slate-400'}">${reserved.toLocaleString()}</div>
                                    </div>
                                    <div class="bg-slate-50 rounded-lg py-1 px-1.5">
                                        <div class="text-[10px] text-slate-400">กำลังสั่งซื้อ</div>
                                        <div class="font-bold font-mono ${incoming > 0 ? 'text-sky-600' : 'text-slate-400'}">${incoming.toLocaleString()}</div>
                                    </div>
                                </div>
                            </div>`;
                    }).join('');
                } else {
                    branchSection.classList.add('hidden');
                    branchGrid.innerHTML = '';
                }
            }
            
            const pdNoteEl = document.getElementById('pd_note');
            pdNoteEl.innerText = p.note || '-';
            
            const isCancelled = p.note && (p.note.trim() === 'ยกเลิกใช้' || p.note.includes('ยกเลิกใช้'));
            if (isCancelled) {
                pdNoteEl.className = "text-red-700 font-semibold text-sm whitespace-pre-line leading-relaxed bg-red-50 border border-red-200 rounded-xl p-4";
                document.getElementById('pd_name').className = "text-2xl sm:text-3xl font-extrabold text-gray-400 line-through decoration-red-500 decoration-2 leading-snug";
            } else {
                pdNoteEl.className = "text-gray-700 text-sm whitespace-pre-line leading-relaxed bg-gray-50 border border-gray-100 rounded-xl p-4";
                document.getElementById('pd_name').className = "text-2xl sm:text-3xl font-extrabold text-gray-900 leading-snug";
            }
            const pdImg = document.getElementById('pd_image');
            pdImg.referrerPolicy = "no-referrer";
            pdImg.dataset.retries = '0';
            pdImg.dataset.origSrc = p.image_url || '';
            pdImg.onerror = () => handleImgError(pdImg, p.image_url);
            pdImg.src = formatImageUrl(p.image_url, 800);
            
            const costVal = parseFloat(String(p.cost).replace(/,/g, '')) || 0;
            document.getElementById('pd_cost').innerText = '฿' + costVal.toLocaleString('th-TH', {minimumFractionDigits: 2, maximumFractionDigits: 2});
            const pdPriceABox = document.getElementById('pd_price_a_box');
            const pdPriceBBox = document.getElementById('pd_price_b_box');
            const pdPriceCBox = document.getElementById('pd_price_c_box');
            
            document.getElementById('pd_price_a').innerText = '฿' + fNumber(p.price_a, costVal * 2.1);
            document.getElementById('pd_price_b').innerText = '฿' + fNumber(p.price_b, costVal * 1.7);
            document.getElementById('pd_price_c').innerText = '฿' + fNumber(p.price_c, costVal * 1.3);
            
            if (isLoggedIn && currentUser && currentUser.role !== 'ADMIN' && currentUser.role !== 'Manager') {
                const userPriceLevel = currentUser.priceLevel || 'A';
                
                if (userPriceLevel === 'COST') {
                    pdPriceABox.classList.remove('hidden');
                    pdPriceBBox.classList.add('hidden');
                    pdPriceCBox.classList.add('hidden');
                    document.getElementById('pd_price_a_label').innerText = 'ราคา (ต้นทุน)';
                    document.getElementById('pd_price_a').innerText = '฿' + costVal.toLocaleString('th-TH', {minimumFractionDigits: 2, maximumFractionDigits: 2});
                } else {
                    pdPriceABox.classList.toggle('hidden', userPriceLevel !== 'A');
                    pdPriceBBox.classList.toggle('hidden', userPriceLevel !== 'B');
                    pdPriceCBox.classList.toggle('hidden', userPriceLevel !== 'C');
                    
                    document.getElementById('pd_price_a_label').innerText = 'ราคา';
                    const bLabel = pdPriceBBox.querySelector('p');
                    if (bLabel) bLabel.innerText = 'ราคา';
                    const cLabel = pdPriceCBox.querySelector('p');
                    if (cLabel) cLabel.innerText = 'ราคา';
                    document.getElementById('pd_price_a').innerText = '฿' + fNumber(p.price_a, costVal * 2.1);
                }
            } else {
                pdPriceABox.classList.remove('hidden');
                document.getElementById('pd_price_a_label').innerText = (isLoggedIn || isShowPriceBForGuest || isShowPriceCForGuest) ? 'ราคากลาง' : 'ราคา';
                
                const bLabel = pdPriceBBox.querySelector('p');
                if (bLabel) bLabel.innerText = 'ราคาตัวแทน';
                const cLabel = pdPriceCBox.querySelector('p');
                if (cLabel) cLabel.innerText = 'ราคาในเครือ';
                
                if (isLoggedIn || isShowPriceBForGuest) {
                    pdPriceBBox.classList.remove('hidden');
                } else {
                    pdPriceBBox.classList.add('hidden');
                }
                
                if (isLoggedIn || isShowPriceCForGuest) {
                    pdPriceCBox.classList.remove('hidden');
                } else {
                    pdPriceCBox.classList.add('hidden');
                }
            }

            if(isShowCostInCatalog && isLoggedIn) document.getElementById('pd_cost_box').classList.remove('hidden');
            else document.getElementById('pd_cost_box').classList.add('hidden');

            // แก้บัค 1: ใช้ String().trim() เพื่อรองรับกรณี product_id ใน mapping เป็น number หรือมีช่องว่างติดมา
            const pidStr = String(p.id).trim();
            const relatedMachineIds = db.mappings.filter(m => String(m.product_id).trim() === pidStr).map(m => String(m.machine_id).trim());
            const machineGrid = document.getElementById('pd_machines_grid');
            machineGrid.innerHTML = '';

            if (relatedMachineIds.length === 0) {
                machineGrid.innerHTML = `<div class="col-span-full py-6 text-center text-gray-400 bg-white rounded-xl border border-dashed border-gray-200"><p class="text-sm"><i class="fa-solid fa-link-slash mr-2"></i>ยังไม่มีการจับคู่เครื่องจักรกับอะไหล่ชิ้นนี้</p></div>`;
            } else {
                relatedMachineIds.forEach(mId => {
                    // แก้บัค 2: ใช้ String().trim() เพื่อรองรับ type mismatch หรือช่องว่างระหว่าง machine_id ใน mapping กับ mac.id
                    const m = db.machines.find(mac => String(mac.id).trim() === mId);
                    if (m) {
                        let mImg = formatImageUrl(m.image_url, 120);
                        let action = `closeProductDetailModal(); document.getElementById('filterMachine').value='${escapeForJS(m.id)}'; document.getElementById('input_filterMachine').value='${escapeForJS(m.id)} : ${escapeForJS(m.name)}'; renderCatalog();`;
                        
                        let mCard = `
                            <div onclick="${action}" class="flex items-center gap-3 bg-white p-3 rounded-xl border border-gray-200 hover:border-blue-400 hover:shadow-md transition cursor-pointer group">
                                <img src="${escapeHTML(mImg)}" referrerpolicy="no-referrer" class="w-12 h-12 object-cover rounded-lg bg-slate-100" onerror="handleImgError(this, '${escapeForJS(m.image_url || '')}')">
                                <div>
                                    <p class="text-xs font-bold text-gray-500 mb-0.5 group-hover:text-blue-500 transition">${escapeHTML(m.id)}</p>
                                    <p class="text-sm font-semibold text-gray-800 line-clamp-1" title="${escapeHTML(m.name)}">${escapeHTML(m.name)}</p>
                                </div>
                            </div>
                        `;
                        machineGrid.insertAdjacentHTML('beforeend', mCard);
                    }
                });
            }
            document.getElementById('productDetailModal').classList.remove('hidden');
            document.body.style.overflow = 'hidden';
        }

        function closeProductDetailModal() {
            document.getElementById('productDetailModal').classList.add('hidden');
            document.body.style.overflow = '';
        }

        let currentProductMachinesList = [];
        let currentProductForMachines = null;

        function openProductMachinesModal(productId) {
            const targetPid = String(productId).trim();
            const p = db.products.find(x => String(x.id).trim() === targetPid);
            if (!p) return;
            
            currentProductForMachines = p;
            
            // Find all machines mapped to this product
            const mappedMachineIds = new Set(
                db.mappings
                    .filter(m => String(m.product_id).trim() === String(p.id).trim())
                    .map(m => String(m.machine_id).trim())
            );
            
            currentProductMachinesList = db.machines.filter(m => mappedMachineIds.has(String(m.id).trim()));
            
            // Update modal UI elements
            const countBadge = document.getElementById('pm_count_badge');
            if (countBadge) countBadge.innerText = `${currentProductMachinesList.length} เครื่อง`;
            
            const productInfo = document.getElementById('pm_product_info');
            if (productInfo) {
                productInfo.innerHTML = `<span class="font-mono font-bold text-slate-700 bg-slate-100 px-1.5 py-0.5 rounded mr-1">${escapeHTML(p.id)}</span> ${escapeHTML(p.name)}`;
            }
            
            const searchInput = document.getElementById('pm_search_input');
            if (searchInput) searchInput.value = '';
            const clearBtn = document.getElementById('pm_search_clear');
            if (clearBtn) clearBtn.classList.add('hidden');
            
            const viewDetailBtn = document.getElementById('pm_view_product_detail_btn');
            if (viewDetailBtn) {
                viewDetailBtn.onclick = function() {
                    closeProductMachinesModal();
                    openProductDetailModal(p.id);
                };
            }
            
            renderProductMachinesList(currentProductMachinesList);
            
            document.getElementById('productMachinesModal').classList.remove('hidden');
            document.body.style.overflow = 'hidden';
        }

        function renderProductMachinesList(machines) {
            const grid = document.getElementById('pm_machines_grid');
            if (!grid) return;
            grid.innerHTML = '';
            
            if (!machines || machines.length === 0) {
                grid.innerHTML = `
                    <div class="col-span-full py-12 flex flex-col items-center justify-center text-gray-400 text-center">
                        <i class="fa-solid fa-industry text-4xl mb-2 opacity-40"></i>
                        <p class="text-sm font-medium">ไม่พบข้อมูลเครื่องจักรที่ค้นหา</p>
                    </div>
                `;
                return;
            }
            
            machines.forEach(m => {
                const mImg = formatImageUrl(m.image_url, 120);
                const isCancelled = m.note && (m.note.trim() === 'ยกเลิกใช้' || m.note.includes('ยกเลิกใช้'));
                
                const cardHtml = `
                    <div class="bg-white p-3.5 rounded-2xl border ${isCancelled ? 'border-red-200 bg-red-50/20' : 'border-slate-200/80'} shadow-xs hover:shadow-md hover:border-blue-300 transition-all flex flex-col justify-between group">
                        <div class="flex items-start gap-3 mb-3">
                            <div class="w-14 h-14 rounded-xl bg-slate-100 overflow-hidden flex-shrink-0 border border-slate-100 relative">
                                <img src="${escapeHTML(mImg)}" alt="${escapeHTML(m.name)}" referrerpolicy="no-referrer" class="w-full h-full object-cover group-hover:scale-105 transition duration-300 ${isCancelled ? 'opacity-50 grayscale-[30%]' : ''}" onerror="handleImgError(this, '${escapeForJS(m.image_url || '')}')">
                                ${isCancelled ? `<span class="absolute bottom-0 inset-x-0 bg-red-600 text-white text-[8px] font-bold text-center py-0.5">ยกเลิก</span>` : ''}
                            </div>
                            <div class="min-w-0 flex-1">
                                <div class="flex items-center gap-1.5 mb-1 flex-wrap">
                                    <span class="text-[10px] font-bold text-blue-600 bg-blue-50 border border-blue-100 px-2 py-0.5 rounded-md font-mono">${escapeHTML(m.id)}</span>
                                    ${m.group ? `<span class="text-[10px] font-medium text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded truncate max-w-[130px]" title="${escapeHTML(m.group)}">${escapeHTML(m.group)}</span>` : ''}
                                </div>
                                <h4 class="text-xs sm:text-sm font-bold text-gray-800 line-clamp-2 leading-snug group-hover:text-blue-600 transition-colors ${isCancelled ? 'text-gray-400 line-through decoration-red-500' : ''}" title="${escapeHTML(m.name)}">${escapeHTML(m.name)}</h4>
                                ${m.storage ? `<p class="text-[11px] text-gray-500 mt-1 truncate"><i class="fa-solid fa-map-location-dot text-emerald-600/80 mr-1"></i>${escapeHTML(m.storage)}</p>` : ''}
                            </div>
                        </div>
                        <div class="flex items-center gap-2 pt-2 border-t border-slate-100">
                            <button type="button" onclick="filterCatalogBySpecificMachine('${escapeForJS(m.id)}', '${escapeForJS(m.name)}')" class="flex-1 py-1.5 px-2.5 bg-blue-50 hover:bg-blue-600 text-blue-700 hover:text-white rounded-lg text-xs font-semibold transition text-center flex items-center justify-center gap-1.5 active:scale-95 shadow-2xs">
                                <i class="fa-solid fa-filter text-[10px]"></i> กรองในแคตตาล็อก
                            </button>
                            <button type="button" onclick="closeProductMachinesModal(); openMachineDetailModal('${escapeForJS(m.id)}')" class="py-1.5 px-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-medium transition active:scale-95 flex items-center gap-1" title="ดูข้อมูลเครื่องจักร">
                                <i class="fa-solid fa-eye text-xs"></i>
                                <span class="hidden sm:inline">ดูข้อมูล</span>
                            </button>
                        </div>
                    </div>
                `;
                grid.insertAdjacentHTML('beforeend', cardHtml);
            });
        }

        function filterProductMachinesList(keyword) {
            const q = (keyword || '').trim().toLowerCase();
            const clearBtn = document.getElementById('pm_search_clear');
            if (clearBtn) clearBtn.classList.toggle('hidden', !q);
            
            if (!q) {
                renderProductMachinesList(currentProductMachinesList);
                return;
            }
            const filtered = currentProductMachinesList.filter(m => {
                const text = `${m.id} ${m.name} ${m.group || ''} ${m.storage || ''}`.toLowerCase();
                return text.includes(q);
            });
            renderProductMachinesList(filtered);
        }

        function clearProductMachinesSearch() {
            const input = document.getElementById('pm_search_input');
            if (input) {
                input.value = '';
                filterProductMachinesList('');
                input.focus();
            }
        }

        function filterCatalogBySpecificMachine(machineId, machineName) {
            closeProductMachinesModal();
            const filterInput = document.getElementById('filterMachine');
            const displayInput = document.getElementById('input_filterMachine');
            if (filterInput) filterInput.value = machineId;
            if (displayInput) displayInput.value = machineId + ' : ' + machineName;
            currentCatalogPage = 1;
            renderCatalog();
            const catalogSection = document.getElementById('view-catalog');
            if (catalogSection) {
                catalogSection.scrollTo({ top: 0, behavior: 'smooth' });
            }
        }

        function closeProductMachinesModal() {
            const m = document.getElementById('productMachinesModal');
            if (m) m.classList.add('hidden');
            const isAnyOtherModalOpen = !document.getElementById('productDetailModal')?.classList.contains('hidden') ||
                                        !document.getElementById('machineDetailModal')?.classList.contains('hidden') ||
                                        !document.getElementById('imageLightbox')?.classList.contains('hidden');
            if (!isAnyOtherModalOpen) {
                document.body.style.overflow = '';
            }
        }

        function openImageLightbox(src, caption) {
            const lb = document.getElementById('imageLightbox');
            const lbImg = document.getElementById('lightboxImg');
            lbImg.referrerPolicy = "no-referrer";
            lbImg.dataset.retries = '0';
            lbImg.dataset.origSrc = src || '';
            lbImg.onerror = () => handleImgError(lbImg, src);
            lbImg.src = formatImageUrl(src, 1600);
            document.getElementById('lightboxCaption').textContent = caption || '';
            lb.classList.remove('hidden');
            document.body.style.overflow = 'hidden';
        }
        function closeImageLightbox() {
            document.getElementById('imageLightbox').classList.add('hidden');
            document.body.style.overflow = '';
        }
        // Close modals with Escape key
        document.addEventListener('keydown', function(e) {
            if (e.key === 'Escape') {
                closeImageLightbox();
                closeProductDetailModal();
                closeMachineDetailModal();
                closeProductMachinesModal();
            }
        });

        function getBase64(file) {
            return compressAndGetBase64(file);
        }

        function compressAndGetBase64(file, maxDimension = 600, quality = 0.65) {
            return new Promise((resolve, reject) => {
                if (!file) return resolve(null);
                if (!file.type || !file.type.startsWith('image/')) {
                    const reader = new FileReader();
                    reader.readAsDataURL(file);
                    reader.onload = () => resolve(reader.result);
                    reader.onerror = error => reject(error);
                    return;
                }

                const reader = new FileReader();
                reader.readAsDataURL(file);
                reader.onload = (e) => {
                    const img = new Image();
                    img.onload = () => {
                        let width = img.width;
                        let height = img.height;
                        if (width > maxDimension || height > maxDimension) {
                            if (width > height) {
                                height = Math.round((height * maxDimension) / width);
                                width = maxDimension;
                            } else {
                                width = Math.round((width * maxDimension) / height);
                                height = maxDimension;
                            }
                        }
                        const canvas = document.createElement('canvas');
                        canvas.width = width;
                        canvas.height = height;
                        const ctx = canvas.getContext('2d');
                        ctx.drawImage(img, 0, 0, width, height);
                        resolve(canvas.toDataURL('image/jpeg', quality));
                    };
                    img.onerror = () => resolve(e.target.result);
                    img.src = e.target.result;
                };
                reader.onerror = error => reject(error);
            });
        }

        function previewEditProductImage(input) {
            const previewImg = document.getElementById('ep_preview_img');
            const previewIcon = document.getElementById('ep_preview_icon');
            if (!previewImg || !previewIcon) return;
            if (input.files && input.files[0]) {
                const file = input.files[0];
                const reader = new FileReader();
                reader.onload = (e) => {
                    previewImg.src = e.target.result;
                    previewImg.classList.remove('hidden');
                    previewIcon.classList.add('hidden');
                };
                reader.readAsDataURL(file);
            }
        }

        async function submitAddProduct(e) {
            e.preventDefault();
            const id = (document.getElementById('ap_id').value || "").trim();
            if (!id) { showToast('กรุณาระบุรหัสสินค้า', 'warning'); return; }
            if (db.products.some(p => p && String(p.id).trim().toLowerCase() === id.toLowerCase())) {
                showToast('รหัสสินค้านี้มีอยู่ในระบบแล้ว! โปรดใช้รหัสอื่น', 'error');
                return;
            }
            
            let base64 = null;
            if (document.getElementById('ap_image').files.length > 0) base64 = await getBase64(document.getElementById('ap_image').files[0]);

            let noteVal = document.getElementById('ap_note').value;
            if (document.getElementById('ap_is_cancelled').checked) {
                if (noteVal) {
                    if (!noteVal.includes('ยกเลิกใช้')) {
                        noteVal = (noteVal + '\nยกเลิกใช้').trim();
                    }
                } else {
                    noteVal = 'ยกเลิกใช้';
                }
            }

            let payload = { 
                id: id, name: document.getElementById('ap_name').value, unit: document.getElementById('ap_unit').value, 
                cost: document.getElementById('ap_cost').value, category: document.getElementById('ap_cat').value, 
                note: noteVal, imageBase64: base64,
                price_a: document.getElementById('ap_price_a').value,
                price_b: document.getElementById('ap_price_b').value,
                price_c: document.getElementById('ap_price_c').value,
                stock_qty: document.getElementById('ap_stock_qty').value || 0,
                group: document.getElementById('ap_group').value.trim(),
                supplier: document.getElementById('ap_supplier').value.trim(),
                storage: document.getElementById('ap_storage').value.trim()
            };

            showLoading('กำลังบันทึกข้อมูลและอัปโหลดรูป (อาจใช้เวลาสักครู่)...');
            try {
                let res = await fetch(API_URL, { method: 'POST', body: JSON.stringify({ action: 'addProduct', payload: payload }) });
                let result = await res.json();
                if(result.status === 'success') { showToast('เพิ่มสินค้าเข้าระบบเรียบร้อย'); document.getElementById('formAddProduct').reset(); fetchData(); }
                else showToast('เกิดข้อผิดพลาด: ' + result.message, 'error');
            } catch (err) { showToast('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้', 'error'); }
            hideLoading();
        }


        function openEditProductModal(id) {
            const p = db.products.find(x => x.id == id);
            if(!p) return;
            document.getElementById('ep_id').value = p.id; document.getElementById('ep_id_display').value = p.id;
            document.getElementById('ep_name').value = p.name || ''; document.getElementById('ep_unit').value = p.unit || '';
            document.getElementById('ep_cost').value = p.cost || ''; document.getElementById('ep_cat').value = p.category || '';
            document.getElementById('ep_group').value = p.group || '';
            document.getElementById('ep_supplier').value = p.supplier || '';
            document.getElementById('ep_storage').value = p.storage || '';
            document.getElementById('ep_price_a').value = p.price_a || '';
            document.getElementById('ep_price_b').value = p.price_b || '';
            document.getElementById('ep_price_c').value = p.price_c || '';
            document.getElementById('ep_note').value = p.note || '';
            document.getElementById('ep_image').value = ''; 
            document.getElementById('ep_stock_qty').value = p.stock_qty || 0;
            
            // แสดงตัวอย่างรูปภาพเดิมหากมี
            const epPreviewImg = document.getElementById('ep_preview_img');
            const epPreviewIcon = document.getElementById('ep_preview_icon');
            if (epPreviewImg && epPreviewIcon) {
                if (p.image_url) {
                    epPreviewImg.src = p.image_url;
                    epPreviewImg.classList.remove('hidden');
                    epPreviewIcon.classList.add('hidden');
                } else {
                    epPreviewImg.src = '';
                    epPreviewImg.classList.add('hidden');
                    epPreviewIcon.classList.remove('hidden');
                }
            }
            
            const isCancelled = p.note && (p.note.trim() === 'ยกเลิกใช้' || p.note.includes('ยกเลิกใช้'));
            document.getElementById('ep_is_cancelled').checked = isCancelled;

            document.getElementById('editProductModal').classList.remove('hidden');
        }

        function closeEditProductModal() { document.getElementById('editProductModal').classList.add('hidden'); }

        async function submitEditProduct(e) {
            e.preventDefault();
            let base64 = null;
            if (document.getElementById('ep_image').files.length > 0) base64 = await getBase64(document.getElementById('ep_image').files[0]);

            let noteVal = document.getElementById('ep_note').value;
            if (document.getElementById('ep_is_cancelled').checked) {
                if (noteVal) {
                    if (!noteVal.includes('ยกเลิกใช้')) {
                        noteVal = (noteVal + '\nยกเลิกใช้').trim();
                    }
                } else {
                    noteVal = 'ยกเลิกใช้';
                }
            } else {
                if (noteVal) {
                    noteVal = noteVal.replace('ยกเลิกใช้', '').trim();
                }
            }

            let payload = { 
                id: document.getElementById('ep_id').value, name: document.getElementById('ep_name').value, unit: document.getElementById('ep_unit').value, 
                cost: document.getElementById('ep_cost').value, category: document.getElementById('ep_cat').value, note: noteVal, imageBase64: base64,
                price_a: document.getElementById('ep_price_a').value,
                price_b: document.getElementById('ep_price_b').value,
                price_c: document.getElementById('ep_price_c').value,
                stock_qty: document.getElementById('ep_stock_qty').value || 0,
                group: document.getElementById('ep_group').value.trim(),
                supplier: document.getElementById('ep_supplier').value.trim(),
                storage: document.getElementById('ep_storage').value.trim()
            };

            showLoading('กำลังบันทึกการแก้ไขข้อมูล...');
            try {
                let res = await fetch(API_URL, { method: 'POST', body: JSON.stringify({ action: 'editProduct', payload: payload }) });
                let result = await res.json();
                if(result.status === 'success') { showToast('บันทึกข้อมูลการแก้ไขเรียบร้อย'); closeEditProductModal(); fetchData(); } 
                else showToast('เกิดข้อผิดพลาด: ' + result.message, 'error');
            } catch (err) { showToast('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้', 'error'); }
            hideLoading();
        }

        function openAddMachineModal() {
            document.getElementById('formAddMachine').reset();
            document.getElementById('am_image_preview_wrap').classList.add('hidden');
            document.getElementById('am_image_placeholder').classList.remove('hidden');
            document.getElementById('addMachineModal').classList.remove('hidden');
        }

        function closeAddMachineModal() { document.getElementById('addMachineModal').classList.add('hidden'); }

        function openEditMachineModal(id) {
            const m = db.machines.find(x => x.id == id);
            if(!m) return;
            document.getElementById('em_id').value = m.id;
            document.getElementById('em_id_display').value = m.id;
            document.getElementById('em_name').value = m.name || '';
            document.getElementById('em_group').value = m.group || '';
            document.getElementById('em_supplier').value = m.supplier || '';
            document.getElementById('em_storage').value = m.storage || '';
            document.getElementById('em_note').value = m.note || '';
            document.getElementById('em_cost').value = m.cost || '';
            document.getElementById('em_price_a').value = m.price_a || '';
            document.getElementById('em_price_b').value = m.price_b || '';
            document.getElementById('em_price_c').value = m.price_c || '';
            document.getElementById('em_image').value = '';
            
            if(m.image_url) {
                document.getElementById('em_image_preview').src = m.image_url;
                document.getElementById('em_image_filename').textContent = 'รูปภาพปัจจุบัน';
                document.getElementById('em_image_preview_wrap').classList.remove('hidden');
                document.getElementById('em_image_placeholder').classList.add('hidden');
            } else {
                document.getElementById('em_image_preview_wrap').classList.add('hidden');
                document.getElementById('em_image_placeholder').classList.remove('hidden');
            }
            document.getElementById('editMachineModal').classList.remove('hidden');
        }

        function closeEditMachineModal() { document.getElementById('editMachineModal').classList.add('hidden'); }

        function previewMachineImage(prefix) {
            const input = document.getElementById(prefix + '_image');
            const previewWrap = document.getElementById(prefix + '_image_preview_wrap');
            const placeholder = document.getElementById(prefix + '_image_placeholder');
            const preview = document.getElementById(prefix + '_image_preview');
            const filename = document.getElementById(prefix + '_image_filename');
            if (input.files && input.files[0]) {
                const reader = new FileReader();
                reader.onload = e => {
                    preview.src = e.target.result;
                    filename.textContent = input.files[0].name;
                    previewWrap.classList.remove('hidden');
                    placeholder.classList.add('hidden');
                };
                reader.readAsDataURL(input.files[0]);
            }
        }

        async function submitAddMachine(e) {
            e.preventDefault();
            const id = document.getElementById('am_id').value.trim();
            const name = document.getElementById('am_name').value.trim();
            if (!id || !name) { showToast('กรุณากรอกรหัสและชื่อเครื่องจักร', 'error'); return; }
            if(db.machines.some(m => m.id == id)) { showToast('รหัสเครื่องจักรนี้มีอยู่แล้ว', 'error'); return; }
            
            let base64 = null;
            if (document.getElementById('am_image').files.length > 0) base64 = await getBase64(document.getElementById('am_image').files[0]);
            
            // แก้บัค 4: แปลง empty string เป็น 0 ก่อนส่งไปยัง GS เพื่อป้องกัน "" บันทึกลง Sheets
            let payload = {
                id: id, name: name, 
                note: document.getElementById('am_note').value,
                cost: parseFloat(document.getElementById('am_cost').value) || 0,
                price_a: parseFloat(document.getElementById('am_price_a').value) || 0,
                price_b: parseFloat(document.getElementById('am_price_b').value) || 0,
                price_c: parseFloat(document.getElementById('am_price_c').value) || 0,
                imageBase64: base64,
                group: document.getElementById('am_group').value.trim(),
                supplier: document.getElementById('am_supplier').value.trim(),
                storage: document.getElementById('am_storage').value.trim()
            };

            showLoading('กำลังบันทึกข้อมูลเครื่องจักร...');
            try {
                let res = await fetch(API_URL, { method: 'POST', body: JSON.stringify({ action: 'addMachine', payload: payload }) });
                let result = await res.json();
                if(result.status === 'success') { showToast('เพิ่มเครื่องจักรเรียบร้อย'); closeAddMachineModal(); fetchData(); } 
                else showToast(result.message, 'error');
            } catch (err) { showToast('ข้อผิดพลาดเครือข่าย', 'error'); }
            hideLoading();
        }

        async function submitEditMachine(e) {
            e.preventDefault();
            const id = document.getElementById('em_id').value;
            const name = document.getElementById('em_name').value.trim();
            if (!name) { showToast('กรุณากรอกชื่อเครื่องจักร', 'error'); return; }
            
            let base64 = null;
            if (document.getElementById('em_image').files.length > 0) base64 = await getBase64(document.getElementById('em_image').files[0]);
            
            // แก้บัค 4: แปลง empty string เป็น 0 ก่อนส่งไปยัง GS เพื่อป้องกัน "" บันทึกลง Sheets
            let payload = {
                id: id, name: name, 
                note: document.getElementById('em_note').value,
                cost: parseFloat(document.getElementById('em_cost').value) || 0,
                price_a: parseFloat(document.getElementById('em_price_a').value) || 0,
                price_b: parseFloat(document.getElementById('em_price_b').value) || 0,
                price_c: parseFloat(document.getElementById('em_price_c').value) || 0,
                imageBase64: base64,
                group: document.getElementById('em_group').value.trim(),
                supplier: document.getElementById('em_supplier').value.trim(),
                storage: document.getElementById('em_storage').value.trim()
            };

            showLoading('กำลังบันทึกการแก้ไขข้อมูล...');
            try {
                let res = await fetch(API_URL, { method: 'POST', body: JSON.stringify({ action: 'editMachine', payload: payload }) });
                let result = await res.json();
                if(result.status === 'success') { showToast('บันทึกข้อมูลเครื่องจักรเรียบร้อย'); closeEditMachineModal(); fetchData(); } 
                else showToast('เกิดข้อผิดพลาด: ' + result.message, 'error');
            } catch (err) { showToast('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้', 'error'); }
            hideLoading();
        }

        function renderMachineTable() {
            const tbody = document.getElementById('machineTableBody');
            const countEl = document.getElementById('machineCount');
            const searchKeywordString = document.getElementById('searchMachine') ? document.getElementById('searchMachine').value.toLowerCase() : '';
            const searchKeywords = searchKeywordString.split(/\s+/).filter(k => k.length > 0);
            tbody.innerHTML = '';
            
            let filteredMachines = (db.machines || []).slice();
            if (searchKeywords.length > 0) {
                filteredMachines = filteredMachines.filter(m => {
                    const textToSearch = `${m.id} ${m.name} ${m.group || ''} ${m.supplier || ''} ${m.storage || ''}`.toLowerCase();
                    return searchKeywords.every(kw => textToSearch.includes(kw));
                });
            }
            filteredMachines.sort((a, b) => {
                const aCancelled = a.note && (a.note.trim() === 'ยกเลิกใช้' || a.note.includes('ยกเลิกใช้'));
                const bCancelled = b.note && (b.note.trim() === 'ยกเลิกใช้' || b.note.includes('ยกเลิกใช้'));
                if (aCancelled && !bCancelled) return 1;
                if (!aCancelled && bCancelled) return -1;
                return 0;
            });
            
            if(countEl) countEl.textContent = filteredMachines.length + ' รายการ';
            
            if(filteredMachines.length === 0) {
                tbody.innerHTML = `<tr><td colspan="9" class="p-10 text-center text-gray-400"><i class="fa-solid fa-industry text-4xl mb-3 opacity-30 block"></i>ไม่พบข้อมูลเครื่องจักรที่ค้นหา</td></tr>`;
                return;
            }
            
            filteredMachines.forEach(m => {
                const imgSrc = formatImageUrl(m.image_url, 100);
                let tr = `
                    <tr class="hover:bg-slate-50/80 transition-colors duration-150 border-b border-gray-100 last:border-0">
                        <td class="p-3 text-center">
                            <img src="${escapeHTML(imgSrc)}" alt="${escapeHTML(m.name)}" loading="lazy" decoding="async" referrerpolicy="no-referrer" class="w-14 h-14 object-cover rounded-xl shadow-sm border border-gray-200 bg-white mx-auto" onerror="handleImgError(this, '${escapeForJS(m.image_url || '')}')">
                        </td>
                        <td class="p-4 font-semibold text-gray-800 whitespace-nowrap">${escapeHTML(m.id)}</td>
                        <td class="p-4 text-gray-600">${escapeHTML(m.name)}</td>
                        <td class="p-4 text-gray-500 max-w-[150px] truncate" title="${escapeHTML(m.note)}">${escapeHTML(m.note || '-')}</td>
                        <td class="p-4 text-red-600 font-medium text-right">${fNumber(m.cost, 0)}</td>
                        <td class="p-4 text-blue-600 font-bold text-right">${fNumber(m.price_a, 0)}</td>
                        <td class="p-4 text-green-600 font-bold text-right">${fNumber(m.price_b, 0)}</td>
                        <td class="p-4 text-orange-600 font-bold text-right">${fNumber(m.price_c, 0)}</td>
                        <td class="p-4 text-center">
                            <div class="flex items-center justify-center gap-2">
                                <button onclick="openEditMachineModal('${escapeForJS(m.id)}')" class="text-blue-600 hover:text-white bg-blue-50 hover:bg-blue-600 px-3 py-2 rounded-lg text-xs font-medium transition shadow-sm inline-flex items-center gap-1.5" title="แก้ไขข้อมูล"><i class="fa-solid fa-edit"></i><span class="hidden sm:inline">แก้ไข</span></button>
                                <button onclick="requestDeleteMachine('${escapeForJS(m.id)}')" class="text-red-500 hover:text-white bg-red-50 hover:bg-red-600 px-3 py-2 rounded-lg text-xs font-medium transition shadow-sm inline-flex items-center gap-1.5" title="ลบเครื่องจักร"><i class="fa-solid fa-trash-alt"></i><span class="hidden sm:inline">ลบ</span></button>
                            </div>
                        </td>
                    </tr>
                `;
                tbody.insertAdjacentHTML('beforeend', tr);
            });
        }

        function initMappingView() {
            selectedMappingProducts.clear();
            currentSelectedMachineForMapping = '';
            const searchInput = document.getElementById('map_machine_search');
            if (searchInput) searchInput.value = '';
            const prodSearchInput = document.getElementById('map_product_search');
            if (prodSearchInput) prodSearchInput.value = '';
            const sugg = document.getElementById('machine_suggestions');
            if (sugg) sugg.classList.add('hidden');
            const prodSection = document.getElementById('map_products_section');
            if (prodSection) prodSection.classList.add('hidden');
            const selMach = document.getElementById('map_machine');
            if (selMach) selMach.value = '';
            currentMapProductPage = 1;
            updateMappingSubmitButton();
            filterMapMachines(); 
        }

        let hideMachineSuggestionsTimer = null;
        function showMachineSuggestions() { 
            if (hideMachineSuggestionsTimer) { clearTimeout(hideMachineSuggestionsTimer); hideMachineSuggestionsTimer = null; }
            const sugg = document.getElementById('machine_suggestions');
            if (sugg) sugg.classList.remove('hidden'); 
            filterMapMachines(); 
        }
        function hideMachineSuggestions() { 
            if (hideMachineSuggestionsTimer) clearTimeout(hideMachineSuggestionsTimer);
            hideMachineSuggestionsTimer = setTimeout(() => { 
                const sugg = document.getElementById('machine_suggestions'); 
                if (sugg) sugg.classList.add('hidden'); 
            }, 250); 
        }

        function filterMapMachines() {
            const searchEl = document.getElementById('map_machine_search');
            const keywordString = searchEl ? searchEl.value.toLowerCase() : '';
            const keywords = keywordString.split(/\s+/).filter(k => k.length > 0);
            const selMach = document.getElementById('map_machine');
            const suggContainer = document.getElementById('machine_suggestions');
            if (!selMach) return;
            
            const currentVal = currentSelectedMachineForMapping || selMach.value;
            
            // Populate select box with all machines so user can pick directly
            let selectOptionsHtml = '<option value="">-- หรือเลือกเครื่องจักรจากรายการนี้ --</option>';
            if (db && Array.isArray(db.machines)) {
                db.machines.forEach(m => {
                    if (!m || !m.id) return;
                    const isSel = String(m.id) === String(currentVal) ? 'selected' : '';
                    const label = m.name && m.name !== m.id ? `${m.id} : ${m.name}` : m.id;
                    selectOptionsHtml += `<option value="${escapeHTML(m.id)}" ${isSel}>${escapeHTML(label)}</option>`;
                });
            }
            selMach.innerHTML = selectOptionsHtml;
            if (currentVal) selMach.value = currentVal;
            
            // Populate autocomplete suggestions
            if (suggContainer) {
                suggContainer.innerHTML = '';
                let matchCount = 0;
                let renderCount = 0;
                const maxSugg = 50;
                
                if (db && Array.isArray(db.machines)) {
                    db.machines.forEach(m => {
                        if (!m || !m.id) return;
                        const textToSearch = `${m.id} ${m.name || ''}`.toLowerCase();
                        const isMatch = keywords.every(kw => textToSearch.includes(kw));
                        
                        if (keywords.length === 0 || isMatch) {
                            if (renderCount < maxSugg) {
                                let suggHtml = `
                                <div class="p-3 hover:bg-purple-50 cursor-pointer border-b border-gray-100 last:border-0 transition" 
                                     onclick="selectMachineFromSuggestion('${escapeForJS(m.id)}', '${escapeForJS(m.name || m.id)}')">
                                    <span class="font-bold text-purple-700">${escapeHTML(m.id)}</span>${m.name && m.name !== m.id ? ' : <span class="text-gray-700">' + escapeHTML(m.name) + '</span>' : ''}
                                </div>`;
                                suggContainer.insertAdjacentHTML('beforeend', suggHtml);
                                renderCount++;
                            }
                            matchCount++;
                        }
                    });
                }
                
                if (matchCount === 0) {
                    suggContainer.innerHTML = '<div class="p-3 text-gray-400 text-sm text-center">ไม่พบเครื่องจักรที่ค้นหา</div>';
                } else if (matchCount > maxSugg) {
                    suggContainer.insertAdjacentHTML('beforeend', `<div class="p-2 text-center bg-amber-50 text-xs text-amber-600 border-t border-amber-100">พบอีก ${matchCount - maxSugg} เครื่อง — พิมพ์ชื่อเพื่อค้นหา</div>`);
                }
            }
        }

        function selectMachineFromSuggestion(id, name) {
            if (hideMachineSuggestionsTimer) { clearTimeout(hideMachineSuggestionsTimer); hideMachineSuggestionsTimer = null; }
            const displayLabel = name && name !== id ? `${id} : ${name}` : id;
            const searchInput = document.getElementById('map_machine_search');
            if (searchInput) searchInput.value = displayLabel;
            
            const selMach = document.getElementById('map_machine');
            if (selMach) selMach.value = id;
            
            const suggContainer = document.getElementById('machine_suggestions');
            if (suggContainer) suggContainer.classList.add('hidden');
            
            onMachineSelected();
        }

        function onMachineSelected() {
            const selMach = document.getElementById('map_machine');
            const machineId = selMach ? selMach.value : '';
            const searchInput = document.getElementById('map_machine_search');
            
            if (machineId && searchInput && db && Array.isArray(db.machines)) {
                const m = db.machines.find(x => String(x.id) === String(machineId));
                if (m) {
                    searchInput.value = m.name && m.name !== m.id ? `${m.id} : ${m.name}` : m.id;
                }
            } else if (!machineId && searchInput) {
                searchInput.value = '';
            }
            
            const prodSection = document.getElementById('map_products_section');
            if (machineId !== currentSelectedMachineForMapping) { 
                selectedMappingProducts.clear(); 
                currentSelectedMachineForMapping = machineId; 
            }
            currentMapProductPage = 1;
            updateMappingSubmitButton();
            if (machineId) { 
                if (prodSection) prodSection.classList.remove('hidden'); 
                filterMapProducts(); 
            } else { 
                if (prodSection) prodSection.classList.add('hidden'); 
            }
        }

        function filterMapProducts() {
            const keywordString = document.getElementById('map_product_search').value.toLowerCase();
            const keywords = keywordString.split(/\s+/).filter(k => k.length > 0);
            const selectedCategory = document.getElementById('map_category_filter').value;
            
            const list = document.getElementById('map_product_list');
            const machineId = document.getElementById('map_machine').value;
            
            list.innerHTML = '';
            const targetMachId = String(machineId).trim();
            const alreadyMapped = new Set(db.mappings.filter(m => String(m.machine_id).trim() === targetMachId).map(m => String(m.product_id).trim()));
            
            let filteredProducts = db.products.filter(p => {
                const textToSearch = `${p.id} ${p.name}`.toLowerCase();
                const isMatchKeyword = keywords.every(kw => textToSearch.includes(kw));
                const isMatchCategory = selectedCategory === 'all' || p.category === selectedCategory;
                return (keywords.length === 0 || isMatchKeyword) && isMatchCategory;
            });

            if (filteredProducts.length === 0) {
                list.innerHTML = `<div class="p-8 text-center text-gray-400"><i class="fa-solid fa-box-open text-3xl mb-3 opacity-50"></i><br>ไม่พบอะไหล่ที่ค้นหา หรือในหมวดหมู่นี้</div>`;
                renderMapProductPagination(0);
                return;
            }

            const totalItems = filteredProducts.length;
            const totalPages = Math.ceil(totalItems / MAP_PRODUCT_LIMIT);
            
            if (currentMapProductPage > totalPages) currentMapProductPage = totalPages;
            if (currentMapProductPage < 1) currentMapProductPage = 1;
            
            const startIndex = (currentMapProductPage - 1) * MAP_PRODUCT_LIMIT;
            const endIndex = startIndex + MAP_PRODUCT_LIMIT;
            const pageProducts = filteredProducts.slice(startIndex, endIndex);

            pageProducts.forEach(p => {
                const isAlreadyMapped = alreadyMapped.has(String(p.id).trim());
                const isSelected = selectedMappingProducts.has(String(p.id).trim());
                
                let html = `
                    <label class="flex items-center gap-3 p-3 rounded-xl border border-transparent hover:bg-slate-50 transition cursor-pointer ${isAlreadyMapped ? 'opacity-60 bg-slate-50' : ''}">
                        <input type="checkbox" value="${escapeHTML(p.id)}" 
                            ${isAlreadyMapped ? 'disabled checked' : (isSelected ? 'checked' : '')} 
                            onchange="toggleMapProduct('${escapeForJS(p.id)}', this.checked)"
                            class="w-5 h-5 text-purple-600 rounded border-gray-300 focus:ring-purple-500 disabled:bg-gray-200 disabled:border-gray-300 transition cursor-pointer disabled:cursor-not-allowed">
                        <img src="${escapeHTML(formatImageUrl(p.image_url, 100))}" loading="lazy" decoding="async" referrerpolicy="no-referrer" class="w-10 h-10 object-cover rounded-lg shadow-sm bg-white" onerror="handleImgError(this, '${escapeForJS(p.image_url || '')}')">
                        <div class="flex-1 flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-4 overflow-hidden">
                            <span class="font-bold text-gray-800 sm:w-32 truncate" title="${escapeHTML(p.id)}">${escapeHTML(p.id)}</span>
                            <span class="text-gray-600 flex-1 truncate text-sm" title="${escapeHTML(p.name)}">${escapeHTML(p.name)}</span>
                            <span class="text-xs bg-gray-100 text-gray-500 px-2 py-0.5 rounded border border-gray-200 whitespace-nowrap hidden md:inline-block">${escapeHTML(p.category || '-')}</span>
                            ${isAlreadyMapped ? `
                                <div class="flex items-center gap-2 whitespace-nowrap">
                                    <span class="text-[11px] bg-green-100 text-green-700 px-2.5 py-1 rounded-lg font-bold"><i class="fa-solid fa-check mr-1"></i> จับคู่แล้ว</span>
                                    <button type="button" onclick="event.stopPropagation(); event.preventDefault(); requestDeleteMappingFromForm('${escapeForJS(p.id)}', '${escapeForJS(machineId)}')" class="text-red-500 hover:text-white hover:bg-red-600 bg-red-50 px-2.5 py-1 rounded-lg border border-red-200 transition text-[11px] font-semibold flex items-center gap-1">
                                        <i class="fa-solid fa-unlink"></i> ยกเลิกจับคู่
                                    </button>
                                </div>` : ''}
                        </div>
                    </label>
                `;
                list.insertAdjacentHTML('beforeend', html);
            });

            renderMapProductPagination(totalPages);
        }

        function toggleMapProduct(productId, isChecked) {
            if (isChecked) selectedMappingProducts.add(productId);
            else selectedMappingProducts.delete(productId);
            updateMappingSubmitButton();
        }

        function selectAllMapProducts() {
            const checkboxes = document.querySelectorAll('#map_product_list input[type="checkbox"]:not(:disabled)');
            let allChecked = true;
            checkboxes.forEach(cb => { if (!cb.checked) allChecked = false; });
            checkboxes.forEach(cb => { cb.checked = !allChecked; if (cb.checked) selectedMappingProducts.add(cb.value); else selectedMappingProducts.delete(cb.value); });
            updateMappingSubmitButton();
        }

        function updateMappingSubmitButton() {
            document.getElementById('map_selected_count').innerText = selectedMappingProducts.size;
            const btnSubmit = document.getElementById('btn_submit_mapping');
            if (selectedMappingProducts.size > 0) {
                btnSubmit.disabled = false; btnSubmit.classList.remove('opacity-50', 'cursor-not-allowed'); btnSubmit.classList.add('hover:bg-purple-700', 'shadow-purple-600/30');
            } else {
                btnSubmit.disabled = true; btnSubmit.classList.add('opacity-50', 'cursor-not-allowed'); btnSubmit.classList.remove('hover:bg-purple-700', 'shadow-purple-600/30');
            }
        }

        async function submitAddMapping(e) {
            e.preventDefault();
            const mid = document.getElementById('map_machine').value;
            if(!mid || selectedMappingProducts.size === 0) { showToast('กรุณาเลือกเครื่องจักรและเลือกอะไหล่อย่างน้อย 1 รายการ', 'error'); return; }
            const pids = Array.from(selectedMappingProducts); 
            showLoading(`กำลังบันทึกการจับคู่อะไหล่ ${pids.length} รายการ...`);
            try {
                let res = await fetch(API_URL, { method: 'POST', body: JSON.stringify({ action: 'addMapping', payload: { product_ids: pids, machine_id: mid } }) });
                let result = await res.json();
                if(result.status === 'success') { 
                    showToast('บันทึกการจับคู่อะไหล่เรียบร้อย');
                    if (db && Array.isArray(db.mappings)) {
                        pids.forEach(pid => {
                            if (!db.mappings.some(m => String(m.machine_id) === String(mid) && String(m.product_id) === String(pid))) {
                                db.mappings.push({ machine_id: mid, product_id: pid });
                            }
                        });
                    }
                    selectedMappingProducts.clear();
                    updateMappingSubmitButton();
                    filterMapProducts();
                    renderMappingTable();
                } 
                else showToast(result.message, 'error');
            } catch (err) { showToast('เกิดข้อผิดพลาดเครือข่าย', 'error'); }
            hideLoading();
        }

        function renderEditProductTable() {
            const tbody = document.getElementById('editProductTableBody');
            if (!tbody) return;
            const searchEl = document.getElementById('searchEditProduct');
            const searchKeywordString = searchEl ? searchEl.value.toLowerCase() : '';
            const searchKeywords = searchKeywordString.split(/\s+/).filter(k => k.length > 0);

            let filteredProducts = (db.products || []).slice();
            if (searchKeywords.length > 0) {
                filteredProducts = filteredProducts.filter(p => {
                    const textToSearch = `${p.id} ${p.name} ${p.group || ''} ${p.supplier || ''} ${p.storage || ''}`.toLowerCase();
                    return searchKeywords.every(kw => textToSearch.includes(kw));
                });
            }
            filteredProducts.sort((a, b) => {
                const aCancelled = a.note && (a.note.trim() === 'ยกเลิกใช้' || a.note.includes('ยกเลิกใช้'));
                const bCancelled = b.note && (b.note.trim() === 'ยกเลิกใช้' || b.note.includes('ยกเลิกใช้'));
                if (aCancelled && !bCancelled) return 1;
                if (!aCancelled && bCancelled) return -1;
                return 0;
            });
            if (filteredProducts.length === 0) { tbody.innerHTML = `<tr><td colspan="12" class="p-8 text-center text-gray-500">ไม่พบรายการอะไหล่ที่ค้นหา</td></tr>`; return; }

            const rowsHtml = filteredProducts.map((p, index) => {
                const costVal = parseFloat(String(p.cost).replace(/,/g, '')) || 0;
                const costStr = costVal.toLocaleString('th-TH', {minimumFractionDigits: 2, maximumFractionDigits: 2});
                const pA = fNumber(p.price_a, costVal * 2.1);
                const pB = fNumber(p.price_b, costVal * 1.7);
                const pC = fNumber(p.price_c, costVal * 1.3);
                
                const isCancelled = p.note && (p.note.trim() === 'ยกเลิกใช้' || p.note.includes('ยกเลิกใช้'));

                return `
                    <tr class="hover:bg-blue-50/30 border-b border-gray-200 transition ${isCancelled ? 'bg-red-50/10' : ''}">
                        <td class="p-4 text-center text-gray-500">${index + 1}</td>
                        <td class="p-3"><img src="${escapeHTML(formatImageUrl(p.image_url, 100))}" loading="lazy" decoding="async" referrerpolicy="no-referrer" class="w-12 h-12 object-cover rounded-lg shadow-sm border border-gray-200 bg-white ${isCancelled ? 'opacity-50 grayscale' : ''}" onerror="handleImgError(this, '${escapeForJS(p.image_url || '')}')"></td>
                        <td class="p-4 font-semibold ${isCancelled ? 'text-gray-400 line-through decoration-red-500' : 'text-gray-800'}">${escapeHTML(p.id)}</td>
                        <td class="p-4 ${isCancelled ? 'text-gray-400 line-through decoration-red-500' : 'text-gray-700'} max-w-xs truncate" title="${escapeHTML(p.name)}">${escapeHTML(p.name)}</td>
                        <td class="p-4 text-gray-600">${escapeHTML(p.unit || '-')}</td>
                        <td class="p-4 text-red-600 font-medium text-right">${costStr}</td>
                        <td class="p-4 text-blue-600 font-bold text-right">${pA}</td>
                        <td class="p-4 text-green-600 font-bold text-right">${pB}</td>
                        <td class="p-4 text-orange-600 font-bold text-right">${pC}</td>
                        <td class="p-4 text-center font-bold text-slate-700">
                            ${(Array.isArray(p.branch_stocks) && p.branch_stocks.length > 0)
                                ? renderProductBranchStockBadges(p, true)
                                : `<div>${p.stock_qty || 0}</div>`}
                        </td>
                        <td class="p-4 text-center">
                            <label class="inline-flex items-center cursor-pointer select-none">
                                <input type="checkbox" ${isCancelled ? 'checked' : ''} onchange="toggleProductCancelStatus('${escapeForJS(p.id)}', this.checked)" class="w-5 h-5 text-red-600 rounded border-gray-300 focus:ring-red-500 cursor-pointer transition-all">
                            </label>
                        </td>
                        <td class="p-4 text-center">
                            <div class="flex items-center justify-center gap-2">
                                <button onclick="openEditProductModal('${escapeForJS(p.id)}')" class="text-blue-600 hover:text-white bg-blue-50 hover:bg-blue-600 px-3 py-2 rounded-lg text-xs font-medium transition shadow-sm inline-flex items-center" title="แก้ไขข้อมูล"><i class="fa-solid fa-edit"></i> <span class="hidden xl:inline ml-1.5">แก้ไข</span></button>
                                <button onclick="requestDeleteProduct('${escapeForJS(p.id)}')" class="text-red-600 hover:text-white bg-red-50 hover:bg-red-600 px-3 py-2 rounded-lg text-xs font-medium transition shadow-sm inline-flex items-center" title="ลบข้อมูล"><i class="fa-solid fa-trash-alt"></i> <span class="hidden xl:inline ml-1.5">ลบ</span></button>
                            </div>
                        </td>
                    </tr>
                `;
            });
            tbody.innerHTML = rowsHtml.join('');
        }

        // ===== ดู/แก้ไขการจับคู่ (Mapping Management by Machine) =====

        let currentSelectedMappingMachineId = null;

        function initEditMappingView() {
            currentSelectedMappingMachineId = null;
            const machinesView = document.getElementById('mappingMachinesView');
            const detailView = document.getElementById('mappingDetailView');
            if (machinesView) machinesView.classList.remove('hidden');
            if (detailView) detailView.classList.add('hidden');

            // เติมกลุ่มเครื่องจักรใน Dropdown
            const groupSelect = document.getElementById('filterMappingMachineGroup');
            if (groupSelect && db && Array.isArray(db.machines)) {
                const groups = [...new Set(db.machines.map(m => (m.group || '').trim()).filter(Boolean))].sort();
                groupSelect.innerHTML = '<option value="all">-- ทุกกลุ่มเครื่องจักร --</option>' +
                    groups.map(g => `<option value="${escapeHTML(g)}">${escapeHTML(g)}</option>`).join('');
            }

            renderMappingTable();
        }

        function renderMappingTable() {
            // ถ้ากำลังเปิดดูเครื่องจักรใดอยู่ ให้เรนเดอร์ตารางอะไหล่ของเครื่องนั้น
            if (currentSelectedMappingMachineId) {
                renderCurrentMachinePartsTable();
                return;
            }

            const grid = document.getElementById('mappingMachinesGrid');
            const searchInput = document.getElementById('searchMappingMachine');
            const groupSelect = document.getElementById('filterMappingMachineGroup');
            const statusSelect = document.getElementById('filterMappingStatus');
            const countEl = document.getElementById('countMappingMachinesFiltered');

            const statTotalM = document.getElementById('statMappingTotalMachines');
            const statMappedM = document.getElementById('statMappingMappedMachines');
            const statTotalR = document.getElementById('statMappingTotalRelations');

            if (!grid) return;

            const machines = (db && Array.isArray(db.machines)) ? db.machines : [];
            const mappings = (db && Array.isArray(db.mappings)) ? db.mappings : [];

            // คำนวณจำนวนอะไหล่ที่ผูกในแต่ละเครื่องจักร
            const machinePartsCountMap = new Map();
            mappings.forEach(m => {
                const mid = String(m.machine_id).trim();
                machinePartsCountMap.set(mid, (machinePartsCountMap.get(mid) || 0) + 1);
            });

            // อัปเดตสถิติภาพรวม
            if (statTotalM) statTotalM.innerText = machines.length;
            if (statMappedM) {
                const mappedCount = machines.filter(m => (machinePartsCountMap.get(String(m.id).trim()) || 0) > 0).length;
                statMappedM.innerText = mappedCount;
            }
            if (statTotalR) statTotalR.innerText = mappings.length;

            // กรองข้อมูลเครื่องจักร
            const query = (searchInput ? searchInput.value.toLowerCase().trim() : '');
            const keywords = query.split(/\s+/).filter(k => k.length > 0);
            const selectedGroup = groupSelect ? groupSelect.value : 'all';
            const selectedStatus = statusSelect ? statusSelect.value : 'all';

            const filteredMachines = machines.filter(m => {
                const mid = String(m.id).trim();
                const mName = String(m.name || '').toLowerCase();
                const mGroup = String(m.group || '').toLowerCase();
                const mStorage = String(m.storage || '').toLowerCase();
                const textToSearch = `${mid.toLowerCase()} ${mName} ${mGroup} ${mStorage}`;

                const matchKeywords = keywords.length === 0 || keywords.every(kw => textToSearch.includes(kw));
                const matchGroup = selectedGroup === 'all' || String(m.group || '').trim() === selectedGroup;

                const partsCount = machinePartsCountMap.get(mid) || 0;
                let matchStatus = true;
                if (selectedStatus === 'mapped') matchStatus = partsCount > 0;
                else if (selectedStatus === 'unmapped') matchStatus = partsCount === 0;

                return matchKeywords && matchGroup && matchStatus;
            });

            if (countEl) countEl.innerText = filteredMachines.length;

            if (filteredMachines.length === 0) {
                grid.innerHTML = `
                    <div class="col-span-full py-16 flex flex-col items-center justify-center text-gray-400 bg-white rounded-3xl border border-dashed border-gray-200 p-8">
                        <i class="fa-solid fa-industry text-5xl mb-3 text-purple-200 block"></i>
                        <p class="text-base font-bold text-slate-700">ไม่พบเครื่องจักรที่ตรงกับเงื่อนไขการค้นหา</p>
                        <p class="text-xs text-slate-400 mt-1">ลองเปลี่ยนคำค้นหา หรือรีเซ็ตตัวกรองกลุ่มเครื่องจักร</p>
                    </div>
                `;
                return;
            }

            grid.innerHTML = filteredMachines.map(m => {
                const mid = String(m.id).trim();
                const partsCount = machinePartsCountMap.get(mid) || 0;
                const imgSource = formatImageUrl(m.image_url, 400);

                return `
                    <div onclick="openMachineMappingDetail('${escapeForJS(m.id)}')" class="bg-white rounded-2xl border border-gray-200 hover:border-purple-400 p-4 shadow-sm hover:shadow-xl transition-all duration-300 cursor-pointer flex flex-col group transform hover:-translate-y-1">
                        <div class="h-44 bg-slate-100 rounded-xl overflow-hidden relative mb-3 flex items-center justify-center p-2">
                            <img src="${escapeHTML(imgSource)}" alt="${escapeHTML(m.name)}" loading="lazy" decoding="async" referrerpolicy="no-referrer" class="max-w-full max-h-full object-contain group-hover:scale-105 transition duration-500 rounded" onerror="handleImgError(this, '${escapeForJS(m.image_url || '')}')">
                            <span class="absolute top-2.5 left-2.5 font-mono text-xs font-bold px-2.5 py-1 rounded-lg bg-slate-900/90 text-white shadow-sm">${escapeHTML(m.id)}</span>
                            ${m.group ? `<span class="absolute bottom-2.5 left-2.5 text-[10px] font-semibold px-2 py-0.5 rounded-md bg-white/95 text-slate-700 shadow-sm"><i class="fa-solid fa-folder text-purple-600 mr-1"></i>${escapeHTML(m.group)}</span>` : ''}
                        </div>
                        <h4 class="font-extrabold text-sm text-slate-800 line-clamp-2 leading-snug group-hover:text-purple-600 transition-colors mb-1.5" title="${escapeHTML(m.name)}">${escapeHTML(m.name)}</h4>
                        ${m.storage ? `<p class="text-xs text-slate-400 mb-3 flex items-center gap-1"><i class="fa-solid fa-map-location-dot text-emerald-600 text-[11px]"></i> ${escapeHTML(m.storage)}</p>` : ''}
                        <div class="mt-auto pt-3 border-t border-gray-100 flex items-center justify-between">
                            ${partsCount > 0 ? `
                            <span class="inline-flex items-center gap-1.5 text-xs font-bold text-purple-700 bg-purple-50 border border-purple-200 px-2.5 py-1 rounded-xl">
                                <i class="fa-solid fa-wrench text-purple-600 text-[10px]"></i> อะไหล่: <strong>${partsCount}</strong> ชิ้น
                            </span>
                            <span class="text-xs font-bold text-purple-600 group-hover:translate-x-1 transition-transform flex items-center gap-1">
                                ดูอะไหล่ <i class="fa-solid fa-chevron-right text-[10px]"></i>
                            </span>
                            ` : `
                            <span class="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 bg-slate-50 border border-slate-200 px-2.5 py-1 rounded-xl">
                                <i class="fa-solid fa-circle-minus text-slate-300 text-[10px]"></i> ยังไม่มีอะไหล่
                            </span>
                            <span class="text-xs font-bold text-slate-400 group-hover:text-purple-600 transition-colors flex items-center gap-1">
                                ผูกอะไหล่ <i class="fa-solid fa-plus text-[10px]"></i>
                            </span>
                            `}
                        </div>
                    </div>
                `;
            }).join('');
        }

        function openMachineMappingDetail(machineId) {
            const m = (db && Array.isArray(db.machines)) ? db.machines.find(x => String(x.id).trim() === String(machineId).trim()) : null;
            if (!m) return;

            currentSelectedMappingMachineId = String(machineId).trim();

            const machinesView = document.getElementById('mappingMachinesView');
            const detailView = document.getElementById('mappingDetailView');
            if (machinesView) machinesView.classList.add('hidden');
            if (detailView) detailView.classList.remove('hidden');

            // เซ็ตข้อมูล Banner
            const breadcrumbEl = document.getElementById('mdBreadcrumbName');
            const bannerIdEl = document.getElementById('mdBannerId');
            const bannerNameEl = document.getElementById('mdBannerName');
            const bannerUnitEl = document.getElementById('mdBannerUnit');
            const bannerGroupEl = document.getElementById('mdBannerGroup');
            const bannerStorageEl = document.getElementById('mdBannerStorage');
            const bannerImgEl = document.getElementById('mdBannerImage');

            if (breadcrumbEl) breadcrumbEl.innerText = `[${m.id}] ${m.name}`;
            if (bannerIdEl) bannerIdEl.innerText = m.id;
            if (bannerNameEl) bannerNameEl.innerText = m.name;
            if (bannerUnitEl) bannerUnitEl.innerText = 'หน่วย: ' + (m.unit || 'เครื่อง');
            if (bannerGroupEl) bannerGroupEl.innerText = m.group || '-';
            if (bannerStorageEl) bannerStorageEl.innerText = m.storage || '-';
            if (bannerImgEl) {
                bannerImgEl.src = formatImageUrl(m.image_url, 400);
                bannerImgEl.onerror = () => handleImgError(bannerImgEl, m.image_url);
            }

            // ล้างช่องค้นหาอะไหล่ในเครื่อง
            const searchPartInput = document.getElementById('searchMappedPartInCurrentMachine');
            if (searchPartInput) searchPartInput.value = '';

            renderCurrentMachinePartsTable();
            window.scrollTo({ top: 0, behavior: 'smooth' });
        }

        function backToMappingMachinesView() {
            currentSelectedMappingMachineId = null;
            const machinesView = document.getElementById('mappingMachinesView');
            const detailView = document.getElementById('mappingDetailView');
            if (machinesView) machinesView.classList.remove('hidden');
            if (detailView) detailView.classList.add('hidden');

            renderMappingTable();
        }

        function renderCurrentMachinePartsTable() {
            if (!currentSelectedMappingMachineId) return;

            const tbody = document.getElementById('currentMachinePartsTableBody');
            const countBadge = document.getElementById('mdBannerPartsCount');
            const countEl = document.getElementById('countCurrentMachineParts');
            const searchInput = document.getElementById('searchMappedPartInCurrentMachine');
            if (!tbody) return;

            const mid = currentSelectedMappingMachineId;
            const mappings = (db && Array.isArray(db.mappings)) ? db.mappings.filter(m => String(m.machine_id).trim() === mid) : [];

            if (countBadge) countBadge.innerText = mappings.length;

            // ค้นหาสินค้าที่ผูกอยู่
            const query = (searchInput ? searchInput.value.toLowerCase().trim() : '');
            const keywords = query.split(/\s+/).filter(k => k.length > 0);

            const productsMap = new Map();
            if (db && Array.isArray(db.products)) {
                db.products.forEach(p => productsMap.set(String(p.id).trim(), p));
            }

            const mappedList = mappings.map(m => {
                const pid = String(m.product_id).trim();
                const p = productsMap.get(pid) || {
                    id: pid,
                    name: 'ไม่พบชื่อสินค้า',
                    category: '-',
                    stock: 0,
                    price_a: 0,
                    image_url: ''
                };
                return {
                    mapping: m,
                    product: p
                };
            });

            const filtered = mappedList.filter(item => {
                const p = item.product;
                const text = `${String(p.id).toLowerCase()} ${String(p.name || '').toLowerCase()} ${String(p.category || '').toLowerCase()}`;
                return keywords.length === 0 || keywords.every(kw => text.includes(kw));
            });

            if (countEl) countEl.innerText = filtered.length;

            if (filtered.length === 0) {
                tbody.innerHTML = `
                    <tr>
                        <td colspan="7" class="py-12 text-center text-gray-400">
                            <i class="fa-solid fa-wrench text-4xl mb-3 text-purple-200 block"></i>
                            <p class="text-sm font-bold text-slate-700">${mappings.length === 0 ? 'ยังไม่มีอะไหล่ที่ผูกกับเครื่องจักรนี้' : 'ไม่พบอะไหล่ที่ตรงกับคำค้นหา'}</p>
                            ${mappings.length === 0 ? `
                            <button type="button" onclick="openAddPartToCurrentMachineModal()" class="mt-3 inline-flex items-center gap-1.5 px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white font-bold rounded-xl text-xs transition shadow-md shadow-purple-600/20">
                                <i class="fa-solid fa-plus"></i> ผูกอะไหล่ชิ้นแรกให้กับเครื่องนี้
                            </button>
                            ` : ''}
                        </td>
                    </tr>
                `;
                return;
            }

            tbody.innerHTML = filtered.map((item, idx) => {
                const p = item.product;
                const stockNum = parseFloat(p.stock) || 0;
                const stockBadgeClass = stockNum > 0 ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-red-50 text-red-600 border-red-200';
                const priceVal = parseFloat(String(p.price_a).replace(/,/g, '')) || 0;
                const priceFormatted = priceVal.toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
                const imgSource = formatImageUrl(p.image_url, 150);

                return `
                    <tr class="hover:bg-purple-50/30 transition-colors">
                        <td class="py-3.5 px-4 text-center font-medium text-slate-500">${idx + 1}</td>
                        <td class="py-3.5 px-4 text-center">
                            <div class="w-12 h-12 rounded-xl bg-slate-100 p-1 flex items-center justify-center overflow-hidden mx-auto border border-gray-150 cursor-zoom-in" onclick="openImageLightbox('${escapeForJS(p.image_url || '')}', '${escapeForJS(p.name)}')">
                                <img src="${escapeHTML(imgSource)}" alt="${escapeHTML(p.name)}" class="max-w-full max-h-full object-contain rounded" referrerpolicy="no-referrer" onerror="handleImgError(this, '${escapeForJS(p.image_url || '')}')">
                            </div>
                        </td>
                        <td class="py-3.5 px-4">
                            <span class="font-mono font-bold text-blue-600 text-sm bg-blue-50 border border-blue-200 px-2.5 py-1 rounded-lg">${escapeHTML(p.id)}</span>
                        </td>
                        <td class="py-3.5 px-4">
                            <div class="font-bold text-slate-800 text-sm">${escapeHTML(p.name)}</div>
                            <div class="text-xs text-slate-400 mt-0.5">${escapeHTML(p.category || '-')}</div>
                        </td>
                        <td class="py-3.5 px-4 text-center">
                            <span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold border ${stockBadgeClass}">
                                ${stockNum} ${escapeHTML(p.unit || 'ชิ้น')}
                            </span>
                        </td>
                        <td class="py-3.5 px-4 text-right font-bold text-slate-700">
                            ฿${priceFormatted}
                        </td>
                        <td class="py-3.5 px-4 text-center">
                            <button type="button" onclick="requestDeleteMapping('${escapeForJS(p.id)}', '${escapeForJS(mid)}')" class="inline-flex items-center gap-1 px-3 py-1.5 bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 rounded-xl text-xs font-bold transition shadow-sm hover:shadow" title="ยกเลิกการจับคู่">
                                <i class="fa-solid fa-unlink"></i> ยกเลิก
                            </button>
                        </td>
                    </tr>
                `;
            }).join('');
        }

        // ================= Quick Add Part to Machine Modal =================

        function openAddPartToCurrentMachineModal() {
            if (!currentSelectedMappingMachineId) return;
            const m = (db && Array.isArray(db.machines)) ? db.machines.find(x => String(x.id).trim() === currentSelectedMappingMachineId) : null;
            if (!m) return;

            const modal = document.getElementById('quickAddPartModal');
            const titleEl = document.getElementById('quickAddModalMachineName');
            const searchInput = document.getElementById('searchQuickAddPartInput');
            if (!modal) return;

            if (titleEl) titleEl.innerText = `[${m.id}] ${m.name}`;
            if (searchInput) searchInput.value = '';

            renderQuickAddPartList();

            modal.classList.remove('hidden');
            document.body.style.overflow = 'hidden';
        }

        function closeQuickAddPartModal() {
            const modal = document.getElementById('quickAddPartModal');
            if (modal) modal.classList.add('hidden');
            document.body.style.overflow = '';
        }

        function renderQuickAddPartList() {
            if (!currentSelectedMappingMachineId) return;

            const container = document.getElementById('quickAddPartListContainer');
            const searchInput = document.getElementById('searchQuickAddPartInput');
            if (!container) return;

            const mid = currentSelectedMappingMachineId;
            const mappedPids = new Set(
                (db && Array.isArray(db.mappings)) ? db.mappings.filter(m => String(m.machine_id).trim() === mid).map(m => String(m.product_id).trim()) : []
            );

            const products = (db && Array.isArray(db.products)) ? db.products : [];
            // อะไหล่ที่ยังไม่ได้ผูกกับเครื่องนี้
            const availableProducts = products.filter(p => !mappedPids.has(String(p.id).trim()));

            const query = (searchInput ? searchInput.value.toLowerCase().trim() : '');
            const keywords = query.split(/\s+/).filter(k => k.length > 0);

            const filtered = availableProducts.filter(p => {
                const text = `${String(p.id).toLowerCase()} ${String(p.name || '').toLowerCase()} ${String(p.category || '').toLowerCase()}`;
                return keywords.length === 0 || keywords.every(kw => text.includes(kw));
            }).slice(0, 50); // แสดงไม่เกิน 50 รายการเพื่อความเร็ว

            if (filtered.length === 0) {
                container.innerHTML = `
                    <div class="py-10 text-center text-gray-400">
                        <i class="fa-solid fa-box-open text-3xl mb-2 text-slate-300 block"></i>
                        <p class="text-sm font-medium text-slate-600">ไม่พบอะไหล่ที่สามารถผูกได้</p>
                        <p class="text-xs text-slate-400 mt-0.5">อะไหล่อาจถูกผูกครบแล้ว หรือไม่ตรงกับคำค้นหา</p>
                    </div>
                `;
                return;
            }

            container.innerHTML = filtered.map(p => {
                const stockNum = parseFloat(p.stock) || 0;
                const stockBadgeClass = stockNum > 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-600';
                const imgSource = formatImageUrl(p.image_url, 150);

                return `
                    <div class="flex items-center justify-between gap-3 p-3 bg-slate-50 hover:bg-purple-50/60 border border-gray-200 hover:border-purple-300 rounded-2xl transition shadow-xs">
                        <div class="flex items-center gap-3 min-w-0">
                            <div class="w-11 h-11 rounded-xl bg-white border border-gray-150 p-1 flex items-center justify-center flex-shrink-0">
                                <img src="${escapeHTML(imgSource)}" alt="${escapeHTML(p.name)}" class="max-w-full max-h-full object-contain rounded" referrerpolicy="no-referrer" onerror="handleImgError(this, '${escapeForJS(p.image_url || '')}')">
                            </div>
                            <div class="min-w-0">
                                <div class="flex items-center gap-2">
                                    <span class="font-mono font-bold text-xs text-blue-600 bg-blue-50 px-2 py-0.5 rounded-md">${escapeHTML(p.id)}</span>
                                    <span class="text-[11px] font-bold px-2 py-0.2 rounded-md ${stockBadgeClass}">คงเหลือ: ${stockNum}</span>
                                </div>
                                <h5 class="text-xs sm:text-sm font-bold text-slate-800 truncate mt-0.5" title="${escapeHTML(p.name)}">${escapeHTML(p.name)}</h5>
                            </div>
                        </div>

                        <button type="button" onclick="quickLinkPartToMachine('${escapeForJS(p.id)}')" class="px-3.5 py-1.5 bg-purple-600 hover:bg-purple-700 text-white font-bold rounded-xl text-xs transition flex items-center gap-1.5 flex-shrink-0 shadow-sm hover:shadow">
                            <i class="fa-solid fa-plus"></i> ผูกรายการนี้
                        </button>
                    </div>
                `;
            }).join('');
        }

        async function quickLinkPartToMachine(productId) {
            if (!currentSelectedMappingMachineId) return;
            const mid = currentSelectedMappingMachineId;
            const pid = String(productId).trim();

            showLoading('กำลังผูกอะไหล่กับเครื่องจักร...');
            try {
                let res;
                if (typeof callAppsScript === 'function') {
                    res = await callAppsScript('addMapping', { machine_id: mid, product_ids: [pid] });
                } else {
                    const fetchRes = await fetch(API_URL, {
                        method: 'POST',
                        body: JSON.stringify({ action: 'addMapping', payload: { machine_id: mid, product_ids: [pid] } })
                    });
                    res = await fetchRes.json();
                }

                hideLoading();

                // อัปเดตข้อมูลในเครื่องทันที
                if (db && Array.isArray(db.mappings)) {
                    if (!db.mappings.some(m => String(m.machine_id).trim() === mid && String(m.product_id).trim() === pid)) {
                        db.mappings.push({ machine_id: mid, product_id: pid });
                    }
                }

                showToast('ผูกอะไหล่กับเครื่องจักรเรียบร้อยแล้ว', 'success');
                renderCurrentMachinePartsTable();
                renderQuickAddPartList();
            } catch (err) {
                hideLoading();
                console.error(err);
                showToast('เกิดข้อผิดพลาดในการผูกอะไหล่: ' + (err.message || ''), 'error');
            }
        }

        // ฟังก์ชันลบข้อมูลระบบพร้อมปิด loading และอัปเดตหน้าจอทันที
        function requestDeleteMachine(id) {
            confirmAction(`ยืนยันการลบเครื่องจักรรหัส "${id}" ใช่หรือไม่?\nการกระทำนี้จะลบประวัติการจับคู่อะไหล่ที่ผูกกับเครื่องจักรนี้ทั้งหมดด้วย`, async () => {
                showLoading('กำลังลบเครื่องจักรออกจากระบบ...');
                try {
                    let res = await fetch(API_URL, { 
                        method: 'POST', 
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ action: 'deleteMachine', payload: { id: id } }) 
                    });
                    let result = await res.json();
                    hideLoading();
                    if (result.status === 'success') { 
                        showToast('ลบเครื่องจักรสำเร็จ'); 
                        if (typeof updateAllViews === 'function') updateAllViews();
                    } else { 
                        showToast('เกิดข้อผิดพลาด: ' + (result.message || 'ไม่สามารถลบเครื่องจักรได้'), 'error'); 
                    }
                } catch (e) { 
                    hideLoading();
                    console.error("Delete machine error:", e);
                    showToast('เกิดข้อผิดพลาด: ' + (e.message || 'เครือข่ายขัดข้อง'), 'error'); 
                }
            }, {
                loadingText: 'กำลังลบเครื่องจักรออกจากระบบ...'
            });
        }

        function requestDeleteProduct(id) {
            confirmAction(`ยืนยันการลบอะไหล่รหัส "${id}" ใช่หรือไม่?\nคำเตือน: การลบนี้จะไม่สามารถกู้คืนข้อมูลได้`, async () => {
                showLoading('กำลังลบสินค้าออกจากระบบ...');
                try {
                    let res = await fetch(API_URL, { 
                        method: 'POST', 
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ action: 'deleteProduct', payload: { id: id } }) 
                    });
                    let result = await res.json();
                    hideLoading();
                    if (result.status === 'success') { 
                        showToast('ลบสินค้าสำเร็จ'); 
                        if (typeof updateAllViews === 'function') updateAllViews();
                    } else { 
                        showToast('เกิดข้อผิดพลาด: ' + (result.message || 'ไม่สามารถลบสินค้าได้'), 'error'); 
                    }
                } catch (e) { 
                    hideLoading();
                    console.error("Delete product error:", e);
                    showToast('เกิดข้อผิดพลาด: ' + (e.message || 'เครือข่ายขัดข้อง'), 'error'); 
                }
            }, {
                loadingText: 'กำลังลบสินค้าออกจากระบบ...'
            });
        }

        function requestDeleteMapping(pid, mid) {
            confirmAction(`ยืนยันการยกเลิกการจับคู่ระหว่าง\nอะไหล่: ${pid}\nเครื่องจักร: ${mid}\nใช่หรือไม่?`, async () => {
                showLoading('กำลังยกเลิกการจับคู่...');
                try {
                    let res = await fetch(API_URL, { 
                        method: 'POST', 
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ action: 'deleteMapping', payload: { product_id: pid, machine_id: mid } }) 
                    });
                    let result = await res.json();
                    hideLoading();
                    if (result.status === 'success') { 
                        showToast('ยกเลิกการจับคู่สำเร็จ'); 
                        if (typeof updateAllViews === 'function') updateAllViews();
                    } else { 
                        showToast('เกิดข้อผิดพลาด: ' + (result.message || 'ไม่สามารถยกเลิกการจับคู่ได้'), 'error'); 
                    }
                } catch (e) { 
                    hideLoading();
                    console.error("Delete mapping error:", e);
                    showToast('เกิดข้อผิดพลาด: ' + (e.message || 'เครือข่ายขัดข้อง'), 'error'); 
                }
            }, {
                loadingText: 'กำลังยกเลิกการจับคู่...'
            });
        }

        function requestDeleteMappingFromForm(pid, mid) {
            confirmAction(`ยืนยันการยกเลิกการจับคู่ระหว่าง\nอะไหล่: ${pid}\nเครื่องจักร: ${mid}\nใช่หรือไม่?`, async () => {
                showLoading('กำลังยกเลิกการจับคู่...');
                try {
                    let res = await fetch(API_URL, { 
                        method: 'POST', 
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ action: 'deleteMapping', payload: { product_id: pid, machine_id: mid } }) 
                    });
                    let result = await res.json();
                    hideLoading();
                    if (result.status === 'success') { 
                        showToast('ยกเลิกการจับคู่สำเร็จ'); 
                        if (db && Array.isArray(db.mappings)) {
                            db.mappings = db.mappings.filter(m => !(String(m.product_id).trim() === String(pid).trim() && String(m.machine_id).trim() === String(mid).trim()));
                        }
                        if (typeof updateAllViews === 'function') updateAllViews();
                        if (typeof filterMapProducts === 'function') filterMapProducts();
                    } else { 
                        showToast('เกิดข้อผิดพลาด: ' + (result.message || 'ไม่สามารถยกเลิกการจับคู่ได้'), 'error'); 
                    }
                } catch (e) { 
                    hideLoading();
                    console.error("Delete mapping error:", e);
                    showToast('เกิดข้อผิดพลาด: ' + (e.message || 'เครือข่ายขัดข้อง'), 'error'); 
                }
            }, {
                loadingText: 'กำลังยกเลิกการจับคู่...'
            });
        }

        // ===== QR Code Generator Client Logic =====
        function toggleQRKeepAspect() {
            const keep = document.getElementById('qrKeepAspect').checked;
            if (keep) {
                const wInput = document.getElementById('qrWidthCm');
                const hInput = document.getElementById('qrHeightCm');
                if (wInput && hInput) {
                    hInput.value = wInput.value;
                }
            }
        }

        function onQRWidthChange() {
            const keepCheck = document.getElementById('qrKeepAspect');
            if (keepCheck && keepCheck.checked) {
                const wInput = document.getElementById('qrWidthCm');
                const hInput = document.getElementById('qrHeightCm');
                if (wInput && hInput) {
                    hInput.value = wInput.value;
                }
            }
        }

        function onQRHeightChange() {
            const keepCheck = document.getElementById('qrKeepAspect');
            if (keepCheck && keepCheck.checked) {
                const wInput = document.getElementById('qrWidthCm');
                const hInput = document.getElementById('qrHeightCm');
                if (wInput && hInput) {
                    wInput.value = hInput.value;
                }
            }
        }

        function setQRSizePreset(w, h) {
            const wInput = document.getElementById('qrWidthCm');
            const hInput = document.getElementById('qrHeightCm');
            const keepCheck = document.getElementById('qrKeepAspect');

            if (wInput) wInput.value = w;
            if (hInput) hInput.value = h;
            if (keepCheck) {
                keepCheck.checked = (w === h);
            }
        }

        function generateQRCodeModal(id) {
            const p = db.products.find(x => x.id == id);
            if (!p) return;
            
            document.getElementById('qrProductCode').innerText = p.id;
            document.getElementById('qrProductName').innerText = p.name || '';
            
            const canvas = document.getElementById('qrCodeCanvas');
            const ctx = canvas.getContext('2d');
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            
            new QRious({
                element: canvas,
                value: String(p.id),
                size: 300,
                level: 'H'
            });
            
            document.getElementById('qrCodeModal').classList.remove('hidden');
            document.body.style.overflow = 'hidden';
        }

        function closeQRCodeModal() {
            document.getElementById('qrCodeModal').classList.add('hidden');
            document.body.style.overflow = '';
        }

        function downloadQRCode() {
            const canvas = document.getElementById('qrCodeCanvas');
            if (!canvas) return;
            const pId = document.getElementById('qrProductCode').innerText;
            const url = canvas.toDataURL("image/png");
            const link = document.createElement("a");
            link.download = `QR_${pId}.png`;
            link.href = url;
            link.click();
            showToast('ดาวน์โหลด QR Code สำเร็จ', 'success');
        }

        function printQRCode() {
            const canvas = document.getElementById('qrCodeCanvas');
            if (!canvas) return;
            const pId = document.getElementById('qrProductCode').innerText;
            const pName = document.getElementById('qrProductName').innerText;
            const imgUrl = canvas.toDataURL("image/png");

            const wCm = parseFloat(document.getElementById('qrWidthCm')?.value) || 5;
            const hCm = parseFloat(document.getElementById('qrHeightCm')?.value) || 5;
            
            const printWindow = window.open('', '_blank', 'width=600,height=600');
            if (!printWindow) {
                showToast('กรุณาอนุญาตป็อปอัปในเบราว์เซอร์ก่อน', 'error');
                return;
            }
            
            const doc = printWindow.document;
            doc.write(`
                <!DOCTYPE html>
                <html>
                <head>
                    <title>Print QR Code - ${pId}</title>
                    <style>
                        @page {
                            size: ${wCm}cm ${hCm}cm;
                            margin: 0;
                        }
                        * {
                            box-sizing: border-box;
                        }
                        html, body {
                            margin: 0;
                            padding: 0;
                            width: ${wCm}cm;
                            height: ${hCm}cm;
                            display: flex;
                            align-items: center;
                            justify-content: center;
                            background: #fff;
                            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
                        }
                        .label-container {
                            width: ${wCm}cm;
                            height: ${hCm}cm;
                            padding: 0.3cm;
                            display: flex;
                            flex-direction: column;
                            align-items: center;
                            justify-content: center;
                            text-align: center;
                            overflow: hidden;
                            box-sizing: border-box;
                        }
                        .qr-img {
                            max-width: 100%;
                            max-height: calc(100% - 1.2cm);
                            object-fit: contain;
                        }
                        .code {
                            font-size: ${Math.min(18, Math.max(10, Math.round(wCm * 2.5)))}px;
                            font-weight: 800;
                            margin-top: 4px;
                            letter-spacing: 0.5px;
                            font-family: monospace;
                            color: #0f172a;
                            line-height: 1.1;
                        }
                        .name {
                            font-size: ${Math.min(12, Math.max(8, Math.round(wCm * 1.6)))}px;
                            color: #64748b;
                            margin-top: 2px;
                            max-width: 100%;
                            word-wrap: break-word;
                            line-height: 1.2;
                        }
                    </style>
                </head>
                <body>
                    <div class="label-container">
                        <img class="qr-img" src="${imgUrl}" />
                        <div class="code">${pId}</div>
                        <div class="name">${pName}</div>
                    </div>
                    <script>
                        window.onload = function() {
                            window.print();
                            window.close();
                        }
                    <\/script>
                </body>
                </html>
            `);
            doc.close();
        }


        // ===== Manual Management System (ระบบจัดการคู่มือ) =====

        const DEFAULT_MANUAL_TOPICS = [
            'รายการตั้งค่าพารามิเตอร์/parameter list',
            'คู่มือซ่อมบำรุงรุ่น /Service manual',
            'คู่มือรายการอะไหล่รุ่น/Parts manual',
            'คู่มือและการปรับตั้งอื่นๆ'
        ];

        function getManualsData() {
            if (!db || !Array.isArray(db.manuals)) {
                if (!db) db = {};
                db.manuals = [
                    {
                        id: 'MAN-001',
                        title: 'คู่มือการใช้งานระบบเบิกจ่าย (POS)',
                        description: 'คำแนะนำการค้นหารายการเบิก การเลือกสินค้า การกรอกข้อมูลผู้เบิก และการยืนยันการเบิกจ่ายอะไหล่',
                        machine_id: '',
                        video_url: '',
                        files: [],
                        file_url: '',
                        file_type: 'application/pdf',
                        uploaded_at: '2026-07-20'
                    },
                    {
                        id: 'MAN-002',
                        title: 'คู่มือการจัดการสต็อกและเครื่องจักร',
                        description: 'ขั้นตอนการเพิ่มรายการอะไหล่ เติมสต็อกสินค้า และจับคู่อะไหล่เข้ากับเครื่องจักรในโรงงาน',
                        machine_id: '',
                        video_url: '',
                        files: [],
                        file_url: '',
                        file_type: 'image/png',
                        uploaded_at: '2026-07-20'
                    }
                ];
            }
            return db.manuals;
        }

        function getManualIconClass(fileType = '') {
            if (!fileType) return 'fa-solid fa-file-text';
            const ft = String(fileType).toLowerCase();
            if (ft.includes('pdf')) return 'fa-solid fa-file-pdf';
            if (ft.includes('image')) return 'fa-solid fa-file-image';
            if (ft.includes('video')) return 'fa-solid fa-file-video';
            return 'fa-solid fa-file-lines';
        }

        function getYouTubeEmbedUrl(url) {
            if (!url) return '';
            try {
                const trimmed = String(url).trim();
                const regExp = /(?:youtube\.com\/(?:[^\/]+\/.+\/|(?:v|e(?:mbed)?)\/|.*[?&]v=)|youtu\.be\/|youtube\.com\/shorts\/)([^"&?\/\s]{11})/;
                const match = trimmed.match(regExp);
                if (match && match[1]) {
                    const videoId = match[1];
                    let originParam = '';
                    try {
                        if (window.location && window.location.origin && window.location.origin !== 'null' && !window.location.origin.startsWith('file:')) {
                            originParam = '&origin=' + encodeURIComponent(window.location.origin);
                        }
                    } catch (_) {}
                    return `https://www.youtube.com/embed/${videoId}?rel=0&enablejsapi=1${originParam}`;
                }
            } catch (_) {}
            return url;
        }

        function getManualMachineIds(man) {
            if (!man) return [];
            let raw = [];
            if (Array.isArray(man.machine_ids) && man.machine_ids.length > 0) {
                raw = man.machine_ids;
            } else if (man.machine_id) {
                raw = Array.isArray(man.machine_id) ? man.machine_id : [man.machine_id];
            }
            const unique = [];
            const seen = new Set();
            raw.forEach(item => {
                const s = String(item || '').trim();
                if (s && !seen.has(s)) {
                    seen.add(s);
                    unique.push(s);
                }
            });
            return unique;
        }

        function isManualLinkedToMachine(man, machineObjOrId) {
            const ids = getManualMachineIds(man);
            if (ids.length === 0) return false;
            const targetId = (typeof machineObjOrId === 'object' && machineObjOrId !== null)
                ? String(machineObjOrId.id || '').trim()
                : String(machineObjOrId || '').trim();
            const targetName = (typeof machineObjOrId === 'object' && machineObjOrId !== null && machineObjOrId.name)
                ? String(machineObjOrId.name).trim()
                : '';
            return ids.some(mid => mid === targetId || (targetName && mid === targetName));
        }

        function renderManualMachineBadges(man, machinesMap) {
            const ids = getManualMachineIds(man);
            if (ids.length === 0) return '';
            const maxVisible = 3;
            const names = ids.map(id => machinesMap.get(id) || id);
            const visibleChips = names.slice(0, maxVisible).map(name =>
                `<span class="inline-flex items-center gap-1 text-[11px] font-semibold text-purple-700 bg-purple-50 border border-purple-200 px-2 py-0.5 rounded-md"><i class="fa-solid fa-industry text-[10px]"></i> ${escapeHTML(name)}</span>`
            ).join('');
            const moreChip = names.length > maxVisible
                ? `<span class="inline-flex items-center gap-1 text-[11px] font-bold text-purple-800 bg-purple-100 border border-purple-300 px-2 py-0.5 rounded-md" title="${escapeHTML(names.join(', '))}">+${names.length - maxVisible} เครื่อง</span>`
                : '';
            return visibleChips + moreChip;
        }

        function renderMachineDetailManuals(m) {
            const manualsListEl = document.getElementById('mdm_manuals_list');
            const badgeEl = document.getElementById('mdm_manuals_count_badge');
            if (!manualsListEl) return;

            const allManuals = getManualsData() || [];
            const manuals = allManuals.filter(man => isManualLinkedToMachine(man, m));

            if (badgeEl) badgeEl.innerText = `${manuals.length} รายการ`;

            if (manuals.length === 0) {
                manualsListEl.innerHTML = `
                    <div class="p-4 bg-slate-50 border border-dashed border-gray-200 rounded-2xl text-center">
                        <i class="fa-solid fa-book-open text-2xl text-purple-300 mb-1.5 block"></i>
                        <p class="text-xs text-gray-500 font-medium">ยังไม่มีคู่มือหรือคลิปวิดีโอที่ผูกกับเครื่องจักรนี้</p>
                        ${(isLoggedIn && currentUser && (currentUser.role === 'ADMIN' || currentUser.role === 'Manager')) ? `
                        <button type="button" onclick="closeMachineDetailModal(); openUploadManualModal(null, '${escapeForJS(m.id)}')" class="mt-2.5 inline-flex items-center gap-1.5 px-3 py-1.5 bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200 rounded-xl text-xs font-bold transition shadow-sm">
                            <i class="fa-solid fa-cloud-arrow-up"></i> เพิ่มคู่มือสำหรับเครื่องนี้
                        </button>
                        ` : ''}
                    </div>
                `;
                return;
            }

            manualsListEl.innerHTML = manuals.map(man => {
                const hasVideo = !!(man.video_url && String(man.video_url).trim());
                const files = (Array.isArray(man.files) && man.files.length > 0) ? man.files : (man.file_url ? [{ title: man.title || 'เอกสารคู่มือ', file_url: man.file_url, file_type: man.file_type }] : []);

                let videoBtnHtml = '';
                if (hasVideo) {
                    videoBtnHtml = `
                        <button type="button" onclick="closeMachineDetailModal(); viewManual('${escapeForJS(man.id)}', 'video');" class="inline-flex items-center gap-1.5 px-3 py-1.5 bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 rounded-xl text-xs font-bold transition shadow-sm hover:-translate-y-0.5">
                            <i class="fa-brands fa-youtube text-red-600 text-sm"></i> ดูคลิป VDO
                        </button>
                    `;
                }

                let filesHtml = files.map((f, fIdx) => `
                    <button type="button" onclick="closeMachineDetailModal(); viewManual('${escapeForJS(man.id)}', ${fIdx});" class="inline-flex items-center gap-1.5 px-3 py-1.5 bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200 rounded-xl text-xs font-semibold transition hover:-translate-y-0.5" title="${escapeHTML(f.title || 'ดูคู่มือ')}">
                        <i class="${getManualIconClass(f.file_type)} text-purple-600"></i>
                        <span class="truncate max-w-[150px]">${escapeHTML(f.title || ('เอกสาร ' + (fIdx + 1)))}</span>
                    </button>
                `).join('');

                return `
                    <div class="bg-slate-50 border border-slate-200 rounded-2xl p-4 shadow-sm hover:border-purple-300 transition">
                        <div class="flex items-start justify-between gap-3 mb-2">
                            <div>
                                <h4 class="text-sm font-bold text-slate-800 flex items-center gap-2">
                                    <i class="fa-solid fa-book-open text-purple-600 text-xs"></i>
                                    <span>${escapeHTML(man.title)}</span>
                                </h4>
                                ${man.description ? `<p class="text-xs text-slate-500 mt-0.5 line-clamp-2">${escapeHTML(man.description)}</p>` : ''}
                            </div>
                            <button type="button" onclick="closeMachineDetailModal(); viewManual('${escapeForJS(man.id)}');" class="text-xs font-semibold text-purple-600 hover:text-purple-800 flex items-center gap-1 flex-shrink-0 bg-white px-2.5 py-1 rounded-lg border border-purple-100 shadow-sm">
                                เปิดดูทั้งหมด <i class="fa-solid fa-arrow-up-right-from-square text-[10px]"></i>
                            </button>
                        </div>
                        <div class="flex flex-wrap items-center gap-2 mt-3 pt-2.5 border-t border-slate-200/80">
                            ${videoBtnHtml}
                            ${filesHtml}
                        </div>
                    </div>
                `;
            }).join('');
        }

        function initManualView() {
            renderPublicManualsTable();
        }

        function renderPublicManualsTable(filteredData = null) {
            const manuals = filteredData || getManualsData();
            const tbody = document.getElementById('tableBodyPublicManuals');
            const countEl = document.getElementById('countPublicManuals');
            if (countEl) countEl.innerText = manuals.length;
            if (!tbody) return;

            if (manuals.length === 0) {
                tbody.innerHTML = `
                    <tr>
                        <td colspan="4" class="py-12 text-center text-gray-400">
                            <i class="fa-solid fa-folder-open text-4xl mb-3 text-gray-300 block"></i>
                            <p class="text-sm font-medium">ยังไม่มีรายการคู่มือในระบบ</p>
                        </td>
                    </tr>
                `;
                return;
            }

            const machinesMap = new Map();
            if (db && Array.isArray(db.machines)) {
                db.machines.forEach(m => machinesMap.set(String(m.id).trim(), m.name));
            }

            tbody.innerHTML = manuals.map((m, idx) => {
                const machineBadge = renderManualMachineBadges(m, machinesMap);

                let videoBadge = (m.video_url && String(m.video_url).trim()) ? `<span class="inline-flex items-center gap-1 text-[11px] font-semibold text-red-600 bg-red-50 border border-red-200 px-2 py-0.5 rounded-md"><i class="fa-brands fa-youtube text-[10px]"></i> VDO</span>` : '';
                
                const filesCount = (Array.isArray(m.files) && m.files.length > 0) ? m.files.length : (m.file_url ? 1 : 0);
                let filesBadge = `<span class="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-md"><i class="fa-solid fa-paperclip text-[10px]"></i> ${filesCount} ไฟล์</span>`;

                return `
                    <tr class="hover:bg-slate-50/80 transition-colors">
                        <td class="py-3.5 px-4 text-center font-medium text-slate-500">${idx + 1}</td>
                        <td class="py-3.5 px-4">
                            <div class="font-semibold text-slate-800 flex items-center gap-2">
                                <i class="${getManualIconClass(m.file_type)} text-indigo-600"></i>
                                <span>${escapeHTML(m.title)}</span>
                            </div>
                            <div class="flex flex-wrap items-center gap-1.5 mt-1.5">
                                ${machineBadge}
                                ${videoBadge}
                                ${filesBadge}
                            </div>
                        </td>
                        <td class="py-3.5 px-4 text-slate-600 text-xs leading-relaxed">${escapeHTML(m.description || '-')}</td>
                        <td class="py-3.5 px-4 text-center">
                            <div class="flex items-center justify-center gap-2">
                                <button onclick="viewManual('${escapeHTML(m.id)}')" class="inline-flex items-center gap-1.5 px-3 py-1.5 bg-purple-50 hover:bg-purple-100 text-purple-700 font-semibold rounded-lg text-xs transition border border-purple-200">
                                    <i class="fa-solid fa-eye text-xs"></i> ดูคู่มือ
                                </button>
                                <button onclick="downloadManual('${escapeHTML(m.id)}')" class="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-semibold rounded-lg text-xs transition border border-indigo-200">
                                    <i class="fa-solid fa-download text-xs"></i> ดาวน์โหลด
                                </button>
                            </div>
                        </td>
                    </tr>
                `;
            }).join('');
        }

        function filterPublicManualsTable() {
            const query = (document.getElementById('searchPublicManualsInput')?.value || '').toLowerCase().trim();
            const manuals = getManualsData();
            if (!query) {
                renderPublicManualsTable(manuals);
                return;
            }
            const machinesMap = new Map();
            if (db && Array.isArray(db.machines)) {
                db.machines.forEach(m => machinesMap.set(String(m.id).trim(), (m.name || '').toLowerCase()));
            }
            const filtered = manuals.filter(m => {
                const linkedIds = getManualMachineIds(m);
                const matchesMachine = linkedIds.some(mid =>
                    mid.toLowerCase().includes(query) ||
                    (machinesMap.get(mid) || '').includes(query)
                );
                return (m.title && m.title.toLowerCase().includes(query)) ||
                    (m.description && m.description.toLowerCase().includes(query)) ||
                    matchesMachine;
            });
            renderPublicManualsTable(filtered);
        }

        function initManageManualsView() {
            renderManageManualsTable();
        }

        function renderManageManualsTable(filteredData = null) {
            const manuals = filteredData || getManualsData();
            const tbody = document.getElementById('tableBodyManageManuals');
            const countEl = document.getElementById('countManageManuals');
            if (countEl) countEl.innerText = manuals.length;
            if (!tbody) return;

            if (manuals.length === 0) {
                tbody.innerHTML = `
                    <tr>
                        <td colspan="6" class="py-12 text-center text-gray-400">
                            <i class="fa-solid fa-book-open text-4xl mb-3 text-purple-200 block"></i>
                            <p class="text-sm font-medium text-slate-600">ยังไม่มีคู่มือในระบบ</p>
                            <p class="text-xs text-slate-400 mt-1">กดปุ่ม "อัพโหลดคู่มือ" เพื่อเพิ่มเอกสารหรือภาพคู่มือใหม่</p>
                        </td>
                    </tr>
                `;
                return;
            }

            const machinesMap = new Map();
            if (db && Array.isArray(db.machines)) {
                db.machines.forEach(m => machinesMap.set(String(m.id).trim(), m.name));
            }

            tbody.innerHTML = manuals.map((m, idx) => {
                const machineBadge = renderManualMachineBadges(m, machinesMap);

                let videoBadge = (m.video_url && String(m.video_url).trim()) ? `<span class="inline-flex items-center gap-1 text-[11px] font-semibold text-red-600 bg-red-50 border border-red-200 px-2 py-0.5 rounded-md"><i class="fa-brands fa-youtube text-[10px]"></i> VDO</span>` : '';
                
                const filesCount = (Array.isArray(m.files) && m.files.length > 0) ? m.files.length : (m.file_url ? 1 : 0);
                let filesBadge = `<span class="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-md"><i class="fa-solid fa-paperclip text-[10px]"></i> ${filesCount} ไฟล์</span>`;

                return `
                    <tr class="hover:bg-purple-50/40 transition-colors">
                        <td class="py-3.5 px-4 text-center font-medium text-slate-500">${idx + 1}</td>
                        <td class="py-3.5 px-4">
                            <div class="font-semibold text-slate-800 flex items-center gap-2">
                                <i class="${getManualIconClass(m.file_type)} text-purple-600"></i>
                                <span>${escapeHTML(m.title)}</span>
                            </div>
                            <div class="flex flex-wrap items-center gap-1.5 mt-1.5">
                                ${machineBadge}
                                ${videoBadge}
                                ${filesBadge}
                            </div>
                        </td>
                        <td class="py-3.5 px-4 text-slate-600 text-xs leading-relaxed">${escapeHTML(m.description || '-')}</td>
                        <td class="py-3.5 px-4 text-center">
                            <div class="flex items-center justify-center gap-2">
                                <button onclick="viewManual('${escapeHTML(m.id)}')" class="inline-flex items-center gap-1.5 px-3 py-1.5 bg-purple-50 hover:bg-purple-100 text-purple-700 font-semibold rounded-lg text-xs transition border border-purple-200">
                                    <i class="fa-solid fa-eye text-xs"></i> ดูคู่มือ
                                </button>
                                <button onclick="downloadManual('${escapeHTML(m.id)}')" class="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-semibold rounded-lg text-xs transition border border-indigo-200">
                                    <i class="fa-solid fa-download text-xs"></i> ดาวน์โหลด
                                </button>
                            </div>
                        </td>
                        <td class="py-3.5 px-4 text-center">
                            <button onclick="editManual('${escapeHTML(m.id)}')" class="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-700 font-semibold rounded-lg text-xs transition border border-amber-200">
                                <i class="fa-solid fa-pen-to-square text-xs"></i> แก้ไขคู่มือ
                            </button>
                        </td>
                        <td class="py-3.5 px-4 text-center">
                            <button onclick="deleteManual('${escapeHTML(m.id)}')" class="inline-flex items-center gap-1.5 px-3 py-1.5 bg-red-50 hover:bg-red-100 text-red-600 font-semibold rounded-lg text-xs transition border border-red-200">
                                <i class="fa-solid fa-trash-can text-xs"></i> ลบ
                            </button>
                        </td>
                    </tr>
                `;
            }).join('');
        }

        function filterManageManualsTable() {
            const query = (document.getElementById('searchManageManualsInput')?.value || '').toLowerCase().trim();
            const manuals = getManualsData();
            if (!query) {
                renderManageManualsTable(manuals);
                return;
            }
            const machinesMap = new Map();
            if (db && Array.isArray(db.machines)) {
                db.machines.forEach(m => machinesMap.set(String(m.id).trim(), (m.name || '').toLowerCase()));
            }
            const filtered = manuals.filter(m => {
                const linkedIds = getManualMachineIds(m);
                const matchesMachine = linkedIds.some(mid =>
                    mid.toLowerCase().includes(query) ||
                    (machinesMap.get(mid) || '').includes(query)
                );
                return (m.title && m.title.toLowerCase().includes(query)) ||
                    (m.description && m.description.toLowerCase().includes(query)) ||
                    matchesMachine;
            });
            renderManageManualsTable(filtered);
        }

        function addManualFileRow(presetTitle = '', existingData = null) {
            const container = document.getElementById('manual_files_container');
            if (!container) return;

            const rowId = 'file_row_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7);
            const titleVal = presetTitle || (existingData && existingData.title) || '';
            const hasExisting = existingData && existingData.file_url;

            const div = document.createElement('div');
            div.id = rowId;
            div.className = 'manual-file-row bg-slate-50 border border-gray-200 hover:border-purple-300 rounded-2xl p-3.5 transition shadow-sm';
            if (hasExisting) {
                div.dataset.existingUrl = existingData.file_url;
                div.dataset.existingType = existingData.file_type || '';
                div.dataset.existingName = existingData.file_name || existingData.title || '';
            }

            div.innerHTML = `
                <div class="flex items-center justify-between gap-2 mb-2">
                    <div class="flex-1">
                        <input type="text" class="manual-file-title w-full text-xs sm:text-sm font-bold text-slate-800 bg-white border border-gray-200 focus:border-purple-500 rounded-xl px-3 py-1.5 focus:outline-none transition" value="${escapeHTML(titleVal)}" placeholder="หัวข้อไฟล์ เช่น คู่มือซ่อมบำรุง / Service manual">
                    </div>
                    <button type="button" onclick="removeManualFileRow('${rowId}')" class="text-gray-400 hover:text-red-500 p-1.5 rounded-lg hover:bg-red-50 transition flex-shrink-0" title="ลบหัวข้อนี้">
                        <i class="fa-solid fa-trash-can text-sm"></i>
                    </button>
                </div>
                <div class="flex flex-col sm:flex-row sm:items-center gap-2">
                    <div class="flex-1">
                        <input type="file" accept="image/*,.pdf,application/pdf" class="manual-file-input w-full text-xs text-slate-500 file:mr-3 file:py-1.5 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-purple-100 file:text-purple-700 hover:file:bg-purple-200 transition cursor-pointer border border-gray-200 rounded-xl bg-white">
                    </div>
                    ${hasExisting ? `
                    <div class="existing-file-badge flex items-center gap-1.5 px-2.5 py-1 bg-purple-100/70 border border-purple-200 rounded-xl text-[11px] text-purple-800 flex-shrink-0">
                        <i class="fa-solid fa-paperclip text-purple-600"></i>
                        <span class="truncate max-w-[140px] font-medium" title="${escapeHTML(existingData.file_name || existingData.title || 'ไฟล์เดิม')}">${escapeHTML(existingData.file_name || existingData.title || 'ไฟล์เดิม')}</span>
                        <button type="button" onclick="clearExistingFileFromRow('${rowId}')" class="text-purple-600 hover:text-red-600 ml-1" title="ลบไฟล์เดิม"><i class="fa-solid fa-times"></i></button>
                    </div>
                    ` : ''}
                </div>
            `;

            container.appendChild(div);
        }

        function removeManualFileRow(rowId) {
            const el = document.getElementById(rowId);
            if (el) el.remove();
        }

        function clearExistingFileFromRow(rowId) {
            const el = document.getElementById(rowId);
            if (el) {
                delete el.dataset.existingUrl;
                delete el.dataset.existingType;
                delete el.dataset.existingName;
                const badge = el.querySelector('.existing-file-badge');
                if (badge) badge.remove();
            }
        }

        let selectedManualMachineIds = new Set();

        function renderManualMachinesPickerUI() {
            const chipsContainer = document.getElementById('manual_machines_selected_chips');
            const checklistContainer = document.getElementById('manual_machines_checklist');
            const countBadge = document.getElementById('manual_machines_selected_count');
            const clearBtn = document.getElementById('btnClearManualMachines');
            const searchQuery = (document.getElementById('manual_machine_search_input')?.value || '').toLowerCase().trim();
            const machines = (db && Array.isArray(db.machines)) ? db.machines : [];

            const machinesMap = new Map();
            machines.forEach(m => machinesMap.set(String(m.id).trim(), m.name || m.id));

            // 1. อัปเดตตัวนับและปุ่มล้าง
            const selArr = Array.from(selectedManualMachineIds);
            if (countBadge) {
                countBadge.innerText = `เลือกแล้ว ${selArr.length} เครื่อง`;
                countBadge.classList.toggle('hidden', selArr.length === 0);
            }
            if (clearBtn) {
                clearBtn.classList.toggle('hidden', selArr.length === 0);
            }

            // 2. เรนเดอร์ชิปเครื่องจักรที่เลือกแล้ว
            if (chipsContainer) {
                chipsContainer.innerHTML = selArr.map(mid => {
                    const mName = machinesMap.get(mid) || mid;
                    return `
                        <span class="inline-flex items-center gap-1.5 text-xs font-semibold text-purple-700 bg-purple-100/80 border border-purple-200 px-2.5 py-1 rounded-lg">
                            <i class="fa-solid fa-industry text-[10px] text-purple-600"></i>
                            <span class="max-w-[200px] truncate">${escapeHTML(mName)}</span>
                            <button type="button" onclick="toggleManualMachineSelection('${escapeForJS(mid)}')" class="text-purple-500 hover:text-red-600 transition ml-0.5" title="นำออก">
                                <i class="fa-solid fa-xmark text-xs"></i>
                            </button>
                        </span>
                    `;
                }).join('');
            }

            // 3. เรนเดอร์รายการเครื่องจักรให้ติ๊กเลือก
            if (checklistContainer) {
                const filtered = machines.filter(m => {
                    if (!searchQuery) return true;
                    return String(m.id || '').toLowerCase().includes(searchQuery) ||
                        String(m.name || '').toLowerCase().includes(searchQuery);
                });

                if (filtered.length === 0) {
                    checklistContainer.innerHTML = `<div class="py-4 text-center text-xs text-gray-400">ไม่พบเครื่องจักรที่ค้นหา</div>`;
                    return;
                }

                checklistContainer.innerHTML = filtered.map(m => {
                    const mid = String(m.id).trim();
                    const checked = selectedManualMachineIds.has(mid);
                    return `
                        <label class="flex items-center gap-2.5 px-2.5 py-2 rounded-lg cursor-pointer transition text-xs border ${checked ? 'bg-purple-50 border-purple-300 text-purple-900 font-semibold' : 'bg-white border-transparent hover:bg-slate-100 text-slate-700'}">
                            <input type="checkbox" ${checked ? 'checked' : ''} onchange="toggleManualMachineSelection('${escapeForJS(mid)}')" class="rounded text-purple-600 focus:ring-purple-500 w-4 h-4 flex-shrink-0 cursor-pointer">
                            <span class="truncate flex-1"><span class="font-mono text-[11px] text-slate-400 mr-1">[${escapeHTML(m.id)}]</span>${escapeHTML(m.name)}</span>
                        </label>
                    `;
                }).join('');
            }
        }

        function toggleManualMachineSelection(machineId) {
            const mid = String(machineId || '').trim();
            if (!mid) return;
            if (selectedManualMachineIds.has(mid)) {
                selectedManualMachineIds.delete(mid);
            } else {
                selectedManualMachineIds.add(mid);
            }
            renderManualMachinesPickerUI();
        }

        function clearManualMachineSelections() {
            selectedManualMachineIds.clear();
            renderManualMachinesPickerUI();
        }

        function filterManualMachinesPicker() {
            renderManualMachinesPickerUI();
        }

        function openUploadManualModal(manualId = null, preselectedMachineId = null) {
            const modal = document.getElementById('uploadManualModal');
            const titleEl = document.getElementById('uploadManualModalTitle');
            const form = document.getElementById('formManual');
            const filesContainer = document.getElementById('manual_files_container');
            const searchInput = document.getElementById('manual_machine_search_input');
            if (!modal || !form) return;

            form.reset();
            document.getElementById('manual_id_input').value = '';
            if (filesContainer) filesContainer.innerHTML = '';
            if (searchInput) searchInput.value = '';
            selectedManualMachineIds = new Set();

            if (manualId) {
                const manual = getManualsData().find(m => String(m.id) === String(manualId));
                if (manual) {
                    titleEl.innerHTML = `<i class="fa-solid fa-pen-to-square text-purple-600 mr-2"></i>แก้ไขคู่มือ`;
                    document.getElementById('manual_id_input').value = manual.id;
                    document.getElementById('manual_title_input').value = manual.title || '';
                    document.getElementById('manual_desc_input').value = manual.description || '';
                    document.getElementById('manual_video_url_input').value = manual.video_url || '';
                    
                    getManualMachineIds(manual).forEach(mid => selectedManualMachineIds.add(mid));

                    // Load files
                    if (Array.isArray(manual.files) && manual.files.length > 0) {
                        manual.files.forEach(f => {
                            addManualFileRow(f.title, f);
                        });
                    } else if (manual.file_url) {
                        addManualFileRow(manual.title || 'เอกสารคู่มือ', {
                            title: manual.title || 'เอกสารคู่มือ',
                            file_url: manual.file_url,
                            file_type: manual.file_type,
                            file_name: manual.title || 'ไฟล์เอกสาร'
                        });
                    } else {
                        DEFAULT_MANUAL_TOPICS.forEach(topic => addManualFileRow(topic));
                    }
                }
            } else {
                titleEl.innerHTML = `<i class="fa-solid fa-cloud-arrow-up text-purple-600 mr-2"></i>อัพโหลดคู่มือ`;
                if (preselectedMachineId) {
                    selectedManualMachineIds.add(String(preselectedMachineId).trim());
                }
                // Preload standard default topics from mockup
                DEFAULT_MANUAL_TOPICS.forEach(topic => addManualFileRow(topic));
            }

            renderManualMachinesPickerUI();
            modal.classList.remove('hidden');
            document.body.style.overflow = 'hidden';
        }

        function closeUploadManualModal() {
            const modal = document.getElementById('uploadManualModal');
            if (modal) modal.classList.add('hidden');
            document.body.style.overflow = '';
        }

        function editManual(id) {
            openUploadManualModal(id);
        }

        async function submitManualForm(e) {
            e.preventDefault();
            const manualId = document.getElementById('manual_id_input').value;
            const title = document.getElementById('manual_title_input').value.trim();
            const description = document.getElementById('manual_desc_input').value.trim();
            const machineIds = Array.from(selectedManualMachineIds);
            const machineId = machineIds[0] || '';
            const videoUrl = document.getElementById('manual_video_url_input')?.value.trim() || '';

            if (!title) {
                showToast("กรุณากรอกชื่อกลุ่มคู่มือ", "warning");
                return;
            }

            const rowElements = document.querySelectorAll('#manual_files_container .manual-file-row');
            const processedFiles = [];

            // ตรวจสอบขนาดไฟล์ก่อนอ่าน (รองรับสูงสุด 25MB ต่อไฟล์ / รวมไม่เกิน 35MB)
            let totalBytes = 0;
            for (const row of rowElements) {
                const fileInput = row.querySelector('.manual-file-input');
                if (fileInput && fileInput.files && fileInput.files[0]) {
                    const f = fileInput.files[0];
                    if (f.size > 25 * 1024 * 1024) {
                        showToast(`ไฟล์ "${f.name}" มีขนาดใหญ่เกิน 25 MB (${(f.size / (1024 * 1024)).toFixed(1)} MB) กรุณาลดขนาดไฟล์ก่อนอัพโหลด`, "error");
                        return;
                    }
                    totalBytes += f.size;
                }
            }
            if (totalBytes > 35 * 1024 * 1024) {
                showToast(`ขนาดไฟล์รวมใหญ่เกิน 35 MB (${(totalBytes / (1024 * 1024)).toFixed(1)} MB) กรุณาแบ่งอัพโหลดทีละไฟล์`, "error");
                return;
            }

            showLoading(manualId ? 'กำลังบันทึกการแก้ไขคู่มือ...' : 'กำลังอัพโหลดคู่มือ...');

            try {
                for (const row of rowElements) {
                    const titleInput = row.querySelector('.manual-file-title');
                    const fileInput = row.querySelector('.manual-file-input');
                    const rowTitle = (titleInput ? titleInput.value.trim() : '') || 'เอกสารคู่มือ';

                    let fileUrl = row.dataset.existingUrl || '';
                    let fileType = row.dataset.existingType || '';
                    let fileName = row.dataset.existingName || rowTitle;

                    if (fileInput && fileInput.files && fileInput.files[0]) {
                        const file = fileInput.files[0];
                        fileType = file.type || (file.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/png');
                        fileName = file.name;
                        fileUrl = await new Promise((resolve, reject) => {
                            const reader = new FileReader();
                            reader.onload = () => resolve(reader.result);
                            reader.onerror = err => reject(err);
                            reader.readAsDataURL(file);
                        });
                    }

                    if (fileUrl) {
                        processedFiles.push({
                            title: rowTitle,
                            file_url: fileUrl,
                            file_type: fileType,
                            file_name: fileName
                        });
                    }
                }

                if (processedFiles.length === 0 && !videoUrl) {
                    hideLoading();
                    showToast("กรุณาเลือกไฟล์คู่มืออย่างน้อย 1 ไฟล์ หรือระบุลิงก์วิดีโอ", "warning");
                    return;
                }

                let targetId = manualId || ('MAN-' + String(Date.now()).slice(-6));
                // หลีกเลี่ยงการส่ง Base64 ซ้ำซ้อนใน file_url (ส่งเฉพาะใน files เพื่อลดขนาดลง 50% และป้องกันการอัพโหลดซ้ำ 2 รอบ)
                const firstFileUrl = processedFiles.length > 0 ? processedFiles[0].file_url : '';
                const payload = {
                    id: targetId,
                    title: title,
                    description: description,
                    machine_ids: machineIds,
                    machine_id: machineId,
                    video_url: videoUrl,
                    files: processedFiles,
                    file_url: (firstFileUrl && !String(firstFileUrl).startsWith('data:')) ? firstFileUrl : '',
                    file_type: processedFiles.length > 0 ? processedFiles[0].file_type : 'application/pdf'
                };

                // Call Apps Script / Firebase handler
                let resData;
                if (typeof callAppsScript === 'function') {
                    resData = await callAppsScript(manualId ? 'editManual' : 'addManual', payload);
                } else {
                    const resp = await fetch(API_URL, {
                        method: 'POST',
                        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                        body: JSON.stringify({ action: manualId ? 'editManual' : 'addManual', payload: payload })
                    });
                    resData = await resp.json();
                }

                if (resData && resData.status === 'error') {
                    throw new Error(resData.message || 'ไม่สามารถบันทึกคู่มือได้');
                }

                hideLoading();
                closeUploadManualModal();
                showToast(manualId ? "แก้ไขคู่มือเรียบร้อยแล้ว" : "อัพโหลดคู่มือสำเร็จ", "success");
                renderManageManualsTable();
                renderPublicManualsTable();
            } catch (err) {
                hideLoading();
                console.error(err);
                showToast("เกิดข้อผิดพลาด: " + (err.message || err), "error");
            }
        }

        function deleteManual(id) {
            const manual = getManualsData().find(m => String(m.id) === String(id));
            if (!manual) return;

            confirmAction(`คุณต้องการลบคู่มือ "${manual.title}" ใช่หรือไม่?`, async () => {
                showLoading('กำลังลบคู่มือ...');
                try {
                    if (typeof callAppsScript === 'function') {
                        await callAppsScript('deleteManual', { id: id });
                    } else {
                        await fetch(API_URL, {
                            method: 'POST',
                            body: JSON.stringify({ action: 'deleteManual', payload: { id: id } })
                        });
                    }
                    hideLoading();
                    showToast('ลบคู่มือเรียบร้อยแล้ว', 'success');
                    renderManageManualsTable();
                    renderPublicManualsTable();
                } catch (e) {
                    hideLoading();
                    showToast('เกิดข้อผิดพลาดในการลบคู่มือ: ' + (e.message || ''), 'error');
                }
            }, { title: 'ยืนยันการลบคู่มือ?', loadingText: 'กำลังลบคู่มือ...' });
        }

        function downloadManual(id, fileIndex = 0) {
            const manual = getManualsData().find(m => String(m.id) === String(id));
            if (!manual) {
                showToast("ไม่พบข้อมูลคู่มือ", "error");
                return;
            }

            let targetFile = null;
            if (manual.files && manual.files.length > 0) {
                targetFile = manual.files[fileIndex] || manual.files[0];
            } else if (manual.file_url) {
                targetFile = {
                    title: manual.title,
                    file_url: manual.file_url,
                    file_type: manual.file_type
                };
            }

            if (!targetFile || !targetFile.file_url) {
                if (manual.video_url) {
                    window.open(manual.video_url, '_blank');
                    return;
                }
                showToast("ไม่พบไฟล์สำหรับดาวน์โหลด", "warning");
                return;
            }

            const fileUrl = targetFile.file_url;
            const fileType = (targetFile.file_type || '').toLowerCase();
            const fileName = (targetFile.title || manual.title || 'manual').replace(/[\\/:*?"<>|]/g, '_');

            if (fileUrl.startsWith('data:')) {
                const a = document.createElement('a');
                a.href = fileUrl;
                const ext = fileType.includes('pdf') ? '.pdf' : '.png';
                a.download = fileName.endsWith(ext) ? fileName : (fileName + ext);
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                showToast(`เริ่มการดาวน์โหลด ${fileName}`, "success");
            } else {
                window.open(fileUrl, '_blank');
            }
        }

        let currentPreviewManual = null;
        let currentPreviewActiveItem = null;

        function viewManual(id, target = null) {
            const manual = getManualsData().find(m => String(m.id) === String(id));
            if (!manual) {
                showToast("ไม่พบข้อมูลคู่มือ", "error");
                return;
            }

            currentPreviewManual = manual;
            const modal = document.getElementById('previewManualModal');
            const titleEl = document.getElementById('previewManualTitle');
            const subtitleEl = document.getElementById('previewManualSubtitle');
            const tabsContainer = document.getElementById('previewManualTabs');

            if (!modal) return;

            let linkedMachineName = '';
            const linkedIds = getManualMachineIds(manual);
            if (linkedIds.length > 0) {
                const linkedNames = linkedIds.map(mid => {
                    const mObj = (db && Array.isArray(db.machines)) ? db.machines.find(x => String(x.id).trim() === mid) : null;
                    return mObj ? mObj.name : mid;
                });
                linkedMachineName = linkedNames.length <= 2
                    ? ` [เครื่อง: ${linkedNames.join(', ')}]`
                    : ` [ใช้ร่วมกับ ${linkedNames.length} เครื่อง]`;
            }

            titleEl.innerText = (manual.title || 'คู่มือการใช้งาน') + linkedMachineName;
            subtitleEl.innerText = manual.description || 'เอกสารคู่มือและวิดีโอการใช้งาน';

            // Build items list
            const items = [];
            if (manual.video_url && String(manual.video_url).trim()) {
                items.push({
                    type: 'video',
                    title: 'คลิป VDO แนะนำ',
                    url: String(manual.video_url).trim(),
                    icon: 'fa-brands fa-youtube text-red-500'
                });
            }

            const files = (Array.isArray(manual.files) && manual.files.length > 0) ? manual.files : (manual.file_url ? [{ title: manual.title || 'เอกสารคู่มือ', file_url: manual.file_url, file_type: manual.file_type }] : []);

            files.forEach((f, idx) => {
                items.push({
                    type: 'file',
                    fileIndex: idx,
                    title: f.title || (`เอกสาร ${idx + 1}`),
                    url: f.file_url,
                    fileType: f.file_type,
                    fileName: f.file_name || f.title || 'manual',
                    icon: getManualIconClass(f.file_type) + ' text-purple-600'
                });
            });

            // Fallback if no files and no video
            if (items.length === 0) {
                items.push({
                    type: 'empty',
                    title: 'ไม่มีเอกสารแนบ',
                    url: '',
                    fileType: '',
                    icon: 'fa-solid fa-file-circle-question text-gray-400'
                });
            }

            // Render tabs
            if (tabsContainer) {
                if (items.length <= 1) {
                    tabsContainer.classList.add('hidden');
                } else {
                    tabsContainer.classList.remove('hidden');
                    tabsContainer.innerHTML = items.map((it, idx) => `
                        <button type="button" onclick="selectPreviewManualItem(${idx})" id="previewTab_${idx}" class="preview-manual-tab px-3.5 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 whitespace-nowrap bg-white text-slate-600 border border-slate-200 hover:bg-purple-50 hover:text-purple-700">
                            <i class="${it.icon}"></i>
                            <span>${escapeHTML(it.title)}</span>
                        </button>
                    `).join('');
                }
            }

            // Determine initial active item
            let activeIndex = 0;
            if (target === 'video') {
                const vIdx = items.findIndex(x => x.type === 'video');
                if (vIdx !== -1) activeIndex = vIdx;
            } else if (typeof target === 'number') {
                const fIdx = items.findIndex(x => x.type === 'file' && x.fileIndex === target);
                if (fIdx !== -1) activeIndex = fIdx;
                else if (items[target]) activeIndex = target;
            }

            window._currentPreviewItems = items;
            selectPreviewManualItem(activeIndex);

            modal.classList.remove('hidden');
            document.body.style.overflow = 'hidden';
        }

        function selectPreviewManualItem(index) {
            const items = window._currentPreviewItems || [];
            const item = items[index];
            if (!item) return;

            currentPreviewActiveItem = item;
            const container = document.getElementById('previewManualContainer');
            const downloadBtn = document.getElementById('btnDownloadFromPreview');
            const iconEl = document.getElementById('previewManualIcon');

            // Update tab styles
            document.querySelectorAll('.preview-manual-tab').forEach((tab, idx) => {
                if (idx === index) {
                    tab.className = "preview-manual-tab px-3.5 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 whitespace-nowrap bg-purple-600 text-white shadow-md shadow-purple-600/30";
                } else {
                    tab.className = "preview-manual-tab px-3.5 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 whitespace-nowrap bg-white text-slate-600 border border-slate-200 hover:bg-purple-50 hover:text-purple-700";
                }
            });

            if (!container) return;
            container.innerHTML = '';

            if (item.type === 'video') {
                if (iconEl) iconEl.className = 'fa-brands fa-youtube text-red-500 text-lg';
                if (downloadBtn) {
                    downloadBtn.innerHTML = '<i class="fa-brands fa-youtube"></i> เปิดวิดีโอ';
                    downloadBtn.onclick = () => window.open(item.url, '_blank');
                }

                const embedUrl = getYouTubeEmbedUrl(item.url);
                if (embedUrl.includes('youtube.com/embed/')) {
                    container.innerHTML = `
                        <div class="w-full h-full max-w-4xl max-h-full flex flex-col p-2">
                            <div class="flex items-center justify-between mb-2 px-1">
                                <span class="text-xs text-slate-500 font-semibold flex items-center gap-1.5">
                                    <i class="fa-brands fa-youtube text-red-600 text-sm"></i> YouTube Video Player
                                </span>
                                <a href="${escapeHTML(item.url)}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1.5 px-3 py-1 bg-red-600 hover:bg-red-700 text-white font-bold text-xs rounded-lg transition shadow-sm hover:shadow">
                                    <i class="fa-solid fa-arrow-up-right-from-square"></i> เปิดดูบน YouTube
                                </a>
                            </div>
                            <div class="flex-1 w-full relative min-h-[360px] sm:min-h-[480px]">
                                <iframe src="${escapeHTML(embedUrl)}" 
                                    class="w-full h-full rounded-2xl shadow-xl border border-slate-200" 
                                    frameborder="0" 
                                    referrerpolicy="strict-origin-when-cross-origin" 
                                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" 
                                    allowfullscreen></iframe>
                            </div>
                            <p class="text-[11px] text-slate-400 mt-2 text-center">
                                <i class="fa-solid fa-circle-info mr-1"></i> สามารถกดขยายเต็มจอ หรือกดปุ่ม <strong>[เปิดดูบน YouTube]</strong> เพื่อรับชมผ่านแอป/เว็บ YouTube ได้โดยตรง
                            </p>
                        </div>
                    `;
                } else {
                    container.innerHTML = `
                        <div class="text-center p-8 bg-white rounded-2xl shadow-sm border border-gray-100 max-w-md my-auto">
                            <i class="fa-solid fa-circle-play text-5xl text-red-500 mb-4 block"></i>
                            <h4 class="text-lg font-bold text-slate-800 mb-2">ลิงก์วิดีโอคู่มือ</h4>
                            <p class="text-xs text-slate-500 mb-4 truncate">${escapeHTML(item.url)}</p>
                            <a href="${escapeHTML(item.url)}" target="_blank" class="inline-flex items-center gap-2 px-5 py-2.5 bg-red-600 hover:bg-red-700 text-white font-bold rounded-xl text-xs transition shadow-md shadow-red-600/20">
                                <i class="fa-solid fa-arrow-up-right-from-square"></i> เปิดดูคลิปวิดีโอ
                            </a>
                        </div>
                    `;
                }
                return;
            }

            if (item.type === 'empty') {
                if (iconEl) iconEl.className = 'fa-solid fa-file-lines text-lg';
                if (downloadBtn) downloadBtn.onclick = () => showToast("ไม่มีไฟล์สำหรับดาวน์โหลด", "warning");
                container.innerHTML = `
                    <div class="text-center p-8 bg-white rounded-2xl shadow-sm border border-gray-100 max-w-md my-auto">
                        <i class="fa-solid fa-file-lines text-5xl text-purple-300 mb-4 block"></i>
                        <h4 class="text-lg font-bold text-slate-800 mb-2">${escapeHTML(currentPreviewManual ? currentPreviewManual.title : 'คู่มือ')}</h4>
                        <p class="text-xs text-slate-500 leading-relaxed mb-4">${escapeHTML((currentPreviewManual && currentPreviewManual.description) || 'ยังไม่มีรายละเอียดเพิ่มเติม')}</p>
                        <div class="p-3 bg-amber-50 rounded-xl text-amber-700 text-xs font-medium border border-amber-200">
                            <i class="fa-solid fa-triangle-exclamation mr-1"></i> ยังไม่ได้แนบไฟล์เอกสารในระบบ
                        </div>
                    </div>
                `;
                return;
            }

            // File type
            if (iconEl) iconEl.className = item.icon + ' text-lg';
            if (downloadBtn) {
                downloadBtn.innerHTML = '<i class="fa-solid fa-download"></i> ดาวน์โหลด';
                downloadBtn.onclick = () => downloadActiveManualFile();
            }

            const fileUrl = item.url || '';
            const fileType = (item.fileType || '').toLowerCase();

            if (!fileUrl) {
                container.innerHTML = `
                    <div class="text-center p-8 bg-white rounded-2xl shadow-sm border border-gray-100 max-w-md my-auto">
                        <i class="fa-solid fa-file-circle-question text-5xl text-purple-300 mb-4 block"></i>
                        <h4 class="text-lg font-bold text-slate-800 mb-2">${escapeHTML(item.title)}</h4>
                        <p class="text-xs text-slate-500 leading-relaxed mb-4">ยังไม่ได้แนบไฟล์เอกสารสำหรับหัวข้อนี้</p>
                    </div>
                `;
                return;
            }

            let displayUrl = fileUrl;
            if (fileUrl.includes('drive.google.com/uc?export=download&id=')) {
                const fileId = fileUrl.split('id=')[1];
                displayUrl = `https://drive.google.com/file/d/${fileId}/preview`;
            }

            if (fileType.includes('image') || fileUrl.startsWith('data:image/')) {
                const imgSrc = (typeof formatImageUrl === 'function' && fileUrl.includes('drive.google.com'))
                    ? formatImageUrl(fileUrl, 1600)
                    : fileUrl;
                container.innerHTML = `<img src="${escapeHTML(imgSrc)}" alt="${escapeHTML(item.title)}" class="max-h-full max-w-full object-contain rounded-2xl shadow-lg border border-slate-200 bg-white">`;
            } else {
                container.innerHTML = `<iframe src="${escapeHTML(displayUrl)}" class="w-full h-full rounded-2xl border border-slate-200 bg-white shadow-inner" style="min-height: 520px;" frameborder="0" allow="autoplay"></iframe>`;
            }
        }

        function closePreviewManualModal() {
            const modal = document.getElementById('previewManualModal');
            if (modal) modal.classList.add('hidden');
            document.body.style.overflow = '';
        }

        function openManualNewTab() {
            if (!currentPreviewActiveItem || !currentPreviewActiveItem.url) {
                showToast("ไม่พบไฟล์หรือลิงก์สำหรับเปิดในหน้าใหม่", "warning");
                return;
            }
            let url = currentPreviewActiveItem.url;
            if (url.includes('drive.google.com/uc?export=download&id=')) {
                const fileId = url.split('id=')[1];
                url = `https://drive.google.com/file/d/${fileId}/view`;
            }
            window.open(url, '_blank');
        }

        function downloadActiveManualFile() {
            if (!currentPreviewActiveItem) return;
            if (currentPreviewActiveItem.type === 'video') {
                window.open(currentPreviewActiveItem.url, '_blank');
                return;
            }
            const fileUrl = currentPreviewActiveItem.url;
            if (!fileUrl) {
                showToast("ไม่พบไฟล์สำหรับดาวน์โหลด", "warning");
                return;
            }
            const fileType = (currentPreviewActiveItem.fileType || '').toLowerCase();
            const fileName = (currentPreviewActiveItem.fileName || currentPreviewActiveItem.title || 'manual').replace(/[\\/:*?"<>|]/g, '_');

            if (fileUrl.startsWith('data:')) {
                const a = document.createElement('a');
                a.href = fileUrl;
                const ext = fileType.includes('pdf') ? '.pdf' : '.png';
                a.download = fileName.endsWith(ext) ? fileName : (fileName + ext);
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                showToast(`เริ่มการดาวน์โหลด ${fileName}`, "success");
            } else {
                window.open(fileUrl, '_blank');
            }
        }