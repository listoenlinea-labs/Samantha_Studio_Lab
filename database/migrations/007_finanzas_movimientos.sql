-- Ejecutar en la base de Samantha, tras respaldo. No altera expedientes ni presupuestos.
CREATE TABLE IF NOT EXISTS ssl_finance_movements (
 id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
 request_key CHAR(36) NOT NULL UNIQUE,
 kind ENUM('INGRESO','EGRESO') NOT NULL,
 movement_date DATE NOT NULL,
 category VARCHAR(100) NOT NULL,
 concept VARCHAR(250) NOT NULL,
 amount DECIMAL(12,2) NOT NULL,
 created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 voided_at TIMESTAMP NULL DEFAULT NULL,
 void_reason VARCHAR(250) NULL,
 INDEX idx_fin_date (movement_date, voided_at),
 CHECK (amount > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
