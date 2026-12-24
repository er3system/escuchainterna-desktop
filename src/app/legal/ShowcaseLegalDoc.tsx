import Link from 'next/link';
import { PROJECT_LINKS } from '@/components/project/projectLinks';
import { SHOWCASE_LEGAL_VERSIONS } from '@/shared/legal/legalVersions';
import { LegalHeader, LegalList, LegalNote, LegalP, LegalSection, LegalStrong } from './LegalDoc';

const LINK = 'font-semibold text-primary hover:text-primary-dark dark:text-accent-2 dark:hover:text-accent-2';

/** Aviso de la web pública, que presenta el programa y no guarda consultas. */
export function ShowcasePrivacy() {
  return (
    <>
      <LegalHeader
        title="Aviso de privacidad"
        subtitle="Qué datos trata esta web y dónde se guardan los de tu consulta."
        updatedAt={SHOWCASE_LEGAL_VERSIONS.privacy}
      />
      <LegalNote>
        <LegalStrong>En pocas palabras:</LegalStrong> esta web presenta EscuchaInterna y te lleva a la descarga. Tu
        agenda, tus pacientes y tus expedientes se guardan en tu PC, dentro del programa, y no pasan por aquí.
      </LegalNote>
      <div className="mt-10">
        <LegalSection number={1} title="Quién responde">
          <LegalP>
            EscuchaInterna se mantiene desde Jamundí, Valle del Cauca, Colombia. Para cualquier duda sobre tus datos
            escribe a <LegalStrong>privacidad@escuchainterna.com</LegalStrong>.
          </LegalP>
        </LegalSection>
        <LegalSection number={2} title="Qué trata esta web">
          <LegalList
            items={[
              'La portada no pide cuenta ni datos personales, y no usa publicidad ni herramientas de seguimiento.',
              'El servidor donde se aloja (Hostinger) puede registrar datos técnicos de cada visita, como la dirección IP, la fecha y la página pedida, para que el sitio funcione y sea seguro.',
              'Si nos escribes, usamos tu correo y lo que nos cuentes solo para responderte.',
            ]}
          />
        </LegalSection>
        <LegalSection number={3} title="Tu consulta se queda en tu PC">
          <LegalP>
            El programa guarda la cuenta, la agenda, los pacientes y los documentos en carpetas de tu equipo. No los
            envía a esta web. Si decides conectar un servicio externo, como un proveedor de correo, de inteligencia
            artificial o Google, el programa le transmite lo necesario para esa función y se aplican también las
            condiciones de ese servicio. Al abrirse consulta en Cloudflare si hay una versión nueva, sin enviar datos de
            tu consulta, y puedes apagarlo. Tú decides qué conectas y respondes por la información de tus pacientes.
          </LegalP>
        </LegalSection>
        <LegalSection number={4} title="Otros sitios">
          <LegalP>
            La descarga se sirve desde Cloudflare. El código y los avisos de errores están en{' '}
            <a href={PROJECT_LINKS.repository} className={LINK}>GitHub</a>, y las aportaciones voluntarias en{' '}
            <a href={PROJECT_LINKS.support} className={LINK}>Ko-fi</a>. Cada uno tiene su propia política de privacidad.
            No publiques datos de pacientes en GitHub.
          </LegalP>
        </LegalSection>
        <LegalSection number={5} title="Tus derechos">
          <LegalP>
            Puedes pedir que te digamos qué datos tuyos tenemos, corregirlos o borrarlos escribiendo a{' '}
            <LegalStrong>privacidad@escuchainterna.com</LegalStrong>. En Colombia se aplica la Ley 1581 de 2012 y puedes
            reclamar ante la Superintendencia de Industria y Comercio.
          </LegalP>
        </LegalSection>
        <LegalSection number={6} title="Si tuviste una cuenta en la plataforma web">
          <LegalP>
            Las cuentas creadas en la plataforma web se rigen por{' '}
            <Link href="/legal/privacidad/plataforma" className={LINK}>su propio aviso de privacidad</Link>.
          </LegalP>
        </LegalSection>
      </div>
    </>
  );
}
