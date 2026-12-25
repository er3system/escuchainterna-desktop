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
        agenda, tus pacientes y tus expedientes se guardan en tu PC y, si tú lo eliges, cifrados en tu propio Google
        Drive. No pasan por aquí.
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
        <LegalSection number={3} title="Tu consulta no pasa por esta web">
          <LegalP>
            El programa guarda la cuenta, la agenda, los pacientes y los documentos en carpetas de tu equipo. No los
            envía a esta web. Si decides conectar un servicio externo, como un proveedor de correo o de inteligencia
            artificial, el programa le transmite lo necesario para esa función y se aplican también las
            condiciones de ese servicio. Al abrirse consulta en Cloudflare si hay una versión nueva, sin enviar datos de
            tu consulta, y puedes apagarlo. Tú decides qué conectas y respondes por la información de tus pacientes.
          </LegalP>
        </LegalSection>
        <LegalSection number={4} title="Si conectas tu cuenta de Google">
          <LegalP>
            Es opcional y se hace desde el programa, que habla directamente con Google. Nosotros no recibimos ni
            guardamos nada de tu cuenta.
          </LegalP>
          <LegalList
            items={[
              <><LegalStrong>Entrar con Google:</LegalStrong> el programa recibe tu correo y el identificador de tu cuenta para reconocerte, y los guarda en tu PC. No recibe tu contraseña de Google.</>,
              <><LegalStrong>Copia en Google Drive:</LegalStrong> el programa guarda en tu Drive copias de la consulta, cifradas en tu PC antes de enviarlas. Solo puede ver y borrar los archivos que él mismo creó. Google recibe el archivo cifrado, su tamaño y su fecha, y no puede leer el contenido.</>,
              <><LegalStrong>Google Calendar:</LegalStrong> si lo configuras, el programa publica los horarios de tus sesiones con un título genérico y lee cuándo estás ocupado. No envía nombres de pacientes.</>,
              <><LegalStrong>Consentimientos firmados:</LegalStrong> si los recibes con tu propio formulario de Google, esos documentos quedan en tu Drive sin cifrar y Google aplica sus condiciones. El programa cifra la copia que guarda en tu PC.</>,
              <><LegalStrong>La llave:</LegalStrong> el permiso de Google y tu código de recuperación se guardan en tu PC, protegidos por Windows. Si pierdes el código, no podemos recuperarlo.</>,
              <><LegalStrong>Dejar de usarlo:</LegalStrong> puedes desconectar Drive y quitar la entrada con Google en Ajustes, y retirar el permiso en <a href="https://myaccount.google.com/connections" className={LINK}>tu cuenta de Google</a>. Las copias siguen en tu Drive hasta que tú las borres.</>,
            ]}
          />
          <LegalP>
            Los datos obtenidos de Google se usan solo para estas funciones. No se venden, no se usan para publicidad ni
            para entrenar modelos de inteligencia artificial, y nadie del proyecto puede leerlos. El uso que hace
            EscuchaInterna de la información recibida de las API de Google cumple la{' '}
            <a href="https://developers.google.com/terms/api-services-user-data-policy" className={LINK}>Política de Datos del Usuario de los Servicios de las API de Google</a>,
            incluidos los requisitos de uso limitado.
          </LegalP>
        </LegalSection>
        <LegalSection number={5} title="Otros sitios">
          <LegalP>
            La descarga se sirve desde Cloudflare. El código y los avisos de errores están en{' '}
            <a href={PROJECT_LINKS.repository} className={LINK}>GitHub</a>, y las aportaciones voluntarias en{' '}
            <a href={PROJECT_LINKS.support} className={LINK}>Ko-fi</a>. Cada uno tiene su propia política de privacidad.
            No publiques datos de pacientes en GitHub.
          </LegalP>
        </LegalSection>
        <LegalSection number={6} title="Tus derechos">
          <LegalP>
            Puedes pedir que te digamos qué datos tuyos tenemos, corregirlos o borrarlos escribiendo a{' '}
            <LegalStrong>privacidad@escuchainterna.com</LegalStrong>. En Colombia se aplica la Ley 1581 de 2012 y puedes
            reclamar ante la Superintendencia de Industria y Comercio.
          </LegalP>
        </LegalSection>
        <LegalSection number={7} title="Si tuviste una cuenta en la plataforma web">
          <LegalP>
            Las cuentas creadas en la plataforma web se rigen por{' '}
            <Link href="/legal/privacidad/plataforma" className={LINK}>su propio aviso de privacidad</Link>.
          </LegalP>
        </LegalSection>
      </div>
    </>
  );
}

