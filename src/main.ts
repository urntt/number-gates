import './style.css';
import { Game } from './game/Game.ts';

const canvas = document.querySelector<HTMLCanvasElement>('#game-canvas');
const ui = document.querySelector<HTMLElement>('#ui-root');
const stage = document.querySelector<HTMLElement>('#stage');

if (!canvas || !ui || !stage) {
  throw new Error('Missing game mount nodes');
}

new Game(canvas, ui, stage);
