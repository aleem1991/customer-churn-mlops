"""
test_model.py — Customer Churn Prediction MLOps
Owner: Aleem
8 automated test cases for CI/CD gates and production readiness.
Supports local execution and S3-based verification.
"""

import os
import sys
import pytest
import numpy as np

sys.path.append(os.path.join(os.path.dirname(__file__), '..', 'src'))
from predict import predict, load_model, get_model_info

SAMPLE = {
    'contract_type': 'Month-to-Month', 'tenure_months': 3,
    'monthly_charges': 599.0, 'total_charges': 1797.0,
    'num_complaints': 4, 'csat_score': 3.2,
    'bill_increase_3m': 0.18, 'discount_used': 1,
    'discount_expiry_days': 10, 'days_to_renewal': 5,
    'competitor_offer': 1, 'payment_delays': 2,
    'complaint_resolution': 'Escalated', 'referral_source': 'Promotion',
    'income_segment': 'Mid', 'city_tier': 'Metro',
    'payment_method': 'Manual', 'engagement_index': 0.20,
    'avg_data_usage_gb': 10.0, 'last_30d_data_gb': 3.0,
    'feature_adoption_rate': 0.15, 'num_products': 1,
    'usage_trend_3m': -0.40, 'days_since_last_login': 18,
    'num_support_calls': 6, 'refund_requested': 1,
    'tech_savviness': 'Low', 'plan_type': 'Monthly',
}

def test_model_artifact_exists():
    """Test 1: Model file exists locally or in S3."""
    project_root = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
    local_path = os.path.join(project_root, 'models', 'best_model.pkl')
    exists = os.path.exists(local_path)
    if not exists:
        try:
            import boto3
            s3 = boto3.client('s3', region_name=os.getenv('AWS_REGION', 'ap-south-1'))
            s3.head_object(Bucket=os.getenv('S3_BUCKET', 'customer-churn-project-2024'), Key='models/best_model.pkl')
            exists = True
        except Exception:
            exists = False
    assert exists, "Champion model artifact (best_model.pkl) not found in local models/ or S3"
    print("\nTest 1 PASSED: Model artifact verified")

def test_model_loads():
    """Test 2: Model loads without error and contains estimators."""
    model, feat, means, thresh, metrics = load_model()
    assert model is not None, "Model object is None"
    assert thresh > 0, f"Threshold must be > 0, got {thresh}"
    print(f"\nTest 2 PASSED: Model loaded successfully (Threshold={thresh})")

def test_prediction_returns_probability():
    """Test 3: Prediction returns a valid numeric probability."""
    result = predict(SAMPLE)
    assert 'churn_probability' in result
    prob = result['churn_probability']
    assert isinstance(prob, (int, float))
    assert not np.isnan(prob)
    print(f"\nTest 3 PASSED: Prediction probability = {prob:.4f}")

def test_probability_valid_range():
    """Test 4: Churn probability is bounded in [0, 1]."""
    result = predict(SAMPLE)
    prob = result['churn_probability']
    assert 0.0 <= prob <= 1.0, f"Probability out of range: {prob}"
    print("\nTest 4 PASSED: Probability is within [0, 1]")

def test_risk_tier_valid():
    """Test 5: Risk tier is correctly categorized."""
    result = predict(SAMPLE)
    assert result['risk_tier'] in ['Critical', 'High', 'Medium', 'Low']
    assert len(result['retention_action']) > 0
    print(f"\nTest 5 PASSED: Assigned Risk Tier = {result['risk_tier']}")

def test_churn_label_valid():
    """Test 6: Churn label conforms to business taxonomy."""
    result = predict(SAMPLE)
    assert result['churn_label'] in ['WILL CHURN', 'WILL STAY']
    assert result['churn_prediction'] in [0, 1]
    print(f"\nTest 6 PASSED: Label = {result['churn_label']}")

def test_high_risk_predicts_higher_than_low_risk():
    """Test 7: A highly dissatisfied customer scores higher than a satisfied one."""
    high_risk = SAMPLE.copy()
    high_risk.update({
        'contract_type': 'Month-to-Month', 'num_complaints': 8,
        'csat_score': 1.5, 'bill_increase_3m': 0.40,
        'discount_expiry_days': 3, 'tenure_months': 1,
        'payment_delays': 3
    })

    low_risk = SAMPLE.copy()
    low_risk.update({
        'contract_type': 'Two Year', 'num_complaints': 0,
        'csat_score': 9.8, 'bill_increase_3m': 0.0,
        'discount_expiry_days': 999, 'tenure_months': 48,
        'payment_delays': 0
    })

    res_high = predict(high_risk)
    res_low  = predict(low_risk)

    assert res_high['churn_probability'] > res_low['churn_probability'], (
        f"Inversion detected: High risk {res_high['churn_probability']} <= Low risk {res_low['churn_probability']}"
    )
    print(f"\nTest 7 PASSED: High risk ({res_high['churn_probability']:.4f}) > Low risk ({res_low['churn_probability']:.4f})")

def test_model_auc_above_threshold():
    """Test 8: Champion model AUC meets the quality gate (> 0.70)."""
    info = get_model_info()
    auc = info.get('auc', 0.0)
    assert auc >= 0.70, f"Model AUC {auc} failed minimum production threshold (0.70)"
    print(f"\nTest 8 PASSED: Model AUC {auc:.4f} >= 0.70")

if __name__ == '__main__':
    pytest.main([__file__, '-v', '--tb=short'])
