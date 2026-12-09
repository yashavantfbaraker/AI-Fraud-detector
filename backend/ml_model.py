"""
FraudGuard AI — Scikit-Learn Isolation Forest Anomaly Detection Engine
Trains an IsolationForest model on baseline transaction features using NumPy & Pandas,
computes calibrated 0-100 risk scores, and produces human-readable anomaly explanations.
"""

from dataclasses import dataclass
from typing import Dict, List
import numpy as np
import pandas as pd
from sklearn.ensemble import IsolationForest


FEATURE_COLUMNS = [
    "log_amount",
    "tx_frequency_1h",
    "log_distance_km",
    "spend_deviation",
    "merchant_risk_index",
]


@dataclass
class PredictionOutput:
    isolation_score: float
    risk_score: int
    risk_level: str
    recommended_status: str
    anomaly_reasons: List[str]
    feature_contributions: List[Dict[str, object]]


class FraudIsolationForestModel:
    def __init__(self, n_estimators: int = 150, contamination: float = 0.05, random_state: int = 42):
        self.n_estimators = n_estimators
        self.contamination = contamination
        self.random_state = random_state
        self.model = IsolationForest(
            n_estimators=n_estimators,
            max_samples=256,
            contamination=contamination,
            random_state=random_state,
        )
        self._feature_means: np.ndarray = np.zeros(len(FEATURE_COLUMNS))
        self._feature_stds: np.ndarray = np.ones(len(FEATURE_COLUMNS))
        self._train_baseline()

    def _train_baseline(self) -> None:
        """Generates a calibrated baseline dataset of normal financial transactions and fits IsolationForest."""
        rng = np.random.default_rng(self.random_state)
        n_samples = 800

        amounts = np.clip(np.exp(rng.normal(4.15, 0.88, n_samples)) - 1.0, 5.0, 950.0)
        freq_1h = np.clip(np.round(np.abs(rng.normal(1.2, 0.55, n_samples))), 1, 4)
        distances = np.clip(np.abs(rng.normal(14.0, 22.0, n_samples)), 0.0, 250.0)
        spend_dev = np.clip(np.abs(rng.normal(1.0, 0.42, n_samples)), 0.15, 2.8)
        merchant_risk = np.clip(rng.normal(0.16, 0.07, n_samples), 0.04, 0.38)

        df = pd.DataFrame(
            {
                "log_amount": np.log1p(amounts),
                "tx_frequency_1h": freq_1h,
                "log_distance_km": np.log1p(distances),
                "spend_deviation": spend_dev,
                "merchant_risk_index": merchant_risk,
            }
        )

        self._feature_means = df[FEATURE_COLUMNS].mean().to_numpy()
        self._feature_stds = np.maximum(df[FEATURE_COLUMNS].std().to_numpy(), 1e-4)
        self.model.fit(df[FEATURE_COLUMNS])

    def predict(
        self,
        amount: float,
        tx_frequency_1h: int,
        distance_km: float,
        avg_customer_spend: float,
        merchant_risk_index: float,
        merchant_category: str,
        location: str,
        home_location: str,
    ) -> PredictionOutput:
        safe_avg = max(avg_customer_spend, 15.0)
        spend_ratio = amount / safe_avg

        vector_df = pd.DataFrame(
            [
                {
                    "log_amount": float(np.log1p(max(0.0, amount))),
                    "tx_frequency_1h": float(max(1, tx_frequency_1h)),
                    "log_distance_km": float(np.log1p(max(0.0, distance_km))),
                    "spend_deviation": float(spend_ratio),
                    "merchant_risk_index": float(np.clip(merchant_risk_index, 0.0, 1.0)),
                }
            ]
        )

        # decision_function > 0 for inliers, < 0 for outliers; score_samples is negated anomaly score
        raw_score_sample = float(self.model.score_samples(vector_df[FEATURE_COLUMNS])[0])
        isolation_score = float(np.clip(-raw_score_sample, 0.30, 0.90))

        # Z-score deviations relative to training distribution for explainability
        vec = vector_df[FEATURE_COLUMNS].to_numpy()[0]
        z_scores = np.maximum(0.0, (vec - self._feature_means) / self._feature_stds)

        base_score = max(0.0, (isolation_score - 0.41) / 0.38) * 62.0
        severity_boost = float(np.sum(np.minimum(9.5, np.maximum(0.0, z_scores - 2.1) * 2.6)))
        risk_score = int(np.clip(round(base_score + severity_boost), 4, 99))

        if risk_score >= 70:
            risk_level = "High Risk"
            recommended_status = "Blocked"
        elif risk_score >= 40:
            risk_level = "Medium Risk"
            recommended_status = "Flagged"
        else:
            risk_level = "Low Risk"
            recommended_status = "Approved"

        reasons: List[str] = []
        if spend_ratio >= 4.0:
            reasons.append(
                f"Spending deviation: ${amount:,.2f} is {spend_ratio:.1f}x above customer baseline (${safe_avg:.0f})."
            )
        elif amount >= 1800:
            reasons.append(f"Unusual transaction amount: ${amount:,.2f} exceeds normal distribution.")

        if tx_frequency_1h >= 4:
            reasons.append(
                f"High transaction velocity: {tx_frequency_1h} transactions detected in the last 60 minutes."
            )

        if distance_km >= 900:
            reasons.append(
                f"Unusual location pattern: {location} is {round(distance_km):,} km from home ({home_location})."
            )

        if merchant_risk_index >= 0.60:
            reasons.append(
                f"High-risk merchant category: {merchant_category} (risk index {merchant_risk_index:.2f})."
            )

        if not reasons and risk_score >= 40:
            reasons.append(f"Multi-feature Isolation Forest anomaly detected (score {isolation_score:.3f}).")

        contributions = [
            {
                "feature": "amount",
                "label": "Transaction Amount",
                "impact": int(min(100, max(4, (z_scores[0] / 5.5) * 100))),
                "observed": f"${amount:.2f}",
                "baseline": f"${safe_avg:.2f} avg",
            },
            {
                "feature": "velocity",
                "label": "1h Velocity",
                "impact": int(min(100, max(4, (z_scores[1] / 5.5) * 100))),
                "observed": f"{tx_frequency_1h} tx/hr",
                "baseline": "1-2 tx/hr",
            },
            {
                "feature": "location",
                "label": "Geo Distance",
                "impact": int(min(100, max(4, (z_scores[2] / 5.5) * 100))),
                "observed": f"{round(distance_km):,} km",
                "baseline": "< 50 km",
            },
            {
                "feature": "deviation",
                "label": "Spend Deviation",
                "impact": int(min(100, max(4, (z_scores[3] / 5.5) * 100))),
                "observed": f"{spend_ratio:.1f}x",
                "baseline": "0.5x-1.8x",
            },
            {
                "feature": "merchant",
                "label": "Merchant Risk",
                "impact": int(min(100, max(4, (z_scores[4] / 5.5) * 100))),
                "observed": f"{merchant_risk_index:.2f}",
                "baseline": "0.08-0.25",
            },
        ]

        return PredictionOutput(
            isolation_score=round(isolation_score, 4),
            risk_score=risk_score,
            risk_level=risk_level,
            recommended_status=recommended_status,
            anomaly_reasons=reasons,
            feature_contributions=contributions,
        )


ml_engine = FraudIsolationForestModel()
