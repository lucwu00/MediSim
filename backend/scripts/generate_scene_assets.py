"""Generate photorealistic MediSim scene assets with the OpenAI Images API.

Run once from the backend folder (uses OPENAI_API_KEY from backend/.env):

    python scripts/generate_scene_assets.py            # generate missing assets
    python scripts/generate_scene_assets.py --force    # regenerate everything
    python scripts/generate_scene_assets.py --only examiner patient_male

Images are written to frontend/public/scene/. The frontend uses them automatically;
any missing asset falls back to the built-in illustrated scene. All people are fictional.
"""
import argparse
import base64
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from app import config  # noqa: E402

from openai import OpenAI  # noqa: E402

OUT = ROOT.parent / "frontend" / "public" / "scene"

STYLE = ("Photorealistic, natural soft clinical lighting from a window on the left, shot on a 35mm lens at eye level, "
         "realistic skin texture, high detail, no text, no watermark, no logos.")
CUTOUT = "Isolated subject on a fully transparent background, no floor shadow, no border."
HAND = ("First-person point of view of a medical student's own hands entering the frame from the bottom edge, "
        "wearing a plain navy scrub sleeve, bare clean hands with short nails. " + CUTOUT + " " + STYLE)

ASSETS = {
    "room": ("1536x1024", "opaque",
             "Empty modern hospital clinical examination room seen from the doorway at standing eye level, first-person view. "
             "Pale grey-white walls, a teal privacy curtain pulled open on a ceiling rail on the left, a wall-mounted vital signs "
             "monitor and an alcohol hand-rub dispenser on the back wall, a small sink, a window with blinds. The centre and "
             "left of the floor are clear (no bed, no chairs, no people). Calm, clean, Singapore public hospital. " + STYLE),
    "patient_male": ("1024x1536", "transparent",
                     "A fictional 64-year-old East Asian man sitting upright on the edge of a hospital examination bed with a white "
                     "sheet, wearing a light blue patient gown, hands resting on his knees, looking directly at the camera with a "
                     "slightly anxious, mildly breathless expression, lips slightly parted. The whole bed and the man are visible. "
                     + CUTOUT + " " + STYLE),
    "patient_female": ("1024x1536", "transparent",
                       "A fictional 70-year-old Malay woman sitting upright on the edge of a hospital examination bed with a white "
                       "sheet, wearing a light blue patient gown, hands resting in her lap, looking directly at the camera with a "
                       "slightly worried expression. The whole bed and the woman are visible. " + CUTOUT + " " + STYLE),
    "examiner": ("1024x1536", "transparent",
                 "A fictional female doctor in her early 40s, Singaporean Chinese, wearing a white coat over navy scrubs, a "
                 "stethoscope around her neck and holding a clipboard, standing and facing the camera with a calm, professional, "
                 "neutral expression. Visible from the knees up. " + CUTOUT + " " + STYLE),
    "hand_hand_hygiene": ("1024x1024", "transparent", "Both hands rubbing clear alcohol hand gel between the palms. " + HAND),
    "hand_auscultation": ("1024x1024", "transparent",
                          "Right hand reaching forward and upward holding the diaphragm of a stethoscope, the tubing curling back "
                          "out of frame. " + HAND),
    "hand_palpation": ("1024x1024", "transparent",
                       "Both hands reaching forward with palms flat and fingers spread, thumbs almost touching, as if placed on a "
                       "patient's chest to assess chest expansion. " + HAND),
    "hand_percussion": ("1024x1024", "transparent",
                        "Left hand reaching forward with the middle finger extended flat, and the right middle finger flexed and "
                        "about to tap on it, demonstrating chest percussion. " + HAND),
    "hand_pulse": ("1024x1024", "transparent",
                   "Right hand reaching forward with index and middle fingers extended together, as if feeling a radial pulse. "
                   + HAND),
    "hand_blood_pressure": ("1024x1024", "transparent",
                            "Hands holding a manual sphygmomanometer: the grey blood pressure cuff with tubing and the rubber "
                            "inflation bulb in the right hand. " + HAND),
    "hand_inspection": ("1024x1024", "transparent", "Right hand holding a small medical pen torch, switched on, pointing forward. " + HAND),
    "hand_positioning": ("1024x1024", "transparent",
                         "Right hand open with palm up, gesturing gently upward as if inviting a patient to sit up at 45 degrees. "
                         + HAND),
    "hand_gloves": ("1024x1024", "transparent", "Hands pulling on a pair of blue nitrile examination gloves, one glove half on. " + HAND),
    "hand_oxygen_saturation": ("1024x1024", "transparent",
                               "Right hand reaching forward holding a small white fingertip pulse oximeter clip, display glowing. " + HAND),
    "hand_temperature": ("1024x1024", "transparent",
                         "Right hand reaching forward holding a white digital ear (tympanic) thermometer. " + HAND),
    "hand_chest_expansion": ("1024x1024", "transparent",
                             "Both hands reaching forward, palms flat with fingers spread wide, thumbs extended and almost touching "
                             "in the midline, as when assessing chest expansion on a patient's lower ribcage. " + HAND),
}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--force", action="store_true")
    ap.add_argument("--only", nargs="*")
    ap.add_argument("--quality", default="high", choices=["low", "medium", "high"])
    args = ap.parse_args()
    if not config.OPENAI_API_KEY:
        sys.exit("OPENAI_API_KEY is not set in backend/.env")
    OUT.mkdir(parents=True, exist_ok=True)
    client = OpenAI(api_key=config.OPENAI_API_KEY, timeout=300)
    names = args.only or list(ASSETS)
    for name in names:
        size, background, prompt = ASSETS[name]
        path = OUT / f"{name}.png"
        if path.exists() and not args.force:
            print(f"skip   {name} (exists)")
            continue
        print(f"create {name} ({size}, {background}) ...", flush=True)
        try:
            r = client.images.generate(model=config.IMAGE_MODEL, prompt=prompt, size=size, quality=args.quality,
                                       background=background, output_format="png", n=1)
            path.write_bytes(base64.b64decode(r.data[0].b64_json))
            print(f"saved  {path.relative_to(ROOT.parent)}")
        except Exception as e:  # keep going; the UI falls back per asset
            print(f"FAILED {name}: {e}")
    print("\nDone. Restart or refresh the frontend to see the photorealistic scene.")


if __name__ == "__main__":
    main()
