// Captura cada pantalla del demo publicado de Rumbo (https://rumbo-honduras.vercel.app)
// a 5× de densidad: rumbo-NN.png en la carpeta indicada.
const { chromium } = require("playwright");
const path = require("node:path");
(async () => {
  const out = path.resolve(process.argv[2]);
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 5 });
  await p.goto("https://rumbo-honduras.vercel.app", { waitUntil: "networkidle" });
  await p.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 600) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 120)); } window.scrollTo(0, 0); });
  await p.waitForTimeout(1500);
  const screens = p.locator(".screen");
  const n = await screens.count();
  for (let i = 0; i < n; i++) {
    await screens.nth(i).screenshot({ path: path.join(out, `rumbo-${String(i + 1).padStart(2, "0")}.png`), animations: "disabled" });
  }
  console.log(`${n} pantallas`);
  await b.close();
})();
