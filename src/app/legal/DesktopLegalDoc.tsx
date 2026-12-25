import { LegalHeader, LegalP, LegalSection } from './LegalDoc';
import { DESKTOP_LEGAL_VERSIONS } from '@/shared/legal/legalVersions';

export function DesktopTerms() {
  return (
    <>
      <LegalHeader title="Condiciones de uso · Edición PC" subtitle="EscuchaInterna es una aplicación local de código abierto." updatedAt={DESKTOP_LEGAL_VERSIONS.terms} />
      <LegalSection number={1} title="Licencia del programa">
        <LegalP>El código de esta edición se distribuye bajo la licencia MIT. El texto completo de la licencia acompaña al código fuente y al instalador. El software se ofrece tal como está, sin garantía. Los contenidos, catálogos y publicaciones de terceros se rigen por sus propias licencias.</LegalP>
      </LegalSection>
      <LegalSection number={2} title="Uso profesional">
        <LegalP>La aplicación permite organizar la consulta y registrar información. El profesional revisa los documentos y las sugerencias antes de utilizarlos. El programa no sustituye el juicio clínico, un diagnóstico profesional ni la atención de urgencias.</LegalP>
      </LegalSection>
      <LegalSection number={3} title="Custodia de la instalación">
        <LegalP>Los datos se guardan en esta PC. Solo se copian a Google Drive o a OneDrive si conectas tu propia cuenta, y puedes desconectarla cuando quieras. Corresponde a quien usa la instalación proteger el equipo, conservar la contraseña y el código de recuperación, y mantener copias de seguridad completas junto con las claves de cifrado.</LegalP>
      </LegalSection>
      <LegalSection number={4} title="Servicios externos">
        <LegalP>Las integraciones requieren configuración y conexión a internet. Una entrada en el registro de mensajes local no acredita una entrega al destinatario. Los enlaces de reserva, firma y sesión de esta instalación solo funcionan desde este equipo.</LegalP>
      </LegalSection>
    </>
  );
}

export function DesktopPrivacy() {
  return (
    <>
      <LegalHeader title="Privacidad · Edición PC" subtitle="Dónde se guardan los datos de esta instalación." updatedAt={DESKTOP_LEGAL_VERSIONS.privacy} />
      <LegalSection number={1} title="Almacenamiento local">
        <LegalP>Esta edición guarda la cuenta, la agenda, los pacientes y los documentos en carpetas de esta PC. Puedes consultar sus ubicaciones en Configuración. El contenido clínico y los nuevos adjuntos de pacientes se cifran. Los archivos antiguos pueden conservar su formato original; las fotos de perfil y logos no son adjuntos clínicos. Protege también el disco y la cuenta de Windows.</LegalP>
      </LegalSection>
      <LegalSection number={2} title="Acceso y copias">
        <LegalP>El acceso al programa requiere tu cuenta local. No existe sincronización automática con escuchainterna.com ni recuperación de contraseña por correo incluida. Si eliges «Continuar con Google», Google confirma quién eres en tu navegador y el programa guarda solo en esta PC tu correo y el identificador de tu cuenta de Google; no recibe tu contraseña de Google ni le envía datos de la consulta para entrar. Puedes dejar de usarlo en Configuración → Seguridad. Una copia de seguridad puede contener información de pacientes: guárdala en un destino protegido y conserva las claves necesarias para restaurarla.</LegalP>
      </LegalSection>
      <LegalSection number={3} title="Conexiones opcionales">
        <LegalP>Sin proveedores externos configurados, los mensajes quedan registrados en la instalación y el asistente utiliza el modo local. Si configuras un proveedor de correo, WhatsApp o IA remota, las funciones que lo invoquen podrán transmitir al proveedor la información necesaria. Revisa la configuración y la autorización de los pacientes antes de activar esas funciones.</LegalP>
      </LegalSection>
      <LegalSection number={4} title="Tu nube: Google Drive u OneDrive">
        <LegalP>Si conectas tu cuenta, el programa guarda en ella copias completas de la consulta, cifradas en esta PC antes de enviarlas. Van directamente a tu cuenta, sin pasar por servidores del proyecto. Google o Microsoft reciben los archivos cifrados, su tamaño y su fecha, y no pueden leer su contenido. La llave es tu código de recuperación: esta PC lo guarda protegido por Windows y no se envía a nadie.</LegalP>
        <LegalP>El permiso que se pide alcanza solo a los archivos que crea EscuchaInterna, no al resto de tu nube. El programa los usa únicamente para guardar, traer y retirar tus copias. El correo de tu cuenta se muestra en pantalla y se guarda solo en esta PC. En el modo «Solo en la nube» la consulta se quita de esta PC al cerrar, después de comprobar la copia. Al desconectar, las copias siguen en tu cuenta hasta que tú las borres; también puedes retirar el permiso desde los ajustes de seguridad de Google o Microsoft.</LegalP>
      </LegalSection>
      <LegalSection number={5} title="Actualizaciones">
        <LegalP>Al abrirse, el programa consulta si hay una versión nueva en el servidor de descargas del proyecto, alojado en Cloudflare. No envía datos de tu cuenta ni de tus pacientes; el servidor puede ver la dirección IP, como cualquier web. Nada se descarga ni se instala sin que lo aceptes, y puedes apagar esta consulta en Ayuda → Buscar actualizaciones al abrir.</LegalP>
      </LegalSection>
      <LegalSection number={6} title="Tus pacientes y documentos">
        <LegalP>El profesional a cargo determina qué información registra, a quién autoriza a acceder y cuánto tiempo la conserva. La exportación y eliminación de la cuenta están disponibles en Configuración → Seguridad. Exportar los registros en JSON no reemplaza el respaldo completo de archivos y claves.</LegalP>
      </LegalSection>
    </>
  );
}
