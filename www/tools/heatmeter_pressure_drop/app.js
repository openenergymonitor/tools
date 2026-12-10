// Heat meter pressure drop: Vue app
// Needs meters.js, heatpumps.js and model.js loaded first

var SERIES_COLOURS = ["#257de0", "#f47230", "#00b894", "#f2a600"];

// Kv of valves and filters from manufacturers' datasheets (researched Dec 2026).
// Isolation and antifreeze valves come in pairs (flow + return), so their
// entries are the combined Kv of two in series: Kv / sqrt(2).
// Filter figures include the filter's own isolation valves.
function kv_pair(kv) { return Math.round(kv / Math.SQRT2 * 10) / 10; }
var COMPONENT_PRESETS = {
    diverter: { label: "Diverter valves", items: [
        { name: "ESBE VRG131/231 32, Rp 1¼\" (rotary)", kv: 16 },
        { name: "Mut Meccanica Tovo SF, 28mm (retailer figure)", kv: 12.6 },
        { name: "ESBE VRG133 25, 28mm (rotary)", kv: 10 },
        { name: "ESBE VRG131/231 25, Rp 1\" (rotary)", kv: 10 },
        { name: "Caleffi 6445 heat pump ball valve, 1\"", kv: 9 },
        { name: "Honeywell V4044C, 28mm", kv: 8.1 },
        { name: "EPH B328DIV, 28mm", kv: 7.6 },
        { name: "Drayton 28mm diverter", kv: 6.7 },
        { name: "ESBE VZC263/VZD, 28mm", kv: 6 },
        { name: "ESBE ZRS230, G1\" (spring return)", kv: 5.7 },
        { name: "Banico ZVD28, 28mm", kv: 5 }
    ]},
    filter: { label: "Magnetic filters (with their valves)", items: [
        { name: "Caleffi XF 577300, 28mm", kv: 10.5 },
        { name: "Caleffi XF 577200, 22mm", kv: 9 },
        { name: "ADEY MagnaClean HP, 28mm (from graph)", kv: 8.6 },
        { name: "Intatec IntaKlean HP, 28mm", kv: 8.3 },
        { name: "Honeywell MHF49-28A, 28mm", kv: 7 },
        { name: "Fernox TF1 Omega, 28mm (from graph)", kv: 6.2 },
        { name: "Fernox TF1 Omega, 22mm (from graph)", kv: 5.6 }
    ]},
    isolation: { label: "Isolation valves (pair)", items: [
        { name: "2 × 28mm full bore (Pegler PB300, Kv 70 each)", kv: kv_pair(70) },
        { name: "2 × 1\" full bore (Danfoss BVR DN25, Kv 39 each)", kv: kv_pair(39) },
        { name: "2 × 22mm full bore (Pegler PB300, Kv 41 each)", kv: kv_pair(41) },
        { name: "2 × 1\" reduced bore (Kv 25 each)", kv: kv_pair(25) }
    ]},
    antifreeze: { label: "Antifreeze valves (pair)", items: [
        { name: "2 × Caleffi iStop 108301, 28mm (Kv 64 each)", kv: kv_pair(64) },
        { name: "2 × Caleffi iStop 108601, 1\" (Kv 55 each)", kv: kv_pair(55) },
        { name: "2 × Caleffi iStop compact 108622, 1\" (Kv 39 each)", kv: kv_pair(39) },
        { name: "2 × Caleffi iStop air sensor 108611, 1\" (Kv 28 each)", kv: kv_pair(28) }
    ]}
};

// Typical figures: check your own datasheets
var DEFAULT_COMPONENTS = [
    { name: "Diverter valve (DHW)", type: "diverter", kv: 8, on: true },
    { name: "Magnetic filter", type: "filter", kv: 8.5, on: true },
    { name: "Isolation valves (pair, full bore)", type: "isolation", kv: kv_pair(70), on: true },
    { name: "Antifreeze valves (pair)", type: "antifreeze", kv: kv_pair(64), on: true }
];

