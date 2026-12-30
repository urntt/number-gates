export class InputController {
  pointerNx = 0;
  pointerActive = false;
  private dragging = false;
  private keys = new Set<string>();
  private readonly el: HTMLElement;
  enabled = true;

  constructor(el: HTMLElement) {
    this.el = el;
    el.addEventListener('pointerdown', this.onDown);
    window.addEventListener('pointermove', this.onMove);
    window.addEventListener('pointerup', this.onUp);
    window.addEventListener('pointercancel', this.onUp);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    el.addEventListener('touchmove', this.blockScroll, { passive: false });
  }

  axis(): number {
    let key = 0;
    if (this.keys.has('ArrowLeft') || this.keys.has('a') || this.keys.has('A')) key -= 1;
    if (this.keys.has('ArrowRight') || this.keys.has('d') || this.keys.has('D')) key += 1;
    return key;
  }

  pausePressed(): boolean {
    return this.keys.has('Escape') || this.keys.has('p') || this.keys.has('P');
  }

  dispose(): void {
    this.el.removeEventListener('pointerdown', this.onDown);
    window.removeEventListener('pointermove', this.onMove);
    window.removeEventListener('pointerup', this.onUp);
    window.removeEventListener('pointercancel', this.onUp);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    this.el.removeEventListener('touchmove', this.blockScroll);
  }

  private onDown = (ev: PointerEvent): void => {
    if (!this.enabled) return;
    const target = ev.target as HTMLElement | null;
    if (target?.closest('button, .panel, .menu, .sheet')) return;
    this.dragging = true;
    this.pointerActive = true;
    this.el.setPointerCapture?.(ev.pointerId);
    this.setFromClientX(ev.clientX);
  };

  private onMove = (ev: PointerEvent): void => {
    if (!this.dragging || !this.enabled) return;
    this.setFromClientX(ev.clientX);
  };

  private onUp = (): void => {
    this.dragging = false;
    this.pointerActive = false;
  };

  private onKeyDown = (ev: KeyboardEvent): void => {
    this.keys.add(ev.key);
    if (['ArrowLeft', 'ArrowRight', ' ', 'a', 'd', 'A', 'D'].includes(ev.key)) ev.preventDefault();
  };

  private onKeyUp = (ev: KeyboardEvent): void => {
    this.keys.delete(ev.key);
  };

  private blockScroll = (ev: TouchEvent): void => {
    ev.preventDefault();
  };

  private setFromClientX(clientX: number): void {
    const rect = this.el.getBoundingClientRect();
    const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNx = Math.max(-1, Math.min(1, nx));
  }
}
