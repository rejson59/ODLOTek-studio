// Konfiguracja electron-buildera: instalator NSIS dla Windowsa.
//
// Dlaczego instalator, a nie ZIP: NSIS przy każdym uruchomieniu „Setup.exe”
// sam znajduje poprzednią instalację i nadpisuje pliki — bez ręcznego rozpakowywania.
// Dodaje też skrót w menu Start, na pulpicie i wpis w „Dodaj/usuń programy”.
// Dane użytkownika (logowanie, ustawienia okna) leżą osobno w %APPDATA% i zostają.

const path = require('node:path');

const desktopDir = __dirname;

module.exports = {
  appId: 'pl.odlotek.studio',
  productName: 'ODLOTek Studio',
  copyright: 'ODLOTek',

  directories: {
    app: path.join(desktopDir, 'app'),
    output: path.join(desktopDir, '..', 'desktop-release'),
    buildResources: desktopDir,
  },

  files: ['**/*'],
  asar: true,
  compression: 'normal',
  // Brak konfiguracji publikacji — aktualizacje robi nasz mechanizm
  // (porównanie wersji studia) + instalator nadpisujący pliki.
  publish: null,

  win: {
    icon: path.join(desktopDir, 'icon.ico'),
    target: [
      { target: 'nsis', arch: ['x64'] },
      { target: 'zip', arch: ['x64'] },
    ],
    artifactName: 'ODLOTek-Studio-${version}-${arch}.zip',
  },

  nsis: {
    oneClick: true, // jedno kliknięcie: bez pytań o folder i grupę programów
    perMachine: false, // instaluje dla użytkownika — bez uprawnień administratora
    allowElevation: true,
    createDesktopShortcut: true,
    createStartMenuShortcut: true,
    shortcutName: 'ODLOTek Studio',
    menuCategory: false,
    runAfterFinish: true,
    deleteAppDataOnUninstall: false, // dane/logowanie zostają po odinstalowaniu
    include: path.join(desktopDir, 'installer.nsh'), // zamyka starą wersję przed nadpisaniem plików
    installerIcon: path.join(desktopDir, 'icon.ico'),
    uninstallerIcon: path.join(desktopDir, 'icon.ico'),
    installerHeaderIcon: path.join(desktopDir, 'icon.ico'),
    artifactName: 'ODLOTek-Studio-Setup-${version}.exe',
  },
};
