<?php
require __DIR__ . '/partes/sesion.php';   // página: sin sesión → login

function e(?string $texto): string
{
    return htmlspecialchars($texto ?? '', ENT_QUOTES, 'UTF-8');
}

// Las categorías del filtro: son pocas y no cambian, las pone PHP
require __DIR__ . '/conexion.php';
$categorias = $mysqli->query('SELECT id, nombre FROM categorias ORDER BY nombre')
                     ->fetch_all(MYSQLI_ASSOC);
$mysqli->close();
?>
<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Explorar · AgendaWeb</title>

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
          <a href="explorar.php" class="nav__link is-active" aria-current="page">Explorar</a>
          <a href="registrar.php" class="nav__link">Nuevo evento</a>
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
    <div class="page__header">
      <div>
        <h1 class="page__title">Explorar</h1>
        <p class="page__subtitle" id="estado" role="status">Cargando eventos…</p>
      </div>
    </div>

    <form class="buscador" id="filtros" role="search">
      <input class="form-input" type="search" id="q" maxlength="60"
             placeholder="Escribe para buscar…" aria-label="Buscar eventos">
      <select class="form-select" id="categoria" aria-label="Filtrar por categoría">
        <option value="0">Todas las categorías</option>
        <?php foreach ($categorias as $cat): ?>
          <option value="<?= (int) $cat['id'] ?>"><?= e($cat['nombre']) ?></option>
        <?php endforeach; ?>
      </select>
    </form>

    <section class="card-list" id="lista" aria-label="Eventos" aria-live="polite"></section>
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
    })();
  </script>
  <script src="js/explorar.js"></script>
</body>
</html>
