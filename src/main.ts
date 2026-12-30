import './style.css';

const canvas = document.querySelector<HTMLCanvasElement>('#game-canvas');
const ui = document.querySelector<HTMLElement>('#ui-root');
const stage = document.querySelector<HTMLElement>('#stage');

if (!canvas || !ui || !stage) {
  throw new Error('Missing game mount nodes');
}

void import('./game/Game.ts').then(({ Game }) => {
  new Game(canvas, ui, stage);
});
