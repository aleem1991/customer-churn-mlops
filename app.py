"""
app.py — Entry point for Hugging Face Spaces (sdk: gradio, port 7860) and local unified launch.
Owner: Aleem
Serves the FastAPI backend and built React.js frontend (frontend/dist).
"""

import os
import sys
import uvicorn

ROOT_DIR = os.path.dirname(os.path.abspath(__file__))
SRC_DIR = os.path.join(ROOT_DIR, "src")

os.environ.setdefault("USE_S3", "False")
if SRC_DIR not in sys.path:
    sys.path.insert(0, SRC_DIR)

from api import app

if __name__ == "__main__":
    port = int(os.getenv("PORT", 7860))
    uvicorn.run(app, host="0.0.0.0", port=port)
