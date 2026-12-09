# MediBot – AI Medical Chat

MediBot is a mobile AI medical information assistant built with **React Native (Expo)**, **Python FastAPI**, and the **Google Gemini API**. It provides easy-to-understand general medical information with conversation context, quick predefined questions, and a medicine information search tab (using US FDA openFDA with an Indian medicine guide fallback).

> **Disclaimer:** MediBot provides general medical information for educational purposes only. It does not diagnose conditions, prescribe medications, or replace professional medical care.

---

## Technology Stack

- **Frontend:** React Native, Expo (`~58.1.2`)
- **Backend:** Python, FastAPI, Uvicorn
- **AI Model:** Google Gemini API (`google-genai`)
- **Medicine Data:** US FDA openFDA Drug Label API + AI-assisted Indian medicine fallback

---

## Project Structure

```text
MediBot/
├── App.js                   # React Native (Expo) frontend
├── app.json                 # Expo configuration
├── package.json             # Frontend dependencies
├── .env.example             # Frontend environment variable template
├── render.yaml              # Render deployment blueprint for backend
└── backend/
    ├── main.py              # FastAPI server (/api/chat, /api/medicines/{name})
    ├── requirements.txt     # Python dependencies
    ├── test_gemini.py       # Quick Gemini API connection test
    └── .env.example         # Backend environment variable template
```

---

## Environment Variables

Never commit real `.env` files or API keys to GitHub.

### Backend (`backend/.env`)
Copy `backend/.env.example` to `backend/.env` and set your Gemini API key:
```env
GEMINI_API_KEY=your_gemini_api_key_here
```

### Frontend (`.env`, optional for local dev)
By default, `App.js` uses your local IP (`http://192.168.1.45:8000`) so Expo Go works immediately.
When connecting to a deployed backend, copy `.env.example` to `.env` in the root folder:
```env
EXPO_PUBLIC_API_URL=https://your-medibot-backend.onrender.com
```

---

## Backend Setup & Local Development

1. Open a terminal in `backend/`:
   ```bash
   cd backend
   ```
2. Create and activate a Python virtual environment:
   ```bash
   python -m venv venv
   # Windows PowerShell:
   .\venv\Scripts\Activate.ps1
   # macOS / Linux:
   source venv/bin/activate
   ```
3. Install dependencies:
   ```bash
   pip install -r requirements.txt
   ```
4. (Optional) Test Gemini API connectivity:
   ```bash
   python test_gemini.py
   ```
5. Start the FastAPI server:
   ```bash
   python -m uvicorn main:app --host 0.0.0.0 --port 8000
   ```
6. Verify the server is running by visiting `http://localhost:8000/health`.

---

## Frontend Setup & Local Development

1. Open a terminal in the project root (`MediBot/`):
   ```bash
   npm install
   ```
2. Make sure your phone (with **Expo Go**) and computer are on the **same Wi-Fi network**, and update the fallback IP in `App.js` if your computer's local IPv4 address changes.
3. Start Expo:
   ```bash
   npx expo start
   ```
4. Scan the QR code with the **Expo Go** app (Android/iOS).

---

## Deployment Overview

### Backend on Render
1. Push this repository to a **private** GitHub repository.
2. In [Render](https://render.com), create a **New Web Service** (or **Blueprint** using `render.yaml`) connected to your repository:
   - **Root Directory:** `backend`
   - **Build Command:** `pip install -r requirements.txt`
   - **Start Command:** `python -m uvicorn main:app --host 0.0.0.0 --port $PORT`
3. Add the environment variable `GEMINI_API_KEY` in the Render dashboard.
4. Once deployed, copy your Render HTTPS URL (for example, `https://medibot-backend.onrender.com`).

### Connecting the Frontend to Production
1. Set `EXPO_PUBLIC_API_URL` in `.env` (or in your EAS Build profile) to your Render HTTPS URL.
2. Restart Expo (`npx expo start -c`) or build your app with EAS.
