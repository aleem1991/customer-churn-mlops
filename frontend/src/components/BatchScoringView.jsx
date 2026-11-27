import React, { useMemo, useState } from 'react'
import { UploadCloud, Play, Download, Search, FileSpreadsheet, Info, ChevronDown, ChevronUp } from 'lucide-react'
import { api } from '../api'
import { HoverTip } from './InfoTip'

const TEMPLATE_HEADERS = [
  'customer_id',
  'contract_type',
  'plan_type',
  'tenure_months',
  'payment_method',
  'monthly_charges',
  'num_products',
  'paperless_billing',
  'bill_increase_3m',
  'days_to_renewal',
  'avg_data_usage_gb',
  'last_30d_data_gb',
  'days_since_last_login',
  'usage_trend_3m',
  'num_complaints',
  'complaint_resolution',
  'csat_score',
  'nps_score',
  'num_support_calls',
  'avg_resolution_days',
  'customer_age',
  'gender',
  'city_tier',
  'income_segment',
  'tech_savviness',
  'referral_source',
  'competitor_offer',
  'payment_delays',
  'discount_used',
  'discount_expiry_days',
  'refund_requested',
  'engagement_index',
  'feature_adoption_rate',
]

const TEMPLATE_ROWS = [
  ['CUST-DEMO-001', 'Month-to-Month', 'Monthly', 2, 'Manual', 1199, 1, 1, 0.28, 4, 22.0, 4.5, 29, -0.42, 6, 'Escalated', 2.0, -65, 9, 14, 32, 'Male', 'Metro', 'Mid', 'Medium', 'Promotion', 1, 3, 1, 5, 1, 0.18, 0.12],
  ['CUST-DEMO-002', 'One Year', 'Semi-Annual', 14, 'Credit Card', 649, 2, 1, 0.08, 25, 14.0, 10.5, 9, -0.12, 2, 'Resolved', 6.0, 10, 3, 4, 38, 'Female', 'Tier2', 'Mid', 'High', 'Organic', 0, 1, 0, 999, 0, 0.52, 0.45],
  ['CUST-DEMO-003', 'Two Year', 'Annual', 48, 'Auto-Pay', 899, 4, 1, 0.0, 240, 25.0, 26.5, 1, 0.08, 0, 'No Complaints', 9.2, 80, 0, 1, 44, 'Male', 'Metro', 'High', 'High', 'Referral', 0, 0, 0, 999, 0, 0.90, 0.85],
]

const SCHEMA_ROWS = [
  { col: 'customer_id', req: 'Recommended', values: 'Any ID string (e.g., CUST001)', desc: 'Auto-generated as ROW-1, ROW-2 if omitted.' },
  { col: 'contract_type', req: 'Core', values: 'Month-to-Month | One Year | Two Year', desc: 'Contract lock-in duration.' },
  { col: 'plan_type', req: 'Core', values: 'Monthly | Semi-Annual | Annual | Prepaid', desc: 'Billing plan cycle.' },
  { col: 'tenure_months', req: 'Core', values: 'Integer (1 – 120)', desc: 'Months active with service.' },
  { col: 'monthly_charges', req: 'Core', values: 'Number in ₹ (e.g., 599)', desc: 'Recurring monthly bill amount.' },
  { col: 'payment_method', req: 'Core', values: 'Manual | Auto-Pay | Credit Card | Net Banking', desc: 'Bill payment mode.' },
  { col: 'bill_increase_3m', req: 'Core', values: 'Decimal (-0.10 to 0.40, e.g., 0.18 = +18%)', desc: '3-month billing change ratio.' },
  { col: 'days_to_renewal', req: 'Core', values: 'Integer (1 – 729)', desc: 'Days until next renewal (<14 sets churn window flag).' },
  { col: 'num_complaints', req: 'Core', values: 'Integer (0 – 11)', desc: 'Count of filed complaints.' },
  { col: 'complaint_resolution', req: 'Core', values: 'No Complaints | Resolved | Pending | Escalated', desc: 'Latest support ticket status.' },
  { col: 'csat_score', req: 'Core', values: 'Decimal (1.0 – 10.0)', desc: 'Customer satisfaction rating.' },
  { col: 'avg_data_usage_gb / last_30d_data_gb', req: 'Optional', values: 'Number (0 – 50)', desc: 'Used to compute usage_decline_score automatically.' },
  { col: 'days_since_last_login / engagement_index', req: 'Optional', values: 'Days (0–60) / Index (0.0–1.0)', desc: 'Activity & feature_adoption_rate (0.0–1.0).' },
  { col: 'payment_delays / competitor_offer / discount_used', req: 'Optional', values: 'Delays (0–5) / Binary (0 or 1)', desc: 'Defaults to 0 if omitted; discount_expiry_days (1–999).' },
  { col: 'city_tier / income_segment / tech_savviness / gender', req: 'Optional', values: 'Metro/Tier2/Tier3 • High/Mid/Low • Male/Female/Other', desc: 'Demographic profile columns.' },
]

