# Proceed in the given order only

## 1. Setup
pip install -r backend/requirements.txt

## 2. Prepare data
python backend/download_satire.py
python backend/convert_liar.py
python backend/merge_liar.py

## 3. Train model
python backend/train_model.py

## 4. Run API
python backend/app.py

## 5. Open another terminal window and change director to frontend
npm start

## Web preview: 

<img width="1470" height="956" alt="Screenshot 2026-03-28 at 11 34 22" src="https://github.com/user-attachments/assets/35c33981-e4db-4dc7-94b5-fa50a4453a6c" />

<img width="1470" height="956" alt="Screenshot 2026-03-28 at 11 34 01" src="https://github.com/user-attachments/assets/e3d1a22e-588d-4af0-a629-7515cb822034" />

