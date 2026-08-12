const AudioFX = (() => {
  let ctx = null;

  function ensure() {
    if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  }

  function noiseBuffer(ac, duration) {
    const len = Math.max(1, Math.floor(ac.sampleRate * duration));
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  /**
   * Hit: metallic strike — inharmonic partials + strike transient
   * (bell / steel-tap character, not a beep)
   */
  function hit() {
    const ac = ensure();
    const t0 = ac.currentTime;

    // Strike transient (pick / metal contact)
    const strike = ac.createBufferSource();
    strike.buffer = noiseBuffer(ac, 0.04);
    const strikeHp = ac.createBiquadFilter();
    strikeHp.type = "highpass";
    strikeHp.frequency.value = 2500;
    const strikeBp = ac.createBiquadFilter();
    strikeBp.type = "bandpass";
    strikeBp.frequency.value = 5500;
    strikeBp.Q.value = 2.2;
    const strikeG = ac.createGain();
    strikeG.gain.setValueAtTime(0.0001, t0);
    strikeG.gain.exponentialRampToValueAtTime(0.22, t0 + 0.001);
    strikeG.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.035);
    strike.connect(strikeHp);
    strikeHp.connect(strikeBp);
    strikeBp.connect(strikeG);
    strikeG.connect(ac.destination);
    strike.start(t0);
    strike.stop(t0 + 0.04);

    // Inharmonic metal partials (approx steel / bell ratios)
    const partials = [
      { f: 1680, g: 0.14, d: 0.22, type: "sine" },
      { f: 2460, g: 0.1, d: 0.18, type: "sine" },
      { f: 3510, g: 0.07, d: 0.14, type: "triangle" },
      { f: 4620, g: 0.045, d: 0.1, type: "sine" },
      { f: 980, g: 0.05, d: 0.12, type: "sine" },
    ];

    for (const p of partials) {
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = p.type;
      osc.frequency.setValueAtTime(p.f, t0);
      // Slight pitch settle = metal flex
      osc.frequency.exponentialRampToValueAtTime(p.f * 0.96, t0 + p.d);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(p.g, t0 + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + p.d);
      osc.connect(g);
      g.connect(ac.destination);
      osc.start(t0);
      osc.stop(t0 + p.d + 0.02);
    }

    // FM clang layer for metallic edge
    const car = ac.createOscillator();
    const mod = ac.createOscillator();
    const modG = ac.createGain();
    const carG = ac.createGain();
    car.type = "sine";
    mod.type = "sine";
    car.frequency.setValueAtTime(2100, t0);
    mod.frequency.setValueAtTime(3100, t0);
    modG.gain.setValueAtTime(900, t0);
    modG.gain.exponentialRampToValueAtTime(40, t0 + 0.12);
    carG.gain.setValueAtTime(0.0001, t0);
    carG.gain.exponentialRampToValueAtTime(0.09, t0 + 0.002);
    carG.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.14);
    mod.connect(modG);
    modG.connect(car.frequency);
    car.connect(carG);
    carG.connect(ac.destination);
    mod.start(t0);
    car.start(t0);
    mod.stop(t0 + 0.15);
    car.stop(t0 + 0.15);
  }

  /** Miss: short pistol gunshot */
  function miss() {
    const ac = ensure();
    const t0 = ac.currentTime;

    const crack = ac.createBufferSource();
    crack.buffer = noiseBuffer(ac, 0.07);
    const hp = ac.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 1600;
    const bp = ac.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = 4200;
    bp.Q.value = 0.8;
    const cg = ac.createGain();
    cg.gain.setValueAtTime(0.0001, t0);
    cg.gain.exponentialRampToValueAtTime(0.3, t0 + 0.0015);
    cg.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.055);
    crack.connect(hp);
    hp.connect(bp);
    bp.connect(cg);
    cg.connect(ac.destination);
    crack.start(t0);
    crack.stop(t0 + 0.07);

    const body = ac.createOscillator();
    const bg = ac.createGain();
    body.type = "sine";
    body.frequency.setValueAtTime(200, t0);
    body.frequency.exponentialRampToValueAtTime(50, t0 + 0.08);
    bg.gain.setValueAtTime(0.0001, t0);
    bg.gain.exponentialRampToValueAtTime(0.14, t0 + 0.002);
    bg.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.1);
    body.connect(bg);
    bg.connect(ac.destination);
    body.start(t0);
    body.stop(t0 + 0.11);

    const snap = ac.createOscillator();
    const sg = ac.createGain();
    snap.type = "triangle";
    snap.frequency.setValueAtTime(420, t0);
    snap.frequency.exponentialRampToValueAtTime(110, t0 + 0.045);
    sg.gain.setValueAtTime(0.0001, t0);
    sg.gain.exponentialRampToValueAtTime(0.08, t0 + 0.001);
    sg.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.055);
    snap.connect(sg);
    sg.connect(ac.destination);
    snap.start(t0);
    snap.stop(t0 + 0.06);
  }

  function start() {
    const ac = ensure();
    const t0 = ac.currentTime;
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(660, t0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.06, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.12);
    osc.connect(g);
    g.connect(ac.destination);
    osc.start(t0);
    osc.stop(t0 + 0.14);
  }

  function end() {
    const ac = ensure();
    const t0 = ac.currentTime;
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(520, t0);
    osc.frequency.exponentialRampToValueAtTime(260, t0 + 0.18);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.055, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.22);
    osc.connect(g);
    g.connect(ac.destination);
    osc.start(t0);
    osc.stop(t0 + 0.24);
  }

  return { hit, miss, start, end };
})();
