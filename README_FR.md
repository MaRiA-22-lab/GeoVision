# GeoVision — ViT-B/16 Visual Geolocation

## 1) Exporter le modèle depuis Kaggle

Dans le notebook Kaggle où `model_vit` et `train_df` sont disponibles, exécuter :

```python
import torch, os

# IMPORTANT : ces statistiques doivent être celles utilisées pendant
# l'entraînement du ViT pour normaliser les coordonnées GPS.
gps_mean_export = train_df[["latitude", "longitude"]].mean().to_numpy().tolist()
gps_std_export = train_df[["latitude", "longitude"]].std().to_numpy().tolist()

bundle = {
    "model_state_dict": model_vit.state_dict(),
    "gps_mean": gps_mean_export,
    "gps_std": gps_std_export,
}
torch.save(bundle, "/kaggle/working/vit_geolocation_bundle.pth")
print("Bundle saved.")
```

Télécharger `vit_geolocation_bundle.pth` depuis `/kaggle/working/` et le placer dans `backend/`.

**Important :** si le ViT a été entraîné avec d'autres statistiques GPS, utiliser exactement ces statistiques, pas en recalculer de nouvelles. Si `model_vit` n'est plus en mémoire, recharger le checkpoint ViT dans la même architecture avant de créer le bundle.

## 2) Installer les outils

Installer Python 3.10 ou 3.11 et Node.js LTS.

Ouvrir un terminal dans le dossier `backend` :

```bash
python -m venv .venv
```

Windows :
```bash
.venv\Scripts\activate
pip install -r requirements.txt
```

macOS/Linux :
```bash
source .venv/bin/activate
pip install -r requirements.txt
```

Lancer l'API :
```bash
uvicorn main:app --reload
```

L'API sera disponible sur http://127.0.0.1:8000
Documentation API : http://127.0.0.1:8000/docs

## 3) Lancer le frontend

Ouvrir un deuxième terminal dans `frontend` :

```bash
npm install
npm run dev
```

Ouvrir l'adresse affichée par Vite, généralement http://localhost:5173

## 4) Utilisation

1. Vérifier que le statut indique `Model ready`.
2. Importer une image JPG, PNG ou WEBP.
3. Cliquer sur `Predict location`.
4. Lire la latitude/longitude et consulter la carte.

## Notes importantes

- Le modèle utilisé est ViT-B/16 avec une tête de régression 768 → 512 → 2.
- Le backend suppose que la sortie du modèle est une paire de coordonnées GPS normalisées avec la moyenne et l'écart-type du train set.
- La transformation image est Resize 224×224 + normalisation ImageNet. Elle doit correspondre à celle utilisée pendant l'entraînement.
- Le modèle a été entraîné sur Pittsburgh : les prédictions ne doivent pas être présentées comme une géolocalisation mondiale.
- L'application affiche une estimation. Elle ne calcule pas une distance d'erreur sans coordonnées GPS réelles de l'image.