// Allowance for everything past the primary pipework: distribution spine,
// branches, the index radiator or UFH loop and its valves (m head at ΔT 5).
// Flows scale with 1/ΔT, so the loss is scaled by (5/ΔT)² for the design ΔT.
// In a buffer system the emitters are on the other side of the buffer.
// Presets from modelled index circuits (Colebrook pipe losses, datasheet TRV
// and lockshield Kv) for typical UK layouts, Dec 2026:
//  - 15mm carries ~1.5 kW and 22mm ~4.5 kW at ΔT 5 for 300 Pa/m
//  - microbore limits are velocity based (~1 m/s): 8mm ≤ 0.75 kW, 10mm ≤ 1.25 kW
var EMITTER_REF_DT = 5;
// A design-day ΔT up to this is fine to accept when the pump can't reach
// design flow: the flow temperature only rises by half the extra ΔT
var DT_ACCEPTABLE = 7;
// Worst-case check: circuit losses raised by this margin (estimate
// uncertainty, filters and strainers clogging, sludge). Used only to check
// the heat pump's minimum flow and the ΔT limit, not for running costs
var MARGIN_DEFAULT_PCT = 25;
var EMITTER_DEFAULT_M = { open: 1.5, buffer: 0 };
var EMITTER_PRESETS = [
    { name: "Heat pump design, or 22/15mm with each 15mm leg feeding one radiator", m: 1.5 },
    { name: "Underfloor heating, loops up to 100 m", m: 2 },
    { name: "15mm legs shared by 2 radiators, or 22mm spine over ~5 kW", m: 3 },
    { name: "Microbore tails within limits (8mm ≤ 0.75 kW, 10mm ≤ 1.25 kW per radiator)", m: 4 },
    { name: "15mm loops serving 3+ radiators, or microbore beyond those limits", m: 6 }
];

// Inputs that are saved to the URL so a result can be shared
var URL_PARAMS = {
    kw: "heat_kw", dt: "dt", lmin: "flow_lmin", fixed: "flow_fixed", fluid: "fluid", sys: "system",
    hp: "hp_id", h0: "custom_h0", cq: "custom_q1", ch: "custom_h1",
    rm: "rest_mode", rd: "rest_direct", pl: "pipe_len", ps: "pipe_size", pb: "pipe_bends", em: "emitter_m", mg: "margin_pct",
    eff: "pump_eff", hrs: "pump_hours", p: "elec_price", heat: "annual_heat", scop: "scop", sens: "cop_sens",
    pipe: "equiv_pipe", all: "show_all", b: "brand", det: "show_details", sort: "sort_key", u: "punit"
};

