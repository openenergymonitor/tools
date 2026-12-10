// Heat meter pressure drop: hydraulic model
// ------------------------------------------------------------------
// Pure functions, no Vue, so they can be checked in Node.
//
// Units used inside the model:
//   flow      L/min  (q)
//   pressure  kPa    (pump curves are drawn in kPa or m of water,
//                     both are converted to kPa when the data is loaded)
//
// The idea: the heat pump's pump has a curve of head available at its
// connections against flow. The rest of the circuit (pipework, valves,
// emitters) and the heat meter both lose pressure in proportion to flow².
// Where the pump curve meets the system curve is the flow you actually get.
// A meter steepens the system curve: either the pump speeds up to hold the
// flow (costs pump electricity) or, if the pump is already flat out, the
// flow falls (wider ΔT, higher flow temperature, lower COP).

var G = 9.81;

// Fluid properties at a mean water temperature of about 35 °C.
// Glycol values are approximate (propylene glycol, % by volume)
var FLUIDS = {
    water: { name: "Water", rho: 994, cp: 4178, mu: 0.72e-3 },
    pg20: { name: "20% propylene glycol", rho: 1013, cp: 3990, mu: 1.25e-3 },
    pg25: { name: "25% propylene glycol", rho: 1017, cp: 3940, mu: 1.45e-3 },
    pg30: { name: "30% propylene glycol", rho: 1022, cp: 3880, mu: 1.75e-3 },
    pg35: { name: "35% propylene glycol", rho: 1026, cp: 3810, mu: 2.10e-3 },
    pg40: { name: "40% propylene glycol", rho: 1030, cp: 3740, mu: 2.60e-3 }
};

// Copper pipe, EN 1057 R250 (Table X) internal diameters in mm
var PIPES = {
    15: { name: "15mm copper", id: 13.6 },
    22: { name: "22mm copper", id: 20.2 },
    28: { name: "28mm copper", id: 26.2 },
    35: { name: "35mm copper", id: 32.6 },
    42: { name: "42mm copper", id: 39.6 }
};

// Loss coefficient for a short radius 90° copper elbow
var ELBOW_K = 0.75;

function lmin_to_m3h(q) { return q * 0.06; }
function m3h_to_lmin(q) { return q / 0.06; }
function kpa_to_m(kpa, fluid) { return kpa * 1000 / (fluid.rho * G); }
function m_to_kpa(m, fluid) { return m * fluid.rho * G / 1000; }

// Flow (L/min) needed to carry heat_kw at a temperature difference dt
function flow_from_heat(heat_kw, dt, fluid) {
    return heat_kw * 1000 / (fluid.rho * fluid.cp * dt) * 60000;
}

// ------------------------------------------------------------------
// Heat meter
// ------------------------------------------------------------------
// Kv is the flow in m3/h that gives 1 bar with water (SG 1),
// so for another fluid the loss scales with specific gravity
function meter_kpa(meter, q_lmin, fluid) {
    var sg = fluid.rho / 1000;
    return sg * Math.pow(lmin_to_m3h(q_lmin) / meter.kv, 2) * 100;
}

// Any component given by a Kv value (valves, filters...)
function kv_kpa(kv, q_lmin, fluid) {
    if (!(kv > 0)) return 0;
    return (fluid.rho / 1000) * Math.pow(lmin_to_m3h(q_lmin) / kv, 2) * 100;
}

// ------------------------------------------------------------------
// Pipework
// ------------------------------------------------------------------
// Darcy friction factor, Colebrook-White by fixed point iteration
function friction_factor(re, rel_roughness) {
    if (re < 2300) return 64 / re;
    var x = 1 / Math.sqrt(0.02);
    for (var i = 0; i < 50; i++) {
        x = -2 * Math.log10(rel_roughness / 3.7 + 2.51 * x / re);
    }
    return 1 / (x * x);
}

// Loss per metre of straight copper pipe, and the dynamic pressure
// (for fittings: loss = K × dynamic pressure)
function pipe_loss(pipe_id_mm, q_lmin, fluid) {
    var d = pipe_id_mm / 1000;
    var area = Math.PI * d * d / 4;
    var v = q_lmin / 60000 / area;
    if (v <= 0) return { v: 0, re: 0, kpa_per_m: 0, dyn_kpa: 0 };
    var re = fluid.rho * v * d / fluid.mu;
    var f = friction_factor(re, 0.0015 / pipe_id_mm);
    var dyn = fluid.rho * v * v / 2;
    return { v: v, re: re, f: f, kpa_per_m: f / d * dyn / 1000, dyn_kpa: dyn / 1000 };
}

