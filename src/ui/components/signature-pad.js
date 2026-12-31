/**
 * Signature pad - Draw a signature with finger, pen or mouse
 */

const INK = '#1b1e25';

export class SignaturePad {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {() => void} [onChange]
   */
  constructor(canvas, onChange = () => {}) {
    this.canvas = canvas;
    this.context = canvas.getContext('2d');
    this.onChange = onChange;
    this.strokes = [];
    this.current = null;

    canvas.style.touchAction = 'none';
    canvas.addEventListener('pointerdown', (event) => this.start(event));
    canvas.addEventListener('pointermove', (event) => this.move(event));
    ['pointerup', 'pointercancel'].forEach((name) => {
      canvas.addEventListener(name, () => this.end());
    });

    // Turning the tablet must not lose the signature: strokes are redrawn.
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(canvas);
  }

  /** A stray tap is not a signature. */
  isEmpty() {
    const length = this.strokes.reduce((total, stroke) => total + stroke.reduce((sum, point, i) => (
      i ? sum + Math.hypot(point.x - stroke[i - 1].x, point.y - stroke[i - 1].y) : 0
    ), 0), 0);
    return length < 40;
  }

  clear() {
    this.strokes = [];
    this.draw();
    this.onChange();
  }

  toBlob() {
    return new Promise((resolve) => { this.canvas.toBlob(resolve, 'image/png'); });
  }

  position(event) {
    const box = this.canvas.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  }

  start(event) {
    event.preventDefault();
    this.canvas.setPointerCapture(event.pointerId);
    this.current = [this.position(event)];
    this.strokes.push(this.current);
  }

  move(event) {
    if (!this.current) return;
    this.current.push(this.position(event));
    this.draw();
  }

  end() {
    if (!this.current) return;
    this.current = null;
    this.onChange();
  }

  resize() {
    const scale = window.devicePixelRatio || 1;
    this.canvas.width = this.canvas.clientWidth * scale;
    this.canvas.height = this.canvas.clientHeight * scale;
    this.context.setTransform(scale, 0, 0, scale, 0, 0);
    this.draw();
  }

  draw() {
    const { context, canvas } = this;
    context.clearRect(0, 0, canvas.clientWidth, canvas.clientHeight);
    context.lineWidth = 2.2;
    context.lineCap = 'round';
    context.lineJoin = 'round';
    context.strokeStyle = INK;
    this.strokes.forEach((stroke) => {
      context.beginPath();
      stroke.forEach((point, i) => (i ? context.lineTo(point.x, point.y) : context.moveTo(point.x, point.y)));
      context.stroke();
    });
  }
}
