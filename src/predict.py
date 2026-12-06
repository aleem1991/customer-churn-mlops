"""
predict.py — Customer Churn Prediction MLOps
Owner: Aleem
Core prediction module. Loads champion model (locally or from S3) and returns churn predictions.
Used by: app.py, api.py
"""

import os
import io
import json
import warnings
import joblib
import numpy as np
import pandas as pd
from dotenv import load_dotenv

load_dotenv()
warnings.filterwarnings('ignore')

PROJECT_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
MODELS_DIR   = os.path.join(PROJECT_ROOT, 'models')

AWS_ACCESS_KEY = os.getenv('AWS_ACCESS_KEY_ID', '')
AWS_SECRET_KEY = os.getenv('AWS_SECRET_ACCESS_KEY', '')
BUCKET         = os.getenv('S3_BUCKET', 'customer-churn-project-2024')
REGION         = os.getenv('AWS_REGION', 'ap-south-1')
USE_S3         = os.getenv('USE_S3', 'False').lower() in ('true', '1')

# ── Model cache ────────────────────────────────────────────────
_model         = None
_feature_names = None
_target_means  = None
_threshold     = None
_model_metrics = None
_explainer     = None

# ── Lite model cache ───────────────────────────────────────────
_lite_model         = None
_lite_feature_names = None
_lite_threshold     = None
_lite_metrics       = None
_lite_explainer     = None

def get_s3():
    import boto3
    return boto3.client('s3', region_name=REGION,
                        aws_access_key_id=AWS_ACCESS_KEY,
                        aws_secret_access_key=AWS_SECRET_KEY)

def load_model():
    global _model, _feature_names, _target_means, _threshold, _model_metrics
    if _model is not None:
        return _model, _feature_names, _target_means, _threshold, _model_metrics

    local_model_path = os.path.join(MODELS_DIR, 'best_model.pkl')
    local_feat_path  = os.path.join(MODELS_DIR, 'feature_names.pkl')
    local_means_path = os.path.join(MODELS_DIR, 'target_means.pkl')
    local_thresh_path= os.path.join(MODELS_DIR, 'threshold.pkl')
    local_metric_path= os.path.join(MODELS_DIR, 'model_metrics.json')

    if os.path.exists(local_model_path) and not USE_S3:
        print("Loading model from local storage...")
        _model = joblib.load(local_model_path)
        _feature_names = joblib.load(local_feat_path) if os.path.exists(local_feat_path) else None
        _target_means = joblib.load(local_means_path) if os.path.exists(local_means_path) else {}
        if os.path.exists(local_thresh_path):
            t_obj = joblib.load(local_thresh_path)
            _threshold = t_obj.get('threshold', 0.4) if isinstance(t_obj, dict) else float(t_obj)
        else:
            _threshold = 0.4
        if os.path.exists(local_metric_path):
            with open(local_metric_path, 'r', encoding='utf-8') as f:
                _model_metrics = json.load(f)
        else:
            _model_metrics = {}
    else:
        try:
            s3 = get_s3()
            print("Loading model from S3...")
            obj = s3.get_object(Bucket=BUCKET, Key='models/best_model.pkl')
            _model = joblib.load(io.BytesIO(obj['Body'].read()))

            try:
                obj = s3.get_object(Bucket=BUCKET, Key='models/feature_names.pkl')
                _feature_names = joblib.load(io.BytesIO(obj['Body'].read()))
            except Exception:
                _feature_names = None

            try:
                obj = s3.get_object(Bucket=BUCKET, Key='models/target_means.pkl')
                _target_means = joblib.load(io.BytesIO(obj['Body'].read()))
            except Exception:
                _target_means = {}

            try:
                obj = s3.get_object(Bucket=BUCKET, Key='models/threshold.pkl')
                t_obj = joblib.load(io.BytesIO(obj['Body'].read()))
                _threshold = t_obj.get('threshold', 0.4) if isinstance(t_obj, dict) else float(t_obj)
            except Exception:
                _threshold = 0.4

            try:
                obj = s3.get_object(Bucket=BUCKET, Key='models/model_metrics.json')
                _model_metrics = json.loads(obj['Body'].read())
            except Exception:
                _model_metrics = {}
        except Exception as e:
            if os.path.exists(local_model_path):
                print(f"Loading model from local storage (fallback): {local_model_path}")
                _model = joblib.load(local_model_path)
                _feature_names = joblib.load(local_feat_path) if os.path.exists(local_feat_path) else None
                _target_means = joblib.load(local_means_path) if os.path.exists(local_means_path) else {}
                _threshold = 0.4
                _model_metrics = {}
            else:
                raise RuntimeError(f"Could not load model locally or from S3: {e}")

    print(f"Model loaded! Model={_model_metrics.get('model','Active')} AUC={_model_metrics.get('auc','N/A')} Threshold={_threshold:.2f}")
    return _model, _feature_names, _target_means, _threshold, _model_metrics

