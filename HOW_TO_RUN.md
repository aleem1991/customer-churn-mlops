# Customer Churn Prediction MLOps — Complete How to Run Guide
**Customer Churn Prediction MLOps**

---

## The Golden Rule — You Do Nothing After Setup

```
CODE CHANGE → git push → GitHub Actions → tests → Docker → ECR → EKS → live ✅
You do: git push
System does: everything else

DATA DRIFT → Lambda runs daily → KS test detects drift → email sent →
SageMaker Pipeline → pulls code from GitHub → trains on SageMaker →
new model to S3 → Docker → ECR → EKS → live ✅
You do: nothing
System does: everything
```

---

## What Is Already Done (from Google Colab)

```
✅ 7 notebooks ran in Google Colab
✅ Training data processed and saved to S3
✅ Best model trained and saved to S3

S3 bucket: customer-churn-project-2024
  raw/customer_churn_raw.csv          ← original raw data (50,000 rows)
  data/06_encoded_tree.csv            ← encoded training data
  models/best_model.pkl               ← trained best model
  models/feature_names.pkl            ← feature names list
  models/target_means.pkl             ← target encoding means
  models/threshold.pkl                ← optimal business threshold
  models/model_metrics.json          ← AUC, F1, Precision, Recall
```

---

## Project Structure

```
customer-churn-mlops/
├── src/
│   ├── preprocess.py       ← All cleaning + encoding (from NB2+NB3+NB6)
│   ├── train.py            ← Model training (from NB7)
│   ├── predict.py          ← Load model from S3 + predict + SHAP
│   ├── app.py              ← Streamlit UI + OpenAI retention messages
│   ├── api.py              ← FastAPI REST endpoint
│   └── api_consumer.py     ← How other systems consume the API
├── monitoring/
│   └── detect_drift.py     ← KS test drift detection + email + SageMaker
├── tests/
│   └── test_model.py       ← 8 automated tests
├── k8s/
│   └── deployment.yml      ← Production Kubernetes deployment
├── .github/workflows/
│   └── mlops_pipeline.yml  ← CI/CD: test → docker → ECR → EKS
├── pipeline/
│   └── sagemaker_pipeline.py ← Automated retraining pipeline
├── data/
│   ├── reference/
│   │   └── training_reference.csv  ← Drift baseline (50,000 rows)
│   └── current/
│       └── new_policies.csv        ← New drifted data (5,000 rows)
├── Dockerfile
├── requirements.txt
├── .env                    ← Your real AWS keys (gitignored — never pushed)
├── .env.example            ← Safe template (pushed to GitHub)
└── HOW_TO_RUN.md           ← This file
```

---

# PHASE 1 — Local Setup and Test

## Step 1 — Download and Open in VS Code

```bash
# Download and unzip customer-churn-mlops.zip
# Right click → Extract All → Desktop
# Open VS Code → File → Open Folder → select customer-churn-mlops
```

## Step 2 — Create Virtual Environment (Git Bash)

```bash
# Open Git Bash terminal in VS Code:
# Ctrl+Shift+P → Terminal: Select Default Profile → Git Bash
# Then Ctrl+` to open terminal

python -m venv venv
source venv/Scripts/activate        # Windows Git Bash
# source venv/bin/activate          # Mac/Linux

pip install -r requirements.txt
```

## Step 3 — Setup .env File

```bash
# The .env file is already in the zip with your real AWS keys
# Verify it exists:
cat .env

# Should show:
# AWS_ACCESS_KEY_ID=YOUR_AWS_ACCESS_KEY
# AWS_SECRET_ACCESS_KEY=YOUR_AWS_SECRET_KEY
# AWS_REGION=ap-south-1
# S3_BUCKET=customer-churn-project-2024
```

## Step 4 — Upload Raw Data and Train Model

```bash
# First upload raw data to S3
aws configure
# Enter your AWS keys when prompted

# Upload raw training data
aws s3 cp data/reference/training_reference.csv \
    s3://customer-churn-project-2024/raw/customer_churn_raw.csv

# Run preprocessing pipeline (creates 06_encoded_tree.csv in S3)
python src/preprocess.py

# Train model (saves best_model.pkl, feature_names.pkl,
#              target_means.pkl, threshold.pkl, model_metrics.json to S3)
python src/train.py
```

## Step 5 — Test the App Locally

```bash
# Test Streamlit app (loads model from S3)
streamlit run src/app.py
# Open http://localhost:8501 → fill form → click Predict → Ctrl+C

# Test FastAPI
python src/api.py
# Open http://localhost:8000/docs → test /predict endpoint → Ctrl+C
```

## Step 6 — Run All 8 Tests

```bash
pytest tests/test_model.py -v

