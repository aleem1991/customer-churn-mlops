const API_BASE = ''

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, options)
  if (!res.ok) {
    let msg = `Request failed (${res.status})`
    try {
      const err = await res.json()
      msg = err.detail || err.error || msg
    } catch {
      // ignore json parse error
    }
    throw new Error(msg)
  }
  return res.json()
}

export const api = {
  getHealth: () => request('/health'),
  getModelInfo: () => request('/model_info'),
  getLiteModelInfo: () => request('/model_info/lite'),
  predictSingle: (payload) =>
    request('/predict', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  predictLite: (payload) =>
    request('/predict/lite', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  predictCsv: (file, limit = 100) => {
    const formData = new FormData()
    if (file) formData.append('file', file)
    return request(`/api/predict/csv?limit=${limit}`, {
      method: 'POST',
      body: file ? formData : undefined,
    })
  },
  generateRetentionMessage: (customerData, predictionResult, openaiApiKey) =>
    request('/api/retention-message', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customer_data: customerData,
        prediction_result: predictionResult,
        openai_api_key: openaiApiKey || null,
      }),
    }),
  getAnalytics: () => request('/api/analytics'),
  getSampleCustomers: (count = 8) => request(`/api/sample-customers?count=${count}`),
  getDriftStatus: () => request('/api/drift'),
  runDriftNow: () => request('/api/drift/run', { method: 'POST' }),
}
