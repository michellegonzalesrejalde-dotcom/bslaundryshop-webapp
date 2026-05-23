<?php
declare(strict_types=1);

require __DIR__ . '/helpers.php';

$data = read_json_body();
require_fields($data, ['customer_name','items','total','payment','change']);

$customerName = trim((string)$data['customer_name']);
$total = (float)$data['total'];
$payment = (float)$data['payment'];
$change = (float)$data['change'];

$items = $data['items'];

if (!is_array($items)) {
    json_error('items must be array', 422);
}

/**
 * Normalize items (IMPORTANT: includes qty)
 */
$normalizedItems = array_map(function ($it) {
    return [
        'item' => (string)($it['item'] ?? ''),
        'price' => (float)($it['price'] ?? 0),
        'qty' => (int)($it['qty'] ?? 1),
        'invLink' => !empty($it['invLink']) ? (string)$it['invLink'] : null,
    ];
}, $items);

$pdo = get_pdo();

try {

    $pdo->beginTransaction();

    // =========================
    // CUSTOMER
    // =========================
    $custStmt = $pdo->prepare('SELECT id FROM customers WHERE name = ?');
    $custStmt->execute([$customerName]);
    $custId = $custStmt->fetchColumn();

    if (!$custId) {
        $ins = $pdo->prepare('INSERT INTO customers (name) VALUES (?)');
        $ins->execute([$customerName]);
        $custId = (int)$pdo->lastInsertId();
    }

    // =========================
    // STAFF
    // =========================
    $staffName = isset($data['staff_name']) ? trim((string)$data['staff_name']) : null;
    $staffId = isset($data['staff_id']) ? (int)$data['staff_id'] : null;

    if ($staffId !== null && $staffId <= 0) {
        $staffId = null;
    }

    // =========================
    // INSERT TRANSACTION
    // =========================
    $insTxn = $pdo->prepare(
        'INSERT INTO sales_transactions
        (customer_id, customer_name, total, payment, change_amount, staff_name)
        VALUES (?,?,?,?,?,?)'
    );

    $insTxn->execute([
        (int)$custId,
        $customerName,
        $total,
        $payment,
        $change,
        $staffName
    ]);

    $txnId = (int)$pdo->lastInsertId();

    // =========================
    // INSERT ITEMS (FIXED QTY)
    // =========================
    $insItem = $pdo->prepare(
        'INSERT INTO sales_items
        (sales_transaction_id, item_text, line_price, qty, inv_item_name)
        VALUES (?,?,?,?,?)'
    );

    foreach ($normalizedItems as $it) {

        $itemText = $it['item'];
        $linePrice = $it['price'];
        $qty = $it['qty'];
        $invItemName = $it['invLink'];

        // Save item WITH QTY (FIXED)
        $insItem->execute([
            $txnId,
            $itemText,
            $linePrice,
            $qty,
            $invItemName
        ]);

        // =========================
        // INVENTORY UPDATE
        // =========================
        if ($invItemName && $qty > 0) {

            $upd = $pdo->prepare(
                'UPDATE inventory_items
                 SET qty = qty - ?
                 WHERE name = ? AND qty >= ?'
            );

            $upd->execute([$qty, $invItemName, $qty]);

            if ($upd->rowCount() === 0) {
                error_log("⚠️ Stock warning: $invItemName not updated (insufficient stock)");
            } else {

                // =========================
                // INVENTORY HISTORY (FIXED QTY)
                // =========================
                $hist = $pdo->prepare(
                    'INSERT INTO inventory_history
                    (inventory_item_id, name, qty_delta, action, staff_id, staff_name)
                    VALUES (
                        (SELECT id FROM inventory_items WHERE name=?),
                        ?,
                        ?,
                        "DELETE",
                        ?,
                        ?
                    )'
                );

                $hist->execute([
                    $invItemName,
                    $invItemName,
                    -$qty,
                    $staffId,
                    $staffName
                ]);
            }
        }
    }

    $pdo->commit();

    json_success([
        'sales_transaction_id' => $txnId
    ]);

} catch (Throwable $e) {

    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }

    error_log("Sales create error: " . $e->getMessage());

    json_error('Sales create failed', 500, $e->getMessage());
}