var app = new Vue({
    el: '#app',
    data: {
        heat_kw: 7,
        dt: 5,
        flow_fixed: false,
        flow_lmin: 20,
        fluid: "water",
        system: "open",

        hp_id: "arotherm_plus_7_kw",
        custom_h0: 7,      // m
        custom_q1: 20,     // L/min
        custom_h1: 5,      // m

        rest_mode: "estimate",
        rest_direct: 3,    // m
        pipe_len: 20,      // m, flow + return
        pipe_size: 28,
        pipe_bends: 12,
        emitter_m: 1.5,
        margin_pct: MARGIN_DEFAULT_PCT,
        share_msg: "",
        components: JSON.parse(JSON.stringify(DEFAULT_COMPONENTS)),

        pump_eff: 30,
        pump_hours: 4320,
        elec_price: 0.28,
        annual_heat: 10000,
        scop: 3.5,
        cop_sens: 2.5,     // % COP per K of flow temperature
        equiv_pipe: 28,

        punit: "m",        // display unit for pressure: "m" (head) or "kpa"
        brand: "shop",     // "shop": meters we sell, "all": every brand we have data for
        show_all: false,
        show_details: false,
        show_settings: false,
        sort_key: "qp",
        compare: [],
        hover_q: null,

        meters: HEAT_METERS,
        heatpumps: HEAT_PUMPS,
        fluids: FLUIDS,
        pipes: PIPES,
        emitter_presets: EMITTER_PRESETS,
        colours: SERIES_COLOURS,

        chart: { w: 760, h: 360, ml: 52, mr: 150, mt: 16, mb: 44 }
    },
    computed: {
        fl: function () { return FLUIDS[this.fluid]; },

        // Head inputs are stored in metres; these show and take them in the display unit
        punit_label: function () { return this.punit === "kpa" ? "kPa" : "m"; },
        punit_step: function () { return this.punit === "kpa" ? 1 : 0.1; },
        custom_h0_u: unit_input("custom_h0"),
        custom_h1_u: unit_input("custom_h1"),
        rest_direct_u: unit_input("rest_direct"),
        emitter_u: unit_input("emitter_m"),

        q_design: function () {
            if (this.flow_fixed) return this.flow_lmin > 0 ? this.flow_lmin : 0;
            if (!(this.dt > 0)) return 0;
            return flow_from_heat(this.heat_kw, this.dt, this.fl);
        },
        q_m3h: function () { return lmin_to_m3h(this.q_design); },
        // ΔT at the design heat output (differs from the input when flow is entered)
        dt_actual: function () {
            if (!this.flow_fixed) return this.dt;
            var q = this.q_design;
            return q > 0 ? this.heat_kw * 1000 / (this.fl.rho * this.fl.cp * q / 60000) : 0;
        },
        // Emitter allowance scaled from ΔT 5 to the design ΔT
        emitter_scale: function () {
            var d = this.dt_actual;
            return d > 0 ? Math.pow(EMITTER_REF_DT / d, 2) : 1;
        },
        emitter_eff_m: function () { return this.emitter_m * this.emitter_scale; },
        heat_at_flow_kw: function () {
            return this.q_design / 60000 * this.fl.rho * this.fl.cp * this.dt / 1000;
        },
        glycol_extra_flow_pct: function () {
            var w = FLUIDS.water, f = this.fl;
            return (w.rho * w.cp / (f.rho * f.cp) - 1) * 100;
        },

        // ---------------------- heat pump --------------------------
        hp: function () {
            var id = this.hp_id;
            if (id === "unknown") return null;
            if (id === "custom") {
                return {
                    id: "custom", family: "Custom", model: "Custom pump curve", confidence: "user",
                    points: custom_pump_points(m_to_kpa(this.custom_h0, this.fl), this.custom_q1, m_to_kpa(this.custom_h1, this.fl))
                };
            }
            for (var i = 0; i < HEAT_PUMPS.length; i++) if (HEAT_PUMPS[i].id === id) return HEAT_PUMPS[i];
            return HEAT_PUMPS[0];
        },
        pump: function () { return this.hp ? this.hp.points : null; },
        hp_families: function () {
            var fams = [];
            var byfam = {};
            HEAT_PUMPS.forEach(function (h) {
                if (!byfam[h.family]) { byfam[h.family] = []; fams.push(h.family); }
                byfam[h.family].push(h);
            });
            return fams.map(function (f) { return { family: f, models: byfam[f] }; });
        },
        avail_kpa: function () { return this.pump ? pump_kpa(this.pump, this.q_design) : null; },

        // ---------------------- rest of circuit --------------------
        rest_parts: function () {
            var q = this.q_design, fl = this.fl;
            if (this.rest_mode === "direct") {
                return [{ name: "Rest of circuit (entered)", kind: "direct", kpa: m_to_kpa(this.rest_direct, fl) }];
            }
            var p = pipe_loss(PIPES[this.pipe_size].id, q, fl);
            var parts = [
                { name: this.pipe_len + " m of " + PIPES[this.pipe_size].name, kind: "primary", kpa: p.kpa_per_m * this.pipe_len },
                { name: this.pipe_bends + " elbows", kind: "primary", kpa: this.pipe_bends * ELBOW_K * p.dyn_kpa }
            ];
            this.components.forEach(function (c) {
                if (c.on && c.kv > 0) parts.push({ name: c.name + " (Kv " + c.kv + ")", kind: "component", kpa: kv_kpa(c.kv, q, fl) });
            });
            if (this.emitter_m > 0) parts.push({ name: "Distribution and index emitter (allowance)", kind: "distribution", kpa: m_to_kpa(this.emitter_eff_m, fl) });
            return parts;
        },
        rest_kpa: function () {
            return this.rest_parts.reduce(function (s, p) { return s + p.kpa; }, 0);
        },
        primary_velocity: function () {
            return pipe_loss(PIPES[this.pipe_size].id, this.q_design, this.fl).v;
        },
        // Without any meter, does the pump reach design flow?
        base: function () {
            if (!this.pump) return null;
            var k = this.rest_kpa / Math.pow(this.q_design, 2);
            return { q: operating_flow(this.pump, k), margin: this.avail_kpa - this.rest_kpa };
        },
        worst_base: function () { return this.worst_case(0); },
        // Design ΔT to suggest when the pump can't reach design flow: the ΔT
        // at full output in the worst case (margin plus the highest loss meter
        // being compared), rounded up to 0.5 K. The system curve is the same
        // whatever the design ΔT (losses scale with flow²), so this holds
        suggest_dt: function () {
            if (!this.pump) return null;
            var meter = 0;
            this.compare_rows.forEach(function (c) { if (c.row.status !== "small") meter = Math.max(meter, c.row.kpa); });
            var w = this.worst_case(meter);
            if (!w || !(w.q > 0)) return null;
            return { dt: Math.ceil(w.dt * 2 - 1e-6) / 2, with_meter: meter > 0 };
        },
        // Extra circuit loss allowed for by the margin (kPa at design flow)
        margin_kpa: function () { return this.rest_kpa * Math.max(0, this.margin_pct) / 100; },
        // When the pump can't reach design flow even without a meter:
        // where the loss is, and what that means
        base_short: function () {
            var b = this.base, qd = this.q_design;
            if (!b || !(b.margin < 0) || !(b.q > 0)) return null;
            // Group the primary pipe and its elbows together
            var groups = {};
            this.rest_parts.forEach(function (p) {
                var key = p.kind === "primary" ? "primary" : p.name;
                if (!groups[key]) groups[key] = { name: p.kind === "primary" ? "primary pipework" : p.name.replace(/ \(allowance\)$/, ""), kind: p.kind, kpa: 0 };
                groups[key].kpa += p.kpa;
            });
            var big = null;
            for (var key in groups) if (!big || groups[key].kpa > big.kpa) big = groups[key];
            var tips = {
                distribution: "Check the 15mm branches and microbore tails for heavy loading, and TRVs with a low Kv.",
                primary: "A bigger primary pipe would help.",
                component: "A lower loss version of this component would help.",
                direct: ""
            };
            return {
                q: b.q,
                dt: this.dt_actual * qd / b.q,
                big: big,
                share: big ? big.kpa / this.rest_kpa * 100 : 0,
                tip: big ? tips[big.kind] || "" : "",
                // Up to this ΔT at full output, just accept the lower flow
                ok: this.dt_actual * qd / b.q <= DT_ACCEPTABLE
            };
        },

        // ---------------------- costs ------------------------------
        // Average heat output as a fraction of design, while the pump runs
        load_factor: function () {
            if (!(this.heat_kw > 0) || !(this.pump_hours > 0)) return 0;
            return Math.min(1, this.annual_heat / (this.heat_at_flow_kw * this.pump_hours));
        },
        annual_elec: function () { return this.scop > 0 ? this.annual_heat / this.scop : 0; },

        // ---------------------- meters -----------------------------
        rows: function () {
            var self = this, fl = this.fl, qd = this.q_design;
            var eq = pipe_loss(PIPES[this.equiv_pipe].id, qd, fl).kpa_per_m;
            return this.meters.map(function (m) {
                var kpa = meter_kpa(m, qd, fl);
                var ratio = lmin_to_m3h(qd) / m.qp;
                var e = meter_effect({ q_design: qd, rest_kpa: self.rest_kpa, meter_kpa: kpa, pump: self.pump, dt: self.dt });

                var elec_per_kpa = pump_power_w(1, qd, self.pump_eff / 100) * self.pump_hours / 1000 * self.elec_price;
                var elec_cost = kpa * elec_per_kpa;
                var cop_pen = 0, cop_cost = 0;
                if (self.pump) {
                    // Flow temperature rise scales with ΔT, which scales with load at fixed flow
                    cop_pen = self.cop_sens / 100 * Math.max(0, e.flowT_rise) * self.load_factor;
                    cop_cost = self.annual_elec * cop_pen * self.elec_price;
                }

                var status;
                if (ratio > 1.0001) status = "small";
                else if (!self.pump) status = "unknown";
                else if (e.margin_kpa >= 0) status = "fits";
                else status = "short";

                // Short of head: the pump first speeds up to flat out, absorbing
                // as much of the meter's loss as its spare head allows (pump
                // electricity), and only the rest shows up as lost flow (COP).
                if (self.pump && e.margin_kpa < 0) elec_cost = Math.min(kpa, Math.max(0, e.margin_without_kpa)) * elec_per_kpa;
                else { cop_cost = 0; cop_pen = 0; }

                return {
                    m: m,
                    kpa: kpa,
                    worst: self.worst_case(kpa),
                    head: kpa_to_m(kpa, fl),
                    ratio: ratio,
                    oversized: ratio < 0.1,
                    e: e,
                    status: status,
                    cost: elec_cost + cop_cost,
                    elec_cost: elec_cost,
                    cop_cost: cop_cost,
                    cop_pen: cop_pen,
                    equiv_m: eq > 0 ? kpa / eq : 0
                };
            });
        },
        no_glycol_families: function () {
            var out = {};
            this.meters.forEach(function (m) { if (m.glycol === false) out[m.family] = true; });
            return out;
        },
        // Meters of the chosen brand set
        brand_rows: function () {
            if (this.brand === "shop") return this.rows.filter(function (r) { return r.m.shop; });
            return this.rows;
        },
        visible_rows: function () {
            var rows = this.brand_rows.slice();
            // The shop list is short, so show every size; for all brands hide
            // sizes too small or over 10x too big unless asked
            if (this.brand === "all" && !this.show_all) rows = rows.filter(function (r) { return r.ratio <= 1.0001 && r.ratio >= 0.1; });
            var key = this.sort_key;
            if (key === "head") rows.sort(function (a, b) { return a.kpa - b.kpa; });
            else if (key === "qp") rows.sort(function (a, b) { return a.m.qp - b.m.qp || a.kpa - b.kpa; });
            return rows;
        },
        any_price: function () {
            return this.visible_rows.some(function (r) { return r.m.price > 0; });
        },
        // Smallest acceptable size of each meter (see acceptable()), used to
        // choose which meters to plot by default for all brands
        recommended: function () {
            var self = this, fams = {}, order = [];
            var glycol = this.fluid !== "water";
            this.brand_rows.forEach(function (r) {
                if (glycol && self.no_glycol_families[r.m.family]) return;
                if (!fams[r.m.family]) { fams[r.m.family] = []; order.push(r.m.family); }
                fams[r.m.family].push(r);
            });
            var out = [];
            order.forEach(function (f) {
                var big_enough = fams[f].filter(function (r) { return r.status !== "small"; });
                var fits = big_enough.filter(function (r) { return !r.oversized; });
                if (big_enough.length && !fits.length) return;
                fits.sort(function (a, b) { return a.m.qp - b.m.qp || a.kpa - b.kpa; });
                var ok = fits.filter(function (r) { return self.acceptable(r); });
                var pick = ok.length ? ok[0] : (fits.slice().sort(function (a, b) { return a.kpa - b.kpa; })[0] || null);
                out.push({ family: f, row: pick, ok: ok.length > 0 });
            });
            out.sort(function (a, b) {
                if (!a.row) return 1;
                if (!b.row) return -1;
                return (b.ok - a.ok) || ((a.row.m.verify ? 1 : 0) - (b.row.m.verify ? 1 : 0)) || a.row.kpa - b.row.kpa;
            });
            return out;
        },

        // Common scale for the head budget bars
        bar_scale: function () {
            var self = this, max = this.avail_kpa || 0;
            this.visible_rows.forEach(function (r) { if (r.status !== "small") max = Math.max(max, self.rest_kpa + self.margin_kpa + r.kpa); });
            if (!(max > 0)) max = this.rest_kpa;
            return max > 0 ? max * 1.05 : 1;
        },

        // ---------------------- chart -------------------------------
        compare_rows: function () {
            var self = this;
            return this.compare.map(function (id, i) {
                return { row: self.rows[id], colour: SERIES_COLOURS[i] };
            }).filter(function (c) { return c.row; });
        },
        x_max: function () {
            var q = Math.max(this.q_design, 5);
            var x = q * 1.6;
            if (this.pump) x = Math.max(x, Math.min(pump_max_flow(this.pump), q * 2.2));
            return nice_ceil(x);
        },
        y_max: function () {
            var y = (this.rest_kpa + 1) * 2;
            if (this.pump) y = Math.max(this.pump[0][1], pump_kpa(this.pump, 0)) * 1.1;
            return nice_ceil(this.u(y));
        },
        plot_w: function () { return this.chart.w - this.chart.ml - this.chart.mr; },
        plot_h: function () { return this.chart.h - this.chart.mt - this.chart.mb; },
        x_ticks: function () { return ticks(this.x_max); },
        y_ticks: function () { return ticks(this.y_max); },
        pump_path: function () {
            if (!this.pump) return "";
            var pts = [], n = 80, self = this, qmax = Math.min(this.x_max, pump_max_flow(this.pump));
            for (var i = 0; i <= n; i++) {
                var q = qmax * i / n;
                pts.push([this.sx(q), this.sy(this.u(pump_kpa(this.pump, q)))]);
            }
            return path(pts);
        },
        rest_curve: function () { return this.system_curve(this.rest_kpa); },
        curves: function () {
            var self = this;
            return this.compare_rows.map(function (c) {
                var k = self.rest_kpa + c.row.kpa;
                var sc = self.system_curve(k);
                var op = null;
                if (self.pump) {
                    var q = c.row.e.q_with;
                    if (q <= self.x_max) op = { x: self.sx(q), y: self.sy(self.u(pump_kpa(self.pump, q))) };
                }
                return {
                    colour: c.colour,
                    name: c.row.m.family + " " + (c.row.m.dn ? c.row.m.dn + " " : "") + "qp " + c.row.m.qp,
                    short: short_name(c.row.m),
                    path: sc.path, end: sc.end, op: op,
                    design_y: self.sy(Math.min(self.u(k), self.y_max))
                };
            });
        },
        curve_labels: function () {
            var labels = this.curves.map(function (c) { return { y: c.end[1], x: c.end[0], text: c.short, colour: "#333" }; });
            var r = this.rest_curve.end;
            labels.push({ y: r[1], x: r[0], text: "no meter", colour: "#777" });
            labels.sort(function (a, b) { return a.y - b.y; });
            for (var i = 1; i < labels.length; i++) {
                if (labels[i].y - labels[i - 1].y < 14) labels[i].y = labels[i - 1].y + 14;
            }
            return labels;
        },
        hover_info: function () {
            if (this.hover_q === null) return null;
            var self = this, fl = this.fl, q = this.hover_q, qd = this.q_design;
            var items = [];
            if (this.pump) items.push({ colour: "#222", name: "Pump available", head: this.u(pump_kpa(this.pump, q)) });
            items.push({ colour: "#999", name: "Rest of circuit", head: this.u(this.rest_kpa * q * q / (qd * qd)) });
            this.compare_rows.forEach(function (c) {
                items.push({ colour: c.colour, name: "+ " + short_name(c.row.m), head: self.u((self.rest_kpa + c.row.kpa) * q * q / (qd * qd)) });
            });
            var x = this.sx(q);
            return { x: x, q: q, items: items, left: x > this.chart.ml + this.plot_w * 0.6 };
        },

        system_note: function () {
            return this.system === "open"
                ? "The heat pump's pump drives the meter, primary pipework and emitters"
                : "The heat pump's pump only drives the short loop to the buffer; meter on the primary";
        },

        url_state: function () {
            var p = new URLSearchParams();
            for (var k in URL_PARAMS) {
                var v = this[URL_PARAMS[k]];
                if (typeof v === "boolean") v = v ? 1 : 0;
                p.set(k, v);
            }
            if (this.compare.length) p.set("cmp", this.compare.join("-"));
            var comps = this.components.map(function (c) { return (c.on ? "" : "!") + c.kv; }).join("_");
            p.set("kv", comps);
            return p.toString();
        }
    },
    methods: {
        sx: function (q) { return this.chart.ml + q / this.x_max * this.plot_w; },
        sy: function (h) { return this.chart.mt + this.plot_h - h / this.y_max * this.plot_h; },

        // System curve through rest+meter loss k (kPa at design flow), stops at the top of the plot
        system_curve: function (k_kpa) {
            var qd = this.q_design, pts = [], n = 60, fl = this.fl, end = null;
            for (var i = 0; i <= n; i++) {
                var q = this.x_max * i / n;
                var h = this.u(k_kpa * q * q / (qd * qd));
                if (h > this.y_max) {
                    var qtop = qd * Math.sqrt(this.from_u(this.y_max) / k_kpa);
                    pts.push([this.sx(qtop), this.sy(this.y_max)]);
                    end = [this.sx(qtop), this.sy(this.y_max)];
                    break;
                }
                pts.push([this.sx(q), this.sy(h)]);
                end = [this.sx(q), this.sy(h)];
            }
            return { path: path(pts), end: end };
        },

        // Flat-out flow and ΔT with the circuit losses raised by the margin,
        // plus a meter loss (kPa at design flow). Fails if below the heat
        // pump's minimum flow or above the acceptable ΔT
        worst_case: function (meter_kpa) {
            var qd = this.q_design;
            if (!this.pump || !(qd > 0)) return null;
            var rest = this.rest_kpa * (1 + Math.max(0, this.margin_pct) / 100);
            var q = Math.min(operating_flow(this.pump, (rest + meter_kpa) / (qd * qd)), qd);
            var out = { q: q, dt: q > 0 ? this.dt_actual * qd / q : Infinity };
            out.below_min = !!(this.hp && this.hp.min_flow_lmin && q < this.hp.min_flow_lmin);
            out.dt_high = out.dt >= DT_ACCEPTABLE + 0.05; // as displayed to 1 dp
            out.fail = out.below_min || out.dt_high;
            return out;
        },
        acceptable: function (r) {
            if (r.status === "small") return false;
            // Not if the meter is what makes the worst case fail
            if (r.worst && r.worst.fail && !(this.worst_base && this.worst_base.fail)) return false;
            if (r.status === "unknown") return r.e.share <= 0.1;
            // Fits in the pump's head, or with the pump flat out costs at most 2% of the
            // flow (about 0.05 K on the flow temperature at a 5 K ΔT)
            return r.status === "fits" || (r.status === "short" && r.e.flow_loss <= 0.02);
        },
        m: function (kpa) { return kpa_to_m(kpa, this.fl); },
        m_to_kpa_fl: function (m) { return m_to_kpa(m, this.fl); },
        flow_from_heat_q: function (d) { return flow_from_heat(this.heat_kw, d, this.fl); },
        // Pressure in the display unit (m head or kPa), and back
        u: function (kpa) { return this.punit === "kpa" ? kpa : kpa_to_m(kpa, this.fl); },
        from_u: function (v) { return this.punit === "kpa" ? v : m_to_kpa(v, this.fl); },
        // Formatted with its unit: 2 dp in m, 1 dp in kPa
        pf: function (kpa) {
            if (kpa === null || kpa === undefined || isNaN(kpa)) return "";
            return this.punit === "kpa" ? kpa.toFixed(1) + " kPa" : kpa_to_m(kpa, this.fl).toFixed(2) + " m";
        },
        // The other unit, for a secondary label
        pf_alt: function (kpa) {
            if (kpa === null || kpa === undefined || isNaN(kpa)) return "";
            return this.punit === "kpa" ? kpa_to_m(kpa, this.fl).toFixed(2) + " m" : kpa.toFixed(1) + " kPa";
        },
        status_chip: function (r) {
            var fl = this.fl;
            if (r.status === "small") return { cls: "hm-bad", text: "✕ Too small", sub: "flow above " + (r.m.qmax_only ? "max" : "qp") };
            if (r.status === "fits") {
                // Spare head once the margin is allowed for
                var spare = r.e.margin_kpa - this.margin_kpa;
                if (spare >= 0 || !(this.margin_kpa > 0)) return { cls: "hm-good", text: "✓ Fits", sub: this.pf(spare) + " spare" + (this.margin_kpa > 0 ? " after margin" : "") };
                return { cls: "hm-warn", text: "✓ Fits, tight", sub: "not with the " + this.margin_pct + "% margin" };
            }
            if (r.status === "short") {
                var fl_pct = r.e.flow_loss * 100;
                var cls = fl_pct > 5 ? "hm-bad" : (fl_pct > 2 ? "hm-warn" : "hm-neutral");
                return { cls: cls, text: (fl_pct > 2 ? "! " : "") + "Flow −" + fl_pct.toFixed(1) + "%", sub: "pump flat out" };
            }
            return { cls: r.e.share <= 0.1 ? "hm-good" : "hm-neutral", text: (r.e.share * 100).toFixed(0) + "% of circuit", sub: "up to −" + (r.e.flow_loss_fixed_head * 100).toFixed(1) + "% flow" };
        },
        bar: function (r) {
            var s = this.bar_scale;
            var rest = Math.min(100, this.rest_kpa / s * 100);
            var margin = Math.min(100 - rest, this.margin_kpa / s * 100);
            var out = { rest: rest, margin: margin, meter: Math.min(100 - rest - margin, r.kpa / s * 100), avail: null, clipped: (this.rest_kpa + this.margin_kpa + r.kpa) / s > 1 };
            if (this.avail_kpa !== null) out.avail = this.avail_kpa / s * 100;
            return out;
        },
        meter_size: function (m) {
            var s = m.dn || "";
            if (m.conn) s += (s ? ", " : "") + m.conn;
            return s || "—";
        },
        glycol_text: function (g) { return g === true ? "Yes" : (g === false ? "No" : "?"); },
        toggle_compare: function (id) {
            var i = this.compare.indexOf(id);
            if (i >= 0) this.compare.splice(i, 1);
            else if (this.compare.length < 4) this.compare.push(id);
        },
        set_system: function (s) {
            this.system = s;
            this.emitter_m = EMITTER_DEFAULT_M[s];
            if (s === "buffer") { this.pipe_len = 6; this.pipe_bends = 6; }
            else { this.pipe_len = 20; this.pipe_bends = 12; }
        },
        choose_hp: function () {
            var hp = this.hp;
            if (hp && hp.kw) { this.heat_kw = hp.kw; this.flow_fixed = false; }
        },
        add_component: function () { this.components.push({ name: "Other", type: "", kv: 10, on: true }); },
        // Preset lists for a component: its own type, or all of them for "Other"
        preset_groups: function (c) {
            if (c.type && COMPONENT_PRESETS[c.type]) return [COMPONENT_PRESETS[c.type]];
            return Object.keys(COMPONENT_PRESETS).map(function (k) { return COMPONENT_PRESETS[k]; });
        },
        apply_preset: function (c, ev) {
            var kv = parseFloat(ev.target.value);
            if (kv > 0) { c.kv = kv; c.on = true; }
            ev.target.value = "";
        },
        remove_component: function (i) { this.components.splice(i, 1); },
        // Set the design ΔT, or the flow for that ΔT when flow is entered
        // Put the current inputs in the address bar and copy the link
        share: function () {
            var url = window.location.origin + window.location.pathname + "?" + this.url_state;
            history.replaceState(null, "", url);
            var self = this;
            var done = function (ok) {
                self.share_msg = ok ? "Link copied" : "Link in the address bar";
                clearTimeout(self.share_timer);
                self.share_timer = setTimeout(function () { self.share_msg = ""; }, 3000);
            };
            if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(url).then(function () { done(true); }, function () { done(false); });
            else done(false);
        },
        apply_dt: function (d) {
            if (!(d > 0)) return;
            if (this.flow_fixed) this.flow_lmin = Math.round(flow_from_heat(this.heat_kw, d, this.fl) * 10) / 10;
            else this.dt = d;
        },
        apply_emitter_preset: function (ev) {
            var m = parseFloat(ev.target.value);
            if (m >= 0) this.emitter_m = m;
            ev.target.value = "";
        },
        default_compare: function () {
            if (this.brand === "shop") {
                // Every shop meter that is big enough, smallest first
                this.compare = this.brand_rows.filter(function (r) { return r.status !== "small"; })
                    .sort(function (a, b) { return a.m.qp - b.m.qp || a.kpa - b.kpa; })
                    .slice(0, 4).map(function (r) { return r.m.id; });
                return;
            }
            var seen = {};
            this.compare = this.recommended.filter(function (r) {
                if (!r.row || r.row.m.verify || r.row.m.qmax_only || r.row.status === "small") return false;
                var k = r.row.m.kv.toFixed(2);
                if (seen[k]) return false;
                seen[k] = true;
                return true;
            }).slice(0, 4).map(function (r) { return r.row.m.id; });
        },
        chart_move: function (e) {
            var svg = this.$refs.chart;
            if (!svg) return;
            var rect = svg.getBoundingClientRect();
            var x = (e.clientX - rect.left) / rect.width * this.chart.w;
            if (x < this.chart.ml || x > this.chart.ml + this.plot_w) { this.hover_q = null; return; }
            this.hover_q = (x - this.chart.ml) / this.plot_w * this.x_max;
        },
        chart_leave: function () { this.hover_q = null; },
        load_url: function () {
            var p = new URLSearchParams(window.location.search);
            // A shared link with an entered flow: keep its flow rather than
            // letting the flow_fixed watcher recompute it from ΔT
            this.keep_url_flow = p.get("fixed") === "1" && p.has("lmin") && !this.flow_fixed;
            for (var k in URL_PARAMS) {
                if (!p.has(k)) continue;
                var key = URL_PARAMS[k], v = p.get(k), cur = this[key];
                if (typeof cur === "boolean") this[key] = v === "1";
                else if (typeof cur === "number") { if (!isNaN(parseFloat(v))) this[key] = parseFloat(v); }
                else if (key === "fluid") { if (FLUIDS[v]) this[key] = v; }
                else if (key === "system") { if (v === "open" || v === "buffer") this[key] = v; }
                else if (key === "rest_mode") { if (v === "estimate" || v === "direct") this[key] = v; }
                else if (key === "punit") { if (v === "m" || v === "kpa") this[key] = v; }
                else if (key === "hp_id") {
                    var known = v === "unknown" || v === "custom" || HEAT_PUMPS.some(function (h) { return h.id === v; });
                    if (known) this[key] = v;
                }
                else this[key] = v;
            }
            // A link that only sets the system type gets that type's defaults
            if (p.has("sys") && !p.has("em")) {
                var keep = { pipe_len: this.pipe_len, pipe_bends: this.pipe_bends };
                this.set_system(this.system);
                if (p.has("pl")) this.pipe_len = keep.pipe_len;
                if (p.has("pb")) this.pipe_bends = keep.pipe_bends;
            }
            if (!PIPES[this.pipe_size]) this.pipe_size = 28;
            if (!PIPES[this.equiv_pipe]) this.equiv_pipe = 28;
            if (p.has("kv")) {
                var vals = p.get("kv").split("_");
                var self = this;
                vals.forEach(function (s, i) {
                    var c = self.components[i];
                    if (!c) { c = { name: "Other", type: "", kv: 10, on: true }; self.components.push(c); }
                    c.on = s.charAt(0) !== "!";
                    var kv = parseFloat(s.replace("!", ""));
                    if (kv > 0) c.kv = kv;
                });
                this.components.splice(vals.length);
            }
            if (p.has("cmp")) {
                var n = this.meters.length;
                this.compare = p.get("cmp").split("-").map(Number).filter(function (i) { return i >= 0 && i < n; }).slice(0, 4);
            }
        }
    },
    watch: {
        brand: function () { this.default_compare(); },
        flow_fixed: function (fixed) {
            if (this.keep_url_flow) { this.keep_url_flow = false; return; }
            if (fixed && this.dt > 0) this.flow_lmin = Math.round(flow_from_heat(this.heat_kw, this.dt, this.fl) * 10) / 10;
        }
    },
    filters: {
        toFixed: function (v, dp) {
            if (v === null || v === undefined || isNaN(v)) return "";
            return Number(v).toFixed(dp);
        }
    },
    created: function () {
        this.load_url();
        if (!this.compare.length) this.default_compare();
    }
});

