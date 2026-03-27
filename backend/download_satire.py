# download_satire.py
from datasets import load_dataset
import pandas as pd

# This dataset has ~15K satire articles from The Onion + Babylon Bee etc.
ds = load_dataset("okite97/news-data")  
df = pd.DataFrame(ds["train"])
print(df.columns.tolist())   # inspect what columns exist
print(df.head())


df.to_csv("satire_dataset.csv", index=False)

print("Saved → satire_dataset.csv")