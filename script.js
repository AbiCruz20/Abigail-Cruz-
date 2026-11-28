const WHATSAPP = "528184724203";

const botonMenu = document.getElementById("boton-menu");
const menu = document.getElementById("menu-principal");
if (botonMenu && menu) {
  botonMenu.addEventListener("click", () => {
    const abierto = menu.classList.toggle("abierto");
    botonMenu.setAttribute("aria-expanded", abierto);
  });
}

document.querySelectorAll(".carrusel").forEach((carrusel) => {
  const pista = carrusel.querySelector(".pista");
  const diapositivas = Array.from(pista.children);
  const anterior = carrusel.querySelector(".anterior");
  const siguiente = carrusel.querySelector(".siguiente");
  const puntos = carrusel.querySelector(".puntos");

  const paso = () => {
    const separacion = parseFloat(getComputedStyle(pista).columnGap) || 0;
    return diapositivas[0].getBoundingClientRect().width + separacion;
  };

  anterior.addEventListener("click", () => pista.scrollBy({ left: -paso(), behavior: "smooth" }));
  siguiente.addEventListener("click", () => pista.scrollBy({ left: paso(), behavior: "smooth" }));

  diapositivas.forEach((_, i) => {
    const punto = document.createElement("button");
    punto.className = "punto";
    punto.type = "button";
    punto.setAttribute("aria-label", "Ir a la diapositiva " + (i + 1));
    punto.addEventListener("click", () =>
      pista.scrollTo({ left: diapositivas[i].offsetLeft - diapositivas[0].offsetLeft, behavior: "smooth" })
    );
    puntos.appendChild(punto);
  });

  const marcarPunto = () => {
    const indice = Math.min(diapositivas.length - 1, Math.round(pista.scrollLeft / paso()));
    puntos.querySelectorAll(".punto").forEach((p, i) => p.classList.toggle("activo", i === indice));
  };
  pista.addEventListener("scroll", marcarPunto, { passive: true });
  window.addEventListener("resize", marcarPunto);
  marcarPunto();
});

const botonesFiltro = document.querySelectorAll(".filtros button");
const tarjetasDestino = document.querySelectorAll("[data-categoria]");
botonesFiltro.forEach((boton) => {
  boton.addEventListener("click", () => {
    botonesFiltro.forEach((b) => {
      b.classList.remove("activo");
      b.setAttribute("aria-pressed", "false");
    });
    boton.classList.add("activo");
    boton.setAttribute("aria-pressed", "true");
    const filtro = boton.dataset.filtro;
    tarjetasDestino.forEach((t) => {
      t.hidden = !(filtro === "todos" || t.dataset.categoria === filtro);
    });
  });
});

const contadores = document.querySelectorAll("[data-meta]");
if (contadores.length && "IntersectionObserver" in window) {
  const observador = new IntersectionObserver((entradas) => {
    entradas.forEach((entrada) => {
      if (!entrada.isIntersecting) return;
      const el = entrada.target;
      const meta = Number(el.dataset.meta);
      const sufijo = el.dataset.sufijo || "";
      let actual = 0;
      const paso = Math.max(1, Math.ceil(meta / 50));
      const reloj = setInterval(() => {
        actual = Math.min(meta, actual + paso);
        el.textContent = actual + sufijo;
        if (actual >= meta) clearInterval(reloj);
      }, 25);
      observador.unobserve(el);
    });
  });
  contadores.forEach((c) => observador.observe(c));
}

/* =====================================================================
   Formularios + base de datos (Supabase)
   Reservaciones, cotizaciones y reseñas se guardan en la base de datos.
   Si la base falla, reservaciones y cotizaciones tienen respaldo por WhatsApp.
   ===================================================================== */
function configSupabase() {
  const c = window.MS_CONFIG;
  if (!c || !c.SUPABASE_URL || !c.SUPABASE_KEY || c.SUPABASE_URL.indexOf("TU-PROYECTO") !== -1) return null;
  return c;
}

async function supabaseFetch(ruta, opciones) {
  const c = configSupabase();
  if (!c) return null;
  const control = new AbortController();
  const limite = setTimeout(() => control.abort(), 8000);
  try {
    const r = await fetch(c.SUPABASE_URL + "/rest/v1/" + ruta, {
      method: opciones.method,
      headers: Object.assign({ apikey: c.SUPABASE_KEY, "Content-Type": "application/json" }, opciones.headers || {}),
      body: opciones.body,
      signal: control.signal,
    });
    return r.ok ? r : null;
  } catch (e) {
    return null;
  } finally {
    clearTimeout(limite);
  }
}

async function guardarEn(tabla, datos) {
  const r = await supabaseFetch(tabla, { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify(datos) });
  return !!r;
}

