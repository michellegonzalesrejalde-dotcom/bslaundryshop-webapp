<?php
declare(strict_types=1);

require __DIR__ . '/helpers.php';

$data = read_json_body();

require_fields($data, ['name', 'staff_name', 'staff_id']);

$name = trim((string)$data['name']);
$staffName = trim((string)$data['staff_name']);
$staffId = (int)$data['staff_id'];

$pdo = get_pdo();

try {

    // FIND ITEM
    $stmt = $pdo->prepare("
        SELECT id, qty
        FROM inventory_items
        WHERE name = ?
        LIMIT 1
    ");

    $stmt->execute([$name]);

    $row = $stmt->fetch(PDO::FETCH_ASSOC);

    if (!$row) {

        json_response([
            'success' => false,
            'error' => 'Item not found'
        ], 404);

        exit;
    }

    $itemId = (int)$row['id'];
    $qty = (int)$row['qty'];

    // DELETE ITEM
    $delete = $pdo->prepare("
        DELETE FROM inventory_items
        WHERE id = ?
    ");

    $delete->execute([$itemId]);

    // SAVE HISTORY
    $history = $pdo->prepare("
        INSERT INTO inventory_history
        (
            name,
            action,
            qty_delta,
            staff_id,
            staff_name,
            created_at
        )
        VALUES
        (?, 'DELETE', ?, ?, ?, NOW())
    ");

    $history->execute([
        $name,
        $qty,
        $staffId,
        $staffName
    ]);

    json_response([
        'success' => true,
        'message' => 'Item deleted successfully'
    ]);

} catch (Throwable $e) {

    json_response([
        'success' => false,
        'error' => $e->getMessage()
    ], 500);
}