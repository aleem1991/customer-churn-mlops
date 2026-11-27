import React, { useEffect, useMemo, useState } from 'react'
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
  ResponsiveContainer,
} from 'recharts'
import { Activity, AlertTriangle, CheckCircle2, RefreshCw, Download } from 'lucide-react'
import { api } from '../api'
import { HoverTip } from './InfoTip'

export default function DriftMonitorView() {
  const [drift, setDrift] = useState(null)
  const [loading, setLoading] = useState(true)
  const [running, setRunning] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    api
      .getDriftStatus()
      .then((res) => setDrift(res))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false))
  }, [])

  const triggerScan = async () => {
    setRunning(true)
    setError(null)
    try {
      const res = await api.runDriftNow()
      setDrift(res)
    } catch (err) {
      setError(err.message)
    } finally {
      setRunning(false)
    }
  }

  const featureRows = useMemo(() => {
    if (!drift?.feature_results) return []
    return Object.entries(drift.feature_results).map(([feat, stats]) => ({
      feature: feat,
      p_value: stats.p_value,
      stat: stats.ks_stat ?? stats.stat ?? 0,
      type: stats.type || 'numerical',
      drifted: stats.drifted,
    }))
  }, [drift])

  if (loading) return <div className="card">Running KS & Chi-Square data drift audit...</div>
  if (error) return <div className="card" style={{ color: '#dc2626' }}>Drift error: {error}</div>

  const totalFeatures = featureRows.length
  const driftedCount = drift.drifted_features?.length || 0

  const downloadHtmlReport = () => {
    if (!drift) return
    const rowsHtml = featureRows
      .map(
        (r) =>
          `<tr><td><b>${r.feature}</b></td><td>${r.type}</td><td>${r.p_value}</td><td>${r.stat}</td><td style="color:${r.drifted ? '#dc2626' : '#16a34a'};font-weight:bold">${r.drifted ? 'DRIFTED' : 'STABLE'}</td></tr>`
      )
      .join('')
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>ChurnGuard AI — Data Drift Report</title><style>body{font-family:Arial,sans-serif;margin:30px;background:#f8fafc;color:#0f172a}table{width:100%;border-collapse:collapse;background:#fff;margin-top:16px}th{background:#1e3a8a;color:#fff;padding:10px;text-align:left}td{padding:10px;border-bottom:1px solid #e2e8f0}.card{background:#fff;padding:20px;border-radius:10px;border-left:6px solid ${drift.dataset_drift ? '#dc2626' : '#16a34a'}}</style></head><body><div class="card"><h1>ChurnGuard AI — Data Drift Audit</h1><p><b>Status:</b> ${drift.dataset_drift ? 'DRIFT DETECTED (>30%)' : 'STABLE'} | <b>Drift Ratio:</b> ${(drift.drift_ratio * 100).toFixed(2)}% | <b>Drifted:</b> ${driftedCount}/${totalFeatures}</p><p><b>Reference:</b> ${drift.reference_rows?.toLocaleString()} rows | <b>Current:</b> ${drift.current_rows?.toLocaleString()} rows</p></div><table><tr><th>Feature</th><th>Type</th><th>P-Value</th><th>Statistic</th><th>Status</th></tr>${rowsHtml}</table></body></html>`
    const blob = new Blob([html], { type: 'text/html;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'churn_drift_audit_report.html'
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Status Banner */}
      <div className={`action-banner ${drift.dataset_drift ? 'critical' : 'low'}`} style={{ flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          {drift.dataset_drift ? <AlertTriangle size={22} /> : <CheckCircle2 size={22} />}
          <div>
            <div style={{ fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase' }}>
              Production Drift Audit (training_reference.csv vs new_policies.csv)
            </div>
            <div style={{ fontSize: '1rem', fontWeight: 700 }}>
              {drift.dataset_drift
                ? `DATASET DRIFT DETECTED (${(drift.drift_ratio * 100).toFixed(2)}% > 30% threshold) — Retraining Recommended`
                : 'No Significant Dataset Drift — Production Model Stable'}
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <HoverTip
            text="Downloads the complete KS-Test & Chi-Square drift report as a standalone HTML file to your computer."
            align="right"
          >
            <button className="btn btn-outline btn-sm" onClick={downloadHtmlReport}>
              <Download size={14} /> Download HTML Report
            </button>
          </HoverTip>
          <HoverTip
            text="Re-runs KS-Test and Chi-Square drift detection across all 14 monitored features."
            align="right"
          >
            <button className="btn btn-outline btn-sm" onClick={triggerScan} disabled={running}>
              <RefreshCw size={14} className={running ? 'spin' : ''} />
              {running ? 'Scanning...' : 'Re-run Drift Scan'}
            </button>
          </HoverTip>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid-4">
        <div className="kpi-card">
          <div className="kpi-label">Drift Ratio</div>
          <div className="kpi-value mono" style={{ color: drift.dataset_drift ? '#dc2626' : '#16a34a' }}>
            {(drift.drift_ratio * 100).toFixed(2)}%
          </div>
          <div className="kpi-sub">Trigger threshold: 30.0%</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Drifted Features</div>
          <div className="kpi-value mono">{driftedCount} / {totalFeatures}</div>
          <div className="kpi-sub">p-value &lt; 0.01 significance</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Reference Baseline</div>
          <div className="kpi-value mono">{drift.reference_rows?.toLocaleString()}</div>
          <div className="kpi-sub">training_reference.csv</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Current Ingestion</div>
          <div className="kpi-value mono">{drift.current_rows?.toLocaleString()}</div>
          <div className="kpi-sub">new_policies.csv</div>
        </div>
      </div>

      {/* Chart */}
      <div className="card">
        <div className="card-header">
          <div className="card-title">
            <Activity size={18} color="#2563eb" /> Feature Drift Magnitude (KS Statistic)
          </div>
          <span style={{ fontSize: '0.78rem', color: '#64748b' }}>Red = Drifted (p &lt; 0.01) • Green = Stable</span>
        </div>
        <div style={{ width: '100%', height: 290 }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={featureRows.filter((r) => r.type === 'numerical')}
              margin={{ top: 10, right: 20, left: 10, bottom: 45 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="feature" angle={-25} textAnchor="end" interval={0} tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip />
              <Bar dataKey="stat" name="KS Statistic" radius={[6, 6, 0, 0]}>
                {featureRows
                  .filter((r) => r.type === 'numerical')
                  .map((r, idx) => (
                    <Cell key={idx} fill={r.drifted ? '#dc2626' : '#16a34a'} />
                  ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Feature Table */}
      <div className="card">
        <div className="card-header">
          <div className="card-title">Statistical Test Results (KS-Test & Chi-Square)</div>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Feature</th>
                <th>Statistical Test</th>
                <th>P-Value</th>
                <th>Test Statistic</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {featureRows.map((row) => (
                <tr key={row.feature}>
                  <td className="mono"><strong>{row.feature}</strong></td>
                  <td>{row.type === 'numerical' ? '2-Sample KS Test' : 'Chi-Square Test'}</td>
                  <td className="mono">{row.p_value}</td>
                  <td className="mono">{row.stat}</td>
                  <td>
                    <span className={`badge ${row.drifted ? 'badge-critical' : 'badge-low'}`}>
                      {row.drifted ? 'DRIFTED' : 'STABLE'}
                    </span>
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
