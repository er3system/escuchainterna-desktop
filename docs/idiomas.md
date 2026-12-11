# Idiomas: español e inglés

El programa de PC se lee en **español** o en **inglés**. El dominio, el código y los datos siguen en español;
el inglés es una capa de textos de pantalla. La edición web sigue solo en español (ver «Decisiones pendientes»).

## Cómo se decide el idioma

1. Lo que la persona eligió: cookie `ei-lang` (`es` | `en`, un año, por equipo).
2. Si nunca eligió, el idioma de Windows: cabecera `Accept-Language` en el servidor y
   `app.getLocale()` / `getPreferredSystemLanguages()` en la capa nativa.
3. Si nada de eso es español ni inglés, español.

Se cambia en el recorrido de bienvenida, en la pantalla inicial del programa y en
*Ajustes › Este programa › Idioma del programa*. El cambio es inmediato y no pide reiniciar.

Fuera del programa de PC `requestLanguage()` devuelve siempre español, así que la edición web no cambia.

## Piezas

| Pieza | Qué hace |
|---|---|
| `src/shared/domain/language.ts` | Módulo puro: `LANGUAGES`, `parseLanguage`, `languageFromSystem`, `resolveLanguage`, `languageCookie` y `translations(es, en)` |
| `src/shared/infrastructure/i18n/requestLanguage.ts` | Idioma de la petición en server components y actions |
| `src/components/language/LanguageProvider.tsx` | Contexto de cliente (`useLanguage()`); `change()` guarda la cookie, actualiza `<html lang>` y vuelve a pedir la pantalla |
| `src/components/language/LanguageChoice.tsx` | Selector: dos opciones de radio de verdad, cada una rotulada en su propio idioma |
| `desktop/texts.cjs` | Textos de la capa nativa (menús, diálogos, ventana de contraseña) y `ERRORS_EN` |

El `<html lang>` es la fuente para la capa nativa: `preload.cjs` lo observa y avisa por el canal
`desktop:language`; `main.cjs` rehace el menú y la barra de la ventana. Al arrancar, antes de que exista una
página, `main.cjs` lee la cookie `ei-lang` de la sesión o, si no hay, el idioma de Windows.

## Diccionarios `*Texts.ts`

Cada pantalla traducida tiene su diccionario al lado, en un módulo **puro** (sin `@haskou/value-objects` ni
módulos de Node, para que también lo pueda importar un client component):

```ts
export const desktopGuideTexts = translations(
  { title: 'Ayuda' },   // español: define la forma
  { title: 'Help' },    // inglés: el compilador exige las mismas claves
);
```

- Server component: `const texts = desktopGuideTexts[await requestLanguage()]`, o recibe `language` como prop.
- Client component: `const texts = desktopGuideTexts[useLanguage().language]`. Sin proveedor (pruebas de un
  componente suelto) se lee en español.
- Un texto con datos es una función: `found: (folder: string) => ...`.
- Lo que a propósito solo existe en un idioma se declara `string | null` (p. ej. el aviso de traducción parcial).

`tests/unit/shared/TranslationsComplete.spec.ts` recorre **todos** los `src/**/*Texts.ts`: mismas claves y
misma forma en los dos idiomas, ningún texto vacío ni marcador sin escribir. Un diccionario nuevo entra solo.

## Errores de dominio

Los errores de dominio se siguen escribiendo en español (`WeakPasswordError`...). En inglés se muestran por
**regla** (`RULES_IN_ENGLISH` en `registerTexts.ts` y `loginTexts.ts`) o, en la capa nativa, por el texto exacto
(`ERRORS_EN` en `desktop/texts.cjs`). Una regla sin versión inglesa nunca se cuela en español: sale el aviso
general de esa pantalla. `desktop/tests/texts.test.cjs` exige una entrada en `ERRORS_EN` por cada
`new Error('…')` de los módulos nativos.

La regla la reconoce la server action con `instanceof` y se la pasa al diccionario. **No uses `error.name` como
clave**: `DomainError` toma el nombre de la clase y la construcción final lo minifica, así que funciona en las
pruebas unitarias y falla en el programa instalado (lo detecta `npm run desktop:e2e`, que corre sobre la
construcción real).

