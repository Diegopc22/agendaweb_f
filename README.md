# AgendaWeb

Agenda web personal para registrar, consultar, editar y borrar eventos (exámenes, juntas, citas, entregas). Está pensada para estudiantes y personas que quieren tener sus pendientes en un solo lugar, con cuenta propia: cada usuario ve únicamente sus eventos.

Proyecto del curso **Desarrollo de Aplicaciones Web (IFC-1021)** · Diego Plascencia Camarena · Ciclo 2026-B.

## Funciones

- **Cuentas:** registro e inicio de sesión (contraseñas con `password_hash`) y cierre de sesión.
- **CRUD de eventos:** crear, listar como tarjetas, editar y borrar (con confirmación).
- **Búsqueda:** por título o descripción y por categoría, con consultas preparadas.
- **Explorar:** página que carga los eventos con `fetch` desde la API, filtra mientras escribes y muestra mensajes claros si hay error o la sesión terminó.
- **API JSON (`api.php`):** devuelve los eventos del usuario con sesión (200) o un error 401 sin sesión.
- **Tema claro/oscuro** y diseño responsivo.

## Tecnologías

PHP 7.4 · MySQL (mysqli) · HTML · CSS · JavaScript (vanilla) · Git/GitHub · desplegada en DomCloud.

## Estructura

```
├─ index.php · registrar.php · editar.php · borrar.php   CRUD de eventos
├─ registro.php · login.php · logout.php                 cuentas y sesión
├─ explorar.php + js/explorar.js                         búsqueda en vivo (fetch)
├─ api.php                                               eventos en JSON
├─ partes/sesion.php                                     guardia de sesión
├─ css/estilos.css
├─ db.sql                                                base de datos
└─ conexion.ejemplo.php                                  plantilla de conexión
```

## Cómo correrla

1. **Crear la base de datos.** Crea una base MySQL vacía (en DomCloud, desde el panel; en local, por ejemplo `agenda`) y ejecuta `db.sql` en ella desde phpMyAdmin (pestaña SQL). El script no borra nada existente.
2. **Configurar la conexión.** Copia `conexion.ejemplo.php` como `conexion.php` y escribe tu usuario, contraseña y nombre de base. Este archivo **no se versiona** (está en `.gitignore`).
3. **Abrir la app.**
   - Local: `php -S localhost:8000` dentro de la carpeta del proyecto y abre `http://localhost:8000`.
   - Producción: abre la URL pública.
4. Crea tu cuenta en `registro.php`. Para datos de ejemplo, ejecuta `datos_muestra.sql` después de cambiar el correo que trae por el tuyo.

## Seguridad

- Contraseñas con `password_hash` / `password_verify`.
- Consultas preparadas contra inyección SQL.
- Salida escapada con `htmlspecialchars` (PHP) y `textContent` (JavaScript) contra XSS.
- Cada consulta filtra por el usuario de la sesión.
- `conexion.php` fuera del repositorio.

## URL en vivo

https://agendaweb-diegopc.domcloud.dev/

Cuenta de prueba: _(escribe aquí el correo y la contraseña de tu cuenta de prueba)_
