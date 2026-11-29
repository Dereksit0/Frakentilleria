# Decisiones de diseño

Aquí está lo que decidimos al construir el juego y por qué. Las reglas vienen del enunciado del proyecto, del prototipo de diseño (`design-prototype/`) y de la rúbrica (`docs/rubrica.pdf`). Lo que no teníamos documento para confirmar lo escribimos como supuesto y lo dejamos en `src/data/*.json` con la marca `TODO(balance)`, para ajustarlo sin tocar código.

## Reglas base

El mundo mide 1600 por 900 unidades lógicas y se escala para caber en cualquier pantalla. Cada turno dura 20 s, de los cuales el jugador puede caminar hasta 6 s acumulados y hace un solo ataque; después tiene 3 s de retirada. El viento es un entero de -5 a 5 que se sortea al empezar cada turno con la semilla de la partida. Desde la ronda 6 sube el ácido 40 px por ronda, y quien lo toca muere. Una criatura sin piezas tiene 80 de vida, 100 % de movilidad, 0 % de resistencia y 100 % de daño. El daño final es `base × (1 + bonos) × (1 − resistencia)` y la resistencia tiene tope de 90 %.

Los botones miden 104 px lógicos y el texto nunca baja de 32 px. Se detecta un teléfono cuando la ventana mide 900 px o menos de ancho, o cuando hay puntero táctil y el lado corto mide 600 px o menos.

## Piezas, presupuesto y armas

Tomamos un presupuesto de 22 puntos por criatura, porque el prototipo usaba ese tope y un laboratorio sin tope no tiene sentido. Las piezas cuestan entre 4 y 6 puntos y el efecto es el mismo en las cuatro ranuras de un donante: Armadura 6 puntos y 10 % de resistencia, Espantapájaros 5 y 8 de vida, Maniquí 4 y 10 % de movilidad, Juguete 5 y 8 % de daño, Refrigerador 6 y 10 de vida.

Los brazos y el torso dan un arma cada uno y la cabeza da una habilidad de un solo uso. Todas las criaturas empiezan con un cañón infinito.

| Donante | Brazos | Torso | Habilidad |
|---|---|---|---|
| Armadura | Mazo de justa | Bazuca | Firmeza (las explosiones no la empujan hasta su próximo turno) |
| Espantapájaros | Granada de calabaza | Ráfaga de hielo | Salto |
| Maniquí | Bazuca | Mortero | Carrera (4 s más de movimiento) |
| Juguete | Rayo Tesla | Granada de calabaza | Cuerda (50 % más de daño al siguiente tiro) |
| Refrigerador | Ráfaga de hielo | Poción ácida | Curar (20 de vida) |

Las armas con munición traen entre 4 y 6 disparos. Aturdir multiplica por 2.5 la dispersión del siguiente turno, congelar impide caminar un turno y el charco de la poción quema a cualquiera que esté dentro, también a quien la lanzó. El mortero obliga a un ángulo de al menos 60 grados y su tiro ignora la cobertura mientras sube. Ninguna arma daña ni empuja a su dueño durante los primeros 0,4 s de vuelo.

## Combate

Apuntar es arrastrar en cualquier zona libre y la potencia se ajusta con la barra del HUD. Cada turno empieza con la puntería neutra, mirando al rival. La dispersión crece con la potencia y con lo que se caminó en el turno, y el viento puede cambiar durante el vuelo con ráfagas acotadas. Las explosiones empujan y el terreno entre la explosión y la criatura reduce el daño. Una criatura lanzada fuera de los bordes muere. Si al cerrar el turno no queda nadie vivo es empate; si el ácido alcanza a las dos a la vez, sobrevive la de más vida.

Ya no caen cajas: se quitaron del juego (antes daban salud, munición, tiempo, escudo o daño cada 3 turnos y caían cerca de quien iba perdiendo). La munición de cada arma es la inicial. Probamos además un bono de daño para quien va perdiendo y lo descartamos porque no movía ninguna métrica.

Al terminar la partida se abre un cofre de remiendos con un objeto, o dos si hubo ganador. Los cosméticos no cambian ninguna estadística.

## Cómo medimos el balance

Escribimos un bot de dos niveles, novato y experto, y un simulador que juega partidas completas con semilla (`docs/balance/BOT.md`). Con él medimos cada fase sobre 300 partidas. La primera versión de combate era casi lineal: quien daba el primer golpe ganaba el 69.3 % de las veces. Bajamos el daño de las armas a la mitad, subimos la dispersión al doble y repartimos el daño entre ocho armas, y quedó en 50 %. La meta de remontadas de 20 % no se alcanzó: llegamos a 12.7 %. Los números por fase están en `docs/balance/`.

