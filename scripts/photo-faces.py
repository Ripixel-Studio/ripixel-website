#!/usr/bin/env python3
"""Where the faces are in a set of photos: how many, and their boxes, so the people reels
(tasks/fitness-year-people.mjs) can choose group photos and crop to the people in them.

It only DETECTS faces (YuNet, MIT licence, scripts/models/). It never recognises anyone:
no embeddings, no matching one photo to another, nothing that says who is who.

  photo-faces.py < list.txt > faces.json      one image path per line -> {path: {w, h, faces: [[x, y, w, h], ...]}}

Boxes are fractions of the upright image. Needs onnxruntime, numpy and Pillow: the box's
~/jarvis/.venv has them (the build finds it, or $FACES_PYTHON).
"""
import json
import os
import sys
from concurrent.futures import ProcessPoolExecutor

import numpy as np
import onnxruntime as ort
from PIL import Image, ImageOps

MODEL = os.path.join(os.path.dirname(os.path.abspath(__file__)), "models", "face_detection_yunet_2023mar.onnx")
SIDE = 640
session = None


def start():
    global session
    opts = ort.SessionOptions()
    opts.intra_op_num_threads = 1
    session = ort.InferenceSession(MODEL, opts)


def detect(img, threshold):
    w, h = img.size
    k = SIDE / max(w, h)
    small = np.asarray(img.resize((max(1, int(w * k)), max(1, int(h * k)))))[:, :, ::-1]
    canvas = np.zeros((SIDE, SIDE, 3), np.float32)
    canvas[: small.shape[0], : small.shape[1]] = small
    out = dict(zip([o.name for o in session.get_outputs()], session.run(None, {"input": canvas.transpose(2, 0, 1)[None]})))
    found = []
    for stride in (8, 16, 32):
        n = SIDE // stride
        score = np.sqrt(np.clip(out[f"cls_{stride}"][0, :, 0], 0, 1) * np.clip(out[f"obj_{stride}"][0, :, 0], 0, 1))
        box = out[f"bbox_{stride}"][0]
        for i in np.where(score > threshold)[0]:
            bw, bh = np.exp(box[i, 2]) * stride, np.exp(box[i, 3]) * stride
            cx, cy = (i % n + box[i, 0]) * stride, (i // n + box[i, 1]) * stride
            found.append([(cx - bw / 2) / k, (cy - bh / 2) / k, bw / k, bh / k, float(score[i])])
    return found


def distinct(found):
    keep = []
    for r in sorted(found, key=lambda r: -r[4]):
        for q in keep:
            ix = max(0, min(r[0] + r[2], q[0] + q[2]) - max(r[0], q[0]))
            iy = max(0, min(r[1] + r[3], q[1] + q[3]) - max(r[1], q[1]))
            if ix * iy > 0.4 * min(r[2] * r[3], q[2] * q[3]):
                break
        else:
            keep.append(r)
    return keep


def faces_in(path):
    try:
        img = ImageOps.exif_transpose(Image.open(path)).convert("RGB")
    except Exception:  # an unreadable photo is simply not used
        return path, None
    w, h = img.size
    found = detect(img, 0.7)
    tile = int(max(w, h) * 0.5)  # then in tiles, for the small faces of a big group
    for x in range(0, max(1, w - tile // 2), tile // 2):
        for y in range(0, max(1, h - tile // 2), tile // 2):
            for r in detect(img.crop((x, y, min(w, x + tile), min(h, y + tile))), 0.8):
                found.append([r[0] + x, r[1] + y, *r[2:]])
    boxes = [[round(float(v / d), 4) for v, d in zip(r[:4], (w, h, w, h))] for r in distinct(found)]
    return path, {"w": w, "h": h, "faces": boxes}


if __name__ == "__main__":
    paths = [line.strip() for line in sys.stdin if line.strip()]
    with ProcessPoolExecutor(max(1, min(12, (os.cpu_count() or 4) - 4)), initializer=start) as pool:
        json.dump(dict(pool.map(faces_in, paths, chunksize=4)), sys.stdout)
