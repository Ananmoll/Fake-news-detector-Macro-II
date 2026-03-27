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
