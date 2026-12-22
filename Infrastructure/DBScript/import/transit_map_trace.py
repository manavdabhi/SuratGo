"""
Redraws Sitilink's "Surat PT Network" transit map (a small screenshot) as a clean SVG,
so it stays sharp at any zoom.

    python -m pip install numpy opencv-python-headless
    python transit_map_trace.py crop.png ../../../Web/wwwroot/assets/images/transit-map/surat-transit-map.svg

Lines (BRTS, City Bus, HMC, roads) are found by colour, thinned to a centre line and written as strokes.
Areas (water, built up) are written as filled outlines. Railways and boundaries follow hand-picked
way points snapped to the drawn line. Place names are typed text (see LABELS), never pixels.
"""
import heapq
import sys

import cv2
import numpy as np

W, H = 735, 655            # map size in source pixels = SVG units
S = 4                      # work at 4x
FRAME = (6, 6, 730, 649)   # map frame inside the source


# ---------- line tracing ----------
def thin(mask):
    """Zhang-Suen thinning, working only on the pixels still set."""
    im = np.pad((mask > 0).astype(np.uint8), 1)
    w, f = im.shape[1], im.ravel()
    off = [-w, -w + 1, 1, w + 1, w, w - 1, -1, -w - 1]          # p2..p9
    while True:
        changed = False
        for step in (0, 1):
            idx = np.flatnonzero(f)
            n = [f[idx + o] for o in off]
            b = sum(n)
            a = sum((n[i] == 0) & (n[(i + 1) % 8] == 1) for i in range(8))
            p2, p4, p6, p8 = n[0], n[2], n[4], n[6]
            c = ((p2 * p4 * p6 == 0) & (p4 * p6 * p8 == 0)) if step == 0 else ((p2 * p4 * p8 == 0) & (p2 * p6 * p8 == 0))
            kill = idx[(b >= 2) & (b <= 6) & (a == 1) & c]
            if len(kill):
                f[kill] = 0
                changed = True
        if not changed:
            return f.reshape(im.shape)[1:-1, 1:-1]


def paths_of(skel):
    """Skeleton pixels -> list of point lists, cut at junctions."""
    pts = set(zip(*np.nonzero(skel)[::-1]))
    # 4-neighbours first; a diagonal only counts when no 4-neighbour already links it
    def nb(p):
        x, y = p
        out = [q for q in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)) if q in pts]
        for dx, dy in ((1, 1), (1, -1), (-1, 1), (-1, -1)):
            if (x + dx, y + dy) in pts and (x + dx, y) not in pts and (x, y + dy) not in pts:
                out.append((x + dx, y + dy))
        return out
    deg = {p: nb(p) for p in pts}
    nodes = {p for p in pts if len(deg[p]) != 2}
    seen, out = set(), []
    for n in nodes:
        for q in deg[n]:
            if (n, q) in seen:
                continue
            line, prev, cur = [n, q], n, q
            while cur not in nodes:
                nxt = [r for r in deg[cur] if r != prev]
                if not nxt:
                    break
                prev, cur = cur, nxt[0]
                line.append(cur)
            seen.add((n, q))
            seen.add((line[-1], line[-2]))
            out.append(line)
    used = {p for l in out for p in l}
    for p in pts - used:                               # closed loops
        if p in used:
            continue
        line, prev, cur = [p], None, p
        while True:
            nxt = [r for r in deg[cur] if r != prev and (r not in used or r == p)]
            if not nxt:
                break
            prev, cur = cur, nxt[0]
            line.append(cur)
            used.add(cur)
            if cur == p:
                break
        out.append(line)
    return out


def length(l):
    a = np.array(l, float)
    return float(np.hypot(*np.diff(a, axis=0).T).sum()) if len(l) > 1 else 0.0


def prune(lines, spur):
    """Drop short dead ends (artefacts of thinning)."""
    count = {}
    for l in lines:
        for e in (l[0], l[-1]):
            count[e] = count.get(e, 0) + 1
    return [l for l in lines if length(l) >= spur or (count[l[0]] > 1 and count[l[-1]] > 1)]


