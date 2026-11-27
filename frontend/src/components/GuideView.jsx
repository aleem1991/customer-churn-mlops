import React, { useState } from 'react'
import {
  BookOpen,
  Sparkles,
  BarChart3,
  FileSpreadsheet,
  Award,
  Activity,
  ArrowRight,
  Database,
  Cpu,
  ShieldCheck,
  Terminal,
  Copy,
  Check,
  Layers,
} from 'lucide-react'

const PIPELINE_STEPS = [
  {
    step: '01',
    title: 'Raw CRM & Usage Ingestion',
    detail: 'Loads 50,000 customer records with 55 attributes across contracts, billing, data usage, support tickets, and demographics.',
    tech: 'data/customer_churn_raw.csv',
  },
  {
    step: '02',
    title: 'Cleaning, Imputation & Outlier Capping',
    detail: 'Removes invalid records (age <18 or >90, negative tenure/charges), applies group-wise median imputation for CSAT/NPS, and caps outliers via IQR instead of deleting high-complaint churners.',
    tech: 'src/preprocess.py',
  },
  {
    step: '03',
    title: 'Feature Engineering & Encoding',
    detail: 'Creates 6 domain risk features (e.g., revenue_at_risk, service_dissatisfaction, churn_window_flag) and applies ordinal + target encoding.',
    tech: '55 model features',
  },
  {
    step: '04',
    title: 'Champion Model & Cost Thresholding',
    detail: 'Trains XGBoost with scale_pos_weight for ~10.38% class imbalance, validated via 3-Fold Stratified CV (AUC 0.9941), and tunes cutoff (0.10) to minimize business loss.',
    tech: 'models/best_model.pkl',
  },
  {
    step: '05',
    title: 'Real-Time Serving, SHAP & Drift Audit',
    detail: 'FastAPI serves live predictions, SHAP driver attributions, retention scripts, batch CSV queues, and KS-Test/Chi-Square drift checks locally.',
    tech: 'src/api.py + React UI',
  },
]

const ENGINEERED_FEATURES = [
  {
    name: 'revenue_at_risk',
    formula: 'monthly_charges × (12 − clip(tenure_months, 0, 12))',
    meaning: 'Estimates near-term annual revenue exposure for newer customers.',
  },
  {
    name: 'complaint_bill_risk',
    formula: 'num_complaints × (1 + clip(bill_increase_3m, 0, 1))',
    meaning: 'Amplifies risk when unresolved service complaints coincide with a bill hike.',
  },
  {
    name: 'service_dissatisfaction',
    formula: '0.4 × num_complaints + 0.3 × (10 − csat_score) + 0.3 × payment_delays',
    meaning: 'Composite friction index blending complaints, low satisfaction, and payment stress.',
  },
  {
    name: 'churn_window_flag',
    formula: '1 if days_to_renewal < 14 else 0',
    meaning: 'Binary alert when a customer enters the 2-week contract renewal danger window.',
  },
  {
    name: 'loyalty_score',
    formula: '(tenure_months / 12) × num_products',
    meaning: 'Measures multi-product stickiness and relationship depth over time.',
  },
  {
    name: 'digital_engagement',
    formula: 'engagement_index × feature_adoption_rate',
    meaning: 'Captures how actively the customer uses platform features.',
  },
]

const getApiOrigin = () =>
  typeof window !== 'undefined' && window.location?.origin
    ? window.location.origin
    : 'http://localhost:8000'

const buildApiSnippet = () => `curl -X POST ${getApiOrigin()}/predict \\
  -H "Content-Type: application/json" \\
  -d '{
    "contract_type": "Month-to-Month",
    "tenure_months": 3,
    "monthly_charges": 599,
    "num_complaints": 4,
    "csat_score": 3.2,
    "bill_increase_3m": 0.18,
    "competitor_offer": 1
  }'`

