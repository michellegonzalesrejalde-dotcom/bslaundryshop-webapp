<?php
declare(strict_types=1);
require __DIR__ . '/helpers.php';

$data = read_json_body();
require_fields($data, ['name']);

$name = trim((string)$data['name']);
$phone = isset($data['phone']) ? trim((string)$data['phone']) : null;
$address = isset($data['address']) ? trim((string)$data['address']) : null;

$pdo = get_pdo();

// Upsert by unique name
$stmt = $pdo->prepare('SELECT id FROM customers WHERE name = ?');
$stmt->execute([$name]);
$exists = $stmt->fetch();

if ($exists) {
    $upd = $pdo->prepare('UPDATE customers SET phone = ?, address = ? WHERE name = ?');
    $upd->execute([$phone, $address, $name]);
} else {
    $ins = $pdo->prepare('INSERT INTO customers (name, phone, address) VALUES (?,?,?)');
    $ins->execute([$name, $phone, $address]);
}

json_success([]);


