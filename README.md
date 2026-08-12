---
title: PCB Defect Detection
emoji: 🔬
colorFrom: blue
colorTo: cyan
sdk: docker
app_port: 8000
pinned: false
---

# PCB Defect Detection

![PCB Defect Detection](pcb.png)

An end-to-end PCB defect inspection system. Upload (or capture) a PCB image and the app
aligns the board, classifies defects with a trained CNN, explains the decision
with a Grad-CAM heatmap, applies repair-vs-scrap business logic, stores every inspection in
PostgreSQL, and surfaces yield analytics. The UI is a React (Vite + Tailwind) frontend served
by a FastAPI backend; only images that look like a PCB are accepted (hands / blank photos
are rejected before inference).

Detected defects (6 classes): `missing_hole`, `mouse_bite`, `open_circuit`, `short`,
`spur`, `spurious_copper`.

## Built with

![Python](https://img.shields.io/badge/Python-3.12-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white)
![Uvicorn](https://img.shields.io/badge/Uvicorn-499848)
![TensorFlow](https://img.shields.io/badge/TensorFlow-FF6F00?logo=tensorflow&logoColor=white)
![Keras](https://img.shields.io/badge/Keras-D00000?logo=keras&logoColor=white)
![OpenCV](https://img.shields.io/badge/OpenCV-5C3EE8?logo=opencv&logoColor=white)
![scikit-learn](https://img.shields.io/badge/scikit--learn-F7931E?logo=scikit-learn&logoColor=white)
![NumPy](https://img.shields.io/badge/NumPy-013243?logo=numpy&logoColor=white)
![Pandas](https://img.shields.io/badge/Pandas-150458?logo=pandas&logoColor=white)
![Matplotlib](https://img.shields.io/badge/Matplotlib-11557C)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)
![SQLAlchemy](https://img.shields.io/badge/SQLAlchemy-2.x-D71F00?logo=sqlalchemy&logoColor=white)
![Alembic](https://img.shields.io/badge/Alembic-1.x-3B3B3B)
![React](https://img.shields.io/badge/React-18-20232A?logo=react&logoColor=61DAFB)
![Vite](https://img.shields.io/badge/Vite-5-646CFF?logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind%20CSS-3-38B2AC?logo=tailwindcss&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-ES2022-F7DF1E?logo=javascript&logoColor=black)
![Docker](https://img.shields.io/badge/Docker-2496ED?logo=docker&logoColor=white)
![Hugging Face](https://img.shields.io/badge/Hugging%20Face-FFD21E?logo=huggingface&logoColor=black)
![Vercel](https://img.shields.io/badge/Vercel-000000?logo=vercel&logoColor=white)

## Pipeline

```
image / camera input
      │
      ▼
PCB validation gate (soldermask colour + trace structure; rejects hands / blank photos)
      │
      ▼
alignment (ORB + homography, optional template)
      │
      ▼
CNN prediction (6 classes + confidence threshold)
      │
      ▼
Grad-CAM heatmap (static/heatmaps/)
      │
      ▼
business logic: repair cost estimate → OK / REPAIRABLE / SCRAP
      │
      ▼
PostgreSQL save (Alembic-managed schema)
      │
      ▼
analytics dashboard (yield trends, cost, defect distribution)
```

## Features

- **Single-board inspection** — upload or live-camera capture, Grad-CAM overlay, verdict card.
- **PCB validation gate** — non-PCB inputs (a hand, a blank sheet, a solid colour) are
  rejected with a clear "NOT A PCB" message before any inference runs.
- **Batch inspection** — ZIP upload of many boards, progress bar, CSV export.
- **Yield analytics** — OK / REPAIRABLE / SCRAP trends, avg repair cost, defect distribution.
- **Explainability** — Grad-CAM heatmaps saved under `backend/static/heatmaps/`.
- **Business logic** — per-defect repair costs; a board is SCRAP when repair cost exceeds 75% of its value.

## Project structure

The repository is split into a **frontend** (React SPA) and a **backend** (FastAPI + services,
ML, database, data) so the two can be deployed independently.

```
.
├── frontend/                  # React (Vite + Tailwind) SPA
│   ├── src/
│   │   ├── main.jsx           # entrypoint
│   │   ├── App.jsx            # router + layout
│   │   ├── api.js             # fetch wrappers for /api/*
│   │   ├── components/        # Sidebar, TopBar, MenuButton
│   │   └── pages/             # Home, Detect, Batch, History, Analytics
│   └── dist/                  # production build (served by FastAPI)
├── backend/
│   ├── api/app.py             # FastAPI app: SPA serving + /api/* endpoints
│   ├── services/              # alignment, preprocessing, inference, gradcam,
│   │                          # validation (PCB gate), business logic, database
│   ├── db/                    # SQLAlchemy models + Alembic migrations
│   ├── ml/                    # training / fine-tuning / evaluation scripts
│   │   ├── saved_models/      # efficientnet_b0.h5 + meta + metrics
│   │   └── plots/
│   ├── scripts/               # dataset download, VOC -> classification crops
│   ├── data/                  # raw/ + processed/ datasets (gitignored)
│   └── static/heatmaps/       # generated Grad-CAM overlays
├── alembic.ini                # Alembic config (migrations under backend/db)
├── docker-compose.yml         # PostgreSQL + FastAPI app
├── Dockerfile
└── requirements.txt
```

## Tech stack

| Layer        | Technology                                              |
|--------------|---------------------------------------------------------|
| UI           | React 18, Vite, Tailwind CSS, React Router                |
| API          | FastAPI, Uvicorn                                          |
| ML           | TensorFlow / Keras, EfficientNetB0, OpenCV, scikit-learn |
| Explainability | Grad-CAM (tf.GradientTape)                              |
| Database     | PostgreSQL 16, SQLAlchemy 2.x, Alembic                   |
| Other        | NumPy, Pandas, Matplotlib, python-dotenv                 |

## Setup

### Prerequisites

- Python 3.10+ (tested on 3.12)
- PostgreSQL 16 (local install or Docker)
- A trained model checkpoint (see [Model training](#model-training))

### 1. Install dependencies

```bash
python -m venv .venv
.venv\Scripts\activate        # Windows
source .venv/bin/activate     # macOS / Linux
pip install -r requirements.txt
```

### 2. PostgreSQL

**Option A — Docker (recommended):**

```bash
docker compose up -d postgres
```

**Option B — local install:**

```bash
# create a database and user, e.g. with psql
psql -U postgres -c "CREATE DATABASE pcb_defects;"
psql -U postgres -c "CREATE USER postgres WITH PASSWORD 'postgres';"
psql -U postgres -c "GRANT ALL PRIVILEGES ON DATABASE pcb_defects TO postgres;"
```

### 3. Configure the environment

```bash
copy .env.example .env        # Windows
cp .env.example .env          # macOS / Linux
```

Edit `.env` and point `DATABASE_URL` at your database:

```
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/pcb_defects
```

### 4. Create the schema

```bash
alembic upgrade head
```

### 5. Build the frontend

```bash
cd frontend
npm install
npm run build
cd ..
```

This produces `frontend/dist/`, which FastAPI serves as the SPA.

### 6. Run the app

```bash
uvicorn api.app:app --host 0.0.0.0 --port 8000 --app-dir backend
```

Open http://localhost:8000

> Dev mode: run `npm run dev` in `frontend/` (http://localhost:5173) with the
> FastAPI backend on port 8000; Vite proxies `/api`, `/heatmaps` and `/uploads`
> to the backend.

### Docker (full stack)

```bash
docker compose up --build
```

Brings up PostgreSQL (persistent volume) and the FastAPI app on port 8000.
The app inside the container reads `DATABASE_URL` from `docker-compose.yml`.

## Dataset & model training

### Dataset

The model is trained on the [PKU-Market-PCB](https://www.kaggle.com/datasets/akhatova/pcb-defects)
dataset (1,386 PCB images, 6 defect classes, Pascal VOC annotations).

```bash
# 1. Download (Kaggle CLI / kagglehub, or follow the manual fallback)
python backend/scripts/download_dataset.py

# 2. Convert VOC bounding boxes into per-class crops (data/processed/<class>/)
python backend/scripts/voc_to_classification.py
```

This produces 2,953 balanced crops (≈490 per class).

### Train

```bash
# Recommended: compact CNN trained from scratch (CPU-friendly, ~20 min)
python backend/ml/train_cnn.py --epochs 40 --batch-size 64 --augment 2

# Legacy transfer-learning scripts (ImageNet features transfer poorly to
# these tiny PCB defects and collapse to ~16% on this machine)
python backend/ml/train_efficientnet.py
python backend/ml/finetune_efficientnet.py --epochs 20 --batch-size 64
```

The best checkpoint is written to `backend/ml/saved_models/efficientnet_b0.h5` together with
`efficientnet_b0_meta.json`.

### Evaluate

```bash
python backend/ml/evaluate.py --model backend/ml/saved_models/efficientnet_b0.h5
```

Writes `metrics.json` (overall + per-class precision/recall/F1) and a confusion-matrix PNG.

## Achieved model metrics

The model is a compact strided-conv CNN (~2.5M params) trained from random
initialization on 224×224-input-sized crops downsampled to 96×96. A previous
EfficientNetB0 transfer attempt (ImageNet-pretrained, fine-tuned on block6+)
collapsed to a single class (16.5% test accuracy ≈ random) because frozen
ImageNet features do not separate these tiny, high-magnification PCB defects;
a linear head on those features reaches only ~31%. The from-scratch CNN avoids
transfer entirely and reaches:

| Metric | Value |
|--------|-------|
| Overall test accuracy | **98.2%** |
| Macro F1 | 0.98 |
| missing_hole F1 | 1.00 |
| mouse_bite F1 | 0.97 |
| open_circuit F1 | 0.99 |
| short F1 | 0.98 |
| spur F1 | 0.96 |
| spurious_copper F1 | 0.99 |

Full report: `backend/ml/saved_models/metrics.json`.

Training tips if you want to push further:

- a GPU runtime (TensorFlow CUDA or TensorFlow-DirectML on Windows) would let you
  use a bigger input size (128–224) and more augmentation variants for another
  ~1 point;
- more augmentation (``--augment 4``) and a longer patience value for a bit more
  robustness on out-of-distribution lighting.

## Deployment notes

### Hugging Face Spaces (full stack)

The repo is ready to push as a **Docker Space** — this README doubles as the Space card (see the
YAML front matter at the top). The `Dockerfile` builds the React app and the FastAPI backend, and
`docker-entrypoint.sh` runs `alembic upgrade head` before starting the server on port 8000.

1. Push the repo to a new HF Space (SDK: **Docker**, port **8000**).
2. Set a `DATABASE_URL` secret to a managed PostgreSQL (e.g. Neon / Supabase).
3. The trained model (`backend/ml/saved_models/efficientnet_b0.h5`) is now tracked in git, so it
   ships with the Space automatically.

> TensorFlow is CPU-only on free Spaces and the model should be quantized/traced for a faster cold start.

### Vercel (frontend only)

Vercel cannot run the FastAPI + TensorFlow backend. Deploy the backend on a container platform
(Hugging Face Spaces, Render, Railway, fly.io) and serve the built SPA from Vercel with a proxy:

```json
// vercel.json
{
  "rewrites": [
    { "source": "/api/:path*", "destination": "https://YOUR-BACKEND/api/:path*" },
    { "source": "/uploads/:path*", "destination": "https://YOUR-BACKEND/uploads/:path*" },
    { "source": "/heatmaps/:path*", "destination": "https://YOUR-BACKEND/heatmaps/:path*" },
    { "source": "/(.*)", "destination": "/index.html" }
  ]
}
```

Build settings: framework **Vite**, build command `npm run build`, output directory `frontend/dist`.
Set `DATABASE_URL` on the backend host, never commit `.env`.

### Local Docker (for testing the same image)

```bash
docker compose up --build
```

Brings up PostgreSQL (persistent volume) and the FastAPI app on port 8000. `docker-entrypoint.sh`
applies the Alembic migrations before serving traffic.
