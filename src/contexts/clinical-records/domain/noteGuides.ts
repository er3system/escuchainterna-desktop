/**
 * Guías de NOTA DE SESIÓN por modelo terapéutico (docs/notas-por-modelo.md).
 *
 * Cada modelo aporta a la nota: una descripción de una línea, una ayuda visual
 * propia (su diagrama se dibuja en `components/session-notes/visuals`) y una
 * plantilla de elementos con pregunta guía y chips de inserción rápida. Los
 * elementos son los nodos del diagrama: pulsar un nodo lleva a su campo.
 *
 * Reusa las `key` del vocabulario canónico de modelos (`modelKeys.ts`) cuando el
 * modelo ya existe como plantilla de historia clínica; añade los que solo viven
 * como guía de sesión (narrativa, EMDR, esquemas, integrativo).
 *
 * Módulo PURO (sin Node): se importa desde client components.
 */

export const NOTE_MODEL_KEYS = [
  'integrativo',
  'tcc',
  'act',
  'dbt',
  'sistemica-familiar',
  'psicodinamica',
  'humanista',
  'breve-soluciones',
  'narrativa',
  'emdr',
  'esquemas',
] as const;

export type NoteModelKey = (typeof NOTE_MODEL_KEYS)[number];

export type GuideElementKind = 'texto' | 'escala' | 'opciones';

export interface GuideElement {
  /** Id local dentro del modelo (p. ej. `situacion`). */
  id: string;
  label: string;
  /** Etiqueta breve para el nodo del diagrama (por defecto, `label`). */
  short?: string;
  /** Pregunta guía que orienta qué escribir. */
  question: string;
  /** Ayuda clínica adicional, opcional. */
  hint?: string;
  /** Frases de inserción rápida para este elemento. */
  chips?: string[];
  /** `texto` (por defecto), `escala` numérica u `opciones` de selección múltiple. */
  kind?: GuideElementKind;
  scale?: { min: number; max: number; minLabel: string; maxLabel: string };
  options?: string[];
}

export interface NoteGuide {
  key: NoteModelKey;
  /** Nombre completo del modelo. */
  name: string;
  /** Nombre corto para chips y encabezados. */
  shortName: string;
  /** Una línea: qué mira este modelo en la sesión. */
  tagline: string;
  /** Nombre de la ayuda visual (título accesible del diagrama). */
  visualTitle: string;
  elements: GuideElement[];
  /** Intervenciones frecuentes del modelo (alimentan «Técnicas aplicadas»). */
  interventions: string[];
}