## Mapas

Hay tres mapas (Vertedero, Cementerio embrujado y Fábrica de juguetes) definidos por datos en `maps.json`: capas con paralaje, terreno, puntos de salida, peligros y viento. El paralaje sigue la convención de Phaser, donde 0 es fijo a la pantalla y 1 va pegado al mundo, y cada capa se agranda lo justo para que no se vean sus bordes al mover la cámara. Cuando el mapa tiene arte de terreno, la máscara de píxeles sólidos sale del canal alfa del PNG. La Fábrica usa un terreno procedural porque nunca llegó su arte de terreno.

Los puntos de salida los valida una prueba: suelo sólido bajo los pies, desnivel de 24 px o menos, espacio libre del alto de una criatura, al menos 600 px entre los dos, simetría de 100 px y fuera del ácido. El sesgo de viento de cada mapa es 0 por ahora.

## Arte y ensamble de la criatura

Los fondos de las hojas de arte son verde o magenta. Los quitamos con un flood-fill desde el borde y una segunda pasada estricta para los huecos cerrados, y revisamos cada resultado sobre fondo de cuadros, blanco, negro y magenta para encontrar halos. El pipeline está en `scripts/`.

Cada pieza lleva anclas en `src/data/anchors.json` (cuello, cadera, hombro) y `src/data/rig.json` (detalle fino y correcciones a mano). `src/core/rig.ts` las convierte en posiciones: las piernas se apoyan en el suelo, el torso se hunde unos píxeles en las piernas, la cabeza en el torso y el brazo gira desde el hombro. El brazo se dibuja dos veces, uno delante con el arma y otro atrás, más oscuro, solo de adorno. El largo del brazo se normaliza a entre 0.9 y 1.1 veces la altura del torso. Los brazos del arte no están dibujados perfectamente horizontales, así que el ángulo de reposo se resta al apuntar.

El ácido se dibuja con dos imágenes que se repiten. La superficie es la tira original espejada, de modo que sus dos bordes son la misma columna y no se ve costura. El cuerpo es un fragmento de la parte baja, espejado en los dos ejes. Con "Reducir efectos" se quitan la lluvia ácida y casi todo el movimiento.

## Accesibilidad y pantallas

Los textos cumplen un contraste de 4.5 a 1, que comprueba una prueba. El jugador se distingue por color y por forma (círculo el 1, cuadrado el 2), el tiempo urgente cambia de color y muestra signos de exclamación, y la vida baja usa rayas y calavera además del color. "Reducir efectos" apaga sacudidas, pausas de impacto, paralaje y casi todas las partículas. El juego se pausa solo si la pestaña pierde el foco, y el botón Atrás de cada pantalla, Esc y el gesto del teléfono hacen lo mismo.

## Herramientas de depuración

`?debug=fps` muestra los cuadros por segundo y se deja en producción para medir en el celular. `?debug=rig`, `?debug=assets` y `?debug=acid` solo existen en desarrollo y no entran al bundle final.

## Cuerpos sólidos

Las dos criaturas son sólidas en horizontal: entre sus centros siempre hay al menos 52 px (`BODY_GAP`), que sale del ancho del torso ensamblado a escala 0.34. Ninguna termina del otro lado del rival y el empuje también se recorta. Si un efecto las deja encimadas, se separan al empezar el turno hacia su lado original. `Battle.update` acepta como máximo 0.1 s por llamada. Es el único cambio de reglas de esa corrección y el balance se volvió a medir.

## Mitades del mapa

Cada jugador tiene su mitad del mapa y no puede pasar a la del otro. La línea que las separa es `midline` en `maps.json` (hoy 800 en los tres mapas) y una prueba exige que cada punto de salida quede dentro de su mitad. La mitad izquierda termina medio cuerpo antes de la línea y la derecha empieza medio cuerpo después, así que entre las dos criaturas siempre hay al menos 52 px (`BODY_GAP`). La regla vive en el núcleo (`halfBounds` y `confineToHalf` en `unit.ts`) y vale para caminar, saltar, la habilidad de salto, el empuje de las explosiones, la pelota, las bandas transportadoras y la caída: lo que llega a la línea se detiene en ella y pierde la velocidad que la empujaba, pero puede volver a su lado. Empujar contra la línea no gasta tiempo de caminar. El borde exterior sigue siendo el vacío. En combate la línea se dibuja tenue y se resalta cuando la criatura del turno llega a su límite. Una simulación de 4000 partidas entre bots, con todas las armas, no encontró ningún cruce (`scripts/mitades.sim.ts`, resultado en `docs/auditoria/mitades.txt`).

