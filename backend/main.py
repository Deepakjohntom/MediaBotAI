
import json
import os
import time

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from google import genai
from google.genai import types
from urllib.parse import urlencode
from urllib.request import urlopen
from urllib.error import HTTPError, URLError

# Load environment variables
load_dotenv()

# Read Gemini API key
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY")

# Create Gemini client
client = None

if GEMINI_API_KEY:
    client = genai.Client(api_key=GEMINI_API_KEY)

# Create FastAPI application
app = FastAPI(
    title="MediBot API",
    description="AI Medical Chat Backend",
    version="1.0.0"
)

# Development CORS settings
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

class HistoryMessage(BaseModel):
    sender: str
    text: str


# Incoming chat request
class ChatRequest(BaseModel):
    question: str = Field(min_length=1, max_length=2000)
    history: list[HistoryMessage] = []


@app.get("/")
def home():
    return {
        "message": "Welcome to MediBot Backend!",
        "status": "Running successfully"
    }


@app.get("/health")
def health_check():
    return {
        "status": "healthy",
        "application": "MediBot"
    }


# Gemini AI chat endpoint
@app.post("/api/chat")
def chat(request: ChatRequest):

    if client is None:
        raise HTTPException(
            status_code=500,
            detail="Gemini API key is not configured."
        )

    try:
        recent_history = request.history[-10:]
        history_lines = []
        for item in recent_history:
            role = "User" if item.sender == "user" else "MediBot"
            text = item.text.strip()
            if text:
                history_lines.append(f"{role}: {text}")

        history_block = (
            "\n".join(history_lines)
            if history_lines
            else "No previous messages."
        )

        prompt = f"""
You are MediBot, an AI medical information assistant.

Follow these rules:
1. Always read the conversation history and give a connected, context-aware answer. If the user asks a follow-up question (like "what are its side effects?", "can children take it?", "what should I do next?"), directly connect your answer to the previous topic, symptoms, or medicine discussed.
2. Provide clear, simple, easy-to-understand general medical information using everyday language.
3. Structure your answer neatly with short paragraphs and bullet points (`- `) so it is easy to scan. Do NOT use `#`, `##`, `###` headings or single `*` italics.
4. Highlight key terms, section titles, or important takeaways using **bold** (`**text**`).
5. Highlight any urgent warnings, red-flag symptoms, or critical "when to seek emergency care / what NOT to do" advice using [RED]text[/RED]. Use [RED]...[/RED] only for truly important warnings or critical points so it stands out clearly.
6. Do not claim to diagnose a person.
7. Do not prescribe medicines or provide personalized dosages.
8. Explain when a user should consult a qualified healthcare professional.
9. If the user describes potentially life-threatening symptoms, wrap the emergency advice in [RED]...[/RED].
10. If you are uncertain, say so. Never invent medical facts.
11. Be calm, warm, respectful, and easy to understand.

Conversation history:
{history_block}

Current user question:
{request.question}
"""

        # Start measuring Gemini response time
        start_time = time.time()

        # Send request to Gemini
        response = client.models.generate_content(
            model="gemini-3.5-flash-lite",
            contents=prompt,
            config=types.GenerateContentConfig(
                temperature=0.3,
                max_output_tokens=800
            )
        )

        # Calculate response time
        gemini_time = round(time.time() - start_time, 2)

        print(
            f"Gemini response time: {gemini_time} seconds"
        )

        answer = response.text

        if not answer:
            raise HTTPException(
                status_code=502,
                detail="Gemini returned an empty response."
            )

        return {
            "question": request.question,
            "answer": answer,
            "sender": "bot",
            "gemini_time": gemini_time
        }

    except HTTPException:
        raise

    except Exception as error:
        error_message = str(error)

        # Hide API key in error messages
        if GEMINI_API_KEY:
            error_message = error_message.replace(
                GEMINI_API_KEY,
                "[REDACTED]"
            )

        print(
            f"Gemini Error: {type(error).__name__}: {error_message}"
        )

        raise HTTPException(
            status_code=502,
            detail="Unable to generate an AI response. Check backend terminal."
        )

# ==========================================
# MEDICINE INFORMATION API
# ==========================================

def _to_str_list(value):
    if isinstance(value, list):
        return [str(v).strip() for v in value if str(v).strip()]
    if isinstance(value, str) and value.strip():
        return [value.strip()]
    return []


