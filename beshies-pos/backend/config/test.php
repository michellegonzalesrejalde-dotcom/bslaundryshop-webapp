<?php

try {
    $db = new PDO("sqlite:test.db");
    echo "SQLite Enabled!";
} catch (PDOException $e) {
    echo $e->getMessage();
}
?>