# Brasa y Marea

Juego de estrategia en tiempo real, original, pensado para jugarse en el navegador del móvil. Eliges bando, extraes ámbar, talas, construyes tu base, entrenas tropas y destruyes la base rival.

- **Corte de Nácar**: pueblo de caparazón. Sus tropas se curan solas al dejar de luchar.
- **Hornos de Cendra**: vasijas de barro con una brasa dentro. Sus golpes siguen quemando.

El mundo, los nombres, los modelos, los mapas, el sonido y la música son propios y se generan por código.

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
| Elegir varias | Mantener y arrastrar, o «Marco» | Arrastrar |
| Dar una orden | Tocar el destino | Clic o clic derecho |

## Código

| Archivo | Contenido |
| --- | --- |
| `src/data.js` | Costes, vida, daño, nombres y textos: lo primero que tocar para equilibrar |
| `src/sim.js`, `src/path.js`, `src/map.js` | Reglas, caminos y mapas, sin gráficos |
| `src/ai.js` | Rival automático y niveles |
| `src/models.js`, `src/render.js` | Modelos 3D y dibujo |
| `src/main.js`, `src/input.js` | Interfaz, partida guardada y controles |
| `src/audio.js` | Efectos y música |

## Pruebas

    npm test                                   # 2 partidas completas por mapa, máquina contra máquina
    node test/partidas.mjs 10 normal normal vado
