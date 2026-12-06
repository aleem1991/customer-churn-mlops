"""
api.py — Customer Churn Prediction MLOps
Owner: Aleem
FastAPI REST backend serving predictions, dataset analytics, drift monitoring,
batch CSV scoring, retention messaging, and the React.js frontend.
"""

import gc
import io
import os
import sys
from typing import Any, Dict, List, Optional

import numpy as np
import pandas as pd
from fastapi import FastAPI, File, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

SRC_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.abspath(os.path.join(SRC_DIR, '..'))
sys.path.append(SRC_DIR)
sys.path.append(os.path.join(PROJECT_ROOT, 'monitoring'))

from predict import get_lite_model_info, get_model_info, predict, predict_lite

DATA_DIR = os.path.join(PROJECT_ROOT, 'data')
FRONTEND_DIST = os.path.join(PROJECT_ROOT, 'frontend', 'dist')

_analytics_cache: Optional[Dict[str, Any]] = None
_drift_cache: Optional[Dict[str, Any]] = None
_sample_pool_cache: Optional[pd.DataFrame] = None

app = FastAPI(
    title="Customer Churn Prediction API",
    description="""
    Local-first MLOps API powering the React.js Churn Intelligence Platform.

    ## Endpoints
    - **POST /predict** — Predict churn for a single customer
    - **POST /predict/batch** — Predict churn for multiple customers
    - **POST /api/predict/csv** — Upload and score a customer CSV file
    - **POST /api/retention-message** — Generate personalised retention script (Local AI or OpenAI)
    - **GET /api/analytics** — Dataset EDA & hypothesis statistics (50,000 rows)
    - **GET /api/sample-customers** — Real customer profiles from the dataset
    - **GET /api/drift** — Feature & dataset drift audit (KS-test & Chi-Square)
    - **GET /health** — API and model health status
    - **GET /model_info** — Active champion model metrics & leaderboard
    """,
    version="2.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


def _get_raw_df(usecols: Optional[List[str]] = None) -> pd.DataFrame:
    raw_path = os.path.join(DATA_DIR, 'customer_churn_raw.csv')
    if not os.path.exists(raw_path):
        raise FileNotFoundError(f"Dataset not found at {raw_path}")
    return pd.read_csv(raw_path, usecols=usecols)


def _enrich_derived(d: Dict[str, Any]) -> Dict[str, Any]:
    avg_data = float(d.get('avg_data_usage_gb', 10.0) or 0.0)
    last_data = float(d.get('last_30d_data_gb', 7.0) or 0.0)
    tenure = float(d.get('tenure_months', 6) or 0.0)
    complaints = float(d.get('num_complaints', 0) or 0.0)
    monthly = float(d.get('monthly_charges', 599.0) or 0.0)
    total = float(d.get('total_charges') if d.get('total_charges') is not None else monthly * max(tenure, 1))

    d['total_charges'] = total
    d['account_age_days'] = d.get('account_age_days', int(tenure * 30))
    d['usage_decline_score'] = (last_data - avg_data) / (avg_data + 0.01)
    d['complaint_intensity'] = complaints / (tenure + 0.01)
    d['value_score'] = total / (tenure + 0.01)
    return d


# ── Request Schemas ────────────────────────────────────────────
class CustomerRecord(BaseModel):
    # Contract & Billing
    contract_type: str = Field(default="Month-to-Month")
    plan_type: str = Field(default="Monthly")
    tenure_months: int = Field(default=6)
    payment_method: str = Field(default="Manual")
    monthly_charges: float = Field(default=599.0)
    total_charges: Optional[float] = Field(default=None)
    num_products: int = Field(default=1)
    paperless_billing: int = Field(default=1)
    bill_increase_3m: float = Field(default=0.05)
    days_to_renewal: int = Field(default=30)
    # Usage & Engagement
    avg_data_usage_gb: float = Field(default=10.0)
    last_30d_data_gb: float = Field(default=7.0)
    avg_monthly_calls: int = Field(default=100)
    last_30d_calls: int = Field(default=80)
    days_since_last_login: int = Field(default=5)
    usage_trend_3m: float = Field(default=-0.10)
    engagement_index: float = Field(default=0.50)
    feature_adoption_rate: float = Field(default=0.40)
    # Service & Quality
    num_complaints: int = Field(default=1)
    complaint_resolution: str = Field(default="Resolved")
    csat_score: float = Field(default=7.0)
    nps_score: int = Field(default=20)
    num_support_calls: int = Field(default=2)
    avg_resolution_days: float = Field(default=3.0)
    # Risk & Incentives
    payment_delays: int = Field(default=0)
    discount_used: int = Field(default=0)
    discount_expiry_days: int = Field(default=999)
    refund_requested: int = Field(default=0)
    credit_card_expiry: int = Field(default=0)
    # Demographics
    customer_age: int = Field(default=35)
    gender: str = Field(default="Male")
    city_tier: str = Field(default="Metro")
    income_segment: str = Field(default="Mid")
    tech_savviness: str = Field(default="Medium")
    referral_source: str = Field(default="Organic")
    competitor_offer: int = Field(default=0)
    # Additional
    roaming_usage: int = Field(default=0)
    international_calls: int = Field(default=0)
    num_devices: int = Field(default=2)
    avg_session_duration: float = Field(default=25.0)
    agent_quality_score: float = Field(default=7.0)
    last_complaint_days: int = Field(default=30)
    last_payment_days: int = Field(default=15)
    disputed_bills: int = Field(default=0)
    market_tenure_years: float = Field(default=5.0)

    class Config:
        json_schema_extra = {
            "example": {
                "contract_type": "Month-to-Month",
                "tenure_months": 3,
                "monthly_charges": 599,
                "num_complaints": 4,
                "csat_score": 3.2,
                "bill_increase_3m": 0.18,
                "discount_used": 1,
                "discount_expiry_days": 10,
                "competitor_offer": 1,
            }
        }


class LiteCustomerRecord(BaseModel):
    """Compact 15-input schema for Quick Predict mode (XGBoost-Lite, 0.9912 AUC)."""
    contract_type: str = Field(default="Month-to-Month")
    tenure_months: int = Field(default=6)
    monthly_charges: float = Field(default=599.0)
    bill_increase_3m: float = Field(default=0.05)
    days_to_renewal: int = Field(default=30)
    num_complaints: int = Field(default=1)
    complaint_resolution: str = Field(default="Resolved")
    csat_score: float = Field(default=7.0)
    payment_delays: int = Field(default=0)
    engagement_index: float = Field(default=0.50)
    discount_expiry_days: int = Field(default=999)
    usage_trend_3m: float = Field(default=-0.10)
    competitor_offer: int = Field(default=0)
    refund_requested: int = Field(default=0)
    last_complaint_days: int = Field(default=30)


class RetentionMessageRequest(BaseModel):
    customer_data: Dict[str, Any]
    prediction_result: Dict[str, Any]
    openai_api_key: Optional[str] = None


# ── Core Prediction Endpoints ──────────────────────────────────
@app.get("/health")
def health():
    try:
        info = get_model_info()
        return {
            "status": "healthy",
            "model_loaded": True,
            "model_name": info.get("model", "Champion Model"),
            "model_auc": info.get("auc", "N/A"),
            "threshold": info.get("threshold", 0.1),
            "mode": "local",
            "api_version": "2.0.0",
        }
    except Exception as e:
        return {"status": "degraded", "model_loaded": False, "error": str(e)}


@app.get("/model_info")
def model_info():
    try:
        return get_model_info()
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/model_info/lite")
def lite_model_info():
    try:
        return get_lite_model_info()
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/predict")
def predict_churn(record: CustomerRecord):
    """Predict churn probability, risk tier, and SHAP drivers for a single customer."""
    try:
        d = _enrich_derived(record.model_dump())
        return predict(d)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Prediction failed: {str(e)}")


@app.post("/predict/lite")
def predict_churn_lite(record: LiteCustomerRecord):
    """Quick prediction using only the top 15 customer inputs (XGBoost-Lite, AUC 0.9912)."""
    try:
        d = record.model_dump()
        d["complaint_intensity"] = float(d["num_complaints"]) / (float(d["tenure_months"]) + 0.01)
        return predict_lite(d)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Lite prediction failed: {str(e)}")


@app.post("/predict/batch")
def predict_batch(records: List[CustomerRecord]):
    """Predict churn for multiple customer records at once."""
    try:
        results = [predict(_enrich_derived(r.model_dump())) for r in records]
        return {
            "predictions": results,
            "count": len(results),
            "high_risk_count": sum(1 for r in results if r["churn_probability"] >= 0.5),
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Batch failed: {str(e)}")


@app.post("/api/predict/csv")
async def predict_csv(
    file: Optional[UploadFile] = File(default=None),
    limit: int = Query(default=100, ge=1, le=500),
):
    """Score an uploaded CSV file or sample rows from current drifted dataset."""
    try:
        if file is not None:
            raw_bytes = await file.read()
            df = pd.read_csv(io.BytesIO(raw_bytes))
            source_name = file.filename or "uploaded.csv"
        else:
            cur_path = os.path.join(DATA_DIR, "current", "new_policies.csv")
            if not os.path.exists(cur_path):
                cur_path = os.path.join(DATA_DIR, "customer_churn_raw.csv")
            df = pd.read_csv(cur_path)
            source_name = os.path.basename(cur_path)

        total_in_file = len(df)
        sample_df = df.head(limit).copy()
        rows_out = []
        tier_counts = {"Critical": 0, "High": 0, "Medium": 0, "Low": 0}

        for idx, row in sample_df.iterrows():
            rec = {k: (None if pd.isna(v) else v) for k, v in row.to_dict().items()}
            cid = rec.get("customer_id", f"ROW-{idx + 1}")
            enriched = _enrich_derived(rec)
            res = predict(enriched)
            tier = res["risk_tier"]
            tier_counts[tier] = tier_counts.get(tier, 0) + 1
            rows_out.append({
                "customer_id": cid,
                "contract_type": rec.get("contract_type", "N/A"),
                "tenure_months": rec.get("tenure_months", 0),
                "monthly_charges": round(float(rec.get("monthly_charges", 0) or 0), 2),
                "num_complaints": int(rec.get("num_complaints", 0) or 0),
                "csat_score": round(float(rec.get("csat_score", 0) or 0), 1),
                "churn_probability": res["churn_probability"],
                "risk_tier": tier,
                "churn_label": res["churn_label"],
                "retention_action": res["retention_action"],
                "top_driver": next(iter(res.get("shap_explanation", {})), "N/A"),
            })

        probs = [r["churn_probability"] for r in rows_out]
        return {
            "source_file": source_name,
            "total_rows_in_file": total_in_file,
            "scored_count": len(rows_out),
            "avg_churn_probability": round(float(np.mean(probs)), 4) if probs else 0.0,
            "tier_counts": tier_counts,
            "results": sorted(rows_out, key=lambda x: x["churn_probability"], reverse=True),
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"CSV scoring failed: {str(e)}")


# ── Retention Message Endpoint ─────────────────────────────────
def _build_local_retention_message(customer_data: Dict[str, Any], prediction_result: Dict[str, Any]) -> Dict[str, Any]:
    risk_tier = prediction_result.get("risk_tier", "Medium")
    prob = float(prediction_result.get("churn_probability", 0.0))
    contract = customer_data.get("contract_type", "Month-to-Month")
    tenure = int(customer_data.get("tenure_months", 6) or 6)
    monthly = float(customer_data.get("monthly_charges", 599) or 599)
    complaints = int(customer_data.get("num_complaints", 0) or 0)
    bill_inc = float(customer_data.get("bill_increase_3m", 0) or 0)
    csat = float(customer_data.get("csat_score", 7.0) or 7.0)
    days_renewal = int(customer_data.get("days_to_renewal", 30) or 30)
    competitor = bool(customer_data.get("competitor_offer", 0))
    discount_exp = int(customer_data.get("discount_expiry_days", 999) or 999)

    reasons = []
    if complaints >= 2 or csat <= 5.0:
        reasons.append("recent service experience concerns")
    if bill_inc >= 0.10:
        reasons.append(f"your recent {bill_inc:.0%} billing adjustment")
    if discount_exp <= 30 and customer_data.get("discount_used"):
        reasons.append("your promotional discount expiring soon")
    if competitor:
        reasons.append("competitive plan options in the market")

    ack = (
        f"We noticed {' and '.join(reasons[:2])}"
        if reasons
        else f"Thank you for being with us for {tenure} month(s) on your {contract} plan"
    )

    if risk_tier == "Critical":
        offer = (
            f"we're assigning a senior specialist to resolve any open issues within 24 hours "
            f"and applying an immediate 25% loyalty credit (₹{monthly * 0.25:,.0f} off) on your next 3 bills"
        )
        cta = "Reply 'CALLBACK' or confirm a 10-minute priority call slot today so we can lock this in for you."
    elif risk_tier == "High":
        offer = (
            f"we'd like to offer an exclusive 20% renewal discount (saving ₹{monthly * 0.20:,.0f}/month) "
            f"and a complimentary plan review before your renewal in {days_renewal} days"
        )
        cta = "Click your personalised offer link in the app or reply 'SAVE20' to activate it immediately."
    elif risk_tier == "Medium":
        offer = (
            "we've credited 500 bonus loyalty points to your account along with an optional "
            "flex-plan upgrade check to make sure you're getting full value"
        )
        cta = "Let us know if you'd like a quick 5-minute plan optimization check this week."
    else:
        offer = "you've unlocked early access to our multi-product bundle perks and loyalty rewards"
        cta = "Explore your member benefits anytime in the MyAccount portal."

    msg = f"Hi there! {ack}, and we truly value having you as a customer ({prob:.0%} risk check). To make things right, {offer}. {cta}"
    return {"message": msg, "mode": "local_template"}


@app.post("/api/retention-message")
def generate_retention_message_endpoint(req: RetentionMessageRequest):
    """Generate a personalised retention message using OpenAI (if key provided) or local smart engine."""
    key = (req.openai_api_key or "").strip()
    if key:
        try:
            import openai

            client = openai.OpenAI(api_key=key)
            cd = req.customer_data
            pr = req.prediction_result
            shap_exp = pr.get("shap_explanation", {})
            top_reasons = [f.replace("_", " ") for f, v in list(shap_exp.items())[:3] if v > 0]
            reasons_text = ", ".join(top_reasons) if top_reasons else "usage decline and service friction"

            prompt = f"""
You are a retention specialist at a telecom/subscription company.
A customer has been flagged as {pr.get('risk_tier', 'High')} churn risk with {float(pr.get('churn_probability', 0)):.0%} probability.

Customer profile:
- Contract type: {cd.get('contract_type', 'Unknown')}
- Tenure: {cd.get('tenure_months', 0)} months
- Monthly charges: ₹{float(cd.get('monthly_charges', 0)):,.0f}
- Number of complaints: {cd.get('num_complaints', 0)}
- CSAT score: {cd.get('csat_score', 'N/A')}
- Bill increase last 3 months: {float(cd.get('bill_increase_3m', 0)):.0%}
- Days to renewal: {cd.get('days_to_renewal', 'N/A')}
- Top churn drivers: {reasons_text}

Write a warm, personalised retention message (2-3 sentences) acknowledging their situation, offering a concrete retention incentive, and giving a clear next step. Return ONLY the message text.
"""
            resp = client.chat.completions.create(
                model="gpt-3.5-turbo",
                messages=[
                    {"role": "system", "content": "You are a customer retention specialist."},
                    {"role": "user", "content": prompt},
                ],
                max_tokens=200,
                temperature=0.7,
            )
            return {"message": resp.choices[0].message.content.strip(), "mode": "openai"}
        except Exception as e:
            local_fallback = _build_local_retention_message(req.customer_data, req.prediction_result)
            local_fallback["warning"] = f"OpenAI fallback used: {str(e)[:120]}"
            return local_fallback

    return _build_local_retention_message(req.customer_data, req.prediction_result)


# ── Portfolio Analytics Endpoint ───────────────────────────────
@app.get("/api/analytics")
def get_analytics():
    """Compute real EDA & business hypothesis metrics from customer_churn_raw.csv."""
    global _analytics_cache
    if _analytics_cache is not None:
        return _analytics_cache

    try:
        analytics_cols = [
            "churn", "monthly_charges", "contract_type", "industry", "segment",
            "payment_method", "complaint_resolution", "city_tier", "tenure_months",
            "num_complaints", "csat_score", "bill_increase_3m", "engagement_index",
            "days_since_last_login", "payment_delays",
        ]
        df = _get_raw_df(usecols=analytics_cols)
        total_features = 55

        total_customers = int(len(df))
        churned_count = int(df["churn"].sum())
        retained_count = total_customers - churned_count
        churn_rate = round(float(df["churn"].mean()), 4)
        avg_monthly = round(float(df["monthly_charges"].mean()), 2)
        monthly_revenue_at_risk = round(float(df.loc[df["churn"] == 1, "monthly_charges"].sum()), 2)

        def group_churn(col: str):
            grp = (
                df.groupby(col, dropna=False)
                .agg(customers=("churn", "count"), churned=("churn", "sum"), churn_rate=("churn", "mean"))
                .reset_index()
                .sort_values("churn_rate", ascending=False)
            )
            return [
                {
                    "name": str(row[col]),
                    "customers": int(row["customers"]),
                    "churned": int(row["churned"]),
                    "churn_rate_pct": round(float(row["churn_rate"]) * 100, 2),
                }
                for _, row in grp.iterrows()
            ]

        bins = [0, 6, 12, 24, 48, 120]
        labels = ["0-6m", "7-12m", "13-24m", "25-48m", "49m+"]
        tenure_series = pd.cut(df["tenure_months"], bins=bins, labels=labels, include_lowest=True)
        tenure_grp = (
            df.assign(tenure_bucket=tenure_series)
            .groupby("tenure_bucket", observed=False)
            .agg(customers=("churn", "count"), churn_rate=("churn", "mean"))
            .reset_index()
        )
        tenure_curve = [
            {
                "bucket": str(row["tenure_bucket"]),
                "customers": int(row["customers"]),
                "churn_rate_pct": round(float(row["churn_rate"]) * 100, 2),
            }
            for _, row in tenure_grp.iterrows()
        ]

        compare_cols = [
            ("tenure_months", "Tenure (Months)"),
            ("monthly_charges", "Monthly Charges (₹)"),
            ("num_complaints", "Complaints Count"),
            ("csat_score", "CSAT Score (1-10)"),
            ("bill_increase_3m", "3M Bill Increase"),
            ("engagement_index", "Engagement Index"),
            ("days_since_last_login", "Days Since Login"),
            ("payment_delays", "Payment Delays"),
        ]
        means_comparison = []
        for col, label in compare_cols:
            if col in df.columns:
                ret_mean = float(df.loc[df["churn"] == 0, col].mean())
                chu_mean = float(df.loc[df["churn"] == 1, col].mean())
                means_comparison.append({
                    "feature": col,
                    "label": label,
                    "retained_mean": round(ret_mean, 3),
                    "churned_mean": round(chu_mean, 3),
                })

        _analytics_cache = {
            "summary": {
                "total_customers": total_customers,
                "churned_customers": churned_count,
                "retained_customers": retained_count,
                "churn_rate_pct": round(churn_rate * 100, 2),
                "avg_monthly_charges": avg_monthly,
                "monthly_revenue_at_risk": monthly_revenue_at_risk,
                "total_features": total_features,
            },
            "by_contract": group_churn("contract_type"),
            "by_industry": group_churn("industry"),
            "by_segment": group_churn("segment"),
            "by_payment_method": group_churn("payment_method"),
            "by_complaint_resolution": group_churn("complaint_resolution"),
            "by_city_tier": group_churn("city_tier"),
            "tenure_curve": tenure_curve,
            "means_comparison": means_comparison,
        }
        del df
        gc.collect()
        return _analytics_cache
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Analytics computation failed: {str(e)}")


@app.get("/api/sample-customers")
def get_sample_customers(count: int = Query(default=6, ge=1, le=20)):
    """Return real customer samples (mix of churned and retained) from customer_churn_raw.csv."""
    global _sample_pool_cache
    try:
        if _sample_pool_cache is None:
            full_df = _get_raw_df()
            churn_pool = full_df[full_df["churn"] == 1].sample(
                n=min(60, len(full_df[full_df["churn"] == 1])), random_state=42
            )
            stay_pool = full_df[full_df["churn"] == 0].sample(
                n=min(60, len(full_df[full_df["churn"] == 0])), random_state=42
            )
            _sample_pool_cache = pd.concat([churn_pool, stay_pool]).reset_index(drop=True)
            del full_df
            gc.collect()

        df = _sample_pool_cache
        half = max(1, count // 2)
        churners = df[df["churn"] == 1].sample(n=min(half, len(df[df["churn"] == 1])))
        stayers = df[df["churn"] == 0].sample(n=min(count - len(churners), len(df[df["churn"] == 0])))
        combined = pd.concat([churners, stayers]).sample(frac=1).reset_index(drop=True)

        samples = []
        for _, row in combined.iterrows():
            d = {
                k: (
                    None
                    if pd.isna(v)
                    else (
                        int(v)
                        if isinstance(v, (np.integer,))
                        else (round(float(v), 4) if isinstance(v, (np.floating, float)) else v)
                    )
                )
                for k, v in row.to_dict().items()
            }
            samples.append(d)
        return {"samples": samples}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to load samples: {str(e)}")


# ── Data Drift Monitoring Endpoints ────────────────────────────
def _compute_drift() -> Dict[str, Any]:
    from detect_drift import CAT_FEATURES, MONITOR_FEATURES, run_drift_detection

    needed_cols = MONITOR_FEATURES + CAT_FEATURES
    ref_path = os.path.join(DATA_DIR, "reference", "training_reference.csv")
    if not os.path.exists(ref_path):
        ref_path = os.path.join(DATA_DIR, "customer_churn_raw.csv")
    cur_path = os.path.join(DATA_DIR, "current", "new_policies.csv")
    if not os.path.exists(cur_path):
        cur_path = ref_path

    ref_df = pd.read_csv(ref_path, usecols=lambda c: c in needed_cols)
    cur_df = pd.read_csv(cur_path, usecols=lambda c: c in needed_cols)

    res = run_drift_detection(ref_df, cur_df)
    res["reference_rows"] = int(len(ref_df))
    res["current_rows"] = int(len(cur_df))
    del ref_df, cur_df
    gc.collect()
    return res


@app.get("/api/drift")
def get_drift_status():
    global _drift_cache
    try:
        if _drift_cache is None:
            _drift_cache = _compute_drift()
        return _drift_cache
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Drift check failed: {str(e)}")


@app.post("/api/drift/run")
def run_drift_now():
    global _drift_cache
    try:
        from detect_drift import main as drift_main

        drift_main()
        _drift_cache = _compute_drift()
        return _drift_cache
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Drift run failed: {str(e)}")


# ── Serve React Production Build (if built) ───────────────────
if os.path.isdir(FRONTEND_DIST):
    assets_dir = os.path.join(FRONTEND_DIST, "assets")
    if os.path.isdir(assets_dir):
        app.mount("/assets", StaticFiles(directory=assets_dir), name="assets")

    @app.get("/{full_path:path}")
    def serve_react_app(full_path: str):
        if full_path.startswith(("api/", "predict", "health", "model_info", "docs", "openapi.json")):
            raise HTTPException(status_code=404, detail="Endpoint not found")
        index_path = os.path.join(FRONTEND_DIST, "index.html")
        if os.path.exists(index_path):
            return FileResponse(index_path)
        raise HTTPException(status_code=404, detail="Frontend build not found")


if __name__ == "__main__":
    import uvicorn

    port = int(os.getenv("PORT", 8000))
    uvicorn.run(app, host="0.0.0.0", port=port)
