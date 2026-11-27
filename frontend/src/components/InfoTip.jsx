import React from 'react'
import { Info } from 'lucide-react'

export function InfoTip({ text, impact, align = 'center' }) {
  return (
    <span className="tip-wrap" tabIndex={0} aria-label={text}>
      <Info size={13} className="tip-icon" />
      <span className={`tip-box tip-${align}`} role="tooltip">
        <span className="tip-desc">{text}</span>
        {impact && <span className="tip-impact">Churn Impact: {impact}</span>}
      </span>
    </span>
  )
}

export function HoverTip({ children, text, impact, align = 'center' }) {
  return (
    <span className="hover-tip-wrap">
      {children}
      <span className={`tip-box tip-${align}`} role="tooltip">
        <span className="tip-desc">{text}</span>
        {impact && <span className="tip-impact">{impact}</span>}
      </span>
    </span>
  )
}
