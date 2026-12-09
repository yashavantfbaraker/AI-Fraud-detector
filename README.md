# FraudGuard AI – Real-Time Anomaly Detection for Fraud Prevention

An AI-powered financial transaction monitoring dashboard that detects anomalous transaction behavior in real time using the **Isolation Forest** machine learning algorithm, **SQLite** persistence, and interactive **Plotly** analytics.

## Architecture

- **Frontend**: React 19, TypeScript, Tailwind CSS v4, Plotly.js, Lucide Icons
- **Live Server & ML Runtime**: Express + TypeScript Isolation Forest engine (`server/mlModel.ts`) + SQLite (`server/db.ts`) on port `3000`
- **Python FastAPI + Scikit-Learn Backend (`/backend/`)**: Complete `FastAPI`, `scikit-learn` (`IsolationForest`), `pandas`, `numpy`, and `sqlite3` backend sharing the same `data/fraudguard.db` schema.

## Features

1. **Executive Overview Dashboard**: Total transactions processed, normal vs. suspicious/high-risk counts, anomaly rate, live activity graph, risk distribution, and recent transaction feed.
2. **Real-Time Transaction Monitoring**: Live transaction table with Transaction ID, fictional Customer ID, amount, merchant, location, timestamp, status, and 0–100 ML risk score, plus **Generate Transaction** and manual test transaction submission.
3. **Isolation Forest ML Detection**: Evaluates 5 engineered features (`log_amount`, `tx_frequency_1h`, `distance_km`, `spend_deviation`, `merchant_risk_index`), assigns a 0–100 Risk Score, classifies into **Low Risk**, **Medium Risk**, and **High Risk**, and explains why each alert was triggered.
4. **Fraud Alert Triage**: Instant suspicious transaction notifications, detailed reason breakdowns, and review workflow (`Reviewed`, `Confirmed Fraud`, `Cleared`).
5. **Interactive Plotly Analytics**: Time-series anomaly tracking, normal vs. suspicious hourly comparisons, risk score distribution, amount vs. risk scatter analysis, and geographic activity breakdown.
6. **Transaction History & Detail Drawer**: Full search, risk level & status filters, and slide-over inspection panel with Isolation Forest feature contribution bars.
7. **Continuous Demo Mode**: Real-time transaction stream toggle demonstrating normal purchases alongside sudden fraud spikes.

## Running in VS Code

### Option A: Full-Stack Node/Express + Vite (Single Command)

1. Open the project folder in **VS Code**.
2. Open the integrated terminal (`Ctrl + \`` / `Cmd + \``).
3. Install dependencies:
   ```bash
   npm install
   ```
4. Start the full-stack server (port `3000`):
   ```bash
   npm run dev
   ```
5. Open `http://localhost:3000` in your browser.

### Option B: Running the Python FastAPI + Scikit-Learn Backend Alongside Vite

1. Open a terminal in **VS Code** and create a Python virtual environment:
   ```bash
   cd backend
   python -m venv .venv
   # Windows:
   .venv\Scripts\activate
   # macOS / Linux:
   source .venv/bin/activate
   ```
2. Install Python ML dependencies:
   ```bash
   pip install -r requirements.txt
   ```
3. Start the FastAPI server with Uvicorn:
   ```bash
   uvicorn main:app --reload --port 8000
   ```
4. FastAPI interactive docs are available at `http://localhost:8000/docs`.
5. In a second VS Code terminal, run `npm run dev` (or configure `vite.config.ts` proxy to `http://127.0.0.1:8000` if running standalone Vite).

## Security Practices

- Uses strictly fictional customer profiles (`CUST-1001` – `CUST-1010`).
- Rejects payloads resembling real payment card numbers or banking credentials.
- Uses parameterized SQLite queries throughout.
- Never exposes API keys or secrets in frontend bundles.
