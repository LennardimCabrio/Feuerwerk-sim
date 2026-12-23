// ui.js – HUD, Hotbar, Overlay, Einstellungen
export class UI {
  constructor(game) {
    this.game = game;
    const $ = (id) => document.getElementById(id);
    this.overlay = $('overlay');
    this.hud = $('hud');
    this.startBtn = $('startBtn');
    this.sub = $('overlaySub');
    this.hotbar = $('hotbar');
    this.hintEl = $('hint');
    this.toastEl = $('toast');
    this.fpsEl = $('fps');
    this.modeEl = $('mode');
    this.infoEl = $('info');
    this.helpEl = $('help');
    this.volume = $('volume');
    this.volumeVal = $('volumeVal');
    this.quality = $('quality');

    this.frames = 0;
    this.acc = 0;
    this.toastTimer = 0;
    this.hint = '';
    this.fps = 0;

    this.volume.addEventListener('input', () => {
      const v = this.volume.value / 100;
      this.volumeVal.textContent = this.volume.value + ' %';
      game.settings.volume = v;
      game.audio.setVolume(v);
      this.updateInfo();
    });
    this.quality.addEventListener('change', () => {
      game.setQuality(this.quality.value);
      this.updateInfo();
    });
    this.updateInfo();
  }

  renderHotbar(slots, selected) {
    this.hotbar.innerHTML = '';
    slots.forEach((s, i) => {
      const d = document.createElement('div');
      d.className = 'slot' + (i === selected ? ' active' : '');
      d.innerHTML = `<span class="key">${i + 1}</span><span class="emoji">${s.emoji}</span><span class="name">${s.name}</span><span class="variant">${s.variant || '&nbsp;'}</span>`;
      this.hotbar.appendChild(d);
    });
  }

  update(dt) {
    this.frames++;
    this.acc += dt;
    if (this.acc >= 0.5) {
      this.fps = Math.round(this.frames / this.acc);
      this.fpsEl.textContent = this.fps + ' FPS';
      this.frames = 0; this.acc = 0;
      this.updateInfo();
    }
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toastEl.classList.add('hidden');
    }
  }

  updateInfo() {
    const q = { low: 'Niedrig', medium: 'Mittel', high: 'Hoch' }[this.game.settings.quality];
    const n = this.game.physics ? this.game.physics.entries.size : 0;
    this.infoEl.textContent = `Lautstärke ${Math.round(this.game.settings.volume * 100)} % · Qualität ${q} · Objekte ${n}`;
  }

  setHint(t) { this.hintEl.textContent = t; }
  setMode(t) { this.modeEl.textContent = t; }

  toast(t) {
    this.toastEl.textContent = t;
    this.toastEl.classList.remove('hidden');
    this.toastTimer = 2;
  }

  showOverlay(paused) {
    this.overlay.classList.remove('hidden');
    this.hud.classList.add('hidden');
    this.sub.textContent = paused ? 'Pausiert' : 'Vorstadt bei Nacht';
    this.startBtn.textContent = paused ? 'Weiterspielen' : 'Klicken zum Starten';
  }

  hideOverlay() {
    this.overlay.classList.add('hidden');
    this.hud.classList.remove('hidden');
  }

  toggleHelp() { this.helpEl.classList.toggle('hidden'); }

  ready() {
    this.startBtn.disabled = false;
    this.startBtn.textContent = 'Klicken zum Starten';
  }
}
