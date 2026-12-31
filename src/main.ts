import './style.css';

const canvas = document.querySelector<HTMLCanvasElement>('#game-canvas');
const ui = document.querySelector<HTMLElement>('#ui-root');
const stage = document.querySelector<HTMLElement>('#stage');

if (!canvas || !ui || !stage) {
  throw new Error('Missing game mount nodes');
}

const mountCanvas = canvas;
const mountUi = ui;
const mountStage = stage;

async function boot(): Promise<void> {
  try {
    await document.fonts.load('700 64px "Noto Sans SC"');
    await document.fonts.ready;
  } catch {
    // The bundled face is preferred; system CJK fonts remain as fallback.
  }
  const { Game } = await import('./game/Game.ts');
  new Game(mountCanvas, mountUi, mountStage);
}

void boot();

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('/sw.js');
  });
}
