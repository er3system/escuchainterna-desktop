/** Número de colores de etiqueta definidos en `globals.css` (`.ei-tag[data-hue]`). */
const TAG_HUES = 6;

/**
 * Color estable por etiqueta: la misma etiqueta se ve igual en la lista de pacientes,
 * en la ficha y en Cobros, y dos etiquetas distintas casi siempre se distinguen de un vistazo.
 */
export function tagHue(tag: string): number {
  let hash = 0;
  for (const character of tag.trim().toLocaleLowerCase('es')) hash = (hash * 31 + (character.codePointAt(0) ?? 0)) >>> 0;
  return hash % TAG_HUES;
}

/** Etiqueta de paciente: una sola línea, con punto de color; el texto largo se recorta con «…». */
export function TagChip({ tag }: { tag: string }) {
  return (
    <span className="ei-tag" data-hue={tagHue(tag)} title={tag}>
      <span>{tag}</span>
    </span>
  );
}

/**
 * Etiquetas de un paciente. En tablas se limita con `max` para que la fila no crezca:
 * las que no caben se resumen en «+N» (el detalle queda al pasar el cursor y en la ficha).
 */
export function TagChips({ tags, max }: { tags: readonly string[]; max?: number }) {
  const shown = max === undefined ? tags : tags.slice(0, max);
  const hidden = max === undefined ? [] : tags.slice(max);
  return (
    <span className={max === undefined ? 'inline-flex flex-wrap items-center gap-1' : 'ei-tags-row'}>
      {shown.map((tag) => (
        <TagChip key={tag} tag={tag} />
      ))}
      {hidden.length > 0 ? (
        <span className="ei-tag ei-tag-more" title={hidden.join(' · ')}>
          <span>+{hidden.length}</span>
        </span>
      ) : null}
    </span>
  );
}