## Línea de puntería

La línea de puntería se ve siempre en el turno del jugador que apunta, en los tres mapas. Antes la niebla del Cementerio la ocultaba durante toda la partida, y eso se reportó como "a veces desaparece la línea en los dos jugadores": la niebla ahora es solo visual (`world.fog` sigue en los datos del mapa). Una puntería con valores no finitos se ignora en `setAim`, así nunca queda en NaN.

## Escudo

El escudo ya no viene de una pieza: antes era la habilidad de la cabeza de Armadura, y como la criatura inicial del laboratorio lleva esa cabeza, parecía que todos lo tenían siempre. Ahora cada jugador trae un Escudo de un solo uso por partida (`src/data/items.json`), que se puede usar desde el turno 3 de la partida (el segundo turno de J1 y, desde el turno 4, el de J2). Recibe la mitad del daño hasta su próximo turno y no gasta el turno. En el HUD tiene su botón con el contador; antes del turno 3 dice desde cuándo y, una vez usado, desaparece. La cabeza de Armadura pasó a dar Firmeza: las explosiones, el Mazo y la pelota no la empujan hasta su próximo turno, aunque el daño sí la alcanza.

## Salto

El salto sale de dos números de `src/core/unit.ts`: sube a 440 px/s y avanza a 160 px/s, así que alcanza unos 108 px de alto y recorre unos 156 px. Es siempre igual, solo desde el suelo y hacia donde mira la criatura. Gasta 1 s del tiempo de caminar, lo mismo que tardaría en recorrer esa distancia caminando: así saltar no es una forma gratis de llegar más lejos, y sin ese segundo no se puede saltar. Respeta la línea central y el borde del mapa. Si choca de costado contra un muro no pierde el avance: sigue en cuanto supera la altura del obstáculo (antes quedaba saltando en vertical, atorada). El botón salta al tocarlo, no al soltarlo, y una tecla mantenida no repite el salto. Los bots de la simulación saltan cuando una caminata no avanza.

## Obstáculos

Los obstáculos de cada mapa viven en `maps.json` y se definen solo para la mitad izquierda con `"mirror": true`: el núcleo agrega su reflejo exacto en la otra mitad, así las dos tienen las mismas oportunidades. Hay muros y pilas (destructibles, o duros con `"hard": true`, que ninguna explosión rompe), rampas, hoyos de borde suave y plataformas. Los duros miden 60 px o menos para que siempre se puedan saltar, y ninguno queda a menos de 90 px de una salida. Cada mapa tiene su carácter: el Vertedero usa chatarra, tierra y hormigón con un hoyo en el centro; el Cementerio, piedra y huesos entre sus lápidas; la Fábrica, bloques de juguete, vigas de acero, bandas y ventiladores en espejo y dos fosos. Una prueba recorre cada mitad caminando y saltando con la física real y exige que desde cualquier lugar se pueda volver a la salida y que el rival pueda acertar en cada uno con el cañón o el mortero. El arte de los obstáculos se pinta por código con el material de cada uno; los duros van en su propia capa para que los cráteres no los borren.

## Menú de burlas

Burlar abre un panel con las 8 burlas de `taunts.json` (texto del botón, frase del globo y animación) y un botón Cerrar, en la mitad contraria a la criatura que burla para no taparla. Mientras está abierto la partida no avanza, así que el reloj del turno se detiene. Se cierra eligiendo una burla, con Cerrar, tocando fuera o con Esc, y burlar no gasta el turno. Entre burlas hay un enfriamiento (lo que dura la animación más 0,4 s) en el que Burlar queda apagado. Cada opción mide al menos 104 px de diseño (44 px en el teléfono más chico).

## Joystick

En pantallas táctiles (detectadas por las capacidades del dispositivo, no por su tamaño) los botones de caminar y saltar se reemplazaron por un joystick: izquierda y derecha caminan y hacia arriba salta, una sola vez hasta que la palanca vuelve a bajar. Elegimos el joystick también para el salto, y no un botón aparte, porque así se camina y se salta con el mismo pulgar y el otro queda libre para apuntar o disparar. Tiene una zona muerta pequeña, vuelve al centro al soltar y sigue solo al dedo que lo tocó, así funciona con varios dedos a la vez. Su tamaño se adapta a la pantalla (al menos 52 px CSS de radio), el lado se elige en Ajustes y se vuelve tenue cuando la criatura del turno queda debajo. Con teclado no cambia nada. Caminar y saltar con el joystick pasan por las mismas reglas del núcleo: las mitades del mapa y el tiempo de caminar del turno.
