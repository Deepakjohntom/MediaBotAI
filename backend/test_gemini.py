
import os
from dotenv import load_dotenv
from google import genai

load_dotenv()

api_key = os.getenv("GEMINI_API_KEY")

if not api_key:
    print("ERROR: API key not found")
    raise SystemExit(1)

try:
    client = genai.Client(api_key=api_key)

    response = client.models.generate_content(
        model="gemini-3.5-flash-lite",
        contents="Reply with exactly: Hello MediBot!"
    )

    print("\nGemini response:")
    print(response.text)

except Exception as error:
    error_message = str(error).replace(api_key, "[REDACTED]")

    print("\nGemini generation failed:")
    print(type(error).__name__)
    print(error_message)
