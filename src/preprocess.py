"""
preprocess.py — Customer Churn Prediction MLOps
Owner: Aleem
Handles data cleaning, imputation, outlier capping, feature engineering, and encoding.
Supports both local execution (data/ and models/) and AWS S3 cloud execution.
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
DATA_DIR     = os.path.join(PROJECT_ROOT, 'data')
MODELS_DIR   = os.path.join(PROJECT_ROOT, 'models')
os.makedirs(DATA_DIR, exist_ok=True)
os.makedirs(MODELS_DIR, exist_ok=True)

AWS_ACCESS_KEY = os.getenv('AWS_ACCESS_KEY_ID', '')
AWS_SECRET_KEY = os.getenv('AWS_SECRET_ACCESS_KEY', '')
BUCKET         = os.getenv('S3_BUCKET', 'customer-churn-project-2024')
REGION         = os.getenv('AWS_REGION', 'ap-south-1')
USE_S3         = os.getenv('USE_S3', 'False').lower() in ('true', '1')

def get_s3():
    import boto3
    return boto3.client('s3', region_name=REGION,
                        aws_access_key_id=AWS_ACCESS_KEY,
                        aws_secret_access_key=AWS_SECRET_KEY)

def read_csv_data(key_or_filename):
    """Read CSV from local data folder or S3."""
    local_path = os.path.join(DATA_DIR, os.path.basename(key_or_filename))
    if os.path.exists(local_path) and not USE_S3:
        df = pd.read_csv(local_path)
        print(f"Loaded locally: {local_path} — {df.shape[0]:,} rows")
        return df
    try:
        s3 = get_s3()
        obj = s3.get_object(Bucket=BUCKET, Key=key_or_filename)
        df = pd.read_csv(io.BytesIO(obj['Body'].read()))
        print(f"Loaded from S3: {key_or_filename} — {df.shape[0]:,} rows")
        return df
    except Exception as e:
        if os.path.exists(local_path):
            df = pd.read_csv(local_path)
            print(f"Loaded locally (fallback): {local_path} — {df.shape[0]:,} rows")
            return df
        raise FileNotFoundError(f"Could not load {key_or_filename} locally or from S3: {e}")

def save_csv_data(df, key_or_filename):
    """Save CSV to local data folder and optionally S3."""
    local_path = os.path.join(DATA_DIR, os.path.basename(key_or_filename))
    df.to_csv(local_path, index=False)
    print(f"Saved locally: {local_path}")
    if USE_S3:
        try:
            s3 = get_s3()
            buf = io.StringIO()
            df.to_csv(buf, index=False)
            s3.put_object(Bucket=BUCKET, Key=key_or_filename, Body=buf.getvalue())
            print(f"Saved to S3: s3://{BUCKET}/{key_or_filename}")
        except Exception as e:
            print(f"Warning: S3 upload skipped/failed: {e}")

# ── Encoding maps ─────────────────────────────────────────────
BINARY_COLS = [
    'paperless_billing', 'roaming_usage', 'international_calls',
    'discount_used', 'refund_requested', 'credit_card_expiry',
    'competitor_offer', 'churn_window_flag'
]

ORDINAL_MAPS = {
    'city_tier'     : {'Metro': 2, 'Tier2': 1, 'Tier3': 0},
    'income_segment': {'High': 2, 'Mid': 1, 'Low': 0},
    'tech_savviness': {'High': 2, 'Medium': 1, 'Low': 0},
}

TARGET_ENCODE_COLS = [
    'contract_type', 'payment_method', 'referral_source',
    'complaint_resolution', 'plan_type'
]

def clean_data(df):
    df = df.copy()
    before = len(df)
    df = df.drop_duplicates()
    print(f"  Duplicates removed: {before - len(df)}")

    num_cols = ['tenure_months', 'monthly_charges', 'total_charges',
                'avg_monthly_calls', 'csat_score', 'nps_score']
    for col in num_cols:
        if col in df.columns:
            df[col] = pd.to_numeric(df[col], errors='coerce')

    if 'tenure_months' in df.columns:
        df = df[df['tenure_months'] >= 0]
    if 'monthly_charges' in df.columns:
        df = df[df['monthly_charges'] >= 0]
    if 'customer_age' in df.columns:
        df = df[(df['customer_age'] >= 18) & (df['customer_age'] <= 90)]

    for col in ['contract_type', 'payment_method', 'city_tier',
                'income_segment', 'complaint_resolution', 'referral_source']:
        if col in df.columns:
            df[col] = df[col].astype(str).str.strip().str.title()

    print(f"  Clean dataset: {len(df):,} rows")
    return df

def impute_missing(df):
    df = df.copy()
    if 'csat_score' in df.columns:
        if 'complaint_resolution' in df.columns:
            df['csat_score'] = df.groupby('complaint_resolution')['csat_score'].transform(
                lambda x: x.fillna(x.median())
            )
        df['csat_score'] = df['csat_score'].fillna(df['csat_score'].median())

    if 'nps_score' in df.columns:
        if 'contract_type' in df.columns:
            df['nps_score'] = df.groupby('contract_type')['nps_score'].transform(
                lambda x: x.fillna(x.median())
            )
        df['nps_score'] = df['nps_score'].fillna(df['nps_score'].median())

    for col in ['avg_session_duration', 'agent_quality_score', 'market_tenure_years']:
        if col in df.columns:
            df[col] = df[col].fillna(df[col].median())

    print(f"  Missing values remaining: {df.isnull().sum().sum()}")
    return df

def cap_outliers(df):
    df = df.copy()
    cap_cols = ['monthly_charges', 'total_charges', 'avg_data_usage_gb',
                'num_support_calls', 'avg_session_duration']
    for col in cap_cols:
        if col in df.columns:
            Q1, Q3 = df[col].quantile(0.25), df[col].quantile(0.75)
            IQR    = Q3 - Q1
            df[col] = df[col].clip(lower=max(Q1 - 1.5*IQR, 0), upper=Q3 + 1.5*IQR)
    print("  Outliers capped")
    return df

def engineer_features(df):
    df = df.copy()
    if 'monthly_charges' in df.columns and 'tenure_months' in df.columns:
        df['revenue_at_risk'] = df['monthly_charges'] * (
            12 - df['tenure_months'].clip(0, 12))
    if 'num_complaints' in df.columns and 'bill_increase_3m' in df.columns:
        df['complaint_bill_risk'] = df['num_complaints'] * (
            1 + df['bill_increase_3m'].clip(0, 1))
    if 'days_to_renewal' in df.columns:
        df['churn_window_flag'] = (df['days_to_renewal'] < 14).astype(int)
    if 'tenure_months' in df.columns and 'num_products' in df.columns:
        df['loyalty_score'] = (df['tenure_months'] / 12) * df['num_products']
    if 'num_complaints' in df.columns and 'csat_score' in df.columns:
        p_delays = df['payment_delays'].fillna(0) if 'payment_delays' in df.columns else 0
        df['service_dissatisfaction'] = (
            df['num_complaints'] * 0.4 +
            (10 - df['csat_score'].fillna(5)) * 0.3 +
            p_delays * 0.3)
    if 'engagement_index' in df.columns and 'feature_adoption_rate' in df.columns:
        df['digital_engagement'] = (
            df['engagement_index'] * df['feature_adoption_rate'])
    return df

def encode_features(df, target_means=None, fit=True):
    df = df.copy()

    # Binary cols → int
    for col in BINARY_COLS:
        if col in df.columns:
            df[col] = pd.to_numeric(df[col], errors='coerce').fillna(0).astype(int)

    # Ordinal encoding
    for col, mapping in ORDINAL_MAPS.items():
        if col in df.columns:
            df[col] = df[col].map(mapping).fillna(0)

    # Target encoding
    if fit:
        target_means = {}
        for col in TARGET_ENCODE_COLS:
            if col in df.columns and 'churn' in df.columns:
                mean_map = df.groupby(col)['churn'].mean().to_dict()
                target_means[col] = mean_map
                df[col] = df[col].map(mean_map).fillna(df['churn'].mean())
    else:
        for col in TARGET_ENCODE_COLS:
            if col in df.columns and target_means and col in target_means:
                global_mean = np.mean(list(target_means[col].values()))
                df[col]     = df[col].map(target_means[col]).fillna(global_mean)

    # Remaining object columns → int codes
    for col in df.select_dtypes(include='object').columns:
        if col not in ['churn', 'customer_id', 'join_date']:
            df[col] = pd.Categorical(df[col]).codes

    # Drop non-feature identifier, leakage, and high-cardinality metadata columns (from NB6)
    for drop_col in ['customer_id', 'join_date', 'churn_probability', 'segment', 'industry']:
        if drop_col in df.columns:
            df = df.drop(columns=[drop_col])

    df = df.fillna(0)
    df = df.select_dtypes(include=[np.number])
    print(f"  Encoded: {df.shape[1]} features")
    return df, target_means

def run_preprocessing_pipeline(source=None, save_to_s3=False):
    print("=" * 55)
    print("PREPROCESSING PIPELINE")
    print("=" * 55)

    if source is None:
        source_file = os.path.join(DATA_DIR, 'customer_churn_raw.csv')
        if os.path.exists(source_file):
            df = pd.read_csv(source_file)
            print(f"Loaded: {source_file} — {df.shape[0]:,} rows")
        else:
            df = read_csv_data('raw/customer_churn_raw.csv')
    elif os.path.exists(source):
        df = pd.read_csv(source)
        print(f"Loaded: {source} — {df.shape[0]:,} rows")
    else:
        df = read_csv_data(source)

    print("\nStep 1: Cleaning...")
    df = clean_data(df)
    print("\nStep 2: Imputing...")
    df = impute_missing(df)
    print("\nStep 3: Capping outliers...")
    df = cap_outliers(df)
    print("\nStep 4: Engineering features...")
    df = engineer_features(df)
    print("\nStep 5: Encoding...")
    df_encoded, target_means = encode_features(df, fit=True)

    # Save locally
    encoded_path = os.path.join(DATA_DIR, '06_encoded_tree.csv')
    df_encoded.to_csv(encoded_path, index=False)
    print(f"\nSaved encoded dataset locally: {encoded_path}")

    means_path = os.path.join(MODELS_DIR, 'target_means.pkl')
    joblib.dump(target_means, means_path)
    print(f"Saved target_means locally: {means_path}")

    if save_to_s3 or USE_S3:
        try:
            save_csv_data(df_encoded, 'data/06_encoded_tree.csv')
            s3 = get_s3()
            buf = io.BytesIO()
            joblib.dump(target_means, buf)
            buf.seek(0)
            s3.put_object(Bucket=BUCKET, Key='models/target_means.pkl', Body=buf.getvalue())
            print(f"Saved target_means to S3: s3://{BUCKET}/models/target_means.pkl")
        except Exception as e:
            print(f"Notice: S3 save skipped: {e}")

    print(f"\nPreprocessing complete! Shape: {df_encoded.shape}")
    return df_encoded, target_means

def preprocess_single(record_dict, target_means=None):
    """Preprocess a single customer record for prediction."""
    df = pd.DataFrame([record_dict])

    for col in ['contract_type', 'payment_method', 'city_tier',
                'income_segment', 'complaint_resolution', 'referral_source']:
        if col in df.columns:
            df[col] = df[col].astype(str).str.strip().str.title()

    df = engineer_features(df)

    # Load target means if not provided
    if target_means is None:
        local_means = os.path.join(MODELS_DIR, 'target_means.pkl')
        if os.path.exists(local_means):
            target_means = joblib.load(local_means)
        else:
            try:
                s3 = get_s3()
                obj = s3.get_object(Bucket=BUCKET, Key='models/target_means.pkl')
                target_means = joblib.load(io.BytesIO(obj['Body'].read()))
            except Exception as e:
                print(f"Warning: Could not load target means: {e}")
                target_means = {}

    for col in BINARY_COLS:
        if col in df.columns:
            df[col] = pd.to_numeric(df[col], errors='coerce').fillna(0).astype(int)

    for col, mapping in ORDINAL_MAPS.items():
        if col in df.columns:
            df[col] = df[col].map(mapping).fillna(0)

    for col in TARGET_ENCODE_COLS:
        if col in df.columns and col in target_means:
            global_mean = np.mean(list(target_means[col].values()))
            df[col]     = df[col].map(target_means[col]).fillna(global_mean)

    for col in df.select_dtypes(include='object').columns:
        df[col] = 0

    df = df.fillna(0)

    # Align to training features
    feat_names = None
    local_feat = os.path.join(MODELS_DIR, 'feature_names.pkl')
    if os.path.exists(local_feat):
        feat_names = joblib.load(local_feat)
    else:
        try:
            s3 = get_s3()
            obj = s3.get_object(Bucket=BUCKET, Key='models/feature_names.pkl')
            feat_names = joblib.load(io.BytesIO(obj['Body'].read()))
        except Exception:
            pass

    if feat_names:
        for f in feat_names:
            if f not in df.columns:
                df[f] = 0
        df = df[[f for f in feat_names if f in df.columns]]
    else:
        df = df.select_dtypes(include=[np.number])

    return df

if __name__ == '__main__':
    run_preprocessing_pipeline()