def bridge(lines, covered, reach, others):
    """Continues each loose end under whatever covers it (a label, a BRTS or HMC line) to the next piece of line."""
    owner, count = {}, {}
    for i, l in enumerate(lines):
        for p in l:
            owner[p] = i
        for e in (l[0], l[-1]):
            count[e] = count.get(e, 0) + 1
    for l in others:                                  # may also end on a BRTS / HMC line
        for a, b in zip(l, l[1:]):
            for t in np.linspace(0, 1, 12):
                owner.setdefault((int(a[0] + (b[0] - a[0]) * t), int(a[1] + (b[1] - a[1]) * t)), -1)
    h, w = covered.shape
    extra = []
    for i, l in enumerate(lines):
        for end, own in ((l[0], l[:12 * S]), (l[-1], l[-12 * S:])):
            if count[end] != 1:
                continue
            back_pt = own[-1] if own[0] == end else own[0]
            vx, vy = end[0] - back_pt[0], end[1] - back_pt[1]
            own = set(own)
            dist, back, heap, hit = {end: 0.0}, {}, [(0.0, end)], None
            while heap:
                d, p = heapq.heappop(heap)
                if d > dist[p]:
                    continue
                if p in owner and p not in own:
                    dx, dy = p[0] - end[0], p[1] - end[1]
                    if vx * dx + vy * dy > .35 * np.hypot(vx, vy) * np.hypot(dx, dy):     # forwards only
                        hit = p
                        break
                    continue
                for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (1, -1), (-1, 1), (-1, -1)):
                    q = (p[0] + dx, p[1] + dy)
                    if not (0 <= q[0] < w and 0 <= q[1] < h):
                        continue
                    nd = d + (1.4 if dx and dy else 1) * (1 if covered[q[1], q[0]] else 5)
                    if nd <= reach and nd < dist.get(q, 1e9):
                        dist[q], back[q] = nd, p
                        heapq.heappush(heap, (nd, q))
            if hit:
                extra.append([end, hit])
    return lines + extra


def simplify(line, eps):
    a = np.array(line, np.float32).reshape(-1, 1, 2)
    return cv2.approxPolyDP(a, eps * S, False).reshape(-1, 2) / S


def d_of(lines, eps):
    out = []
    for l in lines:
        p = simplify(l, eps)
        out.append("M" + "L".join(f"{x:.1f} {y:.1f}" for x, y in p))
    return "".join(out)


def areas(mask, min_area, eps):
    cs, _ = cv2.findContours(mask, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)
    out = []
    for c in cs:
        if cv2.contourArea(c) < min_area * S * S:
            continue
        p = cv2.approxPolyDP(c, eps * S, True).reshape(-1, 2) / S
        if len(p) > 2:
            out.append("M" + "L".join(f"{x:.1f} {y:.1f}" for x, y in p) + "Z")
    return "".join(out)


def straight(way):
    return [(x * S, y * S) for x, y in way]


def snap(cost, way):
    """Cheapest path along a drawn line through way points (source pixels)."""
    h, w = cost.shape
    full = []
    for (x0, y0), (x1, y1) in zip(way, way[1:]):
        a, b = (int(round(x0)), int(round(y0))), (int(round(x1)), int(round(y1)))
        lo = (max(min(a[0], b[0]) - 15, 0), max(min(a[1], b[1]) - 15, 0))
        hi = (min(max(a[0], b[0]) + 15, w - 1), min(max(a[1], b[1]) + 15, h - 1))
        dist, back, heap = {a: 0.0}, {}, [(0.0, a)]
        while heap:
            d, p = heapq.heappop(heap)
            if p == b:
                break
            if d > dist[p]:
                continue
            for dx in (-1, 0, 1):
                for dy in (-1, 0, 1):
                    q = (p[0] + dx, p[1] + dy)
                    if q == p or not (lo[0] <= q[0] <= hi[0] and lo[1] <= q[1] <= hi[1]):
                        continue
                    nd = d + cost[q[1], q[0]] * (1.414 if dx and dy else 1)
                    if nd < dist.get(q, 1e9):
                        dist[q], back[q] = nd, p
                        heapq.heappush(heap, (nd, q))
        seg = [b]
        while seg[-1] != a:
            seg.append(back[seg[-1]])
        full += seg[::-1] if not full else seg[::-1][1:]
    k = np.array(full, float)
    sm = k.copy()
    for i in range(1, len(k) - 1):
        lo_, hi_ = max(0, i - 2), min(len(k), i + 3)
        sm[i] = k[lo_:hi_].mean(0)
    return [tuple(p * S) for p in sm]


