"""
train_model.py
--------------
Fine-tunes DistilBERT for fake-news classification and saves the model.

Requirements:
    pip install torch transformers scikit-learn pandas tqdm

Usage:
    python train_model.py

Put your CSV dataset (fake_and_real_news_dataset.csv) in the same folder.
The trained model will be saved to:  model/bert_fake_news/
"""

import os
import re
import pickle
import numpy as np
import pandas as pd
from tqdm import tqdm

import torch
from torch.utils.data import Dataset, DataLoader
from torch.optim import AdamW
from transformers import (
    DistilBertTokenizerFast,
    DistilBertForSequenceClassification,
    get_linear_schedule_with_warmup,
)
from sklearn.model_selection import train_test_split
from sklearn.metrics import classification_report, accuracy_score, f1_score

# ─────────────────────────────────────────────────────────────────────────────
# CONFIG  — tweak these if needed
# ─────────────────────────────────────────────────────────────────────────────
CSV_FILE        = "fake_and_real_news_dataset.csv"
MODEL_DIR       = "model/bert_fake_news"
BASE_MODEL      = "distilbert-base-uncased"   # ~260 MB, fast, accurate
MAX_LEN         = 256      # tokens per sample  (512 is max but slower)
BATCH_SIZE      = 16       # reduce to 8 if you hit OOM on GPU
EPOCHS          = 3        # 3 epochs is enough for most news datasets
LR              = 2e-5     # standard for BERT fine-tuning
WARMUP_RATIO    = 0.1      # 10 % of steps used for LR warm-up
TEST_SIZE       = 0.2
RANDOM_STATE    = 42
MAX_TITLE_CHARS = 200      # cap title length before concat

# ─────────────────────────────────────────────────────────────────────────────
# DEVICE
# ─────────────────────────────────────────────────────────────────────────────
if torch.cuda.is_available():
    DEVICE = torch.device("cuda")
    print(f"🚀 Using GPU: {torch.cuda.get_device_name(0)}")
elif torch.backends.mps.is_available():
    DEVICE = torch.device("mps")
    print("🚀 Using Apple MPS (Metal)")
else:
    DEVICE = torch.device("cpu")
    print("⚠️  No GPU found — training on CPU (will be slow, consider Google Colab/Kaggle)")

# ─────────────────────────────────────────────────────────────────────────────
# 1. LOAD & CLEAN DATASET
# ─────────────────────────────────────────────────────────────────────────────
print("\n📂 Loading dataset...")
df = pd.read_csv(CSV_FILE, header=None)
df.columns = ["id", "title", "text", "label"]

# Drop header row if it was accidentally read as data
df = df[df["label"].str.upper().str.strip() != "LABEL"].reset_index(drop=True)

print(f"✅ Loaded {len(df)} rows")
print("\n📊 Label distribution:")
counts = df["label"].value_counts()
for lbl, cnt in counts.items():
    print(f"   {lbl}: {cnt} ({cnt/len(df)*100:.1f}%)")

# ─── Map string labels → integers ────────────────────────────────────────────
df["label"] = df["label"].str.upper().str.strip()
LABEL2ID = {"FAKE": 0, "REAL": 1}
ID2LABEL  = {0: "FAKE", 1: "REAL"}
df["label_id"] = df["label"].map(LABEL2ID)

# Drop any rows with unmapped labels
df = df.dropna(subset=["label_id"]).reset_index(drop=True)
df["label_id"] = df["label_id"].astype(int)

# ─── Build combined text ──────────────────────────────────────────────────────
def clean(txt):
    if not isinstance(txt, str):
        return ""
    txt = txt.lower()
    txt = re.sub(r'http\S+|www\S+', '', txt)           # strip URLs
    txt = re.sub(r'[^\x00-\x7F]+', ' ', txt)           # strip non-ASCII
    txt = re.sub(r'\s+', ' ', txt).strip()
    return txt

