
from pathlib import Path
import io
import os

import torch
import torch.nn as nn
from torchvision import models, transforms
from PIL import Image, UnidentifiedImageError

from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from huggingface_hub import hf_hub_download


# ============================================================
# 1. CONFIGURATION
# ============================================================

BASE_DIR = Path(__file__).resolve().parent

MODEL_FILENAME = "single_image_cnn_attention_lstm_best.pth"

# Hugging Face Model Repository
HF_REPO_ID = os.getenv(
    "HF_REPO_ID",
    "Mariaelmrabet/geovision-single-image"
)

# Local checkpoint path
MODEL_PATH = BASE_DIR / "models" / MODEL_FILENAME

DEVICE = torch.device(
    "cuda" if torch.cuda.is_available() else "cpu"
)

IMAGE_SIZE = 224
MAX_IMAGE_SIZE = 10 * 1024 * 1024

app = FastAPI(
    title="GeoVision API",
    description="Single-Image CNN-Attention-LSTM Geolocation",
    version="2.2"
)


# ============================================================
# 2. CORS CONFIGURATION
# ============================================================

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
    allow_origin_regex=r"https?://(localhost|127\.0\.0\.1)(:\d+)?",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ============================================================
# 3. CNN FEATURE EXTRACTOR
# ============================================================

class CNNFeatureExtractor(nn.Module):

    def __init__(self):
        super().__init__()

        resnet = models.resnet50(weights=None)

        self.backbone = nn.Sequential(
            *list(resnet.children())[:-2]
        )

    def forward(self, x):
        return self.backbone(x)


# ============================================================
# 4. SPATIAL ATTENTION
# ============================================================

class SpatialAttention(nn.Module):

    def __init__(self, input_dim=2048, hidden_dim=256):
        super().__init__()

        self.attention = nn.Sequential(
            nn.Linear(input_dim, hidden_dim),
            nn.Tanh(),
            nn.Linear(hidden_dim, 1)
        )

    def forward(self, features):

        scores = self.attention(features)
        weights = torch.softmax(scores, dim=1)

        attended_features = features * weights

        return attended_features, weights


# ============================================================
# 5. SINGLE-IMAGE CNN + ATTENTION + LSTM
# ============================================================

class SingleImageCNNAttentionLSTM(nn.Module):

    def __init__(self):
        super().__init__()

        self.cnn = CNNFeatureExtractor()

        self.spatial_attention = SpatialAttention(
            input_dim=2048,
            hidden_dim=256
        )

        self.lstm = nn.LSTM(
            input_size=2048,
            hidden_size=512,
            num_layers=1,
            batch_first=True
        )

        self.regressor = nn.Sequential(
            nn.Linear(512, 256),
            nn.ReLU(),
            nn.Dropout(0.3),
            nn.Linear(256, 2)
        )

    def forward(self, x):

        features = self.cnn(x)

        features = features.flatten(2).transpose(1, 2)

        attended_features, attention_weights = (
            self.spatial_attention(features)
        )

        lstm_output, _ = self.lstm(attended_features)

        context = lstm_output[:, -1, :]

        gps_prediction = self.regressor(context)

        return gps_prediction, attention_weights


# ============================================================
# 6. IMAGE PREPROCESSING
# ============================================================

transform = transforms.Compose([
    transforms.Resize((IMAGE_SIZE, IMAGE_SIZE)),
    transforms.ToTensor(),
    transforms.Normalize(
        mean=[0.485, 0.456, 0.406],
        std=[0.229, 0.224, 0.225]
    )
])


# ============================================================
# 7. GLOBAL VARIABLES
# ============================================================

model = None
gps_mean = None
gps_std = None
load_error = None


# ============================================================
# 8. GET MODEL CHECKPOINT
# ============================================================

def get_checkpoint_path():

    # First: check local checkpoint
    if MODEL_PATH.exists():

        print("Local checkpoint found.")
        print("Using:", MODEL_PATH)

        return MODEL_PATH

    # Otherwise: download from Hugging Face
    print("Local checkpoint not found.")
    print("Downloading model from Hugging Face...")
    print("Repository:", HF_REPO_ID)

    downloaded_path = hf_hub_download(
        repo_id=HF_REPO_ID,
        filename=MODEL_FILENAME,
        repo_type="model"
    )

    checkpoint_path = Path(downloaded_path)

    print("Model downloaded successfully.")
    print("Checkpoint:", checkpoint_path)

    return checkpoint_path


