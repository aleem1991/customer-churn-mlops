import React, { useEffect, useState } from 'react'
import {
  ShieldAlert,
  Sparkles,
  BarChart3,
  FileSpreadsheet,
  Award,
  Activity,
  BookOpen,
  Settings,
  Menu,
  X,
} from 'lucide-react'
import { api } from './api'
import PredictorView from './components/PredictorView'
import AnalyticsView from './components/AnalyticsView'
import BatchScoringView from './components/BatchScoringView'
import ModelPerformanceView from './components/ModelPerformanceView'
import DriftMonitorView from './components/DriftMonitorView'
import GuideView from './components/GuideView'
import { HoverTip } from './components/InfoTip'

const NAV_ITEMS = [
  { id: 'predictor', label: 'Churn Predictor', desc: 'Single customer risk score, SHAP & retention script', icon: Sparkles },
  { id: 'analytics', label: 'Portfolio Analytics', desc: 'EDA & churn drivers across 50,000 customers', icon: BarChart3 },
  { id: 'batch', label: 'Batch Scoring', desc: 'Score customer CSVs & export retention call queue', icon: FileSpreadsheet },
  { id: 'model', label: 'Model Performance', desc: 'Champion XGBoost benchmarks & cost threshold', icon: Award },
  { id: 'drift', label: 'Data Drift Monitor', desc: 'KS-Test & Chi-Square drift audit on new data', icon: Activity },
  { id: 'guide', label: 'How It Works', desc: 'Step-by-step user guide, ML pipeline & API docs', icon: BookOpen },
]

