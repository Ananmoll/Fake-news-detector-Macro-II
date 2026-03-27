import React, { useState, useEffect, useRef } from 'react';
import './index.css';
import './App.css';

// ─── Particle Background ───────────────────────────────────────────────────────
function ParticleField() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx    = canvas.getContext('2d');
    let   animId;

    const resize = () => {
      canvas.width  = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const particles = Array.from({ length: 60 }, () => ({
      x:  Math.random() * window.innerWidth,
      y:  Math.random() * window.innerHeight,
      vx: (Math.random() - 0.5) * 0.3,
      vy: (Math.random() - 0.5) * 0.3,
      r:  Math.random() * 1.5 + 0.5,
      a:  Math.random() * 0.4 + 0.1,
    }));

    const draw = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      particles.forEach(p => {
        p.x += p.vx; p.y += p.vy;
        if (p.x < 0) p.x = canvas.width;
        if (p.x > canvas.width)  p.x = 0;
        if (p.y < 0) p.y = canvas.height;
        if (p.y > canvas.height) p.y = 0;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(232,213,163,${p.a})`;
        ctx.fill();
      });
      animId = requestAnimationFrame(draw);
    };
    draw();

    return () => { cancelAnimationFrame(animId); window.removeEventListener('resize', resize); };
  }, []);

  return <canvas ref={canvasRef} className="particle-canvas" />;
}

// ─── Confidence Bar ────────────────────────────────────────────────────────────
function ConfidenceBar({ value, label }) {
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const t = setTimeout(() => setWidth(value * 100), 100);
    return () => clearTimeout(t);
  }, [value]);

  return (
    <div className="conf-bar-wrap">
      <div className="conf-bar-track">
        <div
          className="conf-bar-fill"
          style={{ width: `${width}%` }}
        />
      </div>
      <span className="conf-bar-label">{(value * 100).toFixed(1)}% confidence</span>
    </div>
  );
}

// ─── Result Card ───────────────────────────────────────────────────────────────
function ResultCard({ result }) {
  const isReal = result.label === 'REAL';

  return (
    <div className={`result-card ${isReal ? 'result-real' : 'result-fake'}`}>
      <div className="result-icon-wrap">
        <div className="result-pulse" />
        <div className="result-icon">
          {isReal ? '✓' : '✕'}
        </div>
      </div>
      <div className="result-body">
        <div className="result-verdict">{isReal ? 'Likely Real' : 'Likely Fake'}</div>
        <div className="result-sublabel">
          {isReal
            ? 'This article appears to be credible news.'
            : 'This article shows signs of misinformation.'}
        </div>
        <ConfidenceBar value={result.confidence} />
      </div>
    </div>
  );
}

// ─── Scanning Animation ────────────────────────────────────────────────────────
function ScanningState() {
  return (
    <div className="scanning">
      <div className="scanning-ring" />
      <div className="scanning-ring scanning-ring-2" />
      <div className="scanning-dot" />
      <p className="scanning-text">
        <span className="scanning-cursor">▌</span> Analysing article...
      </p>
    </div>
  );
}

// ─── Main App ──────────────────────────────────────────────────────────────────
export default function App() {
  const [title,   setTitle]   = useState('');
  const [text,    setText]    = useState('');
  const [result,  setResult]  = useState(null);
  const [loading, setLoading] = useState(false);
  const [error,   setError]   = useState('');
  const [charCount, setCharCount] = useState(0);

  const handleTextChange = (e) => {
    setText(e.target.value);
    setCharCount(e.target.value.length);
  };

  const handleSubmit = async () => {
    if (!title.trim() && !text.trim()) {
      setError('Please enter a title or article text.');
      return;
    }
    setError('');
    setResult(null);
    setLoading(true);

    try {
      const res = await fetch('/predict', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ title, text }),
      });
      if (!res.ok) throw new Error(`Server error: ${res.status}`);
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      setResult(data);
    } catch (err) {
      setError(`⚠ ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const handleClear = () => {
    setTitle(''); setText(''); setResult(null); setError(''); setCharCount(0);
  };

  const handleKeyDown = (e) => {
    if (e.ctrlKey && e.key === 'Enter') handleSubmit();
  };

  return (
    <div className="app" onKeyDown={handleKeyDown}>
      <ParticleField />

      {/* ── Header ── */}
      <header className="header">
        <div className="header-inner">
          <div className="logo">
            <span className="logo-mark">TL</span>
            <div className="logo-text">
              <span className="logo-title">TruthLens</span>
              <span className="logo-sub">Fake News Detector</span>
            </div>
          </div>
          <div className="header-badge">
            <span className="badge-dot" />
            <span>SVM Model Active</span>
          </div>
        </div>
      </header>

      {/* ── Hero ── */}
      <section className="hero">
        <p className="hero-eyebrow">AI-powered verification</p>
        <h1 className="hero-title">
          Can you trust<br />
          <em>what you read?</em>
        </h1>
        <p className="hero-desc">
          Paste any news article below. Our machine learning model will
          analyse the content and tell you whether it's likely real or fake.
        </p>
      </section>

      {/* ── Main Form ── */}
      <main className="main">
        <div className="card">

          {/* Title field */}
          <div className="field">
            <label className="field-label">
              <span className="field-num">01</span> Article Title
              <span className="field-optional">optional</span>
            </label>
            <input
              className="field-input"
              type="text"
              placeholder="Paste the headline here…"
              value={title}
              onChange={e => setTitle(e.target.value)}
            />
          </div>

          {/* Text field */}
          <div className="field">
            <label className="field-label">
              <span className="field-num">02</span> Article Body
              <span className="field-optional">optional if title given</span>
            </label>
            <textarea
              className="field-textarea"
              placeholder="Paste the full article text here…"
              value={text}
              onChange={handleTextChange}
              rows={10}
            />
            <div className="char-count">{charCount.toLocaleString()} characters</div>
          </div>

          {/* Error */}
          {error && <div className="error-msg">{error}</div>}

          {/* Actions */}
          <div className="actions">
            <button className="btn-clear" onClick={handleClear} disabled={loading}>
              Clear
            </button>
            <button className="btn-analyse" onClick={handleSubmit} disabled={loading}>
              {loading ? (
                <span className="btn-spinner" />
              ) : (
                <>Analyse Article <span className="btn-hint">⌃ ↵</span></>
              )}
            </button>
          </div>
        </div>

        {/* ── Result Area ── */}
        <div className="result-area">
          {loading && <ScanningState />}
          {!loading && result && <ResultCard result={result} />}
          {!loading && !result && !error && (
            <div className="result-placeholder">
              <div className="placeholder-grid">
                {Array.from({ length: 9 }).map((_, i) => (
                  <div key={i} className="placeholder-cell" style={{ animationDelay: `${i * 0.08}s` }} />
                ))}
              </div>
              <p className="placeholder-text">Your verdict will appear here</p>
            </div>
          )}
        </div>

        {/* ── How it works ── */}
        <section className="how-it-works">
          <h2 className="how-title">How it works</h2>
          <div className="how-steps">
            {[
              { n: '1', title: 'Text Vectorisation', desc: 'Your article is converted into a TF-IDF numerical vector capturing word importance.' },
              { n: '2', title: 'SVM Classification', desc: 'A Linear SVM finds the optimal hyperplane separating real vs fake content.' },
              { n: '3', title: 'Confidence Score',   desc: 'The distance from the decision boundary is mapped to a 0–100% confidence.' },
            ].map(step => (
              <div className="how-step" key={step.n}>
                <div className="step-num">{step.n}</div>
                <div className="step-content">
                  <h3>{step.title}</h3>
                  <p>{step.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      </main>

      {/* ── Footer ── */}
      <footer className="footer">
        <p>Built with React + Flask + scikit-learn · Trained on {(4595).toLocaleString()} articles</p>
        <p className="footer-warn">⚠ For educational purposes only. Always verify news from multiple sources.</p>
      </footer>
    </div>
  );
}
