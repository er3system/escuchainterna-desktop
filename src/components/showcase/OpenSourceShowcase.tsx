'use client';

import { useState } from 'react';
import Image from 'next/image';
import { Menu, X } from 'lucide-react';
import { Wordmark } from '@/components/Logo';
import { PROJECT_LINKS } from '@/components/project/projectLinks';
import styles from './Showcase.module.css';

const NAV = [
  ['#aplicacion', 'Qué trae'],
  ['#datos', 'Tus datos'],
  ['#guias', 'Guías'],
  ['#preguntas', 'Preguntas'],
];

const PLATES = [
  { image: 'dia', title: 'El día', text: 'Quién viene, a qué hora y qué ratos te quedan libres.' },
  { image: 'historias', title: 'Las historias', text: 'Cada paciente con sus notas y documentos, para retomar donde quedaron.' },
  { image: 'cobros', title: 'Los cobros', text: 'Lo que ya pagaron y lo que falta, sin tener que acordarte.' },
];

const STEPS = [
  ['Descarga el instalador', 'Es para Windows de 64 bits. Después, el programa te avisa cuando hay una versión nueva.'],
  ['Ábrelo y crea tu cuenta', 'Con Google o con tu correo. La cuenta vive en tu PC, no en un servidor mío.'],
  ['Conecta tu Google Drive', 'Es opcional, pero así tienes una copia si a la PC le pasa algo. Guarda bien el código que te da.'],
];

const PLACES = [
  ['En tu PC y en tu Drive', 'Trabajas con o sin internet y la copia se actualiza sola. Es la que yo recomiendo.'],
  ['Solo en tu Drive', 'Al cerrar, la consulta se guarda en tu Drive y se quita de la PC. Necesita internet para abrir.'],
  ['Solo en tu PC', 'No sube nada a ningún lado. Eso sí, acuérdate de hacer respaldos.'],
];

const FAQ = [
  ['¿El programa es gratuito?', 'Sí. No hay suscripción ni versión de pago. El apoyo en Ko-fi es voluntario. Si conectas un proveedor de correo o de IA, sus tarifas se pagan por separado.'],
  ['¿Qué necesito para instalarlo?', 'Windows de 64 bits. Descarga el instalador, ábrelo y crea tu cuenta en el programa. Todavía no hay instaladores para macOS ni Linux.'],
  ['¿Puedo trabajar sin internet?', 'Sí. Puedes consultar la agenda, las historias, los cobros y las lecturas instaladas sin conexión, y entrar con tu contraseña. Copiar a Google Drive, entrar con Google, Calendar, el envío de correo y la IA sí necesitan internet. Si eliges guardar la consulta solo en tu Drive, también lo necesitas para abrirla.'],
  ['¿Cómo continúo en otra PC?', 'Conecta tu Google Drive en la primera. En la otra, instala el programa, trae tu consulta con la misma cuenta de Google y escribe tu código de recuperación. Usa una PC a la vez: los cambios simultáneos no se combinan. También puedes llevar un respaldo cifrado.'],
  ['¿Google puede leer mis historias?', 'No. La copia se cifra en tu PC antes de subir, y el programa solo puede ver los archivos que él mismo guarda en tu Drive, no el resto. La llave es tu código de recuperación. Guárdalo bien: si lo pierdes, nadie puede abrir la copia por ti, ni yo.'],
  ['¿Cómo conecto correo, IA o Google Calendar?', 'En Ajustes puedes añadir tus claves de OpenAI, Anthropic o Resend. Para Calendar necesitas registrar un cliente OAuth de escritorio y autorizarlo en Google. Todo eso es opcional.'],
  ['¿Qué incluye la biblioteca?', 'Un lugar para organizar y leer los archivos que instales en cada equipo. El instalador no trae libros, publicaciones externas ni el catálogo CIE-11, porque cada uno tiene su propia licencia.'],
];

