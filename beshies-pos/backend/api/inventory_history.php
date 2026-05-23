<?php
declare(strict_types=1);
require __DIR__ . '/helpers.php';

$type = strtolower((string)($_GET['type'] ?? 'all'));

$pdo = get_pdo();

$now = new DateTime('now');
$start = null;
$end = null;

if ($type === 'daily') {
    $start = new DateTime('today 00:00:00');
    $end = new DateTime('today 23:59:59');
} elseif ($type === 'weekly') {
    $weekday = (int)$now->format('w');

    $start = (clone $now)->modify("-{$weekday} days")->setTime(0, 0, 0);
    $end = (clone $start)->modify('+6 days')->setTime(23, 59, 59);

} elseif ($type === 'monthly') {
    $start = new DateTime($now->format('Y-m-01 00:00:00'));
    $end = (clone $start)->modify('last day of this month')->setTime(23, 59, 59);
}

$sql = "
SELECT 
    h.name,
    h.qty_delta,
    h.action,
    h.staff_name,
    h.created_at
FROM inventory_history h
";

$params = [];

if ($start && $end) {
    $sql .= " WHERE h.created_at BETWEEN ? AND ?";
    $params[] = $start->format('Y-m-d H:i:s');
    $params[] = $end->format('Y-m-d H:i:s');
}

$sql .= " ORDER BY h.created_at DESC";

$stmt = $pdo->prepare($sql);
$stmt->execute($params);

$rows = $stmt->fetchAll(PDO::FETCH_ASSOC);

// ✅ NORMALIZE FOR FRONTEND
$rows = array_map(function ($r) {
    return [
        'name' => $r['name'],
        'qty_delta' => (int)$r['qty_delta'],
        'action' => $r['action'],
        'staff' => $r['staff_name'],
        'created_at' => $r['created_at'],
    ];
}, $rows);

json_success($rows);