<?php

declare(strict_types=1);

require __DIR__ . '/helpers.php';

$data = read_json_body();

$name = trim((string)($data['name'] ?? $data['full_name'] ?? ''));
$username = trim((string)($data['username'] ?? $data['user'] ?? ''));
$password = trim((string)($data['password'] ?? $data['pass'] ?? ''));


if (!$name || !$username || !$password) {
    json_error('Missing fields', 400);
}


$pdo = get_pdo();

$check = $pdo->prepare('SELECT id FROM staff WHERE username = ? LIMIT 1');
$check->execute([$username]);
if ($check->fetch()) {
    json_error('Username already exists', 409);
}


// Schema uses `password_hash`.
$hash = password_hash($password, PASSWORD_DEFAULT);

$ins = $pdo->prepare('INSERT INTO staff (name, username, password_hash) VALUES (?,?,?)');
$ins->execute([$name, $username, $hash]);

json_success([]);





