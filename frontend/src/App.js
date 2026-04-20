import React, { useState, useEffect, useRef, useCallback } from 'react';
import './index.css';
import './App.css';

/* ─────────────────────────────────────────────────────────────── */
const CIRC = 2 * Math.PI * 52; // SVG ring circumference

/* ═══════════════════════════════════════════════════════════════
   AURORA CANVAS  — animated plasma/orb background
   ═══════════════════════════════════════════════════════════════ */
function AuroraCanvas() {
  const ref = useRef(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx    = canvas.getContext('2d');
    let   animId, t = 0;

    const resize = () => {
      canvas.width  = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const ORBS = [
      { xFn: t => 0.25 + Math.sin(t * 0.28) * 0.18, yFn: t => 0.22 + Math.cos(t * 0.2) * 0.18, r: 0.44, c: [80, 60, 200] },
      { xFn: t => 0.72 + Math.cos(t * 0.22) * 0.14, yFn: t => 0.48 + Math.sin(t * 0.3) * 0.22,  r: 0.38, c: [150, 60, 220] },
      { xFn: t => 0.48 + Math.sin(t * 0.35) * 0.28, yFn: t => 0.82 + Math.cos(t * 0.18) * 0.09, r: 0.32, c: [232, 180, 80] },
      { xFn: t => 0.15 + Math.cos(t * 0.15) * 0.08, yFn: t => 0.65 + Math.sin(t * 0.25) * 0.2,  r: 0.28, c: [60, 140, 200] },
    ];

    const draw = () => {
      t += 0.004;
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      ORBS.forEach(orb => {
        const cx = orb.xFn(t) * canvas.width;
        const cy = orb.yFn(t) * canvas.height;
        const R  = orb.r * Math.max(canvas.width, canvas.height);
        const g  = ctx.createRadialGradient(cx, cy, 0, cx, cy, R);
        g.addColorStop(0,   `rgba(${orb.c},0.13)`);
        g.addColorStop(0.5, `rgba(${orb.c},0.06)`);
        g.addColorStop(1,   `rgba(${orb.c},0)`);
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      });

      animId = requestAnimationFrame(draw);
    };
    draw();

    return () => { cancelAnimationFrame(animId); window.removeEventListener('resize', resize); };
  }, []);

  return <canvas ref={ref} className="aurora-canvas" />;
}

/* ═══════════════════════════════════════════════════════════════
   PARTICLE SYSTEM  — cursor-reactive constellation
   ═══════════════════════════════════════════════════════════════ */
