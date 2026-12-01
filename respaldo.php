<?php
// ============================================================
// respaldo.php · exportar e importar eventos en JSON
// NO cambia el esquema de la base de datos: solo usa la tabla
// eventos que ya existe (SELECT / INSERT / DELETE de TUS eventos).
// Flujo de importar: recibir (POST) → validar TODO → guardar en una
// transacción → redirigir (PRG) con un aviso.
// ============================================================
require __DIR__ . '/partes/sesion.php';   // sin sesión → login

function e($texto) { return htmlspecialchars((string)$texto, ENT_QUOTES, 'UTF-8'); }

const MAX_BYTES   = 1048576;   // 1 MB por archivo
const MAX_EVENTOS = 1000;      // eventos por archivo

// Token CSRF: el formulario lo manda y aquí se compara (evita envíos falsificados)
if (empty($_SESSION['csrf'])) {
  $_SESSION['csrf'] = bin2hex(random_bytes(32));
}

// ---------- Validadores ----------
function fechaValida(string $f): bool
{
  $d = DateTime::createFromFormat('Y-m-d', $f);
  return $d && $d->format('Y-m-d') === $f;
}

function horaValida(string $h): bool
{
  $d = DateTime::createFromFormat('H:i', $h);
  return $d && $d->format('H:i') === $h;
}

