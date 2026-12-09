"""
FraudGuard AI — FastAPI Application Entry Point
Exposes REST API endpoints for transaction ingestion, Isolation Forest scoring,
fraud alert management, and analytical telemetry backed by SQLite.
"""

from datetime import datetime, timezone
import json
import math
import random
import sqlite3
from pathlib import Path
from typing import Optional
import uuid

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware

from ml_model import ml_engine
from schemas import AlertReviewUpdate, GenerateTransactionRequest, TransactionCreate

DB_PATH = Path(__file__).resolve().parent.parent / "data" / "fraudguard.db"
DB_PATH.parent.mkdir(parents=True, exist_ok=True)

app = FastAPI(
    title="FraudGuard AI API",
    description="Real-time financial transaction monitoring and Isolation Forest anomaly detection.",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000", "http://localhost:5173"],
    allow_credentials=False,
    allow_methods=["GET", "POST", "PATCH"],
    allow_headers=["Content-Type"],
)


def get_conn() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    r = 6371.0
    dlat = math.radians(lat2 - lat1)
    dlng = math.radians(lng2 - lng1)
    a = (
        math.sin(dlat / 2) ** 2
        + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(dlng / 2) ** 2
    )
    return r * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))


@app.get("/api/health")
def health_check():
    return {
        "status": "ok",
        "service": "FraudGuard AI FastAPI + Scikit-Learn",
        "algorithm": "IsolationForest",
        "n_estimators": ml_engine.n_estimators,
    }


@app.get("/api/transactions")
def list_transactions(
    search: str = Query(default="", max_length=80),
    riskLevel: str = Query(default="All", max_length=24),
    status: str = Query(default="All", max_length=24),
    limit: int = Query(default=100, ge=1, le=250),
):
    conn = get_conn()
    try:
        clauses = []
        params = []
        if search.strip():
            q = f"%{search.strip()}%"
            clauses.append(
                "(id LIKE ? OR customer_id LIKE ? OR customer_name LIKE ? OR merchant_name LIKE ? OR location LIKE ?)"
            )
            params.extend([q, q, q, q, q])
        if riskLevel != "All":
            clauses.append("risk_level = ?")
            params.append(riskLevel)
        if status != "All":
            clauses.append("status = ?")
            params.append(status)

        where = f"WHERE {' AND '.join(clauses)}" if clauses else ""
        params.append(limit)
        rows = conn.execute(
            f"SELECT * FROM transactions {where} ORDER BY tx_timestamp DESC LIMIT ?",
            params,
        ).fetchall()

        items = []
        for r in rows:
            d = dict(r)
            d["anomaly_reasons"] = json.loads(d.get("anomaly_reasons") or "[]")
            d["feature_contributions"] = json.loads(d.get("feature_contributions") or "[]")
            items.append(d)
        return {"transactions": items, "count": len(items)}
    finally:
        conn.close()


