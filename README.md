# Fake News Detector

## Setup
pip install -r backend/requirements.txt

## Prepare data
python backend/download_satire.py
python backend/convert_liar.py
python backend/merge_liar.py

## Train model
python backend/train_model.py

## Run API
python backend/app.py

## Open another terminal window and change director to frontend
npm start
