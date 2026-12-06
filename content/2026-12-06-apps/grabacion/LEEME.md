# 6 de diciembre: videos de apps y páginas en motion graphics (modo oscuro)

Cuatro mp4 verticales que quedan en `luiscf1226/redes-media`, en `videos/`, cada uno con
su `.md` de texto sugerido al lado. No hay archivo de estilo en `/workspace/paquetes/`, así
que se usa el estilo del repo: fondo oscuro animado, la app dentro de una tarjeta,
subtítulos blancos por frase, efectos de interfaz sin música y el cierre en pantalla blanca.

| Video | Qué se grabó | Script |
|---|---|---|
| `rasgueo-acordes.mp4` | https://rasgueo.lcfapps.com en producción: Acordes, Guitarra virtual, Hoy y Metrónomo | `rasgueo.cjs` |
| `rumbo-plan-ai.mp4` | https://rumbo-honduras.vercel.app: pantallas 02, 07, 08, 09 y 10 del demo (Rumbo AI arma un plan) | `rumbo-capturas.cjs` + `rumbo.cjs` |
| `paginas-landing.mp4` | https://plantillas.lcfapps.com | `paginas.cjs` |
| `paginas-xv.mp4` | https://xv-demo.lcfapps.com: sobre, datos, itinerario, galería y confirmación | `paginas.cjs` |

```bash
W=/tmp/videos-dic
NODE_PATH=$(npm root -g) node rasgueo.cjs $W/rasgueo $W/rasgueo/rasgueo-acordes.mp4
node rumbo-capturas.cjs $W/rumbo/pantallas && NODE_PATH=$(npm root -g) node rumbo.cjs $W/rumbo $W/rumbo/rumbo-plan-ai.mp4
NODE_PATH=$(npm root -g) node paginas.cjs $W/paginas $W/paginas
python3 verificar.py $W/rasgueo/rasgueo-acordes.mp4 $W/rasgueo/rasgueo-acordes-eventos.json $W/tiras
```

`RAS_REUSAR=1` y `PG_REUSAR=1` vuelven a armar el video con los clips ya grabados.

## Cómo se arma

- `estudio.cjs` (copia del de la semana 47) graba la página real en un navegador de
  teléfono (405×720 pt a 8/3 = 1080×1920) y marca cada toque con un círculo.
- `motion.cjs` dibuja cada cuadro en HTML con un solo reloj: fondo oscuro que se mueve,
  la grabación en una tarjeta, el título de la escena arriba y la frase abajo. El cierre
  es una pantalla blanca que sube desde abajo, con el nombre y «Muy pronto» (apps) o «Pide
  la tuya» (páginas). En la landing no se usan precios, ni en el cierre ni en el texto.
- `sfx.py` sintetiza los efectos (click, tick, whoosh y chime; no son muestras ni música)
  y los pone en el segundo exacto de la misma lista de tiempos con que se dibujan los cuadros:
  whoosh en el primer cuadro de cada escena, tick en el primer cuadro de cada frase, click
  en el cuadro de cada toque grabado y chime cuando aparece el texto del cierre.

## Revisión

`verificar.py` revisa el mp4 ya codificado: 1080×1920, 30 fps, entre 15 y 45 s, con audio;
que cada frase aparezca justo en su cuadro (la franja del subtítulo salta entre n-1 y n, no
antes); que la pantalla blanca empiece a entrar en su cuadro; y mide en el audio el ataque de
cada efecto (o el punto más fuerte del whoosh) contra su cuadro, con 33 ms de tolerancia.
También guarda tiras de 5 cuadros (n-2…n+2) en cada cambio de escena para revisarlas a ojo.

## Decisiones

- Rasgueo: sin nombres de artistas ni canciones (corrección de Marca del 16/11). El
  practicador de la guitarra virtual abre con una canción y se cambia a «Ejercicio I–V–vi–IV en Re».
- Rumbo: el demo publicado son pantallas fijas con datos de ejemplo; se capturan a 5× y
  solo se mueve la cámara. Dice «Demo · datos de ejemplo» arriba.
- Landing: los textos con precios (lempiras, «pago único», hosting) se ocultan en la
  grabación (`visibility:hidden`), como se quitaron las tarifas del portafolio. La página no
  se cambia de otra forma.
- XV: la confirmación se llena («Familia Martínez», 2 personas) pero no se envía.
- Tuerce y Mundo Catrucho no se hicieron en esta tanda.
