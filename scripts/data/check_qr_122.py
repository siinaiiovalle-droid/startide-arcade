# -*- coding: utf-8 -*-
"""解码今日三张海报二维码并核对 URL（np.fromfile+imdecode 中文路径方案）。"""
import cv2
import numpy as np
import os

def imread_u(path):
    return cv2.imdecode(np.fromfile(path, dtype=np.uint8), cv2.IMREAD_COLOR)

BASE = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
IDS = ['snake2', 'bubble2', 'memnum']
ok = True
for gid in IDS:
    qr = os.path.join(BASE, 'assets', 'img', 'qr', gid + '.png')
    poster = os.path.join(BASE, 'assets', 'img', 'posters', gid + '.png')
    img = imread_u(qr)
    det = cv2.QRCodeDetector()
    data, pts, _ = det.detectAndDecode(img)
    expect = 'play.html?g=' + gid
    hit = expect in (data or '')
    print(f'{gid}: qr={data!r} -> {"OK" if hit else "FAIL"}')
    ok = ok and hit
    p = imread_u(poster)
    print(f'  poster size={p.shape[1]}x{p.shape[0]} nonzero={int((p > 10).any(axis=2).sum())}')
    if p.shape[1] < 600:
        ok = False
print('ALL OK' if ok else 'SOME FAILED')
