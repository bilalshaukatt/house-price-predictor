"""
THE MACHINE LEARNING PART
Learns from data/listings.csv how to predict the price of a property.

To see the accuracy in the terminal, run:  python model.py
"""
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer, TransformedTargetRegressor
from sklearn.linear_model import Ridge
from sklearn.metrics import mean_absolute_error, mean_absolute_percentage_error, r2_score
from sklearn.model_selection import KFold, cross_val_predict, train_test_split
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import FunctionTransformer, OneHotEncoder, StandardScaler

DATA_FILE = Path(__file__).parent / "data" / "listings.csv"

NUMBER_COLUMNS = ["Bedrooms", "Bathrooms", "GreyStructure", "OnInstallments"]
TEXT_COLUMNS = ["PropertyType", "Block"]
FEATURES = ["Area_Marla"] + NUMBER_COLUMNS + TEXT_COLUMNS


def load_data():
    """Read the listings and fill the few missing bedroom/bathroom values."""
    data = pd.read_csv(DATA_FILE)
    is_house = data["PropertyType"] == "House"
    for column in ["Bedrooms", "Bathrooms"]:
        typical_value = data.loc[is_house, column].median()
        data.loc[is_house & data[column].isna(), column] = typical_value
    return data


def build_model():
    """Prepare the columns, then predict the price with Ridge Regression."""
    prepare = ColumnTransformer([
        # Price grows with area, so we use log(area)
        ("area", make_pipeline(FunctionTransformer(np.log1p, feature_names_out="one-to-one"),
                               StandardScaler()), ["Area_Marla"]),
        # Bring the numbers to the same scale
        ("numbers", StandardScaler(), NUMBER_COLUMNS),
        # Turn text into 0/1 columns
        ("text", OneHotEncoder(handle_unknown="ignore"), TEXT_COLUMNS),
    ], verbose_feature_names_out=False)

    # Learn log(price), because prices go from a few lacs to several crore
    ridge = TransformedTargetRegressor(Ridge(alpha=0.1), func=np.log, inverse_func=np.exp)
    return make_pipeline(prepare, ridge)


def feature_importance(model):
    """How much each feature affects the price (all of them add up to 1)."""
    names = model[0].get_feature_names_out()
    weights = np.abs(model[-1].regressor_.coef_).ravel()
    totals = dict.fromkeys(FEATURES, 0.0)
    for name, weight in zip(names, weights):
        # "Block_G" and "Block_H" both count towards "Block"
        feature = next(f for f in FEATURES if name == f or name.startswith(f + "_"))
        totals[feature] += weight
    return (pd.Series(totals) / weights.sum()).sort_values()


def train():
    """Train and test the model. Returns the model and its results."""
    data = load_data()
    X, y = data[FEATURES], data["Price_PKR"]
    median = y.median()  # above this price = Expensive, otherwise Affordable
    model = build_model()

    # Test 1: learn from 80% of the listings, check on the other 20%
    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, random_state=42, stratify=y > median)
    guess = model.fit(X_train, y_train).predict(X_test)

    # Test 2: 5-fold cross-validation, so every listing is tested once
    cv_guess = cross_val_predict(model, X, y, cv=KFold(5, shuffle=True, random_state=42))
    # 8 out of 10 real prices were between low x guess and high x guess
    low, high = np.quantile(y / cv_guess, [0.10, 0.90])

    # Final model: learn from all the listings
    model.fit(X, y)

    results = {
        "listings": len(data),
        "median": float(median),
        "accuracy": float(((guess > median) == (y_test > median)).mean()),
        "cv_accuracy": float(((cv_guess > median) == (y > median)).mean()),
        "r2": r2_score(y_test, guess),
        "error_pkr": mean_absolute_error(y_test, guess),
        "error_percent": mean_absolute_percentage_error(y_test, guess) * 100,
        "low": float(low),
        "high": float(high),
        "property_types": sorted(data["PropertyType"].unique()),
        "blocks": sorted(data["Block"].unique()),
        "importance": feature_importance(model),
    }
    return model, results


if __name__ == "__main__":
    _, r = train()
    print(f"Listings used:                  {r['listings']}")
    print(f"Expensive/Affordable accuracy:  {r['accuracy']:.1%}  (cross-validation {r['cv_accuracy']:.1%})")
    print(f"R2 score:                       {r['r2']:.3f}")
    print(f"Average price error:            {r['error_percent']:.1f}%  (PKR {r['error_pkr']:,.0f})")