## Qué está traducido (fase 1)

En inglés y español:

- Recorrido de bienvenida (`/bienvenida`) y selector de idioma.
- Pantalla inicial del programa, crear cuenta, iniciar sesión y verificación en dos pasos.
- Menú lateral, buscador de secciones (Ctrl+K), barra de ubicación y «saltar al contenido».
- *Ajustes* (pantalla principal), *Apariencia* y *Respaldo y sincronización*.
- *Ayuda*: cabecera, guía de uso en PC y tarjeta de apoyo al proyecto.
- Capa nativa: menús Archivo/Edición/Vista/Ayuda, diálogos, avisos de error y ventana de contraseña.

Solo en español por ahora:

- Las pantallas de trabajo diario: Hoy, Agenda, Pacientes (y la ficha), Cobros, Biblioteca, Asistente,
  Consentimientos, Correo a pacientes y Mensajes.
- El asistente de datos iniciales (`/onboarding`) y las pantallas interiores de Ajustes (Perfil, Agendas y
  horarios, Plantillas, Consentimiento informado, Importar pacientes, Recordatorios, Seguridad, Conexiones).
- Los tutoriales de Ayuda, las páginas legales y la edición web completa.
- El contenido clínico: plantillas de historia clínica, títulos CIE-11, publicaciones de la biblioteca y
  plantillas de correo.

El selector de idioma lo dice en inglés con un aviso (`languageTexts.en.partial`); hay que acortarlo a medida
que se traduzcan más pantallas, y quitarlo cuando no quede ninguna.

Con el programa en inglés, lo que sigue en español **lo declara con `lang="es"`** para que un lector de pantalla
lo pronuncie bien: el contenedor de rutas de la consulta (`WorkspaceTransition`, según
`components/language/translatedScreens.ts`), los tutoriales de Ayuda, `/onboarding` y las páginas legales.

## Decisiones pendientes (son de quien usa el programa)

1. **Contenido clínico.** ¿Se traducen las plantillas de historia clínica, los títulos CIE-11, las publicaciones
   y las plantillas de correo, o se quedan en español? Hoy se quedan en español: es contenido que llega a
   pacientes y a la historia clínica, no texto de interfaz.
2. **Edición web.** ¿El inglés llega también a la web? Hoy no: `requestLanguage()` lo limita al programa de PC.

## Traducir una pantalla más

1. Crea `<pantalla>Texts.ts` junto a ella con `translations(es, en)` y mueve ahí todos sus textos.
2. Usa el diccionario (`requestLanguage()` o `useLanguage()`); no dejes literales sueltos.
3. Si la pantalla muestra errores de dominio, añade su regla al mapa en inglés.
4. Añade su ruta a `TRANSLATED_SCREENS` (`components/language/translatedScreens.ts`), actualiza la lista de
   arriba y `languageTexts.en.partial`.
5. Añade su comprobación a `scripts/desktop-e2e-tour.mjs`.

## Redacción

Lenguaje llano y **sin género** en los dos idiomas (quien lee puede saber poco de tecnología). Los nombres de
botones y pantallas se citan tal como se ven. Vocabulario fijo:

| Español | Inglés |
|---|---|
| Hoy · Agenda · Pacientes · Cobros · Biblioteca · Asistente | Today · Calendar · Patients · Payments · Library · Assistant |
| Ajustes · Ayuda | Settings · Help |
| consulta | practice |
| Respaldo y sincronización · Publicar cambios | Backup and sync · Publish changes |
| Recorrido de bienvenida | Welcome tour |
| Archivo · Edición · Vista · Ayuda (menú de la ventana) | File · Edit · View · Help |

## Verificación

- `tests/unit/shared/Language.spec.ts`: elección, idioma de Windows, cookie.
- `tests/unit/shared/TranslationsComplete.spec.ts`: diccionarios completos y coherentes entre sí.
- `desktop/tests/texts.test.cjs`: textos nativos completos y errores con versión inglesa.
- `npm run desktop:e2e` (`scripts/desktop-e2e-tour.mjs`): instalación nueva en español y en inglés, cambio de
  idioma recordado, y todo el camino en inglés sin frases en español.
