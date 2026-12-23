# Cambios

## 2.2.1

- Portada nueva del proyecto en GitHub.
- Créditos, licencias y derechos de cada componente, detallados en `NOTICE.md`.
- Notas de versión más claras en cada release.

## 2.2.0

- El visor se actualiza solo desde GitHub al abrirlo.
- `start.bat` ofrece instalar Node.js si falta, y la descarga ya incluye todo lo demás.
- Las versiones nuevas del juego llegan con las actualizaciones: no hace falta tener un servidor.
- Limpieza de código y estilos que ya no se usaban.

## 2.1.1

- RED ROOM y COLLAPSED TUNNEL ya no se rotulan, como en el juego. Siguen en «NOMBRES EXTRA».
- Recuperado el sombreado interior de tuberías, SCP-127, servidores, incinerador y 330.

## 2.1.0

- La 15.0.0 beta 2 viene incluida, comprobada contra un mapa real del juego.
- Cada sala se dibuja con su giro real. Antes se deducía de las salas vecinas y algunas salían giradas, también en la 14.2.9.
- Dibujo nuevo de la 914 de la 15.0, y dibujos propios para el pasillo de tuberías, el cruce con escombros y los checkpoints de Light.
- Nombres como en el juego: H.I.D, TESTROOM, GREENHOUSE 2, y los códigos de los pasillos de Light (IT-07, HC-05…).
- Opción «NOMBRES EXTRA» para rotular las salas que el juego deja sin nombre.
- Entrance se muestra con la misma orientación que en el juego. Los puntos de los conectores vienen desactivados.

## 2.0.3

- El servidor beta ya no se cierra al iniciarlo (`--skipHomeCheck`), y su ventana queda abierta si hay un error.

## 2.0.2

- `servidor-beta.bat` reintenta cuando SteamCMD responde «Missing configuration» en el primer uso.

## 2.0.1

- Asistente `servidor-beta.bat`: instala la 15.0 en una instancia separada, sin tocar el servidor estable.
- Corregida la guía de la 15.0, que pedía cambiar de rama el servidor de Steam.

## 2.0.0

### Nuevo
- Varias versiones del juego a la vez, con selector de versión y de evento (Normal, Navidad, Halloween).
- Preparado para la 15.0: Elevador C, contención de SCP-953, VT-01 y numeración nueva de salas.
- Plugin SeedDump 2, compatible con LabAPI 1.x y 2.x.
- Verificación de cada versión contra mapas reales.
- Actualización automática de versiones del juego y del programa.
- Seed aleatoria, copiar enlace, guardar PNG, buscador que resalta en el mapa y zoom con dos dedos.

### Corregido
- El historial se perdía al recargar la página.
- Los avisos emergentes podían desaparecer antes de tiempo.
- Las armerías figuraban como «Unnamed» en los datos de ejemplo.
- En móvil, los controles del visor quedaban cortados.
- El servidor quedaba accesible para toda la red; ahora solo para tu PC.
