// ================================
// Beshies POS - script.js
// NOTE: This file was rewritten to remove a broken template literal / injected HTML
// that caused syntax errors near handlePrint().
// ================================

let cart = [];
let currentCustomer = { name: "Walk-in Customer" };

let inventoryHistory = [];
let customers = [];
let inventory = [];
let transactions = [];
let inventoryHistoryLoaded = false;


async function apiFetch(endpoint, { method = 'GET', body = null } = {}) {
  const base = window.API_BASE || '/backend/api/';
  const url = base + endpoint + '.php';

  const res = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : null,
  });

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    const msg = data?.error || data?.details?.toString?.() || `Request failed (${res.status})`;
    throw new Error(msg);
  }

  return data;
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

  // ✅ PLACE THIS HERE (TRANSACTION / SALES LOAD)
  const sales = await apiFetch('sales');

  transactions = (sales.data || []).map(t => ({
    date: t.date || t.created_at || new Date().toLocaleString(),
    customer: t.customer_name || t.customer,
    total: Number(t.total),
    payment: Number(t.payment),
    change: Number(t.change),
    items: t.items || [],
    isHistory: true,
  }));
}

window.addEventListener('DOMContentLoaded', async () => {
  try {
    await loadAllInitialData();
    await ensureInventoryHistoryLoaded();
    renderInventory();
  } catch (e) {
    console.error(e);
  }
});