# ---------- hand-picked way points (source pixels) ----------
RAIL = [        # drawn point to point
    [(573, 7), (559, 40), (530, 112), (499, 182), (487, 216), (478, 236), (470.5, 257), (459.7, 271), (450.5, 280), (439, 294), (433, 312), (434, 332), (443.6, 353.5), (447.6, 371.6),
     (453.3, 394), (459, 416), (464.6, 441), (470.6, 466.4), (477.6, 497), (486, 531), (494.4, 563), (504, 602), (516, 648)],
    [(459, 416), (472.6, 419.8), (498.6, 422), (524.7, 425.5), (560, 425), (600, 424), (650, 421.5), (700, 432.5), (730, 441)],
    [(499.8, 423.8), (487.3, 429.5), (479.4, 436), (466, 449)],
]
RAIL_SNAP = [
    [(493, 186), (475, 178), (440, 183), (405, 190), (370, 204), (330, 220), (277, 242), (247, 283), (232, 303), (188, 350), (165, 354), (140, 367), (125, 372)],
    [(7, 583), (40, 545), (75, 505), (105, 475), (140, 458), (152, 463), (160, 472)],
    [(125, 372), (128, 400), (133, 421)],
    [(188, 350), (196, 385), (205, 420)],
]
BRTS = [
    [(682.9, 190.4), (648.5, 215), (612, 231.7), (574.7, 263.5), (564, 273.5), (548.7, 278.9), (516.5, 292.7), (487.3, 302.6), (479.7, 305.7), (453.6, 318.7), (438.3, 323.3), (430.6, 330.2)],
    [(302, 377.3), (329.3, 372.7), (339.3, 358.7), (360, 342.7), (363.3, 332.7), (387.3, 324), (403.8, 315), (411.4, 314), (427.5, 332.5), (438.3, 343), (438, 355.8), (429.5, 368), (417, 374.5),
     (411.3, 375.5), (414.7, 381.8), (418.7, 388.6), (428.3, 397.7), (434, 417), (443, 442), (448.8, 454.4), (462, 497), (484.6, 548.3), (479, 563), (475.5, 588), (470.6, 593), (481.8, 605), (503.5, 599.4)],
    [(360, 342.7), (354.7, 340.7), (330.7, 315.3), (322, 290), (324.7, 271.3), (369.3, 266.3), (403, 275.5), (424.5, 270), (428.3, 272), (454.4, 255), (487.3, 272), (487.3, 302.6), (489.2, 312.6), (484.3, 314),
     (490.7, 340), (498, 374), (499.8, 421.5), (493, 438.5), (472.6, 447.6), (448.8, 454.4)],
    [(454.4, 255), (455, 239), (448.2, 219.8), (471.2, 220.6)],
    [(428.3, 272), (426.8, 291), (416, 297.3), (403.8, 315)],
    [(427.5, 281), (438.3, 280.4), (458.2, 298.8), (479.7, 305.7)],
    [(438.5, 351), (460, 354), (480.5, 358.6), (488.4, 361), (496.4, 359.4), (524.7, 363), (536, 360.9), (546.3, 363.7)],
    [(548, 279), (550.2, 292.7), (553.4, 317.4), (493, 351), (479.4, 359), (454.4, 372.8), (434, 379.6), (418, 387.3), (388, 400), (367.3, 404.7), (344.7, 414.7), (337.3, 424.7), (258, 456)],
    [(302, 377.3), (306, 399), (312.7, 408.7), (280.7, 428), (268, 437.3), (258, 456), (240, 472)],
    [(338, 424.7), (342.7, 459.3), (380.7, 449.3), (430, 444), (443, 443)],
]
CBS_EXTRA = [[(444.6, 197.5), (442.9, 204.5), (445, 213), (448.2, 219.8)]]      # hidden under the Kosad Workshop Depot label
HMC = [[(355.6, 350), (365.4, 336.4), (403, 319), (411, 318), (427, 333), (435, 344.5), (434, 357), (430.6, 362.6), (424.5, 368.5), (408.5, 374.6), (385, 379.5), (372, 367), (355.6, 350)],
       ]
