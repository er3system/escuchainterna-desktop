# Guardar documentos en PDF

En la app de Windows, abre el consentimiento, expediente, reporte o mapa familiar y pulsa **Guardar PDF**. Elige la carpeta y el nombre del archivo. **Imprimir** abre por separado el selector de impresoras.

También puedes usar **Archivo → Guardar PDF…** (`Ctrl+Shift+S`) para guardar la página actual. `Ctrl+P` sigue abriendo la impresión. No hace falta instalar una impresora virtual ni conectarse a internet.

El archivo contiene lo que muestra la vista imprimible: un borrador conserva su indicación de borrador; guardar PDF no firma ni modifica el expediente. Los documentos se exportan con fondo claro y texto oscuro, independientemente del tema de la app. El PDF elegido es una copia legible sin el cifrado de los respaldos de EscuchaInterna.

En el consentimiento, cada hoja lleva un encabezado con el nombre del documento, el paciente y «Página X de Y», y la firma nunca queda sola en una hoja: la última cláusula del texto (la que sigue a la última línea en blanco de la plantilla) pasa de hoja junto con ella.

## Contrato de implementación

- `desktop/pdf-export.cjs` usa `webContents.printToPDF` y el selector nativo `showSaveDialog`. El renderer solo proporciona un nombre sugerido; no puede elegir una ruta de escritura.
- El IPC admite únicamente la ventana principal y su frame principal en el origen local activo. El nombre se limita y normaliza para Windows; el destino debe terminar en `.pdf`.
- Cambiar de página durante el selector o la generación cancela la escritura. Cancelar el selector no genera un PDF ni toca archivos. La escritura es atómica y sus temporales se eliminan si falla.
- La hoja es blanca de borde a borde. La vista de la consulta tiene de fondo el color del tema (`desktop/window-chrome.cjs`, para que no destelle al abrir) y Chromium rellena con él toda la hoja, márgenes incluidos, salvo que la hoja declare su propio fondo: por eso el bloque de impresión de `src/app/globals.css` fija `@page { background: #fff }`. `npm run desktop:export-smoke` comprueba el fondo de cada hoja en Día y en Noche.
- El encabezado de las hojas es `src/components/desktop/PrintedPageHeader.tsx`: cajas de margen de `@page` (`@top-left`, `@top-right` con `counter(page)` y `counter(pages)`), que dibuja el motor de impresión tanto al guardar el PDF como al imprimir. El nombre del documento entra como cadena CSS escapada (`cssString`), porque lo escribe el usuario; un carácter de control sin escapar invalida la regla entera y el encabezado desaparece. Para darle encabezado a otro documento basta montar el componente en su vista imprimible.
- `splitConsentClosing` (`defaultConsentBody.ts`) separa la cláusula final; la vista la envuelve con la firma en un bloque que no se parte (`break-inside: avoid`). Un cierre de más de 1.200 caracteres no se mueve entero. `npm run desktop:export-smoke` lee el texto de cada hoja del PDF y comprueba el encabezado, la numeración y que la hoja de la firma lleva esa cláusula.
- El proceso nativo bloquea otras operaciones de datos mientras genera el documento. La UI muestra el estado, permite reintentar y no presenta una cancelación como éxito.
- Las pruebas usan un perfil aislado y cuentas ficticias: `npm run desktop:test` y, después de empaquetar, `npm run desktop:export-smoke`.