function validarCampos(form) {
  let ok = true;
  form.querySelectorAll(".campo[data-requerido]").forEach((campo) => {
    const c = campo.querySelector("input, select, textarea");
    const v = c.value.trim();
    let valido = v !== "";
    if (valido && c.type === "tel") valido = /^[0-9\s()+-]{10,}$/.test(v);
    if (valido && c.type === "email") valido = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
    if (valido && c.dataset.min) valido = v.length >= Number(c.dataset.min);
    campo.classList.toggle("invalido", !valido);
    if (!valido) ok = false;
  });
  return ok;
}

function mostrarMensaje(el, texto, fallo, enlace) {
  el.textContent = texto;
  el.classList.toggle("fallo", !!fallo);
  if (enlace) {
    el.appendChild(document.createTextNode(" "));
    const a = document.createElement("a");
    a.href = enlace.url;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    a.style.textDecoration = "underline";
    a.textContent = enlace.texto;
    el.appendChild(a);
  }
  el.style.display = "block";
}

function conectarFormulario(id, tabla, op) {
  const form = document.getElementById(id);
  if (!form) return;
  const aviso = form.querySelector(".exito");

  form.addEventListener("submit", async (evento) => {
    evento.preventDefault();
    if (!validarCampos(form)) {
      aviso.style.display = "none";
      return;
    }
    // Anti-spam: el campo oculto "website" solo lo llenan los robots.
    const trampa = form.querySelector('input[name="website"]');
    if (trampa && trampa.value) return;

    const datos = op.datos(form.elements);
    const problema = op.validar ? op.validar(datos) : "";
    if (problema) {
      mostrarMensaje(aviso, problema, true);
      return;
    }

    const textoWA = op.whatsapp ? op.whatsapp(datos) : null;
    const enlaceWA = textoWA ? "https://wa.me/" + WHATSAPP + "?text=" + encodeURIComponent(textoWA) : null;

    const boton = form.querySelector('button[type="submit"]');
    const textoBoton = boton.textContent;
    boton.disabled = true;
    boton.textContent = "Enviando...";
    const guardado = await guardarEn(tabla, datos);
    boton.disabled = false;
    boton.textContent = textoBoton;

    if (guardado) {
      mostrarMensaje(aviso, op.ok, false, enlaceWA ? { url: enlaceWA, texto: "Escríbenos por WhatsApp" } : null);
      form.reset();
      if (op.despues) op.despues();
    } else if (enlaceWA) {
      // Si la base de datos falla, el cliente NUNCA se pierde: respaldo por WhatsApp.
      mostrarMensaje(aviso, op.fallo, true, { url: enlaceWA, texto: "Envíala por WhatsApp aquí" });
      window.open(enlaceWA, "_blank", "noopener");
    } else {
      mostrarMensaje(aviso, op.fallo, true);
    }
  });
}

const hoyISO = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};

// ----- Reservaciones -----
const fechaSalida = document.getElementById("res-salida");
const fechaRegreso = document.getElementById("res-regreso");
if (fechaSalida && fechaRegreso) {
  fechaSalida.min = hoyISO();
  fechaRegreso.min = hoyISO();
  fechaSalida.addEventListener("change", () => { fechaRegreso.min = fechaSalida.value || hoyISO(); });
}

conectarFormulario("formulario-reserva", "reservaciones", {
  datos: (f) => ({
    nombre: f.nombre.value.trim(),
    telefono: f.telefono.value.trim(),
    correo: f.correo.value.trim(),
    destino: f.destino.value,
    paquete: f.paquete.value || null,
    fecha_salida: f.fecha_salida.value,
    fecha_regreso: f.fecha_regreso.value,
    personas: Math.max(1, parseInt(f.personas.value, 10) || 1),
    mensaje: f.mensaje.value.trim() || null,
  }),
  validar: (d) => {
    if (d.fecha_salida < hoyISO()) return "La fecha de salida no puede ser anterior a hoy.";
    if (d.fecha_regreso < d.fecha_salida) return "La fecha de regreso debe ser igual o posterior a la de salida.";
    return "";
  },
  whatsapp: (d) =>
    "Hola, soy " + d.nombre + ". Quiero reservar un viaje a " + d.destino +
    (d.paquete ? " (paquete: " + d.paquete + ")" : "") +
    ", del " + d.fecha_salida + " al " + d.fecha_regreso + ", para " + d.personas +
    " persona(s). " + (d.mensaje || "") + " Mi teléfono: " + d.telefono + ".",
  ok: "¡Reservación recibida! Te contactaremos para confirmar disponibilidad.",
  fallo: "No pudimos guardar tu reservación en este momento, pero no te preocupes:",
});

// ----- Cotización / contacto -----
conectarFormulario("formulario-contacto", "solicitudes", {
  datos: (f) => ({
    nombre: f.nombre.value.trim(),
    telefono: f.telefono.value.trim(),
    destino: f.destino.value,
    paquete: f.paquete.value || null,
    personas: Math.max(1, parseInt(f.personas.value, 10) || 1),
    mensaje: f.mensaje.value.trim(),
  }),
  whatsapp: (d) =>
    "Hola, soy " + d.nombre + ". Me interesa viajar a: " + d.destino +
    (d.paquete ? ", paquete: " + d.paquete : "") + " (" + d.personas + " persona(s)). " +
    d.mensaje + " Mi teléfono: " + d.telefono + ".",
  ok: "¡Listo! Recibimos tu solicitud y te contactaremos muy pronto. ¿Quieres adelantar la plática?",
  fallo: "No pudimos guardar tu solicitud en este momento, pero no te preocupes:",
});

