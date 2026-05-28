-- Data Breach Compliance Tracker - MySQL schema

CREATE DATABASE IF NOT EXISTS breach_tracker;
USE breach_tracker;

CREATE TABLE IF NOT EXISTS breaches (
    id VARCHAR(10) PRIMARY KEY,
    org VARCHAR(255) NOT NULL,
    discovered DATETIME NOT NULL,
    affected INT NOT NULL,
    severity VARCHAR(20) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'active',
    desc_text TEXT,
    progress INT DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS breach_data_types (
    id INT AUTO_INCREMENT PRIMARY KEY,
    breach_id VARCHAR(10) NOT NULL,
    data_type VARCHAR(50) NOT NULL,
    FOREIGN KEY (breach_id) REFERENCES breaches(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS breach_regs (
    id INT AUTO_INCREMENT PRIMARY KEY,
    breach_id VARCHAR(10) NOT NULL,
    reg_code VARCHAR(20) NOT NULL,
    FOREIGN KEY (breach_id) REFERENCES breaches(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS deadlines (
    id INT AUTO_INCREMENT PRIMARY KEY,
    breach_id VARCHAR(10) NOT NULL,
    regulation VARCHAR(20) NOT NULL,
    name VARCHAR(100) NOT NULL,
    notify_to VARCHAR(255) NOT NULL,
    deadline DATETIME NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'Not Started',
    FOREIGN KEY (breach_id) REFERENCES breaches(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS evidence_files (
    id INT AUTO_INCREMENT PRIMARY KEY,
    breach_id VARCHAR(10) NOT NULL,
    file_name VARCHAR(255) NOT NULL,
    s3_key VARCHAR(500) NOT NULL,
    uploaded_at DATETIME NOT NULL,
    FOREIGN KEY (breach_id) REFERENCES breaches(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS audit_logs (
    id INT AUTO_INCREMENT PRIMARY KEY,
    breach_id VARCHAR(10) NOT NULL,
    action VARCHAR(500) NOT NULL,
    timestamp DATETIME NOT NULL,
    FOREIGN KEY (breach_id) REFERENCES breaches(id) ON DELETE CASCADE
);
