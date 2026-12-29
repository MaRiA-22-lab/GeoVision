
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup
} from "react-leaflet";
import {
  Upload,
  MapPin,
  Image as ImageIcon,
  LoaderCircle,
  LocateFixed,
  Copy,
  ExternalLink,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Navigation,
  Activity,
  Database,
  Cpu,
  Target,
  RefreshCw
} from "lucide-react";

// FastAPI backend
const API = "http://127.0.0.1:8765";

// Reported results on the held-out test set (1,320 images / 330 locations).
const TEST_METRICS = [
  { label: "Mean error", value: "119.73 m" },
  { label: "Median error", value: "72.87 m" },
  { label: "Within 100 m", value: "62.20%" },
  { label: "Within 250 m", value: "88.79%" }
];

function haversineDistance(lat1, lon1, lat2, lon2) {
  const toRad = value => (value * Math.PI) / 180;
  const earthRadius = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) ** 2;

  return 2 * earthRadius * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function getAssessment(distance) {
  if (distance < 50) return { label: "Very good", tone: "good" };
  if (distance < 100) return { label: "Good", tone: "good" };
  if (distance < 250) return { label: "Acceptable", tone: "moderate" };
  if (distance < 500) return { label: "Relatively weak", tone: "moderate" };
  return { label: "High error", tone: "poor" };
}

