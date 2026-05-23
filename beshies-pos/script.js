// ================================
// Beshies POS - script.js
// NOTE: This file was rewritten to remove a broken template literal / injected HTML
// that caused syntax errors near handlePrint().
// ================================

let cart = [];
let currentCustomer = { name: "Walk-in Customer" };

let customers = [];
let inventory = [];
let transactions = [];

// --- INVENTORY HISTORY STATE (FIX: prevent ReferenceError) ---
let inventoryHistory = [];
let inventoryHistoryLoaded = false;







async function apiFetch(endpoint, { method = 'GET', body = null } = {}) {

  const base = '/beshies-pos/backend/api';

  let url;

  if (endpoint.includes('?')) {

    const [file, query] = endpoint.split('?');

    url = `${base}/${file}.php?${query}`;

  } else {

    url = `${base}/${endpoint}.php`;
  }

  const options = {
    method,
    headers: {}
  };

  if (body && method !== 'GET') {
    options.headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(body);
  }

  const res = await fetch(url, options);

  const text = await res.text();

  console.log('URL:', url);
  console.log('RESPONSE:', text);

  return JSON.parse(text);
}
async function loadAllInitialData() {

  const inv = await apiFetch('inventory');

  inventory = inv.data || [];

  inventory = inventory.map(x => ({
    name: x.name,
    qty: x.qty,
    dateAdded: x.dateAdded || x.created_at || undefined,
  }));

  const cust = await apiFetch('customers');
  customers = cust.data || [];

  // SALES (FIXED: includes id + safe items parsing)
  const sales = await apiFetch('sales');

  transactions = (sales.data || []).map(t => ({
    id: t.id, // ✅ IMPORTANT FIX
    date: t.date || t.created_at || new Date().toLocaleString(),
    customer: t.customer_name || t.customer,
    total: Number(t.total),
    payment: Number(t.payment),
    change: Number(t.change),
    staff: t.staff_name || 'Unknown',

    // ✅ FIX: safe JSON parsing
    items: typeof t.items === 'string'
      ? JSON.parse(t.items)
      : (t.items || []),

    isHistory: true,
  }));
}


async function checkLogin() {

  const user = document.getElementById('loginUser').value.trim();
  const pass = document.getElementById('loginPass').value.trim();

  if (!user || !pass) {
    alert('Enter username and password!');
    return;
  }

  try {

    const res = await apiFetch('staff_login', {
      method: 'POST',
      body: {
        username: user,
        password: pass
      }
    });

    console.log("LOGIN RESPONSE:", res);

    // HANDLE LOGIN FAILURE
    if (!res || res.success === false) {

      document.getElementById('loginError').style.display = 'block';

      alert(res?.error || 'Login failed');

      return;
    }

    const staff = res?.data?.staff;

    if (!staff) {

      document.getElementById('loginError').style.display = 'block';

      alert('Invalid server response');

      return;
    }

    // SAVE SESSION
    localStorage.setItem('currentStaff', staff.name);
    localStorage.setItem('currentStaffId', staff.id);
    localStorage.setItem('currentStaffUsername', staff.username);

    // HIDE LOGIN
    document.getElementById('login-overlay').style.display = 'none';
    document.getElementById('loginError').style.display = 'none';

    // ✅ IMPORTANT FIX
    // Reload ALL backend data after login
    await loadAllInitialData();

    // Refresh UI
    renderInventory();
    renderHistory();
    renderCustomerDatabase();
    disableUnavailableUI();

    // OPTIONAL
    updateCartUI();

    console.log('Inventory:', inventory);
    console.log('Customers:', customers);
    console.log('Transactions:', transactions);

    alert(`Welcome ${staff.name}!`);

  } catch (e) {

    console.error("LOGIN ERROR:", e);

    document.getElementById('loginError').style.display = 'block';

    alert("Cannot connect to server");
  }
}

function showSignup() {
  document.getElementById('login-overlay').style.display = 'none';
  document.getElementById('signup-overlay').style.display = 'flex';
}

function backToLogin() {
  document.getElementById('signup-overlay').style.display = 'none';
  document.getElementById('login-overlay').style.display = 'flex';
  document.getElementById('signupName').value = '';
  document.getElementById('signupPass').value = '';
}

async function registerStaff() {
  const name = document.getElementById('signupName').value.trim();
  const password = document.getElementById('signupPass').value.trim();

  if (!name || !password) {
    alert('Please fill all fields!');
    return;
  }

  if (password.length < 4) {
    alert('Password must be at least 4 characters!');
    return;
  }

  try {
    await apiFetch('staff_signup', {
      method: 'POST',
      auth: false,
      body: {
        username: name,
        name: name,
        password: password
      },
    });

    alert('Staff account created successfully!');
    document.getElementById('signupName').value = '';
    document.getElementById('signupPass').value = '';
    backToLogin();
  } catch (e) {
    alert(e.message || 'Signup failed!');
  }
}