# Expected output:
# test_model_exists_in_s3            PASSED
# test_model_loads                   PASSED
# test_prediction_returns_probability PASSED
# test_probability_valid_range       PASSED
# test_risk_tier_valid               PASSED
# test_churn_label_valid             PASSED
# test_high_risk_predicts_higher_than_low_risk PASSED
# test_model_auc_above_threshold     PASSED
# 8 passed ✅
```

## Step 7 — Upload Drift Data and Test Drift Detection

```bash
# Upload reference baseline (training data)
aws s3 cp data/reference/training_reference.csv \
    s3://customer-churn-project-2024/reference/training_reference.csv

# Upload drifted current data
aws s3 cp data/current/new_policies.csv \
    s3://customer-churn-project-2024/data/new_policies.csv

# Run drift detection
python monitoring/detect_drift.py --email mraleem2004@gmail.com

# Expected output:
# Reference loaded: 50,000 rows
# Current loaded: 5,000 rows
# DRIFT: tenure_months          p=0.000000  ← drifted -38%
# DRIFT: monthly_charges        p=0.000000  ← drifted +39%
# DRIFT: num_complaints         p=0.000000  ← drifted +120%
# DRIFT: csat_score             p=0.000000  ← drifted -32%
# DRIFT: bill_increase_3m       p=0.000000  ← drifted +158%
# DRIFT: engagement_index       p=0.000000  ← drifted -40%
# DRIFT: days_since_last_login  p=0.000000  ← drifted +109%
# DRIFT: usage_decline_score    p=0.000000  ← drifted -104%
# DRIFT: payment_delays         p=0.000000  ← drifted +197%
# Dataset drift: True ✅
# Report saved: churn_drift_YYYYMMDD_HHMM.html ✅
# SageMaker trigger attempted ✅
```

---

# PHASE 2 — AWS Setup (One Time Only)

## Step 8 — Create AWS S3 Bucket

```bash
# Create S3 bucket
aws s3 mb s3://customer-churn-project-2024 --region ap-south-1

# Verify bucket created
aws s3 ls s3://customer-churn-project-2024/
```

## Step 9 — Create IAM User and Access Keys

```
1. Go to AWS Console → IAM → Users → Create user
2. Username: churn-mlops-user → Next
3. Attach policies directly:
   ✅ AmazonS3FullAccess
   ✅ AmazonECR-FullAccess
   ✅ AmazonEKSFullAccess
   ✅ AmazonSageMakerFullAccess
4. Create user → Security credentials tab
5. Create access key → Application running outside AWS
6. Copy Access Key ID and Secret Access Key → update .env file
```

## Step 10 — Install AWS CLI, eksctl, kubectl

```bash
# AWS CLI — download from:
# https://awscli.amazonaws.com/AWSCLIV2.msi
# Install → close terminal → reopen

# OR install via pip (works in Git Bash):
pip install awscli

# Configure AWS
aws configure
# AWS Access Key ID:     YOUR_AWS_ACCESS_KEY
# AWS Secret Access Key: YOUR_AWS_SECRET_KEY
# Default region name:   ap-south-1
# Default output format: json

# Test connection
aws s3 ls s3://customer-churn-project-2024/

# Install eksctl (Git Bash):
curl -sLO "https://github.com/eksctl-io/eksctl/releases/latest/download/eksctl_Windows_amd64.zip"
unzip eksctl_Windows_amd64.zip
mkdir -p ~/bin && mv eksctl.exe ~/bin/
echo 'export PATH=$PATH:~/bin' >> ~/.bashrc && source ~/.bashrc
eksctl version

# kubectl is usually already installed
kubectl version --client
```

---

# PHASE 3 — GitHub Repository

## Step 11 — Push Code to GitHub

```bash
# Remove old git history if any
rm -rf .git

git init
git add .
git commit -m "Initial commit — Customer Churn MLOps pipeline"
git branch -M main
git remote add origin https://github.com/aleem1991/customer-churn-mlops.git
git push -u origin main --force
# ✅ Code on GitHub
```

---

# PHASE 4 — ECR Repository (Docker Image Storage)

## Step 12 — Create ECR Repository

```bash
aws ecr create-repository \
    --repository-name customer-churn \
    --region ap-south-1

# Output shows your ECR URL:
# 968603941077.dkr.ecr.ap-south-1.amazonaws.com/customer-churn
```

## Step 13 — Build and Push Docker Image

⚠️ **Switch to mobile hotspot for Docker commands**

```bash
# Build Docker image
docker build -t customer-churn:v1.0 .