export default function GuideView({ onNavigate }) {
  const [copied, setCopied] = useState(false)
  const apiOrigin = getApiOrigin()
  const apiSnippet = buildApiSnippet()

  const copySnippet = () => {
    navigator.clipboard.writeText(apiSnippet)
    setCopied(true)
    setTimeout(() => setCopied(false), 1800)
  }

  const tabsGuide = [
    {
      id: 'predictor',
      title: '1. Churn Predictor',
      icon: Sparkles,
      color: '#2563eb',
      howTo: 'Choose a preset profile (Critical/High/Medium/Loyal), click "Pick Real Customer from Dataset", or adjust sliders and dropdowns. Click "Predict Churn Risk".',
      output: 'Shows churn probability gauge, risk tier badge, recommended playbook, top SHAP feature drivers (red = increases risk, blue = reduces risk), and a ready-to-send retention script.',
    },
    {
      id: 'analytics',
      title: '2. Portfolio Analytics',
      icon: BarChart3,
      color: '#0284c7',
      howTo: 'Open this tab to explore historical patterns computed directly from all 50,000 customer records in customer_churn_raw.csv.',
      output: 'Displays KPIs (10.38% overall churn, ₹41.99L monthly revenue lost), churn rate by contract type, tenure survival curve, segment, industry, complaint resolution, and retained vs. churned averages.',
    },
    {
      id: 'batch',
      title: '3. Batch Scoring',
      icon: FileSpreadsheet,
      color: '#16a34a',
      howTo: 'Upload your own customer .csv file or click "Score Sample Batch (new_policies.csv)" to score 25–500 customers at once.',
      output: 'Generates a prioritised retention call queue sorted by churn probability, filterable by risk tier, with one-click CSV export.',
    },
    {
      id: 'model',
      title: '4. Model Performance',
      icon: Award,
      color: '#7c3aed',
      howTo: 'Review how candidate models performed on the 10,000-customer holdout test set and 3-Fold Stratified Cross-Validation.',
      output: 'Compares XGBoost (AUC 0.9941, Recall 92.0%) vs. Random Forest and explains why threshold 0.10 minimizes retention cost (₹2,500 missed churner vs. ₹200 false alarm).',
    },
    {
      id: 'drift',
      title: '5. Data Drift Monitor',
      icon: Activity,
      color: '#ea580c',
      howTo: 'Compares the 50,000-row training baseline against the 5,000-row incoming dataset (new_policies.csv). Click "Re-run Drift Scan" anytime to generate a fresh HTML audit.',
      output: 'Runs 2-Sample Kolmogorov-Smirnov tests (numerical) and Chi-Square tests (categorical). Flags dataset drift if >30% of monitored features shift (p < 0.01).',
    },
  ]

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Hero Intro Card */}
      <div className="card" style={{ background: 'linear-gradient(135deg, #0f172a, #1e3a8a)', color: '#ffffff', border: 'none' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '16px' }}>
          <div style={{ maxWidth: '760px' }}>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', background: 'rgba(255,255,255,0.12)', padding: '4px 12px', borderRadius: '999px', fontSize: '0.76rem', fontWeight: 600, marginBottom: '10px' }}>
              <BookOpen size={14} /> Complete Tool Walkthrough & Architecture Guide
            </div>
            <h2 style={{ fontSize: '1.45rem', fontWeight: 800, letterSpacing: '-0.02em', marginBottom: '8px' }}>
              How ChurnGuard AI Works & How to Use It
            </h2>
            <p style={{ fontSize: '0.9rem', color: '#cbd5e1', lineHeight: 1.6 }}>
              ChurnGuard AI is a local-first, end-to-end Machine Learning platform that predicts which subscription customers are about to leave, explains <strong>why</strong> using SHAP values, prioritises retention teams by risk tier, and monitors incoming data for behavioral drift — running 100% on your machine with zero cloud fees.
            </p>
          </div>
          <button
            className="btn"
            style={{ background: '#ffffff', color: '#0f172a', fontWeight: 700 }}
            onClick={() => onNavigate?.('predictor')}
          >
            Try Churn Predictor <ArrowRight size={16} />
          </button>
        </div>
      </div>

      {/* 1-Minute Sample Test Case */}
      <div className="card">
        <div className="card-header" style={{ flexWrap: 'wrap' }}>
          <div className="card-title">
            <Sparkles size={18} color="#2563eb" /> Quick Test Case: How to Test a Prediction
          </div>
          <button className="btn btn-primary btn-sm" onClick={() => onNavigate?.('predictor')}>
            Try Now in Predictor <ArrowRight size={14} />
          </button>
        </div>
        <p style={{ fontSize: '0.84rem', color: '#475569', marginBottom: '12px' }}>
          Enter these sample values in the <strong>Churn Predictor</strong> tab (or tap a preset button at the top) and click <strong>Predict Churn Risk</strong>:
        </p>
        <div className="grid-3" style={{ gap: '12px', fontSize: '0.82rem' }}>
          <div style={{ padding: '12px', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px' }}>
            <strong style={{ color: '#0f172a' }}>Account & Contract</strong>
            <ul style={{ marginTop: '6px', paddingLeft: '16px', color: '#334155', lineHeight: 1.6 }}>
              <li>Contract Type: <strong>Month-to-Month</strong></li>
              <li>Tenure: <strong>8 months</strong> • Payment: <strong>Manual</strong></li>
              <li>Monthly Charges: <strong>₹699</strong></li>
              <li>3M Bill Increase: <strong>+14%</strong> • Renewal: <strong>12 days</strong></li>
            </ul>
          </div>
          <div style={{ padding: '12px', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px' }}>
            <strong style={{ color: '#0f172a' }}>Usage & Service</strong>
            <ul style={{ marginTop: '6px', paddingLeft: '16px', color: '#334155', lineHeight: 1.6 }}>
              <li>Avg Data: <strong>14 GB</strong> → Last 30D: <strong>8 GB</strong></li>
              <li>Days Since Login: <strong>12 days</strong> • Trend: <strong>-20%</strong></li>
              <li>Complaints: <strong>2</strong> (Status: <strong>Pending</strong>)</li>
              <li>CSAT Score: <strong>4.5</strong> • Support Calls: <strong>4</strong></li>
            </ul>
          </div>
          <div style={{ padding: '12px', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: '8px' }}>
            <strong style={{ color: '#991b1b' }}>Expected Prediction Output</strong>
            <ul style={{ marginTop: '6px', paddingLeft: '16px', color: '#7f1d1d', lineHeight: 1.6 }}>
              <li>Churn Probability: <strong>~98.9%</strong></li>
              <li>Risk Tier: <strong>CRITICAL RISK</strong> (<code>WILL CHURN</code>)</li>
              <li>Drivers: <strong>Days to renewal, discount/CSAT, engagement</strong></li>
              <li>Playbook: <strong>Immediate senior retention callback</strong></li>
            </ul>
          </div>
        </div>
      </div>

      {/* How to Use Each Page */}
      <div className="card">
        <div className="card-header">
          <div className="card-title">
            <Layers size={18} color="#2563eb" /> How to Use Each Workspace Module
          </div>
        </div>
        <div className="grid-2">
          {tabsGuide.map((item) => {
            const Icon = item.icon
            return (
              <div
                key={item.id}
                style={{
                  border: '1px solid #e2e8f0',
                  borderRadius: '12px',
                  padding: '16px',
                  background: '#f8fafc',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: '12px',
                }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 700, fontSize: '0.96rem', color: '#0f172a' }}>
                      <Icon size={18} color={item.color} />
                      {item.title}
                    </div>
                    <button className="btn btn-outline btn-sm" onClick={() => onNavigate?.(item.id)}>
                      Open <ArrowRight size={13} />
                    </button>
                  </div>
                  <p style={{ fontSize: '0.83rem', color: '#334155', marginBottom: '8px' }}>
                    <strong>How to use:</strong> {item.howTo}
                  </p>
                  <p style={{ fontSize: '0.83rem', color: '#475569' }}>
                    <strong>What you get:</strong> {item.output}
                  </p>
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {/* End-to-End Architecture Pipeline */}
      <div className="card">
        <div className="card-header">
          <div className="card-title">
            <Cpu size={18} color="#2563eb" /> Under the Hood: End-to-End ML Pipeline
          </div>
          <span style={{ fontSize: '0.78rem', color: '#64748b' }}>From Raw CSV to Real-Time Explainable Predictions</span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '14px' }}>
          {PIPELINE_STEPS.map((s) => (
            <div
              key={s.step}
              style={{
                border: '1px solid #e2e8f0',
                borderRadius: '10px',
                padding: '14px',
                background: '#ffffff',
                display: 'flex',
                flexDirection: 'column',
                gap: '6px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span className="mono" style={{ fontSize: '0.78rem', fontWeight: 800, color: '#2563eb', background: '#eff6ff', padding: '2px 8px', borderRadius: '6px' }}>
                  STEP {s.step}
                </span>
                <span className="mono" style={{ fontSize: '0.72rem', color: '#64748b' }}>{s.tech}</span>
              </div>
              <div style={{ fontWeight: 700, fontSize: '0.9rem', color: '#0f172a', marginTop: '4px' }}>{s.title}</div>
              <div style={{ fontSize: '0.81rem', color: '#475569', lineHeight: 1.5 }}>{s.detail}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Engineered Features & Risk Playbook */}
      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <div className="card-title">
              <Database size={18} color="#2563eb" /> Domain Engineered Features
            </div>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Feature</th>
                  <th>Formula & Business Meaning</th>
                </tr>
              </thead>
              <tbody>
                {ENGINEERED_FEATURES.map((f) => (
                  <tr key={f.name}>
                    <td className="mono" style={{ verticalAlign: 'top', fontWeight: 700, fontSize: '0.79rem' }}>{f.name}</td>
                    <td>
                      <div className="mono" style={{ fontSize: '0.75rem', color: '#1d4ed8', marginBottom: '3px' }}>{f.formula}</div>
                      <div style={{ fontSize: '0.8rem', color: '#475569' }}>{f.meaning}</div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <div className="card-title">
              <ShieldCheck size={18} color="#16a34a" /> Risk Tier Playbook & Threshold Logic
            </div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Tier</th>
                    <th>Probability</th>
                    <th>Retention Action</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td><span className="badge badge-critical">Critical</span></td>
                    <td className="mono">≥ 70%</td>
                    <td style={{ fontSize: '0.8rem' }}>Immediate senior agent callback + billing dispute freeze + 25% loyalty credit.</td>
                  </tr>
                  <tr>
                    <td><span className="badge badge-high">High</span></td>
                    <td className="mono">50% – 70%</td>
                    <td style={{ fontSize: '0.8rem' }}>Automated SMS & in-app 20% renewal discount + flexible plan review.</td>
                  </tr>
                  <tr>
                    <td><span className="badge badge-medium">Medium</span></td>
                    <td className="mono">30% – 50%</td>
                    <td style={{ fontSize: '0.8rem' }}>500 bonus loyalty points + proactive satisfaction check-in.</td>
                  </tr>
                  <tr>
                    <td><span className="badge badge-low">Low</span></td>
                    <td className="mono">&lt; 30%</td>
                    <td style={{ fontSize: '0.8rem' }}>Regular lifecycle nurturing & multi-product cross-sell.</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div style={{ padding: '12px', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px', fontSize: '0.82rem', color: '#334155' }}>
              <strong>Why is the model decision threshold 0.10 (10%)?</strong>
              <p style={{ marginTop: '4px', color: '#475569' }}>
                Because missing a churning customer costs <strong>₹2,500</strong> in lost revenue while a retention outreach costs only <strong>₹200</strong>, tuning the cutoff to <code>0.10</code> maximizes net savings and captures <strong>92%</strong> of churners.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* REST API Quick Reference */}
      <div className="card">
        <div className="card-header">
          <div className="card-title">
            <Terminal size={18} color="#2563eb" /> Live REST API & Integration Reference
          </div>
          <div style={{ display: 'flex', gap: '8px' }}>
            <a className="btn btn-outline btn-sm" href="/docs" target="_blank" rel="noreferrer" style={{ textDecoration: 'none' }}>
              Open Swagger /docs
            </a>
            <button className="btn btn-outline btn-sm" onClick={copySnippet}>
              {copied ? <Check size={14} color="#16a34a" /> : <Copy size={14} />}
              {copied ? 'Copied!' : 'Copy cURL'}
            </button>
          </div>
        </div>
        <p style={{ fontSize: '0.84rem', color: '#475569', marginBottom: '12px' }}>
          External CRM, billing, or call-center tools can call this FastAPI endpoint directly at <code>{apiOrigin}</code>:
        </p>
        <pre
          className="mono"
          style={{
            background: '#0f172a',
            color: '#e2e8f0',
            padding: '14px 16px',
            borderRadius: '10px',
            fontSize: '0.8rem',
            overflowX: 'auto',
            lineHeight: 1.5,
          }}
        >
          {apiSnippet}
        </pre>
      </div>
    </div>
  )
}
