# Customer Churn Prediction & MLOps Production System

**Owner:** Aleem (`aleem1991`)

An enterprise-grade Customer Churn Prediction and MLOps platform built for high-volume subscription businesses (Telecom, Fintech, SaaS, OTT). Predicts churn propensity before customers cancel, stratifies accounts into actionable risk tiers, explains individual churn drivers via SHAP, detects behavioral data drift, and provides automated retraining gates.

---

## 1. System Architecture

```mermaid
flowchart TD
    A["Raw Customer Data (CRM / Billing)"] --> B["Data Cleaning & Preprocessing (src/preprocess.py)"]
    B --> C["Feature Engineering & Target Encoding"]
    C --> D["Model Training & Cross-Validation (src/train.py)"]
    D --> E["Champion Model Artifacts (models/)"]
    
    E --> F["FastAPI REST Endpoint (src/api.py)"]
    E --> G["Streamlit Interactive UI (src/app.py)"]
    
    H["Incoming Operational Data (new_policies.csv)"] --> I["Drift Monitoring (monitoring/detect_drift.py)"]
    I -->|"Drift Ratio > 30%"| J["Automated Retraining Trigger (SageMaker / Local)"]
    
    K["CI/CD Pipeline (GitHub Actions)"] --> L["Pytest Test Suite (tests/test_model.py)"]
    L --> M["Docker Containerization (Dockerfile)"]
    M --> N["Kubernetes Cluster Deployment (k8s/deployment.yml)"]
```

---

## 2. Directory Structure

```
E:\project\pr2\
├── data/
│   ├── customer_churn_raw.csv           # Raw dataset (50,000 customers, 55 columns)
│   ├── 06_encoded_tree.csv              # Fully preprocessed & encoded training dataset
│   ├── reference/
│   │   └── training_reference.csv       # Baseline dataset for drift detection (50,000 rows)
│   └── current/
│       └── new_policies.csv             # Ingestion batch with behavioral shift (5,000 rows)
│
├── models/
│   ├── best_model.pkl                   # Trained champion XGBoost model artifact
│   ├── feature_names.pkl                # Serialized feature sequence
│   ├── target_means.pkl                 # Category-to-churn target encoding mappings
│   ├── threshold.pkl                    # Cost-optimized decision threshold (0.10)
│   └── model_metrics.json               # Champion & leaderboard evaluation metrics
│
├── src/
│   ├── preprocess.py                    # Cleaning, imputation, outlier capping & encoding
│   ├── train.py                         # Stratified CV, model benchmarking & artifact export
│   ├── predict.py                       # Inference engine, risk tiering & SHAP explainability
│   ├── api.py                           # FastAPI REST service (/predict, /predict/batch, /health)
│   ├── api_consumer.py                  # Client test integration script for CRM systems
│   └── app.py                           # Interactive Streamlit dashboard with LLM retention messaging
│
├── monitoring/
│   └── detect_drift.py                  # KS & Chi-Square test drift engine (HTML audit generator)
│
├── tests/
│   └── test_model.py                    # 8 automated unit & performance gate tests
│
├── notebooks/                           # 7 step-by-step exploratory research notebooks
│   ├── 01_S3_Setup_and_Data_Loading.ipynb
│   ├── 02_Data_Cleaning.ipynb
│   ├── 03_Missing_Values_and_Outliers.ipynb
│   ├── 04_Statistics_and_EDA.ipynb
│   ├── 05_Hypothesis_Testing.ipynb
│   ├── 06_Feature_Engineering_and_Encoding.ipynb
│   └── 07_Model_Building_and_Evaluation.ipynb
│
├── reports/                             # Generated HTML drift inspection reports
├── pipeline/
│   └── sagemaker_pipeline.py            # Retraining orchestration for AWS SageMaker
├── k8s/
│   └── deployment.yml                   # Kubernetes Deployment & LoadBalancer Service
├── .github/
│   └── workflows/
│       └── mlops_pipeline.yml           # Automated CI/CD workflow
├── Dockerfile                           # Production container definition
├── requirements.txt                     # Python package dependencies
├── .env / .env.example                  # Environment configuration (Local / AWS)
└── README.md
```

---

## 3. Champion Model Performance