function logout() {

  if (!confirm('Logout from Beshies POS?')) return;

  // CLEAR RUNTIME DATA
  cart = [];
  customers = [];
  inventory = [];
  transactions = [];
  inventoryHistory = [];

  // RESET LOAD FLAGS
  inventoryHistoryLoaded = false;

  // CLEAR LOCAL STORAGE
  localStorage.removeItem('currentStaff');
  localStorage.removeItem('currentStaffId');
  localStorage.removeItem('currentStaffUsername');

  // RESET UI INPUTS
  document.getElementById('loginUser').value = '';
  document.getElementById('loginPass').value = '';

  // RESET CART UI
  updateCartUI();

  // CLEAR INVENTORY TABLE
  const inventoryBody = document.getElementById('inventoryBody');
  if (inventoryBody) {
    inventoryBody.innerHTML = '';
  }

  // CLEAR RECEIPT HISTORY TABLE
  const receiptBody = document.getElementById('receiptTableBody');
  if (receiptBody) {
    receiptBody.innerHTML = '';
  }

  // CLEAR CUSTOMER DATABASE TABLE
  const customerBody = document.getElementById('customerDatabaseBody');
  if (customerBody) {
    customerBody.innerHTML = '';
  }

  // RESET TOTAL SALES DISPLAY
  const grandTotal = document.getElementById('grandTotalDisplay');
  if (grandTotal) {
    grandTotal.innerText = 'Total Sales: ₱0.00';
  }

  // CLOSE RECEIPT MODAL IF OPEN
  const receiptModal = document.getElementById('receiptModal');
  if (receiptModal) {
    receiptModal.style.display = 'none';
  }

  // SHOW LOGIN SCREEN
  document.getElementById('login-overlay').style.display = 'flex';

  console.log('User logged out successfully.');
}

function showView(viewId, element) {

  document.querySelectorAll('.view-section')
    .forEach(v => v.classList.remove('active'));

  document.querySelectorAll('.nav-item')
    .forEach(n => n.classList.remove('active'));

  const target = document.getElementById(viewId);

  if (target) target.classList.add('active');
  if (element) element.classList.add('active');

  // LOAD VIEWS
  if (viewId === 'inventory') {
    renderInventory();
  }

  if (viewId === 'receipts') {
    renderHistory();
  }

  if (viewId === 'customers') {
    renderCustomers();
  }

  if (viewId === 'customerDatabase') {
    renderCustomerDatabase();
  }

  // ✅ ADD THIS BACK
  if (viewId === 'inventoryReport') {
    setTimeout(() => {
      generateInventoryReport('daily');
    }, 0);
  }
}


function saveCustomerInfo() {

  const nameInput = document.getElementById('custName');
  const phoneInput = document.getElementById('custPhone');
  const addressInput = document.getElementById('custAddress');
  const name = nameInput.value.trim();
  const phone = phoneInput.value.trim();
  const address = addressInput.value.trim();

  // =========================
  // NAME VALIDATION
  // =========================

  if (!name) {
    return alert(
      'Enter a name, Beshie!'
    );
  }

  // =========================
  // PHONE VALIDATION
  // =========================

  if (!/^09\d{9}$/.test(phone)) {
    return alert(
      'Enter a valid 11-digit Philippine phone number!'
    );
  }

  // =========================
  // GENERATE TRANSACTION ID
  // =========================

  currentTransactionId = generateTransactionId();

  // SHOW IN REGISTER PAGE

  document.getElementById('registerTxnId').innerText = currentTransactionId;

  // =========================
  // SAVE CUSTOMER
  // =========================

  currentCustomer = {
    name,
    phone,
    address,
    transaction_id:
      currentTransactionId
  };

  // =========================
  // PREVENT DUPLICATES
  // =========================

  if (
    !customers.find(
      c => c.name === name
    )
  ) {

    customers.push(
      currentCustomer
    );
  }

  // =========================
  // SAVE TO DATABASE
  // =========================

  apiFetch('customers_add', {

    method: 'POST',
    body: {
      name: currentCustomer.name,
      phone: currentCustomer.phone,
      address: currentCustomer.address,
      transaction_id:currentTransactionId
    }

  }).catch((e) => {

    alert(
      e?.message
      || 'Customer register failed'
    );
  });

  // =========================
  // UPDATE SALES SCREEN
  // =========================

  document.getElementById(
    'currentCustDisp'
  ).innerText =
    `Customer: ${name}`;

  // OPTIONAL TXN DISPLAY

  const txnDisplay =
    document.getElementById(
      'currentTxnId'
    );

  if (txnDisplay) {

    txnDisplay.innerText =
      currentTransactionId;
  }

  // =========================
  // SUCCESS MESSAGE
  // =========================

  alert(
    `Customer Registered!\nTransaction ID:\n${currentTransactionId}`
  );

  // =========================
  // CLEAR INPUTS
  // =========================

  nameInput.value = '';
  phoneInput.value = '';
  addressInput.value = '';
  nameInput.focus();

  // =========================
  // GO TO SALES
  // =========================

  showView(
    'sales',
    document.querySelector(
      '.nav-item:nth-child(2)'
    )
  );
}

function isAvailable(name) {
  const item = inventory.find(i => i.name.toLowerCase().trim() === String(name).toLowerCase().trim());
  return item && item.qty > 0;
}


function disableUnavailableUI() {
  document.querySelectorAll('[data-name]').forEach(el => {
    const name = el.getAttribute('data-name');
    if (!isAvailable(name)) el.classList.add('not-available');
    else el.classList.remove('not-available');
  });
}

function addToCart(item, price, invLink = null) {

  const existing = cart.find(i => i.item === item);

  if (existing) {

    existing.qty = (existing.qty || 0) + 1;
    existing.totalPrice = existing.price * existing.qty;

  } else {

    cart.push({
      item,
      price: Number(price),
      qty: 1,
      totalPrice: Number(price),
      invLink
    });
  }

  updateCartUI();
}

let selectedService = '';
let selectedPrice = 0;