HMC_LOOP = [(408.6, 373.4), (408.4, 376.6), (411.2, 380.9), (416, 378), (413.4, 370.7)]
SUDA = [
    [(258, 7), (258, 11), (206, 15), (195, 53), (180, 47), (188, 86), (132, 107), (90, 103), (96, 138), (72, 134), (36, 144), (7, 168)],
    [(7, 283), (36, 286), (24, 300), (20, 312), (7, 310)],
    [(710, 7), (711, 27), (729, 28)],
]
COAST = [
    [(295.3, 398), (288.7, 412), (282, 420), (270, 428), (259.3, 434.7), (255.3, 440), (238, 453), (230, 457.7), (217.9, 464.7), (197, 471), (169.3, 467.8), (160.7, 471.6), (152, 482), (145.4, 494),
     (143.3, 509.7), (148, 527), (139.9, 540), (132.4, 549.6), (139, 573.8), (143.3, 608.5), (148.5, 615.4), (169.3, 612), (193.6, 615.4)],
]
SMC = [
    [(295.3, 398), (285, 377), (277, 362), (276, 354), (268, 345), (250, 341), (239, 350),
     (246, 322), (268, 320), (274, 300), (271, 288), (283, 265), (303, 264), (302, 225), (333, 221), (334, 207), (368, 199), (367, 187), (379, 185), (378, 162), (373, 160),
     (373, 112), (392, 115), (426, 116), (430, 160), (486, 157), (488, 175), (484, 176), (490, 200), (500, 211), (536, 199), (541, 214), (567, 250), (598, 247), (605, 274), (583, 270),
     (594, 295), (572, 299), (573, 313), (554, 320), (543, 340), (525, 348), (520, 361), (515, 366), (522, 387), (525, 415), (526, 440), (530, 470), (520, 470), (517, 460),
     (489, 460), (490, 472), (500, 490), (505, 512), (494, 515), (491, 540), (497, 556), (472, 563), (466, 574), (424, 582), (421, 592), (407, 599), (408, 648)],
    [(193.6, 615.4), (245, 634), (280, 617), (320, 621), (336, 627), (338, 648)],
]

# text, x, y (centre of the block), optional size
LABELS = [
    ("Olpad", 251, 46), ("Sayan", 534, 83), ("Kamrej", 679, 178), ("Bharthana", 509, 189), ("Kosad|Workshop|Depot", 452, 208.5),
    ("Kosad|Gam", 479.5, 216), ("Variav", 399, 204), ("Vivekanand|College", 328.5, 232), ("Ved", 372, 241), ("Jahangirpura", 316, 264),
    ("Dabholi|Junction", 379, 266), ("Gajera School|Circle", 424, 262), ("Gajera|Circle", 418, 278), ("Mansarovar|Circle", 450, 248),
    ("Mota|Varachha", 521, 262), ("Sarthana", 563, 264.5), ("Sarthana|Junction", 552, 281.5), ("Hirabaug", 474, 298), ("Katargam|Darwaja", 416, 304.5),
    ("Railway|Station", 436, 322.5), ("Ved|Darwaja", 386, 314.5), ("Bombay|Market", 460, 333), ("Simada", 564, 310), ("Rander", 335, 291.3),
    ("Ugat", 300.5, 293.3), ("Bhesan", 247, 302), ("Adajan|Patiya", 358.5, 331.5), ("L.P.|Savani", 294.5, 339.5), ("Adajan|Gam", 310, 353),
    ("Chowk", 394, 347), ("Pal", 305, 371), ("Athwa|Gate", 368.5, 371.3), ("Majura|Gate", 390.7, 381.6), ("Udhana|Darwaja", 416.5, 363),
    ("Kharwar|Nagar", 426.5, 384), ("Parvat|Patiya", 482.5, 349.3), ("Kumbharia", 544, 367.3), ("Nilgiri|Circle", 470, 408),
    ("Dindoli", 513.5, 440.6), ("Godadara", 511.7, 413.6), ("Khatodara|Wadi", 397.3, 408), ("Utran Rly.|Station", 466, 257.5), ("SVNIT", 318.7, 417.6), ("Rahulraj|Mall", 290.7, 430), ("Anuvrat|Dwar", 357.3, 428.4), ("Althan", 352.3, 446),
    ("Dumas|Resort", 249.3, 444.7), ("ONGC", 230, 468), ("St. Thomas|Junction", 338.3, 469.5), ("Daksheshwar", 447.5, 440), ("Pandesara|GIDC", 429.3, 469.6),
    ("Bhestan|Garden", 458.7, 490.5), ("Kharwasa", 536.4, 484.3), ("Vadod", 399, 495), ("Unn", 463, 520.7), ("Sachin|GIDC", 475.5, 572.8),
    ("Gabheni", 400.6, 583), ("Kanakpur", 523, 617), ("C.K. Pithawala College", 174.5, 490.7), ("Airport", 231.4, 514.4), ("Abhva", 280.2, 521.3),
    ("Khajod", 322.2, 524.8), ("Dumas", 153.5, 553.4), ("Sultanabad", 161.5, 571.2), ("Bhimpor", 192.7, 594), ("Mora", 45, 377.5), ("Kadodara", 705, 391),
]


