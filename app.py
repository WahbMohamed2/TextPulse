#!/usr/bin/env python
# coding: utf-8

import ast
import base64
import io
import os
import shutil
import uuid

from PIL import Image, ImageDraw, ImageFont
from fastapi import FastAPI, UploadFile, File, Form, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from openai import OpenAI
from dotenv import load_dotenv
import uvicorn

load_dotenv()

# ─────────────────────────────────────────────
# Config
# ─────────────────────────────────────────────
OPENROUTER_API_KEY = os.getenv("OPENROUTER_API_KEY")
if not OPENROUTER_API_KEY:
    raise RuntimeError("OPENROUTER_API_KEY is not set in your .env file")

# Best free vision model on OpenRouter for OCR
MODEL_ID = "qwen/qwen2.5-vl-72b-instruct"

client = OpenAI(
    api_key=OPENROUTER_API_KEY,
    base_url="https://openrouter.ai/api/v1",
)

TEMP_DIR = "temp_images"
os.makedirs(TEMP_DIR, exist_ok=True)

# ─────────────────────────────────────────────
# App setup
# ─────────────────────────────────────────────
app = FastAPI(title="Qwen 2.5 OCR API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ─────────────────────────────────────────────
# Helper functions
# ─────────────────────────────────────────────
def parse_json(json_output: str) -> str:
    """Strip markdown fencing from JSON output."""
    lines = json_output.splitlines()
    for i, line in enumerate(lines):
        if line.strip() == "```json":
            json_output = "\n".join(lines[i + 1:])
            json_output = json_output.split("```")[0]
            break
    return json_output.strip()


def encode_image_to_base64(image_path: str) -> str:
    with open(image_path, "rb") as f:
        return base64.b64encode(f.read()).decode("utf-8")


def run_inference(image_path: str, prompt: str, sys_prompt: str = "You are a helpful assistant.") -> str:
    """Call OpenRouter vision API with the image and prompt."""
    b64 = encode_image_to_base64(image_path)

    response = client.chat.completions.create(
        model=MODEL_ID,
        messages=[
            {"role": "system", "content": sys_prompt},
            {
                "role": "user",
                "content": [
                    {
                        "type": "image_url",
                        "image_url": {
                            "url": f"data:image/jpeg;base64,{b64}"
                        },
                    },
                    {"type": "text", "text": prompt},
                ],
            },
        ],
        max_tokens=4096,
    )
    return response.choices[0].message.content


def draw_bounding_boxes(image_path: str, bounding_boxes_raw: str,
                        input_width: int, input_height: int) -> str:
    """Draw bounding boxes on image, return base64-encoded result."""
    img = Image.open(image_path).convert("RGB")
    width, height = img.size
    draw = ImageDraw.Draw(img)

    cleaned = parse_json(bounding_boxes_raw)

    try:
        font = ImageFont.truetype("NotoSansCJK-Regular.ttc", size=10)
    except Exception:
        font = ImageFont.load_default()

    try:
        boxes = ast.literal_eval(cleaned)
    except Exception:
        return encode_image_to_base64(image_path)

    for bounding_box in boxes:
        color = "#00f5d4"

        x1 = int(bounding_box["bbox_2d"][0] / input_width * width)
        y1 = int(bounding_box["bbox_2d"][1] / input_height * height)
        x2 = int(bounding_box["bbox_2d"][2] / input_width * width)
        y2 = int(bounding_box["bbox_2d"][3] / input_height * height)

        if x1 > x2:
            x1, x2 = x2, x1
        if y1 > y2:
            y1, y2 = y2, y1

        draw.rectangle(((x1, y1), (x2, y2)), outline=color, width=2)

        if "text_content" in bounding_box:
            draw.text((x1, y2 + 2), bounding_box["text_content"], fill=color, font=font)

    buffer = io.BytesIO()
    img.save(buffer, format="JPEG", quality=90)
    return base64.b64encode(buffer.getvalue()).decode("utf-8")


def save_upload(upload: UploadFile) -> str:
    """Save uploaded file to temp dir, return path."""
    ext = os.path.splitext(upload.filename)[-1].lower() or ".jpg"
    temp_path = os.path.join(TEMP_DIR, f"{uuid.uuid4().hex}{ext}")
    with open(temp_path, "wb") as f:
        shutil.copyfileobj(upload.file, f)
    img = Image.open(temp_path)
    if img.mode == "RGBA":
        img = img.convert("RGB")
        img.save(temp_path)
    return temp_path


# ─────────────────────────────────────────────
# Routes
# ─────────────────────────────────────────────
@app.get("/")
def health():
    return {"status": "ok", "model": MODEL_ID, "provider": "OpenRouter"}


@app.post("/run_ocr")
async def run_ocr(
    image: UploadFile = File(...),
    mode: str = Form(...),  # "full_page" | "text_spotting"
):
    if mode not in ("full_page", "text_spotting"):
        raise HTTPException(status_code=400, detail="mode must be 'full_page' or 'text_spotting'")

    temp_path = save_upload(image)

    try:
        if mode == "full_page":
            prompt = (
                "Please output only the text content from the image "
                "without any additional descriptions or formatting."
            )
            result = run_inference(temp_path, prompt)
            return JSONResponse({"mode": "full_page", "text": result})

        else:  # text_spotting
            prompt = (
                "Detect all text in the image at line level. "
                "Return ONLY a JSON array where each element has keys: "
                "'bbox_2d' (array of [x1, y1, x2, y2] in image pixel coordinates) "
                "and 'text_content' (string). No extra explanation."
            )
            result = run_inference(temp_path, prompt)

            img = Image.open(temp_path)
            input_width, input_height = img.size

            annotated_b64 = draw_bounding_boxes(temp_path, result, input_width, input_height)
            cleaned_json = parse_json(result)

            try:
                boxes = ast.literal_eval(cleaned_json)
            except Exception:
                boxes = []

            return JSONResponse({
                "mode": "text_spotting",
                "boxes": boxes,
                "annotated_image": annotated_b64,
                "input_width": input_width,
                "input_height": input_height,
            })

    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

    finally:
        try:
            os.remove(temp_path)
        except Exception:
            pass


# ─────────────────────────────────────────────
# Entry point
# ─────────────────────────────────────────────
if __name__ == "__main__":
    uvicorn.run("app:app", host="0.0.0.0", port=8000, reload=False)