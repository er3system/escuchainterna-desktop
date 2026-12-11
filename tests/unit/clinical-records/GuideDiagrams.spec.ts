import { describe, expect, it } from 'vitest';
import { NOTE_GUIDES, NOTE_MODEL_KEYS } from '@/contexts/clinical-records/domain/noteGuides';
import { GUIDE_DIAGRAMS } from '@/components/clinical/note-guide/guideDiagrams';
import { appendChip, wrapDiagramLabel } from '@/components/clinical/note-guide/guideText';

describe('ayuda visual de cada modelo terapéutico', () => {
  it('hay un diagrama para cada modelo del catálogo', () => {
    expect(Object.keys(GUIDE_DIAGRAMS).sort()).toEqual([...NOTE_MODEL_KEYS].sort());
  });

  for (const model of NOTE_MODEL_KEYS) {
    const spec = GUIDE_DIAGRAMS[model];
    const guide = NOTE_GUIDES[model];
    const elements = new Map(guide.elements.map((element) => [element.id, element]));

    describe(`diagrama de ${guide.shortName}`, () => {
      it('cada nodo, escala y fila de pasos abre un elemento que existe en la guía', () => {
        const ids = [
          ...spec.nodes.map((node) => node.id),
          ...(spec.scales ?? []).map((scale) => scale.id),
          ...(spec.steps ?? []).map((steps) => steps.id),
        ];
        for (const id of ids) expect(elements.has(id), `${model}: ${id}`).toBe(true);
        expect(new Set(ids).size).toBe(ids.length);
      });

      it('todos los elementos de la guía se alcanzan desde el dibujo', () => {
        const drawn = new Set([
          ...spec.nodes.map((node) => node.id),
          ...(spec.scales ?? []).map((scale) => scale.id),
          ...(spec.steps ?? []).map((steps) => steps.id),
        ]);
        for (const element of guide.elements) expect(drawn.has(element.id), `${model}: ${element.id}`).toBe(true);
      });

      it('las reglas son de elementos «escala» y los pasos de elementos «opciones»', () => {
        for (const scale of spec.scales ?? []) {
          const element = elements.get(scale.id);
          expect(element?.kind).toBe('escala');
          expect(element?.scale).toBeDefined();
        }
        for (const steps of spec.steps ?? []) {
          const element = elements.get(steps.id);
          expect(element?.kind).toBe('opciones');
          expect(element?.options?.length ?? 0).toBeGreaterThan(1);
        }
      });

      it('las flechas unen nodos que existen', () => {
        const nodeIds = new Set(spec.nodes.map((node) => node.id));
        for (const edge of spec.edges) {
          expect(nodeIds.has(edge.from), `${model}: ${edge.from}`).toBe(true);
          expect(nodeIds.has(edge.to), `${model}: ${edge.to}`).toBe(true);
          expect(edge.from).not.toBe(edge.to);
        }
      });

      it('nada se sale del lienzo', () => {
        for (const node of spec.nodes) {
          const halfHeight = node.shape === 'circle' ? node.w / 2 : node.h / 2;
          expect(node.x - node.w / 2, `${model}: ${node.id}`).toBeGreaterThanOrEqual(0);
          expect(node.x + node.w / 2, `${model}: ${node.id}`).toBeLessThanOrEqual(spec.width);
          expect(node.y - halfHeight, `${model}: ${node.id}`).toBeGreaterThanOrEqual(0);
          expect(node.y + halfHeight, `${model}: ${node.id}`).toBeLessThanOrEqual(spec.height);
        }
        for (const row of [...(spec.scales ?? []), ...(spec.steps ?? [])]) {
          expect(row.x).toBeGreaterThanOrEqual(0);
          expect(row.x + row.w).toBeLessThanOrEqual(spec.width);
          expect(row.y).toBeGreaterThan(0);
          expect(row.y).toBeLessThan(spec.height);
        }
        for (const caption of spec.captions ?? []) {
          expect(caption.x).toBeGreaterThanOrEqual(0);
          expect(caption.x).toBeLessThanOrEqual(spec.width);
          expect(caption.y).toBeGreaterThan(0);
          expect(caption.y).toBeLessThanOrEqual(spec.height);
        }
      });

      it('los nodos opacos no se pisan entre sí', () => {
        // Los translúcidos (círculos del modelo humanista) se solapan a propósito.
        const solid = spec.nodes.filter((node) => !node.translucent);
        for (let i = 0; i < solid.length; i += 1) {
          for (let j = i + 1; j < solid.length; j += 1) {
            const a = solid[i];
            const b = solid[j];
            const aHalf = a.shape === 'circle' ? a.w / 2 : a.h / 2;
            const bHalf = b.shape === 'circle' ? b.w / 2 : b.h / 2;
            const apartX = Math.abs(a.x - b.x) >= (a.w + b.w) / 2;
            const apartY = Math.abs(a.y - b.y) >= aHalf + bHalf;
            expect(apartX || apartY, `${model}: ${a.id} / ${b.id}`).toBe(true);
          }
        }
      });
    });
  }
});

describe('texto de la guía', () => {
  it('una frase rápida entra sola si el campo está vacío', () => {
    expect(appendChip('', 'En casa')).toBe('En casa');
    expect(appendChip('   ', 'En casa')).toBe('En casa');
  });

  it('se añade tras coma, o tras espacio si el texto ya cierra con puntuación', () => {
    expect(appendChip('Discusión con su madre', 'En casa')).toBe('Discusión con su madre, En casa');
    expect(appendChip('Discusión con su madre.', 'En casa')).toBe('Discusión con su madre. En casa');
    expect(appendChip('Lugar:', 'En casa')).toBe('Lugar: En casa');
  });

  it('no repite una frase que ya está', () => {
    expect(appendChip('En casa, a solas', 'en casa')).toBe('En casa, a solas');
    expect(appendChip('A solas. En casa', 'En casa')).toBe('A solas. En casa');
  });

  it('las etiquetas cortas quedan en una línea y las largas en dos como máximo', () => {
    expect(wrapDiagramLabel('Situación', 124)).toEqual(['Situación']);
    const wrapped = wrapDiagramLabel('Acontecimientos extraordinarios', 156);
    expect(wrapped).toEqual(['Acontecimientos', 'extraordinarios']);
    const long = wrapDiagramLabel('Una etiqueta que no cabría ni en tres líneas seguidas', 90);
    expect(long).toHaveLength(2);
    expect(long.join(' ')).toBe('Una etiqueta que no cabría ni en tres líneas seguidas');
  });

  it('las etiquetas de los diagramas caben en su nodo', () => {
    for (const model of NOTE_MODEL_KEYS) {
      const elements = new Map(NOTE_GUIDES[model].elements.map((element) => [element.id, element]));
      for (const node of GUIDE_DIAGRAMS[model].nodes) {
        const element = elements.get(node.id);
        const label = node.label ?? element?.short ?? element?.label ?? '';
        const lines = wrapDiagramLabel(label, node.shape === 'circle' && !node.translucent ? node.w + 8 : node.w);
        expect(lines.length, `${model}: ${node.id}`).toBeLessThanOrEqual(2);
      }
    }
  });
});