function openKgModal(service, price) {
  selectedService = service;
  selectedPrice = price;

  document.getElementById('serviceName').innerText = service;
  document.getElementById('pricePerKg').innerText = price;

  document.getElementById('kgInput').value = 1;
  updateKgTotal();
  document.getElementById('kgModal').classList.add('show');
}

function closeKgModal() {
  document.getElementById('kgModal').classList.remove('show');
}

function updateKgTotal() {
  let kg = parseFloat(document.getElementById('kgInput').value);
  if (isNaN(kg) || kg <= 0) kg = 1;

  const baseKg = 7;
  const basePrice = selectedPrice;

  const total = kg <= baseKg ? basePrice : basePrice + (kg - baseKg) * 10;
  document.getElementById('kgTotal').innerText = total.toFixed(2);
}

function confirmKg() {
  let kg = parseFloat(document.getElementById('kgInput').value);
  if (isNaN(kg) || kg <= 0) {
    alert('Enter valid KG');
    return;
  }

  const baseKg = 7;
  const basePrice = selectedPrice;
  const total = kg <= baseKg ? basePrice : basePrice + (kg - baseKg) * 10;

  cart.push({
    item: `${selectedService} (${kg}kg Total)`,
    price: total,
  });

  updateCartUI();
  closeKgModal();
}

function openDetergentModal() {
  document.getElementById('detergentModal').classList.add('show');
}
function closeDetergentModal() {
  document.getElementById('detergentModal').classList.remove('show');
}
function selectDetergent(name, price) {
  addToCart(name, price, name);
  closeDetergentModal();
}

function openFabconModal() {
  document.getElementById('fabconModal').classList.add('show');
}
function closeFabconModal() {
  document.getElementById('fabconModal').classList.remove('show');
}
function selectFabcon(name, price) {
  addToCart(name, price, name);
  closeFabconModal();
}

function updateCartUI() {

  const list = document.getElementById('cartList');
  const totalDisp = document.getElementById('totalDisplay');

  list.innerHTML = '';

  let total = 0;

  if (cart.length === 0) {

    list.innerHTML =
      '<p class="empty-cart">Beshie, add some items!</p>';

  } else {

    cart.forEach((i, idx) => {

      const qty = i.qty || 1;

      const itemTotal =
        i.totalPrice || (i.price * qty);

      total += itemTotal;

      list.innerHTML += `
        <div class="total-row"
          style="font-size:14px; font-weight:normal;">

          <span>
            ${i.item} x ${qty}
          </span>

          <span>
            ₱${itemTotal.toFixed(2)}

            <button
              onclick="removeFromCart(${idx})"
              style="border:none;
                     background:none;
                     cursor:pointer;">
              ❌
            </button>
          </span>

        </div>
      `;
    });
  }

  totalDisp.innerText = `₱${total.toFixed(2)}`;
}

function removeFromCart(idx) {
  cart.splice(idx, 1);
  updateCartUI();
}

function processTransaction() {
  if (cart.length === 0) return alert('Cart is empty!');

  const originalLength = cart.length;

  cart = cart.filter(cartItem => {
    if (cartItem.invLink) return isAvailable(cartItem.invLink);
    return true;
  });

  if (cart.length !== originalLength) {
    alert('⚠️ Some items were removed because they are out of stock.');
  }

  if (cart.length === 0) {
    return alert('⚠️ No available items to process!');
  }

  const total = cart.reduce((sum, i) => {
  const qty = i.qty || 1;
  return sum + (i.totalPrice || (i.price * qty));
}, 0);

  showReceipt({
    date: new Date().toLocaleString(),
    customer: currentCustomer.name || 'Walk-in Customer',
    items: [...cart],
    total,
  });
}

function calculateChange() {
  const totalText = document.getElementById('slipTotal').innerText;
  const paymentInput = document.getElementById('slipPayment');
  const paymentText = document.getElementById('slipPaymentText');

  const total = parseFloat(totalText.replace(/[^\d.]/g, '')) || 0;
  const payment = parseFloat(paymentInput.value) || 0;

  const change = payment >= total ? payment - total : 0;

  document.getElementById('slipChange').innerText = '₱' + change.toFixed(2);
  if (paymentInput.style.display !== 'none') paymentText.innerText = '₱' + payment.toFixed(2);
}

function clearCart() {
  if (cart.length === 0) return;
  if (!confirm('Clear current order?')) return;

  cart = [];
  updateCartUI();

  const paymentInput = document.getElementById('slipPayment');
  const paymentText = document.getElementById('slipPaymentText');
  const changeEl = document.getElementById('slipChange');

  if (paymentInput) paymentInput.value = '';
  if (paymentText) paymentText.innerText = '₱0.00';
  if (changeEl) changeEl.innerText = '₱0.00';
}

function resetPOS() {
  cart = [];
  updateCartUI();

  currentCustomer = { name: 'Walk-in Customer' };
  document.getElementById('currentCustDisp').innerText = 'Customer: Walk-in Customer';

  document.getElementById('receiptModal').style.display = 'none';

  const paymentInput = document.getElementById('slipPayment');
  const paymentText = document.getElementById('slipPaymentText');
  const changeEl = document.getElementById('slipChange');

  if (paymentInput) paymentInput.value = '';
  if (paymentText) paymentText.innerText = '₱0.00';
  if (changeEl) changeEl.innerText = '₱0.00';
}

