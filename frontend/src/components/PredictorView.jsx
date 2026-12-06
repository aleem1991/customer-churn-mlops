import React, { useMemo, useState } from 'react'
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
} from 'recharts'
import {
  Sparkles,
  UserCheck,
  AlertTriangle,
  Copy,
  Check,
  RefreshCw,
  Sliders,
  PhoneCall,
  CreditCard,
  Activity,
  ChevronDown,
  ChevronUp,
} from 'lucide-react'
import { api } from '../api'
import ChurnGauge from './ChurnGauge'
import { InfoTip, HoverTip } from './InfoTip'

const DEFAULT_FORM = {
  contract_type: 'Month-to-Month',
  plan_type: 'Monthly',
  tenure_months: 6,
  payment_method: 'Manual',
  monthly_charges: 599,
  num_products: 1,
  paperless_billing: 1,
  bill_increase_3m: 5,
  days_to_renewal: 30,

  avg_data_usage_gb: 10.0,
  last_30d_data_gb: 7.0,
  avg_monthly_calls: 100,
  last_30d_calls: 80,
  days_since_last_login: 5,
  usage_trend_3m: -10,
  num_complaints: 1,
  complaint_resolution: 'Resolved',
  csat_score: 7.0,
  nps_score: 20,
  num_support_calls: 2,
  avg_resolution_days: 3,

  customer_age: 35,
  gender: 'Male',
  city_tier: 'Metro',
  income_segment: 'Mid',
  tech_savviness: 'Medium',
  referral_source: 'Organic',
  competitor_offer: 0,
  payment_delays: 0,
  discount_used: 0,
  discount_expiry_days: 60,
  refund_requested: 0,
  disputed_bills: 0,
  engagement_index: 0.5,
  feature_adoption_rate: 0.4,
  last_complaint_days: 30,
}

const PRESETS = {
  critical: {
    ...DEFAULT_FORM,
    contract_type: 'Month-to-Month',
    plan_type: 'Monthly',
    tenure_months: 2,
    payment_method: 'Manual',
    monthly_charges: 1199,
    bill_increase_3m: 28,
    days_to_renewal: 4,
    avg_data_usage_gb: 22.0,
    last_30d_data_gb: 4.5,
    days_since_last_login: 29,
    usage_trend_3m: -42,
    num_complaints: 6,
    complaint_resolution: 'Escalated',
    csat_score: 2.0,
    nps_score: -65,
    num_support_calls: 9,
    avg_resolution_days: 14,
    competitor_offer: 1,
    payment_delays: 3,
    discount_used: 1,
    discount_expiry_days: 5,
    refund_requested: 1,
    disputed_bills: 2,
    engagement_index: 0.18,
    feature_adoption_rate: 0.12,
    last_complaint_days: 2,
  },
  high: {
    ...DEFAULT_FORM,
    contract_type: 'Month-to-Month',
    tenure_months: 5,
    monthly_charges: 799,
    bill_increase_3m: 16,
    days_to_renewal: 11,
    avg_data_usage_gb: 15.0,
    last_30d_data_gb: 7.0,
    days_since_last_login: 16,
    usage_trend_3m: -25,
    num_complaints: 3,
    complaint_resolution: 'Pending',
    csat_score: 4.0,
    nps_score: -15,
    num_support_calls: 5,
    competitor_offer: 1,
    payment_delays: 1,
    discount_used: 1,
    discount_expiry_days: 12,
    engagement_index: 0.32,
    feature_adoption_rate: 0.25,
    last_complaint_days: 10,
  },
  medium: {
    ...DEFAULT_FORM,
    contract_type: 'One Year',
    plan_type: 'Semi-Annual',
    tenure_months: 14,
    monthly_charges: 649,
    bill_increase_3m: 8,
    days_to_renewal: 25,
    avg_data_usage_gb: 14.0,
    last_30d_data_gb: 10.5,
    days_since_last_login: 9,
    usage_trend_3m: -12,
    num_complaints: 2,
    complaint_resolution: 'Resolved',
    csat_score: 6.0,
    nps_score: 10,
    num_support_calls: 3,
    payment_delays: 1,
    engagement_index: 0.52,
    feature_adoption_rate: 0.45,
    last_complaint_days: 25,
  },
  low: {
    ...DEFAULT_FORM,
    contract_type: 'Two Year',
    plan_type: 'Annual',
    tenure_months: 48,
    payment_method: 'Auto-Pay',
    monthly_charges: 899,
    num_products: 4,
    bill_increase_3m: 0,
    days_to_renewal: 240,
    last_complaint_days: 90,
    avg_data_usage_gb: 25.0,
    last_30d_data_gb: 26.5,
    days_since_last_login: 1,
    usage_trend_3m: 8,
    num_complaints: 0,
    complaint_resolution: 'No Complaints',
    csat_score: 9.2,
    nps_score: 80,
    num_support_calls: 0,
    avg_resolution_days: 1,
    competitor_offer: 0,
    payment_delays: 0,
    discount_used: 0,
    refund_requested: 0,
    engagement_index: 0.9,
    feature_adoption_rate: 0.85,
  },
}

