/* Editor de anotações (fotos e plantas): caneta, linha, seta, círculo, retângulo, texto, foto-na-planta.
   Objetos são vetoriais (JSON) e ficam sempre editáveis; o export "achata" imagem + anotações. */
(function () {
  const TOOLS = ['hand', 'select', 'pen', 'line', 'arrow', 'rect', 'ellipse', 'text', 'photo', 'erase'];

  function baseUnit(w, h) { return Math.max(w, h) / 1000; }

  // ---------- desenho de objetos ----------
  function arrowHead(c, x1, y1, x2, y2, lw) {
    const a = Math.atan2(y2 - y1, x2 - x1), L = lw * 4.5 + 10, sp = 0.42;
    c.beginPath(); c.moveTo(x2, y2);
    c.lineTo(x2 - L * Math.cos(a - sp), y2 - L * Math.sin(a - sp));
    c.lineTo(x2 - L * Math.cos(a + sp), y2 - L * Math.sin(a + sp));
    c.closePath(); c.fill();
  }
  function wrapText(c, text, maxW) {
    const out = [];
    String(text).split('\n').forEach(par => {
      const words = par.split(' '); let line = '';
      words.forEach(w => {
        const t = line ? line + ' ' + w : w;
        if (c.measureText(t).width > maxW && line) { out.push(line); line = w; } else line = t;
      });
      out.push(line);
    });
    return out;
  }
  function textBox(c, o, bu) {
    const fs = (o.fs || 28) * bu; c.font = `700 ${fs}px Calibri, Carlito, Arial, sans-serif`;
    const lines = String(o.text || '').split('\n');
    let w = 0; lines.forEach(l => { w = Math.max(w, c.measureText(l).width); });
    return { x: o.x, y: o.y, w, h: lines.length * fs * 1.2, fs, lines };
  }
  function photoGeom(o, meta, bu) {
    const ar = meta && meta.img ? meta.img.height / meta.img.width : 0.75;
    const w = o.w, h = w * ar;
    return { x: o.x, y: o.y, w, h, bu };
  }
  function drawPhotoCallout(c, o, meta, bu) {
    const g = photoGeom(o, meta, bu), lw = (o.lw || 3) * bu, col = o.color || '#e11d48';
    const pad = 4 * bu;
    // seta do centro da caixa mais próxima ao ponto
    const cx = g.x + g.w / 2, cy = g.y + g.h / 2;
    let sx, sy; // ponto de partida na borda da caixa na direção do alvo
    const dx = o.tx - cx, dy = o.ty - cy;
    const k = Math.min((g.w / 2 + pad) / Math.max(Math.abs(dx), 1e-6), (g.h / 2 + pad) / Math.max(Math.abs(dy), 1e-6));
    if (k < 1) { sx = cx + dx * k; sy = cy + dy * k; c.strokeStyle = col; c.fillStyle = col; c.lineWidth = lw; c.lineCap = 'round';
      c.beginPath(); c.moveTo(sx, sy); c.lineTo(o.tx, o.ty); c.stroke(); arrowHead(c, sx, sy, o.tx, o.ty, lw); }
    // alvo
    c.beginPath(); c.arc(o.tx, o.ty, 7 * bu, 0, 6.2832); c.lineWidth = lw; c.strokeStyle = col; c.stroke();
    // caixa
    c.save(); c.shadowColor = 'rgba(0,0,0,.35)'; c.shadowBlur = 8 * bu; c.fillStyle = '#fff';
    c.fillRect(g.x - pad, g.y - pad, g.w + pad * 2, g.h + pad * 2 + (meta && meta.desc ? 0 : 0)); c.restore();
    if (meta && meta.img) c.drawImage(meta.img, g.x, g.y, g.w, g.h);
    else { c.fillStyle = '#ddd'; c.fillRect(g.x, g.y, g.w, g.h); }
    c.lineWidth = Math.max(bu, 1.5); c.strokeStyle = col; c.strokeRect(g.x - pad, g.y - pad, g.w + pad * 2, g.h + pad * 2);
    // selo numerado
    const r = 13 * bu, bx = g.x - pad, by = g.y - pad;
    c.beginPath(); c.arc(bx, by, r, 0, 6.2832); c.fillStyle = col; c.fill(); c.lineWidth = 2 * bu; c.strokeStyle = '#fff'; c.stroke();
    c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `700 ${r * 1.15}px Calibri, Carlito, Arial, sans-serif`;
    c.fillText(String(meta ? meta.n : '?'), bx, by + bu); c.textAlign = 'left'; c.textBaseline = 'alphabetic';
    // comentário sob a caixa
    if (meta && meta.desc) {
      const fs = 11 * bu; c.font = `600 ${fs}px Calibri, Carlito, Arial, sans-serif`;
      const lines = wrapText(c, meta.desc, g.w + pad * 2 - 8 * bu).slice(0, 3);
      const th = lines.length * fs * 1.2 + 8 * bu, ty = g.y + g.h + pad;
      c.fillStyle = 'rgba(255,255,255,.96)'; c.fillRect(g.x - pad, ty, g.w + pad * 2, th);
      c.strokeStyle = col; c.strokeRect(g.x - pad, ty, g.w + pad * 2, th);
      c.fillStyle = '#111'; c.textBaseline = 'top';
      lines.forEach((l, i) => c.fillText(l, g.x - pad + 4 * bu, ty + 4 * bu + i * fs * 1.2));
      c.textBaseline = 'alphabetic';
    }
  }
  function drawObj(c, o, bu, opts) {
    const lw = (o.lw || 3) * bu, col = o.color || '#e11d48';
    c.lineCap = 'round'; c.lineJoin = 'round'; c.strokeStyle = col; c.fillStyle = col; c.lineWidth = lw;
    switch (o.type) {
      case 'pen': {
        const p = o.pts; if (!p || p.length < 2) { if (p && p.length === 1) { c.beginPath(); c.arc(p[0][0], p[0][1], lw / 2, 0, 6.3); c.fill(); } break; }
        c.beginPath(); c.moveTo(p[0][0], p[0][1]);
        for (let i = 1; i < p.length - 1; i++) { const mx = (p[i][0] + p[i + 1][0]) / 2, my = (p[i][1] + p[i + 1][1]) / 2; c.quadraticCurveTo(p[i][0], p[i][1], mx, my); }
        c.lineTo(p[p.length - 1][0], p[p.length - 1][1]); c.stroke(); break;
      }
      case 'line': c.beginPath(); c.moveTo(o.x1, o.y1); c.lineTo(o.x2, o.y2); c.stroke(); break;
      case 'arrow': c.beginPath(); c.moveTo(o.x1, o.y1); c.lineTo(o.x2, o.y2); c.stroke(); arrowHead(c, o.x1, o.y1, o.x2, o.y2, lw); break;
      case 'rect': c.strokeRect(Math.min(o.x1, o.x2), Math.min(o.y1, o.y2), Math.abs(o.x2 - o.x1), Math.abs(o.y2 - o.y1)); break;
      case 'ellipse': {
        const cx = (o.x1 + o.x2) / 2, cy = (o.y1 + o.y2) / 2, rx = Math.abs(o.x2 - o.x1) / 2, ry = Math.abs(o.y2 - o.y1) / 2;
        c.beginPath(); c.ellipse(cx, cy, Math.max(rx, 1), Math.max(ry, 1), 0, 0, 6.2832); c.stroke(); break;
      }
      case 'text': {
        const b = textBox(c, o, bu); c.textBaseline = 'top';
        b.lines.forEach((l, i) => {
          c.lineWidth = b.fs * 0.22; c.strokeStyle = 'rgba(255,255,255,.95)'; c.strokeText(l, o.x, o.y + i * b.fs * 1.2);
          c.fillStyle = col; c.fillText(l, o.x, o.y + i * b.fs * 1.2);
        });
        c.textBaseline = 'alphabetic'; break;
      }
      case 'photo': drawPhotoCallout(c, o, opts && opts.photoMeta ? opts.photoMeta(o.pid) : null, bu); break;
    }
  }

  // ---------- hit test ----------
  function distSeg(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy;
    let t = l2 ? ((px - x1) * dx + (py - y1) * dy) / l2 : 0; t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
  }
  function bounds(c, o, bu, opts) {
    switch (o.type) {
      case 'pen': { let a = 1e9, b = 1e9, x = -1e9, y = -1e9; o.pts.forEach(p => { a = Math.min(a, p[0]); b = Math.min(b, p[1]); x = Math.max(x, p[0]); y = Math.max(y, p[1]); }); return [a, b, x, y]; }
      case 'line': case 'arrow': case 'rect': case 'ellipse': return [Math.min(o.x1, o.x2), Math.min(o.y1, o.y2), Math.max(o.x1, o.x2), Math.max(o.y1, o.y2)];
      case 'text': { const b = textBox(c, o, bu); return [b.x, b.y, b.x + b.w, b.y + b.h]; }
      case 'photo': { const g = photoGeom(o, opts.photoMeta ? opts.photoMeta(o.pid) : null, bu); return [Math.min(g.x, o.tx), Math.min(g.y, o.ty), Math.max(g.x + g.w, o.tx), Math.max(g.y + g.h, o.ty)]; }
    }
    return [0, 0, 0, 0];
  }
  function hit(c, o, px, py, tol, bu, opts) {
    const lw = (o.lw || 3) * bu / 2;
    switch (o.type) {
      case 'pen': for (let i = 1; i < o.pts.length; i++) if (distSeg(px, py, o.pts[i - 1][0], o.pts[i - 1][1], o.pts[i][0], o.pts[i][1]) <= tol + lw) return true; return o.pts.length === 1 && Math.hypot(px - o.pts[0][0], py - o.pts[0][1]) <= tol + lw;
      case 'line': case 'arrow': return distSeg(px, py, o.x1, o.y1, o.x2, o.y2) <= tol + lw;
      case 'rect': { const x1 = Math.min(o.x1, o.x2), x2 = Math.max(o.x1, o.x2), y1 = Math.min(o.y1, o.y2), y2 = Math.max(o.y1, o.y2);
        return distSeg(px, py, x1, y1, x2, y1) <= tol + lw || distSeg(px, py, x2, y1, x2, y2) <= tol + lw || distSeg(px, py, x2, y2, x1, y2) <= tol + lw || distSeg(px, py, x1, y2, x1, y1) <= tol + lw; }
      case 'ellipse': { const cx = (o.x1 + o.x2) / 2, cy = (o.y1 + o.y2) / 2, rx = Math.abs(o.x2 - o.x1) / 2 + 1e-6, ry = Math.abs(o.y2 - o.y1) / 2 + 1e-6;
        const nx = (px - cx) / rx, ny = (py - cy) / ry, d = Math.abs(Math.hypot(nx, ny) - 1); return d * Math.min(rx, ry) <= tol + lw; }
      case 'text': case 'photo': { const b = bounds(c, o, bu, opts);
        if (o.type === 'photo' && Math.hypot(px - o.tx, py - o.ty) <= tol * 1.5) return true;
        if (o.type === 'photo') { const g = photoGeom(o, opts.photoMeta ? opts.photoMeta(o.pid) : null, bu); return px >= g.x - tol && px <= g.x + g.w + tol && py >= g.y - tol && py <= g.y + g.h + tol; }
        return px >= b[0] - tol && px <= b[2] + tol && py >= b[1] - tol && py <= b[3] + tol; }
    }
    return false;
  }
  function moveObj(o, dx, dy) {
    switch (o.type) {
      case 'pen': o.pts.forEach(p => { p[0] += dx; p[1] += dy; }); break;
      case 'line': case 'arrow': case 'rect': case 'ellipse': o.x1 += dx; o.x2 += dx; o.y1 += dy; o.y2 += dy; break;
      case 'text': o.x += dx; o.y += dy; break;
      case 'photo': o.x += dx; o.y += dy; break; // alvo fica; caixa se move
    }
  }

  class Annotator {
    constructor(host, o) {
      this.host = host; this.o = o; this.img = o.img; this.objects = JSON.parse(JSON.stringify(o.objects || []));
      this.iw = this.img.naturalWidth || this.img.width; this.ih = this.img.naturalHeight || this.img.height; this.bu = baseUnit(this.iw, this.ih);
      this.tool = 'hand'; this.color = '#e11d48'; this.lw = 5; this.fs = 40; this.sel = -1;
      this.s = 1; this.tx = 0; this.ty = 0; this.pointers = new Map(); this.undo = []; this.redo = []; this.cur = null; this.drag = null; this.dirty = true;
      this.cv = document.createElement('canvas'); this.cv.style.cssText = 'width:100%;height:100%;display:block;touch-action:none;background:#2b2f36';
      host.innerHTML = ''; host.appendChild(this.cv); this.c = this.cv.getContext('2d');
      this._bind(); this._resize(); this.fit();
      this.ro = new ResizeObserver(() => { this._resize(); this.dirty = true; }); this.ro.observe(host);
      this._loop();
    }
    destroy() { this.dead = true; this.ro.disconnect(); }
    get opts() { return this.o; }
    _resize() {
      const r = this.host.getBoundingClientRect(), d = window.devicePixelRatio || 1;
      this.cw = Math.max(r.width, 10); this.ch = Math.max(r.height, 10);
      this.cv.width = Math.round(this.cw * d); this.cv.height = Math.round(this.ch * d); this.dpr = d;
    }
    fit() {
      const k = Math.min(this.cw / this.iw, this.ch / this.ih) * 0.98; this.s = k; this.minS = k * 0.5;
      this.tx = (this.cw - this.iw * k) / 2; this.ty = (this.ch - this.ih * k) / 2; this.dirty = true;
    }
    zoomBy(f, cx, cy) {
      cx = cx == null ? this.cw / 2 : cx; cy = cy == null ? this.ch / 2 : cy;
      const ns = Math.min(Math.max(this.s * f, this.minS || 0.05), 12 * (this.cw / this.iw) + 8);
      const k = ns / this.s; this.tx = cx - (cx - this.tx) * k; this.ty = cy - (cy - this.ty) * k; this.s = ns; this.dirty = true;
    }
    setTool(t) { this.tool = t; if (t !== 'select') this.sel = -1; this.dirty = true; this._emitSel(); }
    setColor(c) { this.color = c; if (this.sel >= 0) { this._push(); this.objects[this.sel].color = c; this._changed(); } this.dirty = true; }
    setWidth(w) { this.lw = w; if (this.sel >= 0) { const o = this.objects[this.sel]; this._push(); if (o.type === 'text') o.fs = w * 6; else if (o.type === 'photo') o.w = w * this.iw * 0.02; else o.lw = w; this._changed(); } else this.fs = w * 6; this.dirty = true; }
    toImg(sx, sy) { return [(sx - this.tx) / this.s, (sy - this.ty) / this.s]; }
    _pt(e) { const r = this.cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
    _push() { this.undo.push(JSON.stringify(this.objects)); if (this.undo.length > 80) this.undo.shift(); this.redo = []; }
    doUndo() { if (!this.undo.length) return; this.redo.push(JSON.stringify(this.objects)); this.objects = JSON.parse(this.undo.pop()); this.sel = -1; this._changed(); this._emitSel(); }
    doRedo() { if (!this.redo.length) return; this.undo.push(JSON.stringify(this.objects)); this.objects = JSON.parse(this.redo.pop()); this.sel = -1; this._changed(); this._emitSel(); }
    deleteSel() { if (this.sel < 0) return; this._push(); this.objects.splice(this.sel, 1); this.sel = -1; this._changed(); this._emitSel(); }
    clearAll() { this._push(); this.objects = []; this.sel = -1; this._changed(); this._emitSel(); }
    _changed() { this.dirty = true; if (this.o.onChange) this.o.onChange(this.objects); if (this.o.onHistory) this.o.onHistory(this.undo.length, this.redo.length); }
    _emitSel() { if (this.o.onSelect) this.o.onSelect(this.sel >= 0 ? this.objects[this.sel] : null); }
    addObject(ob) { this._push(); this.objects.push(ob); this.sel = this.objects.length - 1; this._changed(); this._emitSel(); }
    _tol() { return 16 / this.s; }
    _pick(x, y) {
      for (let i = this.objects.length - 1; i >= 0; i--) if (hit(this.c, this.objects[i], x, y, this._tol(), this.bu, this.o)) return i;
      return -1;
    }
    _handles(o) {
      switch (o.type) {
        case 'line': case 'arrow': return [['p1', o.x1, o.y1], ['p2', o.x2, o.y2]];
        case 'rect': case 'ellipse': return [['p1', o.x1, o.y1], ['p2', o.x2, o.y2], ['p3', o.x1, o.y2], ['p4', o.x2, o.y1]];
        case 'photo': { const g = photoGeom(o, this.o.photoMeta ? this.o.photoMeta(o.pid) : null, this.bu); return [['tip', o.tx, o.ty], ['size', g.x + g.w, g.y + g.h]]; }
        case 'text': { const b = textBox(this.c, o, this.bu); return [['fs', b.x + b.w, b.y + b.h]]; }
      }
      return [];
    }
    _bind() {
      const cv = this.cv;
      cv.addEventListener('pointerdown', e => this._down(e));
      cv.addEventListener('pointermove', e => this._move(e));
      cv.addEventListener('pointerup', e => this._up(e));
      cv.addEventListener('pointercancel', e => this._up(e));
      cv.addEventListener('wheel', e => { e.preventDefault(); const [x, y] = this._pt(e); this.zoomBy(e.deltaY < 0 ? 1.15 : 1 / 1.15, x, y); }, { passive: false });
    }
    _down(e) {
      e.preventDefault(); this.cv.setPointerCapture(e.pointerId);
      const p = this._pt(e); this.pointers.set(e.pointerId, p);
      if (this.pointers.size === 2) { // pinça: cancela qualquer desenho em andamento
        if (this.cur) { this.objects.pop(); this.cur = null; this.undo.pop(); }
        this.drag = null; const [a, b] = [...this.pointers.values()];
        this.pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), cx: (a[0] + b[0]) / 2, cy: (a[1] + b[1]) / 2 }; this.dirty = true; return;
      }
      if (this.pointers.size > 2) return;
      const [x, y] = this.toImg(p[0], p[1]);
      this.downAt = { sx: p[0], sy: p[1], t: Date.now(), moved: false };
      const T = this.tool;
      if (T === 'hand') { this.drag = { k: 'pan', sx: p[0], sy: p[1], tx: this.tx, ty: this.ty }; return; }
      if (T === 'select') {
        if (this.sel >= 0) { // alças
          const hs = this._handles(this.objects[this.sel]);
          for (const [n, hx, hy] of hs) if (Math.hypot(hx - x, hy - y) <= this._tol() * 1.4) { this._push(); this.drag = { k: 'h', n, lx: x, ly: y }; return; }
        }
        const i = this._pick(x, y);
        if (i >= 0) { const was = this.sel === i; this.sel = i; this._push(); this.drag = { k: 'move', lx: x, ly: y, was }; this._emitSel(); }
        else { this.sel = -1; this._emitSel(); this.drag = { k: 'pan', sx: p[0], sy: p[1], tx: this.tx, ty: this.ty }; }
        this.dirty = true; return;
      }
      if (T === 'erase') { const i = this._pick(x, y); if (i >= 0) { this._push(); this.objects.splice(i, 1); this._changed(); } this.drag = { k: 'erase' }; return; }
      if (T === 'text') { this.drag = { k: 'tap' }; return; }
      if (T === 'photo') { this.drag = { k: 'tap' }; return; }
      // formas
      this._push();
      const base = { color: this.color, lw: this.lw };
      if (T === 'pen') this.cur = Object.assign({ type: 'pen', pts: [[x, y]] }, base);
      else this.cur = Object.assign({ type: T, x1: x, y1: y, x2: x, y2: y }, base);
      this.objects.push(this.cur); this.drag = { k: 'draw' }; this.dirty = true;
    }
    _move(e) {
      if (!this.pointers.has(e.pointerId)) return;
      const p = this._pt(e); this.pointers.set(e.pointerId, p);
      if (this.downAt && Math.hypot(p[0] - this.downAt.sx, p[1] - this.downAt.sy) > 6) this.downAt.moved = true;
      if (this.pointers.size === 2 && this.pinch) {
        const [a, b] = [...this.pointers.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), cx = (a[0] + b[0]) / 2, cy = (a[1] + b[1]) / 2;
        this.tx += cx - this.pinch.cx; this.ty += cy - this.pinch.cy; this.zoomBy(d / this.pinch.d, cx, cy);
        this.pinch.d = d; this.pinch.cx = cx; this.pinch.cy = cy; this.dirty = true; return;
      }
      if (!this.drag) return;
      const [x, y] = this.toImg(p[0], p[1]), d = this.drag;
      if (d.k === 'pan') { this.tx = d.tx + (p[0] - d.sx); this.ty = d.ty + (p[1] - d.sy); this.dirty = true; }
      else if (d.k === 'draw') {
        const c = this.cur;
        if (c.type === 'pen') { const l = c.pts[c.pts.length - 1]; if (Math.hypot(x - l[0], y - l[1]) > 1.5 / this.s) c.pts.push([x, y]); }
        else { c.x2 = x; c.y2 = y; if (e.shiftKey && (c.type === 'line' || c.type === 'arrow')) { if (Math.abs(x - c.x1) > Math.abs(y - c.y1)) c.y2 = c.y1; else c.x2 = c.x1; } }
        this.dirty = true;
      } else if (d.k === 'move') { moveObj(this.objects[this.sel], x - d.lx, y - d.ly); d.lx = x; d.ly = y; d.did = true; this._changed(); }
      else if (d.k === 'h') {
        const o = this.objects[this.sel];
        if (d.n === 'p1') { o.x1 = x; o.y1 = y; } else if (d.n === 'p2') { o.x2 = x; o.y2 = y; }
        else if (d.n === 'p3') { o.x1 = x; o.y2 = y; } else if (d.n === 'p4') { o.x2 = x; o.y1 = y; }
        else if (d.n === 'tip') { o.tx = x; o.ty = y; } else if (d.n === 'size') { o.w = Math.max(40 * this.bu, x - o.x); }
        else if (d.n === 'fs') { const n = String(o.text || '').split('\n').length; o.fs = Math.max(6, (y - o.y) / (n * 1.2 * this.bu)); }
        this._changed();
      } else if (d.k === 'erase') { const i = this._pick(x, y); if (i >= 0) { this._push(); this.objects.splice(i, 1); this._changed(); } }
    }
    async _up(e) {
      if (!this.pointers.has(e.pointerId)) return;
      const p = this.pointers.get(e.pointerId); this.pointers.delete(e.pointerId);
      if (this.pinch && this.pointers.size < 2) { this.pinch = null; this.drag = null; return; }
      const d = this.drag; this.drag = null; if (!d) return;
      const [x, y] = this.toImg(p[0], p[1]);
      if (d.k === 'draw') {
        const c = this.cur; this.cur = null;
        const tiny = c.type === 'pen' ? c.pts.length < 2 && !false : Math.hypot(c.x2 - c.x1, c.y2 - c.y1) < 6 / this.s;
        if (c.type === 'pen' && c.pts.length < 2) c.pts.push([c.pts[0][0] + 0.01, c.pts[0][1]]);
        if (tiny && c.type !== 'pen') { this.objects.pop(); this.undo.pop(); } else this._changed();
        this.dirty = true;
      } else if (d.k === 'move') {
        if (!d.did) { this.undo.pop(); const o = this.objects[this.sel]; if (d.was && o && (o.type === 'text') && !this.downAt.moved) this._editText(o); }
        else this._changed();
      } else if (d.k === 'h') this._changed();
      else if (d.k === 'tap' && this.downAt && !this.downAt.moved) {
        if (this.tool === 'text') {
          const txt = await this.o.askText('', 'Texto'); if (txt) { this.addObject({ type: 'text', x, y, text: txt, fs: this.fs, color: this.color }); if (this.o.onTool) this.o.onTool('select'); }
        } else if (this.tool === 'photo' && this.o.onPhotoRequest) {
          const pid = await this.o.onPhotoRequest([x, y]);
          if (pid) {
            const meta = this.o.photoMeta ? this.o.photoMeta(pid) : null, ar = meta && meta.img ? meta.img.height / meta.img.width : 0.75;
            const w = this.iw * 0.11, h = w * ar, m = 24 * this.bu, strip = 60 * this.bu;
            let bx = x + w * 0.3, by = y - h - w * 0.3;
            if (by < m + 16 * this.bu) by = y + w * 0.3;
            if (bx + w > this.iw - m) bx = x - w - w * 0.3;
            bx = Math.min(Math.max(bx, m), this.iw - w - m); by = Math.min(Math.max(by, m + 16 * this.bu), this.ih - h - strip - m);
            this.addObject({ type: 'photo', pid, tx: x, ty: y, x: bx, y: by, w, color: this.color, lw: Math.max(this.lw, 3) }); if (this.o.onTool) this.o.onTool('select');
          }
        }
      }
      this.dirty = true;
    }
    async _editText(o) { const t = await this.o.askText(o.text, 'Editar texto'); if (t != null && t !== o.text) { this._push(); o.text = t || o.text; this._changed(); } }
    async editSelected() { const o = this.objects[this.sel]; if (o && o.type === 'text') await this._editText(o); }
    _loop() {
      if (this.dead) return;
      if (this.dirty) { this.dirty = false; this._draw(); }
      requestAnimationFrame(() => this._loop());
    }
    refresh() { this.dirty = true; }
    _draw() {
      const c = this.c, d = this.dpr;
      c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, this.cv.width, this.cv.height);
      c.setTransform(d * this.s, 0, 0, d * this.s, d * this.tx, d * this.ty);
      c.imageSmoothingQuality = 'high';
      c.drawImage(this.img, 0, 0, this.iw, this.ih);
      this.objects.forEach(o => { c.save(); drawObj(c, o, this.bu, this.o); c.restore(); });
      if (this.sel >= 0 && this.objects[this.sel]) { // seleção
        const o = this.objects[this.sel], b = bounds(c, o, this.bu, this.o), pad = 6 / this.s;
        c.save(); c.setLineDash([6 / this.s, 4 / this.s]); c.lineWidth = 1.5 / this.s; c.strokeStyle = '#2563eb';
        c.strokeRect(b[0] - pad, b[1] - pad, b[2] - b[0] + 2 * pad, b[3] - b[1] + 2 * pad); c.setLineDash([]);
        this._handles(o).forEach(([n, hx, hy]) => { c.beginPath(); c.arc(hx, hy, 9 / this.s, 0, 6.3); c.fillStyle = '#fff'; c.fill(); c.lineWidth = 2 / this.s; c.stroke(); });
        c.restore();
      }
    }
    // Imagem final (anotações incorporadas) em resolução da base, limitada a maxSide
    toCanvas(maxSide) { return Annotator.render(this.img, this.objects, this.o, maxSide); }
  }

  // Render estático (usado também no export sem abrir o editor)
  Annotator.render = function (img, objects, opts, maxSide) {
    const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
    const k = maxSide ? Math.min(1, maxSide / Math.max(iw, ih)) : 1;
    const cv = document.createElement('canvas'); cv.width = Math.round(iw * k); cv.height = Math.round(ih * k);
    const c = cv.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, cv.width, cv.height);
    c.scale(k, k); c.drawImage(img, 0, 0, iw, ih);
    const bu = baseUnit(iw, ih);
    (objects || []).forEach(o => { c.save(); drawObj(c, o, bu, opts || {}); c.restore(); });
    return cv;
  };
  window.Annotator = Annotator;
})();