// Computed get/set for an input stored in metres of head, shown in the display unit
function unit_input(key) {
    return {
        get: function () {
            var v = this[key];
            if (this.punit !== "kpa") return v;
            return Math.round(m_to_kpa(v, this.fl) * 10) / 10;
        },
        set: function (v) {
            v = parseFloat(v);
            if (isNaN(v)) return;
            this[key] = this.punit === "kpa" ? Math.round(kpa_to_m(v, this.fl) * 1000) / 1000 : v;
        }
    };
}

function path(pts) {
    return "M" + pts.map(function (p) { return p[0].toFixed(1) + "," + p[1].toFixed(1); }).join("L");
}

function short_name(m) {
    var f = m.family.replace("Axioma Qalcosonic", "Qalcosonic").replace("Sontex ", "").replace(" (flow sensor)", "").replace(" (plastic)", "").replace(" (brass)", "");
    return f + " qp" + m.qp;
}

function nice_ceil(v) {
    if (!(v > 0)) return 1;
    var p = Math.pow(10, Math.floor(Math.log10(v)));
    var n = v / p;
    var steps = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];
    for (var i = 0; i < steps.length; i++) if (n <= steps[i] + 1e-9) return steps[i] * p;
    return 10 * p;
}

function ticks(max) {
    var raw = max / 5;
    var p = Math.pow(10, Math.floor(Math.log10(raw)));
    var step = [1, 2, 2.5, 5, 10].map(function (s) { return s * p; }).filter(function (s) { return s >= raw - 1e-9; })[0];
    var out = [];
    for (var v = 0; v <= max + 1e-9; v += step) out.push(Math.round(v * 1000) / 1000);
    return out;
}
