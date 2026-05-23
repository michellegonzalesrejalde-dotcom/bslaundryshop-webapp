<?php
declare(strict_types=1);

// Database connection (PDO)
// Database connection (PDO)
$DB_HOST = 'localhost';
$DB_NAME = 'beshies_pos';
$DB_USER = 'root';
$DB_PASS = '';

$dsn = "mysql:host={$DB_HOST};dbname={$DB_NAME};charset=utf8mb4";

$options = [
    PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
    PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    PDO::ATTR_EMULATE_PREPARES => false,
];

try {
    $pdo = new PDO($dsn, $DB_USER, $DB_PASS, $options);

    // ✅ 1. Set PHP timezone (VERY IMPORTANT)
    date_default_timezone_set('Asia/Manila');

    // ✅ 2. Sync MySQL timezone (+8 PH time)
    $pdo->exec("SET time_zone = '+08:00'");

} catch (Throwable $e) {
    http_response_code(500);
    header('Content-Type: application/json');
    echo json_encode([
        'error' => 'Database connection failed',
        'details' => $e->getMessage()
    ]);
    exit;
}