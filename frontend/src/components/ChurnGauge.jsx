import React from 'react'

export default function ChurnGauge({ probability = 0, threshold = 0.1 }) {
  const pct = Math.max(0, Math.min(1, probability))
  const angle = -90 + pct * 180
  const threshAngle = -90 + Math.max(0, Math.min(1, threshold)) * 180

  const getColor = (p) => {
    if (p >= 0.7) return '#dc2626'
    if (p >= 0.5) return '#ea580c'
    if (p >= 0.3) return '#d97706'
    return '#16a34a'
  }

  const polarToCartesian = (cx, cy, r, deg) => {
    const rad = ((deg - 90) * Math.PI) / 180
    return {
      x: cx + r * Math.cos(rad),
      y: cy + r * Math.sin(rad),
    }
  }

  const arcPath = (cx, cy, r, startPct, endPct) => {
    const startDeg = -90 + startPct * 180
    const endDeg = -90 + endPct * 180
    const start = polarToCartesian(cx, cy, r, endDeg)
    const end = polarToCartesian(cx, cy, r, startDeg)
    const largeArc = endDeg - startDeg <= 180 ? '0' : '1'
    return `M ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} 0 ${end.x} ${end.y}`
  }

  const cx = 150
  const cy = 140
  const r = 105
  const activeColor = getColor(pct)
  const threshPt = polarToCartesian(cx, cy, r + 14, threshAngle)
  const threshInner = polarToCartesian(cx, cy, r - 14, threshAngle)

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
      <svg viewBox="0 0 300 175" style={{ width: '100%', maxWidth: '340px' }}>
        {/* Background risk bands */}
        <path d={arcPath(cx, cy, r, 0, 0.3)} fill="none" stroke="#dcfce7" strokeWidth="22" />
        <path d={arcPath(cx, cy, r, 0.3, 0.5)} fill="none" stroke="#fef3c7" strokeWidth="22" />
        <path d={arcPath(cx, cy, r, 0.5, 0.7)} fill="none" stroke="#ffedd5" strokeWidth="22" />
        <path d={arcPath(cx, cy, r, 0.7, 1.0)} fill="none" stroke="#fee2e2" strokeWidth="22" />

        {/* Active progress arc */}
        {pct > 0.005 && (
          <path
            d={arcPath(cx, cy, r, 0, pct)}
            fill="none"
            stroke={activeColor}
            strokeWidth="22"
            strokeLinecap="butt"
          />
        )}

        {/* Decision threshold tick */}
        <line
          x1={threshInner.x}
          y1={threshInner.y}
          x2={threshPt.x}
          y2={threshPt.y}
          stroke="#0f172a"
          strokeWidth="2.5"
          strokeDasharray="3 2"
        />

        {/* Needle */}
        <g transform={`rotate(${angle} ${cx} ${cy})`} style={{ transition: 'transform 0.5s ease-out' }}>
          <polygon points={`${cx - 4},${cy} ${cx + 4},${cy} ${cx},${cy - 86}`} fill="#0f172a" />
          <circle cx={cx} cy={cy} r="9" fill="#0f172a" />
          <circle cx={cx} cy={cy} r="4" fill="#ffffff" />
        </g>

        {/* Scale labels */}
        <text x="34" y="158" fontSize="11" fill="#64748b" fontWeight="600">0%</text>
        <text x="140" y="22" fontSize="11" fill="#64748b" fontWeight="600">50%</text>
        <text x="248" y="158" fontSize="11" fill="#64748b" fontWeight="600">100%</text>
      </svg>

      <div style={{ textAlign: 'center', marginTop: '-10px' }}>
        <div className="mono" style={{ fontSize: '2rem', fontWeight: 800, color: activeColor }}>
          {(pct * 100).toFixed(1)}%
        </div>
        <div style={{ fontSize: '0.78rem', color: '#64748b' }}>
          Decision Threshold: <strong className="mono">{(threshold * 100).toFixed(0)}%</strong> • Low &lt;30% • Med 30–50% • High 50–70% • Critical ≥70%
        </div>
      </div>
    </div>
  )
}