export const NOTE_GUIDES: Record<NoteModelKey, NoteGuide> = {
  integrativo: {
    key: 'integrativo',
    name: 'Integrativo / libre',
    shortName: 'Integrativo',
    tagline: 'Sin modelo fijo: el arco de la sesión como guía ligera.',
    visualTitle: 'Arco de la sesión',
    elements: [
      {
        id: 'llegada',
        label: 'Cómo llega',
        short: 'Llegada',
        question: '¿Cómo llega hoy? Estado de ánimo y hechos relevantes desde la última sesión.',
        chips: [
          'Estable',
          'Mejoría respecto a la sesión previa',
          'Malestar elevado',
          'Evento relevante en la semana',
          'Cumplió la tarea',
          'No realizó la tarea',
        ],
      },
      {
        id: 'foco',
        label: 'Foco de hoy',
        short: 'Foco',
        question: '¿Qué tema o demanda ocupa la sesión?',
        chips: ['Síntoma principal', 'Relaciones', 'Trabajo / estudio', 'Duelo', 'Toma de decisiones', 'Autocuidado'],
      },
      {
        id: 'trabajo',
        label: 'Trabajo realizado',
        short: 'Trabajo',
        question: '¿Qué se exploró o se intervino? ¿Cómo respondió?',
        chips: ['Exploración', 'Validación emocional', 'Psicoeducación', 'Entrenamiento en habilidades', 'Reformulación'],
      },
      {
        id: 'cierre',
        label: 'Cierre y acuerdos',
        short: 'Cierre',
        question: '¿Con qué se va? Aprendizajes y acuerdos de la sesión.',
        chips: ['Síntesis compartida', 'Comprensión nueva del patrón', 'Acuerdo de práctica', 'Queda un tema pendiente'],
      },
      {
        id: 'tarea',
        label: 'Entre sesiones',
        short: 'Entre sesiones',
        question: 'Tarea, práctica o seguimiento hasta la próxima cita.',
        chips: ['Autorregistro', 'Práctica diaria breve', 'Lectura', 'Sin tarea'],
      },
    ],
    interventions: [
      'Psicoeducación',
      'Validación emocional',
      'Entrenamiento en habilidades',
      'Resolución de problemas',
      'Trabajo emocional',
      'Revisión de tareas',
    ],
  },
  tcc: {
    key: 'tcc',
    name: 'Cognitivo-conductual (TCC)',
    shortName: 'TCC',
    tagline: 'Situación, pensamiento, emoción y conducta: el ciclo que mantiene el problema.',
    visualTitle: 'Ciclo situación – pensamiento – emoción – conducta',
    elements: [
      {
        id: 'situacion',
        label: 'Situación',
        question: '¿Qué pasó? ¿Dónde, cuándo y con quién?',
        chips: ['En casa', 'En el trabajo / estudio', 'Con la pareja', 'Con la familia', 'A solas', 'Situación social'],
      },
      {
        id: 'pensamiento',
        label: 'Pensamiento',
        question: '¿Qué pasó por su mente en ese momento? (pensamiento automático)',
        hint: 'Anota la frase literal y, si aplica, la distorsión cognitiva.',
        chips: [
          'Catastrofización',
          'Todo o nada',
          'Lectura de mente',
          'Sobregeneralización',
          'Filtro negativo',
          '«Debería…»',
          'Personalización',
          'Razonamiento emocional',
        ],
      },
      {
        id: 'emocion',
        label: 'Emoción',
        question: '¿Qué sintió? ¿Y en el cuerpo?',
        chips: ['Ansiedad', 'Tristeza', 'Ira', 'Culpa', 'Vergüenza', 'Miedo', 'Frustración'],
      },
      {
        id: 'intensidad',
        label: 'Intensidad de la emoción',
        short: 'Intensidad',
        question: '¿Con qué intensidad la sintió? (0 nada – 10 máxima)',
        kind: 'escala',
        scale: { min: 0, max: 10, minLabel: 'Nada', maxLabel: 'Máxima' },
      },
      {
        id: 'conducta',
        label: 'Conducta',
        question: '¿Qué hizo o dejó de hacer? ¿Qué consecuencias tuvo?',
        chips: ['Evitación', 'Escape', 'Búsqueda de reaseguro', 'Rumiación', 'Aislamiento', 'Afrontamiento activo'],
      },
      {
        id: 'alternativa',
        label: 'Respuesta alternativa',
        short: 'Alternativa',
        question: '¿Qué evidencia hay a favor y en contra? ¿Qué pensamiento más equilibrado surge?',
        chips: [
          'Evidencia a favor / en contra',
          '¿Qué le diría a un amigo?',
          'Descatastrofizar',
          'Experimento conductual',
          'Pensamiento equilibrado',
        ],
      },
      {
        id: 'tarea',
        label: 'Tarea',
        question: 'Práctica acordada entre sesiones.',
        chips: [
          'Registro de pensamientos',
          'Exposición gradual',
          'Programar actividades',
          'Experimento conductual',
          'Relajación / respiración',
        ],
      },
    ],
    interventions: [
      'Reestructuración cognitiva',
      'Exposición',
      'Activación conductual',
      'Experimento conductual',
      'Resolución de problemas',
      'Psicoeducación',
      'Entrenamiento en relajación',
      'Revisión de tareas',
    ],
  },
  act: {
    key: 'act',
    name: 'Aceptación y compromiso (ACT)',
    shortName: 'ACT',
    tagline: 'Hexaflex: seis procesos hacia la flexibilidad psicológica.',
    visualTitle: 'Hexaflex de ACT',
    elements: [
      {
        id: 'presente',
        label: 'Contacto con el presente',
        short: 'Presente',
        question: '¿Qué tan presente estuvo? ¿A dónde se va la atención?',
        chips: ['Rumiación sobre el pasado', 'Preocupación por el futuro', 'Ejercicio de anclaje', 'Atención a la respiración'],
      },
      {
        id: 'aceptacion',
        label: 'Aceptación',
        question: '¿Qué experiencias internas intenta evitar o controlar? ¿Hubo apertura?',
        chips: ['Evitación experiencial', 'Lucha con la emoción', 'Disposición a sentir', 'Costo de la evitación'],
      },
      {
        id: 'defusion',
        label: 'Defusión',
        question: '¿Con qué pensamientos está fusionado? ¿Pudo tomar distancia?',
        chips: ['«No puedo»', 'Autocrítica', '«Tengo el pensamiento de que…»', 'Hojas en el río', 'Nombrar la historia'],
      },
      {
        id: 'yo',
        label: 'Yo como contexto',
        short: 'Yo contexto',
        question: '¿Desde qué historia de sí mismo habla? ¿Apareció el yo que observa?',
        chips: ['Yo conceptual rígido', 'Yo observador', 'Metáfora del tablero de ajedrez', 'Toma de perspectiva'],
      },
      {
        id: 'valores',
        label: 'Valores',
        question: '¿Qué es importante para esta persona? ¿Hacia dónde quiere ir?',
        chips: ['Familia', 'Pareja', 'Trabajo / estudio', 'Salud', 'Amistad', 'Crecimiento personal', 'Comunidad'],
      },
      {
        id: 'accion',
        label: 'Acción comprometida',
        short: 'Acción',
        question: '¿Qué paso concreto, guiado por sus valores, se compromete a dar?',
        chips: ['Paso pequeño esta semana', 'Meta concreta', 'Barreras anticipadas', 'Plan ante obstáculos'],
      },
    ],
    interventions: [
      'Desesperanza creativa',
      'Metáfora',
      'Ejercicio de defusión',
      'Mindfulness',
      'Clarificación de valores',
      'Compromiso conductual',
      'Exposición con aceptación',
    ],
  },
  dbt: {
    key: 'dbt',
    name: 'Dialéctico-conductual (DBT)',
    shortName: 'DBT',
    tagline: 'Análisis en cadena: del disparador a la conducta y sus consecuencias.',
    visualTitle: 'Análisis en cadena',
    elements: [
      {
        id: 'vulnerabilidad',
        label: 'Vulnerabilidades',
        short: 'Vulnerabilidad',
        question: '¿Qué lo hacía más vulnerable ese día? Sueño, alimentación, enfermedad, estrés.',
        chips: ['Poco sueño', 'Sin comer', 'Consumo', 'Enfermedad / dolor', 'Estrés acumulado', 'Conflicto previo'],
      },
      {
        id: 'desencadenante',
        label: 'Evento desencadenante',
        short: 'Disparador',
        question: '¿Qué ocurrió justo antes? El evento que inicia la cadena.',
        chips: ['Discusión', 'Crítica o rechazo percibido', 'Soledad', 'Recuerdo', 'Demanda excesiva'],
      },
      {
        id: 'eslabones',
        label: 'Eslabones',
        question: 'Paso a paso: pensamientos, emociones, sensaciones e impulsos entre el evento y la conducta.',
        chips: ['Pensamiento:', 'Emoción:', 'Sensación corporal:', 'Impulso:', 'Acción:'],
      },
      {
        id: 'conducta',
        label: 'Conducta problema',
        short: 'Conducta',
        question: '¿Qué hizo exactamente? Descríbelo de forma observable.',
        chips: [
          'Autolesión',
          'Ideación suicida',
          'Consumo',
          'Atracón / purga',
          'Explosión de ira',
          'Evitación',
          'Conducta que interfiere con la terapia',
        ],
      },
      {
        id: 'consecuencias',
        label: 'Consecuencias',
        question: '¿Qué pasó después, a corto y a largo plazo? ¿Qué refuerza la conducta?',
        chips: ['Alivio inmediato', 'Culpa / vergüenza', 'Daño en la relación', 'Atención de otros', 'Consecuencia física'],
      },
      {
        id: 'soluciones',
        label: 'Soluciones y habilidades',
        short: 'Habilidades',
        question: '¿En qué eslabón pudo actuar distinto? ¿Qué habilidad usará la próxima vez?',
        chips: [
          'STOP',
          'TIPP',
          'Acción opuesta',
          'Mente sabia',
          'DEAR MAN',
          'Autocalmarse con los sentidos',
          'Verificar los hechos',
          'Aceptación radical',
        ],
      },
      {
        id: 'reparacion',
        label: 'Reparación y prevención',
        short: 'Reparar',
        question: '¿Qué hay que reparar? ¿Cómo reducir la vulnerabilidad en adelante?',
        chips: ['Reparar la relación', 'Plan PLEASE', 'Plan de crisis', 'Compromiso'],
      },
    ],
    interventions: [
      'Análisis en cadena',
      'Validación',
      'Entrenamiento en habilidades',
      'Mindfulness',
      'Tolerancia al malestar',
      'Regulación emocional',
      'Efectividad interpersonal',
      'Revisión de la tarjeta diaria',
    ],
  },
  'sistemica-familiar': {
    key: 'sistemica-familiar',
    name: 'Sistémica / familiar',
    shortName: 'Sistémica',
    tagline: 'El problema en su red de relaciones: pauta, estructura y recursos.',
    visualTitle: 'Pauta circular del sistema',
    elements: [
      {
        id: 'asistentes',
        label: 'Quiénes asistieron',
        short: 'Asistentes',
        question: '¿Quién vino y quién faltó? ¿Cómo se ubicaron y hablaron entre sí?',
        chips: ['Consultante solo', 'Pareja', 'Madre', 'Padre', 'Hijos', 'Familia completa'],
      },
      {
        id: 'pauta',
        label: 'Pauta de interacción',
        short: 'Pauta',
        question: '¿Qué secuencia se repite? Cuando A hace…, B responde…, y entonces A…',
        hint: 'Describe el circuito, no al culpable.',
        chips: [
          'Persecución – retirada',
          'Escalada simétrica',
          'Complementariedad rígida',
          'Triangulación',
          'Sobreprotección – dependencia',
        ],
      },
      {
        id: 'estructura',
        label: 'Estructura',
        question: 'Límites, alianzas, coaliciones y jerarquías que observas.',
        chips: ['Límites difusos', 'Límites rígidos', 'Coalición intergeneracional', 'Hijo parentalizado', 'Jerarquía invertida'],
      },
      {
        id: 'ciclo',
        label: 'Ciclo vital',
        question: '¿En qué etapa está la familia? ¿Qué transición enfrenta?',
        chips: ['Formación de pareja', 'Hijos pequeños', 'Adolescencia', 'Nido vacío', 'Separación', 'Duelo', 'Migración'],
      },
      {
        id: 'recursos',
        label: 'Recursos y excepciones',
        short: 'Recursos',
        question: '¿Qué funciona en este sistema? ¿Cuándo la pauta no aparece?',
        chips: ['Red de apoyo', 'Momentos sin el problema', 'Capacidad de diálogo', 'Humor', 'Valores compartidos'],
      },
      {
        id: 'intervencion',
        label: 'Intervención',
        question: 'Reencuadre, preguntas circulares, prescripción o tarea para el sistema.',
        chips: ['Pregunta circular', 'Reencuadre', 'Connotación positiva', 'Prescripción', 'Escultura familiar', 'Tarea para casa'],
      },
    ],
    interventions: [
      'Preguntas circulares',
      'Reencuadre',
      'Connotación positiva',
      'Genograma',
      'Prescripción de tareas',
      'Escultura',
      'Trabajo con límites',
    ],
  },
  psicodinamica: {
    key: 'psicodinamica',
    name: 'Psicodinámica',
    shortName: 'Psicodinámica',
    tagline: 'Triángulos del conflicto y de la persona: defensa, ansiedad y afecto en los vínculos.',
    visualTitle: 'Triángulos del conflicto y de la persona',
    elements: [
      {
        id: 'material',
        label: 'Material de la sesión',
        short: 'Material',
        question: 'Temas, asociaciones, sueños y silencios. ¿Cómo empieza y cómo termina?',
        chips: ['Asociación libre', 'Sueño', 'Silencio', 'Recuerdo infantil', 'Acto fallido', 'Tema recurrente'],
      },
      {
        id: 'defensa',
        label: 'Defensa',
        question: '¿Cómo se protege del afecto? ¿Qué hace al acercarse a algo doloroso?',
        chips: [
          'Intelectualización',
          'Racionalización',
          'Negación',
          'Proyección',
          'Desplazamiento',
          'Aislamiento del afecto',
          'Formación reactiva',
          'Humor',
        ],
      },
      {
        id: 'ansiedad',
        label: 'Ansiedad',
        question: '¿Qué señal de angustia aparece? ¿Qué teme que ocurra?',
        chips: ['Tensión corporal', 'Angustia de separación', 'Temor al rechazo', 'Culpa', 'Vergüenza'],
      },
      {
        id: 'afecto',
        label: 'Afecto o impulso',
        short: 'Afecto',
        question: '¿Qué sentimiento o deseo queda debajo de la defensa?',
        chips: ['Rabia', 'Tristeza', 'Anhelo de cercanía', 'Deseo', 'Duelo no elaborado'],
      },
      {
        id: 'actuales',
        label: 'Vínculos actuales',
        short: 'Actuales',
        question: '¿Con quién se repite el patrón hoy?',
        chips: ['Pareja', 'Jefe / autoridad', 'Amistades', 'Hijos'],
      },
      {
        id: 'transferencia',
        label: 'Transferencia',
        short: 'Terapeuta',
        question: '¿Cómo aparece el patrón en la relación contigo?',
        hint: 'Incluye tu contratransferencia: qué te hizo sentir.',
        chips: ['Idealización', 'Desconfianza', 'Complacencia', 'Llegadas tarde / ausencias', 'Contratransferencia:'],
      },
      {
        id: 'pasado',
        label: 'Vínculos del pasado',
        short: 'Pasado',
        question: '¿Con qué figuras tempranas se enlaza el patrón?',
        chips: ['Madre', 'Padre', 'Hermanos', 'Pérdida temprana', 'Cuidador'],
      },
      {
        id: 'intervencion',
        label: 'Intervención',
        question: 'Clarificación, confrontación o interpretación. ¿Cómo la recibió?',
        chips: ['Clarificación', 'Confrontación', 'Interpretación', 'Señalamiento', 'Elaboración'],
      },
    ],
    interventions: [
      'Clarificación',
      'Confrontación',
      'Interpretación',
      'Análisis de la transferencia',
      'Trabajo con sueños',
      'Elaboración',
    ],
  },
  humanista: {
    key: 'humanista',
    name: 'Humanista / centrada en la persona',
    shortName: 'Humanista',
    tagline: 'La experiencia de la persona y la calidad de la relación.',
    visualTitle: 'Experiencia, autoconcepto y condiciones de la relación',
    elements: [
      {
        id: 'experiencia',
        label: 'Experiencia',
        question: '¿Qué vive ahora mismo, en sus propias palabras?',
        chips: ['Sentimiento presente', 'Sensación corporal', 'Significado personal', 'Aquí y ahora'],
      },
      {
        id: 'autoconcepto',
        label: 'Autoconcepto',
        question: '¿Cómo se describe? ¿Qué condiciones de valía aparecen?',
        chips: ['«Debo ser…»', 'Yo ideal', 'Condiciones de valía', 'Autoexigencia'],
      },
      {
        id: 'incongruencia',
        label: 'Congruencia',
        question: '¿Dónde chocan lo que siente y lo que cree que debería ser? ¿Dónde se encuentran?',
        chips: ['Experiencia negada', 'Experiencia distorsionada', 'Mayor apertura', 'Integración'],
      },
      {
        id: 'relacion',
        label: 'Relación terapéutica',
        short: 'Relación',
        question: '¿Cómo estuviste presente? Empatía, aceptación incondicional y congruencia.',
        chips: [
          'Reflejo de sentimientos',
          'Aceptación incondicional',
          'Congruencia del terapeuta',
          'Silencio acompañado',
          'Ruptura y reparación',
        ],
      },
      {
        id: 'recursos',
        label: 'Tendencia actualizante',
        short: 'Crecimiento',
        question: '¿Qué recursos, elecciones o movimientos de crecimiento aparecen?',
        chips: ['Mayor autoaceptación', 'Elección propia', 'Confianza en su experiencia', 'Nuevo significado'],
      },
    ],
    interventions: [
      'Escucha empática',
      'Reflejo de sentimientos',
      'Focusing',
      'Silla vacía',
      'Trabajo en el aquí y ahora',
      'Clarificación de significados',
    ],
  },
  'breve-soluciones': {
    key: 'breve-soluciones',
    name: 'Breve centrada en soluciones',
    shortName: 'Soluciones',
    tagline: 'Hacia dónde quiere ir, qué ya funciona y cuál es el siguiente paso.',
    visualTitle: 'Escala de avance y pregunta del milagro',
    elements: [
      {
        id: 'objetivo',
        label: 'Mejor esperanza',
        short: 'Objetivo',
        question: '¿Qué tendría que pasar aquí para que valiera la pena haber venido?',
        chips: ['Objetivo en positivo', 'Concreto y observable', 'Pequeño y alcanzable'],
      },
      {
        id: 'milagro',
        label: 'Pregunta del milagro',
        short: 'Milagro',
        question:
          'Si esta noche ocurriera un milagro y el problema se resolviera, ¿qué notaría mañana? ¿Quién más lo notaría?',
        chips: ['Primer cambio que notaría', '¿Quién lo notaría?', '¿Qué haría distinto?'],
      },
      {
        id: 'excepciones',
        label: 'Excepciones',
        question: '¿Cuándo el problema no aparece o es menor? ¿Qué hace distinto entonces?',
        chips: ['Momento reciente sin el problema', '¿Cómo lo logró?', 'Recurso propio', 'Apoyo de otros'],
      },
      {
        id: 'escala',
        label: 'Escala de avance',
        short: 'Hoy',
        question: 'De 0 a 10, donde 10 es el día después del milagro, ¿dónde está hoy?',
        kind: 'escala',
        scale: { min: 0, max: 10, minLabel: 'Peor momento', maxLabel: 'Milagro' },
      },
      {
        id: 'sosten',
        label: 'Qué lo sostiene ahí',
        short: '¿Por qué no menos?',
        question: '¿Qué hace que esté en ese número y no más abajo?',
        chips: ['Recursos personales', 'Lo que ya hace', 'Apoyos'],
      },
      {
        id: 'paso',
        label: 'Un punto más',
        question: '¿Cómo se vería subir un punto? ¿Cuál sería la primera señal?',
        chips: ['Primera señal', 'Paso mínimo', '¿Quién lo notaría?'],
      },
      {
        id: 'elogios',
        label: 'Elogios y tarea',
        short: 'Tarea',
        question: 'Reconocimientos y tarea: hacer más de lo que funciona u observar.',
        chips: ['Hacer más de lo que funciona', 'Tarea de observación', 'Tarea de predicción', 'Elogio directo'],
      },
    ],
    interventions: [
      'Pregunta del milagro',
      'Preguntas de escala',
      'Búsqueda de excepciones',
      'Elogios',
      'Preguntas de afrontamiento',
      'Tarea de fórmula',
    ],
  },
  narrativa: {
    key: 'narrativa',
    name: 'Narrativa',
    shortName: 'Narrativa',
    tagline: 'Externalizar el problema y engrosar la historia preferida.',
    visualTitle: 'De la historia dominante a la historia preferida',
    elements: [
      {
        id: 'dominante',
        label: 'Historia dominante',
        short: 'Historia saturada',
        question: '¿Qué relato sobre sí mismo trae el problema?',
        chips: ['«Soy un fracaso»', 'Etiqueta diagnóstica', 'Relato de otros', 'Conclusión de identidad'],
      },
      {
        id: 'externalizacion',
        label: 'Externalización',
        short: 'Nombre del problema',
        question: '¿Cómo llama al problema? Háblalo como algo separado de la persona.',
        chips: ['Nombre del problema:', '«La Tristeza»', '«El Miedo»', '«La Exigencia»'],
      },
      {
        id: 'efectos',
        label: 'Influencia del problema',
        short: 'Efectos',
        question: '¿Cómo afecta el problema su vida, sus relaciones y su visión de sí?',
        chips: ['En la familia', 'En el trabajo', 'En la imagen de sí', 'Tácticas del problema'],
      },
      {
        id: 'resistencia',
        label: 'Influencia de la persona',
        short: 'Resistencia',
        question: '¿Cuándo ha logrado limitar o resistir al problema?',
        chips: ['Momentos de resistencia', 'Habilidades usadas', 'Intenciones y valores'],
      },
      {
        id: 'extraordinarios',
        label: 'Acontecimientos extraordinarios',
        short: 'Excepciones',
        question: 'Momentos que contradicen la historia dominante. ¿Qué dicen de la persona?',
        chips: ['Hecho reciente', 'Hecho del pasado', 'Significado que le da'],
      },
      {
        id: 'preferida',
        label: 'Historia preferida',
        question: '¿Qué relato alternativo emerge? ¿Con qué valores y sueños conecta?',
        chips: ['Valores', 'Compromisos', 'Identidad preferida', 'Nombre de la nueva historia:'],
      },
      {
        id: 'testigos',
        label: 'Testigos y documentos',
        short: 'Testigos',
        question: '¿Quién puede atestiguar este cambio? Cartas, certificados, re-membranza.',
        chips: ['Carta terapéutica', 'Testigo externo', 'Re-membranza', 'Certificado'],
      },
    ],
    interventions: [
      'Conversación externalizante',
      'Mapa de influencia',
      'Re-autoría',
      'Carta terapéutica',
      'Testigos externos',
      'Re-membranza',
      'Deconstrucción',
    ],
  },
  emdr: {
    key: 'emdr',
    name: 'EMDR / trauma',
    shortName: 'EMDR',
    tagline: 'Las ocho fases del reprocesamiento, con SUD y VoC a la vista.',
    visualTitle: 'Fases de EMDR con escalas SUD y VoC',
    elements: [
      {
        id: 'fases',
        label: 'Fases trabajadas',
        short: 'Fases',
        question: 'Marca las fases del protocolo que se trabajaron hoy.',
        kind: 'opciones',
        options: [
          '1 · Historia y plan',
          '2 · Preparación',
          '3 · Evaluación',
          '4 · Desensibilización',
          '5 · Instalación',
          '6 · Exploración corporal',
          '7 · Cierre',
          '8 · Reevaluación',
        ],
      },
      {
        id: 'diana',
        label: 'Diana',
        question: 'Recuerdo o imagen diana: ¿cuál es la peor parte?',
        chips: ['Recuerdo base', 'Disparador actual', 'Plantilla de futuro', 'Imagen más perturbadora'],
      },
      {
        id: 'cn',
        label: 'Cognición negativa',
        short: 'CN',
        question: '¿Qué creencia negativa sobre sí mismo acompaña la imagen?',
        chips: ['«Estoy en peligro»', '«Es mi culpa»', '«No valgo»', '«No tengo el control»', '«Soy débil»'],
      },
      {
        id: 'cp',
        label: 'Cognición positiva',
        short: 'CP',
        question: '¿Qué le gustaría creer de sí mismo ahora?',
        chips: ['«Ahora estoy a salvo»', '«Hice lo que pude»', '«Soy valioso»', '«Tengo opciones»', '«Soy fuerte»'],
      },
      {
        id: 'voc',
        label: 'VoC',
        question: '¿Qué tan verdadera siente la cognición positiva? (1 falsa – 7 verdadera)',
        kind: 'escala',
        scale: { min: 1, max: 7, minLabel: 'Falsa', maxLabel: 'Verdadera' },
      },
      {
        id: 'emocion',
        label: 'Emoción y cuerpo',
        short: 'Emoción / cuerpo',
        question: '¿Qué emoción surge y dónde la siente en el cuerpo?',
        chips: ['Miedo', 'Tristeza', 'Rabia', 'Vergüenza', 'Pecho', 'Estómago', 'Garganta'],
      },
      {
        id: 'sud-inicial',
        label: 'SUD inicial',
        question: 'Perturbación al iniciar (0 ninguna – 10 máxima).',
        kind: 'escala',
        scale: { min: 0, max: 10, minLabel: 'Ninguna', maxLabel: 'Máxima' },
      },
      {
        id: 'sud-final',
        label: 'SUD final',
        question: 'Perturbación al terminar la sesión (0 ninguna – 10 máxima).',
        kind: 'escala',
        scale: { min: 0, max: 10, minLabel: 'Ninguna', maxLabel: 'Máxima' },
      },
      {
        id: 'procesamiento',
        label: 'Reprocesamiento',
        question: 'Canales asociativos, cambios observados, bloqueos y entretejidos.',
        chips: ['Canal asociativo', 'Bloqueo', 'Entretejido cognitivo', 'Abreacción', 'Cambio de perspectiva'],
      },
      {
        id: 'cierre',
        label: 'Cierre y estabilización',
        short: 'Cierre',
        question: '¿Sesión completa o incompleta? Recursos usados para cerrar.',
        chips: ['Sesión completa', 'Sesión incompleta', 'Lugar seguro', 'Contenedor', 'Registro entre sesiones'],
      },
    ],
    interventions: [
      'Estimulación bilateral',
      'Lugar seguro / tranquilo',
      'Instalación de recursos',
      'Contenedor',
      'Entretejido cognitivo',
      'Exploración corporal',
      'Psicoeducación sobre trauma',
      'Estabilización',
    ],
  },
  esquemas: {
    key: 'esquemas',
    name: 'Terapia de esquemas',
    shortName: 'Esquemas',
    tagline: 'Qué esquema se activó y qué modo tomó el mando.',
    visualTitle: 'Mapa de modos',
    elements: [
      {
        id: 'disparador',
        label: 'Situación disparadora',
        short: 'Disparador',
        question: '¿Qué situación activó el esquema?',
        chips: ['Crítica', 'Distancia de la pareja', 'Error propio', 'Límite de otro', 'Soledad'],
      },
      {
        id: 'esquema',
        label: 'Esquemas activados',
        short: 'Esquemas',
        question: '¿Qué esquema temprano se activó?',
        chips: [
          'Abandono',
          'Desconfianza / abuso',
          'Privación emocional',
          'Defectuosidad / vergüenza',
          'Fracaso',
          'Dependencia',
          'Subyugación',
          'Autosacrificio',
          'Estándares inflexibles',
          'Grandiosidad',
        ],
      },
      {
        id: 'nino',
        label: 'Modos niño',
        short: 'Niño',
        question: '¿Qué siente y qué necesita el niño vulnerable o enfadado?',
        chips: [
          'Niño vulnerable',
          'Niño enfadado',
          'Niño impulsivo',
          'Necesidad: seguridad',
          'Necesidad: validación',
          'Necesidad: límites',
        ],
      },
      {
        id: 'critico',
        label: 'Modos críticos',
        short: 'Crítico',
        question: '¿Qué dice la voz punitiva o exigente? ¿De quién es esa voz?',
        chips: ['Padre punitivo', 'Padre exigente', '«Eres un inútil»', '«No es suficiente»'],
      },
      {
        id: 'afrontamiento',
        label: 'Modos de afrontamiento',
        short: 'Afrontamiento',
        question: '¿Cómo se protege? Rendición, evitación o sobrecompensación.',
        chips: ['Protector desapegado', 'Rendido complaciente', 'Sobrecompensador', 'Autotranquilizador'],
      },
      {
        id: 'adulto',
        label: 'Adulto sano',
        question: '¿Qué hizo o puede hacer el adulto sano? Cuidar al niño, limitar al crítico.',
        chips: ['Cuida al niño vulnerable', 'Pone límite al crítico', 'Negocia con el protector', 'Conducta sana nueva'],
      },
      {
        id: 'tarea',
        label: 'Trabajo y tarea',
        short: 'Tarea',
        question: 'Técnica vivencial usada y práctica entre sesiones.',
        chips: [
          'Imaginería con rescripción',
          'Trabajo con sillas',
          'Reparentalización limitada',
          'Confrontación empática',
          'Tarjeta de afrontamiento',
          'Diario de modos',
        ],
      },
    ],
    interventions: [
      'Reparentalización limitada',
      'Imaginería con rescripción',
      'Trabajo con sillas',
      'Confrontación empática',
      'Psicoeducación de esquemas',
      'Tarjetas de afrontamiento',
      'Ruptura de patrones conductuales',
    ],
  },
};

