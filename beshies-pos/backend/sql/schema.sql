-- beshies_pos schema
-- Run in MySQL (XAMPP phpMyAdmin or mysql client)

CREATE TABLE IF NOT EXISTS staff (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  username VARCHAR(80) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS customers (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL UNIQUE,
  phone VARCHAR(50) NULL,
  address VARCHAR(255) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS inventory_items (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL UNIQUE,
  qty INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS inventory_history (
  id INT AUTO_INCREMENT PRIMARY KEY,
  inventory_item_id INT NULL,
  name VARCHAR(120) NOT NULL,
  qty_delta INT NOT NULL,
  action ENUM('ADD','DELETE','SET') NOT NULL,
  staff_id INT NULL,
  staff_name VARCHAR(120) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX (inventory_item_id),
  CONSTRAINT fk_inventory_history_item FOREIGN KEY (inventory_item_id)
    REFERENCES inventory_items(id)
    ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS sales_transactions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  customer_id INT NULL,
  customer_name VARCHAR(120) NOT NULL,
  total DECIMAL(10,2) NOT NULL,
  payment DECIMAL(10,2) NOT NULL DEFAULT 0,
  change_amount DECIMAL(10,2) NOT NULL DEFAULT 0,
  staff_id INT NULL,
  staff_name VARCHAR(120) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX (created_at),
  CONSTRAINT fk_sales_customer FOREIGN KEY (customer_id)
    REFERENCES customers(id)
    ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS sales_items (
  id INT AUTO_INCREMENT PRIMARY KEY,
  sales_transaction_id INT NOT NULL,
  item_text VARCHAR(255) NOT NULL,
  line_price DECIMAL(10,2) NOT NULL,
  inv_item_name VARCHAR(120) NULL,
  CONSTRAINT fk_sales_items_txn FOREIGN KEY (sales_transaction_id)
    REFERENCES sales_transactions(id)
    ON DELETE CASCADE,
  INDEX (sales_transaction_id)
) ENGINE=InnoDB;


