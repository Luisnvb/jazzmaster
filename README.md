# JazzMaster

Web personal de práctica, en seis secciones ordenadas por su peso en la rutina: Rutina, Repertorio, Acordes, Improvisación, Armonía y Oído y técnica. La portada es un panel con las páginas favoritas (☆ junto al título de cada página) y las últimas abiertas.
Estática, pensada para un monitor de escritorio y con modo sin conexión. La especificación está en `Guitarra practica spec.md`.

## Uso en local

```sh
npm install
npm run dev        # http://localhost:4321
npm test           # tests de la lógica (teoría, secuencias, cifrado…)
npx astro check    # comprobación de tipos
npm run build      # web final en dist/
```

## Editar el contenido

Todo el contenido está en archivos de datos; no hace falta tocar el código.

| Qué | Dónde |
|---|---|
| Intervalos | `src/data/intervalos.yaml` |
| Escalas | `src/data/escalas.yaml` |
| Voicings | `src/data/acordes.yaml` (formato explicado al principio del archivo). `npm run voicings-repertorio` añade los que salen en los cifrados y aún no están |
| Tipos de acorde | `src/data/grupos.yaml` |
| Progresiones | `src/data/progresiones.yaml` (grados romanos; formato al principio del archivo) |
| Patrones de práctica | `src/data/patrones.yaml` (formato al principio del archivo) |
| Páginas de estudio (rutinas, ideas, teoría) | `src/data/estudio/*.md` (Markdown). Para añadir una página nueva: su `.md`, una página en `src/pages/estudio/` como `rutina.astro` y una entrada en las `partes` de su sección en `src/lib/secciones.ts` |
| Secciones y menú | `src/lib/secciones.ts`: qué páginas van en cada sección y en qué orden. Cambiar una página de sección no cambia su dirección |
| Canciones | `src/content/repertorio/*.md` (ficha y letra) — copia `_plantilla.md` |
| Cifrados | `src/content/repertorio/<canción>.cmb.json` (formato del [Chord Melody Builder](https://www.noeljohnston.com/chord-melody-builder.html)) |

Si algo está mal escrito (un grado, una nota, un traste), `npm run build` falla y dice dónde.

### Editar desde la web

Acordes y Repertorio tienen un botón **Editar**. Lo editado se guarda en el navegador
(localStorage), así que solo existe en ese dispositivo hasta que se exporta:

- **Acordes → Exportar YAML** descarga la lista completa; sustituye con ella `src/data/acordes.yaml`.
- **Canción → Exportar .cmb.json** descarga el cifrado (con la ficha y la letra dentro, en el campo
  `practica`). Guárdalo como `src/content/repertorio/<canción>.cmb.json`. El mismo archivo se puede
  abrir en el Chord Melody Builder, y lo que se guarde allí se puede importar aquí.
- **Repertorio → + Canción nueva / Importar .cmb.json** crea canciones que viven solo en el navegador
  hasta que las pases al repositorio (un `.md` copiado de la plantilla y su `.cmb.json`).

En una canción, **Editar → Escribir progresión** abre el cifrado como texto, con vista previa:

```text
[A] Cm7 | F7 | Bbmaj7 | %
[B] |: Am7 D7 | 1. Gmaj7 :| 2. 3/4 Gm6
```

Cada renglón es una línea del cifrado; `%` repite el compás anterior y `NC` es un compás sin acorde.
Los acordes que no cambian conservan su digitación y los nuevos reciben una. Para un solo acorde, púlsalo
y escríbelo en el panel (Intro pasa al siguiente); ahí se eligen también la nota de la melodía (▼▲) y la
forma (◀▶, empezando por tus voicings de la sección Acordes), o los trastes a mano. Las secciones,
repeticiones, finales, cambios de compás y saltos de línea están en «Añadir, quitar y marcas del compás».

### Tocar con grupo

En cada canción, **Acompañamiento** añade bajo y batería a los acordes: swing, balada, bossa, corcheas
rectas o pop-rock, o el estilo de la propia canción. Se puede quitar cada parte (por ejemplo los
acordes, para acompañar tú), elegir el bajo (a dos o walking) y el swing, y pedir un compás de entrada.

## Publicar en GitHub Pages

Cada push a `main` ejecuta `.github/workflows/desplegar.yml`: pasa los tests y la comprobación
de tipos, compila con la base del repositorio (`/<repositorio>/`) y publica.

Configuración, una sola vez: en el repositorio, **Settings → Pages → Build and deployment →
Source: GitHub Actions**.

GitHub Pages es **público**: cualquiera con la dirección puede entrar (las páginas llevan
`noindex` para que no aparezcan en buscadores, pero eso no es protección).

## Créditos

Samples de guitarra: FluidR3_GM, CC BY 3.0 — ver `public/samples/CREDITOS.md`.
