<?php
// ============================================================
// exportar.php · descarga los eventos del usuario en JSON
// Solo LEE de la base de datos (no modifica nada).
// Formato igual al de agenda-ia: arreglo de eventos con
// id, titulo, fecha, hora, categoria, descripcion y creadoEn.
// ============================================================
require __DIR__ . '/partes/sesion.php';   // sin sesión → login
require_once __DIR__ . '/conexion.php';

try {
  $stmt = $mysqli->prepare(
    'SELECT e.id, e.titulo, e.fecha, e.hora, e.descripcion, e.creado_en,
            c.nombre AS categoria
       FROM eventos e
       JOIN categorias c ON c.id = e.categoria_id
      WHERE e.usuario_id = ?
      ORDER BY e.fecha, e.hora, e.id'
  );
  $stmt->bind_param('i', $usuarioId);
  $stmt->execute();
  $filas = $stmt->get_result()->fetch_all(MYSQLI_ASSOC);
  $stmt->close();
  $mysqli->close();
} catch (mysqli_sql_exception $ex) {
  header('Location: respaldo.php?error=1');
  exit;
}

$eventos = [];
foreach ($filas as $f) {
  $eventos[] = [
    'id'          => (string) $f['id'],
    'titulo'      => $f['titulo'],
    'fecha'       => $f['fecha'],                                   // 2026-12-05
    'hora'        => $f['hora'] ? substr($f['hora'], 0, 5) : '',    // "10:30" o ""
    'categoria'   => $f['categoria'],                               // "Trabajo", "Ocio / Deporte"...
    'descripcion' => (string) $f['descripcion'],
    'creadoEn'    => (new DateTime($f['creado_en']))->format('c'),    // 2026-12-01T10:00:00+00:00
  ];
}

$nombreArchivo = 'agendaweb-eventos-' . date('Y-m-d') . '.json';

header('Content-Type: application/json; charset=utf-8');
header('Content-Disposition: attachment; filename="' . $nombreArchivo . '"');
header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store');

echo json_encode($eventos, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