# Login to ECR
aws ecr get-login-password --region ap-south-1 | \
    docker login --username AWS --password-stdin \
    968603941077.dkr.ecr.ap-south-1.amazonaws.com

# Tag and push
docker tag customer-churn:v1.0 \
    968603941077.dkr.ecr.ap-south-1.amazonaws.com/customer-churn:latest

docker push \
    968603941077.dkr.ecr.ap-south-1.amazonaws.com/customer-churn:latest

# Verify pushed
aws ecr list-images --repository-name customer-churn --region ap-south-1
```

---

# PHASE 5 — EKS Cluster (Kubernetes on AWS)

## Step 14 — Create EKS Cluster

⚠️ **Costs Rs 600-800/day. Delete after practice.**

```bash
eksctl create cluster \
    --name customer-churn-cluster \
    --region ap-south-1 \
    --nodegroup-name workers \
    --node-type t3.medium \
    --nodes 2 \
    --nodes-min 1 \
    --nodes-max 3 \
    --managed

# Wait 15-20 minutes...
kubectl get nodes
# Should show 2 nodes Ready ✅
```

## Step 15 — Deploy to EKS

```bash
# Step 1 — Open k8s/deployment.yml → find ACCOUNT_ID → replace with 968603941077 → save
# Step 2 — Push updated file
git add k8s/deployment.yml
git commit -m "Update ECR account ID in deployment"
git push

# Step 3 — Connect kubectl to EKS
aws eks update-kubeconfig --region ap-south-1 --name customer-churn-cluster

# Step 4 — Create AWS secrets in Kubernetes
kubectl create secret generic aws-secrets \
    --from-literal=aws-access-key-id=YOUR_AWS_ACCESS_KEY \
    --from-literal=aws-secret-access-key=YOUR_AWS_SECRET_KEY

# Step 5 — Deploy
kubectl apply -f k8s/deployment.yml
kubectl get pods
kubectl get service customer-churn-service

# Open browser → http://EXTERNAL-IP:8501
# App is LIVE on AWS! 🎉

# Step 6 — Open port 8501 in security group
aws ec2 describe-security-groups \
    --filters "Name=group-name,Values=*customer-churn*" \
    --region ap-south-1 \
    --query 'SecurityGroups[*].[GroupId,GroupName]'

# Then open the port (replace sg-XXXXXXXX with your security group ID)
aws ec2 authorize-security-group-ingress \
    --group-id sg-XXXXXXXX \
    --protocol tcp --port 8501 --cidr 0.0.0.0/0 --region ap-south-1
```

---

# PHASE 6 — GitHub Actions Secrets (CI/CD)

## Step 16 — Add GitHub Secrets

```
Go to: https://github.com/aleem1991/customer-churn-mlops/settings/secrets/actions
Click "New repository secret" — add all 7:

Name                      Value
──────────────────────────────────────────────────────────────────
AWS_ACCESS_KEY_ID         YOUR_AWS_ACCESS_KEY
AWS_SECRET_ACCESS_KEY     YOUR_AWS_SECRET_KEY
AWS_REGION                ap-south-1
S3_BUCKET                 customer-churn-project-2024
ECR_REGISTRY              968603941077.dkr.ecr.ap-south-1.amazonaws.com
ECR_REPOSITORY            customer-churn
EKS_CLUSTER_NAME          customer-churn-cluster

⚠️ All 7 secrets must be added — GitHub Actions will fail without them!
```

## Step 17 — Verify CI/CD Pipeline Runs

```bash
# Make any small change
echo "# CI/CD test" >> src/train.py
git add .
git commit -m "Test CI/CD pipeline"
git push

# Go to GitHub → Actions tab
# ✅ Run 8 Tests
# ✅ Build and Push Docker
# ✅ Deploy to EKS
```

---

# PHASE 7 — S3 Data Setup

## Step 18 — Upload All Data to S3

```bash
# Upload raw data
aws s3 cp data/reference/training_reference.csv \
    s3://customer-churn-project-2024/raw/customer_churn_raw.csv

# Upload reference baseline for drift detection
aws s3 cp data/reference/training_reference.csv \
    s3://customer-churn-project-2024/reference/training_reference.csv

# Upload drifted current data
aws s3 cp data/current/new_policies.csv \
    s3://customer-churn-project-2024/data/new_policies.csv

echo "All data uploaded ✅"

# Verify S3 structure
aws s3 ls s3://customer-churn-project-2024/ --recursive