const FIELD_HELP = {
  contract_type: {
    text: 'Customer commitment length (Month-to-Month, One Year, or Two Year).',
    impact: 'Month-to-Month has the highest churn rate; multi-year contracts strongly reduce churn.',
  },
  plan_type: {
    text: 'Billing cycle / plan tier selected by the customer.',
    impact: 'Monthly and Prepaid plans allow instant exit compared to Annual plans.',
  },
  tenure_months: {
    text: 'Total months the customer has stayed with the service.',
    impact: 'First 6 months carry the sharpest churn risk; longer tenure lowers risk and raises loyalty_score.',
  },
  payment_method: {
    text: 'How the customer pays recurring bills.',
    impact: 'Manual payers churn more often than Auto-Pay users due to friction at every renewal.',
  },
  monthly_charges: {
    text: 'Recurring monthly bill amount in ₹.',
    impact: 'Higher bills increase price sensitivity and revenue_at_risk if complaints or bill hikes occur.',
  },
  num_products: {
    text: 'Number of bundled services or add-ons active on the account.',
    impact: 'More products raise switching costs and boost loyalty_score, lowering churn.',
  },
  paperless_billing: {
    text: 'Whether customer receives digital invoices instead of paper bills.',
    impact: 'Captures digital billing preference and payment friction patterns.',
  },
  bill_increase_3m: {
    text: 'Percentage increase in the customer’s bill over the past 3 months.',
    impact: 'Strongest billing-shock driver; spikes >15% sharply raise complaint_bill_risk and churn.',
  },
  days_to_renewal: {
    text: 'Days remaining until the customer’s next contract or plan renewal.',
    impact: 'Under 14 days activates churn_window_flag, signaling immediate cancellation risk.',
  },
  avg_data_usage_gb: {
    text: 'Historical baseline monthly data consumption (GB).',
    impact: 'Used against last 30 days data to compute usage_decline_score.',
  },
  last_30d_data_gb: {
    text: 'Data consumed in the most recent 30-day window (GB).',
    impact: 'A sharp drop below baseline data signals disengagement and imminent churn.',
  },
  days_since_last_login: {
    text: 'Days elapsed since the customer last opened the app or portal.',
    impact: 'Higher inactivity (>14 days) is a leading behavioral signal of silent churn.',
  },
  usage_trend_3m: {
    text: '3-month directional change in service usage (%).',
    impact: 'Negative trends (-20% to -50%) strongly push churn probability upward.',
  },
  num_complaints: {
    text: 'Total formal complaints filed by the customer.',
    impact: 'Directly drives service_dissatisfaction and complaint_bill_risk; 3+ complaints = high risk.',
  },
  complaint_resolution: {
    text: 'Current handling status of the customer’s latest complaint.',
    impact: 'Escalated or Pending tickets sharply increase churn vs. Resolved or No Complaints.',
  },
  csat_score: {
    text: 'Customer Satisfaction rating on a 1–10 scale.',
    impact: 'Scores below 5.0 heavily increase service_dissatisfaction and churn likelihood.',
  },
  nps_score: {
    text: 'Net Promoter Score (-100 Detractor to +100 Promoter).',
    impact: 'Negative NPS indicates active dissatisfaction and competitor switching risk.',
  },
  num_support_calls: {
    text: 'Number of customer care calls in the last 6 months.',
    impact: 'Frequent support contacts reflect unresolved friction.',
  },
  avg_resolution_days: {
    text: 'Average days taken to close the customer’s support tickets.',
    impact: 'Slow resolution (>7 days) amplifies frustration and churn risk.',
  },
  customer_age: {
    text: 'Age of the account holder (18–70).',
    impact: 'Helps segment lifecycle stability across demographic cohorts.',
  },
  gender: {
    text: 'Customer gender profile attribute.',
    impact: 'Included for demographic consistency with training features.',
  },
  city_tier: {
    text: 'Market tier (Metro, Tier2, Tier3).',
    impact: 'Metro users face more competitor alternatives, affecting switching propensity.',
  },
  income_segment: {
    text: 'Estimated purchasing power tier (High, Mid, Low).',
    impact: 'Affects sensitivity to monthly charges and bill increases.',
  },
  tech_savviness: {
    text: 'Digital comfort level (High, Medium, Low).',
    impact: 'Influences self-service adoption and digital engagement.',
  },
  referral_source: {
    text: 'Channel that acquired the customer (Organic, Referral, Ad, Promotion).',
    impact: 'Promotion-acquired users often churn faster once intro offers end.',
  },
  competitor_offer: {
    text: 'Whether customer has received or inquired about a rival offer.',
    impact: 'Yes = major external pull factor increasing immediate defection risk.',
  },
  payment_delays: {
    text: 'Count of late bill payments on record.',
    impact: 'Directly feeds into service_dissatisfaction and signals payment distress.',
  },
  discount_used: {
    text: 'Whether customer is currently on a promotional discount.',
    impact: 'Creates expiration risk when the promotional period ends.',
  },
  discount_expiry_days: {
    text: 'Days remaining before current promotional discount ends.',
    impact: 'Expiring within <15 days often triggers sudden bill shock and churn.',
  },
  refund_requested: {
    text: 'Whether customer recently asked for a billing refund.',
    impact: 'Strong indicator of unresolved dissatisfaction prior to cancellation.',
  },
  engagement_index: {
    text: 'Composite platform activity score (0.0 to 1.0).',
    impact: 'Low engagement (<0.35) strongly correlates with silent churn.',
  },
  feature_adoption_rate: {
    text: 'Share of available product features actively used (0.0 to 1.0).',
    impact: 'Combined with engagement_index to form digital_engagement; higher adoption retains users.',
  },
  last_complaint_days: {
    text: 'Days elapsed since the customer’s most recent complaint (999 if none).',
    impact: 'Recent complaints (<15 days) combined with unresolved tickets sharply raise churn urgency.',
  },
}