# ── Encoding maps ─────────────────────────────────────────────
BINARY_COLS = [
    'paperless_billing', 'roaming_usage', 'international_calls',
    'discount_used', 'refund_requested', 'credit_card_expiry',
    'competitor_offer'
]

ORDINAL_MAPS = {
    'city_tier': {'Metro': 2, 'Tier2': 1, 'Tier3': 0},
    'income_segment': {'High': 2, 'Mid': 1, 'Low': 0},
    'tech_savviness': {'High': 2, 'Medium': 1, 'Low': 0},
    'gender': {'Female': 0, 'Male': 1, 'Other': 2},
}

TARGET_ENCODE_COLS = [
    'contract_type', 'payment_method', 'referral_source',
    'complaint_resolution', 'plan_type'
]

def get_risk_tier(prob):
    if prob >= 0.70:
        return "Critical", "IMMEDIATE retention call — senior agent assigned + billing dispute freeze"
    elif prob >= 0.50:
        return "High", "Automated personalised offer via SMS and mobile app (15-20% plan renewal discount)"
    elif prob >= 0.30:
        return "Medium", "Loyalty points top-up + proactive customer satisfaction survey"
    else:
        return "Low", "No urgent intervention required — regular customer lifecycle nurturing"

def preprocess_input(record_dict, feature_names, target_means):
    df = pd.DataFrame([record_dict])

    for col in ['contract_type', 'payment_method', 'city_tier',
                'income_segment', 'complaint_resolution', 'referral_source',
                'tech_savviness', 'gender', 'plan_type']:
        if col in df.columns:
            df[col] = df[col].astype(str).str.strip().str.title()

    if 'account_age_days' not in df.columns and 'tenure_months' in df.columns:
        df['account_age_days'] = df['tenure_months'] * 30

    # Engineer features
    if 'monthly_charges' in df.columns and 'tenure_months' in df.columns:
        t_val = float(df['tenure_months'].values[0]) if len(df['tenure_months']) > 0 else 0.0
        df['revenue_at_risk'] = df['monthly_charges'] * (12.0 - min(max(t_val, 0.0), 12.0))
    if 'num_complaints' in df.columns and 'bill_increase_3m' in df.columns:
        b_val = float(df['bill_increase_3m'].values[0]) if len(df['bill_increase_3m']) > 0 else 0.0
        df['complaint_bill_risk'] = df['num_complaints'] * (1.0 + min(max(b_val, 0.0), 1.0))
    if 'days_to_renewal' in df.columns:
        df['churn_window_flag'] = (df['days_to_renewal'] < 14).astype(int)
    if 'tenure_months' in df.columns and 'num_products' in df.columns:
        df['loyalty_score'] = (df['tenure_months'] / 12.0) * df['num_products']
    if 'num_complaints' in df.columns and 'csat_score' in df.columns:
        p_delay = float(df['payment_delays'].values[0]) if 'payment_delays' in df.columns else 0.0
        c_score = float(df['csat_score'].values[0]) if not pd.isna(df['csat_score'].values[0]) else 5.0
        df['service_dissatisfaction'] = (
            df['num_complaints'] * 0.4 + (10.0 - c_score) * 0.3 + p_delay * 0.3
        )
    if 'engagement_index' in df.columns and 'feature_adoption_rate' in df.columns:
        df['digital_engagement'] = df['engagement_index'] * df['feature_adoption_rate']

    # Derived interaction ratios
    if 'last_30d_data_gb' in df.columns and 'avg_data_usage_gb' in df.columns and 'usage_decline_score' not in df.columns:
        df['usage_decline_score'] = (df['last_30d_data_gb'] - df['avg_data_usage_gb']) / (df['avg_data_usage_gb'] + 0.01)
    if 'num_complaints' in df.columns and 'tenure_months' in df.columns and 'complaint_intensity' not in df.columns:
        df['complaint_intensity'] = df['num_complaints'] / (df['tenure_months'] + 0.01)
    if 'total_charges' in df.columns and 'tenure_months' in df.columns and 'value_score' not in df.columns:
        df['value_score'] = df['total_charges'] / (df['tenure_months'] + 0.01)

    # Binary columns
    for col in BINARY_COLS:
        if col in df.columns:
            df[col] = pd.to_numeric(df[col], errors='coerce').fillna(0).astype(int)

    # Ordinal mapping
    for col, mapping in ORDINAL_MAPS.items():
        if col in df.columns:
            df[col] = df[col].map(mapping).fillna(0)

    # Target encoding
    for col in TARGET_ENCODE_COLS:
        if col in df.columns and target_means and col in target_means:
            global_mean = np.mean(list(target_means[col].values()))
            df[col]     = df[col].map(target_means[col]).fillna(global_mean)

    for col in df.select_dtypes(include='object').columns:
        df[col] = 0

    df = df.fillna(0)

    # Feature alignment
    if feature_names:
        for f in feature_names:
            if f not in df.columns:
                df[f] = 0
        df = df[[f for f in feature_names if f in df.columns]]
    else:
        df = df.select_dtypes(include=[np.number])

    return df