# Should show:
# raw/customer_churn_raw.csv
# reference/training_reference.csv
# data/new_policies.csv
# data/06_encoded_tree.csv           ← created after preprocess.py runs
# models/best_model.pkl              ← created after train.py runs
# models/feature_names.pkl
# models/target_means.pkl
# models/threshold.pkl
# models/model_metrics.json
```

---

# PHASE 8 — SNS Email Alerts

## Step 19 — Create SNS Topic and Subscribe Email

```bash
# Create SNS topic
aws sns create-topic --name churn-mlops-alerts --region ap-south-1
# Note the TopicArn from output:
# arn:aws:sns:ap-south-1:968603941077:churn-mlops-alerts

# Subscribe your email
aws sns subscribe \
    --topic-arn arn:aws:sns:ap-south-1:968603941077:churn-mlops-alerts \
    --protocol email \
    --notification-endpoint mraleem2004@gmail.com

# Check email inbox → click CONFIRM SUBSCRIPTION link ✅

# Add SNS_TOPIC_ARN to .env file:
# SNS_TOPIC_ARN=arn:aws:sns:ap-south-1:968603941077:churn-mlops-alerts
```

---

# PHASE 9 — Lambda + EventBridge (Daily Drift Check)

## Step 20 — Create Lambda Function

```
1. AWS Console → Lambda → Create function
2. Settings:
   Name    → customer-churn-drift-checker
   Runtime → Python 3.10
   Role    → Create new role with basic Lambda permissions
3. Click Create function
4. Paste the lambda_handler code from monitoring/detect_drift.py
5. Click Deploy ✅
```

## Step 21 — Add Lambda Permissions

```
Lambda → customer-churn-drift-checker
→ Configuration → Permissions → click role name
→ Add permissions → Attach policies:
   ✅ AmazonS3FullAccess
   ✅ AmazonSageMakerFullAccess
   ✅ AmazonSNSFullAccess
```

## Step 22 — Add Environment Variables to Lambda

```
Lambda → Configuration → Environment variables → Edit → Add:
   SNS_TOPIC_ARN → arn:aws:sns:ap-south-1:968603941077:churn-mlops-alerts
   ALERT_EMAIL   → mraleem2004@gmail.com
   S3_BUCKET     → customer-churn-project-2024

⚠️ Do NOT add AWS_REGION — it is a reserved key in Lambda
```

## Step 23 — Create EventBridge Schedule

```
AWS Console → EventBridge → Schedules → Create schedule:
   Name     → daily-churn-drift-check
   Schedule → Recurring schedule → Cron expression
   Cron     → 0 2 * * ? *   (daily at 2am UTC = 7:30am IST)

   Fields:
   Minutes      → 0
   Hours        → 2
   Day of month → *
   Month        → *
   Day of week  → ?
   Year         → *

   Target → Lambda function → customer-churn-drift-checker
   Click Create schedule ✅
```

---

# PHASE 10 — SageMaker Pipeline (Automated Retraining)

## Step 24 — Create SageMaker Notebook

```
1. AWS Console → SageMaker AI → Notebooks
2. Create notebook instance:
   Name          → churn-mlops-notebook
   Instance type → ml.t3.medium
   IAM role      → Create new role → Any S3 → Create role
3. Wait 3-5 minutes → InService ✅
4. Click Open JupyterLab → File → New → Terminal
```

## Step 25 — Clone Code and Setup Pipeline

```bash
# Inside SageMaker terminal:
git clone https://github.com/aleem1991/customer-churn-mlops.git
cd customer-churn-mlops
pip install sagemaker boto3

# Open pipeline/sagemaker_pipeline.py
# Replace YOUR_USERNAME with: aleem1991
# Save the file

# Create the pipeline — run once only
python pipeline/sagemaker_pipeline.py
# Pipeline created: customer-churn-pipeline ✅
```

## Step 26 — Stop SageMaker Notebook

⚠️ **ml.t3.medium costs Rs 5/hour. Always stop after use.**

```
AWS Console → SageMaker → Notebooks → churn-mlops-notebook → Stop
```

---

# PHASE 11 — Full Loop Test

## Step 27 — Test Trigger 1 (Code Change → Auto Deploy)

```bash
# Make any small change
echo "# test" >> src/train.py
git add .
git commit -m "Test CI/CD full loop"
git push

# Watch GitHub Actions:
# ✅ 8 tests pass
# ✅ Docker built and pushed to ECR
# ✅ EKS rolling update
# ✅ New code live
```

## Step 28 — Test Trigger 2 (Data Drift → Auto Retrain)

```bash
# Run drift detection manually
python monitoring/detect_drift.py --email mraleem2004@gmail.com

