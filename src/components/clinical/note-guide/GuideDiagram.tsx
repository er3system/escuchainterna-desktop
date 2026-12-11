'use client';

import type { KeyboardEvent } from 'react';
import {
  NOTE_GUIDES,
  noteGuideFieldId,
  type GuideElement,
  type NoteModelKey,
} from '@/contexts/clinical-records/domain/noteGuides';
import { isAnswered, type AnswerValue, type Answers } from '@/components/clinical/FieldControl';
import {
  GUIDE_DIAGRAMS,
  type DiagramEdge,
  type DiagramNode,
  type DiagramScale,
  type DiagramSteps,
} from './guideDiagrams';
import { wrapDiagramLabel } from './guideText';

/**
 * Ayuda visual INTERACTIVA de un modelo terapéutico: un SVG propio cuyos nodos
 * son botones. Pulsar un nodo abre ese campo de la nota; las escalas (SUD, VoC,
 * avance) y las fases se marcan directamente sobre el dibujo.
 *
 * Colores: solo tokens del tema (`fill-*`/`stroke-*` de Tailwind sobre
 * `--color-*`), así funciona en Día/Noche y con cualquier paleta. El estado
 * "con contenido" no depende solo del color: lleva además una marca de check.
 */

const FONT_SIZE = 11;

interface Point {
  x: number;
  y: number;
}

/** Punto del borde de un nodo en dirección a `toward`. */
function boundaryPoint(node: DiagramNode, toward: Point): Point {
  const dx = toward.x - node.x;
  const dy = toward.y - node.y;
  if (dx === 0 && dy === 0) return { x: node.x, y: node.y };
  if (node.shape === 'circle') {
    const radius = node.w / 2;
    const length = Math.hypot(dx, dy);
    return { x: node.x + (dx / length) * radius, y: node.y + (dy / length) * radius };
  }
  const scale = Math.min(
    dx === 0 ? Number.POSITIVE_INFINITY : node.w / 2 / Math.abs(dx),
    dy === 0 ? Number.POSITIVE_INFINITY : node.h / 2 / Math.abs(dy),
  );
  return { x: node.x + dx * scale, y: node.y + dy * scale };
}

interface EdgeGeometry {
  path: string;
  arrow: string | null;
  labelAt: Point;
}

function edgeGeometry(edge: DiagramEdge, from: DiagramNode, to: DiagramNode): EdgeGeometry {
  const mid = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy) || 1;
  const bend = edge.bend ?? 0;
  // Punto de control desplazado en perpendicular al segmento.
  const control = { x: mid.x - (dy / length) * bend, y: mid.y + (dx / length) * bend };
  const start = boundaryPoint(from, bend === 0 ? to : control);
  const tip = boundaryPoint(to, bend === 0 ? from : control);
  // La línea termina un poco antes del borde para dejar sitio a la punta.
  const tangent = bend === 0 ? { x: tip.x - start.x, y: tip.y - start.y } : { x: tip.x - control.x, y: tip.y - control.y };
  const tangentLength = Math.hypot(tangent.x, tangent.y) || 1;
  const ux = tangent.x / tangentLength;
  const uy = tangent.y / tangentLength;
  const gap = edge.plain ? 0 : 2;
  const end = { x: tip.x - ux * gap, y: tip.y - uy * gap };
  const path =
    bend === 0
      ? `M ${start.x.toFixed(1)} ${start.y.toFixed(1)} L ${end.x.toFixed(1)} ${end.y.toFixed(1)}`
      : `M ${start.x.toFixed(1)} ${start.y.toFixed(1)} Q ${control.x.toFixed(1)} ${control.y.toFixed(1)} ${end.x.toFixed(1)} ${end.y.toFixed(1)}`;
  const size = 6.5;
  const arrow = edge.plain
    ? null
    : [
        `${end.x.toFixed(1)},${end.y.toFixed(1)}`,
        `${(end.x - ux * size - uy * size * 0.55).toFixed(1)},${(end.y - uy * size + ux * size * 0.55).toFixed(1)}`,
        `${(end.x - ux * size + uy * size * 0.55).toFixed(1)},${(end.y - uy * size - ux * size * 0.55).toFixed(1)}`,
      ].join(' ');
  const labelAt =
    bend === 0
      ? { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 }
      : { x: 0.25 * start.x + 0.5 * control.x + 0.25 * end.x, y: 0.25 * start.y + 0.5 * control.y + 0.25 * end.y };
  return { path, arrow, labelAt };
}

