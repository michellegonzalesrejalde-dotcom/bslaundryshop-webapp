<?php
declare(strict_types=1);
require __DIR__ . '/helpers.php';

$period = $_GET['period'] ?? 'daily'; // daily/weekly/monthly/yearly
$period = strtolower((string)$period);

$pdo = get_pdo();

// Compute date range in PHP and filter by created_at
$now = new DateTime('now');
$start = clone $now;
$end = clone $now;

if ($period === 'daily') {
  $start = new DateTime('today 00:00:00');
  $end = new DateTime('today 23:59:59');
} elseif ($period === 'weekly') {
  // same logic as your frontend: Sunday..Saturday
  $weekday = (int)$now->format('w'); // 0 (Sun) .. 6
  $start = clone $now;
  $start->modify('-'.$weekday.' days');
  $start->setTime(0,0,0);

  $end = clone $start;
  $end->modify('+6 days');
  $end->setTime(23,59,59);
} elseif ($period === 'monthly') {
  $start = new DateTime($now->format('Y-m-01 00:00:00'));
  $end = clone $start;
  $end->modify('last day of this month');
  $end->setTime(23,59,59);
} elseif ($period === 'yearly') {
  $start = new DateTime($now->format('Y-01-01 00:00:00'));
  $end = new DateTime($now->format('Y-12-31 23:59:59'));
}

$stmt = $pdo->prepare('SELECT created_at, customer_name, total FROM sales_transactions WHERE created_at BETWEEN ? AND ? ORDER BY created_at DESC');
$stmt->execute([$start->format('Y-m-d H:i:s'), $end->format('Y-m-d H:i:s')]);
$rows = $stmt->fetchAll();

$total = 0.0;
foreach ($rows as $r) $total += (float)$r['total'];

json_success([
  'period' => $period,
  'total_sales' => $total,
  'total_transactions' => count($rows),
  'data' => $rows,
]);


