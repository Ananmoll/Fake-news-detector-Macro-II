import pandas as pd

# load liar dataset
df = pd.read_csv("train.tsv", sep="\t", header=None)

# keep only needed columns
df = df[[0,1,2]]
df.columns = ["id","label","text"]

# convert labels
fake_labels = ["false","pants-fire","barely-true"]
real_labels = ["half-true","mostly-true","true"]

df["label"] = df["label"].str.lower()

df.loc[df["label"].isin(fake_labels), "label"] = "FAKE"
df.loc[df["label"].isin(real_labels), "label"] = "REAL"

# title column required by your model
df["title"] = df["text"].str[:80]

# reorder columns
df = df[["id","title","text","label"]]

df.to_csv("liar_processed.csv", index=False, header=False)

print("Saved liar_processed.csv")