<?php
declare(strict_types=1);
require __DIR__ . '/helpers.php';

$pdo = get_pdo();
$stmt = $pdo->query('SELECT name, qty FROM inventory_items ORDER BY name ASC');
$rows = $stmt->fetchAll();

// Match your frontend structure: [{name, qty}]
json_success($rows);


