let apply, queued = {};
export function setDemoEnvironment(change) {
  if (apply) apply(change);
  else Object.assign(queued, change);
}

export function mountDemoEnvironment({ panel, parent, seasons, times, weather, read, change }) {
  let controls;
  function sync() {
    if (!controls) return;
    const state = read();
    for (const select of controls.querySelectorAll('select')) select.value = String(state[select.name]);
  }
  apply = (next) => { change(next); sync(); };
  apply(queued);
  queued = {};
  if (!panel) {
    panel = document.createElement('details');
    panel.className = 'demo-environment-launcher';
    panel.innerHTML = '<summary>시연 날씨</summary>';
    parent.append(panel);
  }
  controls = document.createElement('div');
  controls.className = 'demo-environment';
  const choices = (items) => items.map(({ id, name }) => `<option value="${id}">${name}</option>`).join('');
  controls.innerHTML = `<label>계절<select name="season">${choices(seasons)}</select></label>
    <label>시간<select name="time">${choices(times)}</select></label>
    <label>날씨<select name="weather">${choices(weather)}</select></label>
    <label>강도<select name="level"><option value="1">약</option><option value="2">중</option><option value="3">강</option></select></label>`;
  panel.append(controls);
  controls.addEventListener('change', ({ target }) => apply({ [target.name]: target.name === 'level' ? Number(target.value) : target.value }));
  sync();
}
