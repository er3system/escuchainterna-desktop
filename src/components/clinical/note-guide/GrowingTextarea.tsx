'use client';

import { forwardRef, useLayoutEffect, useRef, type TextareaHTMLAttributes } from 'react';

type GrowingTextareaProps = Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'value' | 'onChange'> & {
  value: string;
  onChange: (next: string) => void;
  minRows?: number;
};

/** Área de texto que crece con su contenido (también al insertar texto por código). */
export const GrowingTextarea = forwardRef<HTMLTextAreaElement, GrowingTextareaProps>(function GrowingTextarea(
  { value, onChange, minRows = 2, className = '', ...rest },
  ref,
) {
  const inner = useRef<HTMLTextAreaElement | null>(null);

  useLayoutEffect(() => {
    const element = inner.current;
    if (!element) return;
    element.style.height = 'auto';
    element.style.height = `${element.scrollHeight + 2}px`;
  }, [value]);

  return (
    <textarea
      {...rest}
      ref={(node) => {
        inner.current = node;
        if (typeof ref === 'function') ref(node);
        else if (ref) ref.current = node;
      }}
      rows={minRows}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className={`w-full resize-none rounded-lg border border-line bg-surface px-3 py-2 text-sm leading-relaxed text-ink outline-none transition focus:border-primary focus:ring-2 focus:ring-primary-light ${className}`}
    />
  );
});