// --- INVENTORY LOGIC ---
function renderInventory() {
  const body = document.getElementById('inventoryBody');
  if (!body) return;

  body.innerHTML = '';

  inventory.forEach((item, idx) => {
    const isLow = item.qty <= 10;
    const rowClass = isLow ? 'stock-critical-row' : '';

    const statusHTML = isLow
      ? '<span class="warning-badge">⚠️ LOW STOCK</span>'
      : '<span style="color:var(--green-ok); font-weight:bold;">✅ HEALTHY</span>';

    let dateAdded = item.dateAdded;
    if (!dateAdded) {
      dateAdded = new Date().toLocaleString();
      item.dateAdded = dateAdded;
    }

    body.innerHTML += `
      <tr class="${rowClass}">
        <td><strong>${item.name}</strong></td>
        <td>${item.qty}</td>
        <td>${statusHTML}</td>
        <td>
          <button class="btn-clear" style="padding:5px 10px; width:auto;" onclick="deleteInv(${idx})">🗑️</button>
        </td>
        <td>${dateAdded}</td>
      </tr>`;
  });
}

function getCurrentStaff() {
  // Prefer the real staff name stored during login.
  // Your current login stores localStorage.currentStaff = user
  // which may be just a username; still better than 'Unknown'.
  return localStorage.getItem('currentStaff') || 'Unknown';
}

function getStaffDisplayName() {
  // Receipt expects a human-readable value.
  // If currentStaff is an email/username, this keeps it as-is.
  return getCurrentStaff();
}


async function addInventoryItem() {
  const nameInput = document.getElementById('invItemName');
  const qtyInput = document.getElementById('invItemQty');

  const name = nameInput.value.trim();
  const qty = parseInt(qtyInput.value);
    const staff = getCurrentStaff();
  const staffId = Number(localStorage.getItem('currentStaffId') || 0);



  if (!name || isNaN(qty) || qty <= 0) {

    alert('Invalid input!');
    return;
  }

  try {
    const res = await apiFetch('inventory_add', {
      method: 'POST',
      body: { name, qty, staff_name: staff, staff_id: staffId }
    });

    if (!res || res.success === false) {
      alert(res?.error || 'Inventory add failed');
      return;
    }

    // refresh from DB
    await loadAllInitialData();
    renderInventory();
    disableUnavailableUI();
  } catch (e) {
    alert(e?.message || 'Inventory add failed');
  }

  nameInput.value = '';
  qtyInput.value = '';
}


async function deleteInv(index) {
  const item = inventory[index];
  const staff = getCurrentStaff();

  if (!confirm(`Delete ${item.name}?`)) return;

  try {
    const staffId = Number(localStorage.getItem('currentStaffId') || 0);
    const res = await apiFetch('inventory_delete', {
      method: 'POST',
      body: { name: item.name, staff_name: staff, staff_id: staffId }
    });

    if (!res || res.success === false) {
      alert(res?.error || 'Inventory delete failed');
      return;
    }

    await loadAllInitialData();
    renderInventory();
    disableUnavailableUI();
  } catch (e) {
    alert(e?.message || 'Inventory delete failed');
  }
}


async function ensureInventoryHistoryLoaded({ force = false, type = null } = {}) {
  if (inventoryHistoryLoaded && !force) return;

  console.log('[inventory] ensureInventoryHistoryLoaded()', { force, type });

  try {
    const query = type ? `?type=${encodeURIComponent(type)}` : '';
    const res = await apiFetch(`inventory_history${query}`, { method: 'GET' });
    console.log('[inventory] inventory_history response:', res);

    if (!res || res.success !== true) {
      console.error('[inventory] inventory_history API returned failure:', res);
      alert(res?.error || 'Failed to load inventory history');
      inventoryHistory = [];
      inventoryHistoryLoaded = true;
      return;
    }

    inventoryHistory = (res.data || []).map(r => ({
      name: r.name,
      qty: Number(r.qty_delta ?? 0),
      action: r.action,
      staff: r.staff ?? r.staff_name ?? 'Unknown',
      date: r.created_at,
      created_at: r.created_at,
    }));

    console.log('[inventory] loaded history rows:', inventoryHistory.length);
    inventoryHistoryLoaded = true;
  } catch (e) {
    console.error('[inventory] inventory_history load exception:', e);
    alert('Failed to load inventory history (check console).');
    inventoryHistory = [];
    inventoryHistoryLoaded = true;
  }
}

