"""Build heatpumps.js from the researched pump curve JSON files.

The JSON files in pumpcurves/ hold the curves as read off manufacturers'
manuals, with sources, page numbers and research notes. Run from anywhere:

    python3 data/build_heatpumps.py
"""
import json, sys, os

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "pumpcurves")
OUT = os.path.join(HERE, "..", "heatpumps.js")

entries = []

def load(name):
    d = json.load(open(os.path.join(SRC, name)))
    return d if isinstance(d, list) else [d]

def add(family, model, kw, s, source_name, max_flow=None, min_flow=None, notes="", confidence=None, points=None):
    pts = points if points is not None else s["points"]
    pts = [[round(float(q), 2), round(float(h), 1)] for q, h in pts]
    pts.sort(key=lambda p: p[0])
    import re
    src = s.get("source") or ""
    m = re.search(r"https?://\S+", src)
    src_url = m.group(0).rstrip(",;)") if m else None
    hid = re.sub(r"[^a-z0-9]+", "_", model.lower().replace(".", "p")).strip("_")
    entries.append({
        "id": hid,
        "family": family,
        "model": model,
        "kw": kw,
        "points": pts,
        "min_flow_lmin": min_flow if min_flow is not None else s.get("min_flow_lmin"),
        "max_flow_lmin": max_flow,
        "confidence": confidence or s.get("confidence"),
        "source": src_url,
        "source_name": source_name,
        "page": s.get("page"),
        "notes": notes,
    })

def size_label(kw):
    return ("%g" % kw) + " kW"

# ---------------- Vaillant ----------------
VAILLANT_MAX = {3.5: 14.3, 5: 14.3, 7: 20.1, 10: 34.4, 12: 34.4}
for fam in load("vaillant.json"):
    for s in fam["sizes"]:
        gen = s.get("generation", "")
        newer = "8.1" in gen
        family = "Vaillant aroTHERM plus" + (" (/8.1, newer)" if newer else " (/6)")
        add(family, "aroTHERM plus " + size_label(s["kw"]) + (" /8.1" if newer else ""), s["kw"], s,
            "Vaillant aroTHERM plus installation manual" + (" (German, /8.1)" if newer else ""),
            max_flow=VAILLANT_MAX.get(s["kw"]),
            notes="Remaining feed pressure at the outdoor unit's connections, pump at full speed. "
                  "Vaillant's data table agrees with the curve at maximum flow. If there is an indoor unit or hydraulic station, its loss is extra.")

# ---------------- Grant ----------------
GRANT_MAX = {4: 20, 6.5: 35, 9: 35, 12: 50, 15.5: 50}
for fam in load("grant.json"):
    hp290 = "290" in fam["model_family"]
    for s in fam["sizes"]:
        if hp290:
            add("Grant Aerona HP290", "Aerona HP290 " + size_label(s["kw"]), s["kw"], s,
                "Grant Aerona 290 installation manual DOC 0204", max_flow=GRANT_MAX.get(s["kw"]),
                notes="External static pressure at the unit's connections (plate heat exchanger and internal pipework allowed for), pump at full speed. "
                      "The published curve starts at 10 L/min, the unit's minimum flow.")
        else:
            add("Grant Aerona3 (R32)", "Aerona3 " + size_label(s["kw"]), s["kw"], s,
                "Grant Aerona3 installation manual DOC 0136", confidence="medium",
                notes="Pump speed level 3 (maximum). The manual does not say whether the unit's own internal losses are already taken off, "
                      "so treat this as an upper bound." + (" The 13 and 17 kW curves are identical in the manual." if s["kw"] in (13, 17) else ""))

# ---------------- Viessmann ----------------
for fam in load("viessmann.json"):
    for s in fam["sizes"]:
        m = s["model"]
        if m.startswith("Vitocal 150-A / 151-A 151"):
            add("Viessmann Vitocal 150-A / 151-A", "Vitocal 150-A / 151-A " + size_label(s["kw"]), s["kw"], s,
                "Viessmann Vitocal 150-A/151-A technical guide (UK)",
                notes="Residual head at the heating circuit connections, from the pump in the indoor unit. One curve covers every size: "
                      "it reaches zero at about 33 L/min, so larger sizes cannot run at a 5 K ΔT at full output.")
        elif m.startswith("Vitocal 200-A"):
            add("Viessmann Vitocal 200-A", "Vitocal 200-A " + size_label(s["kw"]), s["kw"], s,
                "Viessmann Vitocal 200-A planning guide (German)",
                notes="Residual head at the heating circuit connections, pump in the indoor unit, full speed.")
        # The 2026 German IDU-A V052 edition is kept out of the list: the UK guide above is what is installed here

# ---------------- remaining manufacturers ----------------
extra = os.path.join(HERE, "build_heatpumps_extra.py")
if os.path.exists(extra):
    exec(open(extra).read())

# ---------------- write ----------------
def js(v):
    return json.dumps(v, ensure_ascii=False)

lines = []
lines.append("// Heat pump pump curves")
lines.append("// ------------------------------------------------------------------")
lines.append("// Head available at the heat pump's water connections at full pump speed,")
lines.append("// read off manufacturers' published curves (water at about 20 °C).")
lines.append("// points: [[flow L/min, head kPa], ...]")
lines.append("//")
lines.append("// confidence: high    read from an official 'available head' curve")
lines.append("//             medium  a pump curve that may not include the unit's own losses,")
lines.append("//                     single points, or a hard to read graph")
lines.append("//             low     secondary source or assumed")
lines.append("//")
lines.append("// Generated from the research notes; edit freely, keep one entry per size.")
lines.append("var HEAT_PUMPS = [")
generic = {
    "id": "generic", "family": "Generic", "model": "Typical monobloc pump (assumed)", "kw": None,
    "points": [[0, 75], [10, 72], [20, 60], [30, 42], [40, 22], [50, 5]],
    "min_flow_lmin": None, "max_flow_lmin": None, "confidence": "low", "source": None, "source_name": None, "page": None,
    "notes": "A typical shape for a domestic heat pump's built-in pump (about 7.5 m at no flow, 6 m at 20 L/min), for when the model is not listed. Use a real curve where you can."
}
allents = [generic] + entries
for i, e in enumerate(allents):
    body = ",\n".join("        %s: %s" % (k, js(v)) for k, v in e.items() if v is not None or k in ("kw",))
    lines.append("    {\n" + body + "\n    }" + ("," if i < len(allents) - 1 else ""))
lines.append("];")
lines.append("")
lines.append("HEAT_PUMPS.forEach(function (h) {")
lines.append("    if (!h.id) h.id = (h.family + \"_\" + h.kw).toLowerCase().replace(/[^a-z0-9.]+/g, \"_\").replace(/\\./g, \"p\");")
lines.append("});")
lines.append("")
lines.append("if (typeof module !== \"undefined\") module.exports = { HEAT_PUMPS: HEAT_PUMPS };")
open(OUT, "w").write("\n".join(lines) + "\n")
print("wrote", len(allents), "entries")
