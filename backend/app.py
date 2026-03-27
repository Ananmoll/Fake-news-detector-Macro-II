"""
app.py
------
Flask API serving the fine-tuned DistilBERT fake-news classifier.

Usage:
    python app.py

Endpoints:
    POST /predict   →  { "text": "...", "title": "..." }
                    ←  { "label": "REAL"|"FAKE",
                          "confidence": 0.0-1.0,
                          "probabilities": {"REAL": 0.xx, "FAKE": 0.xx},
                          "model": "bert" }

    GET  /health    →  { "status": "ok", "model_loaded": true, "model_type": "bert" }
    GET  /           →  simple HTML status page
"""

import os
import re
import pickle
import numpy as np
import torch
import torch.nn.functional as F
from flask import Flask, request, jsonify, render_template_string
from flask_cors import CORS
from transformers import (
    DistilBertTokenizerFast,
    DistilBertForSequenceClassification,
)

# ─────────────────────────────────────────────────────────────────────────────
# CONFIG
# ─────────────────────────────────────────────────────────────────────────────
BERT_MODEL_DIR   = "model/bert_fake_news"     # fine-tuned DistilBERT
LEGACY_MODEL_PKL = "model/fake_news_model.pkl"  # fallback TF-IDF + RF model
MAX_LEN          = 256
MAX_TITLE_CHARS  = 200

# ─────────────────────────────────────────────────────────────────────────────
# DEVICE
# ─────────────────────────────────────────────────────────────────────────────
if torch.cuda.is_available():
    DEVICE = torch.device("cuda")
elif torch.backends.mps.is_available():
    DEVICE = torch.device("mps")
else:
    DEVICE = torch.device("cpu")

print(f"🖥  Inference device: {DEVICE}")

# ─────────────────────────────────────────────────────────────────────────────
# LOAD MODEL  (DistilBERT preferred, legacy RF as fallback)
# ─────────────────────────────────────────────────────────────────────────────
bert_model      = None
bert_tokenizer  = None
label2id        = {"FAKE": 0, "REAL": 1}
id2label        = {0: "FAKE", 1: "REAL"}
model_type      = "none"

# ── Try DistilBERT first ──────────────────────────────────────────────────────
if os.path.isdir(BERT_MODEL_DIR):
    try:
        print(f"⏳ Loading DistilBERT from {BERT_MODEL_DIR} ...")
        bert_tokenizer = DistilBertTokenizerFast.from_pretrained(BERT_MODEL_DIR)
        bert_model     = DistilBertForSequenceClassification.from_pretrained(BERT_MODEL_DIR)
        bert_model.to(DEVICE)
        bert_model.eval()

        # Load label metadata if available
        meta_path = os.path.join(BERT_MODEL_DIR, "meta.pkl")
        if os.path.exists(meta_path):
            with open(meta_path, "rb") as f:
                meta = pickle.load(f)
            label2id = meta.get("label2id", label2id)
            id2label = meta.get("id2label", id2label)
            MAX_LEN  = meta.get("max_len",  MAX_LEN)

        model_type = "bert"
        print("✅ DistilBERT model loaded successfully")

    except Exception as e:
        print(f"⚠️  Failed to load DistilBERT: {e}")
        bert_model = None

# ── Fallback: legacy TF-IDF + RandomForest ───────────────────────────────────
legacy_model = None
if bert_model is None and os.path.exists(LEGACY_MODEL_PKL):
    try:
        with open(LEGACY_MODEL_PKL, "rb") as f:
            legacy_model = pickle.load(f)
        model_type = "legacy"
        print(f"⚠️  DistilBERT not found — using legacy RF model from {LEGACY_MODEL_PKL}")
    except Exception as e:
        print(f"❌ Failed to load legacy model: {e}")

if model_type == "none":
    print("❌ No model loaded! Run train_model.py first.")

# ─────────────────────────────────────────────────────────────────────────────
# TEXT HELPERS
# ─────────────────────────────────────────────────────────────────────────────
def clean(txt: str) -> str:
    if not isinstance(txt, str):
        return ""
    txt = txt.lower()
    txt = re.sub(r'http\S+|www\S+', '', txt)
    txt = re.sub(r'[^\x00-\x7F]+', ' ', txt)
    txt = re.sub(r'\s+', ' ', txt).strip()
    return txt


def build_content(title: str, text: str) -> str:
    t = clean(title)[:MAX_TITLE_CHARS]
    b = " ".join(clean(text).split()[:400])
    return f"{t} [SEP] {b}".strip()