// ---------- Importar: devuelve [éxito, mensaje] ----------
function procesarImportacion(mysqli $mysqli, int $usuarioId): array
{
  // 1) Seguridad del formulario
  if (!hash_equals($_SESSION['csrf'], (string) ($_POST['csrf'] ?? ''))) {
    return [false, 'El formulario expiró. Recarga la página e inténtalo de nuevo.'];
  }
  $modo = (($_POST['modo'] ?? '') === 'reemplazar') ? 'reemplazar' : 'agregar';
  if ($modo === 'reemplazar' && ($_POST['confirmo'] ?? '') !== '1') {
    return [false, 'Para reemplazar tus eventos debes confirmar la acción.'];
  }

  // 2) El archivo
  $arch = $_FILES['archivo'] ?? null;
  if (!$arch || $arch['error'] === UPLOAD_ERR_NO_FILE) {
    return [false, 'Elige un archivo .json para importar.'];
  }
  if ($arch['error'] !== UPLOAD_ERR_OK || !is_uploaded_file($arch['tmp_name'])) {
    return [false, 'No se pudo recibir el archivo. Intenta de nuevo.'];
  }
  if ($arch['size'] > MAX_BYTES) {
    return [false, 'El archivo es demasiado grande (máximo 1 MB).'];
  }
  $texto = file_get_contents($arch['tmp_name']);
  if ($texto === false) {
    return [false, 'No se pudo leer el archivo.'];
  }
  $texto = preg_replace('/^\xEF\xBB\xBF/', '', $texto);   // quita BOM si lo trae

  // 3) ¿Es JSON? ¿Es un arreglo de eventos?
  try {
    $datos = json_decode($texto, true, 16, JSON_THROW_ON_ERROR);
  } catch (JsonException $ex) {
    return [false, 'El archivo no es un JSON válido. Tus eventos no cambiaron.'];
  }
  if (is_array($datos) && isset($datos['eventos']) && is_array($datos['eventos'])) {
    $datos = $datos['eventos'];                            // también acepta {"eventos": [...]}
  }
  if (!is_array($datos) || $datos !== array_values($datos) || count($datos) === 0) {
    return [false, 'El archivo no cumple con el formato de eventos de AgendaWeb. Tus eventos no cambiaron.'];
  }
  if (count($datos) > MAX_EVENTOS) {
    return [false, 'El archivo tiene más de ' . MAX_EVENTOS . ' eventos. Tus eventos no cambiaron.'];
  }

  // 4) Validar CADA evento (si uno falla, no se importa nada)
  $cats = [];   // nombre en minúsculas → id
  $res = $mysqli->query('SELECT id, nombre FROM categorias');
  foreach ($res->fetch_all(MYSQLI_ASSOC) as $c) {
    $cats[mb_strtolower($c['nombre'])] = (int) $c['id'];
  }

  $limpios = [];
  $errores = [];
  foreach ($datos as $i => $ev) {
    $n = $i + 1;
    if (!is_array($ev)) {
      $errores[] = "Evento $n: no es un objeto.";
      continue;
    }
    $problemas = [];

    $titulo = $ev['titulo'] ?? null;
    if (!is_string($titulo) || trim($titulo) === '')      $problemas[] = 'título vacío';
    elseif (mb_strlen(trim($titulo)) > 120)               $problemas[] = 'título de más de 120 caracteres';

    $fecha = $ev['fecha'] ?? null;
    if (!is_string($fecha) || !fechaValida($fecha))       $problemas[] = 'fecha no válida (AAAA-MM-DD)';

    $hora = $ev['hora'] ?? '';
    if (!is_string($hora)) {
      $problemas[] = 'hora no válida';
    } else {
      if (preg_match('/^\d{2}:\d{2}:\d{2}$/', $hora)) $hora = substr($hora, 0, 5);
      if ($hora !== '' && !horaValida($hora))             $problemas[] = 'hora no válida (HH:MM)';
    }

    $categoria = $ev['categoria'] ?? null;
    $catId = is_string($categoria) ? ($cats[mb_strtolower(trim($categoria))] ?? 0) : 0;
    if ($catId === 0)                                     $problemas[] = 'categoría desconocida';

    $desc = $ev['descripcion'] ?? '';
    if (!is_string($desc))                                $problemas[] = 'descripción no válida';
    elseif (mb_strlen($desc) > 500)                       $problemas[] = 'descripción de más de 500 caracteres';

    if ($problemas) {
      $errores[] = "Evento $n: " . implode(', ', $problemas) . '.';
    } else {
      $limpios[] = [
        'titulo' => trim($titulo), 'fecha' => $fecha, 'hora' => $hora,
        'cat'    => $catId,        'desc'  => trim($desc),
      ];
    }
  }
  if ($errores) {
    $extra = count($errores) > 3 ? ' (y ' . (count($errores) - 3) . ' error(es) más)' : '';
    return [false, 'No se importó nada. ' . implode(' ', array_slice($errores, 0, 3)) . $extra];
  }

  // 5) Guardar en una transacción: o entra todo o no entra nada
  $vistos = [];   // para no duplicar: título + fecha + hora
  if ($modo === 'agregar') {
    $stmt = $mysqli->prepare('SELECT titulo, fecha, hora FROM eventos WHERE usuario_id = ?');
    $stmt->bind_param('i', $usuarioId);
    $stmt->execute();
    foreach ($stmt->get_result()->fetch_all(MYSQLI_ASSOC) as $x) {
      $h = $x['hora'] ? substr($x['hora'], 0, 5) : '';
      $vistos[$x['titulo'] . '|' . $x['fecha'] . '|' . $h] = true;
    }
    $stmt->close();
  }

  $borrados = 0; $agregados = 0; $omitidos = 0;
  $mysqli->begin_transaction();
  try {
    if ($modo === 'reemplazar') {
      $del = $mysqli->prepare('DELETE FROM eventos WHERE usuario_id = ?');
      $del->bind_param('i', $usuarioId);
      $del->execute();
      $borrados = $del->affected_rows;
      $del->close();
    }

    $ins = $mysqli->prepare(
      'INSERT INTO eventos (usuario_id, titulo, fecha, hora, categoria_id, descripcion)
       VALUES (?, ?, ?, ?, ?, ?)'
    );
    $tTitulo = $tFecha = $tHora = $tDesc = null;
    $tCat = 0;
    $ins->bind_param('isssis', $usuarioId, $tTitulo, $tFecha, $tHora, $tCat, $tDesc);

    foreach ($limpios as $ev) {
      $clave = $ev['titulo'] . '|' . $ev['fecha'] . '|' . $ev['hora'];
      if (isset($vistos[$clave])) { $omitidos++; continue; }
      $vistos[$clave] = true;

      $tTitulo = $ev['titulo'];
      $tFecha  = $ev['fecha'];
      $tHora   = ($ev['hora'] === '') ? null : $ev['hora'];   // TIME acepta NULL
      $tCat    = $ev['cat'];
      $tDesc   = ($ev['desc'] === '') ? null : $ev['desc'];
      $ins->execute();
      $agregados++;
    }
    $ins->close();
    $mysqli->commit();
  } catch (Throwable $ex) {
    $mysqli->rollback();
    return [false, 'No se pudo importar el archivo. Tus eventos no cambiaron.'];
  }

  $msg = ($modo === 'reemplazar')
    ? "Se reemplazaron tus $borrados evento(s) por $agregados importado(s)."
    : "Se importaron $agregados evento(s).";
  if ($omitidos > 0) $msg .= " Se omitieron $omitidos repetido(s).";
  return [true, $msg];
}

// ---------- Recibir (POST) ----------
require_once __DIR__ . '/conexion.php';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
  try {
    [$ok, $msg] = procesarImportacion($mysqli, $usuarioId);
  } catch (Throwable $ex) {
    [$ok, $msg] = [false, 'No se pudo importar el archivo. Tus eventos no cambiaron.'];
  }
  $_SESSION['flash'] = ['ok' => $ok, 'msg' => $msg];
  $mysqli->close();
  header('Location: respaldo.php');                        // PRG: refrescar no reenvía el archivo
  exit;
}

// ---------- Mostrar ----------
$flash = $_SESSION['flash'] ?? null;
unset($_SESSION['flash']);
if (!$flash && ($_GET['error'] ?? '') === '1') {
  $flash = ['ok' => false, 'msg' => 'No se pudo exportar tus eventos. Intenta de nuevo.'];
}