/** Portada pública: no consulta cuentas, expedientes ni la base operativa. */
export function OpenSourceShowcase() {
  const [menuOpen, setMenuOpen] = useState(false);
  const closeMenu = () => setMenuOpen(false);

  return (
    <div className={styles.showcase}>
      <a href="#contenido" className={styles.skipLink}>Saltar al contenido</a>
      <header className={styles.header}>
        <a href="#" className={styles.brand}><Wordmark /></a>
        <button type="button" className={styles.menuToggle} aria-label={menuOpen ? 'Cerrar menú' : 'Abrir menú'} aria-expanded={menuOpen} aria-controls="showcase-navigation" onClick={() => setMenuOpen(!menuOpen)}>
          {menuOpen ? <X size={24} aria-hidden="true" /> : <Menu size={24} aria-hidden="true" />}
        </button>
        <nav id="showcase-navigation" aria-label="Navegación principal" className={styles.nav} data-open={menuOpen ? 'true' : 'false'} onKeyDown={(event) => { if (event.key === 'Escape') closeMenu(); }}>
          {NAV.map(([href, label]) => <a key={href} href={href} onClick={closeMenu}>{label}</a>)}
          <a href={PROJECT_LINKS.support} target="_blank" rel="noopener noreferrer">Ko-fi</a>
        </nav>
      </header>

      <main id="contenido">
        <section className={styles.hero} aria-labelledby="hero-title">
          <div className={styles.heroCopy}>
            <h1 id="hero-title">Cada historia crece a su ritmo</h1>
            <p>Soy psicólogo y esto lo pensé primero para mí. Cuida la agenda, las historias y los cobros mientras tú escuchas.</p>
            <div className={styles.heroButtons}>
              <a href={PROJECT_LINKS.download} className={styles.button}>Descargar gratis</a>
              <a href={PROJECT_LINKS.repository} className={styles.link}>Ver el código</a>
            </div>
            <span className={styles.small}>Para Windows</span>
          </div>
          <Image unoptimized priority src="/ilustraciones/plantas.webp" width={1600} height={1020} alt="Helechos, hojas y flores dibujados con tinta y pintados con acuarela" className={styles.heroArt} />
        </section>

        <section id="aplicacion" className={styles.plates} aria-label="Qué trae">
          {PLATES.map(({ image, title, text }) => (
            <article key={image}>
              <div className={styles.plate}><Image unoptimized src={`/ilustraciones/${image}.webp`} width={560} height={460} alt="" /></div>
              <h2>{title}</h2>
              <p>{text}</p>
            </article>
          ))}
        </section>

        <section className={styles.inside} aria-labelledby="inside-title">
          <div className={styles.split}>
            <h2 id="inside-title">Adentro, todo claro y a la mano</h2>
            <p>Quién sigue, qué quedó pendiente y quién falta por pagar, sin dar vueltas.</p>
          </div>
          <Image unoptimized src="/showcase/programa.webp" width={1440} height={900} sizes="(max-width: 1240px) 100vw, 1152px" className={styles.capture} alt="Pantalla «Hoy» de Escucha Interna: la tabla con las sesiones del día, quién sigue y los pendientes." />
          <p className={styles.small}>Es el programa de verdad, con pacientes inventados.</p>
        </section>

        <section id="datos" className={styles.section} aria-labelledby="data-title">
          <div className={styles.split}>
            <h2 id="data-title">Lo que anotas es tuyo, y tú eliges dónde vive</h2>
            <div>
              <p>Conectas tu Google Drive desde el navegador, sin andar buscando carpetas. La copia sale cifrada de tu PC: ni Google ni yo podemos leerla.</p>
              <dl className={styles.places}>
                {PLACES.map(([title, text]) => <div key={title}><dt>{title}</dt><dd>{text}</dd></div>)}
              </dl>
              <p>También puedes guardar respaldos con contraseña y <a className={styles.link} href={`${PROJECT_LINKS.repository}/blob/main/docs/desktop-cloud.md`}>seguir en otra PC</a>. Si tus pacientes firman consentimientos, también puedes <a className={styles.link} href={PROJECT_LINKS.reception}>recibirlos por Google Drive</a> y revisarlos antes de guardarlos.</p>
            </div>
          </div>
        </section>

        <section id="empezar" className={`${styles.section} ${styles.ruled}`} aria-labelledby="steps-title">
          <div className={styles.split}>
            <h2 id="steps-title">Para empezar</h2>
            <div>
              <ol className={styles.steps}>
                {STEPS.map(([title, text]) => <li key={title}><h3>{title}</h3><p>{text}</p></li>)}
              </ol>
              <p><a className={styles.link} href={PROJECT_LINKS.guide}>Ver la guía de instalación</a></p>
            </div>
          </div>
        </section>

        <section id="guias" className={`${styles.section} ${styles.ruled}`} aria-labelledby="guide-title">
          <div className={styles.split}>
            <h2 id="guide-title">Guías, por si te pierdes</h2>
            <div className={styles.guides}>
              <div><h3><a href={PROJECT_LINKS.manual}>El manual, en PDF</a></h3><p>Tu primer día con el programa, paso a paso.</p></div>
              <div><h3><a href={PROJECT_LINKS.aiGuide}>El mapa del código</a></h3><p>Para quien quiera cambiarle algo, a mano o con una IA.</p></div>
            </div>
          </div>
        </section>

        <section id="preguntas" className={`${styles.section} ${styles.ruled}`} aria-labelledby="faq-title">
          <div className={styles.split}>
            <h2 id="faq-title">Lo que más preguntan</h2>
            <div className={styles.faq}>
              {FAQ.map(([question, answer]) => <details key={question}><summary>{question}<span aria-hidden="true" /></summary><p>{answer}</p></details>)}
            </div>
          </div>
        </section>

        <section id="apoyar" className={`${styles.section} ${styles.ruled} ${styles.closing}`} aria-labelledby="support-title">
          <div className={styles.split}>
            <h2 id="support-title">El código está abierto</h2>
            <div>
              <p>Cualquiera puede revisarlo, usarlo y <a className={styles.link} href={PROJECT_LINKS.issues}>proponer mejoras</a>. Si te sirvió, puedes <a className={styles.link} href={PROJECT_LINKS.support} target="_blank" rel="noopener noreferrer">invitarme un café</a>.</p>
              <p className={styles.heroButtons}><a href={PROJECT_LINKS.download} className={styles.button}>Descargar para Windows</a></p>
            </div>
          </div>
        </section>
        <div aria-hidden="true" className={styles.strip} />
      </main>

      <footer className={styles.footer}>
        <span>Escucha Interna, hecho por seele</span>
        <nav aria-label="Enlaces del proyecto">
          <a href={PROJECT_LINKS.releases}>Versiones</a>
          <a href={PROJECT_LINKS.manual}>Manual</a>
          <a href={PROJECT_LINKS.repository}>GitHub</a>
          <a href={PROJECT_LINKS.license}>Licencia MIT</a>
          <a href={PROJECT_LINKS.support} target="_blank" rel="noopener noreferrer">Ko-fi</a>
          <a href="/legal/privacidad">Privacidad</a>
          <a href="/legal/terminos">Condiciones de uso</a>
          <a href="https://er3system.com">er3system.com</a>
        </nav>
      </footer>
    </div>
  );
}
