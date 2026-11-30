"use strict";

// Constantes del modelo de datos
const CLAVE_STORAGE = "agendaweb.eventos";
const CATEGORIAS_VALIDAS = [
  "Trabajo",
  "Personal",
  "Estudio",
  "Ocio / Deporte"
];
const RETRASO_BUSQUEDA_MS = 300;

// Estado en memoria de la aplicación
const estado = {
  eventos: [],
  idEnEdicion: null,
  textoBusqueda: "",
  categoriaFiltro: "Todas",
  almacenamientoDanado: false
};

let temporizadorBusqueda = null;

// Referencias a elementos del DOM
const dom = {
  avisoGlobal: document.getElementById("aviso-global"),
  avisoGlobalTexto: document.getElementById("aviso-global-texto"),
  btnRestablecerStorage: document.getElementById("btn-restablecer-storage"),

  panelFormulario: document.getElementById("panel-formulario"),
  tituloFormulario: document.getElementById("titulo-formulario"),
  formEvento: document.getElementById("form-evento"),
  campoTitulo: document.getElementById("campo-titulo"),
  campoFecha: document.getElementById("campo-fecha"),
  campoHora: document.getElementById("campo-hora"),
  campoCategoria: document.getElementById("campo-categoria"),
  campoDescripcion: document.getElementById("campo-descripcion"),

  errorTitulo: document.getElementById("error-titulo"),
  errorFecha: document.getElementById("error-fecha"),
  errorHora: document.getElementById("error-hora"),
  errorCategoria: document.getElementById("error-categoria"),
  errorDescripcion: document.getElementById("error-descripcion"),

  btnGuardar: document.getElementById("btn-guardar"),
  btnCancelarEdicion: document.getElementById("btn-cancelar-edicion"),

  contadorEventos: document.getElementById("contador-eventos"),
  buscadorTexto: document.getElementById("buscador-texto"),
  filtroCategoria: document.getElementById("filtro-categoria"),
  btnExportar: document.getElementById("btn-exportar"),
  btnImportar: document.getElementById("btn-importar"),
  inputImportar: document.getElementById("input-importar"),
  mensajeEstado: document.getElementById("mensaje-estado"),
  listaEventos: document.getElementById("lista-eventos"),
  estadoVacio: document.getElementById("estado-vacio"),

  dialogo: document.getElementById("dialogo-confirmacion"),
  dialogoTitulo: document.getElementById("dialogo-titulo"),
  dialogoMensaje: document.getElementById("dialogo-mensaje"),
  dialogoCancelar: document.getElementById("dialogo-cancelar"),
  dialogoConfirmar: document.getElementById("dialogo-confirmar")
};

/* ==========================================================================
   PERSISTENCIA EN LOCALSTORAGE (únicas dos funciones que tocan localStorage)
   ========================================================================== */

/**
 * Lee los eventos desde localStorage y valida que el JSON sea íntegro.
 * Si el contenido está dañado, NO lo borra y reporta el problema.
 */
function cargarEventos() {
  let contenidoCrudo;

  try {
    contenidoCrudo = localStorage.getItem(CLAVE_STORAGE);
  } catch {
    return { ok: false, eventos: [] };
  }

  // Primer uso: aún no hay datos guardados
  if (contenidoCrudo === null) {
    return { ok: true, eventos: [] };
  }

  try {
    const datos = JSON.parse(contenidoCrudo);

    if (!validarArregloEventos(datos)) {
      return { ok: false, eventos: [] };
    }

    return { ok: true, eventos: datos };
  } catch {
    return { ok: false, eventos: [] };
  }
}

/**
 * Serializa y guarda el arreglo completo de eventos en localStorage.
 */
function guardarEventos(eventos) {
  try {
    const json = JSON.stringify(eventos);
    localStorage.setItem(CLAVE_STORAGE, json);
    return true;
  } catch {
    mostrarMensajeEstado(
      "No se pudieron guardar los cambios en el navegador (espacio insuficiente o bloqueado).",
      "error"
    );
    return false;
  }
}

/* ==========================================================================
   VALIDACIONES DEL MODELO DE DATOS
   ========================================================================== */

