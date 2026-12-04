(() => {
  const panel = document.getElementById("panelPrincipal");
  const musica = document.getElementById("musicaAdmin");
  const video = document.getElementById("musicaVideo");
  const marco = document.getElementById("musicaMarco");
  const estado = document.getElementById("musicaEstado");
  const enlace = document.getElementById("musicaEnlace");
  const resultados = document.getElementById("musicaResultados");
  const luces = document.getElementById("musicaLuces");
  const idValido = /^[A-Za-z0-9_-]{11}$/;
  let api;
  let player;
  let activo = false;
  let busquedaActual;

  function actualizarLuces() {
    document.body.classList.toggle("musica-luces", activo && luces.checked);
    musica.classList.toggle("reproduciendo", activo);
  }

  function cerrarVideo() {
    if (player) player.destroy();
    player = undefined;
    marco.replaceChildren();
    video.hidden = true;
    activo = false;
    actualizarLuces();
  }

  function cargarApi() {
    if (!api) {
      api = new Promise((resolve, reject) => {
        const script = document.createElement("script");
        const timer = setTimeout(() => {
          script.remove();
          reject(new Error("YouTube tardó demasiado en responder."));
        }, 8000);
        window.onYouTubeIframeAPIReady = () => {
          clearTimeout(timer);
          resolve(window.YT);
        };
        script.onerror = () => {
          clearTimeout(timer);
          script.remove();
          reject(new Error("No se pudo conectar con YouTube."));
        };
        script.src = "https://www.youtube.com/iframe_api";
        document.head.appendChild(script);
      }).catch(error => {
        api = undefined;
        throw error;
      });
    }
    return api;
  }

  async function abrirVideo(id) {
    if (!idValido.test(id)) return;
    cerrarVideo();
    const punto = document.createElement("div");
    marco.replaceChildren(punto);
    try {
      const yt = await cargarApi();
      if (!punto.isConnected || !musica.open || panel.classList.contains("oculto")) return;
      video.hidden = false;
      player = new yt.Player(punto, {
        width: 340, height: 210, videoId: id,
        playerVars: { origin: location.origin, playsinline: 1 },
        events: {
          onStateChange(event) {
            activo = event.data === yt.PlayerState.PLAYING;
            actualizarLuces();
          },
          onError() {
            cerrarVideo();
            estado.textContent = "Este video no se puede reproducir aquí. Prueba con otro.";
          }
        }
      });
    } catch (error) {
      estado.textContent = error.message;
    }
  }

  document.getElementById("musicaBuscar").addEventListener("submit", async event => {
    event.preventDefault();
    const consulta = document.getElementById("musicaConsulta").value.trim();
    if (!consulta) return;
    busquedaActual?.abort();
    const solicitud = new AbortController();
    busquedaActual = solicitud;
    resultados.replaceChildren();
    resultados.hidden = true;
    enlace.href = "https://www.youtube.com/results?" + new URLSearchParams({ search_query: consulta });
    enlace.hidden = false;
    estado.textContent = "Buscando en YouTube…";
    try {
      const respuesta = await fetch("/api/admin/musica/buscar?" + new URLSearchParams({ q: consulta }), {
        signal: solicitud.signal
      });
      if (!respuesta.ok) throw new Error("Búsqueda integrada no disponible");
      const datos = await respuesta.json();
      if (!datos.disponible) throw new Error("Búsqueda integrada no disponible");
      for (const item of datos.resultados) {
        if (!idValido.test(item.id)) continue;
        const fila = document.createElement("li");
        const boton = document.createElement("button");
        boton.type = "button";
        boton.textContent = item.titulo + " · " + item.canal;
        boton.addEventListener("click", () => abrirVideo(item.id));
        fila.append(boton);
        resultados.append(fila);
      }
      resultados.hidden = !resultados.childElementCount;
      estado.textContent = resultados.hidden ? "YouTube no encontró videos que se puedan reproducir aquí." : "Resultados de YouTube";
    } catch {
      if (!solicitud.signal.aborted) estado.textContent = "Abre los resultados en YouTube y pega aquí el enlace de la canción que elijas.";
    }
  });

  document.getElementById("musicaAbrir").addEventListener("submit", event => {
    event.preventDefault();
    try {
      const url = new URL(document.getElementById("musicaUrl").value);
      const host = url.hostname.toLowerCase();
      const partes = url.pathname.split("/");
      const id = host === "youtu.be" ? partes[1] :
        ["youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com"].includes(host)
          ? url.searchParams.get("v") || (["shorts", "embed", "live"].includes(partes[1]) ? partes[2] : "")
          : "";
      if (!idValido.test(id || "")) throw new Error("Enlace inválido");
      estado.textContent = "";
      abrirVideo(id);
    } catch {
      estado.textContent = "Pega un enlace válido a un video de YouTube.";
    }
  });

  luces.addEventListener("change", actualizarLuces);
  document.getElementById("musicaCerrar").addEventListener("click", cerrarVideo);
  musica.addEventListener("toggle", () => { if (!musica.open) cerrarVideo(); });
  new MutationObserver(() => {
    if (panel.classList.contains("oculto")) {
      cerrarVideo();
      musica.open = false;
    }
  }).observe(panel, { attributes: true, attributeFilter: ["class"] });
})();