def predict(record_dict):
    """
    Main prediction function.
    Returns: churn_probability, churn_prediction, risk_tier, retention_action, SHAP explanation.
    """
    model, feature_names, target_means, threshold, model_metrics = load_model()
    X = preprocess_input(record_dict, feature_names, target_means)

    churn_prob = float(model.predict_proba(X)[0][1])
    churn_pred = int(churn_prob >= threshold)
    risk_tier, action = get_risk_tier(churn_prob)

    # Explainability (SHAP or feature attribution)
    global _explainer
    shap_explanation = {}
    try:
        import shap
        if _explainer is None:
            _explainer = shap.TreeExplainer(model)
        shap_vals = _explainer.shap_values(X)
        vals = shap_vals[1][0] if isinstance(shap_vals, list) else (
            shap_vals[0] if len(shap_vals.shape) == 2 else shap_vals
        )
        feats = feature_names if feature_names else X.columns.tolist()
        feat_imp = pd.DataFrame({'feature': feats[:len(vals)], 'shap': vals}
                               ).sort_values('shap', key=abs, ascending=False).head(6)
        shap_explanation = {
            row['feature']: round(float(row['shap']), 4)
            for _, row in feat_imp.iterrows()
        }
    except Exception:
        # Fallback to feature importance
        if hasattr(model, 'feature_importances_'):
            feats = feature_names if feature_names else X.columns.tolist()
            imps = model.feature_importances_
            feat_imp = pd.DataFrame({'feature': feats[:len(imps)], 'shap': imps}
                                   ).sort_values('shap', ascending=False).head(6)
            shap_explanation = {
                row['feature']: round(float(row['shap']), 4)
                for _, row in feat_imp.iterrows()
            }

    return {
        'churn_probability': round(churn_prob, 4),
        'churn_prediction': churn_pred,
        'churn_label': "WILL CHURN" if churn_pred else "WILL STAY",
        'risk_tier': risk_tier,
        'retention_action': action,
        'threshold_used': round(float(threshold), 2),
        'shap_explanation': shap_explanation,
        'model_info': {
            'model_name': model_metrics.get('model', 'Champion Model'),
            'auc': model_metrics.get('auc', 0.0),
            'trained_on': model_metrics.get('trained_on', 'Recent')
        }
    }

def get_model_info():
    _, _, _, _, metrics = load_model()
    return metrics


