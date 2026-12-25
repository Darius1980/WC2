// Dedos, ratón y teclado.
export class Input {
  constructor(cv, box, R, G, h) {
    Object.assign(this, { cv, box, R, G, h, boxMode: false, pts: new Map(), keys: new Set(), vx: 0, vz: 0, tapT: 0 });
    cv.addEventListener('pointerdown', e => this.down(e));
    cv.addEventListener('pointermove', e => this.move(e));
    for (const k of ['pointerup', 'pointercancel']) cv.addEventListener(k, e => this.up(e, k === 'pointercancel'));
    cv.addEventListener('contextmenu', e => e.preventDefault());
    cv.addEventListener('wheel', e => { e.preventDefault(); if (h.active()) this.zoom(Math.exp(e.deltaY * 0.0012), e.clientX, e.clientY); }, { passive: false });
    addEventListener('keydown', e => { if (!e.metaKey && !e.ctrlKey) this.keys.add(e.key.toLowerCase()); });
    addEventListener('keyup', e => this.keys.delete(e.key.toLowerCase()));
    // Si un aviso u otra ventana se queda con el «soltar», no debe quedar ningún puntero fantasma:
    // con uno de más, cada arrastre se toma por un pellizco y las órdenes no salen.
    addEventListener('blur', () => { this.keys.clear(); this.reset(); });
    document.addEventListener('visibilitychange', () => this.reset());
    cv.addEventListener('lostpointercapture', e => { if (this.pts.has(e.pointerId)) this.up(e, true); });
    for (const k of ['pointerup', 'pointercancel']) addEventListener(k, e => { if (e.target !== cv && this.pts.has(e.pointerId)) this.up(e, true); });
    for (const g of ['gesturestart', 'gesturechange', 'dblclick']) document.addEventListener(g, e => e.preventDefault(), { passive: false });
  }
  reset() { this.pts.clear(); clearTimeout(this.hold); this.stopBox(); this.did = null; this.vx = this.vz = 0; }
  zoom(f, x, y) {
    const { R } = this, a = R.toGround(x, y);
    R.look.d *= f; R.aim();
    const b = R.toGround(x, y); R.look.x += a[0] - b[0]; R.look.z += a[1] - b[1]; R.aim();
  }
  down(e) {
    this.h.unlock();
    if (!this.h.active()) return this.reset();
    if (e.pointerType === 'mouse' || e.isPrimary) this.reset();              // empieza un gesto nuevo: lo anterior ya no cuenta
    try { this.cv.setPointerCapture(e.pointerId); } catch { /* puntero sintético */ }
    const p = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now(), mouse: e.pointerType === 'mouse', btn: e.button };
    this.pts.set(e.pointerId, p);
    this.vx = this.vz = 0;
    clearTimeout(this.hold);
    if (this.pts.size > 1) { this.stopBox(); this.did = 'pinch'; return; }
    this.did = null;
    const P = this.G.placing;
    if (P) {
      if (p.mouse && (p.btn === 2 || !P.set)) return;                        // arrastrar mueve el mapa; un clic coloca
      const [gx, gy] = this.R.toGround(p.x, p.y);
      if (gx > P.tx - 1 && gx < P.tx + P.s + 1 && gy > P.ty - 1 && gy < P.ty + P.s + 1) { p.ghost = [gx - P.tx - P.s / 2, gy - P.ty - P.s / 2]; }
    } else if (p.btn <= 0 && !this.boxMode) this.hold = setTimeout(() => { if (this.pts.size === 1 && !this.did) {
      // Mantener pulsado: con alguien elegido es una orden; sin nadie, empieza el marco
      if (this.G.canOrder()) { this.did = 'order'; this.G.tapAt(p.x, p.y, true); navigator.vibrate?.(25); return; }
      if (p.mouse) return;
      this.did = 'box'; this.drawBox(p); navigator.vibrate?.(15); } }, 380);
  }
  move(e) {
    const p = this.pts.get(e.pointerId), P = this.G.placing;
    if (!p) { if (P && !P.set && e.pointerType === 'mouse' && this.h.active()) this.G.movePlacing(...this.R.toGround(e.clientX, e.clientY)); return; }
    if (!this.h.active() || (e.pointerType === 'mouse' && !e.buttons)) return this.reset();      // se soltó fuera
    const R = this.R;
    if (this.pts.size === 2) {
      const [a, b] = [...this.pts.values()], d0 = Math.hypot(a.x - b.x, a.y - b.y), m0 = [(a.x + b.x) / 2, (a.y + b.y) / 2], g0 = R.toGround(...m0);
      p.x = e.clientX; p.y = e.clientY;
      const d1 = Math.hypot(a.x - b.x, a.y - b.y), m1 = [(a.x + b.x) / 2, (a.y + b.y) / 2];
      if (d1 > 10) R.look.d *= d0 / d1;
      R.aim();
      const g1 = R.toGround(...m1); R.look.x += g0[0] - g1[0]; R.look.z += g0[1] - g1[1]; R.aim();
      return;
    }
    if (!this.did && Math.hypot(e.clientX - p.x0, e.clientY - p.y0) > (p.mouse ? (p.btn === 2 ? 10 : 5) : 11)) {
      clearTimeout(this.hold);
      this.did = p.ghost ? 'ghost' : this.boxMode || (p.mouse && p.btn === 0 && !this.G.placing) ? 'box' : 'pan';
    }
    if (this.did === 'pan') {
      const a = R.toGround(p.x, p.y), b = R.toGround(e.clientX, e.clientY), dt = Math.max(8, performance.now() - (p.lt || 0));
      const dx = a[0] - b[0], dz = a[1] - b[1];
      R.look.x += dx; R.look.z += dz; R.aim();
      this.vx = this.vx * 0.6 + (dx / dt) * 400; this.vz = this.vz * 0.6 + (dz / dt) * 400; p.lt = performance.now();
    } else if (this.did === 'ghost') { const [gx, gy] = R.toGround(e.clientX, e.clientY); this.G.movePlacing(gx - p.ghost[0], gy - p.ghost[1]); }
    p.x = e.clientX; p.y = e.clientY;
    if (this.did === 'box') this.drawBox(p);
  }
  up(e, cancel) {
    const p = this.pts.get(e.pointerId);
    this.pts.delete(e.pointerId); clearTimeout(this.hold);
    if (!p) return;
    if (this.did === 'box') { this.stopBox(); if (!cancel && this.h.active()) { if (Math.hypot(p.x - p.x0, p.y - p.y0) > 12) this.G.boxSelect(p.x0, p.y0, p.x, p.y); else this.h.endBox(); } return; }
    if (this.did === 'ghost') { if (this.G.placing) this.G.fixPlacing(); return; }
    if (this.did === 'pan') { if (performance.now() - (p.lt || 0) > 70) this.vx = this.vz = 0; return; }
    if (this.did || cancel || !this.h.active()) return;
    const now = performance.now(), dbl = now - this.tapT < 330 && Math.hypot(p.x - this.lx, p.y - this.ly) < 30;
    this.tapT = now; this.lx = p.x; this.ly = p.y;
    if (p.mouse && p.btn === 2) return this.G.placing ? this.G.endPlacing() : this.G.tapAt(p.x, p.y, true);
    if (p.btn > 0) return;
    if (now - p.t > 380 && !this.boxMode && this.G.canOrder()) return this.G.tapAt(p.x, p.y, true);      // equipo lento: se soltó antes de que saltara el aviso
    if (dbl && !this.G.placing && this.G.sameType(p.x, p.y)) return;
    this.G.tapAt(p.x, p.y);
  }
  drawBox(p) { const s = this.box.style; s.display = 'block'; s.left = Math.min(p.x, p.x0) + 'px'; s.top = Math.min(p.y, p.y0) + 'px'; s.width = Math.max(14, Math.abs(p.x - p.x0)) + 'px'; s.height = Math.max(14, Math.abs(p.y - p.y0)) + 'px'; }
  stopBox() { this.box.style.display = 'none'; }
  update(dt) {
    const L = this.R.look, k = this.keys, v = L.d * 0.9 * dt;
    if (k.has('a') || k.has('arrowleft')) L.x -= v; if (k.has('d') || k.has('arrowright')) L.x += v;
    if (k.has('w') || k.has('arrowup')) L.z -= v; if (k.has('s') || k.has('arrowdown')) L.z += v;
    if (!this.pts.size && (Math.abs(this.vx) + Math.abs(this.vz) > 0.2)) { L.x += this.vx * dt; L.z += this.vz * dt; const f = Math.exp(-dt * 5); this.vx *= f; this.vz *= f; }
  }
}