# ─────────────────────────────────────────────────────────────────────────────
# INFERENCE FUNCTIONS
# ─────────────────────────────────────────────────────────────────────────────
def predict_bert(title: str, text: str) -> dict:
    """Run DistilBERT inference and return structured result."""
    content = build_content(title, text)

    inputs = bert_tokenizer(
        content,
        truncation=True,
        padding="max_length",
        max_length=MAX_LEN,
        return_tensors="pt",
    )
    inputs = {k: v.to(DEVICE) for k, v in inputs.items()}

    with torch.no_grad():
        logits = bert_model(**inputs).logits           # shape: (1, num_labels)

    probs    = F.softmax(logits, dim=1)[0].cpu().numpy()   # probabilities
    pred_id  = int(np.argmax(probs))
    label    = id2label[pred_id]
    confidence = float(probs[pred_id])

    return {
        "label":         label,
        "confidence":    round(confidence, 4),
        "probabilities": {
            id2label[i]: round(float(p), 4) for i, p in enumerate(probs)
        },
        "model": "bert",
    }


def predict_legacy(title: str, text: str) -> dict:
    """Fallback: run TF-IDF + Random Forest inference."""
    content = f"{title} {text}".strip()
    label   = legacy_model.predict([content])[0]
    proba   = legacy_model.predict_proba([content])[0]
    classes = list(legacy_model.classes_)
    confidence = float(proba[classes.index(label)])

    return {
        "label":         label,
        "confidence":    round(confidence, 4),
        "probabilities": {c: round(float(p), 4) for c, p in zip(classes, proba)},
        "model":         "legacy_rf",
    }


# ─────────────────────────────────────────────────────────────────────────────
# FLASK APP
# ─────────────────────────────────────────────────────────────────────────────
app = Flask(__name__)
CORS(app)

# ── Simple HTML status page ───────────────────────────────────────────────────
STATUS_HTML = """
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Fake News Detector API</title>
  <style>
    body { font-family: system-ui, sans-serif; max-width: 640px; margin: 60px auto; padding: 0 20px; }
    h1   { color: #2563eb; }
    code { background: #f1f5f9; padding: 2px 6px; border-radius: 4px; font-size: .9em; }
    pre  { background: #0f172a; color: #e2e8f0; padding: 16px; border-radius: 8px; overflow-x: auto; }
    .ok  { color: #16a34a; font-weight: 600; }
    .err { color: #dc2626; font-weight: 600; }
  </style>
</head>
<body>
  <h1>📰 Fake News Detector API</h1>
  <p>Model status:
    <span class="{{ 'ok' if model_ok else 'err' }}">
      {{ '✅ Loaded (' + model_type + ')' if model_ok else '❌ Not loaded' }}
    </span>
  </p>
  <h2>POST /predict</h2>
  <pre>curl -X POST http://localhost:8080/predict \\
  -H "Content-Type: application/json" \\
  -d '{
    "title": "Scientists discover new planet",
    "text":  "Researchers at NASA announced..."
  }'</pre>
  <h2>GET /health</h2>
  <pre>curl http://localhost:8080/health</pre>
</body>
</html>
"""


@app.route("/", methods=["GET"])
def index():
    return render_template_string(
        STATUS_HTML,
        model_ok=model_type != "none",
        model_type=model_type,
    )


@app.route("/health", methods=["GET"])
def health():
    return jsonify({
        "status":       "ok",
        "model_loaded": model_type != "none",
        "model_type":   model_type,
        "device":       str(DEVICE),
    })


@app.route("/predict", methods=["POST"])
def predict():
    # ── Guard: no model ──────────────────────────────────────────────────────
    if model_type == "none":
        return jsonify({
            "error": "No model loaded. Run train_model.py first."
        }), 503

    # ── Parse input ──────────────────────────────────────────────────────────
    data  = request.get_json(force=True)
    title = str(data.get("title", "")).strip()
    text  = str(data.get("text",  "")).strip()

    if not title and not text:
        return jsonify({"error": "Provide at least 'title' or 'text'."}), 400

    # ── Run inference ─────────────────────────────────────────────────────────
    try:
        if model_type == "bert":
            result = predict_bert(title, text)
        else:
            result = predict_legacy(title, text)
    except Exception as e:
        return jsonify({"error": f"Inference failed: {str(e)}"}), 500

    return jsonify(result)


# ─────────────────────────────────────────────────────────────────────────────
# MAIN
# ─────────────────────────────────────────────────────────────────────────────
if __name__ == "__main__":
    app.run(host="0.0.0.0", port=8080, debug=False)