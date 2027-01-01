"""Medical region name for a triangle of the resting MakeHuman mesh.

Units are decimetres; +x is the patient's left, +y up, +z front.
"""
import numpy as np

NAMES = []
FINGERS = ["Thumb", "Index finger", "Middle finger", "Ring finger", "Little finger"]
TOES = ["Big toe", "Second toe", "Third toe", "Fourth toe", "Little toe"]
HAND_AXIS = np.array([0.46, -0.9, 1.0]) / np.linalg.norm([0.46, -0.9, 1.0])
ACROSS = np.array([0.7, -0.5, -0.75])  # thumb to little finger, left hand
PALM = np.cross(HAND_AXIS, ACROSS)
PALM /= np.linalg.norm(PALM)
if PALM[0] > 0:
    PALM = -PALM  # palms face the thighs


ELBOW = np.array([3.14, 3.52, 0.15])


def idx(name):
    if name not in NAMES:
        NAMES.append(name)
    return NAMES.index(name)


def classify(part, bone, c, n):
    side = "Left" if c[0] > 0 else "Right"
    x, y, z = abs(c[0]), c[1], c[2]
    n = np.array([n[0] * np.sign(c[0]), n[1], n[2]])  # mirrored on to the left half
    b = bone.split(".")[0]
    at_elbow = abs((np.array([x, y, z]) - ELBOW) @ np.array([0.62, -0.7, 0.35])) < 0.42  # distance along the arm
    lr = lambda s: idx(f"{side} {s}")
    mid = lambda s, w=0.22: idx(f"Center {s}") if x < w else lr(s)
    front = n[2] > 0

    if part.startswith("eye"):
        return lr("eye")
    if b.startswith("finger"):
        return lr(FINGERS[int(b[6]) - 1].lower())
    if b.startswith("toe"):
        return lr(TOES[int(b[3]) - 1].lower())
    if b.startswith("metacarpal"):
        return lr("palm" if n @ PALM > 0 else "back of hand")
    if b == "wrist":
        return lr("inner wrist" if n @ PALM > 0 else "back of wrist")
    if b.startswith("lowerarm"):
        if at_elbow:
            return lr("inner elbow" if n[2] > 0.25 else "elbow")
        return lr("inner forearm" if n @ PALM > 0 else "outer forearm")
    if b.startswith("upperarm"):
        if b == "upperarm01":
            if n[1] < -0.35 and x < 1.9:
                return lr("armpit")
            if y - 0.55 * (x - 1.6) > 4.75 and x < 2.3:
                return lr("shoulder" if n[2] > -0.35 else "back of shoulder")
        if at_elbow:
            return lr("inner elbow" if n[2] > 0.25 else "elbow")
        return lr("front of upper arm" if front else "back of upper arm")
    if b.startswith("shoulder") or b == "clavicle":
        return lr("collarbone" if b == "clavicle" and front else "shoulder" if n[2] > -0.35 else "back of shoulder")

    if b == "foot":
        if y > -7.55:
            return lr("ankle")
        if n[1] < -0.6:
            return lr("heel" if z < 0.15 else "sole of foot")
        return lr("heel" if z < 0 else "top of foot")
    if b.startswith("lowerleg"):
        if y > -4.55:
            return lr("knee" if n[2] > -0.2 else "back of knee")
        if y < -6.95:
            return lr("ankle" if n[2] > -0.6 else "Achilles tendon")
        return lr("shin" if n[2] > 0 else "calf")
    if b.startswith("upperleg"):
        if y < -3.65:
            return lr("knee" if n[2] > -0.2 else "back of knee")
        if y > -0.95 and n[2] < -0.1:
            return lr("buttock")
        if y > -0.75:
            return lr("hip" if x > 1.0 else "groin")
        if abs(n[2]) > 0.6:
            return lr("front of thigh" if front else "back of thigh")
        return lr("inner thigh" if n[0] < 0 else "outer thigh")

    # head and neck
    if y > 6.12 and not b.startswith(("spine", "neck")) or b == "head":
        if b in ("eye", "orbicularis03", "orbicularis04"):
            return lr("eye")
        if x > 0.7 and 6.7 < y < 7.5 and -0.1 < z < 0.75:
            return lr("ear")
        if y > 8.05 and n[1] > 0.5:
            return idx("Top of head")
        if z < 0.1 and n[2] < -0.35:
            return mid("back of head", 0.2)
        if z < 0.75 or n[0] > 0.75 and y > 7.1:
            return lr("temple" if z > 0.6 and 7.1 < y < 7.8 else "jaw" if y < 6.85 and z > 0.2 else "side of head")
        if y > 7.55:
            return mid("forehead")
        if y > 7.38:
            return idx("Bridge of nose") if x < 0.13 else lr("eyebrow")
        if x < 0.24 and y > 6.78:
            return idx("Bridge of nose" if y > 7.15 else "Nose")
        if b.startswith("oris") or x < 0.32 and 6.5 < y < 6.8:
            return idx("Mouth") if y > 6.5 else idx("Chin")
        if x < 0.3 and y < 6.5:
            return idx("Chin") if z > 0.9 else idx("Under the chin")
        return lr("cheek" if y > 6.6 else "jaw")
    if b.startswith("neck") or y > 5.75:
        if n[2] < -0.45:
            return mid("back of neck", 0.2)
        return idx("Throat") if x < 0.35 and front else lr("side of neck")

    # trunk
    if n[2] > 0.1 or z > 0.75:
        if y > 5.3:
            return idx("Throat") if x < 0.2 else lr("collarbone")
        if y < -0.35 and x < 0.4:
            return idx("Genital area") if z > 0 else idx("Perineum")
        if y > 3.0 and x < 0.2:
            return idx("Breastbone") if y > 3.3 else idx("Pit of stomach")
        if y > 4.75:
            return lr("upper chest")
        if b == "breast" or 3.7 < y and x < 1.35:
            return lr("chest")
        if y > 2.75:
            return lr("ribs")
        if y > 2.0:
            return mid("upper abdomen", 0.3)
        if y > 1.5 and x < 0.4:
            return idx("Belly button area")
        if y > 0.35:
            return lr("side of waist") if x > 1.25 else mid("lower abdomen", 0.3)
        return idx("Pubic area") if x < 0.45 else lr("groin") if x < 1.1 else lr("hip")
    if n[2] > -0.3 and x > 1.0:
        return lr("armpit" if y > 4.4 else "ribs" if y > 2.5 else "side of waist" if y > 1.0 else "hip")
    if y < 0.75:
        if x < 0.2:
            return idx("Tailbone") if y > 0.05 else idx("Anal area")
        return lr("buttock")
    if y > 5.2:
        return mid("upper back", 0.2) if x < 0.9 else lr("back of shoulder")
    if y > 3.6:
        return idx("Center upper back") if x < 0.2 else lr("shoulder blade")
    return mid("middle back" if y > 2.5 else "lower back", 0.2)
