# Motor de generación

Copia de `kldhsh123/scpsl-map-seed` v14.2.9 (Apache-2.0, ver LICENSE), incluida en el proyecto para no depender de Git al instalar.

Cambios respecto al original:

- `templates.js`: recibe plantillas ya leídas en lugar de cargar un único archivo; así admite varias versiones del juego.
- `generator.js`: los checkpoints HCZ/EZ se buscan por nombre y no por el número 13, porque la 15.0 desplaza los números de `RoomName`.
- `generator.js`: una zona fija desconocida (superficie, bolsillo) se omite con un aviso en vez de abortar.
- `generator.js` y `templates.js`: el base64 se lee con `base64.js`, para que el motor funcione también en el navegador.
