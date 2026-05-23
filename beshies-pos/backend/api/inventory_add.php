<?php
declare(strict_types=1);
require __DIR__ . '/helpers.php';

$data = read_json_body();
require_fields($data, ['name','qty','staff_name','staff_id']);

$name = trim((string)$data['name']);
$qty = (int)$data['qty'];
$staffName = trim((string)$data['staff_name']);
$staffId = (int)$data['staff_id'];

if ($qty <= 0) {
    json_error('qty must be > 0', 422);
}

$pdo = get_pdo();

$pdo->beginTransaction();

try {

    // LOCK ITEM
    $stmt = $pdo->prepare('SELECT id, qty FROM inventory_items WHERE name = ? FOR UPDATE');
    $stmt->execute([$name]);
    $row = $stmt->fetch(PDO::FETCH_ASSOC);

    if ($row) {

        $itemId = (int)$row['id'];
        $newQty = (int)$row['qty'] + $qty;

        $upd = $pdo->prepare('UPDATE inventory_items SET qty = ? WHERE id = ?');
        $upd->execute([$newQty, $itemId]);

    } else {

        $ins = $pdo->prepare('INSERT INTO inventory_items (name, qty) VALUES (?, ?)');
        $ins->execute([$name, $qty]);

        $itemId = (int)$pdo->lastInsertId();
    }

    // ✅ FIXED HISTORY (CONSISTENT SCHEMA)
    $hist = $pdo->prepare("
        INSERT INTO inventory_history
        (inventory_item_id, name, action, qty_delta, staff_id, staff_name)
        VALUES (?, ?, 'ADD', ?, ?, ?)
    ");

    $hist->execute([
        $itemId,
        $name,
        $qty,
        $staffId,
        $staffName
    ]);

    $pdo->commit();

    json_success([
        "message" => "Inventory updated",
        "item_id" => $itemId
    ]);

} catch (Throwable $e) {
    $pdo->rollBack();
    json_error('Inventory add failed', 500, $e->getMessage());
}