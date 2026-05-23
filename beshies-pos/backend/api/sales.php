<?php
declare(strict_types=1);

require __DIR__ . '/helpers.php';

$pdo = get_pdo();

// =========================
// 1. GET TRANSACTIONS
// =========================
$stmt = $pdo->query("
    SELECT 
        id,
        customer_name,
        total,
        payment,
        change_amount,
        staff_name,
        created_at
    FROM sales_transactions
    ORDER BY created_at DESC
");

$rows = $stmt->fetchAll(PDO::FETCH_ASSOC);

if (!$rows) {
    json_success([]);
    return;
}

// =========================
// 2. COLLECT IDS
// =========================
$ids = array_column($rows, 'id');

$itemsByTxn = [];

// =========================
// 3. GET ITEMS (FIXED: includes qty)
// =========================
if (!empty($ids)) {

    $placeholders = implode(',', array_fill(0, count($ids), '?'));

    $stmtItems = $pdo->prepare("
        SELECT 
            sales_transaction_id,
            item_text,
            line_price,
            qty,
            inv_item_name
        FROM sales_items
        WHERE sales_transaction_id IN ($placeholders)
    ");

    $stmtItems->execute($ids);

    foreach ($stmtItems->fetchAll(PDO::FETCH_ASSOC) as $it) {

        $txnId = (int)$it['sales_transaction_id'];

        // SAFE qty handling
        $qty = isset($it['qty']) ? (int)$it['qty'] : 1;

        $price = (float)$it['line_price'];

        $itemsByTxn[$txnId][] = [
            'item' => $it['item_text'],
            'price' => $price,
            'qty' => $qty,
            'totalPrice' => $price * $qty,
            'invLink' => $it['inv_item_name']
        ];
    }
}

// =========================
// 4. BUILD RESPONSE
// =========================
$list = [];

foreach ($rows as $r) {

    $id = (int)$r['id'];

    $list[] = [
        'id' => $id,
        'date' => $r['created_at'],
        'customer_name' => $r['customer_name'],
        'total' => (float)$r['total'],
        'payment' => (float)$r['payment'],
        'change' => (float)$r['change_amount'],
        'staff_name' => $r['staff_name'],
        'items' => $itemsByTxn[$id] ?? []
    ];
}

// =========================
// 5. RETURN JSON
// =========================
json_success($list);