async function generateInventoryReport(type, el = null) {

  await ensureInventoryHistoryLoaded({ force: true, type });

  const inventoryView = document.getElementById('inventory');
  if (inventoryView && !inventoryView.classList.contains('active')) {
    inventoryView.classList.add('active');
  }

  document.querySelectorAll('.report-card')
    .forEach(btn => btn.classList.remove('active'));

  if (el) el.classList.add('active');

  const titleEl = document.getElementById('report-title');
  const bodyEl = document.getElementById('report-body');

  if (!titleEl || !bodyEl) return;

  bodyEl.innerHTML = '<p>Loading inventory history...</p>';

  const now = new Date();

  // ✅ NORMALIZE FIRST (VERY IMPORTANT FIX)
  const normalized = inventoryHistory.map(item => ({
    name: item.name || item.item_name,
    qty: Number(item.qty ?? item.qty_change ?? 0),
    action: item.action,
    staff: item.staff || item.staff_name || 'Unknown',
    created_at: item.created_at
  }));

  // ✅ FILTER (SAFE)
  const filtered = normalized.filter(item => {

    const d = new Date(item.created_at);
    if (isNaN(d)) return false;

    const diffDays = (now - d) / (1000 * 60 * 60 * 24);

    if (type === 'daily') return diffDays <= 1;
    if (type === 'weekly') return diffDays <= 7;
    if (type === 'monthly') return diffDays <= 30;

    return true;
  });

  titleEl.innerText = `${formatReportPeriod(type)} - Inventory History`;

  if (filtered.length === 0) {
    bodyEl.innerHTML = `<div class="history-empty">No inventory history found</div>`;
    return;
  }

  filtered.reverse();

  bodyEl.innerHTML = filtered.map(item => {

    const d = new Date(item.created_at);

    const dateFormatted = d.toLocaleDateString();
    const timeFormatted = d.toLocaleTimeString();

    let color = '#555';
    let text = `Qty: ${item.qty}`;

    if (item.action === 'ADD') {
      color = 'green';
      text = `+${item.qty}`;
    }

    if (item.action === 'DELETE') {
      color = 'red';
      text = 'Removed';
    }

    if (item.action === 'UPDATE') {
      color = 'blue';
      text = `Qty: ${item.qty}`;
    }

    return `
      <div class="history-item">
        <div class="history-left">
          <strong>${item.name}</strong>
          <span class="badge ${String(item.action).toLowerCase()}">
            ${item.action}
          </span>
        </div>

        <div class="history-right">
          <div style="color:${color}; font-weight:bold;">
            ${text}
          </div>

          <small>
            ${dateFormatted} • ${timeFormatted}
            <br>
            Staff: ${item.staff}
          </small>
        </div>
      </div>
    `;
  }).join('');
}












function showInventoryHistory() {
  document.getElementById('historySection').style.display = 'block';
  document.getElementById('supplySection').style.display = 'none';

  generateInventoryReport('daily');
}

function showInventorySupply() {
  document.getElementById('historySection').style.display = 'none';
  document.getElementById('supplySection').style.display = 'block';
}

function setActiveReport(btn) {
  document.querySelectorAll('.report-card')
    .forEach(b => b.classList.remove('active'));

  btn.classList.add('active');
}
// --- HISTORY & CUSTOMERS ---
function renderHistory() {

  const body = document.getElementById('receiptTableBody');
  if (!body) return;

  body.innerHTML = '';

  let grandTotal = 0;

  transactions.forEach((t) => {

    const total = Number(t?.total ?? 0);
    const payment = Number(t?.payment ?? 0);
    const change = Number(t?.change ?? 0);

    grandTotal += total;

    body.innerHTML += `
      <tr>
        <td>${t?.date || '-'}</td>
        <td>${t?.customer || 'Walk-in'}</td>
        <td>
          <div style="font-weight:600;">₱${total.toFixed(2)}</div>
          <div style="font-size:12px;color:#666;">Paid: ₱${payment.toFixed(2)} · Change: ₱${change.toFixed(2)}</div>
        </td>
        <td>
          <button class="btn-charge"
            style="padding:5px 10px; width:auto;"
            onclick="viewReceipt('${t?.id ?? ''}')">
            View
          </button>
        </td>
      </tr>
    `;
  });

  const grandEl = document.getElementById('grandTotalDisplay');
  if (grandEl) {
    grandEl.innerText = `Total Sales: ₱${grandTotal.toFixed(2)}`;
  }
}

function renderCustomerDatabase() {

  const body = document.getElementById('customerDatabaseBody');

  if (!body) return;

  body.innerHTML = '';

  if (!customers || customers.length === 0) {

    body.innerHTML = `
      <tr>
        <td colspan="4" style="text-align:center;">
          No customers found
        </td>
      </tr>
    `;

    return;
  }

  customers.slice().reverse().forEach(c => {

    // COUNT CUSTOMER TRANSACTIONS
    const customerTransactions = transactions.filter(t =>
      String(t.customer).toLowerCase().trim() ===
      String(c.name).toLowerCase().trim()
    );

    const totalSpent = customerTransactions.reduce((sum, t) => {
      return sum + Number(t.total || 0);
    }, 0);

    body.innerHTML += `
      <tr>

        <td>${c.name}</td>

        <td>${c.phone || '-'}</td>

        <td>${c.address || '-'}</td>

        <td>

          <div style="font-size:13px;">
            Orders: <strong>${customerTransactions.length}</strong>
          </div>

          <div style="font-size:13px; color:green;">
            Spent: <strong>₱${totalSpent.toFixed(2)}</strong>
          </div>

          <button
            class="btn-charge"
            style="padding:5px 10px; margin-top:5px;"
            onclick="viewCustomerHistory('${c.name}')">

            View History

          </button>

        </td>

      </tr>
    `;
  });
}

function viewCustomerHistory(name) {

  const modal =
    document.getElementById('customerHistoryModal');

  const title =
    document.getElementById('customerHistoryTitle');

  const body =
    document.getElementById('customerHistoryBody');

  if (!modal || !title || !body) return;

  const filtered = transactions.filter(t =>

    String(t.customer).toLowerCase().trim() ===
    String(name).toLowerCase().trim()

  );

  title.innerText = `${name} Transaction History`;

  body.innerHTML = '';

  // EMPTY STATE
  if (filtered.length === 0) {

    body.innerHTML = `
      <tr>
        <td colspan="5" style="text-align:center;">
          No transaction history found
        </td>
      </tr>
    `;

    modal.style.display = 'flex';

    return;
  }

  // NEWEST FIRST
  filtered.reverse();

  filtered.forEach(t => {

    body.innerHTML += `

      <tr>

        <td>${t.date || '-'}</td>

        <td>
          ₱${Number(t.total || 0).toFixed(2)}
        </td>

        <td>
          ₱${Number(t.payment || 0).toFixed(2)}
        </td>

        <td>
          ₱${Number(t.change || 0).toFixed(2)}
        </td>

        <td>

          <button
            class="btn-charge"
            style="padding:5px 10px;"
            onclick="viewReceipt('${t.id}')">

            View Receipt

          </button>

        </td>

      </tr>

    `;
  });

  modal.style.display = 'flex';
}
function closeCustomerHistory() {

  const modal =
    document.getElementById('customerHistoryModal');

  if (modal) {
    modal.style.display = 'none';
  }
}

