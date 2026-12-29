# GeoVision – Visual Geolocation Using Deep Learning

**GeoVision** is a Deep Learning application that predicts the geographical location (latitude and longitude) of a street-level image using Computer Vision techniques.

The project explores different Convolutional Neural Network architectures and attention mechanisms to estimate the geographical coordinates of an image. A web application allows users to upload an image and visualize the predicted location on an interactive map.

<p align="center">
  <a href="https://geovision-gps.netlify.app">
    <strong>🚀 Live Demo – Try GeoVision</strong>
  </a>
</p>

---

## 1. Project Overview

Visual geolocation is the task of estimating the geographical location where an image was captured based on its visual content.

GeoVision addresses this problem using Deep Learning models trained on street-level images. The system learns visual patterns such as buildings, roads, urban structures, and environmental characteristics to estimate geographical coordinates.

**Main objective:** Develop and deploy a visual geolocation system capable of predicting the latitude and longitude of a location from a single RGB street-view image.

### Key Features

- Upload a street-level image.
- Predict geographical coordinates (latitude and longitude).
- Visualize the predicted location on an interactive map.
- Open the predicted location directly in Google Maps.
- Use a Deep Learning model based on CNN, Attention, and LSTM.

---

## 2. Dataset

The project uses the **UCF Street View dataset**, focusing on the selected Pittsburgh subset.

The final experimental dataset contains:

| Characteristic | Description |
|---|---|
| Selected images | 8,796 RGB images |
| Geographic locations | 2,199 placemarks |
| Views per location | 4 |
| Image resolution | 1280 × 1024 |
| Selected area | Pittsburgh, USA |
| Input format | RGB |

Each geographic location is represented by four street-level views.

The dataset was processed to prepare the images and their corresponding geographical coordinates for model training and evaluation.

### Preprocessing

The preprocessing pipeline includes:

- Selection of the four RGB views.
- Image resizing to 224 × 224 pixels.
- Image normalization using ImageNet statistics.
- Geographic coordinate preparation.
- Train, validation, and test splitting.
- Duplicate-aware data splitting to reduce data leakage.

---

## 3. Model Architectures

Several Deep Learning architectures were explored and evaluated.

### A. CNN Baselines

Two CNN-based models were investigated:

- ResNet50
- EfficientNet-B0

These models extract visual features from street-level images and use regression layers to estimate geographical coordinates.

### B. Multi-View CNN–Attention–LSTM

This architecture uses four images representing different views of the same geographical location.

**Architecture pipeline:**

1. CNN / ResNet50 – Extract visual features from each image.
2. Attention Mechanism – Assign importance weights to the different views.
3. LSTM – Integrate the sequence of visual representations.
4. Regression Head – Predict latitude and longitude.

**Test results:**

| Metric | Result |
|---|---:|
| Mean Error | 83.38 m |
| Median Error | 48.57 m |
| Accuracy within 100 m | 81.73% |
| Accuracy within 250 m | 93.19% |
| Accuracy within 500 m | 97.83% |
| Accuracy within 1 km | 100% |

### C. Single-Image CNN–Attention–LSTM

The final deployed architecture is designed to predict the geographical location from **one image only**.

**Architecture pipeline:**

1. ResNet50 – Extract deep visual features.
2. Spatial Attention – Focus on informative regions of the image.
3. LSTM – Process the learned visual representation.
4. Regression Head – Estimate latitude and longitude.

Unlike the Multi-View architecture, this model requires only one image during inference, making it more suitable for a user-facing web application.

**Test results:**

| Metric | Result |
|---|---:|
| Mean Error | 119.73 m |
| Median Error | 72.87 m |
| Accuracy within 100 m | 62.20% |
| Accuracy within 250 m | 88.79% |
| Accuracy within 500 m | 97.12% |
| Accuracy within 1 km | 99.70% |

---

## 4. Experimental Results

The models were evaluated using geographical distance between predicted and ground-truth coordinates.

The Haversine formula was used to calculate the distance in meters between two geographical points.

### Model Comparison

| Model | Mean Error |
|---|---:|
| ResNet50 | 156.17 m |
| EfficientNet-B0 | 162.94 m |
| Multi-View CNN–Attention–LSTM | 83.38 m |
| Single-Image CNN–Attention–LSTM | 119.73 m |