export default function BatchScoringView() {
  const [file, setFile] = useState(null)
  const [limit, setLimit] = useState(100)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [batchData, setBatchData] = useState(null)
  const [tierFilter, setTierFilter] = useState('ALL')
  const [search, setSearch] = useState('')
  const [showSchema, setShowSchema] = useState(false)

  const runBatch = async (useUploadedFile) => {
    setLoading(true)
    setError(null)
    try {
      const res = await api.predictCsv(useUploadedFile ? file : null, limit)
      setBatchData(res)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const downloadTemplate = () => {
    const lines = [
      TEMPLATE_HEADERS.join(','),
      ...TEMPLATE_ROWS.map((row) => row.join(',')),
    ]
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'churn_batch_template.csv'
    a.click()
    URL.revokeObjectURL(url)
  }

  const filteredRows = useMemo(() => {
    if (!batchData?.results) return []
    return batchData.results.filter((r) => {
      const matchesTier = tierFilter === 'ALL' || r.risk_tier === tierFilter
      const q = search.trim().toLowerCase()
      const matchesSearch =
        !q ||
        String(r.customer_id).toLowerCase().includes(q) ||
        String(r.contract_type).toLowerCase().includes(q) ||
        String(r.top_driver).toLowerCase().includes(q)
      return matchesTier && matchesSearch
    })
  }, [batchData, tierFilter, search])

  const exportCsv = () => {
    if (!filteredRows.length) return
    const headers = Object.keys(filteredRows[0])
    const csvLines = [
      headers.join(','),
      ...filteredRows.map((row) =>
        headers.map((h) => `"${String(row[h] ?? '').replace(/"/g, '""')}"`).join(',')
      ),
    ]
    const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'churn_batch_predictions.csv'
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <div className="card">
        <div className="card-header" style={{ flexWrap: 'wrap' }}>
          <div className="card-title">
            <FileSpreadsheet size={18} color="#2563eb" /> Batch Customer Scoring & Retention Call Queue
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <HoverTip text="Downloads a ready-to-use CSV template with 3 sample customer rows showing exact column names and value formats." align="right">
              <button className="btn btn-outline btn-sm" onClick={downloadTemplate}>
                <Download size={14} /> Download Sample CSV Template
              </button>
            </HoverTip>
            <HoverTip text="View all expected CSV column names, allowed categorical values, and numeric ranges." align="right">
              <button className="btn btn-outline btn-sm" onClick={() => setShowSchema((s) => !s)}>
                <Info size={14} /> CSV Column Guide
                {showSchema ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              </button>
            </HoverTip>
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '14px' }}>
          <HoverTip text="Select a local .csv file containing customer attributes to score in bulk." align="left">
            <label className="btn btn-outline" style={{ cursor: 'pointer' }}>
              <UploadCloud size={16} />
              {file ? file.name : 'Choose Customer CSV File'}
              <input
                type="file"
                accept=".csv"
                style={{ display: 'none' }}
                onChange={(e) => setFile(e.target.files?.[0] || null)}
              />
            </label>
          </HoverTip>

          <HoverTip text="Limits how many rows from the CSV are scored in this batch run (up to 500)." align="center">
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ fontSize: '0.82rem', color: '#475569', fontWeight: 600 }}>Rows to score:</span>
              <select className="select" style={{ width: '100px' }} value={limit} onChange={(e) => setLimit(Number(e.target.value))}>
                <option value={25}>25</option>
                <option value={50}>50</option>
                <option value={100}>100</option>
                <option value={250}>250</option>
                <option value={500}>500</option>
              </select>
            </div>
          </HoverTip>

          {file && (
            <HoverTip text="Runs the XGBoost model and SHAP driver extractor on every row of your uploaded CSV.">
              <button className="btn btn-primary" disabled={loading} onClick={() => runBatch(true)}>
                <Play size={15} /> {loading ? 'Scoring CSV...' : 'Score Uploaded CSV'}
              </button>
            </HoverTip>
          )}

          <HoverTip text="Scores sample rows from data/current/new_policies.csv to simulate a daily retention call queue." align="right">
            <button className="btn btn-primary" disabled={loading} onClick={() => runBatch(false)}>
              <Play size={15} /> {loading ? 'Scoring...' : 'Score Sample Batch (new_policies.csv)'}
            </button>
          </HoverTip>
        </div>

        <p style={{ marginTop: '12px', fontSize: '0.8rem', color: '#64748b' }}>
          Tip: You don’t need all 55 columns—any missing optional features are automatically defaulted during preprocessing, and derived features (<code>revenue_at_risk</code>, <code>usage_decline_score</code>, <code>loyalty_score</code>, etc.) are computed automatically.
        </p>

        {showSchema && (
          <div style={{ marginTop: '14px' }}>
            <div className="table-wrap" style={{ maxHeight: '340px', overflowY: 'auto' }}>
              <table>
                <thead>
                  <tr>
                    <th>CSV Column</th>
                    <th>Requirement</th>
                    <th>Valid Values / Format</th>
                    <th>Notes</th>
                  </tr>
                </thead>
                <tbody>
                  {SCHEMA_ROWS.map((row) => (
                    <tr key={row.col}>
                      <td className="mono" style={{ fontSize: '0.78rem', fontWeight: 700 }}>{row.col}</td>
                      <td>
                        <span className={`badge ${row.req === 'Core' ? 'badge-high' : 'badge-low'}`} style={{ fontSize: '0.7rem' }}>
                          {row.req}
                        </span>
                      </td>
                      <td className="mono" style={{ fontSize: '0.76rem', color: '#1d4ed8' }}>{row.values}</td>
                      <td style={{ fontSize: '0.79rem', color: '#475569' }}>{row.desc}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {error && (
          <div style={{ marginTop: '12px', padding: '10px 14px', borderRadius: '8px', background: '#fef2f2', color: '#991b1b', fontSize: '0.85rem' }}>
            {error}
          </div>
        )}
      </div>

      {batchData && (
        <>
          <div className="grid-4">
            <div className="kpi-card">
              <div className="kpi-label">Scored Customers</div>
              <div className="kpi-value mono">{batchData.scored_count}</div>
              <div className="kpi-sub">Source: {batchData.source_file} ({batchData.total_rows_in_file.toLocaleString()} total)</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Critical Risk (≥70%)</div>
              <div className="kpi-value mono" style={{ color: '#dc2626' }}>{batchData.tier_counts.Critical || 0}</div>
              <div className="kpi-sub">Immediate manager callback</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">High Risk (50–70%)</div>
              <div className="kpi-value mono" style={{ color: '#ea580c' }}>{batchData.tier_counts.High || 0}</div>
              <div className="kpi-sub">Discount & plan outreach</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Avg Churn Risk</div>
              <div className="kpi-value mono">{(batchData.avg_churn_probability * 100).toFixed(1)}%</div>
              <div className="kpi-sub">
                Med: {batchData.tier_counts.Medium || 0} • Low: {batchData.tier_counts.Low || 0}
              </div>
            </div>
          </div>

          <div className="card">
            <div className="card-header" style={{ flexWrap: 'wrap' }}>
              <div className="card-title">Prioritised Retention Call Queue</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
                <div style={{ position: 'relative' }}>
                  <Search size={14} style={{ position: 'absolute', left: '10px', top: '10px', color: '#64748b' }} />
                  <input
                    className="input"
                    style={{ paddingLeft: '30px', width: '210px' }}
                    placeholder="Search ID, contract, driver..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </div>
                <select className="select" style={{ width: '140px' }} value={tierFilter} onChange={(e) => setTierFilter(e.target.value)}>
                  <option value="ALL">All Risk Tiers</option>
                  <option value="Critical">Critical</option>
                  <option value="High">High</option>
                  <option value="Medium">Medium</option>
                  <option value="Low">Low</option>
                </select>
                <HoverTip text="Downloads the filtered retention queue as a CSV file for CRM or call-center teams." align="right">
                  <button className="btn btn-outline btn-sm" onClick={exportCsv}>
                    <Download size={14} /> Export CSV
                  </button>
                </HoverTip>
              </div>
            </div>

            <div className="table-wrap" style={{ maxHeight: '480px', overflowY: 'auto' }}>
              <table>
                <thead>
                  <tr>
                    <th>Customer ID</th>
                    <th>Contract</th>
                    <th>Tenure</th>
                    <th>Charges</th>
                    <th>Complaints</th>
                    <th>CSAT</th>
                    <th>Probability</th>
                    <th>Risk Tier</th>
                    <th>Top SHAP Driver</th>
                    <th>Recommended Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredRows.map((r) => (
                    <tr key={r.customer_id}>
                      <td className="mono"><strong>{r.customer_id}</strong></td>
                      <td>{r.contract_type}</td>
                      <td className="mono">{r.tenure_months}m</td>
                      <td className="mono">₹{r.monthly_charges}</td>
                      <td className="mono">{r.num_complaints}</td>
                      <td className="mono">{r.csat_score}</td>
                      <td className="mono"><strong>{(r.churn_probability * 100).toFixed(1)}%</strong></td>
                      <td>
                        <span className={`badge badge-${r.risk_tier.toLowerCase()}`}>{r.risk_tier}</span>
                      </td>
                      <td className="mono" style={{ fontSize: '0.78rem' }}>{r.top_driver}</td>
                      <td style={{ fontSize: '0.78rem', maxWidth: '280px' }}>{r.retention_action}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
