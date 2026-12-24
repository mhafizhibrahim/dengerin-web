// Motion shared by the themes gallery and detail pages. Ported from the main
// site's hero warp, karaoke sweep, pointer-follow glow and scroll entrance.

const $ = (s, root = document) => root.querySelector(s);
const $$ = (s, root = document) => [...root.querySelectorAll(s)];
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

function heroArt() {
  const c = document.createElement("canvas"); c.width = c.height = 512;
  const g = c.getContext("2d");
  g.fillStyle = "#2a0407"; g.fillRect(0, 0, 512, 512);
  const blob = (x, y, r, col) => {
    const gr = g.createRadialGradient(x * 512, y * 512, 0, x * 512, y * 512, r * 512);
    gr.addColorStop(0, col); gr.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = gr; g.fillRect(0, 0, 512, 512);
  };
  blob(0.28, 0.32, 0.5, "#ff1a2b");
  blob(0.78, 0.26, 0.38, "#ff8a1f");
  blob(0.62, 0.82, 0.42, "#ff3d7f");
  blob(0.12, 0.86, 0.36, "#4a0c33");
  blob(0.52, 0.5, 0.16, "#ffd2a6");
  blob(0.9, 0.7, 0.3, "#b3122a");
  return c;
}

const VS = "attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}";
const FS = `precision mediump float;
uniform sampler2D tex;uniform vec2 res;uniform float t,sat,still;
vec2 rot(vec2 v,float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c)*v;}
vec3 layer(vec2 uv,float sp,float sc,float ph){
  vec2 q=rot(uv-.5,t*sp+ph)*sc;
  q+=.09*vec2(sin(q.y*4.+t*.7+ph),cos(q.x*3.5-t*.6+ph));
  return texture2D(tex,q+.5,4.5).rgb;}
void main(){
  vec2 uv=gl_FragCoord.xy/res;float asp=res.x/res.y;
  vec2 u=vec2((uv.x-.5)*max(asp,1.)+.5,(uv.y-.5)*max(1./asp,1.)+.5);
  vec3 c;
  if(still>.5){c=texture2D(tex,(u-.5)*.86+.5+vec2(sin(t*.1),cos(t*.13))*.02,3.).rgb;}
  else{c=layer(u,.05,1.1,0.)*.45+layer(u,-.035,.75,2.1)*.35+layer(u,.022,1.6,4.2)*.2;}
  float l=dot(c,vec3(.299,.587,.114));c=mix(vec3(l),c,sat);
  float v=smoothstep(1.25,.25,length(uv-.5));c*=mix(.55,1.,v);
  gl_FragColor=vec4(c,1.);}`;

function makeWarp(canvas, source, opts = {}) {
  const gl = canvas.getContext("webgl", { antialias: false, alpha: false, preserveDrawingBuffer: false, powerPreference: "low-power" });
  if (!gl) {
    canvas.style.background = "radial-gradient(circle at 30% 30%, #ff2433, #3a0610 70%)";
    canvas.classList.add("is-ready");
    return;
  }
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const pr = gl.createProgram();
  gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return;
  gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(pr, "p"); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
  gl.generateMipmap(gl.TEXTURE_2D);
  const U = (n) => gl.getUniformLocation(pr, n);
  const uRes = U("res"), uT = U("t"), uSat = U("sat"), uStill = U("still");
  const state = { sat: opts.sat ?? 1.25, still: 0, visible: true, t0: performance.now() - 20000, raf: 0 };
  const scale = opts.scale ?? 0.14;
  const draw = (now) => {
    gl.uniform2f(uRes, canvas.width, canvas.height);
    gl.uniform1f(uT, (now - state.t0) / 1000 * (opts.speed ?? 1.4));
    gl.uniform1f(uSat, state.sat); gl.uniform1f(uStill, state.still);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  const resize = () => {
    const r = canvas.getBoundingClientRect();
    canvas.width = Math.max(32, Math.round(r.width * scale));
    canvas.height = Math.max(32, Math.round(r.height * scale));
    gl.viewport(0, 0, canvas.width, canvas.height);
    draw(performance.now());
  };
  let last = 0;
  const loop = (now) => {
    state.raf = 0;
    if (!state.visible || document.hidden) return;
    if (now - last > 1000 / 30) { draw(now); last = now; }
    state.raf = requestAnimationFrame(loop);
  };
  const start = () => { if (!reduced && !state.raf) state.raf = requestAnimationFrame(loop); };
  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver((es) => { state.visible = es[0].isIntersecting; if (state.visible) start(); }).observe(canvas);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) start(); });
  resize(); start();
  requestAnimationFrame(() => canvas.classList.add("is-ready"));
}

