"""
THE APP (what you see on the screen)
Start it with:  streamlit run app.py
"""
from datetime import datetime

import pandas as pd
import plotly.express as px
import streamlit as st

import design
from model import train

st.set_page_config(page_title="House Price Predictor", page_icon="🏠", layout="wide")


# ---------- Setup ----------

@st.cache_resource(show_spinner="Training the model...")
def get_model():
    return train()  # runs once when the app starts


def money(amount):
    """25300000 -> 'PKR 2.53 Crore',  9500000 -> 'PKR 95 Lacs'"""
    if amount >= 1e7:
        return f"PKR {amount / 1e7:.2f} Crore"
    return f"PKR {round(amount / 1e5, 1):g} Lacs"


def to_csv(predictions):
    whole_numbers = {"Price": 0, "Low": 0, "High": 0}
    return pd.DataFrame(predictions).round(whole_numbers).to_csv(index=False)


def heading(text):
    st.markdown(f'<div class="section-title">{text}</div>', unsafe_allow_html=True)


model, results = get_model()
median = results["median"]

# Things the app remembers between clicks
memory = st.session_state
memory.setdefault("dark", True)
memory.setdefault("history", [])     # all predictions
memory.setdefault("latest", None)    # the prediction shown on screen
memory.setdefault("form_number", 0)  # changing it gives a fresh, empty form

design.apply_style(memory.dark)


# ---------- Sidebar ----------

with st.sidebar:
    st.markdown("## 🏠 House Price AI")
    st.caption("Kohistan Enclave, Wah Cantt · Ridge Regression")
    st.divider()
    st.metric("Accuracy", f"{results['accuracy']:.1%}")
    st.metric("Median Price", f"{median / 1e5:g} Lacs")
    st.divider()
    st.markdown("""
**How it works**
1. Enter property details
2. Hit **Predict**
3. Get the predicted price + likely range
4. Track & download results in **History**
""")
    st.divider()
    dark = st.toggle("🌙 Dark Mode", value=memory.dark)
    if dark != memory.dark:
        memory.dark = dark
        st.rerun()


# ---------- Title banner ----------

st.markdown(f"""
<div class="hero-banner">
    <div class="hero-title">🏠 House Price Predictor</div>
    <div class="hero-sub">Predicts the <b>price in PKR</b> and tells you if it is <b>Expensive</b> or <b>Affordable</b>,
    trained on real Zameen.com listings from Kohistan Enclave, Wah Cantt (median price: {money(median)}).</div>
    <div class="hero-badges">
        <span>📈 Ridge Regression</span>
        <span>🎯 {results['accuracy']:.1%} Accuracy</span>
        <span>⚡ Real-time Inference</span>
    </div>
</div>
""", unsafe_allow_html=True)

predict_tab, insights_tab, history_tab = st.tabs(["🔮 Predict", "📊 Model Insights", "📜 History"])


# ---------- Tab 1: Predict ----------