export default function PredictorView({ openaiKey }) {
  const [predictMode, setPredictMode] = useState('full')
  const [form, setForm] = useState(PRESETS.high)
  const [showAdvanced, setShowAdvanced] = useState(false)
  const [loading, setLoading] = useState(false)
  const [sampleLoading, setSampleLoading] = useState(false)
  const [error, setError] = useState(null)
  const [result, setResult] = useState(null)
  const [retentionMsg, setRetentionMsg] = useState(null)
  const [msgLoading, setMsgLoading] = useState(false)
  const [copied, setCopied] = useState(false)
  const [showAiContext, setShowAiContext] = useState(false)
  const [realSamples, setRealSamples] = useState([])
  const [loadedCustomerMeta, setLoadedCustomerMeta] = useState(null)

  const setField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }))
  }

  const derived = useMemo(() => {
    const totalCharges = form.monthly_charges * form.tenure_months
    const revAtRisk = form.monthly_charges * (12 - Math.min(Math.max(form.tenure_months, 0), 12))
    const usageDecline = (form.last_30d_data_gb - form.avg_data_usage_gb) / (form.avg_data_usage_gb + 0.01)
    const complaintIntensity = form.num_complaints / (form.tenure_months + 0.01)
    const loyaltyScore = (form.tenure_months / 12) * form.num_products
    return {
      totalCharges,
      revAtRisk,
      usageDecline,
      complaintIntensity,
      loyaltyScore,
      churnWindow: form.days_to_renewal < 14,
    }
  }, [form])

  const buildPayload = (f, mode = predictMode) => ({
    ...f,
    bill_increase_3m: Number(f.bill_increase_3m) / 100,
    usage_trend_3m: Number(f.usage_trend_3m) / 100,
    total_charges: Number(f.monthly_charges) * Number(f.tenure_months),
    discount_expiry_days:
      mode === 'lite'
        ? Number(f.discount_expiry_days)
        : f.discount_used
        ? Number(f.discount_expiry_days)
        : 999,
  })

  const handlePredict = async (overrideForm = null, overrideMode = null) => {
    const activeForm = overrideForm || form
    const activeMode = overrideMode || predictMode
    setLoading(true)
    setError(null)
    setRetentionMsg(null)
    try {
      const payload = buildPayload(activeForm, activeMode)
      const pred =
        activeMode === 'lite'
          ? await api.predictLite(payload)
          : await api.predictSingle(payload)
      setResult(pred)
      setMsgLoading(true)
      try {
        const msgRes = await api.generateRetentionMessage(payload, pred, openaiKey)
        setRetentionMsg(msgRes)
      } catch {
        // ignore retention message errors
      } finally {
        setMsgLoading(false)
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const loadSampleFromDataset = async () => {
    setSampleLoading(true)
    setError(null)
    try {
      let pool = realSamples
      if (!pool.length) {
        const data = await api.getSampleCustomers(10)
        pool = data.samples || []
        setRealSamples(pool)
      }
      if (pool.length > 0) {
        const pick = pool[Math.floor(Math.random() * pool.length)]
        const mapped = {
          ...DEFAULT_FORM,
          contract_type: pick.contract_type || 'Month-to-Month',
          plan_type: pick.plan_type || 'Monthly',
          tenure_months: Number(pick.tenure_months ?? 6),
          payment_method: pick.payment_method || 'Manual',
          monthly_charges: Number(pick.monthly_charges ?? 599),
          num_products: Number(pick.num_products ?? 1),
          paperless_billing: Number(pick.paperless_billing ?? 1),
          bill_increase_3m: Math.round(Number(pick.bill_increase_3m ?? 0.05) * 100),
          days_to_renewal: Number(pick.days_to_renewal ?? 30),
          avg_data_usage_gb: Number(pick.avg_data_usage_gb ?? 10),
          last_30d_data_gb: Number(pick.last_30d_data_gb ?? 7),
          avg_monthly_calls: Number(pick.avg_monthly_calls ?? 100),
          last_30d_calls: Number(pick.last_30d_calls ?? 80),
          days_since_last_login: Number(pick.days_since_last_login ?? 5),
          usage_trend_3m: Math.round(Number(pick.usage_trend_3m ?? -0.1) * 100),
          num_complaints: Number(pick.num_complaints ?? 0),
          complaint_resolution: pick.complaint_resolution || 'No Complaints',
          csat_score: Number(pick.csat_score ?? 7),
          nps_score: Number(pick.nps_score ?? 20),
          num_support_calls: Number(pick.num_support_calls ?? 0),
          avg_resolution_days: Number(pick.avg_resolution_days ?? 3),
          customer_age: Number(pick.customer_age ?? 35),
          gender: pick.gender || 'Male',
          city_tier: pick.city_tier || 'Metro',
          income_segment: pick.income_segment || 'Mid',
          tech_savviness: pick.tech_savviness || 'Medium',
          referral_source: pick.referral_source || 'Organic',
          competitor_offer: Number(pick.competitor_offer ?? 0),
          payment_delays: Number(pick.payment_delays ?? 0),
          discount_used: Number(pick.discount_used ?? 0),
          discount_expiry_days: Number(pick.discount_expiry_days ?? 60),
          refund_requested: Number(pick.refund_requested ?? 0),
          disputed_bills: Number(pick.disputed_bills ?? 0),
          engagement_index: Number(pick.engagement_index ?? 0.5),
          feature_adoption_rate: Number(pick.feature_adoption_rate ?? 0.4),
        }
        setForm(mapped)
        setLoadedCustomerMeta({
          customer_id: pick.customer_id,
          industry: pick.industry,
          segment: pick.segment,
          actual_churn: pick.churn,
        })
        await handlePredict(mapped)
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setSampleLoading(false)
    }
  }

  const shapChartData = useMemo(() => {
    if (!result?.shap_explanation) return []
    return Object.entries(result.shap_explanation).map(([feat, val]) => ({
      feature: feat.replace(/_/g, ' '),
      value: Number(val),
    }))
  }, [result])

  const copyMessage = () => {
    if (!retentionMsg?.message) return
    navigator.clipboard.writeText(retentionMsg.message)
    setCopied(true)
    setTimeout(() => setCopied(false), 1800)
  }

  const renderLabel = (label, fieldKey, badgeText = null, align = 'center') => {
    const help = FIELD_HELP[fieldKey]
    return (
      <div className="field-label-row">
        <span style={{ display: 'inline-flex', alignItems: 'center' }}>
          {label}
          {help && <InfoTip text={help.text} impact={help.impact} align={align} />}
        </span>
        {badgeText !== null && <span className="field-value-badge">{badgeText}</span>}
      </div>
    )
  }

  const handleModeSwitch = (nextMode) => {
    if (nextMode === predictMode) return
    setPredictMode(nextMode)
    setResult(null)
    setRetentionMsg(null)
    setError(null)
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Prediction Mode Toggle Bar */}
      <div className="card mode-toggle-bar" style={{ padding: '14px 18px' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '0.9rem', fontWeight: 700, color: '#0f172a' }}>
              Prediction Input Mode
            </span>
            <span
              className="badge"
              style={{
                background: predictMode === 'lite' ? '#eff6ff' : '#f1f5f9',
                color: predictMode === 'lite' ? '#1d4ed8' : '#334155',
              }}
            >
              {predictMode === 'lite' ? 'Quick Predict • 15 Inputs • 0.991 AUC' : 'Full Predict • 35+ Inputs • 0.994 AUC'}
            </span>
          </div>
          <p style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '3px' }}>
            {predictMode === 'lite'
              ? 'Streamlined 15-input form powered by XGBoost-Lite — fast data entry with nearly identical accuracy.'
              : 'Complete 35+ input enterprise form powered by the full 55-feature XGBoost model.'}
          </p>
        </div>

        <div className="mode-toggle" role="tablist" aria-label="Prediction Input Mode">
          <button
            type="button"
            role="tab"
            aria-selected={predictMode === 'lite'}
            className={`mode-btn ${predictMode === 'lite' ? 'active' : ''}`}
            onClick={() => handleModeSwitch('lite')}
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
            </svg>
            <span>Quick Predict (15 Features)</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={predictMode === 'full'}
            className={`mode-btn ${predictMode === 'full' ? 'active' : ''}`}
            onClick={() => handleModeSwitch('full')}
          >
            <Sparkles size={15} />
            <span>Full Predict (All Features)</span>
          </button>
        </div>
      </div>

      {/* Quick Presets Bar */}
      <div className="card" style={{ padding: '14px 18px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '0.82rem', fontWeight: 700, color: '#475569', marginRight: '4px' }}>
              Test Profiles:
            </span>
            <HoverTip
              text="Loads an extreme at-risk customer (6 complaints, 28% bill hike, 4d to renewal, escalated ticket) and runs prediction."
              impact="Expect ≥70% Critical Risk"
              align="left"
            >
              <button
                className="btn btn-outline btn-sm"
                onClick={() => {
                  setLoadedCustomerMeta(null)
                  setForm(PRESETS.critical)
                  handlePredict(PRESETS.critical)
                }}
              >
                <span className="dot" style={{ background: '#dc2626' }} /> Critical Risk
              </button>
            </HoverTip>

            <HoverTip
              text="Loads a high-risk customer (Month-to-Month, 3 complaints, pending ticket, competitor offer) and scores risk."
              impact="Expect 50–70%+ High Risk"
            >
              <button
                className="btn btn-outline btn-sm"
                onClick={() => {
                  setLoadedCustomerMeta(null)
                  setForm(PRESETS.high)
                  handlePredict(PRESETS.high)
                }}
              >
                <span className="dot" style={{ background: '#ea580c' }} /> High Risk
              </button>
            </HoverTip>

            <HoverTip
              text="Loads a borderline One-Year contract customer with minor usage drop and 2 resolved complaints."
              impact="Tests Medium-tier retention offers"
            >
              <button
                className="btn btn-outline btn-sm"
                onClick={() => {
                  setLoadedCustomerMeta(null)
                  setForm(PRESETS.medium)
                  handlePredict(PRESETS.medium)
                }}
              >
                <span className="dot" style={{ background: '#d97706' }} /> Medium Risk
              </button>
            </HoverTip>

            <HoverTip
              text="Loads a loyal Two-Year Auto-Pay customer (48m tenure, 4 products, CSAT 9.2, 0 complaints)."
              impact="Expect <30% Low Risk"
            >
              <button
                className="btn btn-outline btn-sm"
                onClick={() => {
                  setLoadedCustomerMeta(null)
                  setForm(PRESETS.low)
                  handlePredict(PRESETS.low)
                }}
              >
                <span className="dot" style={{ background: '#16a34a' }} /> Loyal Customer
              </button>
            </HoverTip>
          </div>

          <HoverTip
            text="Randomly pulls a real customer row from customer_churn_raw.csv (50,000 records), fills all fields, and compares model output to actual churn."
            impact="Validates model on real dataset rows"
            align="right"
          >
            <button
              className="btn btn-outline btn-sm"
              onClick={loadSampleFromDataset}
              disabled={sampleLoading}
            >
              <RefreshCw size={14} className={sampleLoading ? 'spin' : ''} />
              {sampleLoading ? 'Loading...' : 'Pick Real Customer from Dataset'}
            </button>
          </HoverTip>
        </div>

        {loadedCustomerMeta && (
          <div style={{ marginTop: '10px', fontSize: '0.8rem', color: '#334155', background: '#f8fafc', padding: '8px 12px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
            Loaded Dataset Customer: <strong className="mono">{loadedCustomerMeta.customer_id}</strong> • Industry: <strong>{loadedCustomerMeta.industry}</strong> • Segment: <strong>{loadedCustomerMeta.segment}</strong> • Ground Truth Label:{' '}
            <span className={`badge ${loadedCustomerMeta.actual_churn ? 'badge-critical' : 'badge-low'}`}>
              {loadedCustomerMeta.actual_churn ? 'CHURNED (1)' : 'RETAINED (0)'}
            </span>
          </div>
        )}
      </div>

      {/* Input Form: Quick Predict (15 inputs) OR Full Predict (3-column 35+ inputs) */}
      {predictMode === 'lite' ? (
        <div className="grid-2">
          {/* Quick Card 1: Contract, Billing & Renewal */}
          <div className="card">
            <div className="card-header">
              <div className="card-title">
                <CreditCard size={18} color="#2563eb" /> Contract, Billing & Renewal (7)
              </div>
              <span className="badge" style={{ background: '#eff6ff', color: '#1d4ed8' }}>
                Core Drivers
              </span>
            </div>
            <div className="field-group">
              <div className="field">
                {renderLabel('Contract Type', 'contract_type', null, 'left')}
                <select value={form.contract_type} onChange={(e) => setField('contract_type', e.target.value)}>
                  <option value="Month-to-Month">Month-to-Month</option>
                  <option value="One Year">One Year</option>
                  <option value="Two Year">Two Year</option>
                </select>
              </div>
              <div className="grid-2" style={{ gap: '12px' }}>
                <div className="field">
                  {renderLabel('Tenure (Months)', 'tenure_months', `${form.tenure_months}m`, 'left')}
                  <input
                    type="number"
                    min="1"
                    max="72"
                    value={form.tenure_months}
                    onChange={(e) => setField('tenure_months', Number(e.target.value))}
                  />
                </div>
                <div className="field">
                  {renderLabel('Monthly Charges (₹)', 'monthly_charges', `₹${form.monthly_charges}`)}
                  <input
                    type="number"
                    min="99"
                    max="5000"
                    step="10"
                    value={form.monthly_charges}
                    onChange={(e) => setField('monthly_charges', Number(e.target.value))}
                  />
                </div>
              </div>
              <div className="grid-2" style={{ gap: '12px' }}>
                <div className="field">
                  {renderLabel('3M Bill Increase (%)', 'bill_increase_3m', `${form.bill_increase_3m}%`, 'left')}
                  <input
                    type="number"
                    min="-30"
                    max="100"
                    step="1"
                    value={form.bill_increase_3m}
                    onChange={(e) => setField('bill_increase_3m', Number(e.target.value))}
                  />
                </div>
                <div className="field">
                  {renderLabel('Days to Renewal', 'days_to_renewal', `${form.days_to_renewal}d`)}
                  <input
                    type="number"
                    min="0"
                    max="365"
                    value={form.days_to_renewal}
                    onChange={(e) => setField('days_to_renewal', Number(e.target.value))}
                  />
                </div>
              </div>
              <div className="grid-2" style={{ gap: '12px' }}>
                <div className="field">
                  {renderLabel('Discount Expiry (Days)', 'discount_expiry_days', form.discount_expiry_days >= 999 ? 'None' : `${form.discount_expiry_days}d`, 'left')}
                  <input
                    type="number"
                    min="1"
                    max="999"
                    value={form.discount_expiry_days}
                    onChange={(e) => setField('discount_expiry_days', Number(e.target.value))}
                  />
                </div>
                <div className="field">
                  {renderLabel('Payment Delays', 'payment_delays', `${form.payment_delays}`)}
                  <input
                    type="number"
                    min="0"
                    max="12"
                    value={form.payment_delays}
                    onChange={(e) => setField('payment_delays', Number(e.target.value))}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Quick Card 2: Complaints, Engagement & Exit Signals */}
          <div className="card">
            <div className="card-header">
              <div className="card-title">
                <AlertTriangle size={18} color="#d97706" /> Complaints, Engagement & Risk (8)
              </div>
              <span className="badge" style={{ background: '#fef3c7', color: '#92400e' }}>
                High Signal
              </span>
            </div>
            <div className="field-group">
              <div className="grid-2" style={{ gap: '12px' }}>
                <div className="field">
                  {renderLabel('Complaint Count', 'num_complaints', `${form.num_complaints}`, 'left')}
                  <input
                    type="number"
                    min="0"
                    max="20"
                    value={form.num_complaints}
                    onChange={(e) => setField('num_complaints', Number(e.target.value))}
                  />
                </div>
                <div className="field">
                  {renderLabel('Complaint Status', 'complaint_resolution')}
                  <select value={form.complaint_resolution} onChange={(e) => setField('complaint_resolution', e.target.value)}>
                    <option value="No Complaints">No Complaints</option>
                    <option value="Resolved">Resolved</option>
                    <option value="Pending">Pending</option>
                    <option value="Escalated">Escalated</option>
                  </select>
                </div>
              </div>
              <div className="grid-2" style={{ gap: '12px' }}>
                <div className="field">
                  {renderLabel('Last Complaint (Days Ago)', 'last_complaint_days', form.last_complaint_days >= 999 ? 'None' : `${form.last_complaint_days}d`, 'left')}
                  <input
                    type="number"
                    min="0"
                    max="999"
                    value={form.last_complaint_days}
                    onChange={(e) => setField('last_complaint_days', Number(e.target.value))}
                  />
                </div>
                <div className="field">
                  {renderLabel('CSAT Score (1–10)', 'csat_score', `${form.csat_score}/10`)}
                  <input
                    type="number"
                    min="1"
                    max="10"
                    step="0.5"
                    value={form.csat_score}
                    onChange={(e) => setField('csat_score', Number(e.target.value))}
                  />
                </div>
              </div>
              <div className="grid-2" style={{ gap: '12px' }}>
                <div className="field">
                  {renderLabel('Engagement Index (0–1)', 'engagement_index', `${form.engagement_index}`, 'left')}
                  <input
                    type="number"
                    min="0"
                    max="1"
                    step="0.05"
                    value={form.engagement_index}
                    onChange={(e) => setField('engagement_index', Number(e.target.value))}
                  />
                </div>
                <div className="field">
                  {renderLabel('3M Usage Trend (%)', 'usage_trend_3m', `${form.usage_trend_3m}%`)}
                  <input
                    type="number"
                    min="-100"
                    max="100"
                    step="5"
                    value={form.usage_trend_3m}
                    onChange={(e) => setField('usage_trend_3m', Number(e.target.value))}
                  />
                </div>
              </div>
              <div className="grid-2" style={{ gap: '12px' }}>
                <div className="field">
                  {renderLabel('Competitor Offer', 'competitor_offer', null, 'left')}
                  <select value={form.competitor_offer} onChange={(e) => setField('competitor_offer', Number(e.target.value))}>
                    <option value={0}>No</option>
                    <option value={1}>Yes (Active Pull)</option>
                  </select>
                </div>
                <div className="field">
                  {renderLabel('Refund Requested', 'refund_requested')}
                  <select value={form.refund_requested} onChange={(e) => setField('refund_requested', Number(e.target.value))}>
                    <option value={0}>No</option>
                    <option value={1}>Yes</option>
                  </select>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid-3">
        {/* Card 1: Account & Contract */}
        <div className="card">
          <div className="card-header">
            <div className="card-title">
              <CreditCard size={18} color="#2563eb" /> Account & Contract
            </div>
          </div>
          <div className="field-group">
            <div className="field">
              {renderLabel('Contract Type', 'contract_type', null, 'left')}
              <select className="select" value={form.contract_type} onChange={(e) => setField('contract_type', e.target.value)}>
                <option value="Month-to-Month">Month-to-Month</option>
                <option value="One Year">One Year</option>
                <option value="Two Year">Two Year</option>
              </select>
            </div>

            <div className="field">
              {renderLabel('Plan Type', 'plan_type', null, 'left')}
              <select className="select" value={form.plan_type} onChange={(e) => setField('plan_type', e.target.value)}>
                <option value="Monthly">Monthly</option>
                <option value="Semi-Annual">Semi-Annual</option>
                <option value="Annual">Annual</option>
                <option value="Prepaid">Prepaid</option>
              </select>
            </div>

            <div className="field">
              {renderLabel('Tenure (months)', 'tenure_months', `${form.tenure_months} mo`, 'left')}
              <input className="range" type="range" min="1" max="120" value={form.tenure_months} onChange={(e) => setField('tenure_months', Number(e.target.value))} />
            </div>

            <div className="field">
              {renderLabel('Payment Method', 'payment_method', null, 'left')}
              <select className="select" value={form.payment_method} onChange={(e) => setField('payment_method', e.target.value)}>
                <option value="Manual">Manual</option>
                <option value="Auto-Pay">Auto-Pay</option>
                <option value="Credit Card">Credit Card</option>
                <option value="Net Banking">Net Banking</option>
              </select>
            </div>

            <div className="field">
              {renderLabel('Monthly Charges (₹)', 'monthly_charges', `₹${form.monthly_charges}`, 'left')}
              <input className="input" type="number" min="50" max="10000" step="50" value={form.monthly_charges} onChange={(e) => setField('monthly_charges', Number(e.target.value))} />
            </div>

            <div className="grid-2" style={{ gap: '10px' }}>
              <div className="field">
                {renderLabel('Products', 'num_products', null, 'left')}
                <select className="select" value={form.num_products} onChange={(e) => setField('num_products', Number(e.target.value))}>
                  {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
              </div>
              <div className="field">
                {renderLabel('Paperless', 'paperless_billing')}
                <select className="select" value={form.paperless_billing} onChange={(e) => setField('paperless_billing', Number(e.target.value))}>
                  <option value={1}>Yes</option>
                  <option value={0}>No</option>
                </select>
              </div>
            </div>

            <div className="field">
              {renderLabel('Bill Increase Last 3M (%)', 'bill_increase_3m', `${form.bill_increase_3m}%`, 'left')}
              <input className="range" type="range" min="-10" max="40" value={form.bill_increase_3m} onChange={(e) => setField('bill_increase_3m', Number(e.target.value))} />
            </div>

            <div className="field">
              {renderLabel('Days to Renewal', 'days_to_renewal', `${form.days_to_renewal} days`, 'left')}
              <input className="range" type="range" min="1" max="365" value={form.days_to_renewal} onChange={(e) => setField('days_to_renewal', Number(e.target.value))} />
            </div>
          </div>
        </div>

        {/* Card 2: Usage & Service */}
        <div className="card">
          <div className="card-header">
            <div className="card-title">
              <PhoneCall size={18} color="#2563eb" /> Usage & Service Quality
            </div>
          </div>
          <div className="field-group">
            <div className="field">
              {renderLabel('Avg Monthly Data (GB)', 'avg_data_usage_gb', `${form.avg_data_usage_gb} GB`)}
              <input className="range" type="range" min="0" max="50" step="0.5" value={form.avg_data_usage_gb} onChange={(e) => setField('avg_data_usage_gb', Number(e.target.value))} />
            </div>

            <div className="field">
              {renderLabel('Last 30 Days Data (GB)', 'last_30d_data_gb', `${form.last_30d_data_gb} GB`)}
              <input className="range" type="range" min="0" max="50" step="0.5" value={form.last_30d_data_gb} onChange={(e) => setField('last_30d_data_gb', Number(e.target.value))} />
            </div>

            <div className="field">
              {renderLabel('Days Since Last Login', 'days_since_last_login', `${form.days_since_last_login} d`)}
              <input className="range" type="range" min="0" max="60" value={form.days_since_last_login} onChange={(e) => setField('days_since_last_login', Number(e.target.value))} />
            </div>

            <div className="field">
              {renderLabel('Usage Trend 3M (%)', 'usage_trend_3m', `${form.usage_trend_3m}%`)}
              <input className="range" type="range" min="-50" max="20" value={form.usage_trend_3m} onChange={(e) => setField('usage_trend_3m', Number(e.target.value))} />
            </div>

            <div className="grid-2" style={{ gap: '10px' }}>
              <div className="field">
                {renderLabel('Complaints', 'num_complaints')}
                <select className="select" value={form.num_complaints} onChange={(e) => setField('num_complaints', Number(e.target.value))}>
                  {Array.from({ length: 12 }, (_, i) => i).map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
              </div>
              <div className="field">
                {renderLabel('Complaint Status', 'complaint_resolution')}
                <select className="select" value={form.complaint_resolution} onChange={(e) => setField('complaint_resolution', e.target.value)}>
                  <option value="No Complaints">No Complaints</option>
                  <option value="Resolved">Resolved</option>
                  <option value="Pending">Pending</option>
                  <option value="Escalated">Escalated</option>
                </select>
              </div>
            </div>

            <div className="field">
              {renderLabel('CSAT Score (1–10)', 'csat_score', form.csat_score)}
              <input className="range" type="range" min="1" max="10" step="0.5" value={form.csat_score} onChange={(e) => setField('csat_score', Number(e.target.value))} />
            </div>

            <div className="field">
              {renderLabel('NPS Score (-100 to 100)', 'nps_score', form.nps_score)}
              <input className="range" type="range" min="-100" max="100" value={form.nps_score} onChange={(e) => setField('nps_score', Number(e.target.value))} />
            </div>

            <div className="grid-2" style={{ gap: '10px' }}>
              <div className="field">
                {renderLabel('Support Calls', 'num_support_calls')}
                <select className="select" value={form.num_support_calls} onChange={(e) => setField('num_support_calls', Number(e.target.value))}>
                  {Array.from({ length: 16 }, (_, i) => i).map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
              </div>
              <div className="field">
                {renderLabel('Resolution Days', 'avg_resolution_days', `${form.avg_resolution_days}d`)}
                <input className="range" type="range" min="0" max="30" value={form.avg_resolution_days} onChange={(e) => setField('avg_resolution_days', Number(e.target.value))} />
              </div>
            </div>
          </div>
        </div>

        {/* Card 3: Customer Profile & Billing */}
        <div className="card">
          <div className="card-header">
            <div className="card-title">
              <Activity size={18} color="#2563eb" /> Profile, Billing & Engagement
            </div>
          </div>
          <div className="field-group">
            <div className="grid-2" style={{ gap: '10px' }}>
              <div className="field">
                {renderLabel('Age', 'customer_age', form.customer_age)}
                <input className="range" type="range" min="18" max="70" value={form.customer_age} onChange={(e) => setField('customer_age', Number(e.target.value))} />
              </div>
              <div className="field">
                {renderLabel('Gender', 'gender', null, 'right')}
                <select className="select" value={form.gender} onChange={(e) => setField('gender', e.target.value)}>
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Other">Other</option>
                </select>
              </div>
            </div>

            <div className="grid-2" style={{ gap: '10px' }}>
              <div className="field">
                {renderLabel('City Tier', 'city_tier')}
                <select className="select" value={form.city_tier} onChange={(e) => setField('city_tier', e.target.value)}>
                  <option value="Metro">Metro</option>
                  <option value="Tier2">Tier2</option>
                  <option value="Tier3">Tier3</option>
                </select>
              </div>
              <div className="field">
                {renderLabel('Income Segment', 'income_segment', null, 'right')}
                <select className="select" value={form.income_segment} onChange={(e) => setField('income_segment', e.target.value)}>
                  <option value="High">High</option>
                  <option value="Mid">Mid</option>
                  <option value="Low">Low</option>
                </select>
              </div>
            </div>

            <div className="grid-2" style={{ gap: '10px' }}>
              <div className="field">
                {renderLabel('Tech Savviness', 'tech_savviness')}
                <select className="select" value={form.tech_savviness} onChange={(e) => setField('tech_savviness', e.target.value)}>
                  <option value="High">High</option>
                  <option value="Medium">Medium</option>
                  <option value="Low">Low</option>
                </select>
              </div>
              <div className="field">
                {renderLabel('Referral Source', 'referral_source', null, 'right')}
                <select className="select" value={form.referral_source} onChange={(e) => setField('referral_source', e.target.value)}>
                  <option value="Organic">Organic</option>
                  <option value="Referral">Referral</option>
                  <option value="Advertisement">Advertisement</option>
                  <option value="Promotion">Promotion</option>
                </select>
              </div>
            </div>

            <div className="grid-2" style={{ gap: '10px' }}>
              <div className="field">
                {renderLabel('Competitor Offer', 'competitor_offer')}
                <select className="select" value={form.competitor_offer} onChange={(e) => setField('competitor_offer', Number(e.target.value))}>
                  <option value={0}>No</option>
                  <option value={1}>Yes</option>
                </select>
              </div>
              <div className="field">
                {renderLabel('Payment Delays', 'payment_delays', null, 'right')}
                <select className="select" value={form.payment_delays} onChange={(e) => setField('payment_delays', Number(e.target.value))}>
                  {[0, 1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
              </div>
            </div>

            <div className="grid-2" style={{ gap: '10px' }}>
              <div className="field">
                {renderLabel('On Discount?', 'discount_used')}
                <select className="select" value={form.discount_used} onChange={(e) => setField('discount_used', Number(e.target.value))}>
                  <option value={0}>No</option>
                  <option value={1}>Yes</option>
                </select>
              </div>
              <div className="field">
                {renderLabel('Refund Requested?', 'refund_requested', null, 'right')}
                <select className="select" value={form.refund_requested} onChange={(e) => setField('refund_requested', Number(e.target.value))}>
                  <option value={0}>No</option>
                  <option value={1}>Yes</option>
                </select>
              </div>
            </div>

            {form.discount_used === 1 && (
              <div className="field">
                {renderLabel('Discount Expires In', 'discount_expiry_days', `${form.discount_expiry_days} days`, 'right')}
                <input className="range" type="range" min="1" max="180" value={form.discount_expiry_days} onChange={(e) => setField('discount_expiry_days', Number(e.target.value))} />
              </div>
            )}

            <div className="field">
              {renderLabel('Engagement Index', 'engagement_index', form.engagement_index.toFixed(2), 'right')}
              <input className="range" type="range" min="0" max="1" step="0.05" value={form.engagement_index} onChange={(e) => setField('engagement_index', Number(e.target.value))} />
            </div>

            <div className="field">
              {renderLabel('Feature Adoption Rate', 'feature_adoption_rate', form.feature_adoption_rate.toFixed(2), 'right')}
              <input className="range" type="range" min="0" max="1" step="0.05" value={form.feature_adoption_rate} onChange={(e) => setField('feature_adoption_rate', Number(e.target.value))} />
            </div>

            <HoverTip
              text="Show or hide extra call-volume and disputed-bill inputs passed to the model."
              impact="Fine-tunes prediction accuracy"
              align="right"
            >
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setShowAdvanced((s) => !s)}
                style={{ justifyContent: 'space-between', width: '100%' }}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Sliders size={14} /> Advanced Call & Billing Fields
                </span>
                {showAdvanced ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              </button>
            </HoverTip>

            {showAdvanced && (
              <div className="grid-2" style={{ gap: '10px', paddingTop: '6px' }}>
                <div className="field">
                  <div className="field-label-row"><span>Avg Monthly Calls</span></div>
                  <input className="input" type="number" min="0" max="1000" value={form.avg_monthly_calls} onChange={(e) => setField('avg_monthly_calls', Number(e.target.value))} />
                </div>
                <div className="field">
                  <div className="field-label-row"><span>Last 30D Calls</span></div>
                  <input className="input" type="number" min="0" max="1000" value={form.last_30d_calls} onChange={(e) => setField('last_30d_calls', Number(e.target.value))} />
                </div>
                <div className="field">
                  <div className="field-label-row"><span>Disputed Bills</span></div>
                  <input className="input" type="number" min="0" max="10" value={form.disputed_bills} onChange={(e) => setField('disputed_bills', Number(e.target.value))} />
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
      )}

      {/* Live Engineered Feature Preview + Predict Button */}
      <div className="card" style={{ padding: '16px 20px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '16px' }}>
          <div className="derived-strip" style={{ flex: 1 }}>
            <div className="derived-chip">
              <span style={{ color: '#64748b' }}>Total Charges:</span>
              <strong className="mono">₹{derived.totalCharges.toLocaleString()}</strong>
              <InfoTip text="Lifetime spend calculated as monthly_charges × tenure_months." impact="Used for value_score" />
            </div>
            <div className="derived-chip">
              <span style={{ color: '#64748b' }}>Revenue at Risk:</span>
              <strong className="mono">₹{derived.revAtRisk.toLocaleString()}</strong>
              <InfoTip text="Estimated annual revenue exposed for customers under 12 months tenure." impact="Prioritizes high-value retention" />
            </div>
            <div className="derived-chip">
              <span style={{ color: '#64748b' }}>Usage Decline:</span>
              <strong className="mono" style={{ color: derived.usageDecline < -0.2 ? '#dc2626' : '#0f172a' }}>
                {(derived.usageDecline * 100).toFixed(1)}%
              </strong>
              <InfoTip text="Percentage drop between avg monthly data and last 30 days data." impact="Negative drops signal silent churn" />
            </div>
            <div className="derived-chip">
              <span style={{ color: '#64748b' }}>Loyalty Score:</span>
              <strong className="mono">{derived.loyaltyScore.toFixed(2)}</strong>
              <InfoTip text="(tenure_months / 12) × num_products." impact="Higher score lowers churn risk" />
            </div>
            <div className="derived-chip">
              <span style={{ color: '#64748b' }}>Renewal Window (&lt;14d):</span>
              <strong style={{ color: derived.churnWindow ? '#dc2626' : '#16a34a' }}>
                {derived.churnWindow ? 'Active Flag' : 'Safe'}
              </strong>
              <InfoTip text="Triggers when days_to_renewal is under 14 days." impact="Active Flag raises urgency" />
            </div>
          </div>

          <HoverTip
            text={
              predictMode === 'lite'
                ? 'Runs the lightweight XGBoost-Lite model on 15 inputs (20 features total), computes SHAP explanations, and generates a tailored retention script.'
                : 'Runs the local XGBoost model on all 55 encoded features, computes SHAP explanations, and generates a tailored retention script.'
            }
            impact="Instant score + action playbook"
            align="right"
          >
            <button className="btn btn-primary" style={{ padding: '12px 24px', fontSize: '0.94rem' }} onClick={() => handlePredict()} disabled={loading}>
              <Sparkles size={18} />
              {loading ? 'Analysing Risk...' : 'Predict Churn Risk'}
            </button>
          </HoverTip>
        </div>

        {error && (
          <div style={{ marginTop: '12px', padding: '10px 14px', borderRadius: '8px', background: '#fef2f2', color: '#991b1b', fontSize: '0.85rem' }}>
            <strong>Error:</strong> {error}
          </div>
        )}
      </div>

      {/* Results Section */}
      {result && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
          {/* 4 Metric Cards */}
          <div className="grid-4">
            <div className="kpi-card">
              <div className="kpi-label">Churn Probability</div>
              <div className="kpi-value mono">{(result.churn_probability * 100).toFixed(1)}%</div>
              <div className="kpi-sub">Threshold: {(result.threshold_used * 100).toFixed(0)}%</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Risk Tier</div>
              <div className="kpi-value" style={{ fontSize: '1.35rem', marginTop: '10px' }}>
                <span className={`badge badge-${result.risk_tier.toLowerCase()}`} style={{ fontSize: '0.95rem', padding: '5px 14px' }}>
                  {result.risk_tier.toUpperCase()} RISK
                </span>
              </div>
              <div className="kpi-sub">Stratified priority queue</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Model Decision</div>
              <div className="kpi-value" style={{ fontSize: '1.35rem', color: result.churn_prediction ? '#dc2626' : '#16a34a' }}>
                {result.churn_label}
              </div>
              <div className="kpi-sub">{result.churn_prediction ? 'Flagged for retention' : 'Healthy retention profile'}</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Active Model</div>
              <div className="kpi-value" style={{ fontSize: '1.35rem' }}>{result.model_info?.model_name || 'XGBoost'}</div>
              <div className="kpi-sub">Test AUC-ROC: <strong className="mono">{result.model_info?.auc}</strong></div>
            </div>
          </div>

          {/* Recommended Retention Action Banner */}
          <div className={`action-banner ${result.risk_tier.toLowerCase()}`}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              {result.churn_prediction ? <AlertTriangle size={20} /> : <UserCheck size={20} />}
              <div>
                <div style={{ fontSize: '0.74rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  Recommended Retention Playbook
                </div>
                <div style={{ fontSize: '0.96rem', fontWeight: 600 }}>{result.retention_action}</div>
              </div>
            </div>
          </div>

          {/* Gauge + SHAP Chart */}
          <div className="grid-2">
            <div className="card">
              <div className="card-header">
                <div className="card-title">Churn Probability Gauge</div>
              </div>
              <ChurnGauge probability={result.churn_probability} threshold={result.threshold_used} />
            </div>

            <div className="card">
              <div className="card-header">
                <div className="card-title">Why This Prediction? (SHAP Feature Drivers)</div>
                <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
                  Red = Increases Risk • Blue = Decreases Risk
                </span>
              </div>
              {shapChartData.length > 0 ? (
                <div style={{ width: '100%', height: 240 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={shapChartData} layout="vertical" margin={{ top: 5, right: 20, left: 20, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis type="number" tick={{ fontSize: 11 }} />
                      <YAxis type="category" dataKey="feature" width={135} tick={{ fontSize: 11 }} />
                      <Tooltip formatter={(val) => [Number(val).toFixed(4), 'SHAP Impact']} />
                      <ReferenceLine x={0} stroke="#0f172a" />
                      <Bar dataKey="value" radius={[4, 4, 4, 4]}>
                        {shapChartData.map((entry, idx) => (
                          <Cell key={idx} fill={entry.value > 0 ? '#dc2626' : '#2563eb'} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <p style={{ color: '#64748b', fontSize: '0.86rem' }}>SHAP drivers unavailable for this model.</p>
              )}
            </div>
          </div>

          {/* Personalized Retention Message */}
          <div className="card">
            <div className="card-header">
              <div className="card-title">
                <Sparkles size={18} color="#2563eb" /> Personalised Retention Message
                {retentionMsg?.mode && (
                  <span className="badge" style={{ background: '#eff6ff', color: '#1d4ed8', marginLeft: '6px' }}>
                    {retentionMsg.mode === 'openai' ? 'OpenAI GPT-3.5' : 'Local Smart Engine'}
                  </span>
                )}
              </div>
              <div style={{ display: 'flex', gap: '8px' }}>
                <HoverTip
                  text="Displays the exact customer profile attributes and top SHAP drivers used to tailor this retention message."
                  align="right"
                >
                  <button className="btn btn-outline btn-sm" onClick={() => setShowAiContext((s) => !s)}>
                    {showAiContext ? 'Hide Context' : 'See AI Context'}
                  </button>
                </HoverTip>
                {retentionMsg?.message && (
                  <HoverTip
                    text="Copies the generated customer outreach message to your clipboard for SMS, email, or call scripts."
                    align="right"
                  >
                    <button className="btn btn-outline btn-sm" onClick={copyMessage}>
                      {copied ? <Check size={14} color="#16a34a" /> : <Copy size={14} />}
                      {copied ? 'Copied!' : 'Copy Script'}
                    </button>
                  </HoverTip>
                )}
              </div>
            </div>

            {msgLoading ? (
              <p style={{ color: '#64748b', fontSize: '0.86rem' }}>Generating tailored customer outreach message...</p>
            ) : retentionMsg?.message ? (
              <div className="llm-card">
                <p style={{ fontSize: '0.96rem', fontStyle: 'italic', color: '#0f172a', lineHeight: 1.6 }}>
                  "{retentionMsg.message}"
                </p>
                {retentionMsg.warning && (
                  <p style={{ marginTop: '8px', fontSize: '0.76rem', color: '#b45309' }}>
                    Note: {retentionMsg.warning}
                  </p>
                )}
              </div>
            ) : null}

            {showAiContext && (
              <div style={{ marginTop: '12px', padding: '12px', background: '#f8fafc', borderRadius: '8px', fontSize: '0.82rem', color: '#334155', border: '1px solid #e2e8f0' }}>
                <strong>Context passed to retention generator:</strong>
                <ul style={{ marginTop: '6px', paddingLeft: '18px' }}>
                  <li>Contract: <strong>{form.contract_type}</strong> | Tenure: <strong>{form.tenure_months} months</strong> | Monthly Charges: <strong>₹{form.monthly_charges}</strong></li>
                  <li>Complaints: <strong>{form.num_complaints}</strong> ({form.complaint_resolution}) | CSAT: <strong>{form.csat_score}</strong></li>
                  <li>3M Bill Increase: <strong>{form.bill_increase_3m}%</strong> | Days to Renewal: <strong>{form.days_to_renewal}</strong></li>
                  <li>Top SHAP Drivers: <strong>{shapChartData.slice(0, 3).map((d) => d.feature).join(', ') || 'N/A'}</strong></li>
                </ul>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