/** Condiciones de la web pública y del programa gratuito que se descarga desde ella. */
export function ShowcaseTerms() {
  return (
    <>
      <LegalHeader
        title="Condiciones de uso"
        subtitle="Lo que conviene saber antes de usar esta web y el programa."
        updatedAt={SHOWCASE_LEGAL_VERSIONS.terms}
      />
      <LegalNote>
        <LegalStrong>En pocas palabras:</LegalStrong> EscuchaInterna es gratis y de código abierto, sin suscripción ni
        versión de pago. El programa funciona en tu PC, y tú cuidas la información de tus pacientes y sus respaldos.
      </LegalNote>
      <div className="mt-10">
        <LegalSection number={1} title="Qué es EscuchaInterna">
          <LegalP>
            Es un programa para Windows que ayuda a organizar una consulta de psicología: agenda, historias, cobros y
            documentos. Se mantiene desde Jamundí, Valle del Cauca, Colombia. Esta web lo presenta y enlaza la descarga;
            no tiene cuentas ni guarda consultas.
          </LegalP>
        </LegalSection>
        <LegalSection number={2} title="Cuánto cuesta">
          <LegalP>
            Nada. No hay suscripción, prueba con fecha de vencimiento ni cobros dentro del programa. Las aportaciones en{' '}
            <a href={PROJECT_LINKS.support} className={LINK}>Ko-fi</a> son voluntarias y no dan funciones adicionales. Si
            conectas servicios de otras empresas, como correo, inteligencia artificial o más espacio en Google Drive,
            sus tarifas son aparte y las cobran ellas.
          </LegalP>
        </LegalSection>
        <LegalSection number={3} title="Licencia">
          <LegalP>
            El código se distribuye con la <a href={PROJECT_LINKS.license} className={LINK}>licencia MIT</a>: puedes
            usarlo, copiarlo, modificarlo y compartirlo si conservas el aviso de licencia. Los libros, catálogos y demás
            contenidos de terceros tienen sus propias licencias.
          </LegalP>
        </LegalSection>
        <LegalSection number={4} title="Uso profesional">
          <LegalP>
            El programa sirve para organizar y documentar.{' '}
            <LegalStrong>No presta servicios de salud, no es un dispositivo médico y no reemplaza tu criterio clínico
            ni la atención de urgencias.</LegalStrong>{' '}
            Si usas el asistente de inteligencia artificial, revisa lo que escribe antes de guardarlo o entregarlo.
          </LegalP>
        </LegalSection>
        <LegalSection number={5} title="Lo que te toca cuidar">
          <LegalList
            items={[
              'La información de tus pacientes: contar con su autorización, atender sus solicitudes y conservar los expedientes el tiempo que exija tu país.',
              'Tu PC, tu contraseña y tu código de recuperación. No tenemos copia de ellos y no podemos recuperarlos.',
              'Tus respaldos. Si eliges guardar la consulta solo en la nube y pierdes el acceso a esa cuenta, o pierdes el código, pierdes también la consulta.',
              'Los servicios que conectes, como Google Drive, que tienen sus propias condiciones.',
            ]}
          />
        </LegalSection>
        <LegalSection number={6} title="Sin garantía">
          <LegalP>
            El programa se ofrece tal como está, como indica su licencia. Corregimos los errores que encontramos, pero no
            podemos asegurar que nunca falle ni que esté siempre disponible para descargar. En la medida que permite la
            ley, no respondemos por los daños que resulten de usarlo. Nada de esto limita los derechos que la ley no
            permite limitar.
          </LegalP>
        </LegalSection>
        <LegalSection number={7} title="Cambios y ley aplicable">
          <LegalP>
            Si estas condiciones cambian, publicaremos aquí la nueva versión con su fecha. Se rigen por las leyes de
            Colombia, sin quitarte la protección que te dé la ley del lugar donde vives.
          </LegalP>
        </LegalSection>
        <LegalSection number={8} title="Contacto">
          <LegalP>
            Escribe a <LegalStrong>hola@escuchainterna.com</LegalStrong>. Los errores del programa también se pueden
            contar en <a href={PROJECT_LINKS.issues} className={LINK}>GitHub</a>, sin datos de pacientes. Consulta también
            el <Link href="/legal/privacidad" className={LINK}>aviso de privacidad</Link>.
          </LegalP>
        </LegalSection>
        <LegalSection number={9} title="Si tuviste una cuenta en la plataforma web">
          <LegalP>
            La plataforma web ya no abre cuentas. Las que se crearon allí se rigen por{' '}
            <Link href="/legal/terminos/plataforma" className={LINK}>sus propios términos</Link>.
          </LegalP>
        </LegalSection>
      </div>
    </>
  );
}
