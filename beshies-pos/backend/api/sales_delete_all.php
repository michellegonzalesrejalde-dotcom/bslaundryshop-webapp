<?php

header('Content-Type: application/json');

require '../config/db.php';

try {

    $pdo->exec("DELETE FROM sales_transactions");

    echo json_encode([
        'success' => true
    ]);

} catch (Exception $e) {

    echo json_encode([
        'success' => false,
        'error' => $e->getMessage()
    ]);
}