def load_lite_model():
    global _lite_model, _lite_feature_names, _lite_threshold, _lite_metrics
    if _lite_model is not None:
        return _lite_model, _lite_feature_names, _lite_threshold, _lite_metrics

    _, _, _, _, _ = load_model()  # ensures _target_means is populated
    lite_model_path = os.path.join(MODELS_DIR, 'best_model_lite.pkl')
    lite_feat_path  = os.path.join(MODELS_DIR, 'feature_names_lite.pkl')
    lite_thresh_path= os.path.join(MODELS_DIR, 'threshold_lite.pkl')
    lite_metric_path= os.path.join(MODELS_DIR, 'model_metrics_lite.json')

    if not os.path.exists(lite_model_path):
        raise FileNotFoundError(f"Lite model not found at {lite_model_path}")

    _lite_model = joblib.load(lite_model_path)
    _lite_feature_names = joblib.load(lite_feat_path) if os.path.exists(lite_feat_path) else None
    if os.path.exists(lite_thresh_path):
        t_obj = joblib.load(lite_thresh_path)
        _lite_threshold = t_obj.get('threshold', 0.1) if isinstance(t_obj, dict) else float(t_obj)
    else:
        _lite_threshold = 0.1
    if os.path.exists(lite_metric_path):
        with open(lite_metric_path, 'r', encoding='utf-8') as f:
            _lite_metrics = json.load(f)
    else:
        _lite_metrics = {}
    return _lite_model, _lite_feature_names, _lite_threshold, _lite_metrics


def predict_lite(record_dict):
    """Lightweight prediction using the 15-input (20-feature) XGBoost-Lite model."""
    global _lite_explainer
    lite_model, lite_features, lite_thresh, lite_metrics = load_lite_model()
    X = preprocess_input(record_dict, lite_features, _target_means)

    churn_prob = float(lite_model.predict_proba(X)[0][1])
    churn_pred = int(churn_prob >= lite_thresh)
    risk_tier, action = get_risk_tier(churn_prob)

    shap_explanation = {}
    try:
        import shap
        if _lite_explainer is None:
            _lite_explainer = shap.TreeExplainer(lite_model)
        shap_vals = _lite_explainer.shap_values(X)
        vals = shap_vals[1][0] if isinstance(shap_vals, list) else (
            shap_vals[0] if len(shap_vals.shape) == 2 else shap_vals
        )
        feats = lite_features if lite_features else X.columns.tolist()
        feat_imp = pd.DataFrame({'feature': feats[:len(vals)], 'shap': vals}
                               ).sort_values('shap', key=abs, ascending=False).head(6)
        shap_explanation = {
            row['feature']: round(float(row['shap']), 4)
            for _, row in feat_imp.iterrows()
        }
    except Exception:
        pass

    return {
        'churn_probability': round(churn_prob, 4),
        'churn_prediction': churn_pred,
        'churn_label': "WILL CHURN" if churn_pred else "WILL STAY",
        'risk_tier': risk_tier,
        'retention_action': action,
        'threshold_used': round(float(lite_thresh), 2),
        'shap_explanation': shap_explanation,
        'model_info': {
            'model_name': lite_metrics.get('model', 'XGBoost-Lite (15 Inputs)'),
            'auc': lite_metrics.get('auc', 0.9912),
            'trained_on': lite_metrics.get('trained_on', 'Recent'),
            'n_inputs': 15,
        }
    }


def get_lite_model_info():
    _, _, _, metrics = load_lite_model()
    return metrics

if __name__ == '__main__':
    sample = {
        'tenure_months': 3, 'contract_type': 'Month-to-Month',
        'monthly_charges': 599.0, 'num_complaints': 4,
        'csat_score': 3.2, 'bill_increase_3m': 0.18,
        'discount_used': 1, 'discount_expiry_days': 10,
        'days_to_renewal': 5, 'engagement_index': 0.25,
        'usage_decline_score': -0.40, 'num_products': 1,
        'payment_method': 'Manual', 'city_tier': 'Metro',
        'competitor_offer': 1, 'payment_delays': 2,
        'complaint_resolution': 'Escalated', 'referral_source': 'Promotion',
        'income_segment': 'Mid', 'feature_adoption_rate': 0.20,
    }
    result = predict(sample)
    print("\nSample Prediction Output:")
    for k, v in result.items():
        print(f"  {k}: {v}")
