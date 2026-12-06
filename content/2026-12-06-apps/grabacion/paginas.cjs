// Páginas web publicadas, grabadas en un navegador con tamaño de teléfono:
//   paginas-landing: https://plantillas.lcfapps.com (sin precios en pantalla: se ocultan
//                    los textos con lempiras, como se quitaron las tarifas del portafolio)
//   paginas-xv:      https://xv-demo.lcfapps.com (datos de ejemplo de la demo)
//   NODE_PATH=$(npm root -g) node paginas.cjs <carpeta-de-trabajo> <carpeta-de-salida>
const fs = require("node:fs");
const path = require("node:path");
const S = require("./estudio.cjs");
const M = require("./motion.cjs");

const APP = { name: "Páginas web", initial: "✉", accent: "#A47BE6" };
const CTA = { dur: 3.0, title: "Páginas web", lead: "Pide la tuya", sub: "XV · Boda · Portafolio · por mensaje" };

/** Y absoluta (px de la página) del primer texto que empieza con `t`. */
const yOf = (page, t) => page.evaluate((t) => {
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (w.nextNode()) if (w.currentNode.nodeValue.trim().startsWith(t)) return w.currentNode.parentElement.getBoundingClientRect().top + scrollY;
  throw new Error(`No está: ${t}`);
}, t);

/** Scroll suave de la ventana hasta `y` en `ms`. */
const scrollTo = (page, y, ms) => page.evaluate(async ({ y, ms }) => {
  const from = scrollY, end = Math.max(0, Math.min(y, document.documentElement.scrollHeight - innerHeight));
  const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
  await new Promise((ok) => { const t0 = performance.now(); const step = (n) => { const t = Math.min(1, (n - t0) / ms); scrollTo(0, from + (end - from) * ease(t)); t < 1 ? requestAnimationFrame(step) : ok(); }; requestAnimationFrame(step); });
}, { y, ms });

async function grabar(page, work, name, script) {
  let n = 0;
  const r = await S.record(page, path.join(work, `pg-${name}.mp4`), async (p, mark) => {
    const tap = async (loc, pause) => { await loc.scrollIntoViewIfNeeded().catch(() => {}); mark(`tap${n++}`); await S.tap(p, loc, { pause }); };
    await script(p, tap, mark, () => n++);
  });
  r.taps = Object.keys(r.marks).filter((k) => k.startsWith("tap")).sort((a, b) => +a.slice(3) - +b.slice(3)).map((k) => r.marks[k]);
  return r;
}

async function prep(page, url) {
  await page.goto(url, { waitUntil: "networkidle" });
  await page.addStyleTag({ content: "*:focus,*:focus-visible{outline:none!important} html{scroll-behavior:auto!important}" });
  await page.waitForTimeout(1200);
}

async function grabarTodo(work) {
  const browser = await S.launch();
  const clips = {};
  {
    const { page, context } = await S.newPhone(browser);
    await prep(page, "https://plantillas.lcfapps.com");
    // Sin precios en pantalla.
    await page.evaluate(() => {
      const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      const hide = [];
      while (w.nextNode()) if (/L\s?\d[\d,]*|pago único|hosting/i.test(w.currentNode.nodeValue)) hide.push(w.currentNode.parentElement);
      hide.forEach((el) => { (el.closest("p,div,span") ?? el).style.visibility = "hidden"; });
    });
    const yDemos = await yOf(page, "Ábrelas en tu celular");
    const yBoda = await yOf(page, "Los nombres de los novios");
    const yIncl = await yOf(page, "Todo lo que tus invitados");
    const yWa = await yOf(page, "Confirmación por WhatsApp");
    clips.hero = await grabar(page, work, "hero", async (p, tap, mark) => {
      await p.waitForTimeout(1600);
      mark("baja");
      await scrollTo(p, 470, 1800);
      await p.waitForTimeout(1200);
    });
    clips.demos = await grabar(page, work, "demos", async (p, tap, mark) => {
      await scrollTo(p, yDemos - 120, 1400);
      await p.waitForTimeout(900);
      mark("xv");
      await scrollTo(p, yDemos + 180, 1500);
      await p.waitForTimeout(700);
      mark("boda");
      await scrollTo(p, yBoda - 560, 1800);
      await p.waitForTimeout(1000);
    });
    clips.incluye = await grabar(page, work, "incluye", async (p, tap, mark) => {
      await scrollTo(p, yIncl - 140, 1500);
      await p.waitForTimeout(900);
      mark("wa");
      await scrollTo(p, yWa - 240, 1400);
      await p.waitForTimeout(1200);
    });
    await context.close();
  }
  {
    const { page, context } = await S.newPhone(browser);
    await prep(page, "https://xv-demo.lcfapps.com");
    clips.sobre = await grabar(page, work, "sobre", async (p, tap) => {
      await p.waitForTimeout(1000);
      await tap(p.getByText("TOCA EL SOBRE PARA ABRIR").first(), 3400);
    });
    const yFaltan = await yOf(page, "Faltan");
    const yItin = await yOf(page, "Itinerario");
    const yGal = await yOf(page, "Galería");
    const yConf = await yOf(page, "Confirma tu asistencia");
    clips.datos = await grabar(page, work, "datos", async (p, tap, mark) => {
      await p.waitForTimeout(900);
      await scrollTo(p, yFaltan - 160, 2200);
      mark("cuenta");
      await p.waitForTimeout(2000);
    });
    clips.noche = await grabar(page, work, "noche", async (p, tap, mark) => {
      await scrollTo(p, yItin - 110, 1300);
      await p.waitForTimeout(900);
      mark("galeria");
      await scrollTo(p, yGal - 70, 1300);
      await p.waitForTimeout(1300);
    });
    clips.confirma = await grabar(page, work, "confirma", async (p, tap, mark, next) => {
      await scrollTo(p, yConf - 90, 1300);
      await p.waitForTimeout(500);
      await tap(p.getByRole("button", { name: /s[íi] asistir/i }).first(), 500);
      await tap(p.locator("input").first(), 200);
      await p.keyboard.type("Familia Martínez", { delay: 45 });
      await p.waitForTimeout(300);
      // Un clic en <select> abre el selector nativo y no regresa: se marca el toque y se elige con selectOption.
      const sel = p.locator("select").first();
      const box = await sel.boundingBox();
      mark(`tap${next()}`);
      await p.evaluate(({ x, y }) => window.__tapAt?.(x, y), { x: box.x + box.width / 2, y: box.y + box.height / 2 });
      await p.waitForTimeout(120);
      await sel.selectOption({ index: 1 });
      await p.evaluate(() => document.activeElement?.blur());
      await p.waitForTimeout(1600);
    });
    await context.close();
  }
  await browser.close();
  fs.writeFileSync(path.join(work, "pg-clips.json"), JSON.stringify(clips, null, 2));
  return clips;
}

