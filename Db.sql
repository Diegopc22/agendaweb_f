-- ============================================================
-- db.sql · esquema de AgendaWeb (categorias, usuarios, eventos)
-- SEGURO: usa IF NOT EXISTS, no borra tablas ni datos. Se puede
-- ejecutar varias veces.
--
-- Selecciona tu base de datos en phpMyAdmin (o ejecuta antes
-- "USE nombre_de_tu_base;") y pega todo este archivo.
-- ============================================================

CREATE TABLE IF NOT EXISTS categorias (
  id     INT AUTO_INCREMENT PRIMARY KEY,
  nombre VARCHAR(50) NOT NULL UNIQUE
) CHARACTER SET utf8mb4;

INSERT IGNORE INTO categorias (id, nombre) VALUES
  (1, 'Trabajo'), (2, 'Personal'), (3, 'Estudio'), (4, 'Ocio / Deporte');

CREATE TABLE IF NOT EXISTS usuarios (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  nombre     VARCHAR(80)  NOT NULL,
  correo     VARCHAR(120) NOT NULL UNIQUE,
  clave_hash VARCHAR(255) NOT NULL,
  creado_en  DATETIME     DEFAULT CURRENT_TIMESTAMP
) CHARACTER SET utf8mb4;

CREATE TABLE IF NOT EXISTS eventos (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  usuario_id   INT          NOT NULL,
  titulo       VARCHAR(120) NOT NULL,
  fecha        DATE         NOT NULL,
  hora         TIME         NULL,
  categoria_id INT          NOT NULL,
  descripcion  VARCHAR(500) NULL,
  creado_en    TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_eventos_usuario
    FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
    ON DELETE CASCADE,
  CONSTRAINT fk_eventos_categoria
    FOREIGN KEY (categoria_id) REFERENCES categorias(id)
    ON DELETE RESTRICT
) CHARACTER SET utf8mb4;