@app.post("/api/transactions", status_code=201)
def create_transaction(payload: TransactionCreate):
    conn = get_conn()
    try:
        customers = conn.execute("SELECT * FROM customers").fetchall()
        if not customers:
            raise HTTPException(status_code=500, detail="Customer baselines not initialized.")

        customer = None
        if payload.customerId:
            customer = conn.execute(
                "SELECT * FROM customers WHERE customer_id = ?", (payload.customerId,)
            ).fetchone()
        if customer is None:
            customer = random.choice(customers)

        now_iso = datetime.now(timezone.utc).isoformat()
        distance_km = 8.0 if payload.location.lower() == customer["home_city"].lower() else 3400.0
        freq_1h = payload.txFrequency1h or 1
        merchant_risk = payload.merchantRiskIndex if payload.merchantRiskIndex is not None else 0.18

        pred = ml_engine.predict(
            amount=payload.amount,
            tx_frequency_1h=freq_1h,
            distance_km=distance_km,
            avg_customer_spend=float(customer["avg_spend"]),
            merchant_risk_index=merchant_risk,
            merchant_category=payload.merchantCategory,
            location=payload.location,
            home_location=customer["home_city"],
        )

        tx_id = f"TXN-{uuid.uuid4().hex[:8].upper()}"
        spend_ratio = round(payload.amount / max(float(customer["avg_spend"]), 15.0), 2)

        conn.execute(
            """
            INSERT INTO transactions (
              id, customer_id, customer_name, amount, merchant_name, merchant_category,
              location, country_code, is_foreign, tx_timestamp, tx_frequency_1h,
              avg_customer_spend, spend_deviation_ratio, merchant_risk_index, distance_km,
              isolation_score, avg_path_length, risk_score, risk_level, status,
              anomaly_reasons, feature_contributions, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                tx_id,
                customer["customer_id"],
                customer["full_name"],
                round(payload.amount, 2),
                payload.merchantName,
                payload.merchantCategory,
                payload.location,
                "INTL" if distance_km > 100 else customer["country_code"],
                1 if distance_km > 100 else 0,
                now_iso,
                freq_1h,
                customer["avg_spend"],
                spend_ratio,
                merchant_risk,
                round(distance_km),
                pred.isolation_score,
                8.0,
                pred.risk_score,
                pred.risk_level,
                pred.recommended_status,
                json.dumps(pred.anomaly_reasons),
                json.dumps(pred.feature_contributions),
                now_iso,
            ),
        )

        created_alert = None
        if pred.risk_level != "Low Risk":
            alert_id = f"ALT-{uuid.uuid4().hex[:8].upper()}"
            conn.execute(
                """
                INSERT INTO fraud_alerts (
                  id, transaction_id, customer_id, customer_name, amount, merchant_name,
                  merchant_category, location, tx_timestamp, risk_score, risk_level,
                  reasons, review_status, reviewer_note, reviewed_at, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending', '', NULL, ?)
                """,
                (
                    alert_id,
                    tx_id,
                    customer["customer_id"],
                    customer["full_name"],
                    round(payload.amount, 2),
                    payload.merchantName,
                    payload.merchantCategory,
                    payload.location,
                    now_iso,
                    pred.risk_score,
                    pred.risk_level,
                    json.dumps(pred.anomaly_reasons),
                    now_iso,
                ),
            )
            created_alert = {"id": alert_id, "transaction_id": tx_id, "risk_score": pred.risk_score}

        conn.commit()
        return {"transaction": {"id": tx_id, "risk_score": pred.risk_score, "risk_level": pred.risk_level}, "alert": created_alert}
    finally:
        conn.close()


@app.get("/api/alerts")
def list_alerts(reviewStatus: str = "All", riskLevel: str = "All"):
    conn = get_conn()
    try:
        clauses = []
        params = []
        if reviewStatus != "All":
            clauses.append("review_status = ?")
            params.append(reviewStatus)
        if riskLevel != "All":
            clauses.append("risk_level = ?")
            params.append(riskLevel)
        where = f"WHERE {' AND '.join(clauses)}" if clauses else ""
        rows = conn.execute(
            f"SELECT * FROM fraud_alerts {where} ORDER BY tx_timestamp DESC LIMIT 150", params
        ).fetchall()
        alerts = []
        for r in rows:
            d = dict(r)
            d["reasons"] = json.loads(d.get("reasons") or "[]")
            alerts.append(d)
        return {"alerts": alerts, "count": len(alerts)}
    finally:
        conn.close()


@app.patch("/api/alerts/{alert_id}/review")
def review_alert(alert_id: str, payload: AlertReviewUpdate):
    conn = get_conn()
    try:
        existing = conn.execute("SELECT * FROM fraud_alerts WHERE id = ?", (alert_id,)).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Fraud alert not found.")
        now_iso = datetime.now(timezone.utc).isoformat()
        tx_status = (
            "Approved"
            if payload.reviewStatus == "Cleared"
            else "Blocked" if payload.reviewStatus == "Confirmed Fraud" else "Reviewed"
        )
        conn.execute(
            "UPDATE fraud_alerts SET review_status = ?, reviewer_note = ?, reviewed_at = ? WHERE id = ?",
            (payload.reviewStatus, payload.reviewerNote, now_iso, alert_id),
        )
        conn.execute("UPDATE transactions SET status = ? WHERE id = ?", (tx_status, existing["transaction_id"]))
        conn.commit()
        updated = dict(conn.execute("SELECT * FROM fraud_alerts WHERE id = ?", (alert_id,)).fetchone())
        updated["reasons"] = json.loads(updated.get("reasons") or "[]")
        return {"alert": updated}
    finally:
        conn.close()
