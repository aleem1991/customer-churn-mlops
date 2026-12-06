"""
train.py — Customer Churn Prediction MLOps
Owner: Aleem
Trains churn models (XGBoost, LightGBM, Random Forest, CatBoost).
Evaluates models via Stratified CV, tunes threshold, and saves champion artifacts locally and to S3.
"""

import os
import io
import json
import warnings
import joblib
import numpy as np
import pandas as pd
from datetime import datetime
from dotenv import load_dotenv

load_dotenv()
warnings.filterwarnings('ignore')

from sklearn.model_selection import train_test_split, cross_val_score, StratifiedKFold
from sklearn.metrics import (roc_auc_score, f1_score, precision_score,
                             recall_score, accuracy_score, confusion_matrix)
from sklearn.ensemble import RandomForestClassifier

try:
    from xgboost import XGBClassifier
    XGB_AVAILABLE = True
except Exception:
    XGB_AVAILABLE = False

try:
    import lightgbm as lgb
    LGB_AVAILABLE = True
except Exception:
    LGB_AVAILABLE = False

try:
    from catboost import CatBoostClassifier
    CB_AVAILABLE = True
except Exception:
    CB_AVAILABLE = False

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

def load_training_data():
    local_file = os.path.join(DATA_DIR, '06_encoded_tree.csv')
    if os.path.exists(local_file) and not USE_S3:
        print(f"Loading encoded data locally: {local_file}")
        return pd.read_csv(local_file)
    try:
        s3 = get_s3()
        obj = s3.get_object(Bucket=BUCKET, Key='data/06_encoded_tree.csv')
        df = pd.read_csv(io.BytesIO(obj['Body'].read()))
        print(f"Loaded encoded data from S3: {df.shape[0]:,} rows")
        return df
    except Exception as e:
        if os.path.exists(local_file):
            print(f"Loading encoded data locally (fallback): {local_file}")
            return pd.read_csv(local_file)
        raise FileNotFoundError(f"Encoded data not found locally or on S3: {e}")

def save_artifact(obj, filename, is_json=False):
    local_path = os.path.join(MODELS_DIR, filename)
    if is_json:
        with open(local_path, 'w', encoding='utf-8') as f:
            json.dump(obj, f, indent=2)
    else:
        joblib.dump(obj, local_path)
    print(f"Saved locally: {local_path}")

    if USE_S3:
        try:
            s3 = get_s3()
            buf = io.BytesIO()
            if is_json:
                body = json.dumps(obj, indent=2).encode('utf-8')
            else:
                joblib.dump(obj, buf)
                buf.seek(0)
                body = buf.getvalue()
            s3.put_object(Bucket=BUCKET, Key=f"models/{filename}", Body=body)
            print(f"Saved to S3: s3://{BUCKET}/models/{filename}")
        except Exception as e:
            print(f"Notice: S3 save skipped: {e}")

def evaluate_model(name, y_true, y_pred, y_prob, dataset='Test'):
    auc  = roc_auc_score(y_true, y_prob)
    f1   = f1_score(y_true, y_pred, zero_division=0)
    prec = precision_score(y_true, y_pred, zero_division=0)
    rec  = recall_score(y_true, y_pred, zero_division=0)
    acc  = accuracy_score(y_true, y_pred)
    print(f"  {dataset:6} — AUC:{auc:.4f} F1:{f1:.4f} Prec:{prec:.4f} Rec:{rec:.4f} Acc:{acc:.4f}")
    return {
        'Model': name,
        'AUC': round(float(auc), 4),
        'F1': round(float(f1), 4),
        'Precision': round(float(prec), 4),
        'Recall': round(float(rec), 4),
        'Accuracy': round(float(acc), 4)
    }

def cv_evaluate(model, X, y, cv=3):
    skf  = StratifiedKFold(n_splits=cv, shuffle=True, random_state=42)
    aucs = cross_val_score(model, X, y, cv=skf, scoring='roc_auc', n_jobs=-1)
    f1s  = cross_val_score(model, X, y, cv=skf, scoring='f1', n_jobs=-1)
    print(f"  {cv}-Fold CV Mean: AUC={aucs.mean():.4f}  F1={f1s.mean():.4f}")
    return aucs.mean(), f1s.mean()

