(() => {
  'use strict';
  const button = document.getElementById('back-to-top');
  const main = document.getElementById('main');
  if (!button || !main) return;

  const sync = () => { button.hidden = window.scrollY < 240; };
  window.addEventListener('scroll', sync, { passive: true });
  window.addEventListener('pageshow', sync);
  button.addEventListener('click', () => {
    main.focus({ preventScroll: true });
    window.scrollTo(0, 0);
    sync();
  });
  sync();
})();
