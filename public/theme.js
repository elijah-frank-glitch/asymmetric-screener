// Aplica el tema guardado antes de pintar la página. Archivo externo porque la CSP no permite scripts en línea.
try { document.documentElement.dataset.theme = localStorage.getItem("asymmetric.theme.v1") === "dark" ? "dark" : "light"; } catch { document.documentElement.dataset.theme = "light"; }
