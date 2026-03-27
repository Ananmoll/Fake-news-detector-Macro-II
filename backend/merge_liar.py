import pandas as pd

df1 = pd.read_csv("fake_and_real_news_dataset.csv", header=None)
df2 = pd.read_csv("liar_processed.csv", header=None)

merged = pd.concat([df1, df2], ignore_index=True)

merged.to_csv("fake_and_real_news_dataset.csv", index=False, header=False)

print("Merged dataset size:", len(merged))