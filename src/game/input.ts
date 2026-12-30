export class InputController {
  targetX = 0;
  private dragging = false;
  private keys = new Set<string>();
  private readonly el: HTMLElement;

  constructor(el: HTMLElement) {
    this.el = el;
    el.addEventListener('pointerdown', this.onDown);
    window.addEventListener('pointermove', this.onMove);
    window.addEventListener('pointerup', this.onUp);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
  }

  axis(): number {
    let key = 0;
    if (this.keys.has('ArrowLeft') || this.keys.has('a') || this.keys.has('A')) key -= 1;
    if (this.keys.has('ArrowRight') || this.keys.has('d') || this.keys.has('D')) key += 1;
    return key;
  }

  dispose(): void {
    this.el.removeEventListener('pointerdown', this.onDown);
    window.removeEventListener('pointermove', this.onMove);
    window.removeEventListener('pointerup', this.onUp);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
  }

  private onDown = (ev: PointerEvent): void => {
    this.dragging = true;
    this.el.setPointerCapture?.(ev.pointerId);
    this.setFromClientX(ev.clientX);
  };

  private onMove = (ev: PointerEvent): void => {
    if (!this.dragging) return;
    this.setFromClientX(ev.clientX);
  };

  private onUp = (): void => {
    this.dragging = false;
  };

  private onKeyDown = (ev: KeyboardEvent): void => {
    this.keys.add(ev.key);
  };

  private onKeyUp = (ev: KeyboardEvent): void => {
    this.keys.delete(ev.key);
  };

  private setFromClientX(clientX: number): void {
    const rect = this.el.getBoundingClientRect();
    const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.targetX = Math.max(-1, Math.min(1, nx));
  }
}