async function deleteAllHistory() {

  if (!confirm('Are you sure you want to delete ALL transaction history?')) {
    return;
  }

  try {

    const res = await apiFetch('sales_delete_all', {
      method: 'POST'
    });

    console.log('DELETE ALL HISTORY RESPONSE:', res);

    if (!res || res.success === false) {

      alert(res?.error || 'Failed to delete transaction history.');

      return;
    }

    // Clear local transaction cache
    transactions = [];

    // Refresh table
    renderHistory();

    // Reset total sales display
    const totalEl = document.getElementById('grandTotalDisplay');

    if (totalEl) {
      totalEl.innerText = 'Total Sales: ₱0.00';
    }

    alert('All transaction history deleted successfully.');

  } catch (e) {

    console.error('DELETE HISTORY ERROR:', e);

    alert('Cannot connect to server.');
  }
}


function showReceipt(txn) {
  const slipDateEl = document.getElementById('slipDate');
  const slipTotalEl = document.getElementById('slipTotal');
  const staffEl = document.getElementById('slipStaff');
  const paymentInput = document.getElementById('slipPayment');
  const paymentText = document.getElementById('slipPaymentText');
  const changeEl = document.getElementById('slipChange');

  if (slipDateEl) slipDateEl.innerText = txn.date;
  if (slipTotalEl) slipTotalEl.innerText = `₱${Number(txn.total).toFixed(2)}`;
  if (staffEl) staffEl.innerText = txn.staff || getCurrentStaff();

  if (!paymentInput || !paymentText || !changeEl) {
    alert('Receipt elements missing from this page layout.');
    return;
  }


  paymentInput.style.display = 'inline';
  paymentText.style.display = 'none';
  paymentInput.value = '';
  paymentText.innerText = '';
  changeEl.innerText = '₱0.00';

  if (txn.isHistory === true) {
    const payment = Number(txn.payment ?? 0);
    const change = Number(txn.change ?? 0);
    paymentInput.style.display = 'none';
    paymentText.style.display = 'inline';
    paymentText.innerText = '₱' + payment.toFixed(2);
    changeEl.innerText = '₱' + change.toFixed(2);
  } else {
    paymentInput.focus();
  }

  const list = document.getElementById('slipItemsList');

list.innerHTML = (txn.items || []).map(i => {

  const qty = Number(i.qty ?? 1);
  const price = Number(i.price ?? 0);

  const totalPrice = Number(i.totalPrice ?? (price * qty));

  return `
    <div class="receipt-item">
      <div class="receipt-item-left">
        <strong>${i.item} ₱${price.toFixed(2)} x ${qty}</strong>
      </div>
      <div class="receipt-item-right">
        ₱${totalPrice.toFixed(2)}
      </div>
    </div>
  `;
}).join('');



  document.getElementById('receiptModal').style.display = 'flex';
}

function viewReceipt(id) {

  const txn = transactions.find(t =>
    String(t.id) === String(id)
  );

  if (!txn) {
    console.error('Transaction not found:', id);
    alert('Receipt not found.');
    return;
  }

  showReceipt({
    ...txn,
    isHistory: true
  });
}

function updatePaymentDisplay() {
  const payment = Number(document.getElementById('slipPayment').value) || 0;
  document.getElementById('slipPaymentText').innerText = '₱' + payment.toFixed(2);
}

function reprint(id) {
  const txn = transactions.find(t => t.id === id);
  if (!txn) return;

  showReceipt({ ...txn, isHistory: true });
}

function closeModal() {
  document.getElementById('receiptModal').style.display = 'none';
}

let __printing = false;

