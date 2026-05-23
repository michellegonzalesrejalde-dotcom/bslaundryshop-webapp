<?php

declare(strict_types=1);

// Ensure this endpoint *always* returns valid JSON.
// Any PHP error/warning before json_encode() will break JSON.parse() in the browser.
ini_set('display_errors', '0');
error_reporting(E_ALL);
ini_set('log_errors', '1');


require __DIR__ . '/../api/helpers.php';

header('Content-Type: application/json; charset=utf-8');

try {
    $data = read_json_body();

    $username = trim((string)($data['username'] ?? ''));
    $password = trim((string)($data['password'] ?? ''));

    if ($username === '' || $password === '') {
        json_error('Missing credentials', 400);
    }


    $pdo = get_pdo();

    // Schema uses `password_hash`.
    $stmt = $pdo->prepare('SELECT id, name, username, password_hash FROM staff WHERE username = ? LIMIT 1');
    $stmt->execute([$username]);
    $staff = $stmt->fetch();

    if (!$staff) {
        json_error('Account not found', 401);
    }


    $storedHash = (string)$staff['password_hash'];
    if (!password_verify($password, $storedHash)) {
        json_error('Wrong password', 401);
    }


    json_success([
        'staff' => [
            'id' => (int)$staff['id'],
            'name' => (string)$staff['name'],
            'username' => (string)$staff['username'],
        ],
    ]);

} catch (Throwable $e) {
    json_error('Internal server error', 500, $e->getMessage());
}



