// Motion graphics en modo oscuro para videos verticales de apps (1080×1920, 30 fps).
//
// Cada cuadro se dibuja en HTML con Playwright a partir de un solo reloj, así
// lo que se ve y los efectos de sonido salen de la misma lista de tiempos:
//   - cambio de escena  → whoosh (su punto más fuerte cae en el primer cuadro de la escena)
//   - frase de subtítulo → tick (en el primer cuadro en que se ve la frase)
//   - toque en la app    → click (en el cuadro del toque grabado)
//   - cierre (CTA)       → whoosh al entrar la pantalla blanca y chime cuando aparece el texto
// Todos los tiempos se redondean a cuadros enteros antes de dibujar o mezclar.
//
// Escena: { dur, title, media, subs: [{ at, text }], taps: [at] } con `at` en
// segundos desde el inicio de la escena.
//   media { kind: "frames", dir, aspect }  cuadros JPG de una grabación (f_00001.jpg…), uno por cuadro
//   media { kind: "image", src, aspect, cam: [{ at, x, y, s }] }  pantalla fija con cámara (zoom s, foco x,y en 0..1)
const { chromium } = require("playwright");
const { spawn, execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const W = 1080;
const H = 1920;
const FPS = 30;
const CARD_TOP = 340;
const CARD_H = 1240;
const ENTER = 0.35;
const EXIT = 0.2;
const CTA_IN = 0.3;
const CTA_TEXT = 0.35;
const FONT = path.resolve(__dirname, "../../../assets/fuentes/Montserrat-ExtraBold.ttf");

const q = (s) => Math.round(s * FPS) / FPS;

function normalize(spec) {
  let start = 0;
  const scenes = spec.scenes.map((s) => {
    const dur = q(s.dur);
    const sc = {
      ...s,
      dur,
      start,
      subs: (s.subs ?? []).map((x) => ({ ...x, at: q(x.at) })).sort((a, b) => a.at - b.at),
      taps: (s.taps ?? []).map(q).filter((t) => t > 0.05 && t < dur - 0.05),
    };
    if (sc.subs.length && sc.subs[0].at !== 0) throw new Error(`La escena «${s.title}» debe tener una frase en 0`);
    start = q(start + dur);
    return sc;
  });
  const cta = { ...spec.cta, dur: q(spec.cta.dur), start };
  return { ...spec, scenes, cta, total: q(start + cta.dur) };
}

/** Lista de efectos y de cambios visibles (para revisar la sincronía después). */
function events(spec) {
  const ev = [];
  const cues = [];
  spec.scenes.forEach((s, i) => {
    if (i > 0) ev.push({ t: s.start, tipo: "whoosh", gain: 0.8 });
    s.subs.forEach((x, k) => {
      const t = q(s.start + x.at);
      if (k > 0 || i === 0) ev.push({ t, tipo: "tick", gain: i === 0 && k === 0 ? 0 : 0.9 });
      cues.push({ t, kind: k === 0 ? "escena" : "frase", text: x.text });
    });
    s.taps.forEach((t) => ev.push({ t: q(s.start + t), tipo: "click", gain: 0.7 }));
  });
  ev.push({ t: spec.cta.start, tipo: "whoosh", gain: 0.9 });
  ev.push({ t: q(spec.cta.start + CTA_TEXT), tipo: "chime", gain: 0.8 });
  cues.push({ t: spec.cta.start, kind: "cta", text: spec.cta.title });
  // El primer cuadro no lleva sonido (es la portada), pero sí un tick suave al arrancar.
  return { ev: ev.filter((e) => e.gain > 0), cues };
}

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");

function pageHtml(spec) {
  const a = spec.app.accent;
  return `<!doctype html><meta charset="utf-8"><style>
@font-face{font-family:MX;src:url("file://${FONT}")}
*{box-sizing:border-box}
html,body{margin:0;width:${W}px;height:${H}px;overflow:hidden;background:#07090D;font-family:Inter,'DejaVu Sans',sans-serif}
#bg{position:absolute;inset:0;background:#07090D}
.glow{position:absolute;width:1100px;height:1100px;border-radius:50%;filter:blur(40px);opacity:.55}
#g1{background:radial-gradient(circle, ${a}55 0%, ${a}00 65%)}
#g2{background:radial-gradient(circle, #3B5BFF33 0%, #3B5BFF00 65%)}
#grid{position:absolute;inset:0;background-image:radial-gradient(#ffffff14 1.6px, transparent 1.7px);background-size:44px 44px}
#head{position:absolute;left:0;right:0;top:150px;display:flex;flex-direction:column;align-items:center}
#pill{display:flex;align-items:center;gap:16px;padding:10px 26px 10px 10px;border-radius:999px;background:#ffffff10;border:2px solid #ffffff1c}
#ico{width:52px;height:52px;border-radius:16px;background:${a};color:#fff;display:flex;align-items:center;justify-content:center;font:800 30px MX}
#appn{color:#fff;font:800 32px MX;letter-spacing:-.3px}
#kick{color:#ffffff99;font:600 26px Inter,sans-serif;margin-left:6px}
#title{margin-top:22px;color:#fff;font:800 54px MX;letter-spacing:-1px;text-align:center;white-space:nowrap}
#title b{color:${a};font-weight:800}
#card{position:absolute;top:${CARD_TOP}px;height:${CARD_H}px;border-radius:46px;overflow:hidden;background:#111;
  box-shadow:0 0 0 3px #ffffff22,0 40px 120px #000c, 0 0 90px ${a}40}
#card img{position:absolute;left:0;top:0;display:block}
#sub{position:absolute;left:90px;right:190px;top:1180px;height:180px;display:flex;align-items:flex-end;justify-content:center}
#subt{position:relative;color:#fff;font:800 64px/1.08 MX;text-transform:uppercase;text-align:center;letter-spacing:-.5px}
#subt .fg{position:relative}
#subt .bk{position:absolute;inset:0;color:#000;-webkit-text-stroke:14px #000;text-shadow:0 6px 22px #000}
#cta{position:absolute;left:0;top:0;width:${W}px;height:${H}px;background:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center}
#ctaIn{display:flex;flex-direction:column;align-items:center;text-align:center;width:900px}
#ctaIco{width:150px;height:150px;border-radius:42px;background:${a};color:#fff;display:flex;align-items:center;justify-content:center;font:800 84px MX;margin-bottom:40px}
#ctaTitle{color:#0B0D12;font:800 120px MX;letter-spacing:-3px}
#ctaBar{width:120px;height:10px;border-radius:9px;background:${a};margin:34px 0}
#ctaLead{color:${a};font:800 84px MX;letter-spacing:-1.5px}
#ctaSub{margin-top:30px;color:#3A3F4B;font:600 46px Inter,sans-serif}
</style>
<div id="bg"><div class="glow" id="g1"></div><div class="glow" id="g2"></div><div id="grid"></div></div>
<div id="head"><div id="pill"><div id="ico">${esc(spec.app.initial)}</div><div id="appn">${esc(spec.app.name)}</div>${spec.kicker ? `<div id="kick">· ${esc(spec.kicker)}</div>` : ""}</div><div id="title"></div></div>
<div id="card"><img id="img"></div>
<div id="sub"><div id="subt"></div></div>
<div id="cta"><div id="ctaIn"><div id="ctaIco">${esc(spec.app.initial)}</div><div id="ctaTitle">${esc(spec.cta.title)}</div><div id="ctaBar"></div>
<div id="ctaLead">${esc(spec.cta.lead)}</div>${spec.cta.sub ? `<div id="ctaSub">${esc(spec.cta.sub)}</div>` : ""}</div></div>`;
}

/** Se ejecuta en la página: dibuja el instante T. */
function drawInPage({ T, spec, W, H, CARD_TOP, CARD_H, ENTER, EXIT, CTA_IN, CTA_TEXT, FPS }) {
  const ease = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : 1 - Math.pow(1 - x, 3));
  const inout = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
  const $ = (id) => document.getElementById(id);
  // Fondo que se mueve despacio.
  $("g1").style.transform = `translate(${-300 + 140 * Math.sin(T * 0.35)}px, ${-260 + 120 * Math.cos(T * 0.27)}px)`;
  $("g2").style.transform = `translate(${380 + 120 * Math.cos(T * 0.3)}px, ${1120 + 140 * Math.sin(T * 0.22)}px)`;
  $("grid").style.transform = `translateY(${-(T * 10) % 44}px)`;

  const cta = spec.cta;
  const inCta = T >= cta.start - 1e-6;
  const p = ease((T - cta.start) / CTA_IN);
  $("cta").style.transform = `translateY(${inCta ? (1 - p) * H : H + 10}px)`;
  const pt = ease((T - cta.start - CTA_TEXT + 0.001) / 0.3);
  $("ctaIn").style.opacity = T >= cta.start + CTA_TEXT - 1e-6 ? String(0.35 + 0.65 * pt) : "0";
  $("ctaIn").style.transform = `translateY(${(1 - pt) * 40}px) scale(${0.96 + 0.04 * pt})`;

  let idx = spec.scenes.length - 1;
  for (let i = 0; i < spec.scenes.length; i++) if (T < spec.scenes[i].start + spec.scenes[i].dur - 1e-6) { idx = i; break; }
  const s = spec.scenes[idx];
  const t = Math.min(T - s.start, s.dur);
  let op = 1, dy = 0, sc = 1;
  if (idx > 0 && t < ENTER) { const e = ease(t / ENTER); op = e; dy = (1 - e) * 90; sc = 0.94 + 0.06 * e; }
  const last = idx === spec.scenes.length - 1;
  if (!last && t > s.dur - EXIT) { const e = ease((s.dur - t) / EXIT); op = Math.min(op, e); dy = -(1 - e) * 50; }

  const cardW = Math.round(CARD_H * s.media.aspect);
  const card = $("card");
  card.style.width = cardW + "px";
  card.style.left = Math.round((W - cardW) / 2) + "px";
  card.style.opacity = op;
  card.style.transform = `translateY(${dy}px) scale(${sc})`;
  $("title").innerHTML = s.titleHtml;
  $("title").style.opacity = op;
  $("title").style.transform = `translateY(${dy * 0.5}px)`;

  const img = $("img");
  if (s.media.kind === "frames") {
    const n = Math.min(s.media.count, Math.max(1, Math.floor(t * FPS + 1e-6) + 1));
    img.dataset.src = `${s.media.dir}/f_${String(n).padStart(5, "0")}.jpg`;
    img.style.width = cardW + "px";
    img.style.height = CARD_H + "px";
    img.style.transform = "none";
  } else {
    const cam = s.media.cam;
    let a = cam[0], b = cam[0];
    for (let k = 0; k < cam.length; k++) { if (cam[k].at <= t) a = cam[k]; if (cam[k].at >= t) { b = cam[k]; break; } b = cam[k]; }
    const u = b.at > a.at ? inout((t - a.at) / (b.at - a.at)) : 0;
    const z = a.s + (b.s - a.s) * u, fx = a.x + (b.x - a.x) * u, fy = a.y + (b.y - a.y) * u;
    const iw = cardW * z, ih = CARD_H * z;
    let x = cardW / 2 - fx * iw, y = CARD_H / 2 - fy * ih;
    x = Math.min(0, Math.max(cardW - iw, x));
    y = Math.min(0, Math.max(CARD_H - ih, y));
    img.dataset.src = s.media.src;
    img.style.width = iw + "px";
    img.style.height = ih + "px";
    img.style.transform = `translate(${x}px, ${y}px)`;
  }

  // Subtítulo: la frase activa se ve desde su primer cuadro (opacidad 1) y crece un poco.
  let sub = null;
  if (!inCta) for (const x of s.subs) if (x.at <= t + 1e-6) sub = x;
  const st = $("subt");
  if (sub) {
    const k = ease((t - sub.at) / 0.12);
    if (st.dataset.text !== sub.text) {
      st.dataset.text = sub.text;
      st.innerHTML = "";
      for (const cls of ["bk", "fg"]) { const sp = document.createElement("span"); sp.className = cls; sp.textContent = sub.text; st.appendChild(sp); }
    }
    st.style.opacity = "1";
    st.style.transform = `scale(${0.9 + 0.1 * k})`;
  } else st.style.opacity = "0";
  const want = img.dataset.src;
  if (img.getAttribute("src") !== want) { img.src = want; return img.decode().catch(() => {}); }
  return null;
}

