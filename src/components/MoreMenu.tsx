'use client';

import Link from 'next/link';
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, MoreHorizontal } from 'lucide-react';

export interface MoreMenuItem {
  label: string;
  /** Icono ya dibujado (`<Upload />`), no el componente: así también lo puede pasar una pantalla de servidor. */
  icon?: ReactNode;
  /** Navega (enlace interno) en vez de ejecutar una acción. */
  href?: string;
  /** Con `href`: descarga el destino con este nombre de archivo. */
  download?: string;
  onSelect?: () => void;
  tone?: 'danger';
  disabled?: boolean;
  /** Marca la opción de la pantalla actual. */
  current?: boolean;
  /** Dibuja una línea encima: separa lo delicado (eliminar) del resto. */
  separated?: boolean;
}

/**
 * Menú «⋯» del programa de PC: guarda las acciones secundarias de una fila o de una
 * pantalla para que a la vista quede una sola acción principal (docs/desktop-simple.md).
 * Se dibuja en `document.body` con posición fija: así no lo recortan las tablas con
 * desplazamiento ni la animación de entrada de la pantalla.
 */
export function MoreMenu({
  label = 'Más acciones',
  items,
  variant = 'icon',
  active = false,
  contextMenuWithin,
}: {
  /** Nombre accesible del botón; en las variantes con texto es también lo que se lee. */
  label?: string;
  items: MoreMenuItem[];
  /** `icon`: botón «⋯» · `button`: botón con texto · `tab`: pestaña con texto. */
  variant?: 'icon' | 'button' | 'tab';
  /** Solo `tab`: la pestaña contiene la pantalla actual. */
  active?: boolean;
  /**
   * Selector del contenedor (p. ej. `tr`) dentro del cual el clic derecho abre este mismo
   * menú, junto al puntero. Con Mayús se deja pasar el menú del sistema.
   */
  contextMenuWithin?: string;
}) {
  const [open, setOpen] = useState(false);
  const [place, setPlace] = useState<{ top?: number; bottom?: number; right?: number; left?: number } | null>(null);
  /** Dónde se hizo clic derecho; null cuando el menú se abrió desde su botón. */
  const [pointer, setPointer] = useState<{ x: number; y: number } | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const id = useId();

  const close = useCallback((returnFocus: boolean) => {
    setOpen(false);
    if (returnFocus) trigger.current?.focus();
  }, []);

  useEffect(() => {
    if (!contextMenuWithin) return;
    const area = trigger.current?.closest<HTMLElement>(contextMenuWithin);
    if (!area) return;
    const onContextMenu = (event: MouseEvent) => {
      if (event.shiftKey) return;
      event.preventDefault();
      setPointer({ x: event.clientX, y: event.clientY });
      setOpen(true);
    };
    area.addEventListener('contextmenu', onContextMenu);
    return () => area.removeEventListener('contextmenu', onContextMenu);
  }, [contextMenuWithin]);

  useLayoutEffect(() => {
    if (!open || !trigger.current) return;
    const estimated = items.length * 40 + 16;
    if (pointer) {
      const left = Math.max(8, Math.min(pointer.x, window.innerWidth - 232));
      setPlace(
        pointer.y + estimated + 8 > window.innerHeight && pointer.y > estimated
          ? { bottom: window.innerHeight - pointer.y, left }
          : { top: pointer.y, left },
      );
      return;
    }
    const box = trigger.current.getBoundingClientRect();
    const right = Math.max(8, window.innerWidth - box.right);
    setPlace(
      box.bottom + estimated + 8 > window.innerHeight && box.top > estimated
        ? { bottom: window.innerHeight - box.top + 4, right }
        : { top: box.bottom + 4, right },
    );
  }, [open, items.length, pointer]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!menu.current?.contains(target) && !trigger.current?.contains(target)) close(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close(true);
      if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
      const options = [...(menu.current?.querySelectorAll<HTMLElement>('[role="menuitem"]:not([disabled])') ?? [])];
      if (!options.length) return;
      event.preventDefault();
      const index = options.indexOf(document.activeElement as HTMLElement);
      const next =
        event.key === 'Home'
          ? 0
          : event.key === 'End'
            ? options.length - 1
            : (index + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length;
      options[next].focus();
    };
    const dismiss = () => close(false);
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', dismiss);
    window.addEventListener('scroll', dismiss, true);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', dismiss);
      window.removeEventListener('scroll', dismiss, true);
    };
  }, [open, close]);

  useEffect(() => {
    if (open && place) menu.current?.querySelector<HTMLElement>('[role="menuitem"]:not([disabled])')?.focus();
  }, [open, place]);

  const triggerClass =
    variant === 'tab'
      ? `-mb-px inline-flex items-center gap-1.5 whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${active ? 'border-primary text-primary' : 'border-transparent text-ink-soft hover:border-line hover:text-ink'}`
      : variant === 'button'
        ? 'inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-2 text-sm font-medium text-ink transition hover:bg-bg'
        : 'inline-flex h-8 w-8 items-center justify-center rounded-lg text-ink-soft transition hover:bg-bg hover:text-ink';
  const itemClass = (item: MoreMenuItem) =>
    `flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm transition disabled:opacity-50 ${item.separated ? 'relative mt-2 before:absolute before:inset-x-1 before:-top-1 before:border-t before:border-line ' : ''}${item.tone === 'danger' ? 'text-danger hover:bg-danger-soft' : item.current ? 'bg-primary-light font-semibold text-primary' : 'text-ink hover:bg-bg'}`;

  return (
    <>
      <button
        ref={trigger}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-label={variant === 'icon' ? label : undefined}
        title={variant === 'icon' ? label : undefined}
        onClick={() => {
          setPointer(null);
          setOpen((value) => !value);
        }}
        className={triggerClass}
      >
        {variant === 'icon' ? <MoreHorizontal size={18} aria-hidden="true" /> : <>{label}<ChevronDown size={15} aria-hidden="true" /></>}
      </button>
      {open && place
        ? createPortal(
            <div
              ref={menu}
              id={id}
              role="menu"
              aria-label={label}
              style={{ position: 'fixed', ...place, zIndex: 60 }}
              className="min-w-52 rounded-card border border-line bg-surface p-1.5 shadow-elev-md"
            >
              {items.map((item) => {
                const content = (
                  <>
                    {item.icon ? <span aria-hidden="true" className="shrink-0 [&>svg]:h-[15px] [&>svg]:w-[15px]">{item.icon}</span> : null}
                    <span>{item.label}</span>
                  </>
                );
                if (item.href && item.download)
                  return <a key={item.label} role="menuitem" href={item.href} download={item.download} onClick={() => close(false)} className={itemClass(item)}>{content}</a>;
                if (item.href)
                  return <Link key={item.label} role="menuitem" href={item.href} aria-current={item.current ? 'page' : undefined} onClick={() => close(false)} className={itemClass(item)}>{content}</Link>;
                return (
                  <button key={item.label} type="button" role="menuitem" disabled={item.disabled} onClick={() => { close(true); item.onSelect?.(); }} className={itemClass(item)}>
                    {content}
                  </button>
                );
              })}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
