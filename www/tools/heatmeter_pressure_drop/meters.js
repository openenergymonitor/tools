// Heat meter data, converted from the "Heat Meter Pressure Drops.ods" spreadsheet
//
// ------------------------------------------------------------------
// qp  : permanent (nominal) flow rate, m3/h (EN 1434)
// dp  : manufacturer pressure loss at qp, bar
// kv  : flow in m3/h that gives 1 bar loss. Derived as qp/sqrt(dp) when dp
//       is known, otherwise taken from the datasheet value in the spreadsheet
// glycol: true = approved for glycol mixtures, false = water only, null = unknown
// verify: data that conflicts with another source or could not be cross checked
// shop: product page, for the meters sold in the OpenEnergyMonitor shop
// price: indicative shop price, £ ex VAT, rounded to the nearest £ (December 2026)
var HEAT_METERS = [
    // Landis+Gyr / Diehl Sharky 775 (ultrasonic)
    { family: "Sharky 775", type: "Ultrasonic", dn: "DN20", conn: "", qp: 1.5, dp: 0.075, glycol: false },
    { family: "Sharky 775", type: "Ultrasonic", dn: "DN20", conn: "", pipe: '3/4"', qp: 2.5, dp: 0.1, glycol: false },
    { family: "Sharky 775", type: "Ultrasonic", dn: "DN25", conn: "", pipe: '1"', qp: 6, dp: 0.128, glycol: false },
    { family: "Sharky 775", type: "Ultrasonic", dn: "DN40", conn: "", pipe: '1 1/2"', qp: 10, dp: 0.095, glycol: null },
    { family: "Sharky 775", type: "Ultrasonic", dn: "DN50", conn: "", pipe: '2"', qp: 15, dp: 0.08, glycol: null },
    { family: "Sharky 775", type: "Ultrasonic", dn: "DN65", conn: "", qp: 25, dp: 0.075, glycol: null },

    // Kamstrup MULTICAL 302 (ultrasonic)
    { family: "Kamstrup 302", type: "Ultrasonic", dn: "DN15", conn: "", qp: 1.5, kv: 4.89, glycol: null },
    { family: "Kamstrup 302", type: "Ultrasonic", dn: "DN20", conn: "", qp: 2.5, kv: 8.15, glycol: null },

    // Kamstrup MULTICAL 403 (ultrasonic)
    { family: "Kamstrup 403", type: "Ultrasonic", dn: "DN15", conn: 'G1 1/4"', qp: 0.6, dp: 0.03, glycol: false, verify: "Connection listed as G1 1/4\" for a DN15 meter, check" },
    { family: "Kamstrup 403", type: "Ultrasonic", dn: "DN20", conn: 'G1 1/4"', qp: 1.5, dp: 0.09, glycol: false, verify: "Connection listed as G1 1/4\" for a DN20 meter, check" },
    { family: "Kamstrup 403", type: "Ultrasonic", dn: "DN20", conn: "G1", pipe: '3/4"', qp: 2.5, dp: 0.09, glycol: false },
    { family: "Kamstrup 403", type: "Ultrasonic", dn: "DN25", conn: 'G1 1/4"', pipe: '1"', qp: 3.5, dp: 0.07, glycol: false },
    { family: "Kamstrup 403", type: "Ultrasonic", dn: "DN32", conn: 'G1 1/2"', pipe: '1 1/4"', qp: 6, dp: 0.06, glycol: false },
    { family: "Kamstrup 403", type: "Ultrasonic", dn: "DN40", conn: "G2", pipe: '1 1/2"', qp: 10, dp: 0.06, glycol: false },
    { family: "Kamstrup 403", type: "Ultrasonic", dn: "DN50", conn: "PN25 flanged", pipe: '2"', qp: 15, dp: 0.14, glycol: false },

    // Kamstrup MULTICAL 402 (ultrasonic)
    { family: "Kamstrup 402", type: "Ultrasonic", dn: "", conn: "", qp: 1.5, kv: 3, glycol: null },
    { family: "Kamstrup 402", type: "Ultrasonic", dn: "", conn: "", qp: 2.5, kv: 13.5, glycol: null, verify: "Only in the older 'Original' sheet; Kv 13.5 means 0.03 bar at qp, much lower than similar meters" },

    // Kamstrup MULTICAL 603 (ultrasonic, larger sizes)
    { family: "Kamstrup 603", type: "Ultrasonic", dn: "DN65", conn: "", qp: 25, kv: 102, glycol: null },
    { family: "Kamstrup 603", type: "Ultrasonic", dn: "DN80", conn: "", qp: 40, kv: 179, glycol: null },
    { family: "Kamstrup 603", type: "Ultrasonic", dn: "DN100", conn: "", qp: 60, kv: 373, glycol: null },

    // Sontex Superstatic (fluidic oscillator)
    { family: "Sontex Superstatic 789", type: "Fluidic oscillator", dn: "DN15", conn: "", qp: 1.5, dp: 0.2, glycol: true },
    { family: "Sontex Superstatic 789", type: "Fluidic oscillator", dn: "DN20", conn: "G1", qp: 2.5, dp: 0.2, glycol: true, shop: "https://shop.openenergymonitor.com/sontex-superstatic-789-heat-meter-m-bus-qp2-5/", price: 229 },
    { family: "Sontex Superstatic 749", type: "Fluidic oscillator", dn: "DN15", conn: "", qp: 0.6, dp: 0.19, glycol: true },
    { family: "Sontex Superstatic 749", type: "Fluidic oscillator", dn: "DN20", conn: "", qp: 1.5, dp: 0.2, glycol: true },
    { family: "Sontex Superstatic 749", type: "Fluidic oscillator", dn: "DN20", conn: "G1", qp: 2.5, dp: 0.19, glycol: true },
    { family: "Sontex Superstatic 440", type: "Fluidic oscillator", dn: "DN15", conn: "", qp: 1.5, dp: 0.25, glycol: true },
    { family: "Sontex Superstatic 440", type: "Fluidic oscillator", dn: "DN20", conn: "", qp: 2.5, dp: 0.25, glycol: true },
    { family: "Sontex Superstatic 440", type: "Fluidic oscillator", dn: "DN25", conn: "", qp: 3.5, dp: 0.16, glycol: true },
    { family: "Sontex Superstatic 440", type: "Fluidic oscillator", dn: "DN25", conn: "", qp: 6, dp: 0.16, glycol: true },

    // Sontex Supercal 5 (calculator, with Superstatic 440 flow sensor)
    { family: "Sontex Supercal 5", type: "Fluidic oscillator", dn: "DN20", conn: "G1", pipe: '3/4"', qp: 2.5, dp: 0.25, glycol: true },
    { family: "Sontex Supercal 5", type: "Fluidic oscillator", dn: "DN25", conn: 'G1 1/4"', pipe: '1"', qp: 3.5, dp: 0.16, glycol: true, shop: "https://shop.openenergymonitor.com/sontex-supercal5-heat-meter-m-bus-qp3-5-dn25/", price: 452 },
    { family: "Sontex Supercal 5", type: "Fluidic oscillator", dn: "DN25", conn: 'G1 1/4"', pipe: '1"', qp: 6, dp: 0.16, glycol: true },
    { family: "Sontex Supercal 5", type: "Fluidic oscillator", dn: "DN40", conn: "G2", pipe: '1 1/2"', qp: 10, dp: 0.25, glycol: true },
    { family: "Sontex Supercal 5", type: "Fluidic oscillator", dn: "DN50", conn: "PN16 flanged", qp: 15, dp: 0.25, glycol: true, verify: "Spreadsheet Kv (31.6) does not match qp/dp (30.0), dp used here" },
    { family: "Sontex Supercal 5", type: "Fluidic oscillator", dn: "DN65", conn: "PN16 flanged", qp: 25, dp: 0.25, glycol: true, verify: "Spreadsheet Kv (51.8) does not match qp/dp (50.0), dp used here" },

    // Axioma Qalcosonic E4 (plastic body, ultrasonic)
    { family: "Axioma Qalcosonic E4 (plastic)", type: "Ultrasonic", dn: "DN20", conn: "G1", pipe: '3/4"', qp: 2.5, dp: 0.1, glycol: null, shop: "https://shop.openenergymonitor.com/axioma-qalcosonic-e4-heating-cooling-meter-m-bus-dn20-qp2-5/", price: 182 },
    { family: "Axioma Qalcosonic E4 (plastic)", type: "Ultrasonic", dn: "DN25", conn: 'G1 1/4"', pipe: '1"', qp: 3.5, dp: 0.06, glycol: null, shop: "https://shop.openenergymonitor.com/axioma-qalcosonic-e4-heating-cooling-meter-m-bus-dn25-qp3-5/", price: 259 },
    { family: "Axioma Qalcosonic E4 (plastic)", type: "Ultrasonic", dn: "DN32", conn: 'G1 1/2"', pipe: '1 1/4"', qp: 6, dp: 0.06, glycol: null, shop: "https://shop.openenergymonitor.com/axioma-qalcosonic-e4-heating-cooling-meter-m-bus-dn32-qp6/", price: 450 },

    // Axioma Qalcosonic E3 (brass body, ultrasonic)
    { family: "Axioma Qalcosonic E3 (brass)", type: "Ultrasonic", dn: "DN20", conn: "", qp: 1.5, kv: 6.23, glycol: null, verify: "Only in the older 'Original' sheet" },
    { family: "Axioma Qalcosonic E3 (brass)", type: "Ultrasonic", dn: "DN20", conn: "G1", pipe: '3/4"', qp: 2.5, dp: 0.198, glycol: null, verify: "Older sheet gave Kv 8.15 (0.094 bar at qp), the newer value 0.198 bar is used here" },
    { family: "Axioma Qalcosonic E3 (brass)", type: "Ultrasonic", dn: "DN25", conn: 'G1 1/4"', pipe: '1"', qp: 3.5, dp: 0.09, glycol: null, verify: "Older sheet gave Kv 17.5 (0.04 bar at qp), the newer value 0.09 bar is used here" },
    { family: "Axioma Qalcosonic E3 (brass)", type: "Ultrasonic", dn: "DN32", conn: 'G1 1/2"', pipe: '1 1/4"', qp: 6, dp: 0.1, glycol: null },

    // SIKA VVX20 vortex flow sensors (flow only, not a MID heat meter)
    { family: "SIKA VVX20 (flow sensor)", type: "Vortex flow sensor", dn: "DN20", conn: "", qp: 2.4, kv: 4.62, glycol: null, qmax_only: true, range: "2-40 L/min" },
    { family: "SIKA VVX20 (flow sensor)", type: "Vortex flow sensor", dn: "DN20", conn: "", qp: 4.8, kv: 9.6, glycol: null, qmax_only: true, range: "5-80 L/min" }
];

HEAT_METERS.forEach(function (m, i) {
    m.id = i;
    if (m.dp !== undefined) m.kv = m.qp / Math.sqrt(m.dp);
    else m.dp = Math.pow(m.qp / m.kv, 2);
});

if (typeof module !== "undefined") module.exports = { HEAT_METERS: HEAT_METERS };
