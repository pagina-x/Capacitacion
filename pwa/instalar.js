const instalarApp = document.getElementById("instalarApp");
const tituloInstalacion = instalarApp.querySelector("summary");
let solicitudInstalacion;

if (navigator.standalone === true) {
  instalarApp.hidden = true;
}

window.addEventListener("beforeinstallprompt", (evento) => {
  evento.preventDefault();
  solicitudInstalacion = evento;
});

tituloInstalacion.addEventListener("click", async (evento) => {
  if (!solicitudInstalacion) return;

  evento.preventDefault();
  const solicitud = solicitudInstalacion;
  solicitudInstalacion = null;
  try {
    await solicitud.prompt();
  } catch {
    instalarApp.open = true;
  }
});

window.addEventListener("appinstalled", () => {
  solicitudInstalacion = null;
  instalarApp.hidden = true;
});
