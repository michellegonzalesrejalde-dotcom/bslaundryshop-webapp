<?php
declare(strict_types=1);
require __DIR__ . '/helpers.php';

$pdo = get_pdo();
$stmt = $pdo->query('SELECT name, phone, address FROM customers ORDER BY created_at DESC');
$rows = $stmt->fetchAll();

json_success($rows);


