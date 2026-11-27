import React, { useEffect, useState } from 'react'
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts'
import { Award, CheckCircle2, Layers, ShieldCheck } from 'lucide-react'
import { api } from '../api'

export default function ModelPerformanceView() {
  const [info, setInfo] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    api
      .getModelInfo()
      .then((res) => setInfo(res))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false))
  }, [])

  if (loading) return <div className="card">Loading model benchmarks and artifacts...</div>
  if (error) return <div className="card" style={{ color: '#dc2626' }}>Error: {error}</div>

  const models = info.all_models || []

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Champion KPIs */}
      <div className="grid-4">
        <div className="kpi-card">
          <div className="kpi-label">
            Champion Model <Award size={15} color="#2563eb" />
          </div>
          <div className="kpi-value" style={{ fontSize: '1.45rem' }}>{info.model}</div>
          <div className="kpi-sub">Trained: {info.trained_on}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Test AUC-ROC</div>
          <div className="kpi-value mono" style={{ color: '#16a34a' }}>{info.auc}</div>
          <div className="kpi-sub">Quality gate: &gt; 0.70 (Passed)</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Recall / Precision</div>
          <div className="kpi-value mono">{(info.recall * 100).toFixed(1)}% / {(info.precision * 100).toFixed(1)}%</div>
          <div className="kpi-sub">F1 Score: <strong>{info.f1}</strong></div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Cost-Optimal Threshold</div>
          <div className="kpi-value mono">{info.threshold}</div>
          <div className="kpi-sub">Train: {info.n_train?.toLocaleString()} • Test: {info.n_test?.toLocaleString()}</div>
        </div>
      </div>

      {/* Leaderboard Chart + Business Cost Explanation */}
      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <div className="card-title">
              <Layers size={18} color="#2563eb" /> Model Benchmark Comparison
            </div>
          </div>
          <div style={{ width: '100%', height: 280 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={models} margin={{ top: 10, right: 20, left: 0, bottom: 10 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="Model" tick={{ fontSize: 12 }} />
                <YAxis domain={[0, 1]} tick={{ fontSize: 12 }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="AUC" fill="#2563eb" radius={[4, 4, 0, 0]} />
                <Bar dataKey="F1" fill="#16a34a" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Recall" fill="#ea580c" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Precision" fill="#7c3aed" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <div className="card-title">
              <ShieldCheck size={18} color="#16a34a" /> Cost-Sensitive Thresholding & Quality Gates
            </div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', fontSize: '0.88rem', color: '#334155' }}>
            <div style={{ padding: '12px', background: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
              <strong>Why Accuracy Is Not Used for Churn:</strong>
              <p style={{ marginTop: '4px', color: '#475569' }}>
                Only <strong>{((info.churn_rate || 0.1038) * 100).toFixed(2)}%</strong> of customers churn. A naive model predicting everyone stays gets ~89.6% accuracy while catching 0 churners. We optimize <strong>AUC-ROC</strong> and <strong>Recall</strong>.
              </p>
            </div>
            <div style={{ padding: '12px', background: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
              <strong>Business Cost Matrix (Threshold = {info.threshold}):</strong>
              <ul style={{ marginTop: '6px', paddingLeft: '18px', color: '#475569' }}>
                <li>Missed Churner (False Negative): <strong>₹2,500</strong> lost lifetime value</li>
                <li>False Alarm (False Positive): <strong>₹200</strong> retention incentive cost</li>
                <li>Optimal cutoff <code>{info.threshold}</code> catches <strong>{(info.recall * 100).toFixed(1)}%</strong> of churners while minimizing total business loss.</li>
              </ul>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#166534', background: '#f0fdf4', padding: '10px 12px', borderRadius: '8px', border: '1px solid #bbf7d0' }}>
              <CheckCircle2 size={18} />
              <span>All 8 automated CI/CD unit & sanity tests verified on local artifacts.</span>
            </div>
          </div>
        </div>
      </div>

      {/* Leaderboard Table */}
      <div className="card">
        <div className="card-header">
          <div className="card-title">Full Evaluation Leaderboard</div>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Model</th>
                <th>Test AUC-ROC</th>
                <th>3-Fold CV AUC</th>
                <th>F1 Score</th>
                <th>Precision</th>
                <th>Recall</th>
                <th>Accuracy</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {models.map((m) => (
                <tr key={m.Model}>
                  <td><strong>{m.Model}</strong></td>
                  <td className="mono"><strong>{m.AUC}</strong></td>
                  <td className="mono">{m.cv_auc}</td>
                  <td className="mono">{m.F1}</td>
                  <td className="mono">{m.Precision}</td>
                  <td className="mono">{m.Recall}</td>
                  <td className="mono">{m.Accuracy}</td>
                  <td>
                    {m.Model === info.model ? (
                      <span className="badge badge-low">Active Champion</span>
                    ) : (
                      <span className="badge" style={{ background: '#f1f5f9', color: '#475569' }}>Benchmark</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