def label_svg():
    out = []
    for text, x, y in LABELS:
        rows = text.split("|")
        top = y - (len(rows) - 1) * 2.6
        spans = "".join(f'<tspan x="{x}" y="{top + i * 5.2:.1f}">{r}</tspan>' for i, r in enumerate(rows))
        out.append(f'<text class="lb" data-x="{x}" data-y="{y}" data-name="{text.replace("|", " ")}">{spans}</text>')
    return "".join(out)


def main(src, dst):
    im = cv2.imread(src)[:H, :W]
    x0, y0, x1, y1 = FRAME
    clean = np.full_like(im, 255)
    clean[y0 + 1:y1 - 1, x0:x1] = im[y0 + 1:y1 - 1, x0:x1]
    big = cv2.resize(clean, None, fx=S, fy=S, interpolation=cv2.INTER_CUBIC).astype(int)
    b, g, r = big[..., 0], big[..., 1], big[..., 2]
    k = lambda n: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (n, n))
    u8 = lambda m: m.astype(np.uint8) * 255

    blue = u8((b - r > 95) & (b > 130) & (g < 165) & (r < 125))
    red = u8((r - g > 45) & (r - b > 40) & (g < 105))
    green = u8((g - r > 60) & (g - b > 60))
    dark = u8((r < 115) & (g < 115) & (b < 115))

    f = clean.astype(int)
    lum1 = f.sum(2) / 3
    diff = lambda ch, o: (f[..., ch] - f[..., o]).clip(0, 160).astype(np.float32)
    dark_cost = 1 + np.clip(lum1 - 60, 0, 200) / 8
    red_cost = 1 + (60 - cv2.GaussianBlur(diff(2, 1), (0, 0), 1.2).clip(0, 60)) / 3
    brts_cost = 1 + (100 - diff(2, 1).clip(0, 100)) / 8
    hmc_cost = 1 + (100 - diff(1, 2).clip(0, 100)) / 8
    brts, hmc = [snap(brts_cost, w) for w in BRTS], [snap(hmc_cost, w) for w in HMC] + [straight(HMC_LOOP)]

    lines = prune(paths_of(thin(cv2.morphologyEx(blue, cv2.MORPH_CLOSE, k(5)))), 2.6 * S)
    weak = u8((b - r > 45) & (b - g > 25))
    layers = {"cbs": bridge(lines, cv2.dilate(dark | red | green | weak, k(5)), 15 * S, brts + hmc) + [straight(w) for w in CBS_EXTRA], "brts": brts, "hmc": hmc}

    # Areas: every pixel hidden by a line or label takes the class (water, built up, white) of the nearest visible one
    sat = np.maximum(np.maximum(r, g), b) - np.minimum(np.minimum(r, g), b)
    lum = cv2.cvtColor(big.clip(0, 255).astype(np.uint8), cv2.COLOR_BGR2GRAY)
    water = cv2.morphologyEx(u8((abs(r - 148) < 26) & (abs(g - 219) < 18) & (abs(b - 241) < 18)), cv2.MORPH_OPEN, k(11))
    grey = cv2.morphologyEx(u8((sat < 16) & (r > 188) & (r < 222)), cv2.MORPH_OPEN, k(5))
    white = cv2.morphologyEx(u8((lum > 246) & (sat < 10)), cv2.MORPH_OPEN, k(5))
    cls = np.zeros(lum.shape, np.uint8)
    cls[white > 0], cls[grey > 0], cls[water > 0] = 1, 2, 3
    _, near = cv2.distanceTransformWithLabels((cls == 0).astype(np.uint8), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
    table = np.zeros(near.max() + 1, np.uint8)
    table[near[cls > 0]] = cls[cls > 0]
    cls = table[near]
    smooth = lambda m, sg: u8(cv2.GaussianBlur(u8(m), (0, 0), sg) > 127)
    water, built = smooth(cls == 3, 4), smooth(cls == 2, 2)

    # Roads: thin lines darker than what is around them
    hat = cv2.morphologyEx(lum, cv2.MORPH_BLACKHAT, k(13))
    text_zone = np.zeros(lum.shape, np.uint8)
    for t, x, y in LABELS:
        rows = t.split("|")
        w2, h2 = max(map(len, rows)) * 1.75 + 1, len(rows) * 2.7 + .5
        cv2.rectangle(text_zone, (int((x - w2) * S), int((y - h2) * S)), (int((x + w2) * S), int((y + h2) * S)), 255, -1)
    colour = cv2.dilate(blue | red | green, k(9)) | text_zone | cv2.dilate(water, k(5))
    road = u8((hat > 15) & (sat < 45) & (colour == 0))
    road = cv2.morphologyEx(road, cv2.MORPH_CLOSE, k(9))
    n, lab, st, _ = cv2.connectedComponentsWithStats(road)
    keep = np.array([False] + [max(st[i, 2], st[i, 3]) >= 9 * S for i in range(1, n)])
    roads = [l for l in prune(paths_of(thin(u8(keep[lab]))), 1.5 * S) if length(l) > 2 * S]

    # Railways and boundaries: follow the drawn line between way points
    rail = [straight(w) for w in RAIL] + [snap(dark_cost, w) for w in RAIL_SNAP]
    suda = [snap(dark_cost, w) for w in SUDA]
    smc = [straight(w) for w in COAST] + [snap(red_cost, w) for w in SMC]

    svg = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="{x0} {y0} {x1 - x0} {y1 - y0}" role="img" aria-label="Surat transit map: BRTS, City Bus and HMC network">
<style>.l{{fill:none;stroke-linecap:round;stroke-linejoin:round}}.lb{{font:600 4.6px Inter,"Segoe UI",Arial,sans-serif;fill:#0d1420;text-anchor:middle;dominant-baseline:central;stroke:#fff;stroke-width:1.1px;stroke-linejoin:round;paint-order:stroke}}</style>
<clipPath id="fr"><rect x="{x0}" y="{y0}" width="{x1 - x0}" height="{y1 - y0}"/></clipPath>
<rect x="{x0}" y="{y0}" width="{x1 - x0}" height="{y1 - y0}" fill="#fff"/>
<g clip-path="url(#fr)">
<path id="built" fill="#d0d2d6" fill-rule="evenodd" d="{areas(built, 1.2, .3)}"/>
<path id="water" fill="#97daf0" fill-rule="evenodd" d="{areas(water, 8, .22)}"/>
<path id="roads" class="l" stroke="#8d929b" stroke-width=".35" d="{d_of(roads, .25)}"/>
<g id="rail"><path class="l" stroke="#33373d" stroke-width=".7" d="{d_of(rail, .3)}"/><path class="l" stroke="#33373d" stroke-width="2" stroke-dasharray=".4 3.4" style="stroke-linecap:butt" d="{d_of(rail, .3)}"/></g>
<path id="suda" class="l" stroke="#111" stroke-width=".8" stroke-dasharray="3 1.4" d="{d_of(suda, .3)}"/>
<path id="smc" class="l" stroke="#8c1a1d" stroke-width="2" stroke-dasharray=".7 .9" style="stroke-linecap:butt" d="{d_of(smc, .3)}"/>
<path id="cbs" class="l" stroke="#1560d4" stroke-width="1.5" d="{d_of(layers["cbs"], .45)}"/>
<path id="hmc" class="l" stroke="#62e02c" stroke-width="2.1" d="{d_of(layers["hmc"], .5)}"/>
<path id="brts" class="l" stroke="#7d0a0e" stroke-width="1.7" d="{d_of(layers["brts"], .45)}"/>
<g id="labels">{label_svg()}</g>
</g></svg>
'''
    open(dst, "w", encoding="utf-8", newline="\n").write(svg)
    print("svg", len(svg) // 1024, "KB;", {k_: len(v) for k_, v in layers.items()}, "roads", len(roads))


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
