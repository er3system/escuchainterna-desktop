'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  User,
  ClipboardList,
  ClipboardCheck,
  Stethoscope,
  Network,
  Users,
  CreditCard,
  FolderOpen,
  Printer,
  Settings,
  MessageSquare,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { MoreMenu } from '@/components/MoreMenu';

interface PatientTabsProps {
  patientId: string;
  /** false para el rol asistente (v3 §4): solo Resumen y Pagos. */
  clinicalAccess?: boolean;
  /**
   * true = acceso de cobertura (§2.4): solo lectura del Resumen. El expediente
   * completo requiere que te asignen el paciente, así que las demás pestañas no
   * se muestran (fallan cerrado de todas formas: están acotadas al dueño).
   */
  coverage?: boolean;
  /** Programa de PC (docs/desktop-simple.md): cuatro pestañas y el resto bajo «Más». */
  simple?: boolean;
  /** Programa de PC: hay un correo conectado, así que «Mensajes» tiene algo que mostrar. */
  mail?: boolean;
}

export function PatientTabs(props: PatientTabsProps) {
  return props.simple ? <SimplePatientTabs {...props} /> : <FullPatientTabs {...props} />;
}

function FullPatientTabs({ patientId, clinicalAccess = true, coverage = false }: PatientTabsProps) {
  const pathname = usePathname();
  const base = `/pacientes/${patientId}`;

  const allTabs = [
    { href: base, label: 'Resumen', icon: User, exact: true, clinical: false, also: [] as string[] },
    // Expediente (fusiona Historia clínica + Sesiones): activo también al editar una sesión.
    { href: `${base}/historia`, label: 'Expediente', icon: ClipboardList, exact: false, clinical: true, also: [`${base}/sesiones`] },
    { href: `${base}/diagnostico`, label: 'Diagnóstico', icon: Stethoscope, exact: false, clinical: true, also: [] as string[] },
    { href: `${base}/cuestionarios`, label: 'Cuestionarios', icon: ClipboardCheck, exact: false, clinical: true, also: [] as string[] },
    { href: `${base}/mapa-familiar`, label: 'Mapa familiar', icon: Network, exact: false, clinical: true, also: [] as string[] },
    { href: `${base}/vinculos`, label: 'Vínculos', icon: Users, exact: false, clinical: true, also: [] as string[] },
    { href: `${base}/pagos`, label: 'Pagos', icon: CreditCard, exact: false, clinical: false, also: [] as string[] },
    // Mensajes = comunicaciones (correo) enviadas a ESTE paciente. Operativo (no clínico):
    // visible también para el asistente; oculto en cobertura/compartido (solo Resumen).
    { href: `${base}/mensajes`, label: 'Mensajes', icon: MessageSquare, exact: false, clinical: false, also: [] as string[] },
    { href: `${base}/archivos`, label: 'Archivos', icon: FolderOpen, exact: false, clinical: true, also: [] as string[] },
    { href: `${base}/exportar`, label: 'Exportar', icon: Printer, exact: false, clinical: true, also: [] as string[] },
    // Ajustes del paciente (recordatorios, compartir, eliminar): solo el tratante.
    // clinical:true ⇒ oculto al asistente y en cobertura (que solo ve el Resumen).
    { href: `${base}/ajustes`, label: 'Ajustes', icon: Settings, exact: false, clinical: true, also: [] as string[] },
  ];
  const tabs = coverage
    ? allTabs.filter((tab) => tab.exact) // cobertura: solo Resumen
    : clinicalAccess
      ? allTabs
      : allTabs.filter((tab) => !tab.clinical);

  return (
    <nav className="flex gap-1 overflow-x-auto border-b border-line">
      {tabs.map(({ href, label, icon: Icon, exact, also }) => {
        const active = exact
          ? pathname === href
          : pathname.startsWith(href) || also.some((prefix) => pathname.startsWith(prefix));
        return (
          <Link
            key={href}
            href={href}
            className={`-mb-px inline-flex items-center gap-2 whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
              active
                ? 'border-primary text-primary'
                : 'border-transparent text-ink-soft hover:border-line hover:text-ink'
            }`}
          >
            <Icon size={16} />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

interface SimpleDestination {
  href: string;
  label: string;
  icon: LucideIcon;
  clinical: boolean;
  /** Rutas que también pertenecen a este destino. */
  also?: string[];
}

interface SimpleTab extends SimpleDestination {
  exact?: boolean;
  /** Pantallas que viven dentro de la pestaña; se muestran en una segunda fila. */
  children?: SimpleDestination[];
}

/**
 * Ficha del paciente en el programa de PC: Resumen, Historia y sesiones, Documentos y
 * Cobros a la vista; lo que se usa de vez en cuando queda en «Más». Las rutas son las
 * mismas de la edición web: solo cambia cómo se agrupan.
 */
function SimplePatientTabs({ patientId, clinicalAccess = true, coverage = false, mail = false }: PatientTabsProps) {
  const pathname = usePathname();
  const base = `/pacientes/${patientId}`;
  const within = (destination: SimpleDestination) =>
    [destination.href, ...(destination.also ?? [])].some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));

  const documents: SimpleDestination[] = [
    { href: `${base}/archivos`, label: 'Archivos', icon: FolderOpen, clinical: true },
    { href: `${base}/consentimiento`, label: 'Consentimiento', icon: ClipboardCheck, clinical: true },
    { href: `${base}/exportar`, label: 'Informes', icon: Printer, clinical: true },
  ];
  const allTabs: SimpleTab[] = [
    { href: base, label: 'Resumen', icon: User, clinical: false, exact: true },
    { href: `${base}/historia`, label: 'Historia y sesiones', icon: ClipboardList, clinical: true, also: [`${base}/sesiones`] },
    { href: `${base}/archivos`, label: 'Documentos', icon: FolderOpen, clinical: true, children: documents },
    { href: `${base}/pagos`, label: 'Cobros', icon: Wallet, clinical: false },
  ];
  const allMore: SimpleDestination[] = [
    { href: `${base}/diagnostico`, label: 'Diagnóstico', icon: Stethoscope, clinical: true },
    { href: `${base}/cuestionarios`, label: 'Cuestionarios', icon: ClipboardCheck, clinical: true },
    { href: `${base}/mapa-familiar`, label: 'Mapa familiar', icon: Network, clinical: true },
    { href: `${base}/vinculos`, label: 'Pareja y familia', icon: Users, clinical: true },
    ...(mail ? [{ href: `${base}/mensajes`, label: 'Correos enviados', icon: MessageSquare, clinical: false }] : []),
    { href: `${base}/ajustes`, label: 'Ajustes del paciente', icon: Settings, clinical: true },
  ];
  const allowed = (destination: SimpleDestination) => clinicalAccess || !destination.clinical;
  const tabs = coverage ? allTabs.filter((tab) => tab.exact) : allTabs.filter(allowed);
  const more = coverage ? [] : allMore.filter(allowed);

  const isActive = (tab: SimpleTab) => (tab.exact ? pathname === tab.href : tab.children ? tab.children.some(within) : within(tab));
  const inMore = more.some(within);
  const secondRow = inMore ? more : tabs.find((tab) => tab.children && isActive(tab))?.children ?? [];

  return (
    <div>
      <nav aria-label="Ficha del paciente" className="flex flex-wrap gap-1 border-b border-line">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = isActive(tab);
          return (
            <Link
              key={tab.label}
              href={tab.href}
              aria-current={active ? 'page' : undefined}
              className={`-mb-px inline-flex items-center gap-2 whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
                active ? 'border-primary text-primary' : 'border-transparent text-ink-soft hover:border-line hover:text-ink'
              }`}
            >
              <Icon size={16} aria-hidden="true" />
              {tab.label}
            </Link>
          );
        })}
        {more.length > 0 ? (
          <MoreMenu
            variant="tab"
            label="Más"
            active={inMore}
            items={more.map((destination) => ({ label: destination.label, icon: <destination.icon />, href: destination.href, current: within(destination) }))}
          />
        ) : null}
      </nav>
      {secondRow.length > 0 ? (
        <nav aria-label={inMore ? 'Más del paciente' : 'Documentos del paciente'} className="mt-3 flex flex-wrap gap-1.5">
          {secondRow.map((destination) => {
            const active = within(destination);
            return (
              <Link
                key={destination.href}
                href={destination.href}
                aria-current={active ? 'page' : undefined}
                className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                  active ? 'bg-primary-light text-primary' : 'text-ink-soft hover:bg-bg hover:text-ink'
                }`}
              >
                {destination.label}
              </Link>
            );
          })}
        </nav>
      ) : null}
    </div>
  );
}