$total = 0;
try {
  $stmt = $mysqli->prepare('SELECT COUNT(*) AS total FROM eventos WHERE usuario_id = ?');
  $stmt->bind_param('i', $usuarioId);
  $stmt->execute();
  $total = (int) $stmt->get_result()->fetch_assoc()['total'];
  $stmt->close();
} catch (mysqli_sql_exception $ex) { /* se queda en 0 */ }
$mysqli->close();
?>
<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Respaldo · AgendaWeb</title>

  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Merriweather:wght@400;700&family=Raleway:wght@400;500;600;700&display=swap" rel="stylesheet">
  <script>
    (function () {
      var t = null;
      try { t = localStorage.getItem("agendaweb:tema"); } catch (e) {}
      if (!t) t = window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
      document.documentElement.setAttribute("data-theme", t);
    })();
  </script>
  <link rel="stylesheet" href="css/estilos.css">
</head>
<body class="layout">

  <header class="site-header">
    <div class="contenedor site-header__inner">
      <a href="index.php" class="logo">Agenda<span>Web</span></a>
      <div class="header__right">
        <nav class="nav">
          <span class="nav__link">Hola, <?= e($usuarioNombre) ?></span>
          <a href="index.php" class="nav__link">Mis eventos</a>
          <a href="explorar.php" class="nav__link">Explorar</a>
          <a href="registrar.php" class="nav__link">Nuevo evento</a>
          <a href="respaldo.php" class="nav__link is-active" aria-current="page">Respaldo</a>
          <a href="logout.php" class="nav__link">Salir</a>
        </nav>
        <button class="btn-tema" id="btnTema" type="button" aria-label="Cambiar a modo oscuro" title="Cambiar tema">
          <svg class="icono-luna" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>
          <svg class="icono-sol" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>
        </button>
      </div>
    </div>
  </header>

  <main class="contenedor">

    <?php if ($flash): ?>
    <div class="alert <?= $flash['ok'] ? '' : 'alert--error' ?>" role="<?= $flash['ok'] ? 'status' : 'alert' ?>"><?= $flash['ok'] ? '&#9989; ' : '' ?><?= e($flash['msg']) ?></div>
    <?php endif; ?>

    <section class="introduccion">
      <h1>Respaldo de tus eventos</h1>
      <p>Descarga tus eventos en un archivo JSON o recupéralos desde uno. Tienes <?= $total ?> evento<?= $total === 1 ? '' : 's' ?> guardado<?= $total === 1 ? '' : 's' ?>.</p>
    </section>

    <div class="rejilla">

      <section class="tarjeta" aria-labelledby="titulo-exportar">
        <h2 id="titulo-exportar">Exportar JSON</h2>
        <p class="campo__ayuda">Descarga todos tus eventos en un archivo <code>.json</code>. Es el mismo formato que usa la versión de agenda-ia.</p>
        <p style="margin-top: 1.1rem;">
          <a href="exportar.php" class="btn-primary">Descargar mis eventos</a>
        </p>
      </section>

      <section class="tarjeta" aria-labelledby="titulo-importar">
        <h2 id="titulo-importar">Importar JSON</h2>

        <form method="post" action="respaldo.php" enctype="multipart/form-data" id="formImportar">
          <input type="hidden" name="csrf" value="<?= e($_SESSION['csrf']) ?>">
          <input type="hidden" name="confirmo" id="confirmo" value="">

          <div class="campo">
            <label for="archivo">Archivo JSON</label>
            <input id="archivo" name="archivo" type="file" accept=".json,application/json" required>
            <p class="campo__ayuda">Máximo 1 MB y <?= MAX_EVENTOS ?> eventos. Se revisa todo el archivo antes de guardar: si algo no es válido, no se importa nada.</p>
          </div>

          <div class="campo">
            <label for="modo">¿Qué hacer con tus eventos actuales?</label>
            <select id="modo" name="modo">
              <option value="agregar">Agregar los del archivo (omite repetidos)</option>
              <option value="reemplazar">Reemplazar todos mis eventos por los del archivo</option>
            </select>
          </div>

          <button type="submit" class="btn-primary">Importar</button>
        </form>
      </section>

    </div>
  </main>

  <footer class="site-footer">
    AgendaWeb · Diego Plascencia Camarena · 2026
  </footer>

  <script>
    (function () {
      var btn = document.getElementById("btnTema");
      function etiqueta() {
        var oscuro = document.documentElement.dataset.theme === "dark";
        btn.setAttribute("aria-label", oscuro ? "Cambiar a modo claro" : "Cambiar a modo oscuro");
      }
      btn.addEventListener("click", function () {
        var nuevo = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
        document.documentElement.dataset.theme = nuevo;
        try { localStorage.setItem("agendaweb:tema", nuevo); } catch (e) {}
        etiqueta();
      });
      etiqueta();

      // Reemplazar borra tus eventos actuales: pide confirmación antes de enviar
      document.getElementById("formImportar").addEventListener("submit", function (ev) {
        var reemplaza = document.getElementById("modo").value === "reemplazar";
        var campo = document.getElementById("confirmo");
        campo.value = "";
        if (reemplaza) {
          if (!confirm("Se BORRARÁN tus eventos actuales y se reemplazarán por los del archivo. ¿Deseas continuar?")) {
            ev.preventDefault();
            return;
          }
          campo.value = "1";
        }
      });
    })();
  </script>
</body>
</html>
