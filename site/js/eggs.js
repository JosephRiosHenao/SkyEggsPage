// Huevos míticos de la portada: pone la imagen real de cada huevo (catálogo que manda el juego,
// GET /api/catalog). Si el huevo todavía no está en el catálogo (juego sin publicar), queda el huevo dibujado.
(() => {
  const grid = document.querySelector(".myth__grid");
  if (!grid) return;
  const cards = [...grid.querySelectorAll("[data-egg]")];
  const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  fetch("/api/catalog", { headers: { accept: "application/json" } })
    .then((r) => (r.ok ? r.json() : { items: [] }))
    .then(({ items = [] }) => {
      const byName = new Map(items.filter((i) => i.kind === "egg" && i.image).map((i) => [norm(i.name), i]));
      for (const card of cards) {
        const item = byName.get(norm(card.dataset.egg));
        if (!item) continue;
        const img = document.createElement("img");
        img.src = item.image;
        img.alt = "";
        img.width = 96; img.height = 96;
        img.loading = "lazy";
        img.decoding = "async";
        img.addEventListener("error", () => img.remove());
        const pic = card.querySelector(".myth__pic");
        pic.classList.add("has-img");
        pic.append(img);
      }
    })
    .catch(() => { /* sin catálogo: quedan los huevos dibujados */ });
})();