def find_optimal_threshold(y_true, y_prob, cost_missed=2500, cost_false_alarm=200):
    """Find threshold that minimises business retention cost."""
    best_t, best_cost = 0.5, float('inf')
    for t in np.arange(0.1, 0.9, 0.02):
        pred = (y_prob >= t).astype(int)
        tn, fp, fn, tp = confusion_matrix(y_true, pred).ravel()
        cost = fn * cost_missed + fp * cost_false_alarm
        if cost < best_cost:
            best_cost = cost
            best_t = float(t)
    return best_t, best_cost

def train_models(X_train, X_test, y_train, y_test):
    results, models = [], {}
    scale_pos_weight = float((y_train == 0).sum() / max((y_train == 1).sum(), 1))

    # 1. XGBoost
    if XGB_AVAILABLE:
        print("\nTraining XGBoost...")
        xgb = XGBClassifier(
            n_estimators=300, max_depth=6, learning_rate=0.08,
            subsample=0.8, colsample_bytree=0.8, min_child_weight=3,
            scale_pos_weight=scale_pos_weight,
            random_state=42, verbosity=0, tree_method='hist'
        )
        xgb.fit(X_train, y_train)
        metrics = evaluate_model("XGBoost", y_test,
                                 xgb.predict(X_test),
                                 xgb.predict_proba(X_test)[:, 1])
        cv_auc, cv_f1 = cv_evaluate(xgb, X_train, y_train, cv=3)
        metrics['cv_auc'] = round(float(cv_auc), 4)
        results.append(metrics)
        models['XGBoost'] = xgb

    # 2. LightGBM
    if LGB_AVAILABLE:
        print("\nTraining LightGBM...")
        lgbm = lgb.LGBMClassifier(
            n_estimators=300, max_depth=6, learning_rate=0.08,
            num_leaves=50, subsample=0.8, colsample_bytree=0.8,
            class_weight='balanced', random_state=42, verbose=-1
        )
        lgbm.fit(X_train, y_train)
        metrics = evaluate_model("LightGBM", y_test,
                                 lgbm.predict(X_test),
                                 lgbm.predict_proba(X_test)[:, 1])
        cv_auc, cv_f1 = cv_evaluate(lgbm, X_train, y_train, cv=3)
        metrics['cv_auc'] = round(float(cv_auc), 4)
        results.append(metrics)
        models['LightGBM'] = lgbm

    # 3. Random Forest (Baseline tree model)
    print("\nTraining Random Forest...")
    rf = RandomForestClassifier(
        n_estimators=200, max_depth=10, class_weight='balanced',
        random_state=42, n_jobs=-1
    )
    rf.fit(X_train, y_train)
    metrics = evaluate_model("RandomForest", y_test,
                             rf.predict(X_test),
                             rf.predict_proba(X_test)[:, 1])
    cv_auc, cv_f1 = cv_evaluate(rf, X_train, y_train, cv=3)
    metrics['cv_auc'] = round(float(cv_auc), 4)
    results.append(metrics)
    models['RandomForest'] = rf

    # 4. CatBoost
    if CB_AVAILABLE:
        print("\nTraining CatBoost...")
        cb = CatBoostClassifier(
            iterations=300, depth=6, learning_rate=0.08,
            class_weights={0: 1, 1: int(scale_pos_weight)},
            random_seed=42, verbose=0, early_stopping_rounds=30
        )
        cb.fit(X_train, y_train, eval_set=(X_test, y_test))
        metrics = evaluate_model("CatBoost", y_test,
                                 cb.predict(X_test),
                                 cb.predict_proba(X_test)[:, 1])
        metrics['cv_auc'] = metrics['AUC']
        results.append(metrics)
        models['CatBoost'] = cb

    return results, models

LITE_FEATURES = [
    'contract_type', 'tenure_months', 'monthly_charges', 'bill_increase_3m',
    'days_to_renewal', 'num_complaints', 'complaint_resolution', 'csat_score',
    'payment_delays', 'engagement_index', 'discount_expiry_days', 'usage_trend_3m',
    'competitor_offer', 'refund_requested', 'last_complaint_days',
    # Engineered features derived directly from the 15 inputs above:
    'revenue_at_risk', 'complaint_bill_risk', 'churn_window_flag',
    'complaint_intensity', 'service_dissatisfaction'
]


