-- Al Qiyamah Gold Private Limited — Old Gold Purchase Billing System
-- MySQL 8, utf8mb4 (Tamil support)

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

CREATE DATABASE IF NOT EXISTS `al_qiyamah_gold` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE `al_qiyamah_gold`;

-- ---------------------------------------------------------------------
-- Branches
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS branches (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(20) NOT NULL UNIQUE,
  name VARCHAR(100) NOT NULL,
  name_ta VARCHAR(150) NULL,
  address TEXT NULL,
  phone VARCHAR(30) NULL,
  is_main TINYINT(1) NOT NULL DEFAULT 0,
  default_print_size ENUM('A4','A5','THERMAL_80','THERMAL_58') NOT NULL DEFAULT 'A4',
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ---------------------------------------------------------------------
-- Users (Admin / Branch Manager)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  branch_id INT UNSIGNED NULL,
  name VARCHAR(100) NOT NULL,
  username VARCHAR(50) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('admin','manager') NOT NULL DEFAULT 'manager',
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  failed_attempts INT UNSIGNED NOT NULL DEFAULT 0,
  locked_until DATETIME NULL,
  last_login_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_users_branch FOREIGN KEY (branch_id) REFERENCES branches(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS login_attempts (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(50) NOT NULL,
  ip_address VARCHAR(45) NOT NULL,
  success TINYINT(1) NOT NULL DEFAULT 0,
  attempted_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_login_attempts_username (username, attempted_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS sessions (
  id VARCHAR(128) PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  csrf_token VARCHAR(64) NOT NULL,
  ip_address VARCHAR(45) NULL,
  user_agent VARCHAR(255) NULL,
  last_activity TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_sessions_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ---------------------------------------------------------------------
-- Customers
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS customers (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  aqg_no VARCHAR(20) NOT NULL UNIQUE,
  name VARCHAR(150) NOT NULL,
  occupation VARCHAR(100) NULL,
  dob DATE NULL,
  address TEXT NULL,
  mobile VARCHAR(15) NOT NULL,
  email VARCHAR(150) NULL,
  id_proof_type VARCHAR(50) NULL,
  id_proof_number VARCHAR(100) NULL,
  address_proof_type VARCHAR(50) NULL,
  address_proof_number VARCHAR(100) NULL,
  photo_path VARCHAR(255) NULL,
  customer_photo_path VARCHAR(255) NULL,
  jewellery_photo_path VARCHAR(255) NULL,
  home_branch_id INT UNSIGNED NULL,
  created_by INT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_customers_mobile (mobile),
  INDEX idx_customers_name (name),
  CONSTRAINT fk_customers_branch FOREIGN KEY (home_branch_id) REFERENCES branches(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS customer_counters (
  id INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  last_number INT UNSIGNED NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
INSERT INTO customer_counters (id, last_number) SELECT 1, 0 WHERE NOT EXISTS (SELECT 1 FROM customer_counters WHERE id = 1);

-- ---------------------------------------------------------------------
-- Bills (purchase transactions) and items
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS bills (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  uuid CHAR(36) NOT NULL UNIQUE,
  bill_no VARCHAR(30) NOT NULL,
  branch_id INT UNSIGNED NOT NULL,
  customer_id INT UNSIGNED NOT NULL,
  bill_date DATE NOT NULL,
  id_proof_type VARCHAR(50) NULL,
  id_proof_number VARCHAR(100) NULL,
  address_proof_type VARCHAR(50) NULL,
  address_proof_number VARCHAR(100) NULL,
  photo_path VARCHAR(255) NULL,
  customer_photo_path VARCHAR(255) NULL,
  jewellery_photo_path VARCHAR(255) NULL,
  nominee_name VARCHAR(150) NULL,
  nominee_relation VARCHAR(100) NULL,
  nominee_phone VARCHAR(15) NULL,
  nominee_address TEXT NULL,
  total_gross_weight DECIMAL(10,3) NOT NULL DEFAULT 0,
  total_stone_weight DECIMAL(10,3) NOT NULL DEFAULT 0,
  total_net_weight DECIMAL(10,3) NOT NULL DEFAULT 0,
  calculated_total DECIMAL(12,2) NOT NULL DEFAULT 0,
  final_amount DECIMAL(12,2) NOT NULL DEFAULT 0,
  amount_edited TINYINT(1) NOT NULL DEFAULT 0,
  amount_edited_by INT UNSIGNED NULL,
  amount_edited_at DATETIME NULL,
  amount_words VARCHAR(500) NULL,
  status ENUM('active','cancelled') NOT NULL DEFAULT 'active',
  cancel_reason VARCHAR(255) NULL,
  cancelled_by INT UNSIGNED NULL,
  cancelled_at DATETIME NULL,
  created_by INT UNSIGNED NOT NULL,
  device_id VARCHAR(64) NULL,
  created_offline TINYINT(1) NOT NULL DEFAULT 0,
  offline_created_at DATETIME NULL,
  synced_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_bills_branch_billno (branch_id, bill_no),
  INDEX idx_bills_date (bill_date),
  INDEX idx_bills_branch_date (branch_id, bill_date),
  CONSTRAINT fk_bills_branch FOREIGN KEY (branch_id) REFERENCES branches(id),
  CONSTRAINT fk_bills_customer FOREIGN KEY (customer_id) REFERENCES customers(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS bill_counters (
  branch_id INT UNSIGNED PRIMARY KEY,
  last_number INT UNSIGNED NOT NULL DEFAULT 0,
  CONSTRAINT fk_billcounter_branch FOREIGN KEY (branch_id) REFERENCES branches(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS bill_items (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  bill_id INT UNSIGNED NOT NULL,
  sort_order INT UNSIGNED NOT NULL DEFAULT 0,
  description VARCHAR(255) NOT NULL,
  purity ENUM('24K','22K','20K','18K') NOT NULL,
  hallmark TINYINT(1) NOT NULL DEFAULT 0,
  gross_weight DECIMAL(10,3) NOT NULL,
  stone_weight DECIMAL(10,3) NOT NULL DEFAULT 0,
  net_weight DECIMAL(10,3) NOT NULL,
  rate_per_gram DECIMAL(10,2) NOT NULL,
  amount DECIMAL(12,2) NOT NULL,
  CONSTRAINT fk_billitems_bill FOREIGN KEY (bill_id) REFERENCES bills(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS bill_amount_audit (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  bill_id INT UNSIGNED NOT NULL,
  old_amount DECIMAL(12,2) NOT NULL,
  new_amount DECIMAL(12,2) NOT NULL,
  changed_by INT UNSIGNED NOT NULL,
  changed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_billamountaudit_bill FOREIGN KEY (bill_id) REFERENCES bills(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ---------------------------------------------------------------------
-- Audit log (edits, cancels, settings changes)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS audit_log (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NULL,
  action VARCHAR(50) NOT NULL,
  entity_type VARCHAR(50) NOT NULL,
  entity_id VARCHAR(50) NULL,
  details JSON NULL,
  ip_address VARCHAR(45) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_audit_entity (entity_type, entity_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ---------------------------------------------------------------------
-- Settings (global = branch_id NULL, or per-branch)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS settings (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  branch_id INT UNSIGNED NULL,
  setting_key VARCHAR(100) NOT NULL,
  setting_value LONGTEXT NULL,
  updated_by INT UNSIGNED NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_settings_key (branch_id, setting_key),
  CONSTRAINT fk_settings_branch FOREIGN KEY (branch_id) REFERENCES branches(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ---------------------------------------------------------------------
-- Public website: gold rates and enquiries
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS gold_rates (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  rate_date DATE NOT NULL,
  purity ENUM('24K','22K','20K','18K') NOT NULL,
  rate_per_gram DECIMAL(10,2) NOT NULL,
  updated_by INT UNSIGNED NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_rate_date_purity (rate_date, purity)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS enquiries (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  mobile VARCHAR(15) NOT NULL,
  purity ENUM('24K','22K','20K','18K') NOT NULL,
  grams DECIMAL(10,3) NOT NULL,
  rate_per_gram DECIMAL(10,2) NOT NULL,
  estimated_amount DECIMAL(12,2) NOT NULL,
  ip_address VARCHAR(45) NULL,
  status ENUM('new','contacted','closed') NOT NULL DEFAULT 'new',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_enquiries_mobile (mobile)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS enquiry_rate_limit (
  ip_address VARCHAR(45) PRIMARY KEY,
  attempts INT UNSIGNED NOT NULL DEFAULT 0,
  window_started_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

SET FOREIGN_KEY_CHECKS = 1;