# ============================================================
# 9. LOAD TRAINED MODEL
# ============================================================

def load_model():

    global model, gps_mean, gps_std, load_error

    try:

        checkpoint_path = get_checkpoint_path()

        checkpoint = torch.load(
            checkpoint_path,
            map_location="cpu",
            weights_only=False
        )

        if checkpoint.get("image_size") != IMAGE_SIZE:
            raise ValueError(
                "Checkpoint image size mismatch."
            )

        model_instance = SingleImageCNNAttentionLSTM()

        model_instance.load_state_dict(
            checkpoint["model_state_dict"],
            strict=True
        )

        model_instance.to(DEVICE)
        model_instance.eval()

        gps_mean_tensor = torch.as_tensor(
            checkpoint["gps_mean"],
            dtype=torch.float32
        )

        gps_std_tensor = torch.as_tensor(
            checkpoint["gps_std"],
            dtype=torch.float32
        )

        if torch.any(gps_std_tensor <= 0):
            raise ValueError(
                "Invalid GPS standard deviation."
            )

        model = model_instance
        gps_mean = gps_mean_tensor.to(DEVICE)
        gps_std = gps_std_tensor.to(DEVICE)

        load_error = None

        print("\n===================================")
        print("GeoVision Model Loaded Successfully")
        print("Architecture: ResNet50 + Attention + LSTM")
        print("Input: Single RGB Image")
        print("Image size:", IMAGE_SIZE)
        print("Best epoch:", checkpoint.get("epoch"))
        print("GPS Mean:", gps_mean.cpu().tolist())
        print("GPS Std:", gps_std.cpu().tolist())
        print("Device:", DEVICE)
        print("===================================\n")

    except Exception as e:

        model = None
        load_error = str(e)

        print("\nMODEL LOADING ERROR:", load_error)


# Load model when API starts
load_model()


# ============================================================
# 10. HEALTH CHECK
# ============================================================

@app.get("/api/health")
def health():

    return {
        "status": "ok" if model is not None else "model_not_loaded",
        "model_loaded": model is not None,
        "model_name": "Single-Image CNN-Attention-LSTM",
        "input_type": "Single RGB Image",
        "image_size": IMAGE_SIZE,
        "device": str(DEVICE),
        "detail": load_error
    }


# ============================================================
# 11. GPS PREDICTION
# ============================================================

@app.post("/api/predict")
async def predict(image: UploadFile = File(...)):

    if model is None:
        raise HTTPException(
            status_code=503,
            detail=f"Model not loaded: {load_error}"
        )

    allowed_types = [
        "image/jpeg",
        "image/png",
        "image/webp"
    ]

    if image.content_type not in allowed_types:
        raise HTTPException(
            status_code=400,
            detail="Upload a JPG, PNG, or WEBP image."
        )

    try:

        raw = await image.read()

        if not raw:
            raise HTTPException(
                status_code=400,
                detail="Uploaded image is empty."
            )

        if len(raw) > MAX_IMAGE_SIZE:
            raise HTTPException(
                status_code=413,
                detail="Image size must not exceed 10 MB."
            )

        pil_image = Image.open(
            io.BytesIO(raw)
        ).convert("RGB")

        x = transform(pil_image).unsqueeze(0).to(DEVICE)

        with torch.inference_mode():

            normalized, attention_weights = model(x)

            coords = normalized.squeeze(0) * gps_std + gps_mean

            attention = (
                attention_weights
                .squeeze(0)
                .squeeze(-1)
            )

        latitude = float(coords[0].item())
        longitude = float(coords[1].item())

        if not (
            -90 <= latitude <= 90
            and -180 <= longitude <= 180
        ):
            raise ValueError(
                "Invalid predicted GPS coordinates."
            )

        attention_grid = (
            attention.reshape(7, 7).cpu().tolist()
        )

        return {
            "latitude": latitude,
            "longitude": longitude,
            "device": str(DEVICE),
            "model": "Single-Image CNN-Attention-LSTM",
            "attention": attention_grid
        }

    except HTTPException:
        raise

    except UnidentifiedImageError:
        raise HTTPException(
            status_code=400,
            detail="Invalid image file."
        )

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Prediction failed: {str(e)}"
        )

    finally:
        await image.close()


# ============================================================
# 12. ROOT ENDPOINT
# ============================================================

@app.get("/")
def root():

    return {
        "message": "Welcome to GeoVision API",
        "model": "Single-Image CNN-Attention-LSTM",
        "docs": "/docs",
        "health": "/api/health"
    }
