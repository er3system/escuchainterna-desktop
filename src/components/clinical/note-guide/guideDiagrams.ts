import type { NoteModelKey } from '@/contexts/clinical-records/domain/noteGuides';

/**
 * Geometría de la ayuda visual de cada modelo terapéutico. Módulo PURO: solo
 * datos (posiciones en unidades del viewBox). El dibujo lo hace `GuideDiagram`.
 *
 * Cada nodo, escala o fila de pasos lleva el `id` de un elemento de la guía del
 * modelo (`noteGuides.ts`): al pulsarlo, el espacio de trabajo abre ese campo de
 * la nota. Los textos salen del catálogo, no de aquí.
 */

export type DiagramNodeShape = 'box' | 'pill' | 'circle';

export interface DiagramNode {
  /** Id del elemento de la guía que abre este nodo. */
  id: string;
  /** Centro del nodo. */
  x: number;
  y: number;
  w: number;
  h: number;
  shape?: DiagramNodeShape;
  /** Texto del nodo si no debe usarse la etiqueta corta del catálogo. */
  label?: string;
  /** Desplaza la etiqueta respecto al centro (círculos que se solapan). */
  labelDx?: number;
  labelDy?: number;
  /** Nodo translúcido: deja ver lo que tiene debajo (círculos que se solapan). */
  translucent?: boolean;
  /** Elemento clave del modelo (borde de acento). */
  emphasis?: boolean;
}

export interface DiagramEdge {
  from: string;
  to: string;
  /** Curvatura: desplazamiento perpendicular del punto de control. */
  bend?: number;
  dashed?: boolean;
  /** Sin punta de flecha (lados de un triángulo, radios del hexaflex). */
  plain?: boolean;
  label?: string;
  /** Desplaza la etiqueta en vertical (flechas cortas entre nodos contiguos). */
  labelDy?: number;
}

/** Regla horizontal de una escala (elemento `escala`): pulsar un número lo fija. */
export interface DiagramScale {
  id: string;
  x: number;
  y: number;
  w: number;
}

/** Fila de pasos numerados (elemento `opciones`): pulsar uno lo marca. */
export interface DiagramSteps {
  id: string;
  x: number;
  y: number;
  w: number;
}

export interface DiagramCaption {
  x: number;
  y: number;
  text: string;
  anchor?: 'start' | 'middle' | 'end';
  strong?: boolean;
}

export interface GuideDiagramSpec {
  width: number;
  height: number;
  nodes: DiagramNode[];
  edges: DiagramEdge[];
  scales?: DiagramScale[];
  steps?: DiagramSteps[];
  captions?: DiagramCaption[];
}

const ACT_ORDER = ['presente', 'valores', 'accion', 'yo', 'defusion', 'aceptacion'];

/** Los seis procesos del hexaflex se conectan todos entre sí. */
function hexaflexEdges(): DiagramEdge[] {
  const edges: DiagramEdge[] = [];
  for (let i = 0; i < ACT_ORDER.length; i += 1) {
    for (let j = i + 1; j < ACT_ORDER.length; j += 1) {
      edges.push({ from: ACT_ORDER[i], to: ACT_ORDER[j], plain: true });
    }
  }
  return edges;
}