async function handlePrint() {

  if (__printing) return;
  __printing = true;

  const paymentInput = document.getElementById('slipPayment');
  const paymentText = document.getElementById('slipPaymentText');

  // Always restore UI even if we fail midway.
  let restoreUI = false;

  try {

    // =========================
    // PAYMENT VALIDATION
    // =========================
    let payment = parseFloat(paymentInput?.value);

    if (!payment || Number.isNaN(payment)) {
      const paymentTextVal = document.getElementById('slipPaymentText')?.innerText || '₱0.00';
      payment = parseFloat(paymentTextVal.replace(/[^\d.]/g, '')) || 0;
    }

    const total =
      parseFloat(
        document.getElementById('slipTotal')
          ?.innerText
          ?.replace(/[^\d.]/g, '')
      ) || 0;

    if (payment < total) {
      alert('⚠️ Insufficient payment!');
      return;
    }
    
    const change = payment - total;

   // =========================
// SAVE SALE ONLY FOR NEW TRANSACTIONS
// =========================

// If payment input is hidden,
// this means it's a HISTORY receipt.
// Do NOT save again.
const isHistoryReceipt =
  paymentInput?.style.display === 'none';

const txn = {

  date:
    document.getElementById('slipDate')?.innerText ||
    new Date().toLocaleString(),

  customer:
    currentCustomer.name || 'Walk-in Customer',

  items: cart.map(i => {

    const qty = Number(i.qty) || 1;
    const price = Number(i.price) || 0;

    return {
      item: i.item,
      price,
      qty,
      totalPrice: price * qty,
      invLink: i.invLink || null
    };
  }),

  total,
  payment,
  change,
};

const staffName = getCurrentStaff();

// SAVE ONLY IF NOT HISTORY
if (!isHistoryReceipt) {

  await apiFetch('sales_create', {
    method: 'POST',
    body: {
      customer_name: txn.customer,
      items: txn.items,
      total: txn.total,
      payment: txn.payment,
      change: txn.change,
      staff_name: staffName,
    }
  });

  await loadAllInitialData();

  renderHistory();
}

    // =========================
    // UPDATE RECEIPT DISPLAY
    // =========================
    const slipChangeEl = document.getElementById('slipChange');
    if (slipChangeEl) slipChangeEl.innerText = '₱' + change.toFixed(2);

    if (paymentText) paymentText.innerText = '₱' + payment.toFixed(2);

    // ✅ HIDE INPUT BOX BEFORE PRINT
    if (paymentInput) {
      paymentInput.style.display = 'none';
      restoreUI = true;
    }


    if (paymentText) {
      paymentText.style.display = 'inline';
      restoreUI = true;
    }

    // =========================
    // BUILD RECEIPT HTML (SANITIZE)
    // =========================
    const receiptEl = document.getElementById('receipt-slip');
    if (!receiptEl) {
      alert('receipt-slip element not found!');
      console.error('Missing #receipt-slip');
      return;
    }

    // Avoid injecting raw user HTML into print.
    const receiptHtml = receiptEl.innerHTML
      // basic hardening: remove script/style tags if injected
      .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
      .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, '');

    // =========================
    // OPEN PRINT WINDOW
    // =========================
    const printWindow = window.open('', '', 'width=400,height=700');

    if (!printWindow) {
      alert('Popup blocked! Allow popups first.');
      return;
    }

    printWindow.document.write(`
<html>
<head>
<title>BESHIES RECEIPT</title>

<style>

@page {
  size: 80mm auto;
  margin: 0;
}

body{
  font-family: 'Courier New', monospace;
  width: 72mm;
  margin: 0;
  padding: 4mm;
  color:#000;
  background:#fff;
  box-sizing: border-box;
}

.receipt{
  width:100%;
}

.center{
  text-align:center;
}

.title{
  font-size:18px;
  font-weight:bold;
  letter-spacing:1px;
}

.subtitle{
  font-size:11px;
  margin-top:2px;
}

.divider{
  border-top:1px dashed #000;
  margin:8px 0;
}

.info-row{
  display:flex;
  justify-content:space-between;
  font-size:11px;
  margin:2px 0;
}

.item-row{
  display:flex;
  justify-content:space-between;
  font-size:11px;
  margin:3px 0;
}

.item-name{
  width:65%;
  word-break:break-word;
}

.item-price{
  width:35%;
  text-align:right;
}

.totals{
  margin-top:8px;
}

.totals .info-row{
  font-size:12px;
}

.bold{
  font-weight:bold;
}

.footer{
  text-align:center;
  font-size:11px;
  margin-top:12px;
  line-height:1.4;
}

@media print {
  body{
    width: 72mm;
    margin: 0;
  }
}

</style>

</head>

<body>

<div class="receipt">

  <div class="center">
    <div class="title">BESHIES LAUNDRY</div>

    <div class="subtitle">Laundry & Cleaning Services</div>
    <div class="subtitle">Contact: 0912-345-6789</div>
    <div class="subtitle">128 San Guillermo St. Poblacion, Muntinlupa City</div>
  </div>

  <div class="divider"></div>

  <div class="info-row">
    <span>Date:</span>
    <span>${txn.date}</span>
  </div>

  <div class="info-row">
    <span>Customer:</span>
    <span>${txn.customer}</span>
  </div>

  <div class="info-row">
    <span>Staff:</span>
    <span>${staffName}</span>
  </div>

  <div class="divider"></div>

  <div class="info-row bold">
    <span>ITEM</span>
    <span>AMOUNT</span>
  </div>

  ${(txn.items || []).map(i => {

    const qty = i.qty || 1;
    const totalPrice = i.totalPrice || (i.price * qty);

    return `
      <div class="item-row">
        <div class="item-name">
          ${i.item} x ${qty}
        </div>
        <div class="item-price">
          ₱${Number(totalPrice).toFixed(2)}
        </div>
      </div>
    `;
  }).join('')}

  <div class="divider"></div>

  <div class="totals">

    <div class="info-row">
      <span>Subtotal</span>
      <span>₱${total.toFixed(2)}</span>
    </div>

    <div class="info-row">
      <span>Payment</span>
      <span>₱${payment.toFixed(2)}</span>
    </div>

    <div class="info-row bold">
      <span>Change</span>
      <span>₱${change.toFixed(2)}</span>
    </div>

  </div>

  <div class="divider"></div>

  <div class="footer">
    THANK YOU FOR CHOOSING BESHIES LAUNDRY<br>
    Please Come Again!<br><br>
    *** OFFICIAL RECEIPT ***
  </div>

</div>

</body>
</html>
`);

    printWindow.document.close();

    // =========================
    // WAIT BEFORE PRINT
    // =========================
    setTimeout(() => {
      printWindow.focus();
      printWindow.print();

      setTimeout(() => {
        try { printWindow.close(); } catch {}
        resetPOS();
      }, 500);
    }, 700);

  } catch (err) {

    console.error('PRINT ERROR:', err);
    alert('Printing failed. Check console.');

  } finally {
    // Restore payment input after print or any failure.
    // Note: on success, resetPOS() will clear/hide anyway, but restoring is harmless.
    if (restoreUI) {
      if (paymentInput) paymentInput.style.display = 'inline';
      if (paymentText) paymentText.style.display = 'none';
    }

    __printing = false;
  }
}