function checkLogin() {
  const user = document.getElementById('loginUser').value;
  const pass = document.getElementById('loginPass').value;

  if (user === 'beshie' && pass === '1234') {
    localStorage.setItem('currentStaff', user);

    document.getElementById('login-overlay').style.display = 'none';
    document.getElementById('loginError').style.display = 'none';
  } else {
    document.getElementById('loginError').style.display = 'block';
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
      body: { name, password },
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
  if (confirm('Logout from Beshies POS?')) {
    document.getElementById('loginUser').value = '';
    document.getElementById('loginPass').value = '';
    document.getElementById('login-overlay').style.display = 'flex';
  }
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
  if (!name) return alert('Enter a name, Beshie!');

  currentCustomer = {
    name,
    phone: phoneInput.value.trim(),
    address: addressInput.value.trim(),
  };

  if (!customers.find(c => c.name === name)) customers.push(currentCustomer);

  apiFetch('customers_add', {
    method: 'POST',
    body: {
      name: currentCustomer.name,
      phone: currentCustomer.phone,
      address: currentCustomer.address,
    }
  }).catch(() => {});

  document.getElementById('currentCustDisp').innerText = `Customer: ${name}`;
  alert('Customer Registered! Beshie is ready to wash.');

  nameInput.value = '';
  phoneInput.value = '';
  addressInput.value = '';
  nameInput.focus();

  showView('sales', document.querySelector('.nav-item:nth-child(2)'));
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
  if (invLink && !isAvailable(invLink)) {
    return alert(`⚠️ ${invLink} is not available!`);
  }

  cart.push({ item, price, invLink });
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
    list.innerHTML = '<p class="empty-cart">Beshie, add some items!</p>';
  } else {
    cart.forEach((i, idx) => {
      total += i.price;
      list.innerHTML += `
        <div class="total-row" style="font-size:14px; font-weight:normal;">
          <span>${i.item}</span>
          <span>₱${i.price.toFixed(2)} <button onclick="removeFromCart(${idx})" style="border:none; background:none; cursor:pointer;">❌</button></span>
        </div>`;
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

  const total = cart.reduce((sum, i) => sum + i.price, 0);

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


function addInventoryItem() {
  const nameInput = document.getElementById('invItemName');
  const qtyInput = document.getElementById('invItemQty');

  const name = nameInput.value.trim();
  const qty = parseInt(qtyInput.value);

  const staff = getCurrentStaff();

  if (!name || isNaN(qty) || qty <= 0) {
    alert('Invalid input!');
    return;
  }

  const existing = inventory.find(i => i.name.toLowerCase() === name.toLowerCase());

  if (existing) {
    existing.qty += qty;
  } else {
    inventory.push({ name, qty, date: new Date().toISOString() });
  }

  generateInventoryReport('daily');

  inventoryHistory.push({ name, qty, action: 'ADD', staff, date: new Date().toISOString() });
  localStorage.setItem('beshies_inventory', JSON.stringify(inventory));
  localStorage.setItem('beshies_inventory_history', JSON.stringify(inventoryHistory));

  renderInventory();

  nameInput.value = '';
  qtyInput.value = '';
}

function deleteInv(index) {
  const item = inventory[index];
  const staff = getCurrentStaff();

  if (!confirm(`Delete ${item.name}?`)) return;

  inventoryHistory.push({
    name: item.name,
    qty: item.qty,
    action: 'DELETE',
    staff,
    date: new Date().toISOString(),
  });

  inventory.splice(index, 1);

  localStorage.setItem('beshies_inventory', JSON.stringify(inventory));
  localStorage.setItem('beshies_inventory_history', JSON.stringify(inventoryHistory));

  renderInventory();
}

async function ensureInventoryHistoryLoaded() {
  if (inventoryHistoryLoaded) return;

  try {
    const res = await apiFetch('inventory_history', { method: 'GET', body: null });
    // API returns rows with: {name, qty_delta, action, staff_name, created_at}
    inventoryHistory = (res.data || []).map(r => ({
      name: r.name,
      qty: Number(r.qty_delta ?? 0),
      action: r.action,
      staff: r.staff_name,
      date: r.created_at,
      created_at: r.created_at,
    }));
  } catch (e) {
    console.warn('Inventory history load failed:', e);
    // fallback to localStorage if present
    try {
      const local = JSON.parse(localStorage.getItem('beshies_inventory_history') || '[]');
      if (Array.isArray(local) && local.length) {
        inventoryHistory = local;
      }
    } catch (_) {}
  }

  inventoryHistoryLoaded = true;
}

async function generateInventoryReport(type, el = null) {

  // ✅ WAIT for inventory history to load
  await ensureInventoryHistoryLoaded();

  // If a click is firing but UI doesn't update, ensure the history view is visible.
  // (Your inventory view uses id="inventory" but history output is inside it.)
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

  let filtered = inventoryHistory.filter(item => {

    const d = new Date(item.created_at || item.date);

    if (isNaN(d)) return false;

    const diffDays = (now - d) / (1000 * 60 * 60 * 24);

    if (type === 'daily') return diffDays <= 1;
    if (type === 'weekly') return diffDays <= 7;
    if (type === 'monthly') return diffDays <= 30;

    return false;
  });

  titleEl.innerText = `${type.toUpperCase()} INVENTORY HISTORY`;

  if (filtered.length === 0) {
    bodyEl.innerHTML = `
      <div class="history-empty">
        No inventory history found
      </div>
    `;
    return;
  }

  filtered.reverse();

  bodyEl.innerHTML = filtered.map(item => {

    const d = new Date(item.created_at || item.date);

    const dateFormatted = d.toLocaleDateString();
    const timeFormatted = d.toLocaleTimeString();

    let color = '#555';
    let text = item.qty;

    if (item.action === 'ADD') {
      color = 'green';
      text = '+' + item.qty;
    }

    if (item.action === 'DELETE') {
      color = 'red';
      text = 'Removed';
    }

    if (item.action === 'UPDATE') {
      color = 'blue';
      text = 'Qty: ' + item.qty;
    }

    return `
      <div class="history-item">
        <div class="history-left">
          <strong>${item.name}</strong>

          <span class="badge ${String(item.action || '').toLowerCase()}">
            ${item.action}
          </span>
        </div>

        <div class="history-right">
          <div style="color:${color}; font-weight:bold;">
            ${text}
          </div>

          <small>
            ${dateFormatted} • ${timeFormatted}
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

  transactions
    .slice()
    .reverse()
    .forEach((t, index) => {

      const total = Number(t.total || 0);
      grandTotal += total;

      const safeTxn = encodeURIComponent(JSON.stringify(t));

      body.innerHTML += `
        <tr>
          <td>${t.date || '-'}</td>
          <td>${t.customer || 'Walk-in'}</td>
          <td>₱${total.toFixed(2)}</td>
          <td>
            <button class="btn-charge"
              style="padding:5px 10px; width:auto;"
              onclick="reprint(decodeURIComponent('${safeTxn}'))">
              View
            </button>
          </td>
        </tr>
      `;
    });

  document.getElementById('grandTotalDisplay').innerText =
    `Total Sales: ₱${grandTotal.toFixed(2)}`;
}

function renderCustomerDatabase() {
  const body = document.getElementById('customerDatabaseBody');
  if (!body) return;

  body.innerHTML = '';

  if (!customers || customers.length === 0) {
    body.innerHTML = `<tr><td colspan="3" style="text-align:center;">No customers found</td></tr>`;
    return;
  }

  customers.slice().reverse().forEach(c => {
    body.innerHTML += `<tr><td>${c.name}</td><td>${c.phone || '-'}</td><td>${c.address || '-'}</td></tr>`;
  });
}

function viewCustomerHistory(name) {
  const filtered = transactions.filter(t => t.customer === name);
  if (filtered.length === 0) return alert('No history for ' + name);

  const text = filtered.map(t => `${t.date} - ₱${t.total.toFixed(2)}`).join('\n');
  alert(name + ' History:\n\n' + text);
}

function deleteAllHistory() {
  if (!confirm('Are you sure you want to delete ALL transaction history?')) return;
  transactions = [];
  loadAllInitialData().then(() => renderHistory()).catch(() => {});
  renderHistory();
  document.getElementById('grandTotalDisplay').innerText = 'Total Sales: ₱0.00';
  alert('All transaction history deleted.');
}

function showReceipt(txn) {
  document.getElementById('slipDate').innerText = txn.date;
  document.getElementById('slipTotal').innerText = `₱${Number(txn.total).toFixed(2)}`;

  const staffEl = document.getElementById('slipStaff');

  const paymentInput = document.getElementById('slipPayment');
  const paymentText = document.getElementById('slipPaymentText');
  const changeEl = document.getElementById('slipChange');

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
  list.innerHTML = (txn.items || []).map(i => `
    <div style="display:flex; justify-content:space-between;">
      <span>${i.item}</span>
      <span>₱${Number(i.price).toFixed(2)}</span>
    </div>
  `).join('');

  document.getElementById('receiptModal').style.display = 'flex';
}

function updatePaymentDisplay() {
  const payment = Number(document.getElementById('slipPayment').value) || 0;
  document.getElementById('slipPaymentText').innerText = '₱' + payment.toFixed(2);
}

function reprint(txnString) {
  const txn = JSON.parse(txnString);
  showReceipt({ ...txn, isHistory: true });
}

function closeModal() {
  document.getElementById('receiptModal').style.display = 'none';
}

function handlePrint() {
  let payment = parseFloat(document.getElementById('slipPayment').value);

  if (!payment) {
    const paymentText = document.getElementById('slipPaymentText').innerText;
    payment = parseFloat(paymentText.replace(/[^\d.]/g, '')) || 0;
  }

  const total = parseFloat(document.getElementById('slipTotal').innerText.replace(/[^\d.]/g, '')) || 0;
  const change = payment >= total ? payment - total : 0;

  if (payment < total) return alert('⚠️ Insufficient payment!');

  const txn = {
    date: document.getElementById('slipDate').innerText,
    customer: currentCustomer.name || 'Walk-in Customer',
    items: [...cart],
    total,
    payment,
    change,
  };

  generateInventoryReport('daily');

  const staffName = getCurrentStaff();

  apiFetch('sales_create', {
    method: 'POST',
    body: {
      customer_name: txn.customer,
      items: cart.map(ci => ({ item: ci.item, price: ci.price, invLink: ci.invLink })),
      total: txn.total,
      payment: payment,
      change: change,
      staff_name: staffName,
    }
  }).catch(e => alert(e.message || 'Failed to save sale'));

 transactions.push({
  date: new Date().toLocaleString(),
  customer: txn.customer,
  total: txn.total,
  payment: txn.payment,
  change: txn.change,
  items: txn.items,
  isHistory: true
});

// =========================
// DEDUCT INVENTORY SUPPLIES
// =========================
cart.forEach(cartItem => {

  // only items linked to inventory
  if (!cartItem.invLink) return;

  const inv = inventory.find(i =>
    i.name.toLowerCase().trim() ===
    cartItem.invLink.toLowerCase().trim()
  );

  if (inv) {

    // deduct 1 quantity
    inv.qty -= 1;

    // prevent negative stock
    if (inv.qty < 0) inv.qty = 0;

    // add inventory history
    inventoryHistory.push({
      name: inv.name,
      qty: inv.qty,
      action: 'UPDATE',
      staff: staffName,
      date: new Date().toISOString(),
    });
  }
});

// save updated inventory
localStorage.setItem(
  'beshies_inventory',
  JSON.stringify(inventory)
);

localStorage.setItem(
  'beshies_inventory_history',
  JSON.stringify(inventoryHistory)
);

// refresh inventory UI
renderInventory();
disableUnavailableUI();

  document.getElementById('slipChange').innerText = '₱' + change.toFixed(2);
  const paymentTextEl = document.getElementById('slipPaymentText');
  paymentTextEl.innerText = '₱' + payment.toFixed(2);
  paymentTextEl.style.display = 'inline';

  const receipt = document.getElementById('receipt-slip').innerHTML;

  const printWindow = window.open('', '_blank');

  // IMPORTANT: receipt is injected as HTML inside a JS template literal.
  printWindow.document.write(`
<html>
<head>
  <title>BESHIES RECEIPT</title>
  <style>
    *{ box-sizing:border-box; }
    body{
      margin:0;
      padding:20px 0;
      background:#e5e5e5;
      display:flex;
      justify-content:center;
      font-family:'Courier New', monospace;
    }
    .receipt{
      width:280px;
      background:#fff;
      padding:12px;
      color:#000;
    }
    .divider{ border-top:1px dashed #000; margin:10px 0; }
    .store-name{ text-align:center; font-size:22px; font-weight:900; letter-spacing:1px; margin-top:5px; }
    .store-info{ text-align:center; font-size:11px; line-height:1.5; margin-top:5px; }
    .receipt-label{ text-align:center; font-size:12px; font-weight:bold; margin-top:10px; letter-spacing:3px; }
    .footer{ text-align:center; margin-top:15px; font-size:11px; line-height:1.6; }
  </style>
</head>
<body>
  <div class="receipt">
    <div class="store-name">BESHIES LAUNDRY</div>
    <div class="store-info">
      128 San Guillermo St.<br>
      Muntinlupa City<br>
      Contact: 0912-345-6789
    </div>
    <div class="receipt-label">OFFICIAL RECEIPT</div>
    <div class="divider"></div>
    ${receipt}
    <div class="divider"></div>
    <div class="footer">THANK YOU!<br>Please Come Again<br>Laundry Hours: 8AM - 9PM</div>
  </div>
</body>
</html>
  `);

  printWindow.document.close();

  printWindow.onload = function () {
    printWindow.print();
    setTimeout(() => {
      printWindow.close();
      resetPOS();
    }, 500);
  };
}

// --- REPORTS ---
function generateSummary(period) {
  const now = new Date();

  const filtered = transactions.filter(s => {
    const sDate = new Date(s.date);
    if (isNaN(sDate)) return false;

    if (period === 'daily') return sDate.toDateString() === now.toDateString();

    if (period === 'weekly') {
      const startOfWeek = new Date(now);
      startOfWeek.setDate(now.getDate() - now.getDay());
      startOfWeek.setHours(0, 0, 0, 0);

      const endOfWeek = new Date(startOfWeek);
      endOfWeek.setDate(startOfWeek.getDate() + 6);
      endOfWeek.setHours(23, 59, 59, 999);

      return sDate >= startOfWeek && sDate <= endOfWeek;
    }

    if (period === 'monthly') {
      return sDate.getMonth() === now.getMonth() && sDate.getFullYear() === now.getFullYear();
    }

    if (period === 'yearly') {
      return sDate.getFullYear() === now.getFullYear();
    }
  });

  const total = filtered.reduce((sum, s) => sum + Number(s.total || 0), 0);

  const titleEl = document.getElementById('summary-title');
  const bodyEl = document.getElementById('summary-body');

  const totalSalesEl = document.getElementById('totalSales');
  const totalIncomeEl = document.getElementById('totalIncome');
  const totalTransEl = document.getElementById('totalTransactions');

  if (!titleEl || !bodyEl) return;

  titleEl.innerText = `${period.toUpperCase()} REPORT`;
  totalSalesEl.innerText = `₱${total.toFixed(2)}`;
  totalIncomeEl.innerText = `₱${total.toFixed(2)}`;
  totalTransEl.innerText = filtered.length;

  bodyEl.innerHTML = '';

  if (filtered.length === 0) {
    bodyEl.innerHTML = `
      <tr><td colspan="3" style="text-align:center;">No transactions found</td></tr>
    `;
    return;
  }

  filtered.forEach(s => {
    const date = new Date(s.date).toLocaleString();
    bodyEl.innerHTML += `
      <tr>
        <td>${s.customer || 'Walk-in'}</td>
        <td>${date}</td>
        <td>₱${Number(s.total).toFixed(2)}</td>
      </tr>
    `;
  });
}

function downloadCSV() {
  if (!transactions.length) return alert('No sales data to download yet, Beshie!');

  let csvContent = 'Date,Customer,Total Amount\n';

  transactions.forEach(sale => {
    const date = new Date(sale.date);
    const formattedDate = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')} ` +
      `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;

    const safeCustomer = `"${sale.customer}"`;
    csvContent += `${formattedDate},${safeCustomer},${sale.total.toFixed(2)}\n`;
  });

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = url;
  link.download = `Beshies_Sales_Report_${new Date().toISOString().slice(0, 10)}.csv`;

  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

// Backwards-compatible stubs if your HTML references them.
function renderCustomers() {
  renderCustomerDatabase();
}
