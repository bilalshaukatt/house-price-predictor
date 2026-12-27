"""
THE DESIGN PART
Colours, styling and the 3D animated background.
"""
import json
from pathlib import Path

import streamlit as st
import streamlit.components.v1 as components

ASSETS = Path(__file__).parent / "assets"

PURPLE, TEAL = "#6C5CE7", "#00CEC9"

# style.css uses these colours, for example var(--text)
DARK = {
    "text": "#F5F6FA", "muted": "#DDE1F0",
    "page-1": "#0b0e17", "page-2": "#151a2b", "sidebar": "rgba(11,14,23,0.72)",
    "card": "rgba(18,22,42,0.80)", "card-border": "rgba(255,255,255,0.12)",
    "input": "#1d2338", "input-border": "rgba(255,255,255,0.28)",
    "expensive": "#FF9B9A", "affordable": "#00E5A0",
}
LIGHT = {
    "text": "#1a1a2e", "muted": "#3b4058",
    "page-1": "#eef1fb", "page-2": "#f7f8fd", "sidebar": "rgba(247,248,253,0.75)",
    "card": "rgba(255,255,255,0.86)", "card-border": "rgba(20,20,43,0.08)",
    "input": "#ffffff", "input-border": "rgba(20,20,43,0.25)",
    "expensive": "#b3261e", "affordable": "#00694a",
}


@st.cache_data
def read_asset(name):
    return (ASSETS / name).read_text(encoding="utf-8")


def apply_style(dark):
    """Add the font, the colours and style.css to the page."""
    colours = "".join(f"--{name}:{value};" for name, value in (DARK if dark else LIGHT).items())
    css = read_asset("font.css") + f":root{{{colours}}}\n" + read_asset("style.css")
    st.markdown(f"<style>{css}</style>", unsafe_allow_html=True)


def style_chart(fig, dark, height):
    """Give a chart the same font and colours as the rest of the app."""
    fig.update_layout(
        height=height, margin=dict(l=20, r=20, t=20, b=20), coloraxis_showscale=False,
        paper_bgcolor="rgba(0,0,0,0)", plot_bgcolor="rgba(0,0,0,0)",
        font=dict(color=(DARK if dark else LIGHT)["text"], family="Poppins, Segoe UI, sans-serif", size=14),
    )
    fig.update_xaxes(gridcolor="rgba(128,128,128,0.25)", automargin=True)
    fig.update_yaxes(gridcolor="rgba(128,128,128,0.25)", automargin=True)
    return fig


def show_3d_background(dark, prediction_count, last_category):
    """Draw the 3D city. Every new prediction sends a shockwave through it
    (gold = expensive, green = affordable)."""
    components.html(f"""
    <script>
        const page = window.parent;
        if (!page.__bg3d) {{   // add the city only once
            const script = page.document.createElement("script");
            script.textContent = {json.dumps(read_asset("background3d.js"))};
            page.document.body.appendChild(script);
        }}
        const city = page.__bg3d;
        city.setTheme({json.dumps(dark)});
        if (city.lastToken !== null && {prediction_count} > city.lastToken) city.burst("{last_category.lower()}");
        city.lastToken = {prediction_count};
    </script>
    """, height=0)