function activate(event: KeyboardEvent, action: () => void): void {
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    action();
  }
}

function FilledMark({ x, y }: Point) {
  return (
    <g aria-hidden="true">
      <circle cx={x} cy={y} r={6.5} className="fill-success stroke-surface" strokeWidth={1.5} />
      <path
        d={`M ${x - 3} ${y} l 2.1 2.2 l 3.8 -4.2`}
        fill="none"
        stroke="#fff"
        strokeWidth={1.6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </g>
  );
}

function NodeShape({ node, className, strokeWidth }: { node: DiagramNode; className: string; strokeWidth: number }) {
  if (node.shape === 'circle') {
    return <circle cx={node.x} cy={node.y} r={node.w / 2} className={className} strokeWidth={strokeWidth} />;
  }
  return (
    <rect
      x={node.x - node.w / 2}
      y={node.y - node.h / 2}
      width={node.w}
      height={node.h}
      rx={node.shape === 'pill' ? node.h / 2 : 9}
      className={className}
      strokeWidth={strokeWidth}
    />
  );
}

export function GuideDiagram({
  model,
  activeId,
  answers,
  onSelect,
  onAnswer,
}: {
  model: NoteModelKey;
  activeId: string | null;
  answers: Answers;
  /** Abre el campo de ese elemento en la nota. */
  onSelect: (elementId: string) => void;
  /** Escribe directamente un valor (escalas y fases marcadas sobre el dibujo). */
  onAnswer: (elementId: string, value: AnswerValue) => void;
}) {
  const guide = NOTE_GUIDES[model];
  const spec = GUIDE_DIAGRAMS[model];
  const elements = new Map<string, GuideElement>(guide.elements.map((element) => [element.id, element]));
  const nodes = new Map<string, DiagramNode>(spec.nodes.map((node) => [node.id, node]));
  const valueOf = (elementId: string): AnswerValue | undefined => answers[noteGuideFieldId(model, elementId)];

  function renderScale(scale: DiagramScale) {
    const element = elements.get(scale.id);
    if (!element?.scale) return null;
    const { min, max } = element.scale;
    const raw = valueOf(scale.id);
    const current = typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : null;
    const count = max - min + 1;
    const radius = count > 8 ? 10 : 11;
    const step = (scale.w - radius * 2) / (count - 1);
    const active = activeId === scale.id;
    const set = (value: number | null) => {
      onAnswer(scale.id, value === null ? '' : String(value));
      onSelect(scale.id);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'ArrowRight' || event.key === 'ArrowUp') {
        event.preventDefault();
        set(current === null ? min : Math.min(max, current + 1));
      } else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') {
        event.preventDefault();
        set(current === null ? min : Math.max(min, current - 1));
      } else if (event.key === 'Home') {
        event.preventDefault();
        set(min);
      } else if (event.key === 'End') {
        event.preventDefault();
        set(max);
      } else if (event.key === 'Backspace' || event.key === 'Delete') {
        event.preventDefault();
        set(null);
      }
    };
    return (
      <g
        key={scale.id}
        role="slider"
        tabIndex={0}
        aria-label={`${element.label}: escala de ${min} a ${max}. Flechas para ajustar, Supr para borrar.`}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={current ?? undefined}
        aria-valuetext={current === null ? 'Sin marcar' : String(current)}
        onKeyDown={onKey}
        onFocus={() => onSelect(scale.id)}
        className="group outline-none"
      >
        <text
          x={scale.x}
          y={scale.y - 16}
          fontSize={FONT_SIZE}
          className={active ? 'fill-ink font-bold' : 'fill-ink font-semibold'}
        >
          {element.label}
        </text>
        <text x={scale.x + scale.w} y={scale.y - 16} fontSize={FONT_SIZE} textAnchor="end" className="fill-ink-soft">
          {current === null ? 'sin marcar' : `${current} de ${max}`}
        </text>
        <line
          x1={scale.x + radius}
          x2={scale.x + scale.w - radius}
          y1={scale.y}
          y2={scale.y}
          strokeWidth={active ? 2.2 : 1.4}
          className="stroke-line group-focus-visible:stroke-primary dark:group-focus-visible:stroke-accent-2"
        />
        {Array.from({ length: count }, (_, index) => {
          const value = min + index;
          const cx = scale.x + radius + step * index;
          const selected = current === value;
          const reached = current !== null && value <= current;
          return (
            <g key={value} onClick={() => set(selected ? null : value)} className="cursor-pointer">
              <circle
                cx={cx}
                cy={scale.y}
                r={radius}
                strokeWidth={selected ? 2.2 : 1.2}
                className={
                  selected
                    ? 'fill-primary stroke-primary dark:stroke-accent-2'
                    : reached
                      ? 'fill-primary-light stroke-primary/40 hover:stroke-primary'
                      : 'fill-bg stroke-line hover:stroke-primary dark:hover:stroke-accent-2'
                }
              />
              <text
                x={cx}
                y={scale.y + 3.8}
                fontSize={10.5}
                textAnchor="middle"
                className={`pointer-events-none select-none ${
                  selected
                    ? 'fill-white font-bold'
                    : reached
                      ? 'fill-primary font-semibold dark:fill-accent-strong'
                      : 'fill-ink-soft'
                }`}
              >
                {value}
              </text>
            </g>
          );
        })}
      </g>
    );
  }

  function renderSteps(steps: DiagramSteps) {
    const element = elements.get(steps.id);
    const options = element?.options ?? [];
    if (!element || options.length === 0) return null;
    const raw = valueOf(steps.id);
    const chosen = Array.isArray(raw) ? raw : [];
    const radius = 13;
    const gap = (steps.w - radius * 2) / Math.max(1, options.length - 1);
    return (
      <g key={steps.id} role="group" aria-label={element.label}>
        <line
          x1={steps.x + radius}
          x2={steps.x + steps.w - radius}
          y1={steps.y}
          y2={steps.y}
          strokeWidth={1.4}
          className="stroke-line"
        />
        {options.map((option, index) => {
          const cx = steps.x + radius + gap * index;
          const checked = chosen.includes(option);
          const toggle = () => {
            onAnswer(steps.id, checked ? chosen.filter((item) => item !== option) : [...chosen, option]);
            onSelect(steps.id);
          };
          return (
            <g
              key={option}
              role="checkbox"
              tabIndex={0}
              aria-checked={checked}
              aria-label={option}
              onClick={toggle}
              onKeyDown={(event) => activate(event, toggle)}
              className="group cursor-pointer outline-none"
            >
              <title>{option}</title>
              <circle
                cx={cx}
                cy={steps.y}
                r={radius}
                strokeWidth={checked ? 2 : 1.2}
                className={`group-hover:stroke-primary group-focus-visible:stroke-primary group-focus-visible:[stroke-width:2.6] dark:group-hover:stroke-accent-2 dark:group-focus-visible:stroke-accent-2 ${
                  checked ? 'fill-primary stroke-primary' : 'fill-bg stroke-line'
                }`}
              />
              <text
                x={cx}
                y={steps.y + 4}
                fontSize={11.5}
                textAnchor="middle"
                className={`pointer-events-none select-none font-bold ${checked ? 'fill-white' : 'fill-ink-soft'}`}
              >
                {index + 1}
              </text>
            </g>
          );
        })}
      </g>
    );
  }

  function renderNode(node: DiagramNode) {
    const element = elements.get(node.id);
    if (!element) return null;
    const raw = valueOf(node.id);
    const filled = isAnswered(raw);
    const active = activeId === node.id;
    const isScale = element.kind === 'escala';
    const label =
      isScale && typeof raw === 'string' && raw.trim() !== '' ? raw : (node.label ?? element.short ?? element.label);
    const lines = wrapDiagramLabel(label, node.shape === 'circle' && !node.translucent ? node.w + 8 : node.w);
    const labelX = node.x + (node.labelDx ?? 0);
    const labelY = node.y + (node.labelDy ?? 0);

    const stroke = active
      ? 'stroke-primary dark:stroke-accent-2'
      : node.emphasis
        ? 'stroke-accent-strong dark:stroke-accent'
        : filled && !node.translucent
          ? 'stroke-primary/40'
          : 'stroke-line';
    const fill = node.translucent ? 'fill-accent' : filled ? 'fill-primary-light' : 'fill-bg';
    // En Noche `primary` es oscuro: sobre el relleno suave se usa el acento claro.
    const textClass = node.translucent || !filled ? 'fill-ink' : 'fill-primary dark:fill-accent-strong';

    return (
      <g
        key={node.id}
        role="button"
        tabIndex={0}
        aria-pressed={active}
        aria-label={`${element.label}${filled ? ' — con contenido' : ' — sin contenido'}. ${element.question}`}
        onClick={() => onSelect(node.id)}
        onKeyDown={(event) => activate(event, () => onSelect(node.id))}
        className="group cursor-pointer outline-none"
      >
        <title>{element.question}</title>
        <NodeShape
          node={node}
          strokeWidth={active ? 2.4 : node.emphasis ? 1.7 : 1.2}
          className={`${fill} ${stroke} transition-colors group-hover:stroke-primary group-focus-visible:stroke-primary group-focus-visible:[stroke-width:2.8] dark:group-hover:stroke-accent-2 dark:group-focus-visible:stroke-accent-2 ${
            node.translucent ? (filled ? '[fill-opacity:0.38]' : '[fill-opacity:0.14]') : ''
          }`}
        />
        {lines.map((line, index) => (
          <text
            key={line}
            x={labelX}
            y={labelY + 3.8 + (index - (lines.length - 1) / 2) * 12.5}
            fontSize={isScale && filled ? 14 : FONT_SIZE}
            textAnchor="middle"
            className={`pointer-events-none select-none ${textClass} ${
              active || filled ? 'font-bold' : 'font-medium'
            }`}
          >
            {line}
          </text>
        ))}
        {filled && !isScale ? (
          node.translucent ? (
            <FilledMark x={labelX} y={labelY - 20} />
          ) : (
            <FilledMark x={node.x + node.w / 2 - 5} y={node.y - node.h / 2 + 3} />
          )
        ) : null}
      </g>
    );
  }

  return (
    <svg
      viewBox={`0 0 ${spec.width} ${spec.height}`}
      role="group"
      aria-label={`${guide.visualTitle}. Pulsa un elemento para escribir en ese campo de la nota.`}
      className="h-auto w-full"
    >
      {spec.edges.map((edge) => {
        const from = nodes.get(edge.from);
        const to = nodes.get(edge.to);
        if (!from || !to) return null;
        const geometry = edgeGeometry(edge, from, to);
        return (
          <g key={`${edge.from}-${edge.to}`} aria-hidden="true">
            <path
              d={geometry.path}
              fill="none"
              strokeWidth={edge.plain ? 1 : 1.5}
              strokeDasharray={edge.dashed ? '4 4' : undefined}
              strokeLinecap="round"
              className={edge.plain ? 'stroke-line' : 'stroke-ink-soft'}
            />
            {geometry.arrow ? <polygon points={geometry.arrow} className="fill-ink-soft" /> : null}
            {edge.label ? (
              <text
                x={geometry.labelAt.x}
                y={geometry.labelAt.y + 3 + (edge.labelDy ?? 0)}
                fontSize={9.5}
                textAnchor="middle"
                strokeWidth={4}
                className="fill-ink-soft stroke-surface [paint-order:stroke]"
              >
                {edge.label}
              </text>
            ) : null}
          </g>
        );
      })}
      {(spec.captions ?? []).map((caption) => (
        <text
          key={`${caption.x}-${caption.y}-${caption.text}`}
          x={caption.x}
          y={caption.y}
          fontSize={caption.strong ? 10.5 : 9.5}
          textAnchor={caption.anchor ?? 'start'}
          aria-hidden="true"
          strokeWidth={3.5}
          className={`stroke-surface [paint-order:stroke] ${caption.strong ? 'fill-ink font-bold' : 'fill-ink-soft'}`}
        >
          {caption.text}
        </text>
      ))}
      {(spec.steps ?? []).map(renderSteps)}
      {spec.nodes.map(renderNode)}
      {(spec.scales ?? []).map(renderScale)}
    </svg>
  );
}
