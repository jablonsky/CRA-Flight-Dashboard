(() => {
  'use strict';
  const form = document.getElementById('startup-flow');
  const progress = document.getElementById('startup-progress');
  const checks = [...form.querySelectorAll('input[type="checkbox"]')];
  const phases = [...form.querySelectorAll('details')];
  const key = 'cra.fenix-startup.v1';
  let saved = [];
  try {
    const stored = JSON.parse(sessionStorage.getItem(key));
    if (Array.isArray(stored)) saved = stored;
  } catch { /* The flow is still usable without storage. */ }
  const checked = new Set(saved);
  checks.forEach(box => { box.checked = checked.has(box.name); });

  function update() {
    const done = checks.filter(box => box.checked);
    progress.textContent = done.length === checks.length
      ? 'Startup flow complete'
      : done.length + ' of ' + checks.length + ' steps complete';
    for (const phase of phases) {
      const all = phase.querySelectorAll('input').length;
      const count = phase.querySelectorAll('input:checked').length;
      phase.querySelector('.phase-count').textContent = count + '/' + all;
      phase.classList.toggle('complete', count === all);
    }
    try { sessionStorage.setItem(key, JSON.stringify(done.map(box => box.name))); }
    catch { /* Progress remains visible until navigation. */ }
  }
  form.addEventListener('change', update);
  form.addEventListener('reset', event => {
    event.preventDefault();
    checks.forEach(box => { box.checked = false; });
    update();
  });
  update();
  document.getElementById('startup-controls').hidden = false;

})();
