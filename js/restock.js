/**
 * ====================================================================
 * Spare Parts QCM - Inventory & Report Module (js/restock.js)
 * ====================================================================
 * Stock replenishment, FIFO lot management, bulk inventory adjustment,
 * restock history, and analytics report with Excel export.
 */

                         // ===== RESTOCK PRODUCT LOGIC =====
        function initRestockView() {
            document.getElementById('searchRestockProduct').value = '';
            renderRestockTable();
        }

        // ===== Restock Pagination & Bulk Adjustment State =====
        let isBulkAdjusting = false;
        let bulkStockChanges = {};
        let restockCurrentPage = 1;

        function onRestockSearchChange() {
            restockCurrentPage = 1;
            renderRestockTable();
        }

        function changeRestockPage(page) {
            restockCurrentPage = page;
            renderRestockTable();
            const viewSection = document.getElementById('view-restock');
            if (viewSection) {
                viewSection.scrollTop = 0;
            }
        }

        function toggleBulkAdjustMode() {
            isBulkAdjusting = true;
            bulkStockChanges = {};
            const btnBulk = document.getElementById('btnBulkAdjustStock');
            const bulkActions = document.getElementById('bulkAdjustActions');
            const bulkBanner = document.getElementById('bulkAdjustBanner');
            if (btnBulk) btnBulk.classList.add('hidden');
            if (bulkActions) bulkActions.classList.remove('hidden');
            if (bulkBanner) bulkBanner.classList.remove('hidden');
            updateBulkChangeCountBadge();
            renderRestockTable();
        }

        function cancelBulkAdjustMode() {
            isBulkAdjusting = false;
            bulkStockChanges = {};
            const btnBulk = document.getElementById('btnBulkAdjustStock');
            const bulkActions = document.getElementById('bulkAdjustActions');
            const bulkBanner = document.getElementById('bulkAdjustBanner');
            if (btnBulk) btnBulk.classList.remove('hidden');
            if (bulkActions) bulkActions.classList.add('hidden');
            if (bulkBanner) bulkBanner.classList.add('hidden');
            renderRestockTable();
        }

        function onBulkStockInputChange(pId, val) {
            const p = db.products.find(x => x.id == pId);
            if (!p) return;
            const numVal = parseFloat(val);
            const currentStock = parseFloat(p.stock_qty) || 0;
            
            if (!isNaN(numVal) && numVal >= 0 && numVal !== currentStock) {
                bulkStockChanges[pId] = numVal;
            } else {
                delete bulkStockChanges[pId];
            }
            updateBulkChangeCountBadge();
        }

        function updateBulkChangeCountBadge() {
            const badge = document.getElementById('bulkChangeCountBadge');
            if (badge) {
                const count = Object.keys(bulkStockChanges).length;
                badge.innerText = `แก้ไขแล้ว ${count} รายการ`;
                if (count > 0) {
                    badge.className = "px-3 py-1 bg-emerald-600 text-white rounded-lg font-bold text-xs flex-shrink-0 ml-2 shadow-sm animate-pulse";
                } else {
                    badge.className = "px-3 py-1 bg-amber-200 text-amber-900 rounded-lg font-bold text-xs flex-shrink-0 ml-2";
                }
            }
        }

        async function saveBulkAdjustStock() {
            const changedProductIds = Object.keys(bulkStockChanges);
            if (changedProductIds.length === 0) {
                showToast('ไม่มีการเปลี่ยนแปลงจำนวนสต็อก', 'info');
                cancelBulkAdjustMode();
                return;
            }

            const itemsToUpdate = [];
            changedProductIds.forEach(pId => {
                const p = db.products.find(x => x.id == pId);
                if (p) {
                    const newQty = parseFloat(bulkStockChanges[pId]);
                    const currentQty = parseFloat(p.stock_qty) || 0;
                    if (!isNaN(newQty) && newQty >= 0 && newQty !== currentQty) {
                        itemsToUpdate.push({
                            product: p,
                            newQty: newQty,
                            currentQty: currentQty,
                            diff: newQty - currentQty
                        });
                    }
                }
            });

            if (itemsToUpdate.length === 0) {
                showToast('ไม่มีการเปลี่ยนแปลงจำนวนสต็อกที่ถูกต้อง', 'info');
                cancelBulkAdjustMode();
                return;
            }

            const confirmMsg = `ต้องการบันทึกการปรับยอดสต็อกอะไหล่จำนวน ${itemsToUpdate.length} รายการ ใช่หรือไม่?`;
            if (!confirm(confirmMsg)) return;

            const operator = (isLoggedIn && currentUser && currentUser.fullName) ? currentUser.fullName : 'สโตร์';

            showLoading(`กำลังบันทึกการปรับยอดสต็อก (0/${itemsToUpdate.length})...`);

            let successCount = 0;
            let failCount = 0;

            for (let i = 0; i < itemsToUpdate.length; i++) {
                const item = itemsToUpdate[i];
                showLoading(`กำลังบันทึกการปรับยอดสต็อก (${i + 1}/${itemsToUpdate.length})...`);

                const payload = {
                    id: item.product.id,
                    qty: item.diff,
                    requester: operator,
                    department: "สโตร์ (ปรับสต็อกหลายรายการ)",
                    note: `ปรับยอดสต็อกอะไหล่หลายรายการ (จาก ${item.currentQty} เป็น ${item.newQty})`
                };

                try {
                    let res = await fetch(API_URL, {
                        method: 'POST',
                        body: JSON.stringify({ action: 'restockProduct', payload: payload })
                    });
                    let result = await res.json();
                    if (result.status === 'success') {
                        successCount++;
                    } else {
                        failCount++;
                    }
                } catch (err) {
                    console.error(err);
                    failCount++;
                }
            }

            hideLoading();

            if (successCount > 0) {
                showToast(`บันทึกการปรับปรุงสต็อกสำเร็จ ${successCount} รายการ ${failCount > 0 ? `(ล้มเหลว ${failCount} รายการ)` : ''}`, failCount > 0 ? 'warning' : 'success');
                await fetchData(true);
            } else {
                showToast('เกิดข้อผิดพลาด ไม่สามารถปรับปรุงสต็อกได้', 'error');
            }

            isBulkAdjusting = false;
            bulkStockChanges = {};
            const btnBulk = document.getElementById('btnBulkAdjustStock');
            const bulkActions = document.getElementById('bulkAdjustActions');
            const bulkBanner = document.getElementById('bulkAdjustBanner');
            if (btnBulk) btnBulk.classList.remove('hidden');
            if (bulkActions) bulkActions.classList.add('hidden');
            if (bulkBanner) bulkBanner.classList.add('hidden');
            renderRestockTable();
        }

        function renderRestockPagination(totalItems, currentPage, totalPages) {
            const infoEl = document.getElementById('restockPaginationInfo');
            const controlsEl = document.getElementById('restockPaginationControls');
            if (!infoEl || !controlsEl) return;

            if (totalItems === 0) {
                infoEl.innerText = "ไม่พบรายการอะไหล่";
                controlsEl.innerHTML = '';
                return;
            }

            const pageSize = 20;
            const startItem = (currentPage - 1) * pageSize + 1;
            const endItem = Math.min(currentPage * pageSize, totalItems);
            infoEl.innerHTML = `แสดง <span class="font-bold text-slate-800">${startItem} - ${endItem}</span> จากทั้งหมด <span class="font-bold text-slate-800">${totalItems}</span> รายการ (หน้า <span class="font-bold text-blue-600">${currentPage}</span> / ${totalPages})`;

            let buttonsHtml = '';

            // First page <<
            buttonsHtml += `
                <button onclick="changeRestockPage(1)" ${currentPage === 1 ? 'disabled class="px-3 py-1.5 bg-gray-100 text-gray-400 rounded-xl text-xs font-semibold cursor-not-allowed border border-gray-200"' : 'class="px-3 py-1.5 bg-white hover:bg-blue-50 border border-gray-200 text-slate-700 rounded-xl text-xs font-semibold transition active:scale-95 shadow-sm"'} title="หน้าแรก">
                    <i class="fa-solid fa-angles-left"></i>
                </button>
            `;

            // Prev page <
            buttonsHtml += `
                <button onclick="changeRestockPage(${currentPage - 1})" ${currentPage === 1 ? 'disabled class="px-3 py-1.5 bg-gray-100 text-gray-400 rounded-xl text-xs font-semibold cursor-not-allowed border border-gray-200"' : 'class="px-3 py-1.5 bg-white hover:bg-blue-50 border border-gray-200 text-slate-700 rounded-xl text-xs font-semibold transition active:scale-95 shadow-sm"'} title="หน้าก่อนหน้า">
                    <i class="fa-solid fa-angle-left mr-1"></i> ก่อนหน้า
                </button>
            `;

            // Page numbers
            let startPage = Math.max(1, currentPage - 2);
            let endPage = Math.min(totalPages, currentPage + 2);

            if (startPage > 1) {
                buttonsHtml += `<button onclick="changeRestockPage(1)" class="px-3 py-1.5 bg-white hover:bg-blue-50 border border-gray-200 text-slate-700 rounded-xl text-xs font-semibold transition shadow-sm">1</button>`;
                if (startPage > 2) {
                    buttonsHtml += `<span class="px-1 text-gray-400 text-xs font-bold">...</span>`;
                }
            }

            for (let p = startPage; p <= endPage; p++) {
                if (p === currentPage) {
                    buttonsHtml += `<button class="px-3.5 py-1.5 bg-blue-600 text-white rounded-xl text-xs font-extrabold shadow-md shadow-blue-500/20 cursor-default">${p}</button>`;
                } else {
                    buttonsHtml += `<button onclick="changeRestockPage(${p})" class="px-3.5 py-1.5 bg-white hover:bg-blue-50 border border-gray-200 text-slate-700 rounded-xl text-xs font-semibold transition active:scale-95 shadow-sm">${p}</button>`;
                }
            }

            if (endPage < totalPages) {
                if (endPage < totalPages - 1) {
                    buttonsHtml += `<span class="px-1 text-gray-400 text-xs font-bold">...</span>`;
                }
                buttonsHtml += `<button onclick="changeRestockPage(${totalPages})" class="px-3 py-1.5 bg-white hover:bg-blue-50 border border-gray-200 text-slate-700 rounded-xl text-xs font-semibold transition shadow-sm">${totalPages}</button>`;
            }

            // Next page >
            buttonsHtml += `
                <button onclick="changeRestockPage(${currentPage + 1})" ${currentPage === totalPages ? 'disabled class="px-3 py-1.5 bg-gray-100 text-gray-400 rounded-xl text-xs font-semibold cursor-not-allowed border border-gray-200"' : 'class="px-3 py-1.5 bg-white hover:bg-blue-50 border border-gray-200 text-slate-700 rounded-xl text-xs font-semibold transition active:scale-95 shadow-sm"'} title="หน้าถัดไป">
                    ถัดไป <i class="fa-solid fa-angle-right ml-1"></i>
                </button>
            `;

            // Last page >>
            buttonsHtml += `
                <button onclick="changeRestockPage(${totalPages})" ${currentPage === totalPages ? 'disabled class="px-3 py-1.5 bg-gray-100 text-gray-400 rounded-xl text-xs font-semibold cursor-not-allowed border border-gray-200"' : 'class="px-3 py-1.5 bg-white hover:bg-blue-50 border border-gray-200 text-slate-700 rounded-xl text-xs font-semibold transition active:scale-95 shadow-sm"'} title="หน้าสุดท้าย">
                    <i class="fa-solid fa-angles-right"></i>
                </button>
            `;

            controlsEl.innerHTML = buttonsHtml;
        }

        function renderRestockTable() {
            const tbody = document.getElementById('restockTableBody');
            if (!tbody) return;
            const searchKeywordString = document.getElementById('searchRestockProduct')?.value.toLowerCase() || '';
            const searchKeywords = searchKeywordString.split(/\s+/).filter(k => k.length > 0);
            tbody.innerHTML = '';

            let filteredProducts = db.products;
            if (searchKeywords.length > 0) {
                filteredProducts = filteredProducts.filter(p => {
                    const textToSearch = `${p.id} ${p.name} ${p.category || ''}`.toLowerCase();
                    return searchKeywords.every(kw => textToSearch.includes(kw));
                });
            }

            const totalItems = filteredProducts.length;
            const pageSize = 20;
            const totalPages = Math.ceil(totalItems / pageSize) || 1;

            if (restockCurrentPage > totalPages) restockCurrentPage = totalPages;
            if (restockCurrentPage < 1) restockCurrentPage = 1;

            renderRestockPagination(totalItems, restockCurrentPage, totalPages);

            if (totalItems === 0) { 
                tbody.innerHTML = `<tr><td colspan="8" class="p-8 text-center text-gray-500 font-medium">ไม่พบรายการอะไหล่ที่ค้นหา</td></tr>`; 
                return; 
            }

            const startIndex = (restockCurrentPage - 1) * pageSize;
            const pagedProducts = filteredProducts.slice(startIndex, startIndex + pageSize);

            pagedProducts.forEach((p, index) => {
                const isCancelled = p.note && (p.note.trim() === 'ยกเลิกใช้' || p.note.includes('ยกเลิกใช้'));
                const itemIndex = startIndex + index + 1;

                let stockCellHtml = '';
                if (isBulkAdjusting) {
                    const currentStockVal = (bulkStockChanges[p.id] !== undefined) ? bulkStockChanges[p.id] : (p.stock_qty || 0);
                    const isEdited = (bulkStockChanges[p.id] !== undefined);
                    stockCellHtml = `
                        <div class="flex items-center justify-center">
                            <input type="number" 
                                   min="0" 
                                   step="1"
                                   value="${currentStockVal}" 
                                   oninput="onBulkStockInputChange('${escapeForJS(p.id)}', this.value)"
                                   onchange="onBulkStockInputChange('${escapeForJS(p.id)}', this.value)"
                                   class="w-28 text-center border-2 ${isEdited ? 'border-emerald-500 bg-emerald-50 text-emerald-800 ring-2 ring-emerald-200 font-black' : 'border-blue-400 bg-blue-50/50 text-blue-700 font-bold'} focus:border-blue-600 focus:bg-white rounded-xl py-1.5 px-2 text-base shadow-inner focus:outline-none transition" 
                                   placeholder="0">
                        </div>
                    `;
                } else {
                    const sNum = parseFloat(p.stock_qty) || 0;
                    if (sNum < 0) {
                        stockCellHtml = `<span class="font-extrabold text-red-600 text-base bg-red-50 border border-red-200 px-2.5 py-0.5 rounded-lg inline-flex items-center"><i class="fa-solid fa-triangle-exclamation mr-1 text-xs"></i>${sNum}</span>`;
                    } else {
                        stockCellHtml = `<span class="font-extrabold text-blue-600 text-base">${sNum}</span>`;
                    }
                }

                let tr = `
                    <tr class="hover:bg-blue-50/30 border-b border-gray-200 transition ${isCancelled ? 'bg-red-50/10' : ''} ${bulkStockChanges[p.id] !== undefined ? 'bg-emerald-50/30' : ''}">
                        <td class="p-4 text-center text-gray-500 font-medium">${itemIndex}</td>
                        <td class="p-3"><img src="${escapeHTML(formatImageUrl(p.image_url, 100))}" loading="lazy" decoding="async" referrerpolicy="no-referrer" class="w-12 h-12 object-cover rounded-lg shadow-sm border border-gray-200 bg-white ${isCancelled ? 'opacity-50 grayscale' : ''}" onerror="handleImgError(this, '${escapeForJS(p.image_url || '')}')"></td>
                        <td class="p-4 font-semibold ${isCancelled ? 'text-gray-400 line-through decoration-red-500' : 'text-gray-800'}">${escapeHTML(p.id)}</td>
                        <td class="p-4 ${isCancelled ? 'text-gray-400 line-through decoration-red-500' : 'text-gray-700'} max-w-xs truncate" title="${escapeHTML(p.name)}">${escapeHTML(p.name)}</td>
                        <td class="p-4 text-gray-500">${escapeHTML(p.category || 'ทั่วไป')}</td>
                        <td class="p-4 text-gray-600">${escapeHTML(p.unit || '-')}</td>
                        <td class="p-4 text-center">${stockCellHtml}</td>
                        <td class="p-4 text-center">
                            <div class="flex items-center justify-center gap-2">
                                <button onclick="openAdjustStockModal('${escapeForJS(p.id)}')" ${isBulkAdjusting ? 'disabled class="opacity-40 cursor-not-allowed text-blue-600 bg-blue-50 px-3 py-2 rounded-lg text-xs font-semibold"' : 'class="text-blue-600 hover:text-white bg-blue-50 hover:bg-blue-600 px-3 py-2 rounded-lg text-xs font-semibold transition shadow-sm inline-flex items-center"'} title="ปรับสต็อก"><i class="fa-solid fa-sliders mr-1"></i> ปรับสต็อก</button>
                                <button onclick="generateQRCodeModal('${escapeForJS(p.id)}')" ${isBulkAdjusting ? 'disabled class="opacity-40 cursor-not-allowed text-sky-600 bg-sky-50 px-3 py-2 rounded-lg text-xs font-semibold"' : 'class="text-sky-600 hover:text-white bg-sky-50 hover:bg-sky-600 px-3 py-2 rounded-lg text-xs font-semibold transition shadow-sm inline-flex items-center"'} title="สร้าง QR Code"><i class="fa-solid fa-qrcode mr-1"></i> QR Code</button>
                            </div>
                        </td>
                    </tr>
                `;
                tbody.insertAdjacentHTML('beforeend', tr);
            });
        }

        function openAdjustStockModal(id) {
            const p = db.products.find(x => x.id == id);
            if (!p) return;
            
            document.getElementById('adj_product_id').value = p.id;
            document.getElementById('adj_current_stock').value = p.stock_qty || 0;
            document.getElementById('adj_prod_title').innerText = `รหัสอะไหล่: ${p.id}`;
            document.getElementById('adj_prod_name').innerText = p.name || '';
            document.getElementById('adj_prod_stock').innerText = p.stock_qty || 0;
            document.getElementById('adj_prod_unit').innerText = p.unit || 'ชิ้น';
            
            document.getElementById('adj_qty').value = '';
            document.getElementById('adj_note').value = '';
            
            // Reset to default mode "add"
            const addRadio = document.querySelector('input[name="adjust_mode"][value="add"]');
            if (addRadio) {
                addRadio.checked = true;
            }
            updateAdjustModeUI();
            
            if (isLoggedIn && currentUser) {
                document.getElementById('adj_operator').value = currentUser.fullName || '';
            } else {
                document.getElementById('adj_operator').value = '';
            }
            
            document.getElementById('adjustStockModal').classList.remove('hidden');
        }

        function closeAdjustStockModal() {
            document.getElementById('adjustStockModal').classList.add('hidden');
        }

        function updateAdjustModeUI() {
            const radios = document.getElementsByName('adjust_mode');
            radios.forEach(radio => {
                const label = radio.parentElement;
                if (radio.checked) {
                    label.classList.remove('border-gray-200');
                    label.classList.add('border-blue-600', 'bg-blue-50/50');
                } else {
                    label.classList.remove('border-blue-600', 'bg-blue-50/50');
                    label.classList.add('border-gray-200');
                }
            });
            updateAdjustPlaceholder();
        }

        function updateAdjustPlaceholder() {
            const mode = document.querySelector('input[name="adjust_mode"]:checked').value;
            const qtyLabel = document.getElementById('adj_qty_label');
            const qtyInput = document.getElementById('adj_qty');
            
            if (mode === 'add') {
                qtyLabel.innerHTML = 'จำนวนที่ต้องการเติม <span class="text-red-500">*</span>';
                qtyInput.placeholder = 'เช่น 10, 50';
                qtyInput.min = '0.01';
            } else if (mode === 'subtract') {
                qtyLabel.innerHTML = 'จำนวนที่ต้องการลด <span class="text-red-500">*</span>';
                qtyInput.placeholder = 'เช่น 5, 20';
                qtyInput.min = '0.01';
            } else if (mode === 'set') {
                qtyLabel.innerHTML = 'กำหนดจำนวนสต็อกใหม่ <span class="text-red-500">*</span>';
                qtyInput.placeholder = 'เช่น 0, 100';
                qtyInput.min = '0';
            }
        }

        async function submitAdjustStock(e) {
            e.preventDefault();
            const productId = document.getElementById('adj_product_id').value;
            const currentStock = parseFloat(document.getElementById('adj_current_stock').value) || 0;
            const mode = document.querySelector('input[name="adjust_mode"]:checked').value;
            const qty = parseFloat(document.getElementById('adj_qty').value);
            const operator = document.getElementById('adj_operator').value.trim();
            const note = document.getElementById('adj_note').value.trim();
            
            if (!productId) return;
            
            if (isNaN(qty) || qty < 0) {
                showToast("กรุณาระบุจำนวนที่ถูกต้อง", "error");
                return;
            }
            
            if (mode === 'add' && qty <= 0) {
                showToast("จำนวนที่เติมต้องมากกว่า 0", "error");
                return;
            }
            if (mode === 'subtract' && qty <= 0) {
                showToast("จำนวนที่ลดต้องมากกว่า 0", "error");
                return;
            }
            
            if (mode === 'subtract' && qty > currentStock) {
                showToast(`ไม่สามารถปรับลดสต็อกมากกว่าจำนวนคงเหลือได้ (สต็อกคงเหลือปัจจุบัน: ${currentStock})`, "error");
                return;
            }
            
            let qtyToSend = 0;
            let transactionNote = "";
            
            if (mode === 'add') {
                qtyToSend = qty;
                transactionNote = note || "เติมสต็อกอะไหล่";
            } else if (mode === 'subtract') {
                qtyToSend = -qty;
                transactionNote = note || "ปรับลดสต็อกอะไหล่";
            } else if (mode === 'set') {
                qtyToSend = qty - currentStock;
                transactionNote = note || `ปรับยอดสต็อกอะไหล่ (จาก ${currentStock} เป็น ${qty})`;
            }
            
            if (qtyToSend === 0) {
                showToast("ไม่มีการเปลี่ยนแปลงจำนวนสต็อก", "info");
                closeAdjustStockModal();
                return;
            }
            
            const payload = {
                id: productId,
                qty: qtyToSend,
                requester: operator,
                department: "สโตร์ (ปรับปรุงสต็อก)",
                note: transactionNote
            };
            
            showLoading('กำลังบันทึกข้อมูลการปรับปรุงสต็อก...');
            try {
                let res = await fetch(API_URL, { method: 'POST', body: JSON.stringify({ action: 'restockProduct', payload: payload }) });
                let result = await res.json();
                if (result.status === 'success') {
                    showToast('ปรับปรุงยอดสต็อกสำเร็จเรียบร้อย');
                    closeAdjustStockModal();
                    await fetchData(true);
                    renderRestockTable();
                } else {
                    showToast('เกิดข้อผิดพลาด: ' + result.message, 'error');
                }
            } catch (err) {
                console.error(err);
                showToast('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์เพื่อปรับปรุงสต็อกได้', 'error');
            }
            hideLoading();
        }


        // ===== RESTOCK PRODUCT LOGIC =====
        function initRestockView() {
            document.getElementById('formRestockProduct').reset();
            document.getElementById('restock_product_id').value = '';
            document.getElementById('restock_product_detail').classList.add('hidden');
            
            if (isLoggedIn && currentUser) {
                document.getElementById('restock_operator').value = currentUser.fullName || '';
            }
        }

        function openRestockProductSelect() {
            const dropdown = document.getElementById('dropdown_restock_product');
            dropdown.classList.remove('hidden');
            renderRestockProductSelect(true);
        }

        function filterRestockProductSelect() {
            const dropdown = document.getElementById('dropdown_restock_product');
            dropdown.classList.remove('hidden');
            renderRestockProductSelect(false);
        }

        function renderRestockProductSelect(forceShowAll = false) {
            const inputVal = document.getElementById('restock_product_input').value.toLowerCase();
            const keywords = forceShowAll ? [] : inputVal.split(/\s+/).filter(k => k.length > 0);
            const dropdown = document.getElementById('dropdown_restock_product');
            dropdown.innerHTML = '';
            
            let matchCount = 0;
            const displayLimit = 50;
            
            const productsList = [...db.products];
            productsList.sort((a, b) => String(a.name).localeCompare(String(b.name)));
            
            productsList.forEach(p => {
                const textToSearch = `${p.id} ${p.name}`.toLowerCase();
                const isMatch = keywords.every(kw => textToSearch.includes(kw));
                
                if (keywords.length === 0 || isMatch) {
                    if (matchCount < displayLimit) {
                        const stock = p.stock_qty || 0;
                        const unit = p.unit || 'ชิ้น';
                        dropdown.insertAdjacentHTML('beforeend', `
                            <div class="px-4 py-2.5 hover:bg-blue-50 cursor-pointer border-b border-gray-100 transition flex justify-between items-center text-gray-700" 
                                 onclick="selectRestockProductOption('${escapeForJS(p.id)}', '${escapeForJS(p.name)}', ${stock}, '${escapeForJS(unit)}')">
                                <div>
                                    <span class="font-bold text-blue-700">${escapeHTML(p.id)}</span> - <span>${escapeHTML(p.name)}</span>
                                </div>
                                <span class="text-xs font-semibold bg-gray-100 text-gray-500 px-2 py-0.5 rounded-full">คงเหลือ ${stock} ${unit}</span>
                            </div>
                        `);
                    }
                    matchCount++;
                }
            });
            
            if (matchCount > displayLimit) {
                dropdown.insertAdjacentHTML('beforeend', `<div class="px-4 py-2 text-center bg-amber-50 text-xs text-amber-600 font-medium border-t border-amber-100"><i class="fa-solid fa-info-circle mr-1"></i>พบอีก ${matchCount - displayLimit} รายการ — พิมพ์เพิ่มเพื่อค้นหา</div>`);
            }
            if (matchCount === 0 && keywords.length > 0) {
                dropdown.insertAdjacentHTML('beforeend', `<div class="px-4 py-3 text-gray-400 text-sm text-center">ไม่พบอะไหล่ที่ค้นหา</div>`);
            }
        }

        function selectRestockProductOption(id, name, stock, unit) {
            document.getElementById('restock_product_id').value = id;
            document.getElementById('restock_product_input').value = `${id} - ${name}`;
            document.getElementById('dropdown_restock_product').classList.add('hidden');
            
            document.getElementById('rst_prod_id').innerText = id;
            document.getElementById('rst_prod_name').innerText = name;
            document.getElementById('rst_prod_stock').innerText = `${stock} ${unit}`;
            document.getElementById('restock_product_detail').classList.remove('hidden');
        }

        async function submitRestockProduct(e) {
            e.preventDefault();
            const productId = document.getElementById('restock_product_id').value;
            const qty = parseFloat(document.getElementById('restock_qty').value);
            const operator = document.getElementById('restock_operator').value.trim();
            const note = document.getElementById('restock_note').value.trim();
            
            if (!productId) {
                showToast("กรุณาเลือกอะไหล่ที่ต้องการเติมสต็อก", "error");
                return;
            }
            if (isNaN(qty) || qty <= 0) {
                showToast("จำนวนที่เติมต้องมากกว่า 0", "error");
                return;
            }
            
            const payload = {
                id: productId,
                qty: qty,
                requester: operator,
                department: "สโตร์ (Restock)",
                note: note
            };
            
            showLoading('กำลังบันทึกข้อมูลการเติมสต็อก...');
            try {
                let res = await fetch(API_URL, { method: 'POST', body: JSON.stringify({ action: 'restockProduct', payload: payload }) });
                let result = await res.json();
                if (result.status === 'success') {
                    showToast('เติมสต็อกสำเร็จเรียบร้อย');
                    document.getElementById('formRestockProduct').reset();
                    document.getElementById('restock_product_id').value = '';
                    document.getElementById('restock_product_detail').classList.add('hidden');
                    await fetchData(true);
                } else {
                    showToast('เกิดข้อผิดพลาด: ' + result.message, 'error');
                }
            } catch (err) {
                showToast('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์เพื่อเติมสต็อกได้', 'error');
            }
            hideLoading();
        }


        // ===== Restock & Adjustment Excel Client Logic =====
        function exportRestockToExcel() {
            const searchKeywordString = document.getElementById('searchRestockProduct')?.value.toLowerCase() || '';
            const searchKeywords = searchKeywordString.split(/\s+/).filter(k => k.length > 0);

            let filteredProducts = db.products || [];
            if (searchKeywords.length > 0) {
                filteredProducts = filteredProducts.filter(p => {
                    const textToSearch = `${p.id} ${p.name} ${p.category || ''}`.toLowerCase();
                    return searchKeywords.every(kw => textToSearch.includes(kw));
                });
            }

            if (!filteredProducts || filteredProducts.length === 0) {
                showToast('ไม่มีข้อมูลสำหรับส่งออก', 'error');
                return;
            }

            let csvContent = "\uFEFF"; // UTF-8 BOM
            csvContent += "ลำดับ,รหัสสินค้า,ชื่อสินค้า,หมวดหมู่,หน่วยนับ,สต็อกปัจจุบัน\r\n";

            filteredProducts.forEach((p, index) => {
                let productId = `="${String(p.id).replace(/"/g, '""')}"`;
                let productName = String(p.name || '').replace(/"/g, '""');
                let category = String(p.category || 'ทั่วไป').replace(/"/g, '""');
                let unit = String(p.unit || '-').replace(/"/g, '""');
                let stockQty = p.stock_qty || 0;

                if (productName.includes(',') || productName.includes('\n')) productName = `"${productName}"`;
                if (category.includes(',') || category.includes('\n')) category = `"${category}"`;
                if (unit.includes(',') || unit.includes('\n')) unit = `"${unit}"`;

                csvContent += `${index + 1},${productId},${productName},${category},${unit},${stockQty}\r\n`;
            });

            const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
            const link = document.createElement("a");
            const url = URL.createObjectURL(blob);
            link.setAttribute("href", url);

            const dateStr = new Date().toLocaleDateString('th-TH').replace(/\//g, '-');
            link.setAttribute("download", `รายการอะไหล่และยอดคงเหลือ_${dateStr}.csv`);
            link.style.visibility = 'hidden';
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            showToast('ส่งออกไฟล์ Excel (CSV) เรียบร้อยแล้ว', 'success');
        }

        async function initRestockHistoryView() {
            showLoading('กำลังโหลดประวัติการปรับปรุงสต็อก...');
            try {
                let transRes = await fetch(API_URL, { method: 'POST', body: JSON.stringify({ action: 'getTransactions' }) });
                let result = await transRes.json();
                if (result.status === 'success') {
                    transactions = result.data || [];
                }
            } catch (err) {
                console.error(err);
                showToast('ไม่สามารถดึงข้อมูลประวัติจากเซิร์ฟเวอร์ได้', 'error');
            }
            
            document.getElementById('restock_history_search').value = '';
            renderRestockHistoryTable();
            hideLoading();
        }

        function renderRestockHistoryTable() {
            const tbody = document.getElementById('restockHistoryTableBody');
            if (!tbody) return;
            tbody.innerHTML = '';
            
            const searchKeyword = document.getElementById('restock_history_search').value.toLowerCase();
            const keywords = searchKeyword.split(/\s+/).filter(k => k.length > 0);
            
            let restockTxs = transactions.filter(t => t.status === 'Restock');
            
            let historyList = [];
            restockTxs.forEach(t => {
                if (t.items && t.items.length > 0) {
                    const item = t.items[0];
                    const prod = db.products.find(p => p.id == item.product_id);
                    const prodName = prod ? prod.name : 'ไม่พบข้อมูลสินค้า';
                    const unit = prod ? prod.unit : 'ชิ้น';
                    
                    historyList.push({
                        productId: item.product_id,
                        productName: prodName,
                        qty: item.qty,
                        unit: unit,
                        operator: t.requester,
                        note: t.note,
                        date: t.date
                    });
                }
            });
            
            if (keywords.length > 0) {
                historyList = historyList.filter(h => {
                    const txt = `${h.productId} ${h.productName}`.toLowerCase();
                    return keywords.every(kw => txt.includes(kw));
                });
            }
            
            if (historyList.length === 0) {
                tbody.innerHTML = `<tr><td colspan="8" class="p-10 text-center text-gray-400">ไม่พบประวัติการปรับปรุงสต็อก</td></tr>`;
                return;
            }
            
            historyList.forEach((h, index) => {
                const modeLabel = h.note.includes("ปรับยอดสต็อกอะไหล่ (จาก") ? "กำหนดใหม่ (=)" : (h.qty > 0 ? "เติมสต็อก (+)" : "ปรับลด (-)");
                
                let modeClass = "bg-green-50 text-green-700 border-green-200";
                if (modeLabel === "ปรับลด (-)") {
                    modeClass = "bg-red-50 text-red-700 border-red-200";
                } else if (modeLabel === "กำหนดใหม่ (=)") {
                    modeClass = "bg-blue-50 text-blue-700 border-blue-200";
                }
                
                const absQty = Math.abs(h.qty);
                
                let tr = `
                    <tr class="hover:bg-slate-50 transition border-b border-gray-100 last:border-0">
                        <td class="p-4 text-center text-gray-500">${index + 1}</td>
                        <td class="p-4 font-bold text-gray-900">${escapeHTML(h.productId)}</td>
                        <td class="p-4 text-gray-700 max-w-xs truncate" title="${escapeHTML(h.productName)}">${escapeHTML(h.productName)}</td>
                        <td class="p-4 text-center">
                            <span class="px-2.5 py-1 rounded-full text-xs font-bold border ${modeClass}">
                                ${modeLabel}
                            </span>
                        </td>
                        <td class="p-4 text-center font-extrabold text-blue-600 text-base">${absQty.toLocaleString('th-TH')}</td>
                        <td class="p-4 text-center text-gray-500">${escapeHTML(h.unit)}</td>
                        <td class="p-4 text-gray-700 font-semibold">${escapeHTML(h.operator)}</td>
                        <td class="p-4 text-gray-500 text-xs">${escapeHTML(h.note)}</td>
                    </tr>
                `;
                tbody.insertAdjacentHTML('beforeend', tr);
            });
        }

        function exportRestockHistoryToExcel() {
            const table = document.querySelector('#view-restock-history table');
            if (!table) return;
            
            const rows = table.querySelectorAll('tbody tr');
            let csvContent = "\uFEFF"; // UTF-8 BOM
            
            csvContent += "ลำดับ,รหัสสินค้า,ชื่อสินค้า,รูปแบบการปรับปรุงสต็อก,จำนวนที่ปรับปรุง,หน่วย,ผู้ดำเนินการ,หมายเหตุ\r\n";
            
            rows.forEach((row, index) => {
                const cols = row.querySelectorAll('td');
                if (cols.length < 8) return;
                
                const no = cols[0].innerText.trim();
                let productId = cols[1].innerText.trim().replace(/"/g, '""');
                let productName = cols[2].innerText.trim().replace(/"/g, '""');
                let mode = cols[3].innerText.trim().replace(/"/g, '""');
                let qty = cols[4].innerText.trim().replace(/"/g, '""');
                let unit = cols[5].innerText.trim().replace(/"/g, '""');
                let operator = cols[6].innerText.trim().replace(/"/g, '""');
                let note = cols[7].innerText.trim().replace(/"/g, '""');
                
                productId = `="${productId}"`;
                
                if (productName.includes(',') || productName.includes('\n')) productName = `"${productName}"`;
                if (mode.includes(',') || mode.includes('\n')) mode = `"${mode}"`;
                if (unit.includes(',') || unit.includes('\n')) unit = `"${unit}"`;
                if (operator.includes(',') || operator.includes('\n')) operator = `"${operator}"`;
                if (note.includes(',') || note.includes('\n')) note = `"${note}"`;
                
                csvContent += `${no},${productId},${productName},${mode},${qty},${unit},${operator},${note}\r\n`;
            });
            
            const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
            const link = document.createElement("a");
            const url = URL.createObjectURL(blob);
            link.setAttribute("href", url);
            
            const dateStr = new Date().toLocaleDateString('th-TH').replace(/\//g, '-');
            link.setAttribute("download", `ประวัติการปรับปรุงสต็อก_${dateStr}.csv`);
            link.style.visibility = 'hidden';
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            showToast('ส่งออกไฟล์ Excel (CSV) เรียบร้อยแล้ว', 'success');
        }


        // ===== Report Pagination State & Helpers =====
        let reportCurrentPage = 1;
        let lastFilteredReportProducts = [];
        let lastReportProductUsageMap = new Map();
        let lastReportProductMachinesMap = new Map();
        let lastReportProductSerialsMap = new Map();
        let lastActiveTransactions = [];

        function changeReportPage(page) {
            reportCurrentPage = page;
            filterReport(false);
        }

        function renderReportPagination(totalItems, currentPage, totalPages) {
            const infoEl = document.getElementById('reportPaginationInfo');
            const controlsEl = document.getElementById('reportPaginationControls');
            const paginationContainer = document.getElementById('reportPagination');
            
            if (!infoEl || !controlsEl || !paginationContainer) return;

            if (totalPages <= 1) {
                paginationContainer.classList.add('hidden');
                return;
            } else {
                paginationContainer.classList.remove('hidden');
            }

            const pageSize = 20;
            const startItem = (currentPage - 1) * pageSize + 1;
            const endItem = Math.min(currentPage * pageSize, totalItems);
            infoEl.innerHTML = `แสดง <span class="font-bold text-slate-800">${startItem} - ${endItem}</span> จากทั้งหมด <span class="font-bold text-slate-800">${totalItems}</span> รายการ (หน้า <span class="font-bold text-blue-600">${currentPage}</span> / ${totalPages})`;

            let buttonsHtml = '';

            // First page <<
            buttonsHtml += `
                <button onclick="changeReportPage(1)" ${currentPage === 1 ? 'disabled class="px-3 py-1.5 bg-gray-100 text-gray-400 rounded-xl text-xs font-semibold cursor-not-allowed border border-gray-200"' : 'class="px-3 py-1.5 bg-white hover:bg-blue-50 border border-gray-200 text-slate-700 rounded-xl text-xs font-semibold transition active:scale-95 shadow-sm"'} title="หน้าแรก">
                    <i class="fa-solid fa-angles-left"></i>
                </button>
            `;

            // Prev page <
            buttonsHtml += `
                <button onclick="changeReportPage(${currentPage - 1})" ${currentPage === 1 ? 'disabled class="px-3 py-1.5 bg-gray-100 text-gray-400 rounded-xl text-xs font-semibold cursor-not-allowed border border-gray-200"' : 'class="px-3 py-1.5 bg-white hover:bg-blue-50 border border-gray-200 text-slate-700 rounded-xl text-xs font-semibold transition active:scale-95 shadow-sm"'} title="หน้าก่อนหน้า">
                    <i class="fa-solid fa-angle-left mr-1"></i> ก่อนหน้า
                </button>
            `;

            // Page numbers
            let startPage = Math.max(1, currentPage - 2);
            let endPage = Math.min(totalPages, currentPage + 2);

            if (startPage > 1) {
                buttonsHtml += `<button onclick="changeReportPage(1)" class="px-3 py-1.5 bg-white hover:bg-blue-50 border border-gray-200 text-slate-700 rounded-xl text-xs font-semibold transition shadow-sm">1</button>`;
                if (startPage > 2) {
                    buttonsHtml += `<span class="px-1 text-gray-400 text-xs font-bold">...</span>`;
                }
            }

            for (let p = startPage; p <= endPage; p++) {
                if (p === currentPage) {
                    buttonsHtml += `<button class="px-3.5 py-1.5 bg-blue-600 text-white rounded-xl text-xs font-extrabold shadow-md shadow-blue-500/20 cursor-default">${p}</button>`;
                } else {
                    buttonsHtml += `<button onclick="changeReportPage(${p})" class="px-3.5 py-1.5 bg-white hover:bg-blue-50 border border-gray-200 text-slate-700 rounded-xl text-xs font-semibold transition active:scale-95 shadow-sm">${p}</button>`;
                }
            }

            if (endPage < totalPages) {
                if (endPage < totalPages - 1) {
                    buttonsHtml += `<span class="px-1 text-gray-400 text-xs font-bold">...</span>`;
                }
                buttonsHtml += `<button onclick="changeReportPage(${totalPages})" class="px-3 py-1.5 bg-white hover:bg-blue-50 border border-gray-200 text-slate-700 rounded-xl text-xs font-semibold transition shadow-sm">${totalPages}</button>`;
            }

            // Next page >
            buttonsHtml += `
                <button onclick="changeReportPage(${currentPage + 1})" ${currentPage === totalPages ? 'disabled class="px-3 py-1.5 bg-gray-100 text-gray-400 rounded-xl text-xs font-semibold cursor-not-allowed border border-gray-200"' : 'class="px-3 py-1.5 bg-white hover:bg-blue-50 border border-gray-200 text-slate-700 rounded-xl text-xs font-semibold transition active:scale-95 shadow-sm"'} title="หน้าถัดไป">
                    ถัดไป <i class="fa-solid fa-angle-right ml-1"></i>
                </button>
            `;

            // Last page >>
            buttonsHtml += `
                <button onclick="changeReportPage(${totalPages})" ${currentPage === totalPages ? 'disabled class="px-3 py-1.5 bg-gray-100 text-gray-400 rounded-xl text-xs font-semibold cursor-not-allowed border border-gray-200"' : 'class="px-3 py-1.5 bg-white hover:bg-blue-50 border border-gray-200 text-slate-700 rounded-xl text-xs font-semibold transition active:scale-95 shadow-sm"'} title="หน้าสุดท้าย">
                    <i class="fa-solid fa-angles-right"></i>
                </button>
            `;

            controlsEl.innerHTML = buttonsHtml;
        }

        // ===== Report Analytics Client Logic =====
        async function initReportView() {
            showLoading('กำลังโหลดข้อมูลรายงาน...');
            try {
                let transRes = await fetch(API_URL, { method: 'POST', body: JSON.stringify({ action: 'getTransactions' }) });
                let result = await transRes.json();
                if (result.status === 'success') {
                    transactions = result.data || [];
                }
            } catch (err) {
                console.error(err);
                showToast('ไม่สามารถดึงข้อมูลประวัติการเบิกจ่ายมาทำรายงานได้', 'error');
            }
            
            buildReportFilterOptions();
            filterReport();
            hideLoading();
        }

        function buildReportFilterOptions() {
            // 1. Category Options
            const cats = [...new Set(db.products.map(p => p.category))].filter(c => c && c.trim() !== '').sort();
            window.reportCategories = cats;

            // 2. Machine Options
            const machs = db.machines.sort((a,b) => String(a.id).localeCompare(String(b.id)));
            window.reportMachines = machs;

            // 3. Requester Options
            const reqs = [...new Set(transactions.map(t => t.requester))].filter(r => r && r.trim() !== '').sort();
            window.reportRequesters = reqs;

            // 4. Year Options (Buddhist Era / BE)
            const yearSelect = document.getElementById('report_filter_year');
            const years = [...new Set(transactions.map(t => {
                if (t.date && t.date.length >= 4) {
                    const yr = parseInt(t.date.substring(0, 4));
                    if (!isNaN(yr)) return yr + 543;
                }
                return null;
            }))].filter(y => y !== null).sort((a, b) => b - a);

            yearSelect.innerHTML = '<option value="all">-- ทุกปี --</option>';
            years.forEach(y => {
                yearSelect.insertAdjacentHTML('beforeend', `<option value="${y}">${y}</option>`);
            });
        }

        function openReportSelect(type) {
            const dropdown = document.getElementById(`report_filter_${type}_dropdown`);
            dropdown.classList.remove('hidden');
            renderReportSelectOptions(type, true);
        }

        function filterReportSelect(type) {
            const dropdown = document.getElementById(`report_filter_${type}_dropdown`);
            dropdown.classList.remove('hidden');
            renderReportSelectOptions(type, false);
        }

        function renderReportSelectOptions(type, forceShowAll = false) {
            const input = document.getElementById(`report_filter_${type}_input`);
            const dropdown = document.getElementById(`report_filter_${type}_dropdown`);
            const val = forceShowAll ? '' : input.value.toLowerCase();
            const keywords = val.split(/\s+/).filter(k => k.length > 0);
            dropdown.innerHTML = '';

            let allText = '-- ทั้งหมด --';
            if (type === 'cat') allText = '-- ทุกหมวดหมู่อะไหล่ --';
            else if (type === 'mach') allText = '-- ทุกเครื่องจักร --';
            else if (type === 'req') allText = '-- ทุกคน --';
            else if (type === 'doc') allText = '-- ทุกเอกสาร --';

            dropdown.insertAdjacentHTML('beforeend', `
                <div class="px-4 py-2.5 hover:bg-slate-100 cursor-pointer border-b border-gray-100 font-bold bg-slate-50 text-gray-800" 
                     onclick="selectReportOption('${type}', 'all', '')">
                    ${allText}
                </div>
            `);

            let matchCount = 0;
            if (type === 'cat') {
                const cats = window.reportCategories || [];
                cats.forEach(c => {
                    if (keywords.length === 0 || keywords.every(k => c.toLowerCase().includes(k))) {
                        dropdown.insertAdjacentHTML('beforeend', `
                            <div class="px-4 py-2.5 hover:bg-blue-50 cursor-pointer border-b border-gray-100 transition text-gray-700" 
                                 onclick="selectReportOption('cat', '${escapeForJS(c)}', '${escapeForJS(c)}')">
                                ${escapeHTML(c)}
                            </div>
                        `);
                        matchCount++;
                    }
                });
            } else if (type === 'mach') {
                const machs = window.reportMachines || [];
                machs.forEach(m => {
                    const txt = `${m.id} ${m.name}`.toLowerCase();
                    if (keywords.length === 0 || keywords.every(k => txt.includes(k))) {
                        dropdown.insertAdjacentHTML('beforeend', `
                            <div class="px-4 py-2.5 hover:bg-blue-50 cursor-pointer border-b border-gray-100 transition text-gray-700" 
                                 onclick="selectReportOption('mach', '${escapeForJS(m.id)}', '${escapeForJS(m.id)} : ${escapeForJS(m.name)}')">
                                <span class="font-bold text-blue-700">${escapeHTML(m.id)}</span> : <span>${escapeHTML(m.name)}</span>
                            </div>
                        `);
                        matchCount++;
                    }
                });
            } else if (type === 'req') {
                const reqs = window.reportRequesters || [];
                reqs.forEach(r => {
                    if (keywords.length === 0 || keywords.every(k => r.toLowerCase().includes(k))) {
                        dropdown.insertAdjacentHTML('beforeend', `
                            <div class="px-4 py-2.5 hover:bg-blue-50 cursor-pointer border-b border-gray-100 transition text-gray-700" 
                                 onclick="selectReportOption('req', '${escapeForJS(r)}', '${escapeForJS(r)}')">
                                ${escapeHTML(r)}
                            </div>
                        `);
                        matchCount++;
                    }
                });
            } else if (type === 'doc') {
                const docs = getActiveDocumentIds();
                docs.forEach(d => {
                    if (keywords.length === 0 || keywords.every(k => d.toLowerCase().includes(k))) {
                        dropdown.insertAdjacentHTML('beforeend', `
                            <div class="px-4 py-2.5 hover:bg-blue-50 cursor-pointer border-b border-gray-100 transition text-gray-700 font-mono" 
                                 onclick="selectReportOption('doc', '${escapeForJS(d)}', '${escapeForJS(d)}')">
                                ${escapeHTML(d)}
                            </div>
                        `);
                        matchCount++;
                    }
                });
            }

            if (matchCount === 0 && keywords.length > 0) {
                dropdown.insertAdjacentHTML('beforeend', `<div class="px-4 py-3 text-gray-400 text-center">ไม่พบข้อมูลที่ค้นหา</div>`);
            }
        }

        function getActiveDocumentIds() {
            const selectedMach = document.getElementById('report_filter_mach').value;
            const selectedReq = document.getElementById('report_filter_req').value;
            const selectedMonth = document.getElementById('report_filter_month').value;
            const selectedYear = document.getElementById('report_filter_year').value;
            const startDate = document.getElementById('report_filter_start_date').value;
            const endDate = document.getElementById('report_filter_end_date').value;

            let activeTx = transactions.filter(t => {
                if (t.status === 'Cancelled' || t.status === 'Restock') return false;
                if (selectedReq !== 'all' && t.requester !== selectedReq) return false;
                if (selectedMach !== 'all' && String(t.machine_id) !== String(selectedMach)) return false;
                
                if (t.date && t.date.length >= 10) {
                     const tDateOnly = t.date.substring(0, 10);
                     if (startDate && tDateOnly < startDate) return false;
                     if (endDate && tDateOnly > endDate) return false;
                     
                     if (selectedMonth !== 'all') {
                         const tMonth = t.date.substring(5, 7);
                         if (tMonth !== selectedMonth) return false;
                     }
                     
                     if (selectedYear !== 'all') {
                         const tYearAD = parseInt(t.date.substring(0, 4));
                         const tYearBE = tYearAD + 543;
                         if (String(tYearBE) !== String(selectedYear)) return false;
                     }
                }
                return true;
            });

            return [...new Set(activeTx.map(t => t.id))].sort((a, b) => b.localeCompare(a));
        }

        function selectReportOption(type, value, displayLabel) {
            document.getElementById(`report_filter_${type}`).value = value;
            document.getElementById(`report_filter_${type}_input`).value = displayLabel || '';
            document.getElementById(`report_filter_${type}_dropdown`).classList.add('hidden');
            filterReport();
        }

        function filterReport(resetPage = true) {
            if (resetPage) {
                reportCurrentPage = 1;
            }
            const selectedMach = document.getElementById('report_filter_mach').value;
            const selectedReq = document.getElementById('report_filter_req').value;
            const selectedMonth = document.getElementById('report_filter_month').value;
            const selectedYear = document.getElementById('report_filter_year').value;
            const startDate = document.getElementById('report_filter_start_date').value;
            const endDate = document.getElementById('report_filter_end_date').value;
            const selectedDoc = document.getElementById('report_filter_doc').value;

            let activeTx = transactions.filter(t => {
                if (t.status === 'Cancelled' || t.status === 'Restock') return false;
                if (selectedReq !== 'all' && t.requester !== selectedReq) return false;
                if (selectedMach !== 'all' && String(t.machine_id) !== String(selectedMach)) return false;
                if (selectedDoc !== 'all' && t.id !== selectedDoc) return false;
                
                if (t.date && t.date.length >= 10) {
                     const tDateOnly = t.date.substring(0, 10);
                     if (startDate && tDateOnly < startDate) return false;
                     if (endDate && tDateOnly > endDate) return false;
                     
                     if (selectedMonth !== 'all') {
                          const tMonth = t.date.substring(5, 7);
                          if (tMonth !== selectedMonth) return false;
                     }
                     
                     if (selectedYear !== 'all') {
                          const tYearAD = parseInt(t.date.substring(0, 4));
                          const tYearBE = tYearAD + 543;
                          if (String(tYearBE) !== String(selectedYear)) return false;
                     }
                }
                return true;
            });

            const productUsageMap = new Map();
            const productMachinesMap = new Map();
            const productSerialsMap = new Map();

            activeTx.forEach(t => {
                if (t.items && Array.isArray(t.items)) {
                    const machObj = t.machine_id ? (db.machines || []).find(m => String(m.id).trim() === String(t.machine_id).trim()) : null;
                    const machName = machObj ? (machObj.name || machObj.id) : (t.machine_model || t.machine_id || '');
                    const sn = String(t.serial_number || '').trim();

                    t.items.forEach(item => {
                        const pId = String(item.product_id).trim();
                        const currentQty = productUsageMap.get(pId) || 0;
                        productUsageMap.set(pId, currentQty + parseFloat(item.qty || 0));

                        if (machName) {
                            if (!productMachinesMap.has(pId)) productMachinesMap.set(pId, new Set());
                            productMachinesMap.get(pId).add(machName);
                        }
                        if (sn) {
                            if (!productSerialsMap.has(pId)) productSerialsMap.set(pId, new Set());
                            productSerialsMap.get(pId).add(sn);
                        }
                    });
                }
            });

            let productsToRender = db.products;
            const selectedCat = document.getElementById('report_filter_cat').value;
            if (selectedCat !== 'all') {
                productsToRender = productsToRender.filter(p => p.category === selectedCat);
            }

            const searchVal = document.getElementById('report_search_input').value.toLowerCase();
            const searchKeywords = searchVal.split(/\s+/).filter(k => k.length > 0);
            if (searchKeywords.length > 0) {
                productsToRender = productsToRender.filter(p => {
                    const pIdStr = String(p.id).trim();
                    const machSet = productMachinesMap.get(pIdStr) || new Set();
                    const snSet = productSerialsMap.get(pIdStr) || new Set();
                    const machText = Array.from(machSet).join(' ');
                    const snText = Array.from(snSet).join(' ');
                    const txt = `${p.id} ${p.name} ${machText} ${snText}`.toLowerCase();
                    return searchKeywords.every(k => txt.includes(k));
                });
            }

            // Filter to show only items that have actually been withdrawn (qty > 0)
            productsToRender = productsToRender.filter(p => {
                const qty = productUsageMap.get(String(p.id)) || 0;
                return qty > 0;
            });

            // Save for exporting to Excel
            lastFilteredReportProducts = productsToRender;
            lastReportProductUsageMap = productUsageMap;
            lastReportProductMachinesMap = productMachinesMap;
            lastReportProductSerialsMap = productSerialsMap;
            lastActiveTransactions = activeTx;

            let totalQtySum = 0;
            let totalCostSum = 0;
            let totalMidSum = 0;

            productsToRender.forEach((p) => {
                const qty = productUsageMap.get(String(p.id)) || 0;
                const cost = parseFloat(String(p.cost).replace(/,/g, '')) || 0;
                const priceA = parseFloat(String(p.price_a).replace(/,/g, '')) || 0;

                totalQtySum += qty;
                totalCostSum += qty * cost;
                totalMidSum += qty * priceA;
            });

            const totalItems = productsToRender.length;
            const pageSize = 20;
            const totalPages = Math.ceil(totalItems / pageSize) || 1;

            if (reportCurrentPage > totalPages) reportCurrentPage = totalPages;
            if (reportCurrentPage < 1) reportCurrentPage = 1;

            renderReportPagination(totalItems, reportCurrentPage, totalPages);

            let html = '';
            if (totalItems > 0) {
                const startIndex = (reportCurrentPage - 1) * pageSize;
                const pagedProducts = productsToRender.slice(startIndex, startIndex + pageSize);

                pagedProducts.forEach((p, index) => {
                    const qty = productUsageMap.get(String(p.id)) || 0;
                    const cost = parseFloat(String(p.cost).replace(/,/g, '')) || 0;
                    const priceA = parseFloat(String(p.price_a).replace(/,/g, '')) || 0;
                    const priceB = parseFloat(String(p.price_b).replace(/,/g, '')) || 0;
                    const priceC = parseFloat(String(p.price_c).replace(/,/g, '')) || 0;

                    const itemIndex = startIndex + index + 1;

                    const pIdStr = String(p.id).trim();
                    const machSet = productMachinesMap.get(pIdStr) || new Set();
                    const machDisplay = Array.from(machSet).join(', ') || '-';

                    const snSet = productSerialsMap.get(pIdStr) || new Set();
                    const snDisplay = Array.from(snSet).join(', ') || '-';

                    html += `
                        <tr class="hover:bg-slate-50 transition border-b border-gray-100 last:border-0">
                            <td class="p-4 text-center text-gray-500">${itemIndex}</td>
                            <td class="p-4 font-bold text-gray-900">${escapeHTML(p.id)}</td>
                            <td class="p-4 text-gray-700 max-w-xs truncate" title="${escapeHTML(p.name)}">${escapeHTML(p.name)}</td>
                            <td class="p-4 text-gray-700 max-w-xs truncate font-medium" title="${escapeHTML(machDisplay)}">${escapeHTML(machDisplay)}</td>
                            <td class="p-4 text-gray-600 font-mono text-xs max-w-xs truncate" title="${escapeHTML(snDisplay)}">${escapeHTML(snDisplay)}</td>
                            <td class="p-4 text-center font-extrabold text-blue-600 text-base">${qty.toLocaleString('th-TH')}</td>
                            <td class="p-4 text-right text-gray-600">฿${cost.toLocaleString('th-TH', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</td>
                            <td class="p-4 text-right text-emerald-600 font-semibold">฿${priceA.toLocaleString('th-TH', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</td>
                            <td class="p-4 text-right text-gray-600">฿${priceB.toLocaleString('th-TH', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</td>
                            <td class="p-4 text-right text-gray-600">฿${priceC.toLocaleString('th-TH', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</td>
                        </tr>
                    `;
                });
            }

            if (totalItems === 0) {
                document.getElementById('reportTableBody').innerHTML = `<tr><td colspan="10" class="p-10 text-center text-gray-400">ไม่พบข้อมูลการใช้งานอะไหล่</td></tr>`;
            } else {
                document.getElementById('reportTableBody').innerHTML = html;
            }

            document.getElementById('report_stat_total_items').innerText = `${totalItems.toLocaleString('th-TH')} รายการ`;
            document.getElementById('report_stat_total_qty').innerText = `${totalQtySum.toLocaleString('th-TH')} ชิ้น`;
            document.getElementById('report_stat_total_cost').innerText = `฿${totalCostSum.toLocaleString('th-TH', {minimumFractionDigits: 2, maximumFractionDigits: 2})}`;
            document.getElementById('report_stat_total_mid').innerText = `฿${totalMidSum.toLocaleString('th-TH', {minimumFractionDigits: 2, maximumFractionDigits: 2})}`;
        }

        function clearReportFilters() {
            document.getElementById('report_search_input').value = '';
            document.getElementById('report_filter_cat').value = 'all';
            document.getElementById('report_filter_cat_input').value = '';
            document.getElementById('report_filter_mach').value = 'all';
            document.getElementById('report_filter_mach_input').value = '';
            document.getElementById('report_filter_req').value = 'all';
            document.getElementById('report_filter_req_input').value = '';
            document.getElementById('report_filter_doc').value = 'all';
            document.getElementById('report_filter_doc_input').value = '';
            document.getElementById('report_filter_month').value = 'all';
            document.getElementById('report_filter_year').value = 'all';
            document.getElementById('report_filter_start_date').value = '';
            document.getElementById('report_filter_end_date').value = '';
            filterReport();
        }

        // ส่งออกรายงานแบบละเอียด (กางรายชิ้น / แยกแถวตามวัน-เวลา, เครื่องจักร, S/N เดี่ยว)
        function exportReportDetailedToExcel() {
            if (!lastActiveTransactions || lastActiveTransactions.length === 0) {
                showToast('ไม่มีข้อมูลสำหรับส่งออก', 'warning');
                return;
            }

            const allowedProductIds = new Set((lastFilteredReportProducts || []).map(p => String(p.id).trim()));
            const prodMap = new Map();
            (db.products || []).forEach(p => {
                prodMap.set(String(p.id).trim(), p);
            });
            const machMap = new Map();
            (db.machines || []).forEach(m => {
                machMap.set(String(m.id).trim(), m);
            });

            let csvContent = "\uFEFF"; // UTF-8 BOM

            const headers = [
                'ลำดับ',
                'วันที่',
                'เวลา',
                'เลขที่ใบเบิก',
                'ผู้ขอเบิก',
                'แผนก',
                'รหัสสินค้า',
                'ชื่อสินค้า',
                'หมวดหมู่',
                'เครื่องจักร',
                'Serial Number',
                'จำนวนที่เบิก',
                'หน่วยนับ',
                'ราคาต้นทุน',
                'ราคา (กลาง)',
                'ราคา (ตัวแทน)',
                'ราคา (ในเครือ)',
                'รวมมูลค่า (กลาง)',
                'หมายเหตุ'
            ];

            const formattedHeaders = headers.map(h => {
                if (h.includes(',') || h.includes('\n') || h.includes('"')) {
                    return `"${h.replace(/"/g, '""')}"`;
                }
                return h;
            });
            csvContent += formattedHeaders.join(',') + "\r\n";

            let rowCount = 0;

            lastActiveTransactions.forEach(t => {
                if (t.status === 'Cancelled' || t.status === 'Restock') return;

                const dateStr = String(t.date || '').trim();
                const datePart = dateStr.length >= 10 ? dateStr.substring(0, 10) : (dateStr || '-');
                const timePart = dateStr.length >= 19 ? dateStr.substring(11, 19) : (dateStr.split(' ')[1] || '-');

                const mId = String(t.machine_id || '').trim();
                const machObj = mId ? machMap.get(mId) : null;
                const machDisplay = machObj ? (machObj.name || machObj.id) : (t.machine_model || mId || '-');

                const rawSn = String(t.serial_number || '').trim();
                const snDisplay = rawSn ? rawSn : '-';
                const formattedSn = (snDisplay === '-' || !snDisplay) ? '-' : `="${snDisplay.replace(/"/g, '""')}"`;

                const reqName = String(t.requester || '-').trim();
                const deptName = String(t.department || '-').trim();
                const txDocId = String(t.id || '-').trim();
                const txNote = String(t.note || '').trim();

                const txItems = typeof groupTransactionItems === 'function' ? groupTransactionItems(t.items) : (t.items || []);
                txItems.forEach(item => {
                    const pIdStr = String(item.product_id).trim();
                    if (allowedProductIds.size > 0 && !allowedProductIds.has(pIdStr)) {
                        return;
                    }

                    rowCount++;
                    const product = prodMap.get(pIdStr);
                    const pName = product ? String(product.name || '').trim() : String(item.name || pIdStr).trim();
                    const pCat = product ? String(product.category || 'ทั่วไป').trim() : 'ทั่วไป';
                    const pUnit = product ? String(product.unit || 'ชิ้น').trim() : 'ชิ้น';

                    const qty = parseFloat(item.qty || 0);
                    const cost = product ? (parseFloat(String(product.cost).replace(/,/g, '')) || 0) : (parseFloat(item.unit_cost || 0));
                    const priceA = product ? (parseFloat(String(product.price_a).replace(/,/g, '')) || 0) : (parseFloat(item.price || 0));
                    const priceB = product ? (parseFloat(String(product.price_b).replace(/,/g, '')) || 0) : 0;
                    const priceC = product ? (parseFloat(String(product.price_c).replace(/,/g, '')) || 0) : 0;
                    const subtotalA = qty * priceA;

                    const rowData = [
                        String(rowCount),
                        datePart,
                        timePart,
                        `="${txDocId}"`,
                        reqName,
                        deptName,
                        `="${pIdStr}"`,
                        pName,
                        pCat,
                        machDisplay,
                        formattedSn,
                        qty.toLocaleString('th-TH'),
                        pUnit,
                        `฿${cost.toLocaleString('th-TH', {minimumFractionDigits: 2, maximumFractionDigits: 2})}`,
                        `฿${priceA.toLocaleString('th-TH', {minimumFractionDigits: 2, maximumFractionDigits: 2})}`,
                        `฿${priceB.toLocaleString('th-TH', {minimumFractionDigits: 2, maximumFractionDigits: 2})}`,
                        `฿${priceC.toLocaleString('th-TH', {minimumFractionDigits: 2, maximumFractionDigits: 2})}`,
                        `฿${subtotalA.toLocaleString('th-TH', {minimumFractionDigits: 2, maximumFractionDigits: 2})}`,
                        txNote || '-'
                    ];

                    const formattedRow = rowData.map(val => {
                        let text = String(val).trim().replace(/"/g, '""');
                        if (text.includes(',') || text.includes('\n') || text.includes('"')) {
                            text = `"${text}"`;
                        }
                        return text;
                    });

                    csvContent += formattedRow.join(',') + "\r\n";
                });
            });

            if (rowCount === 0) {
                showToast('ไม่มีรายการเบิกอะไหล่ที่ตรงกับเงื่อนไข', 'warning');
                return;
            }

            const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
            const link = document.createElement("a");
            const url = URL.createObjectURL(blob);
            link.setAttribute("href", url);

            const startDate = document.getElementById('report_filter_start_date')?.value;
            const endDate = document.getElementById('report_filter_end_date')?.value;
            let fileDateLabel = '';
            if (startDate && endDate) {
                fileDateLabel = `_${startDate}_ถึง_${endDate}`;
            } else if (startDate) {
                fileDateLabel = `_ตั้งแต่_${startDate}`;
            } else {
                const dateStr = new Date().toLocaleDateString('th-TH').replace(/\//g, '-');
                fileDateLabel = `_${dateStr}`;
            }

            link.setAttribute("download", `รายงานการเบิกใช้อะไหล่_รายรายการ${fileDateLabel}.csv`);
            link.style.visibility = 'hidden';
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            showToast(`ส่งออกรายการเบิกแบบละเอียด (${rowCount} รายการ) เรียบร้อยแล้ว`, 'success');
        }

        // ส่งออกรายงานแบบสรุปสะสมตามชนิดอะไหล่
        function exportReportSummaryToExcel() {
            if (!lastFilteredReportProducts || lastFilteredReportProducts.length === 0) {
                showToast('ไม่มีข้อมูลสำหรับส่งออก', 'warning');
                return;
            }
            
            let csvContent = "\uFEFF";
            
            const headers = ['รหัสสินค้า', 'ชื่อสินค้า', 'จำนวนที่เบิกรวม', 'ราคาต้นทุน', 'ราคา (กลาง)', 'ราคา (ตัวแทน)', 'ราคา (ในเครือ)'];
            const formattedHeaders = headers.map(h => {
                if (h.includes(',') || h.includes('\n') || h.includes('"')) {
                    return `"${h.replace(/"/g, '""')}"`;
                }
                return h;
            });
            csvContent += formattedHeaders.join(',') + "\r\n";
            
            lastFilteredReportProducts.forEach((p) => {
                const pIdStr = String(p.id).trim();
                const qty = lastReportProductUsageMap.get(pIdStr) || 0;
                const cost = parseFloat(String(p.cost).replace(/,/g, '')) || 0;
                const priceA = parseFloat(String(p.price_a).replace(/,/g, '')) || 0;
                const priceB = parseFloat(String(p.price_b).replace(/,/g, '')) || 0;
                const priceC = parseFloat(String(p.price_c).replace(/,/g, '')) || 0;

                const rowData = [
                    `="${p.id}"`,
                    p.name,
                    qty.toLocaleString('th-TH'),
                    `฿${cost.toLocaleString('th-TH', {minimumFractionDigits: 2, maximumFractionDigits: 2})}`,
                    `฿${priceA.toLocaleString('th-TH', {minimumFractionDigits: 2, maximumFractionDigits: 2})}`,
                    `฿${priceB.toLocaleString('th-TH', {minimumFractionDigits: 2, maximumFractionDigits: 2})}`,
                    `฿${priceC.toLocaleString('th-TH', {minimumFractionDigits: 2, maximumFractionDigits: 2})}`
                ];
                
                const formattedRow = rowData.map(val => {
                    let text = String(val).trim().replace(/"/g, '""');
                    if (text.includes(',') || text.includes('\n') || text.includes('"')) {
                        text = `"${text}"`;
                    }
                    return text;
                });
                
                csvContent += formattedRow.join(',') + "\r\n";
            });
            
            const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
            const link = document.createElement("a");
            const url = URL.createObjectURL(blob);
            link.setAttribute("href", url);
            
            const startDate = document.getElementById('report_filter_start_date')?.value;
            const endDate = document.getElementById('report_filter_end_date')?.value;
            let fileDateLabel = '';
            if (startDate && endDate) {
                fileDateLabel = `_${startDate}_ถึง_${endDate}`;
            } else if (startDate) {
                fileDateLabel = `_ตั้งแต่_${startDate}`;
            } else {
                const dateStr = new Date().toLocaleDateString('th-TH').replace(/\//g, '-');
                fileDateLabel = `_${dateStr}`;
            }
            link.setAttribute("download", `รายงานสรุปยอดเบิกตามอะไหล่${fileDateLabel}.csv`);
            link.style.visibility = 'hidden';
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            showToast('ส่งออกไฟล์สรุปยอดเบิก (CSV) เรียบร้อยแล้ว', 'success');
        }

        // ตัวเลือกการส่งออก Excel พร้อมหน้าต่าง SweetAlert ให้เลือก
        function exportReportToExcel(mode = null) {
            if (mode === 'detailed') {
                exportReportDetailedToExcel();
                return;
            }
            if (mode === 'summary') {
                exportReportSummaryToExcel();
                return;
            }

            Swal.fire({
                title: '<i class="fa-solid fa-file-excel text-emerald-600 mr-2"></i>เลือกรูปแบบการส่งออก Excel',
                html: `
                    <div class="text-left text-xs space-y-3 mt-2 text-gray-600">
                        <p>กรุณาเลือกรูปแบบรายงานการเบิกใช้อะไหล่ที่ต้องการ:</p>
                        <div class="p-3 bg-emerald-50 rounded-xl border border-emerald-200">
                            <p class="font-bold text-emerald-800 text-xs flex items-center gap-1.5 mb-1">
                                <i class="fa-solid fa-list-check text-emerald-600"></i> รายการเบิกแบบละเอียด (กางรายชิ้น) [แนะนำ]
                            </p>
                            <p class="text-[11px] text-emerald-700">กางแยกรายแถว ระบุวันที่-เวลา, เลขที่ใบเบิก, ผู้ขอเบิก, เครื่องจักร และ Serial Number ชัดเจนในแต่ละชิ้น</p>
                        </div>
                        <div class="p-3 bg-blue-50 rounded-xl border border-blue-200">
                            <p class="font-bold text-blue-800 text-xs flex items-center gap-1.5 mb-1">
                                <i class="fa-solid fa-chart-pie text-blue-600"></i> สรุปยอดรวมสะสมตามอะไหล่
                            </p>
                            <p class="text-[11px] text-blue-700">แสดงสรุป 1 แถวต่อ 1 ชนิดอะไหล่ พร้อมยอดรวมจำนวนที่เบิกทั้งหมด</p>
                        </div>
                    </div>
                `,
                showCancelButton: true,
                confirmButtonText: '<i class="fa-solid fa-list-check mr-1.5"></i>ส่งออกรายการเบิกแบบละเอียด',
                confirmButtonColor: '#059669',
                denyButtonText: '<i class="fa-solid fa-chart-pie mr-1.5"></i>ส่งออกสรุปยอดรวมตามอะไหล่',
                denyButtonColor: '#2563eb',
                showDenyButton: true,
                cancelButtonText: 'ยกเลิก',
                cancelButtonColor: '#6b7280',
                reverseButtons: false,
                customClass: {
                    popup: 'rounded-2xl',
                    confirmButton: 'rounded-xl font-semibold !text-xs !py-2.5 !px-3',
                    denyButton: 'rounded-xl font-semibold !text-xs !py-2.5 !px-3',
                    cancelButton: 'rounded-xl font-semibold !text-xs'
                }
            }).then((result) => {
                if (result.isConfirmed) {
                    exportReportDetailedToExcel();
                } else if (result.isDenied) {
                    exportReportSummaryToExcel();
                }
            });
        }

// ================== ระบบอัปเดตสต็อกและราคาจาก ERP (รองรับหลายสาขา + 3 ระดับราคา + ไฟล์ต้นทุนเดิม) ==================
        let erpPreviewState = {
            fileName: '',
            erpTimestamp: '',
            parsedSheets: [],        // [{ name, shortName, timestamp, rowsCount, uniqueCount, itemsMap, hasOnHand, hasReserved, hasIncoming, hasAvailable, hasDirectPrices, hasCost }]
            selectedSheets: [],      // array of sheet names currently checked
            updateStock: true,
            updatePrices: true,
            updateCost: true,
            searchQuery: '',
            matchedToUpdate: [],
            matchedUnchanged: [],
            notFoundInSystem: [],
            hasOnHand: false,
            hasDirectPrices: false,
            hasCost: false,
            hasBranchData: false,
            activeTab: 'update'
        };

        function getErpShortBranchName(sheetName) {
            const s = String(sheetName || '').trim();
            if (!s) return 'คลังหลัก';
            if (s.includes('เขาย้อย') || s.includes('เพชรบุรี')) return 'เขาย้อย';
            if (s.includes('กรุงเทพ') || s.includes('สำนักงานใหญ่')) return 'กรุงเทพฯ';
            return s.replace(/^สาขา\s*/, '').trim() || s;
        }
        window.getErpShortBranchName = getErpShortBranchName;

        function roundErpNumber(val, decimals = 3) {
            const factor = Math.pow(10, decimals);
            return Math.round((Number(val) || 0) * factor) / factor;
        }

        function parseErpNumericCell(val, allowZero = true) {
            if (val === undefined || val === null) return null;
            if (typeof val === 'number') {
                if (isNaN(val)) return null;
                if (!allowZero && val <= 0) return null;
                return val;
            }
            const str = String(val).replace(/,/g, '').trim();
            if (str === '' || str === '-' || str.toLowerCase() === 'null' || str.toLowerCase() === 'n/a') return null;
            const num = parseFloat(str);
            if (isNaN(num)) return null;
            if (!allowZero && num <= 0) return null;
            return num;
        }

        function detectErpHeaderMapping(rowArr) {
            if (!Array.isArray(rowArr)) return null;
            const cleanStr = s => String(s || '').trim().toLowerCase().replace(/[\s_\-.]/g, '');

            let idIdx = -1;
            let nameIdx = -1;
            let onHandIdx = -1;
            let reservedIdx = -1;
            let incomingIdx = -1;
            let availableIdx = -1;
            let priceAIdx = -1;
            let priceBIdx = -1;
            let priceCIdx = -1;
            let costIdx = -1;

            rowArr.forEach((cell, idx) => {
                const raw = String(cell || '').trim();
                if (!raw) return;
                const c = raw.toLowerCase();
                const cl = cleanStr(raw);

                if (idIdx === -1 && (
                    c === 'รหัสสินค้า' || c === 'รหัส' || c === 'รหัสอะไหล่' ||
                    c === 'item code' || c === 'item id' || c === 'product id' ||
                    cl === 'itemcode' || cl === 'itemid' || cl === 'productid' || cl === 'partno' || cl === 'code' || cl === 'id'
                )) {
                    idIdx = idx;
                    return;
                }

                if (nameIdx === -1 && (
                    c === 'รายละเอียด' || c === 'ชื่อสินค้า' || c === 'ชื่อ' || c === 'ชื่ออะไหล่' ||
                    c === 'description' || c === 'item description' || c === 'item name' ||
                    cl === 'itemdescription' || cl === 'itemname' || cl === 'productname' || cl === 'description' || cl === 'name'
                )) {
                    nameIdx = idx;
                    return;
                }

                if (onHandIdx === -1 && (
                    c === 'คงเหลือ' || c === 'ยอดคงเหลือ' || c === 'จำนวนคงเหลือ' || c === 'จำนวน' ||
                    c === 'qty on hand' || c === 'on hand' || c === 'onhand' || c === 'stock' || c === 'stock_qty' ||
                    cl === 'qtyonhand' || cl === 'onhand' || cl === 'qty' || cl === 'quantity' || cl === 'stockqty'
                )) {
                    onHandIdx = idx;
                    return;
                }

                if (reservedIdx === -1 && (
                    c === 'จอง' || c === 'ยอดจอง' || c === 'จำนวนจอง' ||
                    c === 'reserved' || c === 'qty reserved' || cl === 'reserved' || cl === 'qtyreserved'
                )) {
                    reservedIdx = idx;
                    return;
                }

                if (incomingIdx === -1 && (
                    c === 'กำลังสั่งซื้อ' || c === 'สั่งซื้อ' || c === 'รอรับ' || c === 'ค้างรับ' ||
                    c === 'on order' || c === 'incoming' || c === 'po qty' || cl === 'onorder' || cl === 'incoming' || cl === 'poqty'
                )) {
                    incomingIdx = idx;
                    return;
                }

                if (availableIdx === -1 && (
                    c === 'พร้อมขาย' || c === 'พร้อมใช้' || c === 'available' || c === 'available qty' ||
                    cl === 'available' || cl === 'availableqty'
                )) {
                    availableIdx = idx;
                    return;
                }

                if (priceAIdx === -1 && (
                    c === 'ราคากลาง' || c === 'ราคาขายกลาง' || c === 'ราคา a' || c === 'price a' || c === 'price_a' ||
                    cl === 'pricea' || cl === 'standardprice' || cl === 'listprice'
                )) {
                    priceAIdx = idx;
                    return;
                }

                if (priceBIdx === -1 && (
                    c === 'ราคาตัวแทน' || c === 'ราคา b' || c === 'price b' || c === 'price_b' ||
                    cl === 'priceb' || cl === 'dealerprice' || cl === 'agentprice'
                )) {
                    priceBIdx = idx;
                    return;
                }

                if (priceCIdx === -1 && (
                    c === 'ราคาในเครือ' || c === 'ราคา c' || c === 'price c' || c === 'price_c' ||
                    cl === 'pricec' || cl === 'groupprice' || cl === 'internalprice'
                )) {
                    priceCIdx = idx;
                    return;
                }

                if (costIdx === -1 && (
                    c === 'cost' || c === 'unit cost' || c === 'item cost' || c === 'ราคาต้นทุน' || c === 'ต้นทุน' ||
                    c === 'ต้นทุนต่อหน่วย' || c === 'standard cost' || c === 'avg cost' || c === 'average cost' || c === 'ราคาซื้อ' ||
                    cl === 'unitcost' || cl === 'itemcost' || cl === 'standardcost' || cl === 'avgcost' || cl === 'averagecost' || cl === 'cost' || cl === 'unitprice'
                )) {
                    costIdx = idx;
                }
            });

            // ถ้าไม่มีคอลัมน์ "คงเหลือ" แต่มี "พร้อมขาย" (available) ให้ใช้แทนได้
            if (onHandIdx === -1 && availableIdx !== -1) {
                onHandIdx = availableIdx;
            }

            const hasDataCol = (onHandIdx !== -1 || priceAIdx !== -1 || priceBIdx !== -1 || priceCIdx !== -1 || costIdx !== -1);
            if (idIdx === -1 || !hasDataCol) return null;

            return {
                idIdx, nameIdx, onHandIdx, reservedIdx, incomingIdx, availableIdx,
                priceAIdx, priceBIdx, priceCIdx, costIdx
            };
        }

        function parseErpWorkbookSheets(workbook) {
            const parsedSheets = [];
            let globalTimestamp = '';

            workbook.SheetNames.forEach(sheetName => {
                const sheet = workbook.Sheets[sheetName];
                if (!sheet) return;
                const aoa = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
                if (!aoa || aoa.length === 0) return;

                let sheetTimestamp = '';
                let headerRowIdx = -1;
                let mapping = null;

                // สแกน 15 แถวแรกเพื่อหาแถววันที่และแถวหัวคอลัมน์จริง
                const scanLimit = Math.min(aoa.length, 15);
                for (let r = 0; r < scanLimit; r++) {
                    const row = aoa[r];
                    if (!Array.isArray(row)) continue;

                    // ตรวจจับข้อความ "ข้อมูล ณ วันที่ ..."
                    for (let c = 0; c < Math.min(row.length, 4); c++) {
                        const txt = String(row[c] || '').trim();
                        if (txt.includes('ข้อมูล ณ วันที่') || txt.toLowerCase().includes('as of')) {
                            const cleanedTs = txt.replace(/^ข้อมูล\s*ณ\s*วันที่\s*/i, '').trim();
                            if (!sheetTimestamp && cleanedTs) sheetTimestamp = cleanedTs;
                            if (!globalTimestamp && cleanedTs) globalTimestamp = cleanedTs;
                        }
                    }

                    const detected = detectErpHeaderMapping(row);
                    if (detected) {
                        headerRowIdx = r;
                        mapping = detected;
                        break;
                    }
                }

                if (headerRowIdx === -1 || !mapping) return;

                const itemsMap = {};
                let dataRowsCount = 0;

                for (let r = headerRowIdx + 1; r < aoa.length; r++) {
                    const row = aoa[r];
                    if (!Array.isArray(row) || row.length === 0) continue;

                    const rawId = String(row[mapping.idIdx] !== undefined ? row[mapping.idIdx] : '').trim();
                    if (!rawId) continue;

                    // ข้ามแถวหัวตารางซ้ำหรือแถววันที่ซ้ำ (กรณี Export CSV ต่อท้ายกัน)
                    const lowId = rawId.toLowerCase();
                    if (
                        rawId === 'รหัสสินค้า' || lowId === 'item code' || lowId === 'item id' || lowId === 'product id' ||
                        rawId.startsWith('ข้อมูล ณ วันที่') || rawId.startsWith('รวม') || lowId === 'total'
                    ) {
                        continue;
                    }

                    dataRowsCount++;
                    const rawName = mapping.nameIdx !== -1 ? String(row[mapping.nameIdx] || '').trim() : '';
                    const onHand = mapping.onHandIdx !== -1 ? parseErpNumericCell(row[mapping.onHandIdx], true) : null;
                    const reserved = mapping.reservedIdx !== -1 ? parseErpNumericCell(row[mapping.reservedIdx], true) : null;
                    const incoming = mapping.incomingIdx !== -1 ? parseErpNumericCell(row[mapping.incomingIdx], true) : null;
                    const available = mapping.availableIdx !== -1 ? parseErpNumericCell(row[mapping.availableIdx], true) : null;
                    // ราคาขาย: หากช่องว่างหรือ <= 0 ให้ถือว่า null (ไม่ทับราคาเดิมในระบบ)
                    const priceA = mapping.priceAIdx !== -1 ? parseErpNumericCell(row[mapping.priceAIdx], false) : null;
                    const priceB = mapping.priceBIdx !== -1 ? parseErpNumericCell(row[mapping.priceBIdx], false) : null;
                    const priceC = mapping.priceCIdx !== -1 ? parseErpNumericCell(row[mapping.priceCIdx], false) : null;
                    const cost = mapping.costIdx !== -1 ? parseErpNumericCell(row[mapping.costIdx], true) : null;

                    if (!itemsMap[rawId]) {
                        itemsMap[rawId] = {
                            id: rawId,
                            name: rawName,
                            onHand: onHand,
                            reserved: reserved,
                            incoming: incoming,
                            available: available,
                            priceA: priceA,
                            priceB: priceB,
                            priceC: priceC,
                            cost: cost,
                            count: 1
                        };
                    } else {
                        const ex = itemsMap[rawId];
                        if (onHand !== null) ex.onHand = roundErpNumber((ex.onHand !== null ? ex.onHand : 0) + onHand);
                        if (reserved !== null) ex.reserved = roundErpNumber((ex.reserved !== null ? ex.reserved : 0) + reserved);
                        if (incoming !== null) ex.incoming = roundErpNumber((ex.incoming !== null ? ex.incoming : 0) + incoming);
                        if (available !== null) ex.available = roundErpNumber((ex.available !== null ? ex.available : 0) + available);
                        if (priceA !== null) ex.priceA = priceA;
                        if (priceB !== null) ex.priceB = priceB;
                        if (priceC !== null) ex.priceC = priceC;
                        if (cost !== null) ex.cost = cost;
                        if (!ex.name && rawName) ex.name = rawName;
                        ex.count += 1;
                    }
                }

                parsedSheets.push({
                    name: sheetName,
                    shortName: getErpShortBranchName(sheetName),
                    timestamp: sheetTimestamp,
                    rowsCount: dataRowsCount,
                    uniqueCount: Object.keys(itemsMap).length,
                    itemsMap: itemsMap,
                    hasOnHand: mapping.onHandIdx !== -1,
                    hasReserved: mapping.reservedIdx !== -1,
                    hasIncoming: mapping.incomingIdx !== -1,
                    hasAvailable: mapping.availableIdx !== -1,
                    hasDirectPrices: (mapping.priceAIdx !== -1 || mapping.priceBIdx !== -1 || mapping.priceCIdx !== -1),
                    hasCost: mapping.costIdx !== -1
                });
            });

            return { parsedSheets, globalTimestamp };
        }
        window.parseErpWorkbookSheets = parseErpWorkbookSheets;

        function normalizeBranchStocksForCompare(list) {
            if (!Array.isArray(list) || list.length === 0) return [];
            return list.map(b => ({
                name: String(b.name || ''),
                shortName: String(b.shortName || getErpShortBranchName(b.name || '')),
                onHand: roundErpNumber(b.onHand || 0),
                reserved: roundErpNumber(b.reserved || 0),
                incoming: roundErpNumber(b.incoming || 0),
                available: roundErpNumber(b.available !== undefined ? b.available : ((b.onHand || 0) - (b.reserved || 0)))
            }));
        }

        function recomputeErpPreviewComparison() {
            const activeSheets = erpPreviewState.parsedSheets.filter(s => erpPreviewState.selectedSheets.includes(s.name));
            const hasOnHand = activeSheets.some(s => s.hasOnHand);
            const hasDirectPrices = activeSheets.some(s => s.hasDirectPrices);
            const hasCost = activeSheets.some(s => s.hasCost);
            const hasBranchData = hasOnHand && (
                erpPreviewState.parsedSheets.length > 1 ||
                activeSheets.some(s => s.hasReserved || s.hasIncoming || s.hasAvailable || !/^(sheet\d*|data|export|table)$/i.test(s.name.trim()))
            );

            // รวมข้อมูลจากทุกชีตที่เลือก
            const combinedMap = {};
            activeSheets.forEach(sh => {
                Object.keys(sh.itemsMap).forEach(id => {
                    const row = sh.itemsMap[id];
                    if (!combinedMap[id]) {
                        combinedMap[id] = {
                            id: id,
                            name: row.name || '',
                            totalOnHand: null,
                            totalReserved: 0,
                            totalIncoming: 0,
                            totalAvailable: null,
                            priceA: null,
                            priceB: null,
                            priceC: null,
                            cost: null,
                            perBranch: {}
                        };
                    }
                    const entry = combinedMap[id];
                    if (!entry.name && row.name) entry.name = row.name;
                    if (row.onHand !== null) {
                        entry.totalOnHand = roundErpNumber((entry.totalOnHand !== null ? entry.totalOnHand : 0) + row.onHand);
                    }
                    if (row.reserved !== null) entry.totalReserved = roundErpNumber(entry.totalReserved + row.reserved);
                    if (row.incoming !== null) entry.totalIncoming = roundErpNumber(entry.totalIncoming + row.incoming);
                    if (row.available !== null) {
                        entry.totalAvailable = roundErpNumber((entry.totalAvailable !== null ? entry.totalAvailable : 0) + row.available);
                    }
                    if (row.priceA !== null && entry.priceA === null) entry.priceA = row.priceA;
                    if (row.priceB !== null && entry.priceB === null) entry.priceB = row.priceB;
                    if (row.priceC !== null && entry.priceC === null) entry.priceC = row.priceC;
                    if (row.cost !== null) entry.cost = row.cost;

                    entry.perBranch[sh.name] = {
                        name: sh.name,
                        shortName: sh.shortName,
                        onHand: row.onHand !== null ? roundErpNumber(row.onHand) : 0,
                        reserved: row.reserved !== null ? roundErpNumber(row.reserved) : 0,
                        incoming: row.incoming !== null ? roundErpNumber(row.incoming) : 0,
                        available: row.available !== null ? roundErpNumber(row.available) : roundErpNumber((row.onHand || 0) - (row.reserved || 0))
                    };
                });
            });

            const allProducts = (typeof db !== 'undefined' && Array.isArray(db.products)) ? db.products : [];
            const productLookup = new Map();
            allProducts.forEach(p => {
                if (p && p.id !== undefined && p.id !== null) {
                    productLookup.set(String(p.id).trim(), p);
                }
            });

            const doStock = hasOnHand && erpPreviewState.updateStock;
            const doDirectPrices = hasDirectPrices && erpPreviewState.updatePrices;
            const doCost = hasCost && !hasDirectPrices && erpPreviewState.updateCost;

            const matchedToUpdate = [];
            const matchedUnchanged = [];
            const notFoundInSystem = [];

            Object.keys(combinedMap).forEach(id => {
                const item = combinedMap[id];
                const prod = productLookup.get(id);

                // สร้างรายการ branch_stocks ตามลำดับชีตที่เลือก (สาขาที่ไม่มีรหัสนี้จะแสดง 0 ให้เห็นชัดเจน)
                const branchStocks = hasBranchData ? activeSheets.map(sh => {
                    if (item.perBranch[sh.name]) return item.perBranch[sh.name];
                    return {
                        name: sh.name,
                        shortName: sh.shortName,
                        onHand: 0,
                        reserved: 0,
                        incoming: 0,
                        available: 0
                    };
                }) : [];

                if (prod) {
                    // สต็อกหลักสำหรับหน้าเบิก (POS) ยึดยอดจาก "สาขาเขาย้อยเพชรบุรี" หากมีชีตเขาย้อยอยู่ในไฟล์
                    const khaoYoiBranch = branchStocks.find(b => {
                        const lbl = String((b && (b.name || b.shortName)) || '');
                        return lbl.includes('เขาย้อย') || lbl.includes('เพชรบุรี');
                    });
                    const targetPrimaryStock = khaoYoiBranch ? khaoYoiBranch.onHand : item.totalOnHand;

                    const currentStock = roundErpNumber(typeof getKhaoYoiStockQty === 'function' ? getKhaoYoiStockQty(prod) : (parseFloat(prod.stock_qty) || 0));
                    const itemHasStock = doStock && targetPrimaryStock !== null;
                    const newStock = itemHasStock ? targetPrimaryStock : currentStock;
                    const stockDiff = roundErpNumber(newStock - currentStock);

                    const oldBranchNorm = normalizeBranchStocksForCompare(prod.branch_stocks);
                    const newBranchNorm = normalizeBranchStocksForCompare(branchStocks);
                    const isBranchStockChanged = itemHasStock && hasBranchData && (JSON.stringify(oldBranchNorm) !== JSON.stringify(newBranchNorm));
                    const isStockChanged = itemHasStock && Math.abs(stockDiff) > 0.0001;

                    // ราคาขาย 3 ระดับ (ตรงจาก ERP)
                    const currentCost = parseFloat(String(prod.cost || 0).replace(/,/g, '')) || 0;
                    const currentPriceA = parseFloat(String(prod.price_a !== undefined && prod.price_a !== '' ? prod.price_a : (currentCost * 2.1)).replace(/,/g, '')) || 0;
                    const currentPriceB = parseFloat(String(prod.price_b !== undefined && prod.price_b !== '' ? prod.price_b : (currentCost * 1.7)).replace(/,/g, '')) || 0;
                    const currentPriceC = parseFloat(String(prod.price_c !== undefined && prod.price_c !== '' ? prod.price_c : (currentCost * 1.3)).replace(/,/g, '')) || 0;

                    let newCost = currentCost;
                    let costDiff = 0;
                    let itemHasCost = false;
                    let isCostChanged = false;

                    let newPriceA = currentPriceA;
                    let newPriceB = currentPriceB;
                    let newPriceC = currentPriceC;
                    let isPriceAChanged = false;
                    let isPriceBChanged = false;
                    let isPriceCChanged = false;
                    let hasAnyDirectPriceValue = false;

                    if (doDirectPrices) {
                        if (item.priceA !== null) {
                            hasAnyDirectPriceValue = true;
                            newPriceA = roundErpNumber(item.priceA, 2);
                            if (Math.abs(newPriceA - currentPriceA) > 0.005) isPriceAChanged = true;
                        }
                        if (item.priceB !== null) {
                            hasAnyDirectPriceValue = true;
                            newPriceB = roundErpNumber(item.priceB, 2);
                            if (Math.abs(newPriceB - currentPriceB) > 0.005) isPriceBChanged = true;
                        }
                        if (item.priceC !== null) {
                            hasAnyDirectPriceValue = true;
                            newPriceC = roundErpNumber(item.priceC, 2);
                            if (Math.abs(newPriceC - currentPriceC) > 0.005) isPriceCChanged = true;
                        }
                    } else if (doCost && item.cost !== null && !isNaN(item.cost)) {
                        itemHasCost = true;
                        newCost = roundErpNumber(item.cost, 2);
                        costDiff = roundErpNumber(newCost - currentCost, 2);
                        isCostChanged = Math.abs(costDiff) > 0.005;
                        newPriceA = Math.round(newCost * 2.1 * 100) / 100;
                        newPriceB = Math.round(newCost * 1.7 * 100) / 100;
                        newPriceC = Math.round(newCost * 1.3 * 100) / 100;
                    }

                    const isDirectPriceChanged = isPriceAChanged || isPriceBChanged || isPriceCChanged;
                    const isChanged = isStockChanged || isBranchStockChanged || isDirectPriceChanged || isCostChanged;

                    const dataObj = {
                        id: id,
                        name: prod.name || item.name || 'ไม่ระบุชื่อ',
                        unit: prod.unit || 'ชิ้น',
                        currentStock: currentStock,
                        newStock: newStock,
                        stockDiff: stockDiff,
                        hasOnHand: itemHasStock,
                        isStockChanged: isStockChanged,
                        isBranchStockChanged: isBranchStockChanged,
                        branchStocks: branchStocks,
                        totalReserved: item.totalReserved,
                        totalIncoming: item.totalIncoming,
                        totalAvailable: item.totalAvailable,
                        currentCost: currentCost,
                        newCost: newCost,
                        costDiff: costDiff,
                        hasCost: itemHasCost,
                        isCostChanged: isCostChanged,
                        hasDirectPrices: doDirectPrices && hasAnyDirectPriceValue,
                        erpPriceA: doDirectPrices ? item.priceA : null,
                        erpPriceB: doDirectPrices ? item.priceB : null,
                        erpPriceC: doDirectPrices ? item.priceC : null,
                        currentPriceA: currentPriceA,
                        currentPriceB: currentPriceB,
                        currentPriceC: currentPriceC,
                        newPriceA: newPriceA,
                        newPriceB: newPriceB,
                        newPriceC: newPriceC,
                        isPriceAChanged: isPriceAChanged,
                        isPriceBChanged: isPriceBChanged,
                        isPriceCChanged: isPriceCChanged,
                        isDirectPriceChanged: isDirectPriceChanged,
                        isChanged: isChanged
                    };

                    if (isChanged) {
                        matchedToUpdate.push(dataObj);
                    } else {
                        matchedUnchanged.push(dataObj);
                    }
                } else {
                    notFoundInSystem.push({
                        id: id,
                        name: item.name || 'ไม่ระบุชื่อ',
                        erpQty: item.totalOnHand,
                        branchStocks: branchStocks,
                        erpPriceA: item.priceA,
                        erpPriceB: item.priceB,
                        erpPriceC: item.priceC,
                        erpCost: item.cost
                    });
                }
            });

            // เรียงลำดับ: รายการที่สต็อกเปลี่ยนขึ้นก่อน ตามด้วยราคาเปลี่ยน
            matchedToUpdate.sort((a, b) => {
                if (a.isStockChanged !== b.isStockChanged) return (b.isStockChanged ? 1 : 0) - (a.isStockChanged ? 1 : 0);
                if (a.isStockChanged && b.isStockChanged) return Math.abs(b.stockDiff) - Math.abs(a.stockDiff);
                if (a.isDirectPriceChanged !== b.isDirectPriceChanged) return (b.isDirectPriceChanged ? 1 : 0) - (a.isDirectPriceChanged ? 1 : 0);
                if (a.isCostChanged && b.isCostChanged) return Math.abs(b.costDiff) - Math.abs(a.costDiff);
                return String(a.id).localeCompare(String(b.id));
            });

            erpPreviewState.hasOnHand = hasOnHand;
            erpPreviewState.hasDirectPrices = hasDirectPrices;
            erpPreviewState.hasCost = hasCost;
            erpPreviewState.hasBranchData = hasBranchData;
            erpPreviewState.matchedToUpdate = matchedToUpdate;
            erpPreviewState.matchedUnchanged = matchedUnchanged;
            erpPreviewState.notFoundInSystem = notFoundInSystem;
        }

        // Dedicated ERP Sync Spinner Overlay (ไม่ชนกับแอนิเมชันปิดของ SweetAlert2 และอัปเดต % ได้แบบเรียลไทม์)
        function showErpSyncSpinner(title = 'กำลังประมวลผลข้อมูล ERP...', subtitle = 'กรุณารอสักครู่ อย่าเพิ่งปิดหน้าต่างนี้', percent = null) {
            let overlay = document.getElementById('erpSyncOverlay');
            if (!overlay) {
                overlay = document.createElement('div');
                overlay.id = 'erpSyncOverlay';
                overlay.className = 'fixed inset-0 z-[99999] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4';
                overlay.innerHTML = `
                    <div class="bg-white rounded-3xl shadow-2xl border border-slate-100 max-w-sm w-full p-7 text-center">
                        <div class="relative w-16 h-16 mx-auto mb-4 flex items-center justify-center">
                            <div class="absolute inset-0 rounded-full border-4 border-emerald-100"></div>
                            <div class="absolute inset-0 rounded-full border-4 border-emerald-600 border-t-transparent animate-spin"></div>
                            <i class="fa-solid fa-file-excel text-emerald-600 text-xl"></i>
                        </div>
                        <h3 id="erpSyncSpinnerTitle" class="text-base font-extrabold text-slate-800 mb-1"></h3>
                        <p id="erpSyncSpinnerSub" class="text-xs text-slate-500 leading-relaxed"></p>
                        <div id="erpSyncProgressWrap" class="mt-4 hidden">
                            <div class="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden border border-slate-200/70">
                                <div id="erpSyncProgressBar" class="h-full bg-gradient-to-r from-emerald-500 to-teal-500 rounded-full transition-all duration-200" style="width: 0%"></div>
                            </div>
                            <div class="flex items-center justify-between text-[11px] font-semibold text-slate-500 mt-1.5">
                                <span id="erpSyncProgressStep">กำลังดำเนินการ...</span>
                                <span id="erpSyncProgressPct" class="font-mono text-emerald-700">0%</span>
                            </div>
                        </div>
                    </div>`;
                document.body.appendChild(overlay);
            }
            overlay.classList.remove('hidden');
            updateErpSyncSpinner(title, subtitle, percent);
        }

        function updateErpSyncSpinner(title, subtitle, percent = null, stepText = null) {
            const titleEl = document.getElementById('erpSyncSpinnerTitle');
            const subEl = document.getElementById('erpSyncSpinnerSub');
            const wrapEl = document.getElementById('erpSyncProgressWrap');
            const barEl = document.getElementById('erpSyncProgressBar');
            const pctEl = document.getElementById('erpSyncProgressPct');
            const stepEl = document.getElementById('erpSyncProgressStep');
            if (titleEl && title !== undefined && title !== null) titleEl.textContent = title;
            if (subEl && subtitle !== undefined && subtitle !== null) subEl.textContent = subtitle;
            if (wrapEl) {
                if (percent !== null && percent !== undefined && !isNaN(percent)) {
                    const clamped = Math.max(0, Math.min(100, Math.round(percent)));
                    wrapEl.classList.remove('hidden');
                    if (barEl) barEl.style.width = clamped + '%';
                    if (pctEl) pctEl.textContent = clamped + '%';
                    if (stepEl && stepText) stepEl.textContent = stepText;
                } else {
                    wrapEl.classList.add('hidden');
                }
            }
        }

        function hideErpSyncSpinner() {
            const overlay = document.getElementById('erpSyncOverlay');
            if (overlay) overlay.classList.add('hidden');
        }

        function yieldToBrowserFrame(ms = 25) {
            return new Promise(resolve => setTimeout(resolve, ms));
        }

        window.triggerErpStockUpload = function() {
            if (!isLoggedIn || !currentUser) {
                showToast('กรุณาเข้าสู่ระบบก่อนดำเนินการ', 'warning');
                return;
            }
            const canSync = currentUser.role === 'ADMIN' || currentUser.role === 'Manager' || currentUser.role === 'StoreOfficer' || hasAccess('view-restock');
            if (!canSync) {
                showToast('คุณไม่มีสิทธิ์ในการอัปเดตสต็อกหรือราคา', 'error');
                return;
            }
            const input = document.getElementById('erpStockFileInput');
            if (input) input.click();
        };

        window.handleErpStockFileSelected = function(event) {
            const file = event.target.files && event.target.files[0];
            if (!file) return;
            event.target.value = '';

            showErpSyncSpinner('กำลังอ่านไฟล์ ERP...', `ไฟล์: ${file.name}`, 15, 'กำลังโหลดไฟล์จากเครื่อง');

            const reader = new FileReader();
            reader.onload = async function(e) {
                try {
                    updateErpSyncSpinner('กำลังวิเคราะห์ข้อมูล Excel...', `ไฟล์: ${file.name} (อาจใช้เวลาสักครู่สำหรับไฟล์ขนาดใหญ่)`, 35, 'กำลังแปลงตารางข้อมูล');
                    await yieldToBrowserFrame(60);

                    const data = new Uint8Array(e.target.result);
                    const workbook = XLSX.read(data, {
                        type: 'array',
                        dense: true,
                        cellFormula: false,
                        cellHTML: false,
                        cellNF: false,
                        cellStyles: false
                    });

                    if (!workbook || !workbook.SheetNames || workbook.SheetNames.length === 0) {
                        hideErpSyncSpinner();
                        Swal.fire({
                            icon: 'error',
                            title: 'ไฟล์ว่างเปล่า',
                            text: 'ไม่พบชีตข้อมูลในไฟล์ที่เลือก กรุณาตรวจสอบไฟล์อีกครั้ง',
                            customClass: { popup: 'rounded-2xl' }
                        });
                        return;
                    }

                    updateErpSyncSpinner('กำลังเปรียบเทียบข้อมูลกับระบบ...', `ตรวจพบ ${workbook.SheetNames.length} ชีต`, 70, 'กำลังจับคู่รหัสสินค้า');
                    await yieldToBrowserFrame(40);

                    const { parsedSheets, globalTimestamp } = parseErpWorkbookSheets(workbook);

                    if (parsedSheets.length === 0) {
                        hideErpSyncSpinner();
                        const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
                        const previewRows = XLSX.utils.sheet_to_json(firstSheet, { header: 1, defval: '' }).slice(0, 3);
                        const sampleHeaders = previewRows.flat().filter(Boolean).slice(0, 12).join(', ');
                        Swal.fire({
                            icon: 'error',
                            title: 'โครงสร้างไฟล์ไม่ถูกต้อง',
                            html: `ไฟล์ต้องมีคอลัมน์ <b>"รหัสสินค้า (Item ID)"</b> ร่วมกับอย่างน้อยหนึ่งกลุ่มข้อมูลต่อไปนี้:<br><br>
                                   <ul class="text-left text-xs list-disc pl-6 space-y-1 text-slate-600">
                                       <li><b>สต็อก:</b> คงเหลือ, ยอดคงเหลือ, Qty On Hand, พร้อมขาย</li>
                                       <li><b>ราคาขาย 3 ระดับ:</b> ราคากลาง, ราคาตัวแทน, ราคาในเครือ</li>
                                       <li><b>ราคาต้นทุน (แบบเดิม):</b> Cost, Unit Cost, ราคาต้นทุน</li>
                                   </ul><br>
                                   <span class="text-xs text-slate-500">ตัวอย่างหัวคอลัมน์ที่พบ: ${escapeHTML(sampleHeaders || 'ไม่พบข้อมูล')}</span>`,
                            customClass: { popup: 'rounded-2xl' }
                        });
                        return;
                    }

                    erpPreviewState = {
                        fileName: file.name,
                        erpTimestamp: globalTimestamp,
                        parsedSheets: parsedSheets,
                        selectedSheets: parsedSheets.map(s => s.name),
                        updateStock: true,
                        updatePrices: true,
                        updateCost: true,
                        searchQuery: '',
                        matchedToUpdate: [],
                        matchedUnchanged: [],
                        notFoundInSystem: [],
                        hasOnHand: false,
                        hasDirectPrices: false,
                        hasCost: false,
                        hasBranchData: false,
                        activeTab: 'update'
                    };

                    recomputeErpPreviewComparison();
                    erpPreviewState.activeTab = erpPreviewState.matchedToUpdate.length > 0
                        ? 'update'
                        : (erpPreviewState.matchedUnchanged.length > 0 ? 'unchanged' : 'notfound');

                    updateErpSyncSpinner('วิเคราะห์เสร็จสิ้น!', 'กำลังเปิดหน้าต่างตรวจสอบข้อมูล...', 100, 'เสร็จสมบูรณ์');
                    await yieldToBrowserFrame(30);
                    hideErpSyncSpinner();
                    renderErpStockPreviewModal(true);
                } catch (err) {
                    hideErpSyncSpinner();
                    console.error(err);
                    Swal.fire({
                        icon: 'error',
                        title: 'เกิดข้อผิดพลาดในการประมวลผลไฟล์',
                        text: err.message,
                        customClass: { popup: 'rounded-2xl' }
                    });
                }
            };
            reader.onerror = function() {
                hideErpSyncSpinner();
                Swal.fire({
                    icon: 'error',
                    title: 'ไม่สามารถอ่านไฟล์ได้',
                    text: 'เกิดข้อผิดพลาดในการอ่านไฟล์จากอุปกรณ์',
                    customClass: { popup: 'rounded-2xl' }
                });
            };
            reader.readAsArrayBuffer(file);
        };

        window.setErpPreviewTab = function(tab) {
            erpPreviewState.activeTab = tab;
            refreshErpPreviewModalBody();
        };

        window.toggleErpPreviewSheet = function(sheetName, checked) {
            const set = new Set(erpPreviewState.selectedSheets);
            if (checked) set.add(sheetName);
            else set.delete(sheetName);

            // ป้องกันการเอาออกหมดทุกชีต
            if (set.size === 0) {
                showToast('กรุณาเลือกอย่างน้อย 1 ชีตสาขา', 'warning');
                refreshErpPreviewModalBody();
                return;
            }
            erpPreviewState.selectedSheets = erpPreviewState.parsedSheets
                .filter(s => set.has(s.name))
                .map(s => s.name);
            recomputeErpPreviewComparison();
            refreshErpPreviewModalBody();
        };

        window.toggleErpPreviewOption = function(optKey, checked) {
            erpPreviewState[optKey] = !!checked;
            recomputeErpPreviewComparison();
            refreshErpPreviewModalBody();
        };

        window.onErpPreviewSearchInput = function(val) {
            erpPreviewState.searchQuery = String(val || '');
            refreshErpPreviewModalBody(true);
        };

        function formatErpMoney(num) {
            if (num === null || num === undefined || isNaN(num)) return '-';
            return '฿' + Number(num).toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        }

        function buildErpBranchPillsHtml(branchStocks, totalReserved, totalIncoming) {
            if (!Array.isArray(branchStocks) || branchStocks.length === 0) return '';
            const pills = branchStocks.map(b => {
                const qtyClass = b.onHand > 0 ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-slate-50 text-slate-400 border-slate-200';
                const extraTitle = `คงเหลือ ${b.onHand} | จอง ${b.reserved} | สั่งซื้อ ${b.incoming} | พร้อมขาย ${b.available}`;
                return `<span title="${escapeHTML(b.name + ': ' + extraTitle)}" class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold border ${qtyClass}">${escapeHTML(b.shortName)}: <b>${Number(b.onHand).toLocaleString()}</b></span>`;
            }).join('');
            let meta = '';
            if ((totalReserved && totalReserved > 0) || (totalIncoming && totalIncoming > 0)) {
                const parts = [];
                if (totalReserved > 0) parts.push(`<span class="text-amber-600">จอง ${Number(totalReserved).toLocaleString()}</span>`);
                if (totalIncoming > 0) parts.push(`<span class="text-sky-600">สั่งซื้อ ${Number(totalIncoming).toLocaleString()}</span>`);
                meta = `<div class="text-[9.5px] mt-0.5 space-x-1.5">${parts.join(' · ')}</div>`;
            }
            return `<div class="flex flex-wrap justify-end gap-1 mt-1">${pills}</div>${meta}`;
        }

        function buildErpDirectPriceRowHtml(label, colorClass, oldVal, erpVal, newVal, isChanged) {
            if (erpVal === null || erpVal === undefined) {
                return `<div class="text-[10px] text-slate-400">${label}: ${formatErpMoney(oldVal)} <span class="italic text-[9px]">(คงเดิม)</span></div>`;
            }
            if (!isChanged) {
                return `<div class="text-[10px] text-slate-500">${label}: <span class="font-mono">${formatErpMoney(newVal)}</span></div>`;
            }
            return `
                <div class="text-[10px] whitespace-nowrap">
                    <span class="font-semibold ${colorClass}">${label}:</span>
                    <span class="font-mono text-slate-400 line-through">${formatErpMoney(oldVal)}</span>
                    <i class="fa-solid fa-arrow-right text-[8px] text-slate-300 mx-0.5"></i>
                    <b class="font-mono ${colorClass}">${formatErpMoney(newVal)}</b>
                </div>`;
        }

        function buildErpPreviewModalInnerHtml() {
            const {
                fileName, erpTimestamp, parsedSheets, selectedSheets,
                updateStock, updatePrices, updateCost, searchQuery,
                matchedToUpdate, matchedUnchanged, notFoundInSystem,
                hasOnHand, hasDirectPrices, hasCost, hasBranchData, activeTab
            } = erpPreviewState;

            const totalErpItems = matchedToUpdate.length + matchedUnchanged.length + notFoundInSystem.length;
            const showDirectPriceCol = hasDirectPrices && updatePrices;
            const showLegacyCostCol = hasCost && !hasDirectPrices && updateCost;
            const showStockCol = hasOnHand && updateStock;
            const q = String(searchQuery || '').trim().toLowerCase();

            const filterByQuery = list => {
                if (!q) return list;
                return list.filter(it =>
                    String(it.id || '').toLowerCase().includes(q) ||
                    String(it.name || '').toLowerCase().includes(q)
                );
            };

            const colCount = 2 + (showStockCol ? 1 : 0) + (showDirectPriceCol ? 1 : 0) + (showLegacyCostCol ? 2 : 0) + (!showStockCol && !showDirectPriceCol && !showLegacyCostCol ? 1 : 0);

            let tableHeaders = `<tr><th class="p-2.5">รหัสสินค้า</th><th class="p-2.5">ชื่อสินค้า</th>`;
            if (showStockCol) {
                tableHeaders += `<th class="p-2.5 text-right">${activeTab === 'notfound' ? 'สต็อกใน ERP (คงเหลือ)' : 'สต็อกคงเหลือ (เดิม ➔ ใหม่)'}</th>`;
            }
            if (showDirectPriceCol) {
                tableHeaders += `<th class="p-2.5 text-right">ราคาขาย ERP (กลาง / ตัวแทน / ในเครือ)</th>`;
            }
            if (showLegacyCostCol) {
                tableHeaders += `<th class="p-2.5 text-right">ต้นทุน (เดิม ➔ ERP)</th><th class="p-2.5 text-right">ราคาขายใหม่ (A / B / C)</th>`;
            }
            if (!showStockCol && !showDirectPriceCol && !showLegacyCostCol) {
                tableHeaders += `<th class="p-2.5 text-center">สถานะ</th>`;
            }
            tableHeaders += `</tr>`;

            let tableRowsHtml = '';
            let rawList = activeTab === 'update' ? matchedToUpdate : (activeTab === 'unchanged' ? matchedUnchanged : notFoundInSystem);
            let currentList = filterByQuery(rawList);

            if (currentList.length === 0) {
                const emptyText = q
                    ? `ไม่พบรายการที่ตรงกับคำค้นหา "${escapeHTML(searchQuery)}"`
                    : (activeTab === 'update'
                        ? 'ข้อมูลในระบบตรงกับ ERP ทั้งหมดแล้ว ไม่มียอดที่ต้องปรับปรุง'
                        : (activeTab === 'unchanged' ? 'ไม่มีรายการที่ยอดตรงกัน' : 'ทุกรายการในไฟล์มีอยู่ในระบบครบถ้วน'));
                tableRowsHtml = `<tr><td colspan="${colCount}" class="py-8 text-center text-slate-400 text-xs">${emptyText}</td></tr>`;
            } else {
                const displayLimit = 120;
                tableRowsHtml = currentList.slice(0, displayLimit).map(it => {
                    if (activeTab === 'notfound') {
                        const stockTd = showStockCol ? `
                            <td class="p-2.5 text-right whitespace-nowrap">
                                <div class="font-mono font-bold text-slate-700">${it.erpQty !== null ? Number(it.erpQty).toLocaleString() : '-'}</div>
                                ${buildErpBranchPillsHtml(it.branchStocks, 0, 0)}
                            </td>` : '';
                        const priceTd = showDirectPriceCol ? `
                            <td class="p-2.5 text-right font-mono text-[10px] text-slate-600 whitespace-nowrap">
                                <div>กลาง: <b>${formatErpMoney(it.erpPriceA)}</b></div>
                                <div>ตัวแทน: <b>${formatErpMoney(it.erpPriceB)}</b></div>
                                <div>ในเครือ: <b>${formatErpMoney(it.erpPriceC)}</b></div>
                            </td>` : '';
                        const costTd = showLegacyCostCol ? `
                            <td class="p-2.5 text-right font-mono text-slate-700">${formatErpMoney(it.erpCost)}</td>
                            <td class="p-2.5 text-center"><span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">ไม่พบในระบบ</span></td>` : '';
                        const fallbackTd = (!showStockCol && !showDirectPriceCol && !showLegacyCostCol)
                            ? `<td class="p-2.5 text-center"><span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">ไม่พบในระบบ</span></td>` : '';
                        return `
                            <tr class="hover:bg-slate-50 transition border-b border-slate-100 text-xs">
                                <td class="p-2.5 font-mono text-rose-500 whitespace-nowrap">${escapeHTML(it.id)}</td>
                                <td class="p-2.5 font-medium text-slate-700">${escapeHTML(it.name)}</td>
                                ${stockTd}${priceTd}${costTd}${fallbackTd}
                            </tr>`;
                    }

                    // Tab update & unchanged
                    let stockTd = '';
                    if (showStockCol) {
                        if (it.hasOnHand) {
                            const diffBadge = it.stockDiff > 0
                                ? `<span class="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">+${it.stockDiff.toLocaleString()}</span>`
                                : (it.stockDiff < 0
                                    ? `<span class="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">${it.stockDiff.toLocaleString()}</span>`
                                    : (it.isBranchStockChanged
                                        ? `<span class="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-sky-50 text-sky-700 border border-sky-200">อัปเดตแยกสาขา</span>`
                                        : `<span class="text-[10px] text-slate-400 font-mono">ตรงกัน</span>`));
                            stockTd = `
                                <td class="p-2.5 text-right whitespace-nowrap align-top">
                                    <div>
                                        <span class="font-mono text-slate-400 text-[11px]">${it.currentStock.toLocaleString()}</span>
                                        <i class="fa-solid fa-arrow-right text-[9px] text-slate-300 mx-1"></i>
                                        <span class="font-mono font-bold text-blue-600">${it.newStock.toLocaleString()}</span>
                                        <span class="ml-1">${diffBadge}</span>
                                    </div>
                                    ${buildErpBranchPillsHtml(it.branchStocks, it.totalReserved, it.totalIncoming)}
                                </td>`;
                        } else {
                            stockTd = `<td class="p-2.5 text-right text-slate-400 italic">-</td>`;
                        }
                    }

                    let priceTd = '';
                    if (showDirectPriceCol) {
                        priceTd = `
                            <td class="p-2.5 text-right align-top space-y-0.5">
                                ${buildErpDirectPriceRowHtml('กลาง', 'text-blue-600', it.currentPriceA, it.erpPriceA, it.newPriceA, it.isPriceAChanged)}
                                ${buildErpDirectPriceRowHtml('ตัวแทน', 'text-emerald-600', it.currentPriceB, it.erpPriceB, it.newPriceB, it.isPriceBChanged)}
                                ${buildErpDirectPriceRowHtml('ในเครือ', 'text-orange-600', it.currentPriceC, it.erpPriceC, it.newPriceC, it.isPriceCChanged)}
                            </td>`;
                    }

                    let costTd = '';
                    if (showLegacyCostCol) {
                        if (it.hasCost) {
                            const cDiffBadge = it.costDiff > 0
                                ? `<span class="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">+${formatErpMoney(it.costDiff)}</span>`
                                : (it.costDiff < 0
                                    ? `<span class="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">${formatErpMoney(it.costDiff)}</span>`
                                    : `<span class="text-[10px] text-slate-400 font-mono">ตรงกัน</span>`);
                            costTd = `
                                <td class="p-2.5 text-right whitespace-nowrap">
                                    <div>
                                        <span class="font-mono text-slate-400 text-[11px]">${formatErpMoney(it.currentCost)}</span>
                                        <i class="fa-solid fa-arrow-right text-[9px] text-slate-300 mx-1"></i>
                                        <span class="font-mono font-bold text-emerald-600">${formatErpMoney(it.newCost)}</span>
                                    </div>
                                    <div class="mt-0.5">${cDiffBadge}</div>
                                </td>
                                <td class="p-2.5 text-right font-mono text-[10px] text-slate-500 whitespace-nowrap">
                                    <div>A (2.1x): <b class="text-indigo-600">${formatErpMoney(it.newPriceA)}</b></div>
                                    <div>B (1.7x): <span class="text-slate-600">${formatErpMoney(it.newPriceB)}</span></div>
                                    <div>C (1.3x): <span class="text-slate-600">${formatErpMoney(it.newPriceC)}</span></div>
                                </td>`;
                        } else {
                            costTd = `<td class="p-2.5 text-right text-slate-400 italic">-</td><td class="p-2.5 text-right text-slate-400 italic">-</td>`;
                        }
                    }

                    const fallbackTd = (!showStockCol && !showDirectPriceCol && !showLegacyCostCol)
                        ? `<td class="p-2.5 text-center text-slate-400 text-[11px]">ไม่ได้เลือกฟิลด์อัปเดต</td>` : '';

                    return `
                        <tr class="hover:bg-slate-50 transition border-b border-slate-100 text-xs">
                            <td class="p-2.5 font-mono text-slate-500 whitespace-nowrap align-top">${escapeHTML(it.id)}</td>
                            <td class="p-2.5 font-medium text-slate-800 align-top">${escapeHTML(it.name)}</td>
                            ${stockTd}${priceTd}${costTd}${fallbackTd}
                        </tr>`;
                }).join('');

                if (currentList.length > displayLimit) {
                    tableRowsHtml += `<tr><td colspan="${colCount}" class="p-2 text-center text-xs text-slate-400 italic bg-slate-50">...และอีก ${(currentList.length - displayLimit).toLocaleString()} รายการ${activeTab === 'update' ? ' (จะได้รับการอัปเดตทั้งหมด)' : ''}</td></tr>`;
                }
            }

            // ส่วนเลือกชีตสาขา (แสดงเมื่อมีหลายชีต หรือแสดงชื่อชีตเดี่ยว)
            let sheetSelectorHtml = '';
            if (parsedSheets.length > 1) {
                const sheetBtns = parsedSheets.map(sh => {
                    const checked = selectedSheets.includes(sh.name);
                    return `
                        <label class="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border cursor-pointer transition text-xs select-none ${checked ? 'bg-emerald-50 border-emerald-300 text-emerald-800 font-bold shadow-xs' : 'bg-white border-slate-200 text-slate-500 hover:bg-slate-50'}">
                            <input type="checkbox" ${checked ? 'checked' : ''} onchange="toggleErpPreviewSheet('${escapeForJS(sh.name)}', this.checked)" class="w-3.5 h-3.5 rounded text-emerald-600 focus:ring-emerald-500">
                            <span>${escapeHTML(sh.name)}</span>
                            <span class="text-[10px] px-1.5 py-0.5 rounded-full ${checked ? 'bg-emerald-200/70 text-emerald-800' : 'bg-slate-100 text-slate-500'}">${sh.uniqueCount.toLocaleString()}</span>
                        </label>`;
                }).join('');

                sheetSelectorHtml = `
                    <div class="bg-slate-50 border border-slate-200 rounded-2xl p-3 space-y-2">
                        <div class="flex flex-wrap items-center justify-between gap-2">
                            <span class="text-[11px] font-bold text-slate-700 flex items-center gap-1.5">
                                <i class="fa-solid fa-warehouse text-emerald-600"></i> เลือกชีตสาขาที่ต้องการนำเข้า (${selectedSheets.length}/${parsedSheets.length} สาขา)
                            </span>
                            <span class="text-[10px] text-slate-500">หน้าเบิก (POS) ยึดสต็อก <b>"เขาย้อย"</b> เป็นหลัก และแสดงแยกทั้ง 2 สาขาในแคตตาล็อก</span>
                        </div>
                        <div class="flex flex-wrap gap-2">${sheetBtns}</div>
                    </div>`;
            }

            // ตัวเลือกฟิลด์ที่จะอัปเดต
            const optionItems = [];
            if (hasOnHand) {
                optionItems.push(`
                    <label class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border cursor-pointer text-[11px] select-none ${updateStock ? 'bg-blue-50 border-blue-200 text-blue-800 font-semibold' : 'bg-white border-slate-200 text-slate-500'}">
                        <input type="checkbox" ${updateStock ? 'checked' : ''} onchange="toggleErpPreviewOption('updateStock', this.checked)" class="w-3.5 h-3.5 rounded text-blue-600">
                        <span>อัปเดตสต็อก (คงเหลือ${hasBranchData ? ' + แยกสาขา' : ''})</span>
                    </label>`);
            }
            if (hasDirectPrices) {
                optionItems.push(`
                    <label class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border cursor-pointer text-[11px] select-none ${updatePrices ? 'bg-indigo-50 border-indigo-200 text-indigo-800 font-semibold' : 'bg-white border-slate-200 text-slate-500'}">
                        <input type="checkbox" ${updatePrices ? 'checked' : ''} onchange="toggleErpPreviewOption('updatePrices', this.checked)" class="w-3.5 h-3.5 rounded text-indigo-600">
                        <span>อัปเดตราคาขาย (ราคากลาง / ตัวแทน / ในเครือ)</span>
                    </label>`);
            } else if (hasCost) {
                optionItems.push(`
                    <label class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border cursor-pointer text-[11px] select-none ${updateCost ? 'bg-amber-50 border-amber-200 text-amber-800 font-semibold' : 'bg-white border-slate-200 text-slate-500'}">
                        <input type="checkbox" ${updateCost ? 'checked' : ''} onchange="toggleErpPreviewOption('updateCost', this.checked)" class="w-3.5 h-3.5 rounded text-amber-600">
                        <span>อัปเดตต้นทุน (คำนวณ A/B/C อัตโนมัติ)</span>
                    </label>`);
            }

            const optionsBarHtml = optionItems.length > 0 ? `
                <div class="flex flex-wrap items-center justify-between gap-2 bg-emerald-50/70 border border-emerald-200/80 px-3 py-2 rounded-xl">
                    <div class="flex flex-wrap items-center gap-2">
                        <span class="text-[11px] font-bold text-emerald-800"><i class="fa-solid fa-sliders mr-1"></i>ข้อมูลที่จะอัปเดต:</span>
                        ${optionItems.join('')}
                    </div>
                    ${hasDirectPrices ? `<span class="text-[10px] text-emerald-700">* ช่องราคาที่ว่างใน ERP จะคงราคาเดิมไว้</span>` : ''}
                </div>` : '';

            return `
                <div class="space-y-3 text-left">
                    <div class="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100 text-xs">
                        <span class="text-slate-500 flex items-center gap-1.5">
                            <i class="fa-solid fa-file-excel text-emerald-600"></i> ไฟล์: <b class="text-slate-700">${escapeHTML(fileName)}</b>
                            ${erpTimestamp ? `<span class="ml-1 px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-medium"><i class="fa-regular fa-clock mr-1"></i>${escapeHTML(erpTimestamp)}</span>` : ''}
                        </span>
                        <span class="text-slate-500 font-mono text-[11px]">รหัสไม่ซ้ำรวม <b>${totalErpItems.toLocaleString()}</b> รายการ</span>
                    </div>

                    ${sheetSelectorHtml}
                    ${optionsBarHtml}

                    <!-- Metric Cards -->
                    <div class="grid grid-cols-3 gap-2 text-center">
                        <button type="button" onclick="setErpPreviewTab('update')" class="p-2.5 rounded-xl border transition-all ${activeTab === 'update' ? 'bg-blue-50 border-blue-300 ring-2 ring-blue-500/20' : 'bg-slate-50 border-slate-200 hover:bg-slate-100'}">
                            <div class="text-[11px] font-semibold text-slate-500">ต้องปรับปรุง</div>
                            <div class="text-lg font-extrabold text-blue-600 mt-0.5">${matchedToUpdate.length.toLocaleString()}</div>
                            <div class="text-[10px] text-slate-400">สต็อก/ราคา/สาขาเปลี่ยน</div>
                        </button>
                        <button type="button" onclick="setErpPreviewTab('unchanged')" class="p-2.5 rounded-xl border transition-all ${activeTab === 'unchanged' ? 'bg-emerald-50 border-emerald-300 ring-2 ring-emerald-500/20' : 'bg-slate-50 border-slate-200 hover:bg-slate-100'}">
                            <div class="text-[11px] font-semibold text-slate-500">ข้อมูลตรงอยู่แล้ว</div>
                            <div class="text-lg font-extrabold text-emerald-600 mt-0.5">${matchedUnchanged.length.toLocaleString()}</div>
                            <div class="text-[10px] text-slate-400">ไม่ต้องปรับ</div>
                        </button>
                        <button type="button" onclick="setErpPreviewTab('notfound')" class="p-2.5 rounded-xl border transition-all ${activeTab === 'notfound' ? 'bg-amber-50 border-amber-300 ring-2 ring-amber-500/20' : 'bg-slate-50 border-slate-200 hover:bg-slate-100'}">
                            <div class="text-[11px] font-semibold text-slate-500">ไม่พบในระบบ</div>
                            <div class="text-lg font-extrabold text-amber-600 mt-0.5">${notFoundInSystem.length.toLocaleString()}</div>
                            <div class="text-[10px] text-slate-400">จะข้ามรายการนี้</div>
                        </button>
                    </div>

                    <!-- Search Bar inside Preview -->
                    <div class="relative">
                        <i class="fa-solid fa-magnifying-glass text-slate-400 text-xs absolute left-3 top-1/2 -translate-y-1/2"></i>
                        <input id="erpPreviewSearchInput" type="text" value="${escapeHTML(searchQuery)}" oninput="onErpPreviewSearchInput(this.value)" placeholder="ค้นหารหัสสินค้า หรือชื่ออะไหล่ในตารางพรีวิว..." class="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-400">
                    </div>

                    <!-- Preview Table Container -->
                    <div class="border border-slate-200 rounded-2xl overflow-hidden shadow-sm bg-white">
                        <div class="max-h-64 overflow-y-auto">
                            <table class="w-full text-left border-collapse">
                                <thead class="sticky top-0 bg-slate-100 text-[11px] font-bold text-slate-600 uppercase border-b border-slate-200 z-10">
                                    ${tableHeaders}
                                </thead>
                                <tbody id="erpPreviewTableBody" class="divide-y divide-slate-100">
                                    ${tableRowsHtml}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    ${matchedToUpdate.length > 0 ? `
                        <div class="bg-amber-50 border border-amber-200 p-2.5 rounded-xl text-[11px] text-amber-800 flex items-start gap-2">
                            <i class="fa-solid fa-triangle-exclamation text-amber-600 text-sm mt-0.5"></i>
                            <div>
                                <b>คำยืนยัน:</b> การกดยืนยันจะปรับปรุงข้อมูลอะไหล่จำนวน <b>${matchedToUpdate.length.toLocaleString()} รายการ</b> ลงระบบทันที พร้อมบันทึกประวัติการปรับปรุงสต็อก
                            </div>
                        </div>` : ''}
                </div>`;
        }

        function refreshErpPreviewModalBody(keepSearchFocus = false) {
            const container = document.getElementById('erpPreviewModalRoot');
            if (!container) {
                renderErpStockPreviewModal(true);
                return;
            }
            const prevSelectionStart = keepSearchFocus && document.activeElement && document.activeElement.id === 'erpPreviewSearchInput'
                ? document.activeElement.selectionStart : null;

            container.innerHTML = buildErpPreviewModalInnerHtml();

            const confirmBtn = Swal.getConfirmButton();
            if (confirmBtn) {
                const count = erpPreviewState.matchedToUpdate.length;
                confirmBtn.innerHTML = count > 0
                    ? `<i class="fa-solid fa-cloud-arrow-up mr-1.5"></i> ยืนยันอัปเดตข้อมูล (${count.toLocaleString()} รายการ)`
                    : 'ปิดหน้าต่าง';
                confirmBtn.style.backgroundColor = count > 0 ? '#059669' : '#6b7280';
            }

            if (keepSearchFocus) {
                const inp = document.getElementById('erpPreviewSearchInput');
                if (inp) {
                    inp.focus();
                    const pos = prevSelectionStart !== null ? prevSelectionStart : inp.value.length;
                    try { inp.setSelectionRange(pos, pos); } catch (e) {}
                }
            }
        }

        function renderErpStockPreviewModal(openFresh = true) {
            if (!openFresh && document.getElementById('erpPreviewModalRoot')) {
                refreshErpPreviewModalBody();
                return;
            }

            const count = erpPreviewState.matchedToUpdate.length;
            const modalWidth = (erpPreviewState.hasDirectPrices || erpPreviewState.hasCost || erpPreviewState.hasBranchData) ? '960px' : '780px';

            Swal.fire({
                title: '<i class="fa-solid fa-file-circle-check text-emerald-600 mr-2"></i>ตรวจสอบข้อมูลจาก ERP',
                html: `<div id="erpPreviewModalRoot">${buildErpPreviewModalInnerHtml()}</div>`,
                width: modalWidth,
                showCancelButton: true,
                confirmButtonText: count > 0 ? `<i class="fa-solid fa-cloud-arrow-up mr-1.5"></i> ยืนยันอัปเดตข้อมูล (${count.toLocaleString()} รายการ)` : 'ปิดหน้าต่าง',
                cancelButtonText: 'ยกเลิก',
                confirmButtonColor: count > 0 ? '#059669' : '#6b7280',
                cancelButtonColor: '#94a3b8',
                showConfirmButton: true,
                reverseButtons: true,
                customClass: {
                    popup: 'rounded-3xl',
                    confirmButton: 'rounded-xl font-semibold !text-xs !py-2.5 !px-5',
                    cancelButton: 'rounded-xl font-semibold !text-xs !py-2.5 !px-5'
                }
            }).then(async (result) => {
                if (result.isConfirmed) {
                    if (erpPreviewState.matchedToUpdate.length > 0) {
                        await executeSyncErpStock(erpPreviewState.matchedToUpdate);
                    }
                }
            });
        }
        window.renderErpStockPreviewModal = renderErpStockPreviewModal;

        async function executeSyncErpStock(itemsToUpdate) {
            if (!itemsToUpdate || itemsToUpdate.length === 0) return;

            const totalItems = itemsToUpdate.length;
            showErpSyncSpinner(
                `กำลังอัปเดตข้อมูล ${totalItems.toLocaleString()} รายการ...`,
                'กำลังเตรียมข้อมูลและเชื่อมต่อฐานข้อมูล กรุณาอย่าปิดหน้าต่างนี้',
                5,
                'เตรียมข้อมูล'
            );
            await yieldToBrowserFrame(60);

            window.isBulkErpSyncing = true;
            try {
                const operator = (isLoggedIn && currentUser && currentUser.fullName) ? currentUser.fullName : 'สโตร์ (ERP Sync)';
                const nowTimestamp = Date.now();
                const erpSnapshotLabel = erpPreviewState.erpTimestamp || new Date().toLocaleString('th-TH');
                const selectedSheets = Array.isArray(erpPreviewState.selectedSheets) ? erpPreviewState.selectedSheets : [];
                const allProducts = (typeof db !== 'undefined' && Array.isArray(db.products)) ? db.products : [];

                const indexMap = new Map();
                allProducts.forEach((p, idx) => {
                    if (p && p.id !== undefined && p.id !== null) {
                        indexMap.set(String(p.id).trim(), idx);
                    }
                });

                // 1. อัปเดตลง memory db และรวบรวมดัชนีรายการที่เปลี่ยน (แบ่งส่งทีละชุด ป้องกันเว็บค้าง/เมมโมรีเต็ม)
                const modifiedIndices = [];
                let directCostUpdatedCount = 0;
                let directPriceUpdatedCount = 0;
                let directStockChangedCount = 0;
                let directBranchUpdatedCount = 0;

                itemsToUpdate.forEach(it => {
                    const pIdx = indexMap.get(String(it.id).trim());
                    if (pIdx === undefined || pIdx < 0) return;
                    const prod = allProducts[pIdx];

                    if (it.hasDirectPrices) {
                        let anyPUpdated = false;
                        if (it.erpPriceA !== null && it.erpPriceA !== undefined && !isNaN(it.erpPriceA)) {
                            prod.price_a = it.newPriceA;
                            if (it.isPriceAChanged) anyPUpdated = true;
                        }
                        if (it.erpPriceB !== null && it.erpPriceB !== undefined && !isNaN(it.erpPriceB)) {
                            prod.price_b = it.newPriceB;
                            if (it.isPriceBChanged) anyPUpdated = true;
                        }
                        if (it.erpPriceC !== null && it.erpPriceC !== undefined && !isNaN(it.erpPriceC)) {
                            prod.price_c = it.newPriceC;
                            if (it.isPriceCChanged) anyPUpdated = true;
                        }
                        if (anyPUpdated) directPriceUpdatedCount++;
                    } else if (it.hasCost && it.newCost !== null && !isNaN(it.newCost)) {
                        prod.cost = it.newCost;
                        prod.price_a = it.newPriceA;
                        prod.price_b = it.newPriceB;
                        prod.price_c = it.newPriceC;
                        directCostUpdatedCount++;
                    }

                    if (it.hasOnHand && it.newStock !== null && !isNaN(it.newStock)) {
                        prod.stock_qty = it.newStock;
                        if (it.isStockChanged) directStockChangedCount++;

                        if (Array.isArray(it.branchStocks) && it.branchStocks.length > 0) {
                            prod.branch_stocks = it.branchStocks;
                            directBranchUpdatedCount++;
                        }
                    }

                    prod.erp_updated_at = erpSnapshotLabel;
                    modifiedIndices.push(pIdx);
                });

                // 2. อัปเดตไปยัง Firebase Realtime Database แบบแบ่งเป็นชุดย่อย (Batch ละ 120 รายการ) เพื่อความลื่นไหลไม่กินแรม
                try {
                    if (typeof firebase !== 'undefined' && firebase.database) {
                        const CHUNK_SIZE = 120;
                        const totalBatches = Math.max(1, Math.ceil(modifiedIndices.length / CHUNK_SIZE));
                        for (let b = 0; b < modifiedIndices.length; b += CHUNK_SIZE) {
                            const slice = modifiedIndices.slice(b, b + CHUNK_SIZE);
                            const batchObj = {};
                            for (let k = 0; k < slice.length; k++) {
                                const pIdx = slice[k];
                                // ล้างค่า undefined ที่ Firebase ไม่รองรับ
                                batchObj[String(pIdx)] = JSON.parse(JSON.stringify(allProducts[pIdx]));
                            }
                            const doneCount = Math.min(b + slice.length, modifiedIndices.length);
                            const batchNum = Math.floor(b / CHUNK_SIZE) + 1;
                            const pct = 10 + Math.round((doneCount / Math.max(1, modifiedIndices.length)) * 65);
                            updateErpSyncSpinner(
                                `กำลังบันทึกข้อมูลลงฐานข้อมูล...`,
                                `ชุดที่ ${batchNum}/${totalBatches} (${doneCount.toLocaleString()} / ${modifiedIndices.length.toLocaleString()} รายการ)`,
                                pct,
                                'กำลังอัปเดต Firebase'
                            );
                            await firebase.database().ref('appData/products').update(batchObj);
                            await yieldToBrowserFrame(20);
                        }

                        if (typeof currentLastUpdated !== 'undefined') {
                            currentLastUpdated = nowTimestamp;
                        }
                        await firebase.database().ref('appData/lastUpdated').set(nowTimestamp);
                    }
                } catch (fbErr) {
                    console.warn("Direct Firebase chunked update warning:", fbErr);
                }

                // บันทึก LocalStorage Cache เพียงครั้งเดียวหลังจบชุดทั้งหมด
                updateErpSyncSpinner(
                    'กำลังอัปเดตแคชและหน้าจอ...',
                    'กำลังจัดเก็บข้อมูลไว้บนเครื่อง',
                    80,
                    'อัปเดตแคชในเครื่อง'
                );
                await yieldToBrowserFrame(20);
                if (typeof invalidateLocalCacheNow === 'function') {
                    invalidateLocalCacheNow();
                } else {
                    try {
                        if (typeof LS_CACHE_KEY !== 'undefined') {
                            localStorage.setItem(LS_CACHE_KEY, JSON.stringify({
                                data: db,
                                lastUpdated: nowTimestamp
                            }));
                        }
                    } catch (e) {}
                }

                // 3. ส่งไปยัง Google Apps Script เพื่อบันทึกลง Google Sheets และ Transactions (จำกัดเวลารอไม่ให้ค้างนานเกิน 20 วินาที)
                updateErpSyncSpinner(
                    'กำลังซิงค์ข้อมูลลง Google Sheets...',
                    'Firebase อัปเดตแล้ว กำลังบันทึกประวัติลง Google Sheets',
                    88,
                    'ซิงค์ Google Sheets'
                );
                await yieldToBrowserFrame(20);

                let resData = null;
                let bgSheetPending = false;
                try {
                    const branchSummary = selectedSheets.length > 0 ? ` [${selectedSheets.map(getErpShortBranchName).join('+')}]` : '';
                    const payload = {
                        requester: operator,
                        department: 'สโตร์ (อัปเดต ERP)',
                        erpTimestamp: erpSnapshotLabel,
                        selectedSheets: selectedSheets,
                        note: `อัปเดตข้อมูลจากไฟล์ ERP${branchSummary} (${itemsToUpdate.length} รายการ)${erpPreviewState.erpTimestamp ? ' ณ ' + erpPreviewState.erpTimestamp : ''}`,
                        items: itemsToUpdate.map(it => ({
                            id: it.id,
                            hasOnHand: it.hasOnHand,
                            newQty: it.hasOnHand ? it.newStock : null,
                            currentStock: it.currentStock,
                            diff: it.hasOnHand ? it.stockDiff : 0,
                            branchStocks: (it.hasOnHand && Array.isArray(it.branchStocks) && it.branchStocks.length > 0) ? it.branchStocks : null,
                            hasDirectPrices: !!it.hasDirectPrices,
                            newPriceA: (it.hasDirectPrices && it.erpPriceA !== null) ? it.newPriceA : null,
                            newPriceB: (it.hasDirectPrices && it.erpPriceB !== null) ? it.newPriceB : null,
                            newPriceC: (it.hasDirectPrices && it.erpPriceC !== null) ? it.newPriceC : null,
                            hasCost: it.hasCost,
                            newCost: it.hasCost ? it.newCost : null,
                            currentCost: it.currentCost,
                            costDiff: it.hasCost ? it.costDiff : 0
                        }))
                    };

                    const fetchPromise = fetch(API_URL, {
                        method: 'POST',
                        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                        body: JSON.stringify({ action: 'syncErpStock', payload: payload })
                    }).then(r => r.json());

                    const timeoutPromise = new Promise(resolve => setTimeout(() => resolve({ __timeout: true }), 20000));
                    const raceResult = await Promise.race([fetchPromise, timeoutPromise]);
                    if (raceResult && raceResult.__timeout) {
                        bgSheetPending = true;
                    } else {
                        resData = raceResult;
                    }
                } catch (apiErr) {
                    console.warn("API_URL background sync warning:", apiErr);
                }

                updateErpSyncSpinner('อัปเดตเสร็จสมบูรณ์!', 'กำลังรีเฟรชหน้าจอแสดงผล...', 100, 'เสร็จสิ้น');
                await yieldToBrowserFrame(40);

                // รีเฟรชหน้าจอเพียงครั้งเดียวอย่างเบาๆ
                if (typeof updateAllViews === 'function') {
                    updateAllViews();
                } else if (typeof renderCatalog === 'function') {
                    renderCatalog();
                }

                hideErpSyncSpinner();

                const costCount = (resData && resData.data && resData.data.costUpdatedCount !== undefined)
                    ? resData.data.costUpdatedCount : directCostUpdatedCount;
                const priceCount = (resData && resData.data && resData.data.priceUpdatedCount !== undefined)
                    ? resData.data.priceUpdatedCount : directPriceUpdatedCount;
                const stockCount = (resData && resData.data && resData.data.stockChangedCount !== undefined)
                    ? resData.data.stockChangedCount : directStockChangedCount;
                const txId = (resData && resData.data && resData.data.transaction_id)
                    ? resData.data.transaction_id : null;

                let detailsList = `<li>ปรับปรุงรายการอะไหล่รวม: <b class="text-emerald-600">${itemsToUpdate.length.toLocaleString()} รายการ</b></li>`;
                if (selectedSheets.length > 0) {
                    detailsList += `<li>สาขาที่นำเข้า: <b class="text-slate-700">${escapeHTML(selectedSheets.join(', '))}</b></li>`;
                }
                if (stockCount > 0) {
                    detailsList += `<li>รายการที่สต็อกคงเหลือเปลี่ยน: <b class="text-blue-600">${stockCount.toLocaleString()} รายการ</b></li>`;
                }
                if (directBranchUpdatedCount > 0) {
                    detailsList += `<li>บันทึกยอดแยกสาขาแล้ว: <b class="text-teal-600">${directBranchUpdatedCount.toLocaleString()} รายการ</b></li>`;
                }
                if (priceCount > 0) {
                    detailsList += `<li>รายการที่อัปเดตราคาขาย (กลาง/ตัวแทน/ในเครือ): <b class="text-indigo-600">${priceCount.toLocaleString()} รายการ</b></li>`;
                }
                if (costCount > 0) {
                    detailsList += `<li>รายการที่อัปเดตราคาต้นทุนและคำนวณราคาขายใหม่: <b class="text-amber-600">${costCount.toLocaleString()} รายการ</b></li>`;
                }
                if (txId) {
                    detailsList += `<li>บันทึกประวัติ Transaction: <span class="font-mono font-bold text-slate-700">${escapeHTML(txId)}</span></li>`;
                } else if (bgSheetPending) {
                    detailsList += `<li class="text-slate-500">ข้อมูลบนเว็บอัปเดตครบแล้ว (Google Sheets กำลังทยอยบันทึกเบื้องหลัง)</li>`;
                }

                await Swal.fire({
                    icon: 'success',
                    title: 'อัปเดตข้อมูลสำเร็จ!',
                    html: `
                        <div class="text-left text-xs space-y-2 text-slate-600">
                            <p class="font-bold text-slate-800 text-sm">ระบบได้ปรับปรุงข้อมูลสต็อกและราคาจาก ERP เรียบร้อยแล้ว</p>
                            <ul class="list-disc pl-5 space-y-1">
                                ${detailsList}
                            </ul>
                        </div>`,
                    confirmButtonColor: '#059669',
                    confirmButtonText: 'ตกลง',
                    customClass: {
                        popup: 'rounded-2xl',
                        confirmButton: 'rounded-xl font-semibold !text-xs !py-2 !px-4'
                    }
                });
            } catch (err) {
                hideErpSyncSpinner();
                console.error(err);
                Swal.fire({
                    icon: 'error',
                    title: 'เกิดข้อผิดพลาด',
                    text: err.message || 'ไม่สามารถติดต่อเซิร์ฟเวอร์ได้',
                    customClass: { popup: 'rounded-2xl' }
                });
            } finally {
                window.isBulkErpSyncing = false;
            }
        }
        window.executeSyncErpStock = executeSyncErpStock;