// ----- Reseñas -----
async function cargarResenas() {
  const lista = document.getElementById("lista-resenas");
  if (!lista) return;
  const r = await supabaseFetch(
    "resenas?select=nombre,destino,calificacion,comentario,creado_en&aprobada=eq.true&order=creado_en.desc&limit=12",
    { method: "GET" }
  );
  lista.textContent = "";
  const nota = (t) => {
    const p = document.createElement("p");
    p.className = "sin-resenas";
    p.textContent = t;
    lista.appendChild(p);
  };
  if (!r) return nota("Las reseñas no están disponibles por ahora.");
  const filas = await r.json();
  if (!filas.length) return nota("Aún no hay reseñas publicadas. ¡Sé la primera en dejar una!");
  filas.forEach((f) => {
    const art = document.createElement("article");
    art.className = "resena";
    const est = document.createElement("div");
    est.className = "estrellas";
    est.setAttribute("aria-label", f.calificacion + " de 5 estrellas");
    est.textContent = "★".repeat(f.calificacion) + "☆".repeat(5 - f.calificacion);
    const txt = document.createElement("p");
    txt.textContent = f.comentario;
    const pie = document.createElement("small");
    pie.textContent = f.nombre + " · " + f.destino + " · " +
      new Date(f.creado_en).toLocaleDateString("es-MX", { year: "numeric", month: "long" });
    art.append(est, txt, pie);
    lista.appendChild(art);
  });
}

conectarFormulario("formulario-resena", "resenas", {
  datos: (f) => ({
    nombre: f.nombre.value.trim(),
    destino: f.destino.value,
    calificacion: parseInt(f.calificacion.value, 10),
    comentario: f.comentario.value.trim(),
  }),
  ok: "¡Gracias por tu reseña! Se publicará en la página en cuanto sea aprobada.",
  fallo: "No pudimos guardar tu reseña en este momento. Inténtalo de nuevo más tarde.",
});
cargarResenas();

// ----- Pestañas -----
const pestanas = Array.from(document.querySelectorAll('.pestanas [role="tab"]'));
function activarPestana(tab) {
  pestanas.forEach((t) => {
    const activa = t === tab;
    t.setAttribute("aria-selected", activa ? "true" : "false");
    const panel = document.getElementById(t.getAttribute("aria-controls"));
    if (panel) panel.hidden = !activa;
  });
}
pestanas.forEach((t) =>
  t.addEventListener("click", () => {
    activarPestana(t);
    history.replaceState(null, "", "#" + t.dataset.pestana);
  })
);
const pestanaInicial = pestanas.find((t) => t.dataset.pestana === location.hash.slice(1));
if (pestanaInicial) activarPestana(pestanaInicial);

document.querySelectorAll(".rejilla").forEach((rejilla) => {
  if (rejilla.closest(".estadisticas")) return;
  const puntos = document.createElement("div");
  puntos.className = "puntos";
  rejilla.insertAdjacentElement("afterend", puntos);

  const visibles = () => Array.from(rejilla.children).filter((t) => !t.hidden);

  const dibujar = () => {
    puntos.innerHTML = "";
    visibles().forEach((t, i) => {
      const punto = document.createElement("button");
      punto.className = "punto";
      punto.type = "button";
      punto.setAttribute("aria-label", "Ir a la tarjeta " + (i + 1));
      punto.addEventListener("click", () => {
        const centro = t.offsetLeft - (rejilla.clientWidth - t.offsetWidth) / 2;
        rejilla.scrollTo({ left: centro, behavior: "smooth" });
      });
      puntos.appendChild(punto);
    });
    marcar();
  };

  const marcar = () => {
    const tarjetas = visibles();
    if (!tarjetas.length) return;
    const centro = rejilla.scrollLeft + rejilla.clientWidth / 2;
    let activo = 0, minimo = Infinity;
    tarjetas.forEach((t, i) => {
      const d = Math.abs(t.offsetLeft + t.offsetWidth / 2 - centro);
      if (d < minimo) { minimo = d; activo = i; }
    });
    puntos.querySelectorAll(".punto").forEach((p, i) => p.classList.toggle("activo", i === activo));
  };

  rejilla.addEventListener("scroll", marcar, { passive: true });
  window.addEventListener("resize", marcar);
  document.querySelectorAll(".filtros button").forEach((b) =>
    b.addEventListener("click", () => { rejilla.scrollLeft = 0; setTimeout(dibujar, 0); })
  );
  dibujar();
});
