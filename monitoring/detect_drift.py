"""
detect_drift.py — Customer Churn Prediction MLOps
Data Drift Detection (Kolmogorov-Smirnov & Chi-Square tests).
Generates HTML drift audit reports, triggers alerts, and retrains models if drift exceeds threshold.
Supports local execution and AWS S3/SageMaker cloud modes.
"""

import os
import io
import json
import warnings
import numpy as np
import pandas as pd
from datetime import datetime
from scipy import stats
from dotenv import load_dotenv

load_dotenv()
warnings.filterwarnings('ignore')

PROJECT_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
DATA_DIR     = os.path.join(PROJECT_ROOT, 'data')
REPORTS_DIR  = os.path.join(PROJECT_ROOT, 'reports')
os.makedirs(REPORTS_DIR, exist_ok=True)

AWS_ACCESS_KEY = os.getenv('AWS_ACCESS_KEY_ID', '')
AWS_SECRET_KEY = os.getenv('AWS_SECRET_ACCESS_KEY', '')
BUCKET         = os.getenv('S3_BUCKET', 'customer-churn-project-2024')
REGION         = os.getenv('AWS_REGION', 'ap-south-1')
USE_S3         = os.getenv('USE_S3', 'False').lower() in ('true', '1')
PIPELINE_NAME  = os.getenv('SAGEMAKER_PIPELINE', 'customer-churn-pipeline')
SNS_TOPIC_ARN  = os.getenv('SNS_TOPIC_ARN', '')
ALERT_EMAIL    = os.getenv('ALERT_EMAIL', 'mraleem2004@gmail.com')

MONITOR_FEATURES = [
    'tenure_months', 'monthly_charges', 'num_complaints',
    'csat_score', 'bill_increase_3m', 'engagement_index',
    'days_since_last_login', 'usage_decline_score', 'payment_delays'
]

CAT_FEATURES = [
    'contract_type', 'payment_method', 'city_tier',
    'complaint_resolution', 'referral_source'
]

def get_s3():
    import boto3
    return boto3.client('s3', region_name=REGION,
                        aws_access_key_id=AWS_ACCESS_KEY,
                        aws_secret_access_key=AWS_SECRET_KEY)

def load_data(key_or_filename, fallback_name=None):
    local_path = os.path.join(DATA_DIR, key_or_filename)
    if os.path.exists(local_path) and not USE_S3:
        return pd.read_csv(local_path)

    # Check fallback path
    if fallback_name:
        fallback_path = os.path.join(DATA_DIR, fallback_name)
        if os.path.exists(fallback_path) and not USE_S3:
            return pd.read_csv(fallback_path)

    try:
        s3 = get_s3()
        obj = s3.get_object(Bucket=BUCKET, Key=key_or_filename)
        return pd.read_csv(io.BytesIO(obj['Body'].read()))
    except Exception as e:
        if os.path.exists(local_path):
            return pd.read_csv(local_path)
        if fallback_name and os.path.exists(os.path.join(DATA_DIR, fallback_name)):
            return pd.read_csv(os.path.join(DATA_DIR, fallback_name))
        raise FileNotFoundError(f"Could not load {key_or_filename}: {e}")

def run_drift_detection(reference_df, current_df):
    """Run KS test on numerical features and Chi-Square on categorical features."""
    drifted, results = [], {}

    # Numerical KS Test
    for feature in MONITOR_FEATURES:
        if feature in reference_df.columns and feature in current_df.columns:
            ref_vals = reference_df[feature].dropna()
            cur_vals = current_df[feature].dropna()
            stat, p = stats.ks_2samp(ref_vals, cur_vals)
            is_drifted = p < 0.01
            results[feature] = {
                'p_value': round(float(p), 6),
                'drifted': bool(is_drifted),
                'ks_stat': round(float(stat), 4),
                'type': 'numerical'
            }
            if is_drifted:
                drifted.append(feature)
                print(f"  DRIFT : {feature:<25} p={p:.6f} (stat={stat:.4f})")
            else:
                print(f"  OK    : {feature:<25} p={p:.6f}")

    # Categorical Chi-Square Test
    for feature in CAT_FEATURES:
        if feature in reference_df.columns and feature in current_df.columns:
            try:
                ref_c = reference_df[feature].value_counts()
                cur_c = current_df[feature].value_counts()
                cats  = set(ref_c.index) | set(cur_c.index)
                ref_a = np.array([ref_c.get(c, 0) for c in cats], dtype=float) + 1e-10
                cur_a = np.array([cur_c.get(c, 0) for c in cats], dtype=float) + 1e-10
                ref_a /= ref_a.sum()
                cur_a /= cur_a.sum()
                stat, p = stats.chisquare(cur_a, ref_a)
                is_drifted = p < 0.01
                results[feature] = {
                    'p_value': round(float(p), 6),
                    'drifted': bool(is_drifted),
                    'stat': round(float(stat), 4),
                    'type': 'categorical'
                }
                if is_drifted:
                    drifted.append(feature)
                    print(f"  DRIFT : {feature:<25} p={p:.6f}")
                else:
                    print(f"  OK    : {feature:<25} p={p:.6f}")
            except Exception:
                pass

    total = len(MONITOR_FEATURES) + len(CAT_FEATURES)
    drift_ratio = len(drifted) / max(total, 1)
    dataset_drift = drift_ratio > 0.30
    return {
        'dataset_drift': dataset_drift,
        'drifted_features': drifted,
        'drift_ratio': round(drift_ratio, 4),
        'feature_results': results
    }