Evaluated on 10,000 holdout test customers with Stratified 3-Fold Cross-Validation:

| Model | AUC-ROC | Recall (Coverage) | Precision | F1-Score | Accuracy | CV Mean AUC | Status |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **XGBoost (Champion)** | **0.9941** | **92.00%** | **82.61%** | **0.8706** | **97.16%** | **0.9941** | **Production Deployed** |
| Random Forest | 0.9841 | 88.73% | 69.30% | 0.7782 | 94.75% | 0.9847 | Benchmark Baseline |

- **Optimal Decision Threshold:** `0.10` (Selected using business cost matrix: ₹2,500 penalty for missed churners vs. ₹200 for false alarms).
- **Churn Capture:** Catches **92% of at-risk customers** prior to cancellation.

---

## 4. Retention Risk Tiers & Business Protocols

| Risk Tier | Churn Probability | Automated Business Intervention |
| :--- | :---: | :--- |
| **Critical** | $\ge 70\%$ | Immediate priority callback by senior retention manager + temporary billing dispute freeze. |
| **High** | $50\% - 70\%$ | Automated SMS/in-app notification with a 15–20% plan renewal discount and flexible contract switch. |
| **Medium** | $30\% - 50\%$ | Loyalty points top-up and digital customer satisfaction follow-up. |
| **Low** | $< 30\%$ | Standard lifecycle nurturing; cross-sell additional products. |

---

## 5. How to Run Locally

### 1. Preprocess Raw Data
```bash
python src/preprocess.py
```
*Outputs: `data/06_encoded_tree.csv` (50,000 rows × 56 features) and `models/target_means.pkl`.*

### 2. Train Models & Export Champion Artifacts
```bash
python src/train.py
```
*Outputs: `models/best_model.pkl`, `models/feature_names.pkl`, `models/threshold.pkl`, `models/model_metrics.json`.*

### 3. Test Predictions with SHAP Explainability
```bash
python src/predict.py
```

### 4. Run the Automated Test Suite (8 Tests)
```bash
pytest tests/test_model.py -v
```

### 5. Launch the Full-Stack React.js + FastAPI Web Application (Recommended)
```bash
python src/api.py
```
*(Or double-click `start_local.bat`)*
- **React.js Web UI:** `http://localhost:8000`
- **FastAPI Swagger Docs:** `http://localhost:8000/docs`

*(Optional frontend hot-reload dev mode)*:
```bash
cd frontend
npm install
npm run dev
```
*Dev UI runs at `http://localhost:5173` and proxies API calls to port `8000`.*

### 6. Run Data Drift Monitoring
```bash
python monitoring/detect_drift.py
```
*Generates an interactive HTML audit report inside `reports/`.*

---

## 6. Free Cloud Hosting (Render.com — Free / $0, No Credit Card, No Docker)

You can host the entire React.js + FastAPI + XGBoost application for free on **Render** (`512 MB` free tier, Python 3.12):

1. Go to [dashboard.render.com](https://dashboard.render.com) and sign in with your **GitHub** account (no credit card required).
2. Click **New +** → **Blueprint** (or **Web Service**) and select your repository `aleem1991/customer-churn-mlops`.
3. Render automatically reads `render.yaml`:
   - **Build Command:** `pip install -r requirements.txt`
   - **Start Command:** `python app.py`
   - **Environment:** `USE_S3=False`, `PYTHON_VERSION=3.12.4`
4. Click **Apply / Create Web Service** — within ~2–3 minutes your full React + FastAPI app is live at `https://churnguard-ai.onrender.com`.

---

## 7. Optional Enterprise Cloud Deployment (AWS & Kubernetes)

1. **Configure Credentials:** Set `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `S3_BUCKET`, and `USE_S3=True` in `.env`.
2. **Build & Push Docker Image:**
   ```bash
   docker build -t customer-churn:latest .
   docker tag customer-churn:latest <ACCOUNT_ID>.dkr.ecr.<REGION>.amazonaws.com/customer-churn:latest
   docker push <ACCOUNT_ID>.dkr.ecr.<REGION>.amazonaws.com/customer-churn:latest
   ```
3. **Deploy to Kubernetes (EKS):**
   ```bash
   kubectl apply -f k8s/deployment.yml
   kubectl get service customer-churn-service
   ```