with predict_tab:
    heading("Property Details")

    with st.form(f"form_{memory.form_number}"):
        left, right = st.columns(2)
        with left:
            st.markdown("**🏗️ Property**")
            types, blocks = results["property_types"], results["blocks"]
            property_type = st.selectbox("Property Type", types, index=types.index("House"))
            block = st.selectbox("Block / Sector", blocks, index=blocks.index("G"))
            area = st.number_input("Area (Marla)", 0.0, 40.0, 5.0, step=0.5)
        with right:
            st.markdown("**✨ Features**")
            bedrooms = st.number_input("Bedrooms (0 for plots)", 0, 10, 4)
            bathrooms = st.number_input("Bathrooms (0 for plots)", 0, 10, 4)
            grey = st.checkbox("Grey structure (not finished)")
            installments = st.checkbox("Sold on installments")

        left, right = st.columns(2)
        predict = left.form_submit_button("🔮 Predict", type="primary", use_container_width=True)
        reset = right.form_submit_button("🔄 Reset", use_container_width=True)

    if reset:
        memory.form_number += 1
        memory.latest = None
        st.rerun()

    if predict:
        if area <= 0:
            st.error("⚠️ Area must be greater than 0.")
        elif "Plot" in property_type and (bedrooms or bathrooms):
            st.error("⚠️ A plot has no bedrooms or bathrooms. Set them to 0.")
        else:
            details = {
                "PropertyType": property_type, "Block": block, "Area_Marla": area,
                "Bedrooms": bedrooms, "Bathrooms": bathrooms,
                "GreyStructure": int(grey), "OnInstallments": int(installments),
            }
            price = float(model.predict(pd.DataFrame([details]))[0])
            memory.latest = {
                "Time": datetime.now().strftime("%H:%M:%S"),
                **details,
                "Price": price,
                "Low": price * results["low"],
                "High": price * results["high"],
                "Category": "Expensive" if price > median else "Affordable",
            }
            memory.history.append(memory.latest)

    if memory.latest:
        latest = memory.latest
        category = latest["Category"].lower()
        label = (f"💰 Expensive (above {money(median)})" if category == "expensive"
                 else f"🏡 Affordable (up to {money(median)})")
        st.markdown(f"""
        <div class="result-banner {category}">
            <div class="result-label">{label}</div>
            <div class="result-price"><small>PREDICTED PRICE</small>{money(latest['Price'])}</div>
        </div>
        """, unsafe_allow_html=True)

        low, middle, high = st.columns(3)
        low.metric("Low estimate", money(latest["Low"]))
        middle.metric("Predicted price", money(latest["Price"]))
        high.metric("High estimate", money(latest["High"]))
        st.caption(f"Exact amount: PKR {latest['Price']:,.0f}. Most real prices (8 out of 10) fall between the "
                   f"low and high estimates. On unseen listings the model was off by about "
                   f"{results['error_percent']:.0f}% on average.")
        st.download_button("⬇️ Download This Prediction (CSV)", to_csv([latest]),
                           "prediction.csv", use_container_width=True)


# ---------- Tab 2: Model Insights ----------

with insights_tab:
    heading("What drives this model's predictions?")
    importance = results["importance"]
    chart = px.bar(x=importance.values, y=importance.index, orientation="h",
                   labels={"x": "Importance", "y": "Feature"},
                   color=importance.values, color_continuous_scale=[design.TEAL, design.PURPLE])
    st.plotly_chart(design.style_chart(chart, memory.dark, 420), use_container_width=True, theme=None)
    st.caption("Longer bars mean the feature has more influence on the predicted price.")

    heading("Model Summary")
    summary = {
        "Algorithm": "Ridge Regression",
        "R² (test)": f"{results['r2']:.2f}",
        "Avg Price Error": f"±{results['error_percent']:.1f}%",
        "Avg Error (PKR)": money(results["error_pkr"]),
        "Category Accuracy": f"{results['accuracy']:.1%}",
        "CV Category Accuracy": f"{results['cv_accuracy']:.1%}",
    }
    columns = st.columns(3) + st.columns(3)
    for column, (name, value) in zip(columns, summary.items()):
        column.metric(name, value)
    st.caption(f"Trained on {results['listings']} real for-sale listings.")


# ---------- Tab 3: History ----------

with history_tab:
    if not memory.history:
        st.info("No predictions yet. Go to the **Predict** tab to get started.")
    else:
        history = pd.DataFrame(memory.history)

        total, expensive, affordable = st.columns(3)
        total.metric("Total Predictions", len(history))
        expensive.metric("Expensive", (history["Category"] == "Expensive").sum())
        affordable.metric("Affordable", (history["Category"] == "Affordable").sum())

        heading("Prediction Log")
        st.table(pd.DataFrame({
            "Time": history["Time"],
            "Type": history["PropertyType"],
            "Block": history["Block"],
            "Marla": history["Area_Marla"].map("{:g}".format),
            "Predicted Price": history["Price"].map(money),
            "Category": history["Category"],
        }).set_index("Time"))
        st.download_button("⬇️ Download Full History (CSV)", to_csv(memory.history),
                           "prediction_history.csv", use_container_width=True)

        if len(history) > 1:
            heading("Predicted Price Trend")
            chart = px.line(x=history["Time"], y=history["Price"] / 1e5, markers=True,
                            labels={"x": "Time", "y": "Predicted price (Lacs)"})
            chart.update_traces(line_color=design.PURPLE, marker=dict(size=9, color=design.TEAL))
            st.plotly_chart(design.style_chart(chart, memory.dark, 320), use_container_width=True, theme=None)

        if st.button("🗑️ Clear History", use_container_width=True):
            memory.history = []
            st.rerun()


# ---------- 3D background ----------

design.show_3d_background(memory.dark, len(memory.history), memory.latest["Category"] if memory.latest else "")