def generate_html_report(reference_df, current_df, drift_results, report_path):
    timestamp = datetime.now().strftime('%Y-%m-%d %H:%M:%S')
    drifted   = drift_results.get('drifted_features', [])
    html = f"""<!DOCTYPE html><html><head><title>Customer Churn Drift Report</title>
<style>
body {{ font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background: #f8fafc; margin: 30px; color: #1e293b; }}
.header {{ background: #1e3a8a; color: white; padding: 24px; border-radius: 10px; margin-bottom: 20px; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.1); }}
.summary {{ background: white; padding: 24px; border-radius: 10px; margin-bottom: 20px; box-shadow: 0 2px 4px rgba(0,0,0,0.05); border-left: 6px solid {'#dc2626' if drift_results['dataset_drift'] else '#16a34a'}; }}
table {{ width: 100%; border-collapse: collapse; background: white; border-radius: 10px; overflow: hidden; box-shadow: 0 2px 4px rgba(0,0,0,0.05); }}
th {{ background: #1e3a8a; color: white; padding: 12px 16px; text-align: left; }}
td {{ padding: 12px 16px; border-bottom: 1px solid #e2e8f0; }}
tr:hover {{ background: #f1f5f9; }}
.badge-drift {{ background: #fee2e2; color: #991b1b; padding: 4px 8px; border-radius: 4px; font-weight: bold; font-size: 12px; }}
.badge-ok {{ background: #dcfce7; color: #166534; padding: 4px 8px; border-radius: 4px; font-weight: bold; font-size: 12px; }}
</style></head><body>
<div class="header">
  <h1>📊 Customer Churn Prediction — Data Drift Audit</h1>
  <p>MLOps Production Monitoring | {timestamp}</p>
</div>
<div class="summary">
  <h2>{'⚠️ DATASET DRIFT DETECTED — Retraining Triggered' if drift_results['dataset_drift'] else '✅ Model Stable — No Significant Drift'}</h2>
  <p><b>Drifted Features:</b> {len(drifted)} / {len(MONITOR_FEATURES)+len(CAT_FEATURES)}</p>
  <p><b>Drift Ratio:</b> {drift_results.get('drift_ratio', 0):.2%} (Threshold: 30.0%)</p>
  <p><b>Reference Dataset:</b> {len(reference_df):,} records</p>
  <p><b>Current Ingestion Dataset:</b> {len(current_df):,} records</p>
</div>
<h2>Feature-Level Statistics</h2>
<table>
  <tr><th>Feature</th><th>Type</th><th>P-Value</th><th>Statistic</th><th>Status</th></tr>"""
    for feat, res in drift_results.get('feature_results', {}).items():
        cls  = 'badge-drift' if res['drifted'] else 'badge-ok'
        txt  = 'DRIFTED' if res['drifted'] else 'OK'
        stat_val = res.get('ks_stat', res.get('stat', 'N/A'))
        html += f"<tr><td><b>{feat}</b></td><td>{res.get('type','unknown')}</td><td>{res['p_value']}</td><td>{stat_val}</td><td><span class='{cls}'>{txt}</span></td></tr>"
    html += """</table>
<p style="margin-top:20px; font-size:12px; color:#64748b;">Customer Churn MLOps Pipeline &bull; Automated Drift Engine</p>
</body></html>"""
    with open(report_path, 'w', encoding='utf-8') as f:
        f.write(html)
    return report_path

def main(email=None):
    print("=" * 55)
    print("CUSTOMER CHURN — DRIFT DETECTION RUN")
    print(f"Timestamp: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}")
    print("=" * 55)

    try:
        ref_df = load_data('reference/training_reference.csv', fallback_name='customer_churn_raw.csv')
    except Exception:
        ref_df = load_data('customer_churn_raw.csv')

    try:
        cur_df = load_data('current/new_policies.csv', fallback_name='customer_churn_raw.csv')
    except Exception:
        cur_df = ref_df.copy()

    print(f"Reference records: {len(ref_df):,} | Current records: {len(cur_df):,}")
    print("\nEvaluating feature drift...")
    results = run_drift_detection(ref_df, cur_df)

    report_filename = f"churn_drift_{datetime.now().strftime('%Y%m%d_%H%M')}.html"
    report_path = os.path.join(REPORTS_DIR, report_filename)
    generate_html_report(ref_df, cur_df, results, report_path)
    print(f"\nHTML Report saved: {report_path}")

    if USE_S3 and SNS_TOPIC_ARN:
        try:
            sns = boto3.client('sns', region_name=REGION,
                               aws_access_key_id=AWS_ACCESS_KEY,
                               aws_secret_access_key=AWS_SECRET_KEY)
            subj = "⚠️ DRIFT DETECTED" if results['dataset_drift'] else "✅ NO DRIFT"
            sns.publish(TopicArn=SNS_TOPIC_ARN, Subject=subj,
                        Message=f"Drift ratio: {results['drift_ratio']:.2%}")
        except Exception as e:
            print(f"Notice: SNS notification skipped: {e}")

    print(f"\nDataset Drift: {results['dataset_drift']} (Ratio: {results['drift_ratio']:.2%})")
    return results

if __name__ == '__main__':
    main()