def train_lite_model(X_train, X_test, y_train, y_test):
    """Train a lightweight XGBoost model using only the top 15 user inputs (+5 derived)."""
    if not XGB_AVAILABLE:
        return None, None

    cols = [c for c in LITE_FEATURES if c in X_train.columns]
    scale_pos_weight = float((y_train == 0).sum() / max((y_train == 1).sum(), 1))

    print(f"\nTraining Lite XGBoost ({len(cols)} features from 15 inputs)...")
    lite_xgb = XGBClassifier(
        n_estimators=300, max_depth=6, learning_rate=0.08,
        subsample=0.8, colsample_bytree=0.8, min_child_weight=3,
        scale_pos_weight=scale_pos_weight,
        random_state=42, verbosity=0, tree_method='hist'
    )
    lite_xgb.fit(X_train[cols], y_train)
    prob = lite_xgb.predict_proba(X_test[cols])[:, 1]
    pred = lite_xgb.predict(X_test[cols])
    metrics = evaluate_model("XGBoost-Lite", y_test, pred, prob)
    cv_auc, _ = cv_evaluate(lite_xgb, X_train[cols], y_train, cv=3)

    best_t, best_cost = find_optimal_threshold(y_test, prob)
    print(f"Lite Optimal Threshold: {best_t:.2f} (Business Cost: ₹{best_cost:,.0f})")

    save_artifact(lite_xgb, 'best_model_lite.pkl')
    save_artifact(cols, 'feature_names_lite.pkl')
    save_artifact({'threshold': best_t, 'threshold_f1': best_t}, 'threshold_lite.pkl')

    lite_metrics = {
        'model': 'XGBoost-Lite (15 Inputs)',
        'auc': float(metrics['AUC']),
        'cv_auc': round(float(cv_auc), 4),
        'f1': float(metrics['F1']),
        'precision': float(metrics['Precision']),
        'recall': float(metrics['Recall']),
        'accuracy': float(metrics['Accuracy']),
        'threshold': float(best_t),
        'n_inputs': 15,
        'n_features': len(cols),
        'trained_on': datetime.now().strftime('%Y-%m-%d %H:%M:%S'),
    }
    save_artifact(lite_metrics, 'model_metrics_lite.json', is_json=True)
    return lite_xgb, lite_metrics


def main():
    print("=" * 55)
    print("CUSTOMER CHURN — MODEL TRAINING PIPELINE")
    print(f"Started: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}")
    print("=" * 55)

    df = load_training_data()
    print(f"Loaded: {df.shape[0]:,} rows x {df.shape[1]} cols")

    X = df.drop(columns=['churn'])
    y = df['churn']
    print(f"Churn rate: {y.mean():.2%}")

    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, random_state=42, stratify=y
    )
    print(f"Train: {len(X_train):,} | Test: {len(X_test):,}")

    results, models = train_models(X_train, X_test, y_train, y_test)

    results_df = pd.DataFrame(results).sort_values('AUC', ascending=False)
    print("\n" + "=" * 55)
    print("MODEL LEADERBOARD:")
    print(results_df.to_string(index=False))
    print("=" * 55)

    best_name  = results_df.iloc[0]['Model']
    best_model = models[best_name]
    best_auc   = float(results_df.iloc[0]['AUC'])
    best_prob  = best_model.predict_proba(X_test)[:, 1]

    print(f"\nCHAMPION MODEL: {best_name} (AUC={best_auc:.4f})")

    best_t, best_cost = find_optimal_threshold(y_test, best_prob)
    print(f"Optimal Threshold: {best_t:.2f} (Business Cost: ₹{best_cost:,.0f})")

    # Save artifacts
    save_artifact(best_model, 'best_model.pkl')
    save_artifact(X.columns.tolist(), 'feature_names.pkl')
    save_artifact({'threshold': best_t, 'threshold_f1': best_t}, 'threshold.pkl')

    metrics = {
        'model': best_name,
        'auc': float(best_auc),
        'f1': float(results_df.iloc[0]['F1']),
        'precision': float(results_df.iloc[0]['Precision']),
        'recall': float(results_df.iloc[0]['Recall']),
        'accuracy': float(results_df.iloc[0]['Accuracy']),
        'threshold': float(best_t),
        'trained_on': datetime.now().strftime('%Y-%m-%d %H:%M:%S'),
        'n_train': len(X_train),
        'n_test': len(X_test),
        'churn_rate': float(y.mean()),
        'all_models': results
    }
    save_artifact(metrics, 'model_metrics.json', is_json=True)

    # Also train and save the Lite (15-input) model
    train_lite_model(X_train, X_test, y_train, y_test)

    print(f"\nAll models trained and champion artifacts saved successfully!")
    return best_model, metrics

if __name__ == '__main__':
    main()
