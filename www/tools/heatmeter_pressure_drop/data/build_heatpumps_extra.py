# Executed inside build_heatpumps.py (shares its namespace)

# ---------------- Daikin ----------------
for fam in load("daikin.json"):
    for s in fam["sizes"]:
        m = s["model"]
        kw = s["kw"]
        common = "Head available at the unit's connections (Daikin 'ESP curve'), pump at full speed."
        if m.startswith("Altherma 3 R split") and "E-series" in m:
            add("Daikin Altherma 3 R (split, 4-8 kW)", "Altherma 3 R " + size_label(kw) + " (ERGA + EHBH/EHVH E)", kw, s,
                "Daikin EHBH/EHVH E installer reference guide",
                notes=common + " One curve for the 4, 6 and 8 kW indoor units.")
        elif m.startswith("Altherma 3 M monobloc - EBLA0") and "E-series" in m:
            add("Daikin Altherma 3 M (monobloc)", "Altherma 3 M " + size_label(kw) + " (EBLA/EDLA E)", kw, s,
                "Daikin EBLA/EDLA 04-08 E installer reference guide",
                notes=common + " Units with a built-in backup heater are slightly lower.")
        elif m.startswith("Altherma 3 M monobloc - EBLA") and "D " in m.replace("D /", "D "):
            add("Daikin Altherma 3 M (monobloc)", "Altherma 3 M " + size_label(kw) + " (EBLA/EDLA D)", kw, s,
                "Daikin EBLA/EDLA 09-16 D data book",
                notes=common + " One curve for 9-16 kW; about twice the head of the 4-8 kW units. Units with a built-in backup heater are slightly lower.")
        elif m.startswith("Altherma 3 R F split"):
            add("Daikin Altherma 3 R (split, 11-16 kW)", "Altherma 3 R F " + size_label(kw) + " (ERLA + EBVH)", kw, s,
                "Daikin ERLA + EBVH installer reference guide",
                notes=common)
        elif m.startswith("Altherma 3 R ECH2O"):
            add("Daikin Altherma 3 R (split, 11-16 kW)", "Altherma 3 R ECH2O " + size_label(kw) + " (ERLA + EBSH)", kw, s,
                "Daikin ERLA + EBSH installer reference guide",
                notes=common)
        elif m.startswith("Altherma 3 H HT"):
            add("Daikin Altherma 3 H HT", "Altherma 3 H HT " + size_label(kw) + " (EPRA + ETVH)", kw, s,
                "Daikin EPRA + ETVH installer reference guide",
                notes=common)
        # Older D-series EHVH 4-8 kW left out: within about 2 kPa of the E-series curve

# ---------------- Mitsubishi ----------------
# The pump is in the indoor unit (packaged cylinder, Grundfos UPM3). Its published
# external static pressure does not include the outdoor unit, whose loss Mitsubishi
# gives at one test flow only. Subtract it scaled with flow squared.
for fam in load("mitsubishi.json"):
    for s in fam["sizes"]:
        m = s["model"]
        if m.startswith("PUZ-WZ") and not any(x in m for x in ("WZ50", "WZ60", "WZ80")):
            continue  # WZ85/100/120 test points are at reduced capacity, not reliable enough
        q_ref, dp_ref = s["internal_loss_points"][1]
        k = dp_ref / (q_ref * q_ref)
        pts = []
        for q, h in s["points"]:
            a = h - k * q * q
            pts.append([q, max(0.0, a)])
            if a <= 0:
                break
        r290 = m.startswith("PUZ-WZ")
        add("Mitsubishi Ecodan " + ("R290 (PUZ-WZ)" if r290 else "R32 (PUZ-WM)") + " with packaged cylinder",
            "Ecodan " + m.split("V")[0] + " (" + size_label(s["kw"]) + ")", s["kw"], s,
            "Mitsubishi Ecodan ATW databook", max_flow=s.get("max_flow_lmin"), confidence="medium", points=pts,
            notes="Ecodan monoblocs have no pump of their own: this is the packaged cylinder's pump (Grundfos UPM3, speed 5) "
                  "minus the outdoor unit's loss (%g kPa at %g L/min in the data, scaled with flow squared). "
                  "With a hydrobox instead of the cylinder the pump curve differs." % (dp_ref, q_ref)
                  + (" Mitsubishi recommends a buffer and a second pump to reach this unit's maximum flow." if s["kw"] >= 11 else ""))

# ---------------- Samsung ----------------
# Gen 6 and the standard Gen 7 have no pump of their own (installer fitted), so
# only the pump-integrated Gen 7 (AE***CXYB*K) can be listed: Grundfos UPM4 max
# curve minus Samsung's published internal loss of the unit
def interp(pts, q):
    if q <= pts[0][0]:
        return pts[0][1] * (q / pts[0][0]) ** 2
    for i in range(1, len(pts)):
        if q <= pts[i][0]:
            a, b = pts[i - 1], pts[i]
            return a[1] + (b[1] - a[1]) * (q - a[0]) / (b[0] - a[0])
    a, b = pts[-2], pts[-1]
    return b[1] + (b[1] - a[1]) * (q - b[0]) / (b[0] - a[0])

for fam in load("samsung_cosy.json"):
    for s in fam["sizes"]:
        if "CXYB" not in s["model"] or not s.get("points"):
            continue
        pts = []
        for q, h in s["points"]:
            a = h - interp(s["internal_loss_points"], q)
            pts.append([q, max(0.0, a)])
            if a <= 0:
                break
        s2 = dict(s)
        s2["source"] = "https://api.grundfos.com/literature/Grundfosliterature-6821337.pdf"
        add("Samsung EHS Mono Gen 7 R290, pump integrated", "Gen 7 " + s["model"].split(" ")[0] + " (" + size_label(s["kw"]) + ")", s["kw"], s2,
            "Grundfos UPM4 data booklet (pump curve)", confidence="medium", points=pts,
            notes="Built-in Grundfos " + ("UPM4K 25-75" if s["kw"] < 10 else "UPM4XLK 25-90") + " at full speed, minus Samsung's published internal loss of the unit. "
                  "Samsung does not publish the curve at the unit's connections and its 'K' pump variant may differ from the generic Grundfos curve. "
                  "Gen 6 and the standard Gen 7 have no pump of their own: use the custom option with the curve of the pump that was fitted.")