function esFechaValida(fecha) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) {
    return false;
  }
  const [anio, mes, dia] = fecha.split("-").map(Number);
  // Usar UTC evita desfases de zona horaria al validar el día del mes
  const fechaPrueba = new Date(Date.UTC(anio, mes - 1, dia));
  return (
    fechaPrueba.getUTCFullYear() === anio &&
    fechaPrueba.getUTCMonth() === mes - 1 &&
    fechaPrueba.getUTCDate() === dia
  );
}

function esHoraValida(hora) {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(hora);
}

function esFechaISOValida(valor) {
  const regexISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/;
  return regexISO.test(valor) && !Number.isNaN(Date.parse(valor));
}

function validarEventoModelo(item) {
  if (typeof item !== "object" || item === null || Array.isArray(item)) {
    return false;
  }

  const { id, titulo, fecha, hora, categoria, descripcion, creadoEn } = item;

  if (typeof id !== "string" || id.trim() === "") return false;
  if (typeof titulo !== "string" || titulo.trim() === "" || titulo.length > 120) return false;
  if (typeof fecha !== "string" || !esFechaValida(fecha)) return false;
  if (typeof hora !== "string" || (hora !== "" && !esHoraValida(hora))) return false;
  if (typeof categoria !== "string" || !CATEGORIAS_VALIDAS.includes(categoria)) return false;
  if (typeof descripcion !== "string" || descripcion.length > 500) return false;
  if (typeof creadoEn !== "string" || !esFechaISOValida(creadoEn)) return false;

  return true;
}

function validarArregloEventos(datos) {
  if (!Array.isArray(datos)) {
    return false;
  }

  const idsVistos = new Set();
  for (const item of datos) {
    if (!validarEventoModelo(item) || idsVistos.has(item.id)) {
      return false;
    }
    idsVistos.add(item.id);
  }

  return true;
}

/* ==========================================================================
   UTILIDADES DE FORMATO Y BÚSQUEDA
   ========================================================================== */

