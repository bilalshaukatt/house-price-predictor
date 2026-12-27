# 🏠 House Price Predictor

Enter the details of a property in Kohistan Enclave, Wah Cantt, and the app predicts its price in PKR.
It also gives a low–high range and says if the property is Expensive or Affordable.

## How to run it (VS Code)

You need [Python](https://www.python.org/downloads/) 3.10 or newer.

1. Unzip the folder and open it in VS Code (**File → Open Folder**).
2. Open a terminal (**Terminal → New Terminal**).
3. Install the libraries (only the first time):
   ```
   python -m pip install -r requirements.txt
   ```
4. Start the app:
   ```
   python -m streamlit run app.py
   ```

It opens in your browser at http://localhost:8501. Press `Ctrl + C` in the terminal to stop it.

## What each file does

| File | What it does |
|---|---|
| `app.py` | The page: form, result, charts and history |
| `model.py` | The machine learning: reads the data, trains and tests the model |
| `design.py` | The colours, styling and 3D background |
| `data/listings.csv` | The data: 151 real listings from Zameen.com |
| `assets/` | The style, font and 3D animation files used by `design.py` |
| `requirements.txt` | The libraries to install |

**New to the code?** Read `model.py` first, then `app.py`. You can skip `assets/`.

## How it works

1. `model.py` reads the listings and learns how price depends on area, block, property type, bedrooms, bathrooms, grey structure and installments.
2. You fill in the form and press **Predict**.
3. The model gives a price. If it is above the median (95 Lacs), the property is Expensive, otherwise Affordable.

The model is **Ridge Regression**. It trains in about a second when the app starts, so there is no saved model file.

## How good is it?

| Test | Result |
|---|---|
| Expensive/Affordable accuracy | 87.1% |
| R² score | 0.96 |
| Average price error | about 15% |

Run `python model.py` to see these numbers yourself. The data is small (151 listings), so treat each price as an estimate.
