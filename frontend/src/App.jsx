import React, { useEffect, useRef, useState } from "react";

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
  AlertCircle,
  Navigation,
  Cpu,
  RefreshCw
} from "lucide-react";

// ============================================================
// 1. API CONFIGURATION
// ============================================================

const API = (
  import.meta.env.VITE_API_URL || "http://127.0.0.1:8765"
).replace(/\/+$/, "");

const MAX_FILE_SIZE = 10 * 1024 * 1024;

// ============================================================
// 2. MAIN COMPONENT
// ============================================================

export default function App() {
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState("");
  const [result, setResult] = useState(null);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const [apiStatus, setApiStatus] = useState("Checking API...");
  const [isDragging, setIsDragging] = useState(false);
  const [checkingAPI, setCheckingAPI] = useState(false);

  const fileInputRef = useRef(null);

  // ==========================================================
  // 3. CHECK BACKEND STATUS
  // ==========================================================

  async function checkAPI() {
    setCheckingAPI(true);

    try {
      const controller = new AbortController();

      const timeout = setTimeout(() => {
        controller.abort();
      }, 8000);

      const response = await fetch(`${API}/api/health`, {
        method: "GET",
        signal: controller.signal
      });

      clearTimeout(timeout);

      if (!response.ok) {
        throw new Error("Backend unavailable");
      }

      const data = await response.json();

      if (data.model_loaded) {
        setApiStatus(
          `Model ready · ${data.device || "available"}`
        );
      } else {
        setApiStatus("Model unavailable");
      }

    } catch (err) {
      setApiStatus("API offline — start the backend");
    } finally {
      setCheckingAPI(false);
    }
  }

  useEffect(() => {
    checkAPI();

    const interval = setInterval(() => {
      checkAPI();
    }, 15000);

    return () => clearInterval(interval);
  }, []);

  // ==========================================================
  // 4. CLEAN PREVIEW URL
  // ==========================================================

  useEffect(() => {
    return () => {
      if (preview) {
        URL.revokeObjectURL(preview);
      }
    };
  }, [preview]);

  // ==========================================================
  // 5. SELECT IMAGE
  // ==========================================================

  function selectFile(selectedFile) {
    if (!selectedFile) return;

    setError("");
    setResult(null);

    // Check image type
    const allowedTypes = [
      "image/jpeg",
      "image/png",
      "image/webp"
    ];

    if (!allowedTypes.includes(selectedFile.type)) {
      setError(
        "Invalid image format. Please select JPG, PNG or WEBP."
      );

      return;
    }

    // Check file size
    if (selectedFile.size > MAX_FILE_SIZE) {
      setError(
        "The image is too large. Please choose an image under 10 MB."
      );

      return;
    }

    setFile(selectedFile);

    const imageURL = URL.createObjectURL(selectedFile);
    setPreview(imageURL);

    // Reset previous result
    setResult(null);
  }

  // ==========================================================
  // 6. REMOVE IMAGE
  // ==========================================================

  function removeFile() {
    setFile(null);
    setPreview("");
    setResult(null);
    setError("");

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }

  // ==========================================================
  // 7. PREDICTION
  // ==========================================================

  async function predict() {
    if (!file || busy) return;

    setBusy(true);
    setError("");
    setResult(null);

    const formData = new FormData();

    // IMPORTANT:
    // The field name must match the FastAPI parameter.
    formData.append("image", file);

    try {
      const response = await fetch(`${API}/api/predict`, {
        method: "POST",
        body: formData
      });

      let data;

      try {
        data = await response.json();
      } catch {
        throw new Error(
          "The backend returned an invalid response."
        );
      }

      if (!response.ok) {
        throw new Error(
          typeof data.detail === "string"
            ? data.detail
            : "Prediction failed. Please try again."
        );
      }

      // Validate GPS coordinates
      const latitude = Number(data.latitude);
      const longitude = Number(data.longitude);

      if (
        !Number.isFinite(latitude) ||
        !Number.isFinite(longitude) ||
        latitude < -90 ||
        latitude > 90 ||
        longitude < -180 ||
        longitude > 180
      ) {
        throw new Error(
          "The API did not return valid GPS coordinates."
        );
      }

      // Save prediction
      setResult({
        ...data,
        latitude,
        longitude
      });

    } catch (err) {
      console.error("Prediction error:", err);

      if (
        err.name === "TypeError" ||
        err.message?.includes("Failed to fetch")
      ) {
        setError(
          `Cannot connect to the backend. Make sure FastAPI is running at ${API}`
        );
      } else {
        setError(
          err.message || "Could not complete the prediction."
        );
      }

    } finally {
      setBusy(false);
    }
  }

  // ==========================================================
  // 8. COPY COORDINATES
  // ==========================================================

  async function copyCoordinates() {
    if (!result) return;

    const coordinates =
      `${result.latitude.toFixed(6)}, ${result.longitude.toFixed(6)}`;

    try {
      await navigator.clipboard.writeText(coordinates);

      setError("");

    } catch {
      setError(
        "Could not copy automatically. Please select the coordinates manually."
      );
    }
  }

  // ==========================================================
  // 9. DRAG AND DROP
  // ==========================================================

  function handleDrop(event) {
    event.preventDefault();
    setIsDragging(false);

    const droppedFile = event.dataTransfer.files?.[0];

    selectFile(droppedFile);
  }

  // ==========================================================
  // 10. STATUS
  // ==========================================================

  const apiOnline = apiStatus.toLowerCase().includes("ready");

  const predictedPosition = result
    ? [result.latitude, result.longitude]
    : null;

  // ==========================================================
  // 11. USER INTERFACE
  // ==========================================================

  return (
    <div className="page">

      {/* HEADER */}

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

          <button
            type="button"
            className="status-refresh"
            onClick={checkAPI}
            disabled={checkingAPI}
            title="Check backend connection"
          >
            <RefreshCw
              size={14}
              className={checkingAPI ? "spin" : ""}
            />
          </button>

        </div>

      </header>

      <main>

        {/* HERO */}

        <section className="hero">

          <div className="eyebrow">
            MASTER'S PROJECT · COMPUTER VISION
          </div>

          <h1>Where was this photo taken?</h1>

          <p>
            Visual Geolocation Using Deep Learning.
            Upload a street-level RGB image and let our model
            estimate its geographic coordinates.
          </p>

        </section>

        {/* MAIN WORKSPACE */}

        <section className="workspace">

          {/* IMAGE UPLOAD */}

          <div className="panel upload-panel">

            <div className="panel-heading">

              <div>
                <span className="step">01</span>
                <h2>Upload an image</h2>
              </div>

              <ImageIcon size={20} />

            </div>

            {/* DROPZONE */}

            <div
              className={`dropzone ${isDragging ? "dragging" : ""}`}

              onDragOver={event => {
                event.preventDefault();
                setIsDragging(true);
              }}

              onDragLeave={() => {
                setIsDragging(false);
              }}

              onDrop={handleDrop}

              onClick={() => {
                fileInputRef.current?.click();
              }}

              role="button"
              tabIndex={0}

              onKeyDown={event => {
                if (
                  event.key === "Enter" ||
                  event.key === " "
                ) {
                  event.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
            >

              {preview ? (

                <img
                  src={preview}
                  alt="Selected image preview"
                  className="preview"
                />

              ) : (

                <div className="upload-prompt">

                  <div className="upload-icon">
                    <Upload size={26} />
                  </div>

                  <b>Drop your image here</b>

                  <span>or browse your files</span>

                  <small>
                    JPG · PNG · WEBP · MAX 10 MB
                  </small>

                </div>

              )}

              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={event => {
                  selectFile(event.target.files?.[0]);
                }}
                onClick={event => event.stopPropagation()}
                hidden
              />

            </div>

            {/* SELECTED FILE */}

            {file && (

              <div className="fileline">

                <span title={file.name}>
                  <ImageIcon size={14} />
                  {file.name}
                </span>

                <button
                  className="text-button"
                  onClick={removeFile}
                  type="button"
                >
                  <Trash2 size={14} />
                  Remove
                </button>

              </div>

            )}

            {/* PREDICTION BUTTON */}

            <button
              className="predict-button"
              disabled={!file || busy}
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

            {/* ERROR MESSAGE */}

            {error && (

              <div className="error">
                <AlertCircle size={16} />
                {error}
              </div>

            )}

            <p className="hint">
              For best results, use street-level photographs
              similar to the Pittsburgh training dataset.
            </p>

          </div>

          {/* PREDICTION RESULT */}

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

                {/* COORDINATES */}

                <div className="coordinates">

                  <div>
                    <span>LATITUDE</span>

                    <b>
                      {result.latitude.toFixed(6)}°
                    </b>
                  </div>

                  <div>
                    <span>LONGITUDE</span>

                    <b>
                      {result.longitude.toFixed(6)}°
                    </b>
                  </div>

                </div>

                {/* ACTIONS */}

                <div className="coordinate-actions">

                  <button
                    type="button"
                    className="secondary-button"
                    onClick={copyCoordinates}
                  >
                    <Copy size={15} />
                    Copy coordinates
                  </button>

                  <a
                    className="secondary-button"
                    href={
                      `https://www.google.com/maps?q=${result.latitude},${result.longitude}`
                    }
                    target="_blank"
                    rel="noreferrer"
                  >
                    <ExternalLink size={15} />
                    Google Maps
                  </a>

                </div>

                <p className="prediction-disclaimer">
                  These coordinates are model predictions,
                  not verified ground-truth locations.
                </p>

                {/* MAP */}

                <div className="map-wrap">

                  <MapContainer
                    key={`${result.latitude}-${result.longitude}`}
                    center={predictedPosition}
                    zoom={17}
                    scrollWheelZoom={true}
                    style={{
                      height: "100%",
                      width: "100%"
                    }}
                  >

                    <TileLayer
                      attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                      url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                    />

                    <Marker position={predictedPosition}>

                      <Popup>

                        <b>Predicted location</b>

                        <br />

                        {result.latitude.toFixed(6)},
                        {" "}
                        {result.longitude.toFixed(6)}

                      </Popup>

                    </Marker>

                  </MapContainer>

                </div>

                {/* MAP LEGEND */}

                <div className="map-legend">

                  <span>
                    <i className="legend-dot predicted-dot" />
                    Predicted position
                  </span>

                </div>
              </>

            ) : (

              <div className="empty">

                <div className="empty-icon">
                  <MapPin size={30} />
                </div>

                <b>Your result will appear here</b>

                <span>
                  Upload an image and run the prediction
                  to see its estimated GPS coordinates on the map.
                </span>

              </div>

            )}

          </div>

        </section>

        {/* MODEL INFORMATION */}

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

        {/* FOOTER */}

        <footer>
          GeoVision · Master's Research Project ·
          Deep Learning-Based Visual Geolocation ·
          Predictions are estimates, not verified addresses.
        </footer>

      </main>

    </div>
  );
}