# Combine title + first ~400 words of article body for context
def build_content(row):
    title = clean(str(row["title"]))[:MAX_TITLE_CHARS]
    body  = clean(str(row["text"]))
    # Trim body to ~400 words so tokenisation stays within MAX_LEN efficiently
    words = body.split()[:400]
    return f"{title} [SEP] {' '.join(words)}"

print("\n🔧 Building content strings...")
df["content"] = df.apply(build_content, axis=1)

X = df["content"].tolist()
y = df["label_id"].tolist()

# ─────────────────────────────────────────────────────────────────────────────
# 2. TRAIN / VAL SPLIT
# ─────────────────────────────────────────────────────────────────────────────
X_train, X_val, y_train, y_val = train_test_split(
    X, y, test_size=TEST_SIZE, random_state=RANDOM_STATE, stratify=y
)
print(f"\n📐 Split → train: {len(X_train)} | val: {len(X_val)}")

# ─────────────────────────────────────────────────────────────────────────────
# 3. TOKENISER
# ─────────────────────────────────────────────────────────────────────────────
print(f"\n🔡 Loading tokeniser ({BASE_MODEL})...")
tokenizer = DistilBertTokenizerFast.from_pretrained(BASE_MODEL)

# ─────────────────────────────────────────────────────────────────────────────
# 4. DATASET  &  DATALOADER
# ─────────────────────────────────────────────────────────────────────────────
class NewsDataset(Dataset):
    def __init__(self, texts, labels, tokenizer, max_len):
        self.encodings = tokenizer(
            texts,
            truncation=True,
            padding="max_length",
            max_length=max_len,
            return_tensors="pt",
        )
        self.labels = torch.tensor(labels, dtype=torch.long)

    def __len__(self):
        return len(self.labels)

    def __getitem__(self, idx):
        return {
            "input_ids":      self.encodings["input_ids"][idx],
            "attention_mask": self.encodings["attention_mask"][idx],
            "labels":         self.labels[idx],
        }


print("🔨 Tokenising train set...")
train_dataset = NewsDataset(X_train, y_train, tokenizer, MAX_LEN)
print("🔨 Tokenising val set...")
val_dataset   = NewsDataset(X_val,   y_val,   tokenizer, MAX_LEN)

train_loader = DataLoader(train_dataset, batch_size=BATCH_SIZE, shuffle=True,  num_workers=0, pin_memory=False)
val_loader   = DataLoader(val_dataset,   batch_size=BATCH_SIZE, shuffle=False, num_workers=0, pin_memory=False)
# ─────────────────────────────────────────────────────────────────────────────
# 5. MODEL
# ─────────────────────────────────────────────────────────────────────────────
print(f"\n🤖 Loading {BASE_MODEL} for sequence classification...")
model = DistilBertForSequenceClassification.from_pretrained(
    BASE_MODEL,
    num_labels=2,
    id2label=ID2LABEL,
    label2id=LABEL2ID,
)
model.to(DEVICE)

# ─────────────────────────────────────────────────────────────────────────────
# 6. OPTIMIZER  &  SCHEDULER
# ─────────────────────────────────────────────────────────────────────────────
total_steps   = len(train_loader) * EPOCHS
warmup_steps  = int(total_steps * WARMUP_RATIO)

optimizer = AdamW(model.parameters(), lr=LR, weight_decay=0.01)
scheduler = get_linear_schedule_with_warmup(
    optimizer,
    num_warmup_steps=warmup_steps,
    num_training_steps=total_steps,
)

