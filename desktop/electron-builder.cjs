module.exports = {
  appId: 'com.escuchainterna.desktop', productName: 'EscuchaInterna',
  directories: { app: 'desktop', output: 'release' },
  electronVersion: require('../package.json').devDependencies.electron,
  asar: true, npmRebuild: false,
  files: ['main.cjs', 'runtime.cjs', 'security.cjs', 'storage.cjs', 'synchronization.cjs', 'drive.cjs', 'cloud.cjs', 'cloud-desk.cjs', 'cloud-oauth.cjs', 'cloud-providers.cjs', 'cloud-pack.cjs', 'cloud-clients.cjs', 'cloud-clients.json', 'cloud-window.cjs', 'cloud-preload.cjs', 'cloud-code*', 'cloud-wait*', 'consent-folder.cjs', 'account-recovery.cjs', 'google-identity.cjs', 'pdf-export.cjs', 'data-location.cjs', 'pending-work.cjs', 'server-recovery.cjs', 'window-appearance.cjs', 'window-chrome.cjs', 'texts.cjs', 'updates.cjs', 'update-channel.json', 'titlebar*', 'preload.cjs', 'password*', 'ventanas.css', 'acerca*', 'letras/**', 'package.json', '!node_modules/**'],
  extraResources: [
    { from: '.desktop-build/resources', to: '.', filter: ['**/*', '!**/.env*', '!**/*.db', '!**/*.db-wal', '!**/*.db-shm', '!**/uploads/**'] },
    { from: 'LICENSE', to: 'LICENSE' },
    { from: 'THIRD_PARTY_NOTICES.md', to: 'THIRD_PARTY_NOTICES.md' },
  ],
  win: { target: [{ target: 'nsis', arch: ['x64'] }], icon: 'desktop/instalador/icono.ico', signExecutable: false },
  nsis: {
    oneClick: false, perMachine: false, allowToChangeInstallationDirectory: true, createDesktopShortcut: true, createStartMenuShortcut: true, deleteAppDataOnUninstall: false, license: 'LICENSE',
    // Solo afecta a la instalación con ventanas (casilla de la última página). Al actualizar, lo abre --force-run.
    runAfterFinish: true,
    // Sin uninstallerIcon: usa este mismo y, si se indica, Windows registra un .ico donde debe ir el programa.
    installerIcon: 'desktop/instalador/icono.ico',
    installerSidebar: 'desktop/instalador/lateral.bmp', uninstallerSidebar: 'desktop/instalador/lateral-quitar.bmp', installerHeader: 'desktop/instalador/cabecera.bmp',
    include: 'desktop/instalador/instalador.nsh', installerLanguages: ['es_ES', 'en_US'],
  },
  artifactName: 'EscuchaInterna-${version}-Windows-${arch}.${ext}',
  publish: null,
};
