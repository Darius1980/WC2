# Ceniza y Corona

Juego de estrategia en tiempo real, original, pensado para jugarse en el navegador del móvil. Humanos contra orcos en una campaña de doce niveles.

- **Humanos, Reino de Valdoro**: sus tropas se curan al dejar de luchar.
- **Orcos, Clanes de Ceniza**: untan sus armas en brea y el enemigo sigue ardiendo.

**Economía:** el oro y la madera se recogen. Granjas y corrales producen comida, serrerías y tajos hacen rendir más la madera, y las fundiciones convierten oro y madera en acero.

**Campaña:** los primeros niveles enseñan y cada uno abre algo nuevo. Los mapas se generan distintos en cada intento.

El mundo, los nombres, los modelos, los mapas y los sonidos son propios y casi todo se genera por código (el pico es una grabación). Las frases están grabadas con voces de España; `python3 tools/voces.py <carpeta>` las corta de los mp3 originales y monta `assets/`.

## Jugar en local

    npm start        # http://localhost:8080

No hay compilación ni dependencias que instalar. [three.js](https://threejs.org) (licencia MIT) va incluido en `vendor/`.

## Controles

| Acción | Móvil | Ordenador |
| --- | --- | --- |
| Mover la cámara | Arrastrar | WASD o flechas |
| Acercar y alejar | Pellizcar | Rueda |
| Elegir | Tocar | Clic |
| Elegir todas las iguales | Doble toque | Doble clic |
| Elegir varias | «Marco», o mantener y arrastrar sin nadie elegido | Arrastrar |
| Dar una orden | Tocar el destino | Clic |
| Ir y trabajar o atacar lo que haya cerca | Mantener pulsado | Clic derecho o mantener |

## Código

| Archivo | Contenido |
| --- | --- |
| `src/data.js` | Costes, vida, daño, nombres y textos: lo primero que tocar para equilibrar |
| `src/levels.js` | Los niveles de la campaña y sus objetivos |
| `src/sim.js`, `src/path.js`, `src/map.js` | Reglas, caminos y mapas, sin gráficos |
| `src/ai.js` | Rival automático y niveles |
| `src/models.js`, `src/render.js` | Modelos 3D y dibujo |
| `src/main.js`, `src/input.js` | Interfaz, partida guardada y controles |
| `src/audio.js`, `src/voices.js` | Efectos, tambores y frases de cada bando |

## Pruebas

    npm test                                   # 2 partidas completas por mapa, máquina contra máquina
    node test/partidas.mjs 10 normal normal riscos   # equilibrio entre bandos
    node test/niveles.mjs 4                        # ¿se pueden ganar todos los niveles?

## Cola de trabajos y mejoras

- Cada personaje guarda hasta 5 trabajos pendientes (`give`, `next` y `drop` en `src/sim.js`). Las obras, y talar o sacar oro mientras construye, se encolan solas; lo demás, con «Encolar» o la tecla Mayús.
- Edificios de tres niveles (`LEVELUP`) y herramientas de los obreros (`UPGRADES`), ajustables en `src/data.js`.
- `node test/cola.mjs` comprueba ambas cosas.

## Música

Original, compuesta en `tools/musica.py` y montada con el banco FluidR3 GM (licencia MIT). Cada bando tiene una pieza tranquila y otra de guerra; se pasa de una a otra cuando hay combate, ataques tú o el rival (`atWar` en `src/main.js`, `battle` en `src/audio.js`).
- Los edificios solo cierran el paso con sus muros (`setSolid` y `wall` en `src/sim.js`): queda media casilla libre alrededor y los huertos y corrales se pisan. `node test/paso.mjs` comprueba que nadie se queda encerrado.

## Enlace propio

Se sirve con GitHub Pages desde la raíz de la rama: https://darius1980.github.io/WC2/ (Settings, Pages, Deploy from a branch). No necesita compilarse. La imagen que sale al compartirlo es `assets/og.jpg`; si cambia la dirección, hay que cambiarla también en `index.html`.
