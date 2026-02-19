# TextPulse — AI-Powered OCR

Extract and detect text from images using Qwen2.5-VL-72B via OpenRouter, with a sleek neural noir frontend.

![TextPulse](https://img.shields.io/badge/AI-Qwen2.5--VL--72B-00f5d4?style=for-the-badge)
![FastAPI](https://img.shields.io/badge/Backend-FastAPI-009688?style=for-the-badge)
![React](https://img.shields.io/badge/Frontend-React%20+%20Vite-61dafb?style=for-the-badge)

---

## Features

- **Full Page OCR** — Extract all text from any image with a typewriter reveal effect
- **Text Spotting** — Detect text regions and draw bounding boxes with animated canvas rendering
- **Neural Noir UI** — Dark, atmospheric interface built for ML researchers
- **Cloud-powered** — Uses Qwen2.5-VL-72B via OpenRouter API (no GPU required)

---

## Tech Stack

| Layer | Tech |
|-------|------|
| Frontend | React + TypeScript + Vite |
| Backend | Python + FastAPI |
| AI Model | Qwen2.5-VL-72B (OpenRouter) |
| Styling | Custom CSS (Neural Noir theme) |

---

## Getting Started

### Prerequisites
- Python 3.10+
- Node.js 18+
- [OpenRouter API key](https://openrouter.ai) (free)

### 1. Clone the repo
```bash
git clone https://github.com/yourusername/textpulse.git
cd textpulse
```

### 2. Set up the backend
```bash
# Create and activate virtual environment
python -m venv venv

# Windows
venv\Scripts\activate
# Mac/Linux
source venv/bin/activate

# Install dependencies
pip install -r requirements.txt
```

### 3. Configure environment variables
Create a `.env` file in the project root:
```env
OPENROUTER_API_KEY=your_openrouter_api_key_here
```

### 4. Set up the frontend
```bash
npm install
```

---

## Running Locally

You need two terminals running simultaneously:

**Terminal 1 — Backend:**
```bash
venv\Scripts\activate  # or source venv/bin/activate on Mac/Linux
python app.py
# Running at http://localhost:8000
```

**Terminal 2 — Frontend:**
```bash
npm run dev
# Running at http://localhost:5173
```

Open [http://localhost:5173](http://localhost:5173) in your browser.

---

## Deployment

### Backend — Railway
1. Push repo to GitHub
2. Go to [railway.app](https://railway.app) → New Project → Deploy from GitHub
3. Add environment variable: `OPENROUTER_API_KEY`
4. Railway auto-detects Python and deploys
5. Copy your Railway public URL

### Frontend — Vercel
1. Update the API URL in `src/App.tsx`:
```ts
const response = await fetch('https://your-app.railway.app/run_ocr', {
```
2. Go to [vercel.com](https://vercel.com) → New Project → Import from GitHub
3. Vercel auto-detects Vite and deploys

---

## API Reference

### POST /run_ocr
Runs OCR on an uploaded image.

**Request:** `multipart/form-data`

| Field | Type | Values |
|-------|------|--------|
| `image` | File | JPG, PNG |
| `mode` | String | `full_page` or `text_spotting` |

**Response (full_page):**
```json
{
  "mode": "full_page",
  "text": "Extracted text content..."
}
```

**Response (text_spotting):**
```json
{
  "mode": "text_spotting",
  "boxes": [
    { "bbox_2d": [x1, y1, x2, y2], "text_content": "Hello" }
  ],
  "annotated_image": "<base64 JPEG>",
  "input_width": 1024,
  "input_height": 768
}
```

### GET /
Health check.
```json
{ "status": "ok", "model": "qwen/qwen2.5-vl-72b-instruct", "provider": "OpenRouter" }
```

---

## Project Structure

```
textpulse/
├── app.py              # FastAPI backend
├── requirements.txt    # Python dependencies
├── .env                # API keys (never commit this)
├── .gitignore
├── README.md
├── src/
│   ├── App.tsx         # Main React component
│   └── ...
├── index.html
├── package.json
└── vite.config.ts
```

---

## Important Notes

- Never commit your `.env` file — it is already in `.gitignore`
- The free OpenRouter tier has rate limits — for heavy usage consider a paid plan
- The `temp_images/` folder is created automatically and cleaned up after each request

---

## License

MIT License — feel free to use, modify, and distribute.

---

Built with TextPulse

---

## Screenshots

![Quran Text OCR](assets/QuranText.jpg)

![Full Page OCR](assets/randomtext.jpg)

![Text Spotting](assets/textSpotting.jpg)

![Medical Content OCR](assets/medical_content.jpg)
