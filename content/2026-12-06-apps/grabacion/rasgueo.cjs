// rasgueo-acordes: Rasgueo en producción (https://rasgueo.lcfapps.com), grabado
// en un navegador con tamaño de teléfono. Sin cuenta: lo que ve cualquiera.
//   NODE_PATH=$(npm root -g) node rasgueo.cjs <carpeta-de-trabajo> <salida.mp4>
// Sin nombres de artistas ni canciones en pantalla ni en los textos (Marca, 16/11).
const path = require("node:path");
const S = require("./estudio.cjs");
const M = require("./motion.cjs");

const URL = "https://rasgueo.lcfapps.com";

async function open(page, route, scrollY) {
  await page.goto(URL + route, { waitUntil: "networkidle" });
  await page.addStyleTag({ content: "*:focus,*:focus-visible{outline:none!important} html{scroll-behavior:auto!important}" });
  await page.evaluate((y) => window.scrollTo(0, y), scrollY);
  await page.waitForTimeout(800);
}

async function grabar(page, work, name, route, scrollY, script) {
  await open(page, route, scrollY);
  let n = 0;
  const r = await S.record(page, path.join(work, `ras-${name}.mp4`), async (p, mark) => {
    // La marca va justo antes del círculo del toque (S.tap lo dibuja primero).
    const tap = async (loc, pause) => {
      await loc.scrollIntoViewIfNeeded().catch(() => {});
      mark(`tap${n++}`);
      await S.tap(p, loc, { pause });
    };
    await script(p, tap, mark);
  });
  r.taps = Object.keys(r.marks).filter((k) => k.startsWith("tap")).sort((a, b) => +a.slice(3) - +b.slice(3)).map((k) => r.marks[k]);
  return r;
}

async function grabarTodo(work, clips) {
  const browser = await S.launch();
  const { page, context } = await S.newPhone(browser);
  const btn = (p, re) => p.getByRole("button", { name: re }).first();
  clips.acordes = await grabar(page, work, "acordes", "/acordes", 330, async (p, tap) => {
    await p.waitForTimeout(900);
    await tap(btn(p, /^D Re$/), 900);
    await tap(btn(p, /^Em Mi menor$/), 900);
    await tap(btn(p, /^C Do$/), 900);
    await tap(btn(p, /Escuchar/), 1300);
  });
  clips.guitarra = await grabar(page, work, "guitarra", "/guitarra", 340, async (p, tap) => {
    // El practicador abre con una canción elegida: se cambia a un ejercicio sin nombre de canción.
    const sel = p.locator("select").first();
    const label = (await sel.locator("option").allInnerTexts()).find((o) => o.startsWith("Ejercicio I"));
    await sel.selectOption({ label });
    await p.evaluate(() => document.activeElement?.blur());
    await p.waitForTimeout(700);
    await tap(btn(p, /^Em Mi menor tecla 1$/), 500);
    await tap(btn(p, /Rasgar abajo/), 700);
    await tap(btn(p, /^G Sol tecla 2$/), 500);
    await tap(btn(p, /Rasgar abajo/), 700);
    await tap(btn(p, /^D Re tecla 3$/), 500);
    await tap(btn(p, /Rasgar arriba/), 900);
  });
  clips.hoy = await grabar(page, work, "hoy", "/hoy", 300, async (p, tap) => {
    await p.waitForTimeout(800);
    await tap(p.getByRole("button", { name: "Empezar", exact: true }).first(), 1100);
    await tap(btn(p, /^Cuerda 6$/), 600);
    await tap(btn(p, /^Cuerda 5$/), 600);
    await tap(btn(p, /^Cuerda 4$/), 1200);
  });
  clips.metronomo = await grabar(page, work, "metronomo", "/metronomo", 0, async (p, tap) => {
    await p.waitForTimeout(700);
    await tap(btn(p, /Empezar/), 900);
    await tap(p.getByRole("button", { name: "Subir 5 bpm" }), 700);
    await tap(p.getByRole("button", { name: "Subir 5 bpm" }), 1800);
  });

  await context.close();
  await browser.close();
  require("node:fs").writeFileSync(path.join(work, "ras-clips.json"), JSON.stringify(clips, null, 2));
}

(async () => {
  const work = path.resolve(process.argv[2] ?? "/tmp/rasgueo");
  const out = path.resolve(process.argv[3] ?? path.join(work, "rasgueo-acordes.mp4"));
  const fs = require("node:fs");
  const saved = path.join(work, "ras-clips.json");
  let clips = {};
  if (process.env.RAS_REUSAR && fs.existsSync(saved)) clips = JSON.parse(fs.readFileSync(saved, "utf8"));
  else await grabarTodo(work, clips);

  // Cada escena: tramo del clip [from, to] a `speed`; los toques pasan al tiempo de la escena.
  const scene = (key, from, to, speed, title, subs) => {
    const c = clips[key];
    to = Math.min(to, c.seconds - 0.05);
    const media = M.extractFrames(c.file, from, to, speed, path.join(work, `frames-${key}`));
    const dur = (to - from) / speed;
    const taps = c.taps.filter((t) => t >= from && t <= to).map((t) => (t - from) / speed);
    return { dur, title, media, subs: subs(dur, taps), taps };
  };
  const A = clips.acordes, G = clips.guitarra, Hh = clips.hoy, Me = clips.metronomo;
  const scenes = [
    scene("acordes", 0.2, A.taps[3] + 1.1, 1.0, "Biblioteca de *acordes*", (d, t) => [
      { at: 0, text: "¿Quieres aprender guitarra?" },
      { at: t[0], text: "Toca un acorde" },
      { at: t[1], text: "y ves dónde va cada dedo" },
      { at: t[3], text: "y cómo suena" },
    ]),
    scene("guitarra", 0.2, G.taps[5] + 0.9, 1.15, "Guitarra *virtual*", (d, t) => [
      { at: 0, text: "¿Sin guitarra todavía?" },
      { at: t[1], text: "Rasguea en la pantalla" },
      { at: t[4], text: "y cambia de acorde" },
    ]),
    scene("hoy", 0.2, Hh.taps[3] + 1.0, 1.1, "Práctica de *hoy*", (d, t) => [
      { at: 0, text: "20 minutos al día" },
      { at: t[0], text: "con cronómetro" },
      { at: t[1], text: "cuerda por cuerda" },
    ]),
    scene("metronomo", 0.2, Me.taps[2] + 1.6, 1.0, "*Metrónomo*", (d, t) => [
      { at: 0, text: "Y para el ritmo" },
      { at: t[0], text: "un metrónomo" },
      { at: t[1], text: "a tu velocidad" },
    ]),
  ];
  await M.render({
    id: "rasgueo-acordes",
    out,
    work,
    app: { name: "Rasgueo", initial: "R", accent: "#C8781E" },
    scenes,
    cta: { dur: 3.0, title: "Rasgueo", lead: "Muy pronto", sub: "Aprende guitarra en español" },
  });
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