def fetch_openfda_medicines(medicine_name: str):
    search_name = medicine_name.lower()

    if search_name == "paracetamol":
        search_name = "acetaminophen"

    search_query = (
        f'openfda.brand_name:"{search_name}" OR '
        f'openfda.generic_name:"{search_name}"'
    )

    params = urlencode({
        "search": search_query,
        "limit": 5
    })

    api_url = "https://api.fda.gov/drug/label.json?" + params

    try:
        with urlopen(api_url, timeout=15) as response:
            data = json.loads(response.read())
    except (HTTPError, URLError, TimeoutError):
        return []

    results = []
    seen = set()
    for item in data.get("results", []):
        fda = item.get("openfda", {})
        brand = fda.get("brand_name", [])
        generic = fda.get("generic_name", [])
        key = (
            brand[0].strip().lower() if brand else "",
            generic[0].strip().lower() if generic else "",
        )
        if key in seen:
            continue
        seen.add(key)

        results.append({
            "brand_name": brand,
            "generic_name": generic,
            "manufacturer": fda.get("manufacturer_name", []),
            "active_ingredient": item.get("active_ingredient", []),
            "purpose": item.get("purpose", []),
            "uses": item.get("indications_and_usage", []),
            "side_effects": item.get("adverse_reactions", []),
            "warnings": item.get("warnings", []),
            "precautions": item.get("warnings_and_cautions", []),
            "interactions": item.get("drug_interactions", []),
            "do_not_use": item.get("do_not_use", []),
            "source": "US FDA openFDA Drug Label Database"
        })

    return results


def fetch_indian_medicine_ai(medicine_name: str):
    if client is None:
        return []

    prompt = f"""
You are a medical reference assistant specializing in Indian pharmaceuticals (CDSCO / Indian brand & generic medicines).
Look up the medicine "{medicine_name}".

Return ONLY valid JSON with this exact structure:
{{
  "found": true,
  "brand_name": ["Brand name(s) in India"],
  "generic_name": ["Generic / salt composition with strength if standard"],
  "manufacturer": ["Common Indian manufacturer(s) if known"],
  "active_ingredient": ["Active ingredient(s)"],
  "purpose": ["Short therapeutic class / purpose"],
  "uses": ["Common medical uses in simple language"],
  "side_effects": ["Common side effects"],
  "warnings": ["Important safety warnings"],
  "precautions": ["Key precautions"],
  "interactions": ["Common drug or alcohol interactions"],
  "do_not_use": ["When not to use (contraindications)"]
}}

Rules:
- If "{medicine_name}" is not a real or recognized medicine, set "found": false and leave arrays empty.
- Keep each array item concise, clear, and easy to understand.
- Do not include personalized dosage instructions.
"""

    try:
        response = client.models.generate_content(
            model="gemini-3.5-flash-lite",
            contents=prompt,
            config=types.GenerateContentConfig(
                temperature=0.2,
                max_output_tokens=900,
                response_mime_type="application/json"
            )
        )
        data = json.loads(response.text or "{}")
        if not data.get("found"):
            return []

        return [{
            "brand_name": _to_str_list(data.get("brand_name")) or [medicine_name],
            "generic_name": _to_str_list(data.get("generic_name")),
            "manufacturer": _to_str_list(data.get("manufacturer")),
            "active_ingredient": _to_str_list(data.get("active_ingredient")),
            "purpose": _to_str_list(data.get("purpose")),
            "uses": _to_str_list(data.get("uses")),
            "side_effects": _to_str_list(data.get("side_effects")),
            "warnings": _to_str_list(data.get("warnings")),
            "precautions": _to_str_list(data.get("precautions")),
            "interactions": _to_str_list(data.get("interactions")),
            "do_not_use": _to_str_list(data.get("do_not_use")),
            "source": "Indian Medicine Guide (AI-assisted)"
        }]
    except Exception as error:
        print("Indian Medicine AI Fallback Error:", str(error))
        return []


@app.get("/api/medicines/{medicine_name}")
def search_medicine(medicine_name: str):

    # Validate medicine name
    medicine_name = medicine_name.strip()

    if not medicine_name or len(medicine_name) > 100:
        raise HTTPException(
            status_code=400,
            detail="Please enter a valid medicine name."
        )

    try:
        # 1. Try openFDA first
        results = fetch_openfda_medicines(medicine_name)

        # 2. Fallback to Indian medicine lookup via Gemini for Indian brands/generics
        if not results:
            results = fetch_indian_medicine_ai(medicine_name)

        if not results:
            raise HTTPException(
                status_code=404,
                detail="No matching medicine information was found."
            )

        return {
            "status": "success",
            "search": medicine_name,
            "count": len(results),
            "medicines": results
        }

    except HTTPException:
        raise

    except Exception as error:
        print("Medicine API Error:", str(error))

        raise HTTPException(
            status_code=500,
            detail="Unable to retrieve medicine information."
        )
