
import React, { useEffect, useRef, useState } from "react";

import { Client, handle_file } from "@gradio/client";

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
// 1. HUGGING FACE CONFIGURATION
// ============================================================

const SPACE_ID = "Mariaelmrabet/geovision-backend";
const API_ENDPOINT = "/predict_location";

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

  const [apiStatus, setApiStatus] = useState(
    "Connecting to Hugging Face..."
  );

  const [isDragging, setIsDragging] = useState(false);
  const [checkingAPI, setCheckingAPI] = useState(false);

  const fileInputRef = useRef(null);
  const clientRef = useRef(null);

  // ==========================================================
  // 3. CONNECT TO HUGGING FACE SPACE
  // ==========================================================

  async function checkAPI() {
    if (checkingAPI) return;

    setCheckingAPI(true);

    try {
      if (!clientRef.current) {
        clientRef.current = await Client.connect(SPACE_ID);
      }

      setApiStatus("Connected · Hugging Face Space");

    } catch (err) {
      console.error("Hugging Face connection error:", err);

      clientRef.current = null;

      setApiStatus("Space unavailable · Try again");
    } finally {
      setCheckingAPI(false);
    }
  }

  useEffect(() => {
    checkAPI();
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

    if (selectedFile.size > MAX_FILE_SIZE) {
      setError(
        "The image is too large. Please choose an image under 10 MB."
      );

      return;
    }

    setFile(selectedFile);

    const imageURL = URL.createObjectURL(selectedFile);
    setPreview(imageURL);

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
  // 7. PREDICTION USING GRADIO API
  // ==========================================================

  async function predict() {
    if (!file || busy) return;

    setBusy(true);
    setError("");
    setResult(null);

    try {
      // Connect to Hugging Face if not already connected
      if (!clientRef.current) {
        setApiStatus("Connecting to Hugging Face...");

        clientRef.current = await Client.connect(SPACE_ID);
      }

      setApiStatus("Connected · Sending image...");

      // Convert the uploaded image into a Gradio file input
      const imageInput = handle_file(file);

      // Call the Gradio prediction endpoint
      const response = await clientRef.current.predict(
        API_ENDPOINT,
        [imageInput]
      );

      console.log("Gradio response:", response);

      // Gradio returns two outputs:
      // 1. Prediction Markdown
      // 2. Google Maps HTML

      const predictionText = response?.data?.[0];

      if (typeof predictionText !== "string") {
        throw new Error(
          "The Hugging Face API returned an unexpected response."
        );
      }

      // Extract latitude and longitude from the Markdown output
      const coordinates = predictionText.match(
        /-?\d+(?:\.\d+)?/g
      );

      if (!coordinates || coordinates.length < 2) {
        throw new Error(
          "Could not extract GPS coordinates from the prediction."
        );
      }

      const latitude = Number(coordinates[0]);
      const longitude = Number(coordinates[1]);

      // Validate GPS coordinates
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
        latitude,
        longitude,
        device: "ZeroGPU (CUDA)",
        model: "Single-Image CNN-Attention-LSTM"
      });

      setApiStatus("Connected · Model ready");

    } catch (err) {
      console.error("Prediction error:", err);

      const message = err?.message || "";

      if (
        message.toLowerCase().includes("fetch") ||
        message.toLowerCase().includes("network") ||
        message.toLowerCase().includes("connect")
      ) {
        clientRef.current = null;

        setApiStatus("Connection problem");

        setError(
          "Cannot connect to Hugging Face. Please check your internet connection and try again."
        );

      } else {
        setError(
          message || "Could not complete the prediction."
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

  const apiOnline = apiStatus.toLowerCase().includes("connected");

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
