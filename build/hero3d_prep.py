# Writes <dish>-3d.webp next to each hero photo. Top half = the photo with the dish painted out (the table under it),
# bottom half = depth (Depth Anything V2 small, white = nearest). The page reads the dish itself from the photo it already loaded.
import sys, cv2, numpy as np
R = "/home/openclaw/jobs-scratch/restaurant-/"
for f in sys.argv[1:]:
    name = f.split("/")[-1].replace(".webp", "")
    img = cv2.imread(R + f, cv2.IMREAD_COLOR)
    d = cv2.imread(f"depth/{name}.png", cv2.IMREAD_GRAYSCALE).astype(np.float32)
    d = cv2.resize(d, (img.shape[1], img.shape[0]))
    edge = np.concatenate([d[0], d[-1], d[:, 0], d[:, -1]])
    lo, hi = np.percentile(edge, 50), np.percentile(d, 99.5)
    n = np.clip((d - lo) / max(hi - lo, 1), 0, 1)          # 0 = table, 1 = top of the food
    mask = (n > 0.08).astype(np.uint8) * 255
    mask = cv2.dilate(mask, np.ones((15, 15), np.uint8))
    small = cv2.resize(img, None, fx=.5, fy=.5); sm = cv2.resize(mask, None, fx=.5, fy=.5)
    plate = cv2.inpaint(small, sm, 12, cv2.INPAINT_TELEA)
    plate = cv2.GaussianBlur(plate, (0, 0), 2)
    plate = cv2.resize(plate, (img.shape[1], img.shape[0]))
    plate = np.where(cv2.GaussianBlur(mask, (0, 0), 4)[..., None] > 8, plate, img)
    pack = np.vstack([plate, cv2.cvtColor((n * 255).astype(np.uint8), cv2.COLOR_GRAY2BGR)])   # top: plate, bottom: depth (alpha would be premultiplied away by the browser)
    out = R + f.replace(".webp", "-3d.webp")
    cv2.imwrite(out, pack, [cv2.IMWRITE_WEBP_QUALITY, 80])
    cv2.imwrite(f"plate-{name}.jpg", plate)
    print(out, round(lo), round(hi))