# ─────────────────────────────────────────────────────────────────────────────
# 7. TRAINING LOOP
# ─────────────────────────────────────────────────────────────────────────────
def evaluate(model, loader):
    model.eval()
    all_preds, all_labels = [], []
    total_loss = 0.0

    with torch.no_grad():
        for batch in loader:
            input_ids      = batch["input_ids"].to(DEVICE)
            attention_mask = batch["attention_mask"].to(DEVICE)
            labels         = batch["labels"].to(DEVICE)

            outputs = model(input_ids=input_ids, attention_mask=attention_mask, labels=labels)
            total_loss += outputs.loss.item()

            preds = torch.argmax(outputs.logits, dim=1).cpu().numpy()
            all_preds.extend(preds)
            all_labels.extend(labels.cpu().numpy())

    avg_loss = total_loss / len(loader)
    acc  = accuracy_score(all_labels, all_preds)
    f1   = f1_score(all_labels, all_preds, average="weighted")
    return avg_loss, acc, f1, all_preds, all_labels


best_val_f1  = 0.0
best_epoch   = 0

print(f"\n🌲 Fine-tuning DistilBERT for {EPOCHS} epochs...\n")

for epoch in range(1, EPOCHS + 1):
    # ── Train ──────────────────────────────────────────────────────────────
    model.train()
    train_loss = 0.0

    loop = tqdm(train_loader, desc=f"Epoch {epoch}/{EPOCHS} [Train]", leave=False)
    for batch in loop:
        optimizer.zero_grad()

        input_ids      = batch["input_ids"].to(DEVICE)
        attention_mask = batch["attention_mask"].to(DEVICE)
        labels         = batch["labels"].to(DEVICE)

        outputs = model(input_ids=input_ids, attention_mask=attention_mask, labels=labels)
        loss    = outputs.loss

        loss.backward()
        torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)   # gradient clipping
        optimizer.step()
        scheduler.step()

        train_loss += loss.item()
        loop.set_postfix(loss=f"{loss.item():.4f}")

    avg_train_loss = train_loss / len(train_loader)

    # ── Validate ────────────────────────────────────────────────────────────
    val_loss, val_acc, val_f1, val_preds, val_labels = evaluate(model, val_loader)

    print(f"Epoch {epoch:02d} | train_loss={avg_train_loss:.4f} | "
          f"val_loss={val_loss:.4f} | val_acc={val_acc*100:.2f}% | val_f1={val_f1:.4f}")

    # ── Save best checkpoint ────────────────────────────────────────────────
    if val_f1 > best_val_f1:
        best_val_f1 = val_f1
        best_epoch  = epoch
        os.makedirs(MODEL_DIR, exist_ok=True)
        model.save_pretrained(MODEL_DIR)
        tokenizer.save_pretrained(MODEL_DIR)
        print(f"   ✅ Best model saved → {MODEL_DIR}  (f1={best_val_f1:.4f})")

print(f"\n🏆 Best checkpoint: epoch {best_epoch}  (val_f1={best_val_f1:.4f})")

# ─────────────────────────────────────────────────────────────────────────────
# 8. FINAL EVALUATION  on best checkpoint
# ─────────────────────────────────────────────────────────────────────────────
print("\n📊 Loading best checkpoint for final report...")
model = DistilBertForSequenceClassification.from_pretrained(MODEL_DIR)
model.to(DEVICE)

_, val_acc, val_f1, val_preds, val_labels = evaluate(model, val_loader)
label_names = [ID2LABEL[i] for i in sorted(ID2LABEL)]

print(f"\n✅ Final Validation Accuracy : {val_acc*100:.2f}%")
print(f"✅ Final Weighted F1          : {val_f1:.4f}\n")
print(classification_report(val_labels, val_preds, target_names=label_names))

# ─────────────────────────────────────────────────────────────────────────────
# 9. SAVE METADATA  (label map + config)
# ─────────────────────────────────────────────────────────────────────────────
meta = {
    "label2id": LABEL2ID,
    "id2label":  ID2LABEL,
    "max_len":   MAX_LEN,
    "base_model": BASE_MODEL,
}
with open(os.path.join(MODEL_DIR, "meta.pkl"), "wb") as f:
    pickle.dump(meta, f)

print(f"💾 Metadata saved → {MODEL_DIR}/meta.pkl")
print("\n🎉 Training complete! Now run:  python app.py")