function initHero() {
  const canvas = $('[data-warp="hero"]');
  if (canvas) makeWarp(canvas, heroArt(), { sat: 1.25, scale: 0.14, speed: 1.4 });

  const kws = $$(".hero__title.karaoke .kw");
  if (reduced) kws.forEach((w) => w.style.setProperty("--p", 1.2));
  else {
    const per = 360, start = performance.now() + 450;
    const step = (now) => {
      let done = true;
      kws.forEach((w, i) => {
        const p = Math.max(0, Math.min(1.2, (now - start - i * per) / (per * 1.15)));
        if (p < 1.2) done = false;
        w.style.setProperty("--p", p.toFixed(3));
      });
      if (!done) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
}

function initGlow() {
  let cards = $$("[data-glow]");
  if (reduced || !matchMedia("(hover: hover)").matches) return () => {};
  let mx = -1e4, my = -1e4, raf = 0, idle = 0;
  const tick = () => {
    raf = 0; let moving = false;
    for (const el of cards) {
      const r = el.getBoundingClientRect();
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const prox = 64;
      const inside = mx > r.left - prox && mx < r.right + prox && my > r.top - prox && my < r.bottom + prox;
      const dead = Math.hypot(mx - cx, my - cy) < 0.5 * Math.min(r.width, r.height) * 0.01;
      el.style.setProperty("--active", inside && !dead ? 1 : 0);
      if (!inside) continue;
      const cur = el._a ?? 0;
      const target = (180 * Math.atan2(my - cy, mx - cx)) / Math.PI + 90;
      const diff = ((target - cur + 540) % 360) - 180;
      const next = cur + diff * 0.14;
      el._a = next; el.style.setProperty("--start", next.toFixed(2));
      if (Math.abs(diff) > 0.3) moving = true;
    }
    if (moving || ++idle < 4) raf = requestAnimationFrame(tick);
  };
  const poke = () => { idle = 0; if (!raf) raf = requestAnimationFrame(tick); };
  document.addEventListener("pointermove", (e) => { mx = e.clientX; my = e.clientY; poke(); }, { passive: true });
  addEventListener("scroll", poke, { passive: true });
  return () => { cards = $$("[data-glow]"); poke(); };
}

function initRise() {
  if (reduced || !("IntersectionObserver" in window)) return () => {};
  const io = new IntersectionObserver((es) => es.forEach((e) => {
    if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); }
  }), { rootMargin: "0px 0px -8% 0px" });
  const observe = (root = document) => {
    $$("[data-rise]:not(.in)", root).forEach((el) => { el.classList.add("rise"); io.observe(el); });
  };
  observe();
  return observe;
}

function initMarquee() {
  const el = $(".marquee3d");
  if (!el || reduced || !("IntersectionObserver" in window)) return;
  const sync = () => el.classList.toggle("is-paused", document.hidden || !el.dataset.visible);
  new IntersectionObserver((es) => { el.dataset.visible = String(es[0].isIntersecting); sync(); }).observe(el);
  document.addEventListener("visibilitychange", sync);
  sync();
}

export function initMotion() {
  initHero();
  initMarquee();
  return { refreshGlow: initGlow(), observeRise: initRise() };
}