### Why Single-Image for Deployment?

Although the Multi-View architecture achieved better localization accuracy, it requires four images of the same location.

The Single-Image architecture was selected for deployment because it offers a more practical user experience:

- Only one image is required.
- No need to collect multiple views.
- Simpler inference workflow.
- More convenient for real-world use.
- Easier integration into a public web application.

This represents a trade-off between localization accuracy and practical usability.

---

## 5. Web Application

GeoVision includes a web interface that connects the trained Deep Learning model to an interactive geolocation application.

## Application Demo

The following screenshot shows the GeoVision application after uploading an image and generating a geographical location prediction.

![GeoVision Application Demo](geovision-demo.jpg)

**Live Demo:** https://geovision-gps.netlify.app


### Application Workflow

1. The user uploads a street-level image.
2. The frontend sends the image to the prediction backend.
3. The Deep Learning model processes the image.
4. The system returns the predicted latitude and longitude.
5. The application displays the predicted location on a map.

### Deployment Architecture

| Component | Technology | Hosting |
|---|---|---|
| Frontend | React + Vite | Netlify |
| Interactive Map | Leaflet / React-Leaflet | Netlify |
| Backend API | Gradio | Hugging Face Spaces |
| Model | PyTorch | Hugging Face |
| Image Processing | Pillow / Torchvision | Hugging Face |

### Live Application

**Frontend:** https://geovision-gps.netlify.app

**Backend Space:** https://huggingface.co/spaces/Mariaelmrabet/geovision-backend

**Model Repository:** https://huggingface.co/Mariaelmrabet/geovision-single-image

---

## 6. Technologies Used

### Programming Languages
- Python
- JavaScript

### Deep Learning & Computer Vision
- PyTorch
- Torchvision
- ResNet50
- EfficientNet-B0
- CNN
- Attention Mechanisms
- LSTM

### Data Processing
- NumPy
- Pandas
- Pillow

### Web Development
- React
- Vite
- Leaflet
- React-Leaflet
- Gradio

### Deployment & Version Control
- Git
- GitHub
- Netlify
- Hugging Face Spaces

---

## 7. Repository

**GitHub:** https://github.com/MaRiA-22-lab/GeoVision

The trained model checkpoint is hosted separately on Hugging Face to avoid including a large model file in the GitHub repository.

---

## 8. Limitations and Future Work

### Current Limitations

- The model is trained and evaluated on a selected geographical area in Pittsburgh.
- Predictions outside the training region may be less reliable.
- Localization performance depends on the visual similarity between the input image and the training data.
- The public backend uses Hugging Face ZeroGPU, which has limited free computational resources and may experience queueing or availability constraints.

### Future Improvements

- Expand the dataset to additional cities and geographical regions.
- Explore Vision Transformers and other advanced architectures.
- Improve generalization to unseen locations.
- Optimize inference time and computational efficiency.
- Explore more robust multi-modal geolocation approaches.

---

## 9. Conclusion

GeoVision demonstrates how Deep Learning and Computer Vision can be applied to visual geographical localization.

By exploring CNN-based feature extraction, attention mechanisms, and LSTM architectures, the project investigates the relationship between visual representations and geographical coordinates.

The final application provides an accessible interface for predicting and visualizing geographical locations from a single street-level image.

**GeoVision combines Deep Learning research with practical web deployment.**

---

<p align="center">
  <strong>Developed as part of the Master's program in Artificial Intelligence and Optimal Decision Systems (IASDO).</strong>
</p>

## 🎓 Project Presentation

Explore the complete interactive presentation of GeoVision:

<p align="center">
  <a href="https://eclectic-panda-726461.netlify.app/">
    <strong>View the Interactive Presentation</strong>
  </a>
</p>

## 🎓 Project Presentation

<p align="center">
  <a href="https://eclectic-panda-726461.netlify.app/">
    <img src="presentation.jpg" alt="GeoVision Master Presentation" width="850">
  </a>
</p>

<p align="center">
  <em>Click on the image to explore the full interactive presentation.</em>
</p>

