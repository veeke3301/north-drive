export function initPwa(doc = document, win = window) {
  const button = doc.getElementById('pwa-install');
  const status = doc.getElementById('pwa-install-info');
  const nav = win.navigator;
  const standalone = () => win.matchMedia('(display-mode: standalone)').matches || nav.standalone === true;
  const apple = /iPhone|iPad|iPod/.test(nav.userAgent) || (nav.platform === 'MacIntel' && nav.maxTouchPoints > 1);
  let promptEvent = null;
  let installing = false;
  let installed = false;
  const show = message => {
    if (!status) return;
    status.textContent = message;
    status.hidden = !message;
  };
  const sync = () => {
    if (button) button.hidden = installed || standalone() || (!promptEvent && !apple);
  };

  win.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    promptEvent = event;
    sync();
  });
  win.addEventListener('appinstalled', () => {
    installed = true;
    promptEvent = null;
    if (button) button.hidden = true;
    show('Игра добавлена на главный экран.');
  });
  button?.addEventListener('click', async () => {
    if (installing) return;
    if (promptEvent) {
      const current = promptEvent;
      promptEvent = null;
      installing = true;
      try {
        await current.prompt();
        const result = await current.userChoice;
        if (!installed) show(result?.outcome === 'accepted' ? 'Запрос на установку принят.' : '');
      } catch {
        show('Не удалось показать установку. Проверьте меню браузера.');
      } finally {
        installing = false;
        sync();
      }
    } else if (apple) {
      show('Откройте игру в Safari, нажмите «Поделиться» → «На экран “Домой”» → «Добавить». Если есть пункт «Открыть как веб-приложение», включите его.');
    }
  });
  sync();

  if (import.meta.env.PROD && 'serviceWorker' in nav && win.isSecureContext) {
    // Registration never reloads a running drive. Updates activate once old clients close.
    const worker = new URL('./sw.js', doc.baseURI);
    nav.serviceWorker.register(worker).catch(error => {
      console.warn('NORTH DRIVE: автономный режим недоступен', error);
    });
  }
}