# Expected:
# 9 features drifted / 14 total
# Drift ratio: 64% > 30% → Dataset drift: True
# Report saved ✅
# SNS email sent ✅
# SageMaker pipeline triggered ✅
```

---

# PHASE 12 — Monitor Everything

```bash
# EKS pods
kubectl get pods -l app=customer-churn
kubectl logs <pod-name>

# Get app URL
kubectl get service customer-churn-service

# Drift reports in S3
aws s3 ls s3://customer-churn-project-2024/reports/

# MLflow experiments (optional)
export MLFLOW_TRACKING_URI=s3://customer-churn-project-2024/mlflow
mlflow ui
# Open http://localhost:5000
```

---

# PHASE 13 — Cleanup (Save Cost)

```bash
# ⚠️ Delete EKS cluster (Rs 600-800/day)
eksctl delete cluster \
    --name customer-churn-cluster \
    --region ap-south-1

# Delete ECR repository
aws ecr delete-repository \
    --repository-name customer-churn \
    --region ap-south-1 \
    --force

# Stop SageMaker notebook
# AWS Console → SageMaker → Notebooks → Stop

# Delete Lambda and EventBridge
# AWS Console → Lambda → Delete
# AWS Console → EventBridge → Delete

# Keep S3 — cheap storage
# Keep GitHub — free
```

---

# All Commands Quick Reference

```bash
# ── Local ──────────────────────────────────────────────────────
python -m venv venv && source venv/Scripts/activate
pip install -r requirements.txt
python src/preprocess.py                          # preprocess raw data
python src/train.py                               # train model
streamlit run src/app.py                          # run web app
python src/api.py                                 # run API
pytest tests/test_model.py -v                     # run 8 tests
python monitoring/detect_drift.py --email mraleem2004@gmail.com

# ── Git ────────────────────────────────────────────────────────
git add . && git commit -m "message" && git push

# ── S3 ────────────────────────────────────────────────────────
aws s3 ls s3://customer-churn-project-2024/ --recursive
aws s3 cp data/reference/training_reference.csv \
    s3://customer-churn-project-2024/reference/training_reference.csv
aws s3 cp data/current/new_policies.csv \
    s3://customer-churn-project-2024/data/new_policies.csv

# ── ECR ───────────────────────────────────────────────────────
aws ecr create-repository --repository-name customer-churn --region ap-south-1
aws ecr get-login-password --region ap-south-1 | \
    docker login --username AWS --password-stdin \
    968603941077.dkr.ecr.ap-south-1.amazonaws.com
docker build -t customer-churn:v1.0 .
docker tag customer-churn:v1.0 \
    968603941077.dkr.ecr.ap-south-1.amazonaws.com/customer-churn:latest
docker push \
    968603941077.dkr.ecr.ap-south-1.amazonaws.com/customer-churn:latest

# ── EKS ───────────────────────────────────────────────────────
eksctl create cluster --name customer-churn-cluster --region ap-south-1 \
    --nodegroup-name workers --node-type t3.medium --nodes 2 --managed
aws eks update-kubeconfig --region ap-south-1 --name customer-churn-cluster
kubectl apply -f k8s/deployment.yml
kubectl get pods
kubectl get service customer-churn-service
kubectl rollout status deployment/customer-churn-app

# ── Cleanup ────────────────────────────────────────────────────
eksctl delete cluster --name customer-churn-cluster --region ap-south-1
```

---

# The Complete Automated Flow Summary

```
ONE TIME SETUP:
  ✅ S3 bucket created
  ✅ Data uploaded to S3
  ✅ Model trained and saved to S3
  ✅ GitHub repo with code
  ✅ ECR repository
  ✅ EKS cluster running
  ✅ SageMaker Pipeline created
  ✅ Lambda + EventBridge daily schedule
  ✅ SNS email alerts

AFTER SETUP — FULLY AUTOMATED:

YOU: git push
SYSTEM:
  → 8 tests run automatically
  → Docker image built with new code
  → Pushed to ECR
  → EKS rolling update (zero downtime)
  → New code live ✅

YOU: upload new customer data to S3
SYSTEM:
  → Lambda checks drift next day at 7:30am IST
  → KS test + Chi-Square drift detection
  → Report sent to your email ✅
  → If drift > 30%: SageMaker Pipeline triggered
  → Pulls latest code from GitHub
  → Trains on new data in SageMaker
  → If new model AUC > old model AUC: saves to S3
  → Triggers GitHub Actions
  → Docker build → ECR → EKS
  → New better model live ✅

YOU: nothing (happens automatically every day)
```

---

**Author: Aleem**
**Customer Churn MLOps Project Series**