export default function App() {
  const [activeTab, setActiveTab] = useState('predictor')
  const [health, setHealth] = useState(null)
  const [openaiKey, setOpenaiKey] = useState('')
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [mobileNavOpen, setMobileNavOpen] = useState(false)

  useEffect(() => {
    api
      .getHealth()
      .then((res) => setHealth(res))
      .catch(() => setHealth({ status: 'offline', model_loaded: false }))
  }, [])

  const currentNav = NAV_ITEMS.find((n) => n.id === activeTab) || NAV_ITEMS[0]

  const selectTab = (tabId) => {
    setActiveTab(tabId)
    setMobileNavOpen(false)
  }

  return (
    <div className="app-shell">
      {mobileNavOpen && (
        <div
          className="sidebar-backdrop"
          onClick={() => setMobileNavOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Sidebar / Mobile Drawer */}
      <aside className={`sidebar ${mobileNavOpen ? 'open' : ''}`}>
        <div className="brand" style={{ justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div className="brand-icon">
              <ShieldAlert size={22} />
            </div>
            <div>
              <div className="brand-title">ChurnGuard AI</div>
              <div className="brand-sub">Owner: Aleem • Churn MLOps</div>
            </div>
          </div>
          <button
            className="mobile-close-btn"
            onClick={() => setMobileNavOpen(false)}
            aria-label="Close navigation menu"
          >
            <X size={18} />
          </button>
        </div>

        <nav className="nav-section">
          <div className="nav-label">Workspace</div>
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon
            return (
              <button
                key={item.id}
                className={`nav-btn ${activeTab === item.id ? 'active' : ''}`}
                onClick={() => selectTab(item.id)}
              >
                <Icon size={17} />
                <span>{item.label}</span>
              </button>
            )
          })}
        </nav>

        <div className="sidebar-card">
          <div className="sidebar-box">
            <h4>Active Local Model</h4>
            {health?.model_loaded ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <div className="tier-row">
                  <span>Algorithm</span>
                  <strong className="mono">{health.model_name}</strong>
                </div>
                <div className="tier-row">
                  <span>Test AUC</span>
                  <strong className="mono" style={{ color: '#4ade80' }}>{health.model_auc}</strong>
                </div>
                <div className="tier-row">
                  <span>Threshold</span>
                  <strong className="mono">{health.threshold}</strong>
                </div>
              </div>
            ) : (
              <span style={{ color: '#fca5a5' }}>Connecting to FastAPI backend...</span>
            )}
          </div>

          <div className="sidebar-box">
            <h4>Risk Tier Legend</h4>
            <div className="tier-row">
              <span><span className="dot" style={{ background: '#dc2626' }} />Critical</span>
              <span className="mono">≥ 70%</span>
            </div>
            <div className="tier-row">
              <span><span className="dot" style={{ background: '#ea580c' }} />High</span>
              <span className="mono">50–70%</span>
            </div>
            <div className="tier-row">
              <span><span className="dot" style={{ background: '#d97706' }} />Medium</span>
              <span className="mono">30–50%</span>
            </div>
            <div className="tier-row">
              <span><span className="dot" style={{ background: '#16a34a' }} />Low</span>
              <span className="mono">&lt; 30%</span>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="main-content">
        <header className="topbar">
          <div className="topbar-left">
            <button
              className="mobile-menu-btn"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
            >
              <Menu size={20} />
            </button>
            <div className="topbar-title">
              <h1>{currentNav.label}</h1>
              <p>{currentNav.desc}</p>
            </div>
          </div>

          <div className="topbar-actions">
            <HoverTip
              text="Optional OpenAI API key for GPT-3.5 retention phrasing. Leave blank to use the built-in Local Smart Engine at zero cost."
              align="bottom-right"
            >
              <button className="btn btn-outline btn-sm" onClick={() => setSettingsOpen(true)}>
                <Settings size={15} />
                {openaiKey ? 'OpenAI Key Active' : 'LLM Settings (Optional)'}
              </button>
            </HoverTip>
            <HoverTip
              text="Connected to the ChurnGuard AI FastAPI backend serving XGBoost & SHAP explanations."
              align="bottom-right"
            >
              <div className={`status-pill ${health?.model_loaded ? '' : 'offline'}`}>
                <span
                  className="dot"
                  style={{
                    background: health?.model_loaded ? '#16a34a' : '#dc2626',
                    marginRight: 0,
                  }}
                />
                {health?.model_loaded ? `Model Active • ${health.model_name}` : 'Waking Up / Offline'}
              </div>
            </HoverTip>
          </div>
        </header>

        <main className="page-body">
          {activeTab === 'predictor' && <PredictorView openaiKey={openaiKey} />}
          {activeTab === 'analytics' && <AnalyticsView />}
          {activeTab === 'batch' && <BatchScoringView />}
          {activeTab === 'model' && <ModelPerformanceView />}
          {activeTab === 'drift' && <DriftMonitorView />}
          {activeTab === 'guide' && <GuideView onNavigate={setActiveTab} />}
        </main>
      </div>

      {/* Optional OpenAI Key Settings Modal */}
      {settingsOpen && (
        <div className="modal-backdrop" onClick={() => setSettingsOpen(false)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <h3 style={{ fontSize: '1.05rem', fontWeight: 700 }}>Optional LLM Retention Settings</h3>
              <button className="btn btn-outline btn-sm" onClick={() => setSettingsOpen(false)}>
                <X size={15} />
              </button>
            </div>
            <p style={{ fontSize: '0.84rem', color: '#475569', marginBottom: '14px' }}>
              Retention scripts work automatically using our <strong>Smart Template Engine</strong> with zero API keys.
              Optionally paste an OpenAI API key below if you want GPT-3.5 to phrase the outreach message (kept only in your browser session memory and never stored on the server).
            </p>
            <div className="field">
              <div className="field-label-row"><span>OpenAI API Key (Optional)</span></div>
              <input
                className="input"
                type="password"
                placeholder="sk-..."
                value={openaiKey}
                onChange={(e) => setOpenaiKey(e.target.value)}
              />
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '16px' }}>
              {openaiKey && (
                <button className="btn btn-outline btn-sm" onClick={() => setOpenaiKey('')}>
                  Clear Key
                </button>
              )}
              <button className="btn btn-primary btn-sm" onClick={() => setSettingsOpen(false)}>
                Save & Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
