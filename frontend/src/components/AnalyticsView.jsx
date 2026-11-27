import React, { useEffect, useState } from 'react'
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from 'recharts'
import { Users, TrendingDown, IndianRupee, AlertCircle } from 'lucide-react'
import { api } from '../api'

export default function AnalyticsView() {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    api
      .getAnalytics()
      .then((res) => setData(res))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false))
  }, [])

  if (loading) {
    return <div className="card">Computing EDA analytics across 50,000 customer records...</div>
  }

  if (error) {
    return <div className="card" style={{ color: '#dc2626' }}>Failed to load analytics: {error}</div>
  }

  const s = data.summary

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* KPI Summary */}
      <div className="grid-4">
        <div className="kpi-card">
          <div className="kpi-label">
            Total Customers <Users size={15} color="#2563eb" />
          </div>
          <div className="kpi-value mono">{s.total_customers.toLocaleString()}</div>
          <div className="kpi-sub">{s.total_features} raw CRM & usage attributes</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">
            Overall Churn Rate <TrendingDown size={15} color="#dc2626" />
          </div>
          <div className="kpi-value mono" style={{ color: '#dc2626' }}>{s.churn_rate_pct}%</div>
          <div className="kpi-sub">
            {s.churned_customers.toLocaleString()} churned • {s.retained_customers.toLocaleString()} retained
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">
            Avg Monthly Charge <IndianRupee size={15} color="#16a34a" />
          </div>
          <div className="kpi-value mono">₹{s.avg_monthly_charges.toLocaleString()}</div>
          <div className="kpi-sub">ARPU across all plans</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">
            Monthly Revenue Lost <AlertCircle size={15} color="#ea580c" />
          </div>
          <div className="kpi-value mono" style={{ color: '#ea580c' }}>
            ₹{(s.monthly_revenue_at_risk / 100000).toFixed(2)}L
          </div>
          <div className="kpi-sub">₹{s.monthly_revenue_at_risk.toLocaleString()} / month from churned users</div>
        </div>
      </div>

      {/* Charts Row 1 */}
      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <div className="card-title">Churn Rate (%) by Contract Type</div>
            <span className="badge badge-critical">Key Hypothesis Driver</span>
          </div>
          <div style={{ width: '100%', height: 270 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.by_contract} margin={{ top: 10, right: 20, left: 0, bottom: 10 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                <YAxis unit="%" tick={{ fontSize: 12 }} />
                <Tooltip formatter={(v) => [`${v}%`, 'Churn Rate']} />
                <Bar dataKey="churn_rate_pct" radius={[6, 6, 0, 0]}>
                  {data.by_contract.map((item, idx) => (
                    <Cell
                      key={idx}
                      fill={item.churn_rate_pct > 15 ? '#dc2626' : item.churn_rate_pct > 7 ? '#ea580c' : '#16a34a'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <div className="card-title">Tenure Survival Curve (Churn % by Tenure Bucket)</div>
          </div>
          <div style={{ width: '100%', height: 270 }}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data.tenure_curve} margin={{ top: 10, right: 20, left: 0, bottom: 10 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="bucket" tick={{ fontSize: 12 }} />
                <YAxis unit="%" tick={{ fontSize: 12 }} />
                <Tooltip formatter={(v) => [`${v}%`, 'Churn Rate']} />
                <Line type="monotone" dataKey="churn_rate_pct" stroke="#2563eb" strokeWidth={3} dot={{ r: 5 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Charts Row 2 */}
      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <div className="card-title">Churn Rate (%) by Customer Segment</div>
          </div>
          <div style={{ width: '100%', height: 270 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.by_segment} layout="vertical" margin={{ top: 5, right: 20, left: 30, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis type="number" unit="%" tick={{ fontSize: 11 }} />
                <YAxis type="category" dataKey="name" width={120} tick={{ fontSize: 11 }} />
                <Tooltip formatter={(v) => [`${v}%`, 'Churn Rate']} />
                <Bar dataKey="churn_rate_pct" fill="#ea580c" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <div className="card-title">Churn Rate (%) by Complaint Resolution</div>
          </div>
          <div style={{ width: '100%', height: 270 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.by_complaint_resolution} margin={{ top: 10, right: 20, left: 0, bottom: 10 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                <YAxis unit="%" tick={{ fontSize: 12 }} />
                <Tooltip formatter={(v) => [`${v}%`, 'Churn Rate']} />
                <Bar dataKey="churn_rate_pct" fill="#7c3aed" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Charts Row 3: Industry & Payment Method */}
      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <div className="card-title">Churn Rate (%) by Industry Vertical</div>
          </div>
          <div style={{ width: '100%', height: 250 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.by_industry} margin={{ top: 10, right: 20, left: 0, bottom: 10 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                <YAxis unit="%" tick={{ fontSize: 12 }} />
                <Tooltip formatter={(v) => [`${v}%`, 'Churn Rate']} />
                <Bar dataKey="churn_rate_pct" fill="#0284c7" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <div className="card-title">Churn Rate (%) by Payment Method</div>
          </div>
          <div style={{ width: '100%', height: 250 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.by_payment_method} margin={{ top: 10, right: 20, left: 0, bottom: 10 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                <YAxis unit="%" tick={{ fontSize: 12 }} />
                <Tooltip formatter={(v) => [`${v}%`, 'Churn Rate']} />
                <Bar dataKey="churn_rate_pct" fill="#0d9488" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Churned vs Retained Feature Means Comparison Table */}
      <div className="card">
        <div className="card-header">
          <div className="card-title">Mean Feature Comparison: Retained vs. Churned Customers</div>
          <span style={{ fontSize: '0.78rem', color: '#64748b' }}>From Notebook 4 Statistical EDA</span>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Feature</th>
                <th>Retained Mean (Churn = 0)</th>
                <th>Churned Mean (Churn = 1)</th>
                <th>Observed Direction</th>
              </tr>
            </thead>
            <tbody>
              {data.means_comparison.map((row) => {
                const diff = row.churned_mean - row.retained_mean
                return (
                  <tr key={row.feature}>
                    <td><strong>{row.label}</strong></td>
                    <td className="mono">{row.retained_mean}</td>
                    <td className="mono" style={{ fontWeight: 700, color: '#dc2626' }}>{row.churned_mean}</td>
                    <td className="mono" style={{ color: diff >= 0 ? '#ea580c' : '#2563eb' }}>
                      {diff >= 0 ? `+${diff.toFixed(3)} higher for churners` : `${diff.toFixed(3)} lower for churners`}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
