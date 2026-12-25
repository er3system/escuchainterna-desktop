/** La hoja que escucha: sus nervios son ondas. Los mismos trazos que desktop/instalador/icono.svg. */
export function LogoMark({ size = 28 }: { size?: number | string }) {
  return (
    <svg viewBox="0 0 96 96" width={size} height={size} aria-hidden="true" className="shrink-0">
      <rect width="96" height="96" rx="20" fill="var(--color-primary)" />
      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        <path d="M26 74C12 41 36 15 81 14C82 59 58 84 26 74Z" fill="#f5f8f3" />
        <path d="M26 74C38 61 58 39 81 14C82 59 58 84 26 74Z" fill="var(--color-accent-2)" />
        <path d="M15 85C32 66 48 49 68 28" stroke="var(--color-primary)" strokeWidth="4" />
        <path d="M15 85L25 74.5" stroke="#f5f8f3" strokeWidth="5" />
        <path className="echo-arc" style={{ ['--echo-base' as string]: '1' }} d="M29.5 53C40 50 49.5 59 47 70.5" stroke="var(--color-primary)" strokeWidth="3.6" />
        <path className="echo-arc" style={{ ['--echo-base' as string]: '1' }} d="M38 36C54 32 68 45 64.5 61.5" stroke="var(--color-primary)" strokeWidth="3.6" />
      </g>
    </svg>
  );
}

/** Nombre del programa con la letra de los titulares. */
export function Wordmark() {
  return <span className="ei-wordmark">Escucha Interna</span>;
}

/** La hoja y el nombre, al tamaño de letra del lugar donde se ponga. */
export function Brand() {
  return (
    <span className="logo-echo inline-flex items-center gap-[0.4em] whitespace-nowrap">
      <LogoMark size="1.15em" />
      <Wordmark />
    </span>
  );
}

export function Logo({ className = '' }: { className?: string }) {
  return (
    <span className={`logo-echo inline-flex items-center gap-2 ${className}`}>
      <LogoMark />
      <span className="text-xl text-ink"><Wordmark /></span>
    </span>
  );
}
