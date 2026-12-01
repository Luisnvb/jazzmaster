// Textos comunes de la interfaz (cabecera, menús, portada) y de las herramientas
// (botones de audio, sonido…), en los dos idiomas.
import { textos } from './idiomas.ts';

export const INTERFAZ = textos(
  {
    inicio: 'Inicio',
    menu: 'Menú',
    menuSecciones: 'Menú de secciones',
    secciones: 'Secciones',
    favorita: 'Página favorita: {nombre}',
    marcarFavorita: 'Marcar como favorita: sale la primera en el menú de su sección y en la portada',
    quitarFavorita: 'Quitar de favoritas',
    soloEspanol: 'Solo en español',
    cambiarIdioma: 'English',
    cambiarIdiomaTitulo: 'Read this page in English',
    otroIdioma: 'en',
    // Aviso que sugiere este idioma en una página del otro (va escrito en este idioma).
    sugerencia: 'Esta página también está en español.',
    sugerenciaLeer: 'Leer en español',
    sugerenciaQuedarse: 'Seguir en inglés',
    otra: 'Otra',
    // Comunes de las herramientas
    sonido: 'Sonido',
    detener: '■ Detener',
    copiado: 'Copiado.',
    noCopiado: 'No se ha podido copiar: selecciona el texto a mano.',
    noGuardado: 'No se ha podido guardar (¿almacenamiento lleno o modo privado?).',
    seguro: '¿Seguro? Pulsa otra vez',
    // Páginas de estudio
    enEstaPagina: 'En esta página',
    tonica: 'Tónica',
    // Listas con buscador y registros eliminables (Buscador.astro, lib/eliminados.ts)
    sinResultados: 'Sin resultados.',
    eliminar: 'Eliminar',
    eliminarNombre: 'Eliminar {nombre}',
    confirmarEliminar: '¿Eliminar «{nombre}»?',
    esteRegistro: 'este registro',
    restaurarEliminados: 'Restaurar eliminados',
    restaurarEliminadosN: 'Restaurar eliminados ({n})',
    todos: 'Todos',
  },
  {
    inicio: 'Home',
    menu: 'Menu',
    menuSecciones: 'Sections menu',
    secciones: 'Sections',
    favorita: 'Favourite page: {nombre}',
    marcarFavorita: 'Mark as favourite: it comes first in its section menu and on the home page',
    quitarFavorita: 'Remove from favourites',
    soloEspanol: 'Spanish only',
    cambiarIdioma: 'Español',
    cambiarIdiomaTitulo: 'Leer esta página en español',
    otroIdioma: 'es',
    sugerencia: 'This page is also in English.',
    sugerenciaLeer: 'Read in English',
    sugerenciaQuedarse: 'Stay in Spanish',
    otra: 'Other',
    sonido: 'Sound',
    detener: '■ Stop',
    copiado: 'Copied.',
    noCopiado: 'Could not copy: select the text by hand.',
    noGuardado: 'Could not save (storage full or private mode?).',
    seguro: 'Sure? Press again',
    enEstaPagina: 'On this page',
    tonica: 'Key',
    sinResultados: 'No results.',
    eliminar: 'Remove',
    eliminarNombre: 'Remove {nombre}',
    confirmarEliminar: 'Remove “{nombre}”?',
    esteRegistro: 'this entry',
    restaurarEliminados: 'Restore removed',
    restaurarEliminadosN: 'Restore removed ({n})',
    todos: 'All',
  },
);

/** Nombres de los sonidos (lib/audio.ts INSTRUMENTOS) en inglés. */
export const INSTRUMENTOS_EN: Record<string, string> = {
  guitarra: 'Jazz guitar',
  piano: 'Electric piano',
  organo: 'Soft organ',
  'organo-jazz': 'Jazz organ',
  armonio: 'Harmonium',
  cuerdas: 'Strings',
  coro: 'Choir',
  flauta: 'Flute',
  pad: 'Pad',
  'pad-calido': 'Warm pad',
};

/** Nombre de un sonido de lib/audio.ts en un idioma. */
export const nombreSonido = (i: { id: string; nombre: string }, idioma: 'es' | 'en') => (idioma === 'en' ? (INSTRUMENTOS_EN[i.id] ?? i.nombre) : i.nombre);
