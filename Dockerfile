# Dockerfile — ChurnGuard AI (React.js + FastAPI + XGBoost)
# Owner: Aleem
# Multi-stage build ready for Hugging Face Spaces (Port 7860) and local Docker

# Stage 1: Build React.js production bundle
FROM node:20-slim AS frontend-builder
WORKDIR /frontend
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# Stage 2: Python ML + FastAPI backend serving React UI
FROM python:3.12-slim

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential curl \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.docker.txt ./
RUN pip install --no-cache-dir --upgrade pip && \
    pip install --no-cache-dir -r requirements.docker.txt

# Copy backend code, trained models, datasets, and built React UI
COPY src/ ./src/
COPY monitoring/ ./monitoring/
COPY tests/ ./tests/
COPY models/ ./models/
COPY data/ ./data/
COPY reports/ ./reports/
COPY --from=frontend-builder /frontend/dist ./frontend/dist

# Hugging Face Spaces standard non-root user (UID 1000)
RUN useradd -m -u 1000 user && \
    mkdir -p /app/reports /app/models /app/data && \
    chown -R user:user /app

USER user

ENV HOME=/home/user \
    PATH=/home/user/.local/bin:$PATH \
    PYTHONUNBUFFERED=1 \
    USE_S3=False \
    PORT=7860

EXPOSE 7860

HEALTHCHECK --interval=30s --timeout=10s --start-period=45s --retries=3 \
    CMD curl -f http://localhost:7860/health || exit 1

CMD ["python", "src/api.py"]
