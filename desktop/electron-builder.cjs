module.exports = {
  appId: 'com.escuchainterna.desktop', productName: 'EscuchaInterna',
  directories: { app: 'desktop', output: 'release' },
  electronVersion: require('../package.json').devDependencies.electron,
  asar: true, npmRebuild: false,
  files: ['main.cjs', 'runtime.cjs', 'security.cjs', 'storage.cjs', 'synchronization.cjs', 'drive.cjs', 'cloud.cjs', 'cloud-desk.cjs', 'cloud-oauth.cjs', 'cloud-providers.cjs', 'cloud-pack.cjs', 'cloud-clients.cjs', 'cloud-clients.json', 'cloud-window.cjs', 'cloud-window.css', 'cloud-preload.cjs', 'cloud-code*', 'cloud-wait*', 'consent-folder.cjs', 'account-recovery.cjs', 'google-identity.cjs', 'pdf-export.cjs', 'data-location.cjs', 'pending-work.cjs', 'server-recovery.cjs', 'window-appearance.cjs', 'window-chrome.cjs', 'texts.cjs', 'updates.cjs', 'update-channel.json', 'titlebar*', 'preload.cjs', 'password*', 'package.json', '!node_modules/**'],
  extraResources: [
    { from: '.desktop-build/resources', to: '.', filter: ['**/*', '!**/.env*', '!**/*.db', '!**/*.db-wal', '!**/*.db-shm', '!**/uploads/**'] },
    { from: 'LICENSE', to: 'LICENSE' },
    { from: 'THIRD_PARTY_NOTICES.md', to: 'THIRD_PARTY_NOTICES.md' },
  ],
  win: { target: [{ target: 'nsis', arch: ['x64'] }], icon: 'public/icons/icon-512.png', signExecutable: false },
  nsis: { oneClick: false, perMachine: false, allowToChangeInstallationDirectory: true, createDesktopShortcut: true, createStartMenuShortcut: true, deleteAppDataOnUninstall: false, runAfterFinish: false, license: 'LICENSE' },
  artifactName: 'EscuchaInterna-${version}-Windows-${arch}.${ext}',
  publish: null,
};