async function render(rawSpec) {
  const spec = normalize(rawSpec);
  spec.scenes.forEach((s) => (s.titleHtml = esc(s.title).replace(/\*(.+?)\*/g, "<b>$1</b>")));
  const work = spec.work;
  fs.mkdirSync(work, { recursive: true });
  const { ev, cues } = events(spec);
  const evFile = path.join(work, `${spec.id}-eventos.json`);
  fs.writeFileSync(evFile, JSON.stringify({ duracion: spec.total, eventos: ev, cues, escenas: spec.scenes.map((s) => ({ title: s.title, start: s.start, dur: s.dur })), cta: spec.cta.start }, null, 2));
  const wav = path.join(work, `${spec.id}.wav`);
  execFileSync("python3", [path.join(__dirname, "sfx.py"), evFile, wav], { stdio: "inherit" });

  const htmlFile = path.join(work, `${spec.id}-motion.html`);
  fs.writeFileSync(htmlFile, pageHtml(spec));
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  await page.goto("file://" + htmlFile);
  await page.evaluate(() => document.fonts.ready);
  const cdp = await page.context().newCDPSession(page);
  const silent = path.join(work, `${spec.id}-video.mp4`);
  const ff = spawn("ffmpeg", ["-v", "error", "-y", "-f", "image2pipe", "-c:v", "mjpeg", "-framerate", String(FPS), "-i", "-",
    "-c:v", "libx264", "-profile:v", "high", "-crf", "18", "-preset", "medium", "-pix_fmt", "yuv420p", "-r", String(FPS), silent],
  { stdio: ["pipe", "inherit", "inherit"] });
  const done = new Promise((ok, fail) => ff.on("close", (c) => (c === 0 ? ok() : fail(new Error(`ffmpeg ${c}`)))));
  const frames = Math.round(spec.total * FPS);
  const consts = { spec, W, H, CARD_TOP, CARD_H, ENTER, EXIT, CTA_IN, CTA_TEXT, FPS };
  for (let n = 0; n < frames; n++) {
    await page.evaluate(async (c) => { const fn = new Function(`return (${c.fn})`)(); await fn(c.args); }, { fn: drawInPage.toString(), args: { ...consts, T: n / FPS } });
    const { data } = await cdp.send("Page.captureScreenshot", { format: "jpeg", quality: 93 });
    if (!ff.stdin.write(Buffer.from(data, "base64"))) await new Promise((ok) => ff.stdin.once("drain", ok));
    if (n % 150 === 0) process.stdout.write(`  ${spec.id}: cuadro ${n}/${frames}\n`);
  }
  ff.stdin.end();
  await done;
  await browser.close();
  execFileSync("ffmpeg", ["-v", "error", "-y", "-i", silent, "-i", wav, "-map", "0:v", "-map", "1:a", "-c:v", "copy",
    "-c:a", "aac", "-b:a", "160k", "-ar", "48000", "-t", String(spec.total), "-movflags", "+faststart", spec.out], { stdio: "inherit" });
  console.log(`  listo ${spec.out}: ${spec.total.toFixed(2)} s, ${frames} cuadros`);
  return { spec, cues, ev };
}

/** Saca los cuadros de un clip grabado (desde `from` hasta `to`, a `speed`) al tamaño de la tarjeta. */
function extractFrames(clip, from, to, speed, dir, aspect = 9 / 16) {
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const w = Math.round(CARD_H * aspect / 2) * 2;
  execFileSync("ffmpeg", ["-v", "error", "-y", "-i", clip, "-vf",
    `trim=start=${from}:end=${to},setpts=(PTS-STARTPTS)/${speed},fps=${FPS},scale=${w}:${CARD_H}:flags=lanczos`,
    "-q:v", "2", path.join(dir, "f_%05d.jpg")]);
  const count = fs.readdirSync(dir).filter((f) => f.endsWith(".jpg")).length;
  return { kind: "frames", dir, count, aspect };
}

module.exports = { render, extractFrames, q, FPS, CARD_H };