// ------------------------------------------------------------------
// Pump curves
// ------------------------------------------------------------------
// points: [[q_lmin, kPa], ...] sorted by flow, head available at the
// heat pump's connections at maximum pump speed.
// Linear between points. Before the first point the head is held at the
// first value. After the last point the last segment's slope is continued
// down to zero, since the curves are usually drawn to where they flatten out
// or end at the pump's limit.
function pump_kpa(points, q) {
    var n = points.length;
    if (!n) return 0;
    if (q <= points[0][0]) return points[0][1];
    for (var i = 1; i < n; i++) {
        if (q <= points[i][0]) {
            var a = points[i - 1], b = points[i];
            return a[1] + (b[1] - a[1]) * (q - a[0]) / (b[0] - a[0]);
        }
    }
    if (n < 2) return points[0][1];
    var p = points[n - 2], l = points[n - 1];
    var slope = (l[1] - p[1]) / (l[0] - p[0]);
    if (slope >= 0) return l[1];
    return Math.max(0, l[1] + slope * (q - l[0]));
}

// Flow where the pump curve has fallen to zero (end of the usable curve)
function pump_max_flow(points) {
    var n = points.length;
    if (n < 2) return 0;
    var p = points[n - 2], l = points[n - 1];
    var slope = (l[1] - p[1]) / (l[0] - p[0]);
    if (slope >= 0) return l[0] * 1.5;
    return l[0] - l[1] / slope;
}

// Custom pump from two readings: head at zero flow and head at some flow,
// modelled as a parabola H = H0 - c·q² (the usual shape of a pump curve)
function custom_pump_points(h0_kpa, q1, h1_kpa) {
    if (!(q1 > 0) || !(h0_kpa > h1_kpa)) return [[0, h0_kpa], [Math.max(q1, 1), Math.max(h1_kpa, 0)]];
    var c = (h0_kpa - h1_kpa) / (q1 * q1);
    var qmax = Math.sqrt(h0_kpa / c);
    var pts = [];
    for (var i = 0; i <= 10; i++) {
        var q = qmax * i / 10;
        pts.push([q, Math.max(0, h0_kpa - c * q * q)]);
    }
    return pts;
}

// Flow where the pump meets a system curve H = k·q²
function operating_flow(points, k) {
    var hi = pump_max_flow(points);
    if (!(hi > 0)) return 0;
    if (!(k > 0)) return hi;
    var lo = 0;
    for (var i = 0; i < 60; i++) {
        var mid = (lo + hi) / 2;
        if (pump_kpa(points, mid) - k * mid * mid > 0) lo = mid; else hi = mid;
    }
    return (lo + hi) / 2;
}

// ------------------------------------------------------------------
// The effect of one meter on a circuit
// ------------------------------------------------------------------
// opts:
//   q_design    design flow, L/min
//   rest_kpa    loss of the rest of the circuit at design flow
//   meter_kpa   loss of the meter at design flow
//   pump        pump curve points, or null if not known
//   dt          design ΔT, K
function meter_effect(opts) {
    var qd = opts.q_design;
    var rest = opts.rest_kpa;
    var meter = opts.meter_kpa;
    var out = {
        share: rest + meter > 0 ? meter / (rest + meter) : 1,
        // Flow lost if the pump head stayed the same (worst case: a real
        // pump curve rises as flow falls, so loses less than this)
        flow_loss_fixed_head: 1 - Math.sqrt(rest / (rest + meter))
    };
    if (!opts.pump) return out;

    var avail = pump_kpa(opts.pump, qd);
    out.avail_kpa = avail;
    out.margin_kpa = avail - rest - meter;
    out.margin_without_kpa = avail - rest;

    // Pump flat out: where does it settle with and without the meter?
    var k0 = rest / (qd * qd);
    var k1 = (rest + meter) / (qd * qd);
    out.q_without = operating_flow(opts.pump, k0);
    out.q_with = operating_flow(opts.pump, k1);

    // Only flow below design matters (above design the pump can be turned down)
    var q0 = Math.min(out.q_without, qd);
    var q1 = Math.min(out.q_with, qd);
    out.reaches_design = out.q_with >= qd * 0.999;
    out.flow_loss = q0 > 0 ? 1 - q1 / q0 : 0;

    // For the same heat, ΔT scales with 1/flow. Keeping the same mean
    // emitter temperature, the flow temperature rises by half the extra ΔT
    var dt0 = opts.dt * qd / Math.max(q0, 1e-6);
    var dt1 = opts.dt * qd / Math.max(q1, 1e-6);
    out.flowT_rise = (dt1 - dt0) / 2;
    return out;
}

// Extra electrical power (W) for a pump that speeds up to hold the flow
function pump_power_w(kpa, q_lmin, efficiency) {
    return kpa * 1000 * (q_lmin / 60000) / efficiency;
}

if (typeof module !== "undefined") {
    module.exports = {
        G: G, FLUIDS: FLUIDS, PIPES: PIPES, ELBOW_K: ELBOW_K,
        lmin_to_m3h: lmin_to_m3h, m3h_to_lmin: m3h_to_lmin, kpa_to_m: kpa_to_m, m_to_kpa: m_to_kpa,
        flow_from_heat: flow_from_heat, meter_kpa: meter_kpa, kv_kpa: kv_kpa,
        friction_factor: friction_factor, pipe_loss: pipe_loss,
        pump_kpa: pump_kpa, pump_max_flow: pump_max_flow, custom_pump_points: custom_pump_points,
        operating_flow: operating_flow, meter_effect: meter_effect, pump_power_w: pump_power_w
    };
}