function normalizarTexto(texto) {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function formatearFecha(fechaISO) {
  const [anio, mes, dia] = fechaISO.split("-");
  return `${dia}/${mes}/${anio}`;
}

function obtenerClaseCategoria(categoria) {
  switch (categoria) {
    case "Trabajo":
      return "cat-trabajo";
    case "Personal":
      return "cat-personal";
    case "Estudio":
      return "cat-estudio";
    case "Ocio / Deporte":
      return "cat-ocio";
    default:
      return "cat-trabajo";
  }
}

function ordenarEventos(eventos) {
  return [...eventos].sort((a, b) => {
    const cmpFecha = a.fecha.localeCompare(b.fecha);
    if (cmpFecha !== 0) return cmpFecha;

    // Los eventos con hora van primero en orden; los sin hora al final del día
    const horaA = a.hora || "99:99";
    const horaB = b.hora || "99:99";
    const cmpHora = horaA.localeCompare(horaB);
    if (cmpHora !== 0) return cmpHora;

    return a.creadoEn.localeCompare(b.creadoEn);
  });
}

function obtenerEventosFiltrados() {
  const consulta = normalizarTexto(estado.textoBusqueda.trim());
  const categoria = estado.categoriaFiltro;

  const filtrados = estado.eventos.filter((evento) => {
    const coincideCategoria = categoria === "Todas" || evento.categoria === categoria;
    if (!coincideCategoria) return false;

    if (consulta === "") return true;

    const tituloNorm = normalizarTexto(evento.titulo);
    const descNorm = normalizarTexto(evento.descripcion);
    return tituloNorm.includes(consulta) || descNorm.includes(consulta);
  });

  return ordenarEventos(filtrados);
}

/* ==========================================================================
   INTERFAZ: DIÁLOGO DE CONFIRMACIÓN, AVISOS Y RENDERIZADO SEGURO
   ========================================================================== */

function pedirConfirmacion(titulo, mensaje, textoConfirmar = "Confirmar") {
  return new Promise((resolver) => {
    dom.dialogoTitulo.textContent = titulo;
    dom.dialogoMensaje.textContent = mensaje;
    dom.dialogoConfirmar.textContent = textoConfirmar;

    function limpiarYResolver(resultado) {
      dom.dialogoConfirmar.removeEventListener("click", alConfirmar);
      dom.dialogoCancelar.removeEventListener("click", alCancelar);
      dom.dialogo.removeEventListener("cancel", alCancelar);
      if (dom.dialogo.open) {
        dom.dialogo.close();
      }
      resolver(resultado);
    }

    function alConfirmar() {
      limpiarYResolver(true);
    }

    function alCancelar() {
      limpiarYResolver(false);
    }

    dom.dialogoConfirmar.addEventListener("click", alConfirmar);
    dom.dialogoCancelar.addEventListener("click", alCancelar);
    dom.dialogo.addEventListener("cancel", alCancelar);

    dom.dialogo.showModal();
  });
}

function mostrarAvisoStorageDanado() {
  dom.avisoGlobalTexto.textContent =
    "Aviso: Los datos guardados en localStorage están dañados y no se pudieron leer. No se borró nada automáticamente.";
  dom.avisoGlobal.classList.remove("oculto");
  dom.btnRestablecerStorage.classList.remove("oculto");
}

function ocultarAvisoGlobal() {
  dom.avisoGlobal.classList.add("oculto");
  dom.btnRestablecerStorage.classList.add("oculto");
  dom.avisoGlobalTexto.textContent = "";
}

function mostrarMensajeEstado(texto, tipo) {
  dom.mensajeEstado.textContent = texto;
  dom.mensajeEstado.className = `mensaje-estado ${tipo}`;
}

function limpiarMensajeEstado() {
  dom.mensajeEstado.textContent = "";
  dom.mensajeEstado.className = "mensaje-estado oculto";
}

function actualizarContador(cantidadVisible, hayFiltroActivo) {
  if (hayFiltroActivo) {
    const palabra = cantidadVisible === 1 ? "evento encontrado" : "eventos encontrados";
    dom.contadorEventos.textContent = `${cantidadVisible} ${palabra}`;
  } else {
    const palabra = cantidadVisible === 1 ? "evento registrado" : "eventos registrados";
    dom.contadorEventos.textContent = `${cantidadVisible} ${palabra}`;
  }
}

/**
 * Construye una tarjeta usando exclusivamente createElement y textContent
 * para evitar cualquier interpretación de HTML en datos del usuario (XSS).
 */
function crearTarjetaEvento(evento) {
  const articulo = document.createElement("article");
  articulo.className = "tarjeta-evento";

  const cabecera = document.createElement("div");
  cabecera.className = "tarjeta-cabecera";

  const badge = document.createElement("span");
  badge.className = `etiqueta-categoria ${obtenerClaseCategoria(evento.categoria)}`;
  badge.textContent = evento.categoria;

  const fechaHora = document.createElement("span");
  fechaHora.className = "tarjeta-fecha-hora";
  fechaHora.textContent = evento.hora
    ? `${formatearFecha(evento.fecha)} · ${evento.hora} h`
    : formatearFecha(evento.fecha);

  cabecera.appendChild(badge);
  cabecera.appendChild(fechaHora);

  const titulo = document.createElement("h3");
  titulo.className = "tarjeta-titulo";
  titulo.textContent = evento.titulo;

  articulo.appendChild(cabecera);
  articulo.appendChild(titulo);

  if (evento.descripcion.trim() !== "") {
    const descripcion = document.createElement("p");
    descripcion.className = "tarjeta-descripcion";
    descripcion.textContent = evento.descripcion;
    articulo.appendChild(descripcion);
  }

  const acciones = document.createElement("div");
  acciones.className = "tarjeta-acciones";

  const btnEditar = document.createElement("button");
  btnEditar.type = "button";
  btnEditar.className = "btn btn-secundario btn-chico";
  btnEditar.textContent = "Editar";
  btnEditar.addEventListener("click", () => iniciarEdicion(evento.id));

  const btnBorrar = document.createElement("button");
  btnBorrar.type = "button";
  btnBorrar.className = "btn btn-peligro btn-chico";
  btnBorrar.textContent = "Borrar";
  btnBorrar.addEventListener("click", () => manejarBorrado(evento.id));

  acciones.appendChild(btnEditar);
  acciones.appendChild(btnBorrar);
  articulo.appendChild(acciones);

  return articulo;
}

function renderizarTablero() {
  const eventosVisibles = obtenerEventosFiltrados();
  const hayFiltroActivo =
    estado.textoBusqueda.trim() !== "" || estado.categoriaFiltro !== "Todas";

  actualizarContador(eventosVisibles.length, hayFiltroActivo);

  dom.listaEventos.replaceChildren();

  if (eventosVisibles.length === 0) {
    dom.estadoVacio.classList.remove("oculto");
    dom.estadoVacio.textContent = hayFiltroActivo
      ? "Sin resultados para tu búsqueda."
      : "Aún no tienes eventos registrados.";
    return;
  }

  dom.estadoVacio.classList.add("oculto");
  const fragmento = document.createDocumentFragment();
  for (const evento of eventosVisibles) {
    fragmento.appendChild(crearTarjetaEvento(evento));
  }
  dom.listaEventos.appendChild(fragmento);
}

/* ==========================================================================
   VALIDACIÓN Y MANEJO DEL FORMULARIO (CREAR / EDITAR)
   ========================================================================== */

function asignarErrorCampo(input, contenedorError, mensaje) {
  contenedorError.textContent = mensaje;
  if (mensaje) {
    input.setAttribute("aria-invalid", "true");
  } else {
    input.removeAttribute("aria-invalid");
  }
}

function limpiarErroresFormulario() {
  asignarErrorCampo(dom.campoTitulo, dom.errorTitulo, "");
  asignarErrorCampo(dom.campoFecha, dom.errorFecha, "");
  asignarErrorCampo(dom.campoHora, dom.errorHora, "");
  asignarErrorCampo(dom.campoCategoria, dom.errorCategoria, "");
  asignarErrorCampo(dom.campoDescripcion, dom.errorDescripcion, "");
}

function validarFormulario() {
  limpiarErroresFormulario();
  let esValido = true;

  const titulo = dom.campoTitulo.value.trim();
  const fecha = dom.campoFecha.value;
  const hora = dom.campoHora.value;
  const categoria = dom.campoCategoria.value;
  const descripcion = dom.campoDescripcion.value.trim();

  if (titulo === "") {
    asignarErrorCampo(dom.campoTitulo, dom.errorTitulo, "El título es obligatorio.");
    esValido = false;
  } else if (titulo.length > 120) {
    asignarErrorCampo(
      dom.campoTitulo,
      dom.errorTitulo,
      "El título no puede superar los 120 caracteres."
    );
    esValido = false;
  }

  if (fecha === "") {
    asignarErrorCampo(dom.campoFecha, dom.errorFecha, "La fecha es obligatoria.");
    esValido = false;
  } else if (!esFechaValida(fecha)) {
    asignarErrorCampo(dom.campoFecha, dom.errorFecha, "Ingresa una fecha válida.");
    esValido = false;
  }

  if (hora !== "" && !esHoraValida(hora)) {
    asignarErrorCampo(dom.campoHora, dom.errorHora, "La hora debe tener formato HH:MM.");
    esValido = false;
  }

  if (!CATEGORIAS_VALIDAS.includes(categoria)) {
    asignarErrorCampo(
      dom.campoCategoria,
      dom.errorCategoria,
      "Selecciona una categoría válida."
    );
    esValido = false;
  }

  if (descripcion.length > 500) {
    asignarErrorCampo(
      dom.campoDescripcion,
      dom.errorDescripcion,
      "La descripción no puede superar los 500 caracteres."
    );
    esValido = false;
  }

  return {
    esValido,
    datos: { titulo, fecha, hora, categoria, descripcion }
  };
}

function resetearFormulario() {
  estado.idEnEdicion = null;
  dom.formEvento.reset();
  limpiarErroresFormulario();
  dom.tituloFormulario.textContent = "Nuevo evento";
  dom.btnGuardar.textContent = "Guardar evento";
  dom.btnCancelarEdicion.classList.add("oculto");
}

function iniciarEdicion(id) {
  const evento = estado.eventos.find((item) => item.id === id);
  if (!evento) return;

  estado.idEnEdicion = evento.id;
  limpiarErroresFormulario();

  dom.campoTitulo.value = evento.titulo;
  dom.campoFecha.value = evento.fecha;
  dom.campoHora.value = evento.hora;
  dom.campoCategoria.value = evento.categoria;
  dom.campoDescripcion.value = evento.descripcion;

  dom.tituloFormulario.textContent = "Editar evento";
  dom.btnGuardar.textContent = "Guardar cambios";
  dom.btnCancelarEdicion.classList.remove("oculto");

  dom.panelFormulario.scrollIntoView({ behavior: "smooth", block: "nearest" });
  dom.campoTitulo.focus();
}

async function manejarEnvioFormulario(e) {
  e.preventDefault();
  limpiarMensajeEstado();

  const { esValido, datos } = validarFormulario();
  if (!esValido) return;

  // Si el almacenamiento estaba dañado, pedir confirmación antes de sobrescribirlo
  if (estado.almacenamientoDanado) {
    const confirma = await pedirConfirmacion(
      "Almacenamiento dañado",
      "Los datos previos guardados en tu navegador están dañados. Si guardas este evento, se reemplazarán esos datos dañados. ¿Deseas continuar?",
      "Sí, guardar y reemplazar"
    );
    if (!confirma) return;
    estado.almacenamientoDanado = false;
    ocultarAvisoGlobal();
  }

  let nuevosEventos;

  if (estado.idEnEdicion !== null) {
    nuevosEventos = estado.eventos.map((evento) => {
      if (evento.id !== estado.idEnEdicion) return evento;
      return {
        ...evento,
        titulo: datos.titulo,
        fecha: datos.fecha,
        hora: datos.hora,
        categoria: datos.categoria,
        descripcion: datos.descripcion
      };
    });
  } else {
    const nuevoEvento = {
      id: crypto.randomUUID(),
      titulo: datos.titulo,
      fecha: datos.fecha,
      hora: datos.hora,
      categoria: datos.categoria,
      descripcion: datos.descripcion,
      creadoEn: new Date().toISOString()
    };
    nuevosEventos = [...estado.eventos, nuevoEvento];
  }

  if (!guardarEventos(nuevosEventos)) return;

  const eraEdicion = estado.idEnEdicion !== null;
  estado.eventos = nuevosEventos;
  resetearFormulario();
  renderizarTablero();
  mostrarMensajeEstado(
    eraEdicion ? "Evento actualizado correctamente." : "Evento guardado correctamente.",
    "exito"
  );
}

async function manejarBorrado(id) {
  const evento = estado.eventos.find((item) => item.id === id);
  if (!evento) return;

  const confirma = await pedirConfirmacion(
    "Borrar evento",
    `¿Seguro que deseas borrar "${evento.titulo}"? Esta acción no se puede deshacer.`,
    "Borrar"
  );

  if (!confirma) return;

  const nuevosEventos = estado.eventos.filter((item) => item.id !== id);
  if (!guardarEventos(nuevosEventos)) return;

  estado.eventos = nuevosEventos;
  if (estado.idEnEdicion === id) {
    resetearFormulario();
  }

  renderizarTablero();
  mostrarMensajeEstado("Evento eliminado.", "exito");
}

/* ==========================================================================
   EXPORTAR E IMPORTAR JSON
   ========================================================================== */

function exportarEventosJSON() {
  const jsonFormateado = JSON.stringify(estado.eventos, null, 2);
  const blob = new Blob([jsonFormateado], { type: "application/json" });
  const url = URL.createObjectURL(blob);

  const enlace = document.createElement("a");
  enlace.href = url;
  enlace.download = "agendaweb-eventos.json";
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();

  URL.revokeObjectURL(url);
}

async function manejarImportacionJSON(e) {
  const archivo = e.target.files[0];
  // Limpiar input para permitir seleccionar de nuevo el mismo archivo
  e.target.value = "";

  if (!archivo) return;

  let textoArchivo;
  try {
    textoArchivo = await archivo.text();
  } catch {
    mostrarMensajeEstado("No se pudo leer el archivo seleccionado.", "error");
    return;
  }

  let datosImportados;
  try {
    datosImportados = JSON.parse(textoArchivo);
  } catch {
    mostrarMensajeEstado(
      "El archivo seleccionado no es un JSON válido. Tus eventos actuales no cambiaron.",
      "error"
    );
    return;
  }

  if (!validarArregloEventos(datosImportados)) {
    mostrarMensajeEstado(
      "El archivo JSON no cumple con el formato de eventos de AgendaWeb. Tus eventos actuales no cambiaron.",
      "error"
    );
    return;
  }

  const confirma = await pedirConfirmacion(
    "Reemplazar eventos actuales",
    `Se importarán ${datosImportados.length} evento(s) y se REEMPLAZARÁN tus ${estado.eventos.length} evento(s) actuales. ¿Deseas continuar?`,
    "Sí, reemplazar"
  );

  if (!confirma) return;

  if (!guardarEventos(datosImportados)) return;

  estado.eventos = datosImportados;
  estado.almacenamientoDanado = false;
  ocultarAvisoGlobal();
  resetearFormulario();
  renderizarTablero();
  mostrarMensajeEstado("Eventos importados correctamente.", "exito");
}

/* ==========================================================================
   INICIALIZACIÓN Y EVENTOS DE INTERFAZ
   ========================================================================== */

function registrarEventosUI() {
  dom.formEvento.addEventListener("submit", manejarEnvioFormulario);
  dom.btnCancelarEdicion.addEventListener("click", resetearFormulario);

  // Limpiar el error de cada campo al modificarlo
  const paresCamposError = [
    [dom.campoTitulo, dom.errorTitulo, "input"],
    [dom.campoFecha, dom.errorFecha, "change"],
    [dom.campoHora, dom.errorHora, "change"],
    [dom.campoCategoria, dom.errorCategoria, "change"],
    [dom.campoDescripcion, dom.errorDescripcion, "input"]
  ];

  for (const [campo, errorEl, tipoEvento] of paresCamposError) {
    campo.addEventListener(tipoEvento, () => asignarErrorCampo(campo, errorEl, ""));
  }

  // Buscador en vivo con espera de 300 ms
  dom.buscadorTexto.addEventListener("input", () => {
    clearTimeout(temporizadorBusqueda);
    temporizadorBusqueda = setTimeout(() => {
      estado.textoBusqueda = dom.buscadorTexto.value;
      renderizarTablero();
    }, RETRASO_BUSQUEDA_MS);
  });

  dom.filtroCategoria.addEventListener("change", () => {
    estado.categoriaFiltro = dom.filtroCategoria.value;
    renderizarTablero();
  });

  dom.btnExportar.addEventListener("click", exportarEventosJSON);
  dom.btnImportar.addEventListener("click", () => dom.inputImportar.click());
  dom.inputImportar.addEventListener("change", manejarImportacionJSON);

  dom.btnRestablecerStorage.addEventListener("click", async () => {
    const confirma = await pedirConfirmacion(
      "Restablecer almacenamiento",
      "Esto eliminará el contenido dañado guardado en localStorage y dejará tu agenda vacía. ¿Deseas continuar?",
      "Restablecer"
    );

    if (!confirma) return;

    if (guardarEventos([])) {
      estado.eventos = [];
      estado.almacenamientoDanado = false;
      ocultarAvisoGlobal();
      renderizarTablero();
      mostrarMensajeEstado("Almacenamiento restablecido correctamente.", "exito");
    }
  });
}

function iniciarApp() {
  const resultado = cargarEventos();

  if (resultado.ok) {
    estado.eventos = resultado.eventos;
  } else {
    estado.almacenamientoDanado = true;
    mostrarAvisoStorageDanado();
  }

  registrarEventosUI();
  renderizarTablero();
}

iniciarApp();
