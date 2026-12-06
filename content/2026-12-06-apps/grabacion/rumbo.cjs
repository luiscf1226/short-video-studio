// rumbo-plan-ai: Rumbo AI arma un plan, con las pantallas del demo publicado
// (https://rumbo-honduras.vercel.app, datos de ejemplo). Las pantallas son
// fijas en el demo: se capturan con rumbo-capturas.cjs y aquí solo se mueve la cámara.
//   node rumbo-capturas.cjs <trabajo>/pantallas
//   NODE_PATH=$(npm root -g) node rumbo.cjs <trabajo> <salida.mp4>
const path = require("node:path");
const M = require("./motion.cjs");

const ASPECT = 1210 / 2620;

/** Cámara que sigue a las frases: queda quieta hasta la frase y llega a su encuadre en 0,8 s. */
function camFor(subs, dur) {
  const cam = [];
  subs.forEach((s, i) => {
    if (i > 0) cam.push({ at: s.at, ...subs[i - 1].cam });
    cam.push({ at: i === 0 ? 0 : s.at + 0.8, ...s.cam });
  });
  cam.push({ at: dur, ...subs[subs.length - 1].cam });
  return cam;
}

(async () => {
  const work = path.resolve(process.argv[2] ?? "/tmp/rumbo");
  const out = path.resolve(process.argv[3] ?? path.join(work, "rumbo-plan-ai.mp4"));
  const shot = (n) => path.join(work, "pantallas", `rumbo-${String(n).padStart(2, "0")}.png`);
  const scene = (n, dur, title, subs) => ({
    dur,
    title,
    subs: subs.map(({ at, text }) => ({ at, text })),
    media: { kind: "image", src: shot(n), aspect: ASPECT, cam: camFor(subs, dur) },
  });
  const full = { x: 0.5, y: 0.5, s: 1 };
  const scenes = [
    scene(2, 4.6, "¿Qué se te *antoja* hoy?", [
      { at: 0, text: "¿No sabés qué hacer hoy?", cam: { x: 0.5, y: 0.2, s: 1.12 } },
      { at: 2.1, text: "Contale a Rumbo cómo te sentís", cam: { x: 0.5, y: 0.15, s: 1.3 } },
    ]),
    scene(7, 4.8, "Rumbo *AI*", [
      { at: 0, text: "Pedíselo por voz", cam: full },
      { at: 2.0, text: "como se lo dirías a un amigo", cam: { x: 0.5, y: 0.9, s: 1.3 } },
    ]),
    scene(8, 5.0, "Busca en *datos reales*", [
      { at: 0, text: "Rumbo revisa lugares abiertos", cam: { x: 0.5, y: 0.33, s: 1.25 } },
      { at: 2.4, text: "promos y el clima", cam: { x: 0.5, y: 0.45, s: 1.35 } },
    ]),
    scene(9, 5.6, "Tu *plan*", [
      { at: 0, text: "Y te arma el plan", cam: { x: 0.5, y: 0.3, s: 1.1 } },
      { at: 1.9, text: "tres paradas con horario", cam: { x: 0.5, y: 0.43, s: 1.3 } },
      { at: 3.8, text: "dentro de tu presupuesto", cam: { x: 0.75, y: 0.33, s: 1.6 } },
    ]),
    scene(10, 5.0, "Plan en el *mapa*", [
      { at: 0, text: "Con la ruta lista", cam: { x: 0.5, y: 0.35, s: 1.2 } },
      { at: 2.3, text: "para salir o compartir", cam: { x: 0.5, y: 0.88, s: 1.3 } },
    ]),
  ];
  await M.render({
    id: "rumbo-plan-ai",
    out,
    work,
    kicker: "Demo · datos de ejemplo",
    app: { name: "Rumbo", initial: "R", accent: "#F2386B" },
    scenes,
    cta: { dur: 3.0, title: "Rumbo", lead: "Muy pronto", sub: "Planes y promos según tu mood" },
  });
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