export default function App() {
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState("");
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [apiStatus, setApiStatus] = useState("Checking API...");
  const [isDragging, setIsDragging] = useState(false);
  const [trueLatitude, setTrueLatitude] = useState("");
  const [trueLongitude, setTrueLongitude] = useState("");
  const [evaluation, setEvaluation] = useState(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    let active = true;

    fetch(`${API}/api/health`)
      .then(response => {
        if (!response.ok) throw new Error("API unavailable");
        return response.json();
      })
      .then(data => {
        if (!active) return;
        setApiStatus(
          data.model_loaded
            ? `Model ready · ${data.device || "available"}`
            : "Model unavailable"
        );
      })
      .catch(() => {
        if (active) setApiStatus("API offline — start the backend");
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  const predictedPosition = useMemo(() => {
    if (!result) return null;
    return [result.latitude, result.longitude];
  }, [result]);

  const groundTruthPosition = useMemo(() => {
    if (!evaluation) return null;
    return [evaluation.latitude, evaluation.longitude];
  }, [evaluation]);

  function selectFile(selectedFile) {
    if (!selectedFile) return;

    if (!selectedFile.type.startsWith("image/")) {
      setError("Please select a valid image file.");
      return;
    }

    if (selectedFile.size > 15 * 1024 * 1024) {
      setError("The image is too large. Please choose an image under 15 MB.");
      return;
    }

    setFile(selectedFile);
    setPreview(URL.createObjectURL(selectedFile));
    setResult(null);
    setError("");
    setTrueLatitude("");
    setTrueLongitude("");
    setEvaluation(null);
  }

  function removeFile() {
    setFile(null);
    setPreview("");
    setResult(null);
    setError("");
    setTrueLatitude("");
    setTrueLongitude("");
    setEvaluation(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  async function predict() {
    if (!file || busy) return;

    setBusy(true);
    setError("");
    setResult(null);
    setEvaluation(null);

    const body = new FormData();
    body.append("image", file);

    try {
      const response = await fetch(`${API}/api/predict`, {
        method: "POST",
        body
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(data.detail || "Prediction failed. Please try again.");
      }

      if (
        typeof data.latitude !== "number" ||
        typeof data.longitude !== "number" ||
        !Number.isFinite(data.latitude) ||
        !Number.isFinite(data.longitude)
      ) {
        throw new Error("The API did not return valid GPS coordinates.");
      }

      setResult(data);
    } catch (e) {
      setError(
        e.message?.includes("Failed to fetch")
          ? "Could not reach the backend. Make sure FastAPI is running at http://127.0.0.1:8765."
          : e.message || "Could not connect to the API."
      );
    } finally {
      setBusy(false);
    }
  }

  async function copyCoordinates() {
    if (!result) return;
    const coordinates = `${result.latitude.toFixed(6)}, ${result.longitude.toFixed(6)}`;

    try {
      await navigator.clipboard.writeText(coordinates);
    } catch {
      setError("Could not copy automatically. You can select the coordinates manually.");
    }
  }

  function evaluatePrediction(event) {
    event.preventDefault();
    if (!result) return;

    const lat = Number(trueLatitude);
    const lon = Number(trueLongitude);

    if (
      trueLatitude.trim() === "" ||
      trueLongitude.trim() === "" ||
      !Number.isFinite(lat) ||
      !Number.isFinite(lon) ||
      lat < -90 ||
      lat > 90 ||
      lon < -180 ||
      lon > 180
    ) {
      setError("Enter valid Ground Truth coordinates (latitude −90 to 90, longitude −180 to 180).");
      return;
    }

    const distance = haversineDistance(
      result.latitude,
      result.longitude,
      lat,
      lon
    );

    setError("");
    setEvaluation({
      latitude: lat,
      longitude: lon,
      distance,
      ...getAssessment(distance)
    });
  }

  function handleDrop(event) {
    event.preventDefault();
    setIsDragging(false);
    selectFile(event.dataTransfer.files?.[0]);
  }

  const apiOnline = apiStatus.toLowerCase().includes("ready");

  return (
    <div className="page">
      <header className="topbar">
        <div className="brand">
          <div className="brand-icon">
            <LocateFixed size={22} />
          </div>
          <div>
            <b>GeoVision</b>
            <span>AI-powered visual geolocation</span>
          </div>
        </div>

        <div className={`status ${apiOnline ? "online" : ""}`}>
          <i />
          {apiStatus}
        </div>
      </header>

      <main>
        <section className="hero">
          <div className="eyebrow">MASTER'S PROJECT · COMPUTER VISION</div>
          <h1>Where was this photo taken?</h1>
          <p>
            Visual Geolocation Using Deep Learning. Upload a street-level RGB
            image and let our model estimate its geographic coordinates.
          </p>
        </section>

        <section className="workspace">
          <div className="panel upload-panel">
            <div className="panel-heading">
              <div>
                <span className="step">01</span>
                <h2>Upload an image</h2>
              </div>
              <ImageIcon size={20} />
            </div>

            <div
              className={`dropzone ${isDragging ? "dragging" : ""}`}
              onDragOver={event => {
                event.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={event => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
            >
              {preview ? (
                <img src={preview} alt="Selected image preview" className="preview" />
              ) : (
                <div className="upload-prompt">
                  <div className="upload-icon">
                    <Upload size={26} />
                  </div>
                  <b>Drop your image here</b>
                  <span>or browse your files</span>
                  <small>JPG · PNG · WEBP · MAX 15 MB</small>
                </div>
              )}

              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={event => selectFile(event.target.files?.[0])}
                onClick={event => event.stopPropagation()}
                hidden
              />
            </div>

            {file && (
              <div className="fileline">
                <span title={file.name}>
                  <ImageIcon size={14} />
                  {file.name}
                </span>
                <button className="text-button" onClick={removeFile} type="button">
                  <Trash2 size={14} /> Remove
                </button>
              </div>
            )}

            <button
              className="predict-button"
              disabled={!file || busy || !apiOnline}
              onClick={predict}
              type="button"
            >
              {busy ? (
                <>
                  <LoaderCircle className="spin" size={18} />
                  Analysing image...
                </>
              ) : (
                <>
                  <Navigation size={17} />
                  Predict location
                </>
              )}
            </button>

            {error && (
              <div className="error">
                <AlertCircle size={16} />
                {error}
              </div>
            )}

            <p className="hint">
              For best results, use street-level photographs similar to the
              Pittsburgh training dataset.
            </p>
          </div>

          <div className="panel result-panel">
            <div className="panel-heading">
              <div>
                <span className="step">02</span>
                <h2>Estimated Geographic Coordinates</h2>
              </div>
              <MapPin size={20} />
            </div>

            {result ? (
              <>
                <div className="coordinates">
                  <div>
                    <span>LATITUDE</span>
                    <b>{result.latitude.toFixed(6)}°</b>
                  </div>
                  <div>
                    <span>LONGITUDE</span>
                    <b>{result.longitude.toFixed(6)}°</b>
                  </div>
                </div>

                <div className="coordinate-actions">
                  <button type="button" className="secondary-button" onClick={copyCoordinates}>
                    <Copy size={15} /> Copy coordinates
                  </button>
                  <a
                    className="secondary-button"
                    href={`https://www.google.com/maps?q=${result.latitude},${result.longitude}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <ExternalLink size={15} /> Google Maps
                  </a>
                </div>

                <p className="prediction-disclaimer">
                  These coordinates are model predictions, not verified
                  ground-truth locations.
                </p>

                <div className="map-wrap">
                  <MapContainer
                    key={`${result.latitude}-${result.longitude}-${evaluation ? "evaluated" : "predicted"}`}
                    center={predictedPosition}
                    zoom={evaluation ? undefined : 17}
                    bounds={evaluation ? [predictedPosition, groundTruthPosition] : undefined}
                    boundsOptions={evaluation ? { padding: [35, 35] } : undefined}
                    scrollWheelZoom
                  >
                    <TileLayer
                      attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                      url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                    />
                    <Marker position={predictedPosition}>
                      <Popup>
                        <b>Predicted location</b>
                        <br />
                        {result.latitude.toFixed(6)}, {result.longitude.toFixed(6)}
                      </Popup>
                    </Marker>

                    {groundTruthPosition && (
                      <Marker position={groundTruthPosition}>
                        <Popup>
                          <b>Ground Truth location</b>
                          <br />
                          {evaluation.latitude.toFixed(6)}, {evaluation.longitude.toFixed(6)}
                        </Popup>
                      </Marker>
                    )}
                  </MapContainer>
                </div>

                <div className="map-legend">
                  <span><i className="legend-dot predicted-dot" /> Predicted position</span>
                  {evaluation && (
                    <span><i className="legend-dot truth-dot" /> Ground Truth</span>
                  )}
                </div>

 
              </>
            ) : (
              <div className="empty">
                <div className="empty-icon">
                  <MapPin size={30} />
                </div>
                <b>Your result will appear here</b>
                <span>
                  Upload an image and run the prediction to see its estimated
                  GPS coordinates on the map.
                </span>
              </div>
            )}
          </div>
        </section>

        <section className="model-section">
          <div className="section-title">
            <div>
              <span className="eyebrow">PROJECT OVERVIEW</span>
              <h2>About the model</h2>
            </div>
            <Cpu size={22} />
          </div>

          <div className="info-strip">
            <div>
              <b>CNN-Attention-LSTM</b>
              <span>Deep learning architecture</span>
            </div>
            <div>
              <b>Single RGB Image</b>
              <span>224 × 224 input image</span>
            </div>
            <div>
              <b>ResNet50</b>
              <span>Feature extraction backbone</span>
            </div>
            <div>
              <b>GPS Coordinates</b>
              <span>Latitude and longitude output</span>
            </div>
            <div>
              <b>Pittsburgh Dataset</b>
              <span>Street-level images</span>
            </div>
          </div>
        </section>

        



        <footer>
          GeoVision · Master's Research Project · Deep Learning-Based Visual
          Geolocation · Predictions are estimates, not verified addresses.
        </footer>
      </main>
    </div>
  );
}

