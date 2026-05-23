<?php
declare(strict_types=1);

// IMPORTANT:
// Frontend always does JSON.parse() on API responses.
// Any PHP warning/notices or stray output will break JSON parsing,
// causing the generic “Invalid server error” in the UI.

if (!headers_sent()) {
    header('Content-Type: application/json; charset=utf-8');
}

// Convert PHP runtime issues into exceptions so we can return consistent JSON.
set_error_handler(function (int $severity, string $message, string $file, int $line): bool {
    // Respect error reporting rules, but still convert to exception for JSON safety.
    throw new ErrorException($message, 0, $severity, $file, $line);
});

set_exception_handler(function (Throwable $e): void {
    $status = 500;
    if (!headers_sent()) {
        http_response_code($status);
    }

    json_error('Internal server error', $status, $e->getMessage());
});

function json_success(array $data = []): void {
    json_response(['success' => true, 'data' => $data, 'error' => ''], 200);
}

function json_error(string $error, int $status = 400, ?string $details = null): void {
    if (!headers_sent()) {
        http_response_code($status);
        header('Content-Type: application/json; charset=utf-8');
    }

    $payload = ['success' => false, 'data' => [], 'error' => $error];
    if ($details !== null && $details !== '') {
        $payload['details'] = $details;
    }

    echo json_encode($payload, JSON_UNESCAPED_UNICODE);
    exit;
}


function read_json_body(): array {
    $raw = file_get_contents('php://input');
    if ($raw === false || $raw === '') return [];

    $data = json_decode($raw, true);
    if (!is_array($data)) return [];

    return $data;
}

function json_response(array $payload, int $status = 200): void {
    if (!headers_sent()) {
        http_response_code($status);
        header('Content-Type: application/json; charset=utf-8');
    }

    // Use unescaped unicode for Thai/Unicode friendliness.
    echo json_encode($payload, JSON_UNESCAPED_UNICODE);
    exit;
}

function require_fields(array $data, array $fields): void {
    foreach ($fields as $f) {
        if (!array_key_exists($f, $data) || $data[$f] === null || $data[$f] === '') {
            json_error("Missing field: {$f}", 422);
        }
    }
}


function get_pdo(): PDO {
    /** @var PDO $pdo */
    require __DIR__ . '/../config/db.php';
    return $pdo;
}

function get_authenticated_staff_id_or_null(): ?int {
    // Simple approach: use currentStaff cookie if present.
    // For now, frontend already stores staff username in localStorage. We also accept username+password for login only.
    return null;
}