(async () => {
  const work = path.resolve(process.argv[2] ?? "/tmp/paginas");
  const outDir = path.resolve(process.argv[3] ?? work);
  fs.mkdirSync(work, { recursive: true });
  const saved = path.join(work, "pg-clips.json");
  const clips = process.env.PG_REUSAR && fs.existsSync(saved) ? JSON.parse(fs.readFileSync(saved, "utf8")) : await grabarTodo(work);

  const scene = (key, from, to, speed, title, subs) => {
    const c = clips[key];
    to = Math.min(to, c.seconds - 0.05);
    const media = M.extractFrames(c.file, from, to, speed, path.join(work, `frames-${key}`));
    const dur = (to - from) / speed;
    const at = (t) => (t - from) / speed;
    const taps = c.taps.filter((t) => t >= from && t <= to).map(at);
    return { dur, title, media, subs: subs(c.marks, at, taps), taps };
  };
  const only = process.argv[4];
  if (!only || only === "landing") {
    await M.render({
      id: "paginas-landing", out: path.join(outDir, "paginas-landing.mp4"), work, kicker: "plantillas", app: APP, cta: CTA,
      scenes: [
        scene("hero", 0.2, clips.hero.seconds, 1.0, "Un link que se abre *como un regalo*", (m, at) => [
          { at: 0, text: "¿Tienes XV años o boda?" },
          { at: at(m.baja), text: "Tu invitación en un link" },
        ]),
        scene("demos", 0.2, clips.demos.seconds, 1.15, "Demos para *el celular*", (m, at) => [
          { at: 0, text: "Ábrelas en tu celular" },
          { at: at(m.xv), text: "XV años con sobre animado" },
          { at: at(m.boda), text: "boda y portafolio" },
        ]),
        scene("incluye", 0.2, clips.incluye.seconds, 1.1, "Todo en *un solo link*", (m, at) => [
          { at: 0, text: "Con tus colores" },
          { at: at(m.wa), text: "y confirman por WhatsApp" },
        ]),
      ],
    });
  }
  if (!only || only === "xv") {
    await M.render({
      id: "paginas-xv", out: path.join(outDir, "paginas-xv.mp4"), work, kicker: "demo de XV años", app: APP, cta: CTA,
      scenes: [
        scene("sobre", 0.2, clips.sobre.seconds, 1.0, "Tienes una *invitación*", (m, at, taps) => [
          { at: 0, text: "Así llega tu invitación de XV" },
          { at: taps[0], text: "se abre como un sobre" },
        ]),
        scene("datos", 0.2, clips.datos.seconds, 1.1, "Mis *XV años*", (m, at) => [
          { at: 0, text: "Fecha, misa y recepción" },
          { at: at(m.cuenta), text: "con cuenta regresiva" },
        ]),
        scene("noche", 0.2, clips.noche.seconds, 1.1, "Así será *la noche*", (m, at) => [
          { at: 0, text: "El itinerario" },
          { at: at(m.galeria), text: "y la galería de fotos" },
        ]),
        scene("confirma", 0.2, clips.confirma.seconds, 1.15, "Confirma tu *asistencia*", (m, at, taps) => [
          { at: 0, text: "Tus invitados confirman" },
          { at: taps[1], text: "con su nombre" },
          { at: taps[2], text: "y te llega por WhatsApp" },
        ]),
      ],
    });
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