export const GUIDE_DIAGRAMS: Record<NoteModelKey, GuideDiagramSpec> = {
  // Arco de la sesión: de cómo llega a lo que se lleva.
  integrativo: {
    width: 360,
    height: 200,
    nodes: [
      { id: 'llegada', x: 44, y: 156, w: 76, h: 36, shape: 'pill' },
      { id: 'foco', x: 92, y: 92, w: 72, h: 36, shape: 'pill' },
      { id: 'trabajo', x: 180, y: 34, w: 88, h: 38, shape: 'pill', emphasis: true },
      { id: 'cierre', x: 268, y: 92, w: 72, h: 36, shape: 'pill' },
      { id: 'tarea', x: 314, y: 156, w: 84, h: 36, shape: 'pill', label: 'Entre sesiones' },
    ],
    edges: [
      { from: 'llegada', to: 'foco', bend: -10 },
      { from: 'foco', to: 'trabajo', bend: -8 },
      { from: 'trabajo', to: 'cierre', bend: -8 },
      { from: 'cierre', to: 'tarea', bend: -10 },
    ],
    captions: [{ x: 180, y: 160, text: 'Arco de la sesión', anchor: 'middle' }],
  },

  // Ciclo situación → pensamiento → emoción → conducta, y la salida del ciclo.
  tcc: {
    width: 360,
    height: 330,
    nodes: [
      { id: 'situacion', x: 180, y: 34, w: 124, h: 40 },
      { id: 'pensamiento', x: 296, y: 128, w: 112, h: 42, emphasis: true },
      { id: 'emocion', x: 180, y: 222, w: 110, h: 40 },
      { id: 'intensidad', x: 268, y: 232, w: 40, h: 40, shape: 'circle', label: '0–10' },
      { id: 'conducta', x: 64, y: 128, w: 112, h: 42 },
      { id: 'alternativa', x: 100, y: 298, w: 150, h: 36, shape: 'pill' },
      { id: 'tarea', x: 268, y: 298, w: 130, h: 36, shape: 'pill' },
    ],
    edges: [
      { from: 'situacion', to: 'pensamiento', bend: 18 },
      { from: 'pensamiento', to: 'emocion', bend: 18 },
      { from: 'emocion', to: 'conducta', bend: 18 },
      { from: 'conducta', to: 'situacion', bend: 18, dashed: true, label: 'mantiene' },
      { from: 'alternativa', to: 'tarea' },
    ],
    captions: [
      { x: 180, y: 118, text: 'Ciclo que', anchor: 'middle' },
      { x: 180, y: 131, text: 'mantiene', anchor: 'middle' },
      { x: 180, y: 144, text: 'el problema', anchor: 'middle' },
      { x: 12, y: 268, text: 'Salir del ciclo', strong: true },
    ],
  },

  // Hexaflex: seis procesos alrededor de la flexibilidad psicológica.
  act: {
    width: 360,
    height: 330,
    nodes: [
      { id: 'presente', x: 180, y: 34, w: 152, h: 38, label: 'Contacto con el presente' },
      { id: 'valores', x: 292, y: 106, w: 108, h: 38 },
      { id: 'accion', x: 286, y: 224, w: 136, h: 38, label: 'Acción comprometida' },
      { id: 'yo', x: 180, y: 296, w: 140, h: 38, label: 'Yo como contexto' },
      { id: 'defusion', x: 68, y: 224, w: 108, h: 38 },
      { id: 'aceptacion', x: 68, y: 106, w: 108, h: 38 },
    ],
    edges: hexaflexEdges(),
    captions: [
      { x: 180, y: 160, text: 'Flexibilidad', anchor: 'middle', strong: true },
      { x: 180, y: 175, text: 'psicológica', anchor: 'middle', strong: true },
    ],
  },

  // Análisis en cadena, en serpentina: dónde se puede romper la cadena.
  dbt: {
    width: 360,
    height: 300,
    nodes: [
      { id: 'vulnerabilidad', x: 92, y: 36, w: 156, h: 40, shape: 'pill', label: 'Vulnerabilidades' },
      { id: 'desencadenante', x: 268, y: 36, w: 156, h: 40, shape: 'pill', label: 'Evento desencadenante' },
      { id: 'eslabones', x: 268, y: 116, w: 156, h: 40, shape: 'pill' },
      { id: 'conducta', x: 92, y: 116, w: 156, h: 40, shape: 'pill', label: 'Conducta problema', emphasis: true },
      { id: 'consecuencias', x: 92, y: 196, w: 156, h: 40, shape: 'pill' },
      { id: 'soluciones', x: 268, y: 196, w: 156, h: 40, label: 'Soluciones y habilidades' },
      { id: 'reparacion', x: 180, y: 268, w: 190, h: 38, label: 'Reparación y prevención' },
    ],
    edges: [
      { from: 'vulnerabilidad', to: 'desencadenante' },
      { from: 'desencadenante', to: 'eslabones' },
      { from: 'eslabones', to: 'conducta' },
      { from: 'conducta', to: 'consecuencias' },
      { from: 'consecuencias', to: 'soluciones', dashed: true, label: 'romper la cadena', labelDy: -31 },
      { from: 'soluciones', to: 'reparacion', dashed: true },
    ],
  },

  // Pauta circular en el centro; alrededor, el sistema que la sostiene.
  'sistemica-familiar': {
    width: 360,
    height: 300,
    nodes: [
      { id: 'asistentes', x: 88, y: 36, w: 150, h: 38, label: 'Quiénes asistieron' },
      { id: 'estructura', x: 272, y: 36, w: 150, h: 38 },
      { id: 'pauta', x: 180, y: 130, w: 150, h: 70, shape: 'pill', label: 'Pauta de interacción', emphasis: true },
      { id: 'ciclo', x: 88, y: 224, w: 150, h: 38 },
      { id: 'recursos', x: 272, y: 224, w: 150, h: 38, label: 'Recursos y excepciones' },
      { id: 'intervencion', x: 180, y: 276, w: 150, h: 36, shape: 'pill' },
    ],
    edges: [
      { from: 'asistentes', to: 'pauta', plain: true },
      { from: 'estructura', to: 'pauta', plain: true },
      { from: 'ciclo', to: 'pauta', plain: true },
      { from: 'recursos', to: 'pauta', plain: true },
      { from: 'pauta', to: 'intervencion' },
    ],
    captions: [{ x: 180, y: 86, text: 'A influye en B, que influye en A', anchor: 'middle' }],
  },

  // Triángulos de Malan: del conflicto (izquierda) y de las personas (derecha).
  psicodinamica: {
    width: 360,
    height: 300,
    nodes: [
      { id: 'defensa', x: 46, y: 70, w: 80, h: 36 },
      { id: 'ansiedad', x: 134, y: 70, w: 80, h: 36 },
      { id: 'afecto', x: 90, y: 168, w: 96, h: 36, label: 'Afecto o impulso', emphasis: true },
      { id: 'actuales', x: 226, y: 70, w: 82, h: 36, label: 'Vínculos actuales' },
      { id: 'transferencia', x: 316, y: 70, w: 84, h: 36, label: 'Con el terapeuta' },
      { id: 'pasado', x: 271, y: 168, w: 96, h: 36, label: 'Vínculos del pasado' },
      { id: 'material', x: 92, y: 258, w: 156, h: 38, shape: 'pill' },
      { id: 'intervencion', x: 268, y: 258, w: 156, h: 38, shape: 'pill' },
    ],
    edges: [
      { from: 'defensa', to: 'ansiedad', plain: true },
      { from: 'ansiedad', to: 'afecto', plain: true },
      { from: 'afecto', to: 'defensa', plain: true },
      { from: 'actuales', to: 'transferencia', plain: true },
      { from: 'transferencia', to: 'pasado', plain: true },
      { from: 'pasado', to: 'actuales', plain: true },
      { from: 'material', to: 'intervencion' },
    ],
    captions: [
      { x: 90, y: 26, text: 'Triángulo del conflicto', anchor: 'middle', strong: true },
      { x: 271, y: 26, text: 'Triángulo de las personas', anchor: 'middle', strong: true },
    ],
  },

  // Autoconcepto y experiencia: cuanto más se solapan, más congruencia.
  humanista: {
    width: 360,
    height: 290,
    nodes: [
      { id: 'autoconcepto', x: 128, y: 110, w: 168, h: 168, shape: 'circle', labelDx: -34, translucent: true },
      { id: 'experiencia', x: 232, y: 110, w: 168, h: 168, shape: 'circle', labelDx: 34, translucent: true },
      { id: 'incongruencia', x: 180, y: 110, w: 86, h: 34, shape: 'pill', label: 'Congruencia', emphasis: true },
      { id: 'relacion', x: 92, y: 250, w: 164, h: 38, shape: 'pill', label: 'Relación terapéutica' },
      { id: 'recursos', x: 272, y: 250, w: 164, h: 38, shape: 'pill', label: 'Tendencia actualizante' },
    ],
    edges: [],
    captions: [{ x: 180, y: 16, text: 'Cuanto más se solapan, más congruencia', anchor: 'middle' }],
  },

  // Escala de avance 0–10 con la pregunta del milagro como horizonte.
  'breve-soluciones': {
    width: 360,
    height: 310,
    nodes: [
      { id: 'objetivo', x: 180, y: 30, w: 220, h: 38, shape: 'pill', label: 'Mejor esperanza' },
      { id: 'excepciones', x: 88, y: 92, w: 150, h: 38 },
      { id: 'milagro', x: 272, y: 92, w: 150, h: 38, label: 'Pregunta del milagro', emphasis: true },
      { id: 'sosten', x: 88, y: 226, w: 150, h: 40, label: '¿Por qué no menos?' },
      { id: 'paso', x: 272, y: 226, w: 150, h: 40, label: 'Un punto más' },
      { id: 'elogios', x: 180, y: 284, w: 170, h: 36, shape: 'pill', label: 'Elogios y tarea' },
    ],
    edges: [
      { from: 'sosten', to: 'paso' },
      { from: 'paso', to: 'elogios', bend: -8 },
    ],
    scales: [{ id: 'escala', x: 24, y: 162, w: 312 }],
    captions: [
      { x: 24, y: 188, text: '0 · el peor momento' },
      { x: 336, y: 188, text: '10 · el día después del milagro', anchor: 'end' },
    ],
  },

  // De la historia saturada por el problema a la historia preferida.
  narrativa: {
    width: 360,
    height: 310,
    nodes: [
      { id: 'dominante', x: 92, y: 36, w: 156, h: 40, label: 'Historia dominante' },
      { id: 'externalizacion', x: 268, y: 36, w: 156, h: 40, label: 'Nombre del problema' },
      { id: 'efectos', x: 268, y: 116, w: 156, h: 40, label: 'Influencia del problema' },
      { id: 'resistencia', x: 92, y: 116, w: 156, h: 40, label: 'Influencia de la persona' },
      {
        id: 'extraordinarios',
        x: 92,
        y: 196,
        w: 156,
        h: 44,
        shape: 'pill',
        label: 'Acontecimientos extraordinarios',
        emphasis: true,
      },
      { id: 'preferida', x: 268, y: 196, w: 156, h: 40, shape: 'pill', label: 'Historia preferida' },
      { id: 'testigos', x: 268, y: 274, w: 156, h: 38, shape: 'pill', label: 'Testigos y documentos' },
    ],
    edges: [
      { from: 'dominante', to: 'externalizacion', dashed: true },
      { from: 'externalizacion', to: 'efectos', dashed: true },
      { from: 'efectos', to: 'resistencia', dashed: true },
      { from: 'resistencia', to: 'extraordinarios' },
      { from: 'extraordinarios', to: 'preferida' },
      { from: 'preferida', to: 'testigos' },
    ],
    captions: [
      { x: 14, y: 270, text: 'Trazo continuo:' },
      { x: 14, y: 283, text: 'la historia que se engrosa' },
    ],
  },

  // Ocho fases arriba; diana, cogniciones y escalas SUD / VoC debajo.
  emdr: {
    width: 360,
    height: 420,
    nodes: [
      { id: 'diana', x: 180, y: 84, w: 210, h: 36, shape: 'pill', emphasis: true },
      { id: 'cn', x: 92, y: 132, w: 156, h: 38, label: 'Cognición negativa' },
      { id: 'cp', x: 268, y: 132, w: 156, h: 38, label: 'Cognición positiva' },
      { id: 'emocion', x: 92, y: 232, w: 156, h: 38, label: 'Emoción y cuerpo' },
      { id: 'procesamiento', x: 268, y: 232, w: 156, h: 38 },
      { id: 'cierre', x: 180, y: 394, w: 210, h: 36, shape: 'pill', label: 'Cierre y estabilización' },
    ],
    edges: [
      { from: 'cn', to: 'cp' },
      { from: 'emocion', to: 'procesamiento' },
    ],
    steps: [{ id: 'fases', x: 20, y: 36, w: 320 }],
    scales: [
      { id: 'voc', x: 24, y: 186, w: 312 },
      { id: 'sud-inicial', x: 24, y: 288, w: 312 },
      { id: 'sud-final', x: 24, y: 344, w: 312 },
    ],
    captions: [{ x: 20, y: 12, text: 'Fases trabajadas hoy', strong: true }],
  },

  // Mapa de modos: quién toma el mando y qué hace el adulto sano.
  esquemas: {
    width: 360,
    height: 300,
    nodes: [
      { id: 'disparador', x: 92, y: 36, w: 156, h: 38, shape: 'pill', label: 'Situación disparadora' },
      { id: 'esquema', x: 268, y: 36, w: 156, h: 38, shape: 'pill', label: 'Esquemas activados' },
      { id: 'nino', x: 92, y: 122, w: 150, h: 44, label: 'Modos niño' },
      { id: 'critico', x: 268, y: 122, w: 150, h: 44, label: 'Modos críticos' },
      { id: 'afrontamiento', x: 92, y: 208, w: 150, h: 44, label: 'Modos de afrontamiento' },
      { id: 'adulto', x: 268, y: 208, w: 150, h: 44, label: 'Adulto sano', emphasis: true },
      { id: 'tarea', x: 180, y: 274, w: 170, h: 36, shape: 'pill', label: 'Trabajo y tarea' },
    ],
    edges: [
      { from: 'disparador', to: 'esquema' },
      { from: 'esquema', to: 'critico', plain: true },
      { from: 'critico', to: 'nino', label: 'exige o castiga', labelDy: -31 },
      { from: 'nino', to: 'afrontamiento', label: 'se protege' },
      { from: 'adulto', to: 'nino', dashed: true, label: 'cuida' },
      { from: 'adulto', to: 'critico', dashed: true },
    ],
  },
};
