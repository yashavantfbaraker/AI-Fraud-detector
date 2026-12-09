"""
FraudGuard AI — Pydantic Request & Response Schemas
Validates incoming transaction payloads and enforces fictional customer constraints.
"""

from typing import Literal, Optional
from pydantic import BaseModel, Field, field_validator
import re


class TransactionCreate(BaseModel):
    customerId: Optional[str] = Field(default=None, max_length=24)
    amount: float = Field(..., gt=0, le=250000, description="Transaction amount in USD")
    merchantName: str = Field(..., min_length=2, max_length=80)
    merchantCategory: str = Field(default="General Retail", max_length=60)
    merchantRiskIndex: Optional[float] = Field(default=None, ge=0.0, le=1.0)
    location: str = Field(..., min_length=2, max_length=80)
    txFrequency1h: Optional[int] = Field(default=None, ge=1, le=50)

    @field_validator("merchantName", "customerId")
    @classmethod
    def reject_real_card_numbers(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return value
        compact = re.sub(r"[\s-]", "", value)
        if re.search(r"\b\d{13,19}\b", compact):
            raise ValueError("Real payment card numbers are prohibited. Use fictional customer IDs.")
        return value.strip()


class GenerateTransactionRequest(BaseModel):
    mode: Literal["auto", "normal", "suspicious", "high_risk"] = "auto"


class AlertReviewUpdate(BaseModel):
    reviewStatus: Literal["Pending", "Reviewed", "Confirmed Fraud", "Cleared"]
    reviewerNote: str = Field(default="", max_length=300)