function ParticleSystem() {
  const ref   = useRef(null);
  const mouse = useRef({ x: -9999, y: -9999 });

  useEffect(() => {
    const canvas = ref.current;
    const ctx    = canvas.getContext('2d');
    let   animId;

    const resize = () => { canvas.width = window.innerWidth; canvas.height = window.innerHeight; };
    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('mousemove', e => { mouse.current = { x: e.clientX, y: e.clientY }; });

    const pts = Array.from({ length: 85 }, () => ({
      x: Math.random() * window.innerWidth,
      y: Math.random() * window.innerHeight,
      vx: (Math.random() - 0.5) * 0.25,
      vy: (Math.random() - 0.5) * 0.25,
      r:  Math.random() * 1.1 + 0.35,
      a:  Math.random() * 0.22 + 0.04,
    }));

    const draw = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const { x: mx, y: my } = mouse.current;

      pts.forEach((p, i) => {
        /* Mouse repulsion */
        const dx = p.x - mx, dy = p.y - my;
        const d  = Math.sqrt(dx * dx + dy * dy);
        if (d < 130) {
          const f = (130 - d) / 130;
          p.vx += (dx / d) * f * 0.9;
          p.vy += (dy / d) * f * 0.9;
        }
        p.vx *= 0.96; p.vy *= 0.96;
        p.vx += (Math.random() - 0.5) * 0.018;
        p.vy += (Math.random() - 0.5) * 0.018;
        p.x += p.vx; p.y += p.vy;
        if (p.x < 0) p.x = canvas.width;
        if (p.x > canvas.width)  p.x = 0;
        if (p.y < 0) p.y = canvas.height;
        if (p.y > canvas.height) p.y = 0;

        /* Dot — brighter near cursor */
        const mDist   = Math.sqrt((p.x - mx) ** 2 + (p.y - my) ** 2);
        const gBright = mDist < 160 ? (1 - mDist / 160) * 0.55 : 0;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r + gBright * 1.2, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(232,213,163,${p.a + gBright})`;
        ctx.fill();

        /* Constellation lines */
        pts.slice(i + 1).forEach(q => {
          const ddx = p.x - q.x, ddy = p.y - q.y;
          const dd  = Math.sqrt(ddx * ddx + ddy * ddy);
          if (dd < 135) {
            const midMDist = Math.sqrt(((p.x + q.x) / 2 - mx) ** 2 + ((p.y + q.y) / 2 - my) ** 2);
            const gLine    = midMDist < 200 ? (1 - midMDist / 200) * 0.25 : 0;
            ctx.beginPath();
            ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y);
            ctx.strokeStyle = `rgba(232,213,163,${(1 - dd / 135) * (0.06 + gLine)})`;
            ctx.lineWidth = 0.5;
            ctx.stroke();
          }
        });
      });
      animId = requestAnimationFrame(draw);
    };
    draw();
    return () => { cancelAnimationFrame(animId); window.removeEventListener('resize', resize); };
  }, []);

  return <canvas ref={ref} className="particle-canvas" />;
}

/* ═══════════════════════════════════════════════════════════════
   CRT SCANLINES
   ═══════════════════════════════════════════════════════════════ */
function Scanlines() { return <div className="scanlines" aria-hidden="true" />; }

/* ═══════════════════════════════════════════════════════════════
   VIGNETTE
   ═══════════════════════════════════════════════════════════════ */
function Vignette() { return <div className="vignette" aria-hidden="true" />; }

/* ═══════════════════════════════════════════════════════════════
   GLITCH TEXT
   ═══════════════════════════════════════════════════════════════ */
function GlitchText({ children, className = '' }) {
  return (
    <span className={`glitch-wrap ${className}`} data-text={children}>
      {children}
    </span>
  );
}

/* ═══════════════════════════════════════════════════════════════
   CORNER BRACKETS
   ═══════════════════════════════════════════════════════════════ */
function Brackets() {
  return (
    <>
      <span className="bracket tl" />
      <span className="bracket tr" />
      <span className="bracket bl" />
      <span className="bracket br" />
    </>
  );
}

/* ═══════════════════════════════════════════════════════════════
   3D TILT CARD
   ═══════════════════════════════════════════════════════════════ */
function TiltCard({ children, className = '', style, ...props }) {
  const ref = useRef(null);

  const onMove = useCallback(e => {
    const el = ref.current;
    if (!el) return;
    const r  = el.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top  + r.height / 2;
    const dx = (e.clientX - cx) / (r.width  / 2);
    const dy = (e.clientY - cy) / (r.height / 2);
    el.style.transform = `perspective(850px) rotateY(${dx * 7}deg) rotateX(${-dy * 4.5}deg) translateZ(12px)`;
    el.style.setProperty('--hover-x', `${((e.clientX - r.left) / r.width) * 100}%`);
    el.style.setProperty('--hover-y', `${((e.clientY - r.top)  / r.height) * 100}%`);
  }, []);

  const onLeave = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    el.style.transform = 'perspective(850px) rotateY(0deg) rotateX(0deg) translateZ(0)';
  }, []);

  return (
    <div
      ref={ref}
      className={`tilt-card ${className}`}
      style={style}
      onMouseMove={onMove}
      onMouseLeave={onLeave}
      {...props}
    >
      {children}
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════
   FLASH REVEAL  — screen flash on result
   ═══════════════════════════════════════════════════════════════ */
function FlashReveal({ isReal }) {
  const [vis, setVis] = useState(true);
  useEffect(() => { const t = setTimeout(() => setVis(false), 700); return () => clearTimeout(t); }, []);
  if (!vis) return null;
  return <div className={`flash-overlay ${isReal ? 'flash-real' : 'flash-fake'}`} />;
}

/* ═══════════════════════════════════════════════════════════════
   SVG CONFIDENCE RING
   ═══════════════════════════════════════════════════════════════ */
function ConfidenceRing({ value, isReal }) {
  const [progress, setProgress] = useState(0);
  useEffect(() => {
    const t = setTimeout(() => setProgress(value), 200);
    return () => clearTimeout(t);
  }, [value]);

  const color  = isReal ? '#4ade80' : '#f87171';
  const offset = CIRC * (1 - progress);
  const pct    = Math.round(progress * 100);

  return (
    <div className="ring-wrap">
      <svg viewBox="0 0 120 120" width="158" height="158">
        <defs>
          <filter id="ring-glow" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="4" result="blur" />
            <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
          </filter>
          <linearGradient id={`rg-${isReal ? 'r' : 'f'}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%"   stopColor={color} stopOpacity="1" />
            <stop offset="100%" stopColor={color} stopOpacity="0.55" />
          </linearGradient>
        </defs>

        {/* Outer dashed decoration ring */}
        <circle cx="60" cy="60" r="57"
          fill="none" stroke={color} strokeWidth="0.6"
          strokeDasharray="3 7" opacity="0.22"
          style={{ animation: 'slowSpin 25s linear infinite', transformOrigin: 'center' }}
        />

        {/* Track */}
        <circle cx="60" cy="60" r="52" fill="none" stroke="rgba(255,255,255,0.04)" strokeWidth="11" />

        {/* Glow arc (blurred copy) */}
        <circle cx="60" cy="60" r="52"
          fill="none" stroke={color} strokeWidth="13"
          strokeLinecap="round"
          strokeDasharray={CIRC} strokeDashoffset={offset}
          opacity="0.14"
          style={{
            transform: 'rotate(-90deg)', transformOrigin: 'center',
            transition: 'stroke-dashoffset 1.6s cubic-bezier(0.16,1,0.3,1)',
            filter: 'blur(9px)',
          }}
        />

        {/* Main arc */}
        <circle cx="60" cy="60" r="52"
          fill="none"
          stroke={`url(#rg-${isReal ? 'r' : 'f'})`}
          strokeWidth="11"
          strokeLinecap="round"
          strokeDasharray={CIRC} strokeDashoffset={offset}
          filter="url(#ring-glow)"
          style={{
            transform: 'rotate(-90deg)', transformOrigin: 'center',
            transition: 'stroke-dashoffset 1.6s cubic-bezier(0.16,1,0.3,1)',
          }}
        />

        {/* Inner track */}
        <circle cx="60" cy="60" r="40" fill="none" stroke={color} strokeWidth="0.5" opacity="0.08" />

        {/* Pct */}
        <text x="60" y="52" textAnchor="middle" dominantBaseline="middle"
          fill={color} fontSize="28" fontFamily="Syne,sans-serif" fontWeight="800">
          {pct}%
        </text>
        <text x="60" y="71" textAnchor="middle" dominantBaseline="middle"
          fill="rgba(255,255,255,0.28)" fontSize="8" fontFamily="DM Mono,monospace" letterSpacing="2.5">
          CONFIDENCE
        </text>
      </svg>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════
   PROBABILITY BAR
   ═══════════════════════════════════════════════════════════════ */
function ProbBar({ label, value, active }) {
  const [w, setW] = useState(0);
  useEffect(() => { const t = setTimeout(() => setW(value * 100), 420); return () => clearTimeout(t); }, [value]);
  const color = label === 'REAL' ? '#4ade80' : '#f87171';
  return (
    <div className={`pbar${active ? ' pbar-active' : ''}`}>
      <div className="pbar-meta">
        <span className="pbar-lbl" style={{ color: active ? color : undefined }}>{label}</span>
        <span className="pbar-pct">{(value * 100).toFixed(1)}%</span>
      </div>
      <div className="pbar-track">
        <div className="pbar-fill" style={{
          width: `${w}%`,
          background: `linear-gradient(90deg, ${color}88, ${color})`,
          boxShadow: active ? `0 0 14px ${color}55, 0 0 4px ${color}` : 'none',
        }} />
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════
   EMPTY STATE  — orbiting system
   ═══════════════════════════════════════════════════════════════ */
function EmptyState() {
  return (
    <div className="result-shell empty-state">
      <div className="orbit-system">
        <div className="orbit orbit-1"><div className="orbit-dot" /></div>
        <div className="orbit orbit-2"><div className="orbit-dot" /></div>
        <div className="orbit orbit-3"><div className="orbit-dot" /></div>
        <div className="orbit-center" />
      </div>
      <p className="empty-title">AWAITING INPUT</p>
      <p className="empty-sub">Paste a news article and engage the neural engine</p>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════
   SCANNING STATE  — beam + data stream
   ═══════════════════════════════════════════════════════════════ */
const DATA_LABELS = ['TOKENISING', 'VECTORISING', 'ANALYSING', 'CLASSIFYING', 'SCORING', 'OUTPUTTING'];

function ScanningState() {
  return (
    <div className="result-shell scanning">
      <div className="scan-beam" />
      <div className="scan-rings">
        <div className="scan-ring r1" />
        <div className="scan-ring r2" />
        <div className="scan-ring r3" />
        <div className="scan-core"><div className="scan-core-inner" /></div>
      </div>
      <div className="data-stream">
        {DATA_LABELS.map((lbl, i) => (
          <div key={lbl} className="data-row" style={{ animationDelay: `${i * 0.14}s` }}>
            <span className="data-label">{`> ${lbl}`}</span>
            <div className="data-bar" style={{ animationDelay: `${i * 0.14}s` }} />
          </div>
        ))}
      </div>
      <p className="scan-text"><span className="blink-cur">▌</span>&nbsp;Neural engine active…</p>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════
   RESULT REVEAL
   ═══════════════════════════════════════════════════════════════ */
function ResultReveal({ result }) {
  const isReal  = result.label === 'REAL';
  const probs   = result.probabilities || {};
  const hasBoth = probs.REAL !== undefined && probs.FAKE !== undefined;

  return (
    <div className={`result-shell result-reveal ${isReal ? 'reveal-real' : 'reveal-fake'}`}>
      <Brackets />
      <div className="verdict-glow" />

      <div className="verdict-strip">
        <span className="strip-label">VERDICT</span>
        <span className="strip-line" />
        <span className="strip-label">{isReal ? 'AUTHENTIC' : 'SUSPICIOUS'}</span>
      </div>

      <div className="verdict-head">
        <div className={`verdict-icon ${isReal ? 'vi-real' : 'vi-fake'}`}>
          <div className="vi-pulse" />
          <div className="vi-pulse-2" />
          <span className="vi-sym">{isReal ? '✓' : '✕'}</span>
        </div>
        <div className="verdict-copy">
          <h2 className="verdict-title">{isReal ? 'Likely Real' : 'Likely Fake'}</h2>
          <p className="verdict-desc">
            {isReal
              ? 'Neural analysis: credible content detected.'
              : 'Neural analysis: misinformation patterns found.'}
          </p>
        </div>
      </div>

      <div className="metrics-row">
        <ConfidenceRing value={result.confidence} isReal={isReal} />
        {hasBoth && (
          <div className="prob-list">
            <p className="prob-heading">PROBABILITY MATRIX</p>
            <ProbBar label="REAL" value={probs.REAL} active={isReal} />
            <ProbBar label="FAKE" value={probs.FAKE} active={!isReal} />
          </div>
        )}
      </div>

      <div className="model-chip">
        <span className="chip-dot" />
        <span>{result.model === 'bert' ? 'DistilBERT Neural Model' : 'Random Forest Model'}</span>
        <span className="chip-sep">·</span>
        <span>v2.0</span>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════
   HOW IT WORKS  — step definitions
   ═══════════════════════════════════════════════════════════════ */
const STEPS = [
  {
    n: '01', title: 'Text Tokenisation',
    desc: "Your article is tokenised using DistilBERT's WordPiece vocabulary and converted into dense subword token embeddings.",
    icon: (
      <svg viewBox="0 0 32 32" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <rect x="4" y="5" width="24" height="22" rx="3" />
        <line x1="9" y1="11" x2="23" y2="11" />
        <line x1="9" y1="16" x2="23" y2="16" />
        <line x1="9" y1="21" x2="17" y2="21" />
      </svg>
    ),
  },
  {
    n: '02', title: 'Neural Classification',
    desc: 'A 6-layer transformer with multi-head self-attention analyses writing style, source cues, and semantic context at depth.',
    icon: (
      <svg viewBox="0 0 32 32" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="16" cy="16" r="12" />
        <circle cx="16" cy="16" r="4" fill="currentColor" opacity="0.3" />
        <line x1="16" y1="4"  x2="16" y2="12" />
        <line x1="16" y1="20" x2="16" y2="28" />
        <line x1="4"  y1="16" x2="12" y2="16" />
        <line x1="20" y1="16" x2="28" y2="16" />
      </svg>
    ),
  },
  {
    n: '03', title: 'Confidence Scoring',
    desc: 'Softmax probabilities across real/fake classes produce a calibrated, transparent confidence score from 0–100%.',
    icon: (
      <svg viewBox="0 0 32 32" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <polyline points="4,24 10,16 15,20 20,10 28,6" />
        <circle cx="28" cy="6" r="2.5" fill="currentColor" />
      </svg>
    ),
  },
];

/* ═══════════════════════════════════════════════════════════════
   MAIN APP
   ═══════════════════════════════════════════════════════════════ */
export default function App() {
  const [title,     setTitle]     = useState('');
  const [text,      setText]      = useState('');
  const [result,    setResult]    = useState(null);
  const [loading,   setLoading]   = useState(false);
  const [error,     setError]     = useState('');
  const [charCount, setCharCount] = useState(0);
  const [focused,   setFocused]   = useState(null);
  const [flash,     setFlash]     = useState(false);
  const [flashReal, setFlashReal] = useState(true);

  const handleTextChange = e => { setText(e.target.value); setCharCount(e.target.value.length); };

  const handleSubmit = async () => {
    if (!title.trim() && !text.trim()) { setError('Please enter a headline or article text.'); return; }
    setError(''); setResult(null); setLoading(true);
    try {
      const res  = await fetch('/predict', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, text }),
      });
      if (!res.ok) throw new Error(`Server error: ${res.status}`);
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      setResult(data);
      setFlashReal(data.label === 'REAL');
      setFlash(true);
      setTimeout(() => setFlash(false), 750);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleClear = () => { setTitle(''); setText(''); setResult(null); setError(''); setCharCount(0); };

  return (
    <div className="app" onKeyDown={e => e.ctrlKey && e.key === 'Enter' && handleSubmit()} tabIndex={-1}>
      {/* ── BG Layers ── */}
      <AuroraCanvas />
      <ParticleSystem />
      <Scanlines />
      <Vignette />
      {flash && <FlashReveal isReal={flashReal} />}

      {/* ══ NAVBAR ══════════════════════════════════════════════ */}
      <nav className="navbar">
        <div className="navbar-inner">
          <div className="nav-logo">
            <div className="nav-logo-mark">
              <span>TL</span>
              <div className="logo-ring" />
            </div>
            <div className="nav-logo-text">
              <GlitchText className="nav-brand">TruthLens</GlitchText>
              <span className="nav-tagline">// fake_news_detector_v2</span>
            </div>
          </div>
          <div className="status-pill">
            <span className="status-dot" />
            <span>BERT ENGINE ONLINE</span>
          </div>
        </div>
      </nav>

      {/* ══ HERO ════════════════════════════════════════════════ */}
      <section className="hero">
        <div className="hero-inner">
          <div className="eyebrow">
            <span className="eyebrow-bar" />
            <span className="eyebrow-ping" />
            AI-POWERED · NEURAL VERIFICATION
          </div>
          <h1 className="hero-h1">
            <span className="hero-line1">Can you trust</span><br />
            <span className="gradient-text">what you read?</span>
          </h1>
          <p className="hero-p">
            Paste any news article below. Our fine-tuned DistilBERT model analyses text
            patterns, linguistic cues and semantic context — delivering a verdict with
            full confidence breakdown.
          </p>
          <div className="hero-stats">
            {[
              { val: '4,595',    lab: 'Articles trained' },
              { val: '95%+',     lab: 'Model accuracy' },
              { val: 'BERT',     lab: 'Architecture' },
              { val: '<1s',      lab: 'Inference time' },
            ].map(s => (
              <div className="stat-chip" key={s.lab}>
                <span className="stat-val">{s.val}</span>
                <span className="stat-lab">{s.lab}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ══ WORKSPACE ═══════════════════════════════════════════ */}
      <main className="workspace">
        {/* ── INPUT CARD ── */}
        <TiltCard className="input-card">
          <Brackets />
          <div className="card-header">
            <span className="card-title">// ARTICLE_INPUT</span>
            <span className="card-hint">CTRL + ENTER</span>
          </div>

          <div className={`field${focused === 'title' ? ' field-focused' : ''}`}>
            <label className="field-lbl" htmlFor="article-title">
              <span className="field-num">01</span> HEADLINE
              <span className="field-opt">optional</span>
            </label>
            <input
              id="article-title"
              className="field-inp"
              type="text"
              placeholder="Paste the article headline here…"
              value={title}
              onChange={e => setTitle(e.target.value)}
              onFocus={() => setFocused('title')}
              onBlur={() => setFocused(null)}
            />
          </div>

          <div className={`field${focused === 'body' ? ' field-focused' : ''}`}>
            <label className="field-lbl" htmlFor="article-body">
              <span className="field-num">02</span> ARTICLE BODY
              <span className="field-opt">optional if headline given</span>
            </label>
            <textarea
              id="article-body"
              className="field-ta"
              placeholder="Paste the full article text here…"
              value={text}
              onChange={handleTextChange}
              onFocus={() => setFocused('body')}
              onBlur={() => setFocused(null)}
              rows={11}
            />
            <div className="char-row">
              <div className="char-bar-track">
                <div className="char-bar-fill" style={{ width: `${Math.min((charCount / 5000) * 100, 100)}%` }} />
              </div>
              <span className="char-count">{charCount.toLocaleString()} chars</span>
            </div>
          </div>

          {error && (
            <div className="error-banner">
              <span className="error-icon">⚠</span>{error}
            </div>
          )}

          <div className="actions">
            <button id="btn-clear" className="btn-secondary" onClick={handleClear} disabled={loading}>
              CLEAR
            </button>
            <button id="btn-analyse" className="btn-primary" onClick={handleSubmit} disabled={loading}>
              {loading
                ? <span className="btn-spin" />
                : <><span>ANALYSE</span><span className="btn-kbd">⌃↵</span></>}
            </button>
          </div>
        </TiltCard>

        {/* ── RESULT PANEL ── */}
        <div className="result-wrap">
          {loading   && <ScanningState />}
          {!loading && result  && <ResultReveal result={result} />}
          {!loading && !result && <EmptyState />}
        </div>
      </main>

      {/* ══ HOW IT WORKS ════════════════════════════════════════ */}
      <section className="hiw">
        <div className="hiw-inner">
          <div className="section-eyebrow">
            <span className="eyebrow-bar" />
            // PROCESS_PIPELINE
          </div>
          <div className="hiw-grid">
            {STEPS.map((s, i) => (
              <TiltCard className="hiw-card" key={s.n} style={{ animationDelay: `${i * 0.14}s` }}>
                <Brackets />
                <div className="hiw-icon">{s.icon}</div>
                <div className="hiw-num">{s.n}</div>
                <h3 className="hiw-title">{s.title}</h3>
                <p className="hiw-desc">{s.desc}</p>
              </TiltCard>
            ))}
          </div>
        </div>
      </section>

      {/* ══ FOOTER ══════════════════════════════════════════════ */}
      <footer className="footer">
        <div className="footer-inner">
          <span className="footer-brand">TruthLens</span>
          <p className="footer-meta">React · Flask · DistilBERT · scikit-learn · Trained on 4,595 articles</p>
          <p className="footer-warn">⚠ Educational purposes only. Always verify news from multiple sources.</p>
        </div>
      </footer>
    </div>
  );
}