export const DEFAULT_NOTE_MODEL: NoteModelKey = 'integrativo';

/** Guías en el orden del selector. */
export function noteGuides(): NoteGuide[] {
  return NOTE_MODEL_KEYS.map((key) => NOTE_GUIDES[key]);
}

export function isNoteModelKey(value: unknown): value is NoteModelKey {
  return typeof value === 'string' && (NOTE_MODEL_KEYS as readonly string[]).includes(value);
}

/** Id de la sección que el modelo aporta a la nota (`modelo:tcc`). */
export function noteGuideSectionId(model: NoteModelKey): string {
  return `modelo:${model}`;
}

/** Clave de respuesta de un elemento de la guía (`modelo:tcc::situacion`). */
export function noteGuideFieldId(model: NoteModelKey, elementId: string): string {
  return `${noteGuideSectionId(model)}::${elementId}`;
}

/**
 * Modelo de nota que corresponde a la plantilla-modelo con la que se inició la
 * historia clínica del paciente (para HEREDAR el enfoque al tomar notas). Las
 * plantillas sin guía propia caen en `integrativo`.
 */
const NOTE_MODEL_BY_HISTORY_TEMPLATE: Record<string, NoteModelKey> = {
  'builtin-tcc': 'tcc',
  'builtin-trec': 'tcc',
  'builtin-activacion-conductual': 'tcc',
  'builtin-act': 'act',
  'builtin-dbt': 'dbt',
  'builtin-psicodinamica': 'psicodinamica',
  'builtin-humanista': 'humanista',
  'builtin-gestalt': 'humanista',
  'builtin-familiar': 'sistemica-familiar',
  'builtin-pareja': 'sistemica-familiar',
  'builtin-breve-soluciones': 'breve-soluciones',
};

export function noteModelForHistoryTemplate(templateId: string | null | undefined): NoteModelKey | null {
  if (!templateId) return null;
  return NOTE_MODEL_BY_HISTORY_TEMPLATE[templateId] ?? null;
}