function formatReportPeriod(period) {
  const now = new Date();
  const monthName = now.toLocaleString('default', { month: 'long' });
  const year = now.getFullYear();

  // DAILY
  if (period === 'daily') {
    return `Day ${now.getDate()} | ${monthName} ${year}`;
  }

  // WEEKLY (Week 1–4 format clearly labeled)
  if (period === 'weekly') {
    const day = now.getDate();
    const week = Math.ceil(day / 7); // 1–5 depending on month

    return `Week ${week} of ${monthName} ${year}`;
  }

  // MONTHLY
  if (period === 'monthly') {
    return `Monthly Report | ${monthName} ${year}`;
  }

  // YEARLY
  if (period === 'yearly') {
    return `Yearly Report | ${year}`;
  }

  return `${period.toUpperCase()} Report`;
}

// --- REPORTS ---
function generateSummary(period, btn = null) {

  // ACTIVE BUTTON
  document.querySelectorAll('.summary-btn')
    .forEach(b => b.classList.remove('active'));

  if (btn) btn.classList.add('active');

  const now = new Date();

  const filtered = transactions.filter(s => {

    // SAFER DATE PARSING
    const sDate = new Date(s.date || s.created_at);

    if (isNaN(sDate)) return false;

    // DAILY
    if (period === 'daily') {

      return (
        sDate.getDate() === now.getDate() &&
        sDate.getMonth() === now.getMonth() &&
        sDate.getFullYear() === now.getFullYear()
      );
    }

    // WEEKLY
    if (period === 'weekly') {

      const startOfWeek = new Date(now);

      const day = startOfWeek.getDay();

      const diff =
        startOfWeek.getDate() -
        day +
        (day === 0 ? -6 : 1);

      startOfWeek.setDate(diff);

      startOfWeek.setHours(0, 0, 0, 0);

      const endOfWeek = new Date(startOfWeek);

      endOfWeek.setDate(startOfWeek.getDate() + 6);

      endOfWeek.setHours(23, 59, 59, 999);

      return (
        sDate >= startOfWeek &&
        sDate <= endOfWeek
      );
    }

    // MONTHLY
    if (period === 'monthly') {

      return (
        sDate.getMonth() === now.getMonth() &&
        sDate.getFullYear() === now.getFullYear()
      );
    }

    // YEARLY
    if (period === 'yearly') {

      return (
        sDate.getFullYear() === now.getFullYear()
      );
    }

    return false;
  });

  // TOTAL SALES
  const total = filtered.reduce(
    (sum, s) => sum + Number(s.total || 0),
    0
  );

  // ELEMENTS
  const titleEl = document.getElementById('summary-title');
  const bodyEl = document.getElementById('summary-body');

  const totalSalesEl = document.getElementById('totalSales');
  const totalIncomeEl = document.getElementById('totalIncome');
  const totalTransEl = document.getElementById('totalTransactions');

  if (!titleEl || !bodyEl) return;

  // HEADER
  titleEl.innerText = formatReportPeriod(period);

  totalSalesEl.innerText = `₱${total.toFixed(2)}`;
  totalIncomeEl.innerText = `₱${total.toFixed(2)}`;
  totalTransEl.innerText = filtered.length;

  // CLEAR TABLE
  bodyEl.innerHTML = '';

  // EMPTY STATE
  if (filtered.length === 0) {

    bodyEl.innerHTML = `
      <tr>
        <td colspan="4" style="text-align:center;">
          No transactions found
        </td>
      </tr>
    `;

    return;
  }

  // TABLE ROWS
  filtered.forEach(s => {

  const date = new Date(s.date || s.created_at || Date.now()).toLocaleString();

  bodyEl.innerHTML += `
     <tr>
        <td>${s.staff || s.staff_name || 'Unknown'}</td>
        <td>${s.customer || 'Walk-in'}</td>
        <td>${date}</td>
        <td>₱${Number(s.total).toFixed(2)}</td>
     </tr>
   `;
});
}

function downloadCSV() {

  if (!transactions.length) {
    alert('No sales data to download yet!');
    return;
  }

  const header = ['Date', 'Customer', 'Staff', 'Total', 'Payment', 'Change'];

  const rows = transactions.map(sale => {

    const rawDate = sale.date || sale.created_at;
    const date = new Date(rawDate);

    const formattedDate = isNaN(date)
      ? rawDate
      : `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')} ` +
        `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;

    const clean = (val) =>
      `"${String(val ?? '').replace(/"/g, '""')}"`;

    return [
      clean(formattedDate),
      clean(sale.customer || 'Walk-in'),
      clean(sale.staff || 'Unknown'),
      Number(sale.total || 0).toFixed(2),
      Number(sale.payment || 0).toFixed(2),
      Number(sale.change || 0).toFixed(2)
    ].join(',');
  });

  const csvContent = [header.join(','), ...rows].join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = url;
  link.download = `Beshies_Sales_Report_${new Date().toISOString().slice(0, 10)}.csv`;

  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);

  alert('CSV report downloaded successfully!');
}

// Backwards-compatible stubs if your HTML references them.
function renderCustomers() {
  renderCustomerDatabase();
}


