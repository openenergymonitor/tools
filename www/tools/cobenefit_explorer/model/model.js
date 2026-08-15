// cobenefit_explorer/model/model.js
//
// Core quarter-hourly solar / battery / demand simulation, extracted from
// the tool page so it can be reused independently of the Vue view.
//
// Usage:
//   model.load("tools/cobenefit_explorer/model/data.json", function () {
//       var result = model.run(params);   // params described in defaultParams()
//       // ... use result ...
//   });
//
// The model holds the loaded timeseries data internally. run() is pure with
// respect to that data: it takes a parameter object and returns a result
// object, mutating nothing the caller passes in.
//
// Timeseries are stored as values-only arrays (no timestamps) to keep the data
// file small. The fixed start time and interval are enough to derive the time
// of any sample; timestamps are only added to the series handed to a plotting
// library (see timeseries() in the view).
//
//
// ============================================================================
// THE IDEA IN ONE PARAGRAPH
// ============================================================================
//
// We walk a whole year of measured 15-minute data, one interval at a time. In
// each interval we work out how much solar there is and how much demand there
// is, and take the difference:
//
//     balance = solar - demand                      (watts, before the battery)
//
// The battery then moves that balance: charging subtracts from it, discharging
// adds to it. Whatever balance is left at the end of the interval must come
// from, or go to, the grid:
//
//     balance < 0  ->  grid import  (costs money at that interval's import price)
//     balance > 0  ->  grid export  (earns money at that interval's export price)
//
// Everything else in this file is either (a) preparing the per-interval solar,
// demand and price numbers that feed that balance, (b) deciding what the
// battery should do, or (c) accumulating the results into annual and monthly
// totals. If you hold that one equation in mind, the rest reads easily.
//
//
// ============================================================================
// CONTENTS
// ============================================================================
//
// 1. LOADED DATA                                            (search: ---- loaded data)
//    data_start_time / interval  – the dataset is one fixed year at 15-minute
//                                  resolution; there are no timestamps in the
//                                  data, so time_at(i) derives them.
//    series[]                    – the six series the simulation works from:
//                                  [0] solar  [1] lac demand  [2] heat pump
//                                  [3] import price  [4] export price  [5] measured EV
//    input{}                     – annual kWh totals of the raw series, used as
//                                  the denominator when scaling shapes (below).
//
// 2. DATA LOADING                                           (search: ---- data loading)
//    load()      – fetch the cached data file; on failure fall back to a
//                  synthetic year so the tool still runs (usingSynthetic flag).
//    _apply()    – remap the raw file series to the layout the model expects:
//                  appliance + cooker + lighting are summed into one "lac"
//                  series, and the import prices (Agile, Cosy) are grossed up
//                  by 5% VAT.
//    normalise() – sum each series to annual kWh (the `input` totals).
//
// 3. PARAMETERS                                             (search: defaultParams)
//    One flat object describing the house: PV size, annual demands, EV
//    behaviour, a nested `battery` block, and the tariff. run() merges the
//    caller's params over these defaults, so partial parameter sets work.
//
// 4. run() — THE SIMULATION, IN SEVEN STEPS                 (search: STEP 1 ... STEP 7)
//
//    STEP 1  Merge parameters over the defaults, and split the single
//            round-trip efficiency control into charge and discharge halves.
//
//    STEP 2  Derive the annual energy totals implied by the parameters
//            (heat pump elec = heat demand / SCOP, EV elec = miles / mi-per-kWh)
//            and turn them into *normalisation factors*. This is the key approach
//            of the model: the data file supplies realistic shapes, and each
//            shape is scaled so its annual total matches what the user asked
//            for. A shape is never used at its raw magnitude.
//
//    STEP 3  Pre-pass over the year building solar_w[] and demand_w[] (plus the
//            per-load lac_w[] / hp_w[] / ev_w[] behind it, needed later for
//            attribution). The simulated EV is charged here: fill the day's
//            energy need at a fixed power inside the charging window. None of
//            this depends on battery state, so it is built once and reused by
//            every later pass.
//
//    STEP 4  Build the per-interval import and export price arrays. Each side
//            is independently 'agile' (the half-hourly feed), 'flat' (a single
//            rate) or 'schedule' (a user-defined time-of-day band table). Built
//            once so the optimiser and the main loop price against the same
//            numbers.
//
//    STEP 5  If dispatch is 'optimal', solve the whole year's battery schedule
//            up front with the dynamic program at the bottom of this file. The
//            main loop then just replays that schedule.
//
//    STEP 6  The main loop — for each interval: apply the battery, settle the
//            grid balance, cost it, attribute the energy to each load, and roll
//            up monthly totals at month boundaries. This is where the paragraph
//            at the top actually happens.
//
//    STEP 7  Derive the headline annual figures (cost, saving, self-sufficiency,
//            self-consumption, average prices) and assemble the result object.
//
//    Wrapping STEPs 6-7 is the SOC convergence loop: a battery that ends the
//    year part-full should have started it part-full, so the whole year is
//    re-run with the closing SOC as the opening SOC until it settles (max_runs).
//    The 'optimal' dispatch already chooses its own start, so it runs once.
//
// 5. WHAT run() RETURNS
//    result.annual      – energy, cost and saving totals for the year, plus
//                         load_attr (electricity split per load) and
//                         battery_flow (where the battery's energy came from).
//    result.monthly     – one table row per month + month boundary timestamps;
//                         the view plots its charts straight off these rows.
//    result.solar_data / demand_data / soc_data
//                       – values-only power series for the power view.
//    result.battery_soc_end / run_count – convergence diagnostics.
//
// 6. SYNTHETIC DATA                                         (search: ---- synthetic data)
//    mulberry32() + generateSyntheticData() produce a plausible year in the
//    same 8-series raw shape as the data file, so the model always has
//    something to run against when the real data is unavailable.
//
// 7. OPTIMAL BATTERY DISPATCH                               (search: ---- optimal battery dispatch)
//    optimiseBatteryDP() discretises state-of-charge into levels and runs a
//    forward dynamic program over the year to find the cheapest schedule with
//    perfect foresight of prices. It is the "what is the best this battery
//    could possibly do" reference against which the greedy rules are judged.
//
//
// ============================================================================
// CONVENTIONS WORTH KNOWING BEFORE YOU READ
// ============================================================================
//
//  * Powers are watts (W) and instantaneous; energies are kWh per interval.
//    power_to_kwh = interval / 3600000 converts one to the other.
//  * Prices are pence per kWh; the `* 0.01` scattered through the code converts
//    a p/kWh cost into pounds.
//  * `balance` is always grid-side and signed: negative = importing from the
//    grid, positive = exporting to it.
//  * "lac" = lights, appliances and cooking, i.e. everything that is not the
//    heat pump or the EV.
//  * The battery's charge_max / discharge_max are inverter ratings in W and are
//    independent of the PV array size.

var model = {

    // ---- loaded data ----
    // Fixed start time of the dataset (ms) and sample interval (seconds).
    data_start_time: new Date("2025-06-01T00:00:00Z").getTime(),
    interval: 900, // 15 minutes

    // Series layout the simulation expects:
    // [0] solar, [1] lac demand, [2] heatpump, [3] agile import, [4] agile export,
    // [5] measured ev, [6] grid carbon intensity (gCO2/kWh, optional),
    // [7] cosy import price (p/kWh inc. VAT, optional)
    series: [],

    // Set true when load() falls back to synthetically generated data because
    // the live data file could not be fetched.
    usingSynthetic: false,

    // Input totals (kWh/year) used to normalise the raw shape data to the
    // requested annual energy figures. Populated by normalise().
    input: {
        solar_kwh: 0,
        lac_kwh: 0,
        heatpump_kwh: 0,
        ev_kwh: 0
    },

    // Time (ms) of sample i, derived from the fixed start time and interval.
    time_at: function (i) {
        return this.data_start_time + i * this.interval * 1000;
    },

    // Measured EV charging power at sample i (0 where the series is absent or
    // has no value for that interval).
    measured_ev_at: function (i) {
        var s = this.series[5];
        return (s && s.data[i] != undefined) ? (s.data[i] || 0) : 0;
    },

    // ---- data loading ----
    // Remap the 8 raw series from the data file to the series layout the
    // simulation expects, then compute the normalisation totals.
    _apply: function (result) {

        // Combine appliance (1), cooker (2) and lighting (3) into a single
        // "lac" (lights, appliances, cooking) demand series.
        var lac = result[1].data.map(function (v, i) {
            return (v || 0) + (result[2].data[i] || 0) + (result[3].data[i] || 0);
        });

        // The Agile (518384) and Cosy (520109) import feeds are stored ex-VAT;
        // domestic electricity supply carries 5% VAT, so gross the import
        // prices up here. This is the single point that feeds the cost calc,
        // the no-solar baseline, the volume-weighted average and the DP battery
        // optimiser. Export (399369) is left as-is: domestic export/SEG
        // payments are not subject to VAT.
        var VAT = 1.05;
        var gross = function (v) { return v == null ? v : v * VAT; };
        var agile_import = result[5].data.map(gross);
        var cosy_import = result[9] ? { data: result[9].data.map(gross) } : null;

        // Re-map to the series layout the simulation expects:
        // [0] solar, [1] lac demand, [2] heatpump, [3] agile import, [4] agile export,
        // [5] measured ev, [6] grid carbon intensity, [7] cosy import
        // ([6] and [7] are absent in older data files)
        this.series = [
            result[0],
            { data: lac },
            result[4],
            { data: agile_import },
            result[6],
            result[7],
            result[8] || null,
            cosy_import
        ];

        this.normalise();
    },

    // Fetch the cached data file, remap and normalise it, then invoke
    // callback(). If the fetch fails (no data file, or fetch unavailable) we
    // fall back to a synthetic year (see generateSyntheticData below) so the
    // page still works; usingSynthetic is set so the view can flag it.
    load: function (url, callback) {
        var self = this;
        var done = function () { if (callback) callback(); };

        var synth = function () {
            self.usingSynthetic = true;
            self._apply(generateSyntheticData());
            done();
        };

        if (typeof fetch === 'undefined') { synth(); return; }
        fetch(url)
            .then(function (r) { if (!r.ok) throw new Error('no data'); return r.json(); })
            .then(function (result) { self.usingSynthetic = false; self._apply(result); done(); })
            .catch(function () { synth(); });
    },

    // Sum the raw input series to annual kWh totals, used as the denominator
    // when scaling the shape data to the requested annual energy figures.
    normalise: function () {
        let power_to_kwh = this.interval / 3600000;
        let sum_kwh = function (series) {
            return series.data.reduce(function (acc, v) { return acc + (v || 0) * power_to_kwh; }, 0);
        };

        this.input = {
            solar_kwh: sum_kwh(this.series[0]),
            lac_kwh: sum_kwh(this.series[1]),
            heatpump_kwh: sum_kwh(this.series[2]),
            ev_kwh: this.series[5] ? sum_kwh(this.series[5]) : 0
        };
    },

    // Default parameter set. Callers can spread / merge over this.
    defaultParams: function () {
        return {
            // solar
            solar_kWp: 4,
            solar_kWh_per_kWp: 870,

            // demand
            lac_demand: 2120,
            heat_demand: 9610,
            heatpump_scop: 4.0,

            // electric vehicle
            ev_mode: 'simulated',     // 'simulated' charging profile or 'real' measured data
            ev_miles: 16000,          // miles per year
            ev_efficiency: 3.8,       // miles per kWh
            ev_charge_power: 7,       // kW charge rate
            ev_charge_start_hour: 0,  // start charging overnight (midnight); fractional ok (0.5 = 00:30)
            ev_charge_end_hour: 7,    // latest hour charging can continue to (fractional ok)

            // battery
            battery: {
                capacity: 0,
                soc_start: 0,
                // Inverter charge/discharge power limits (W). A real battery rating,
                // independent of the PV array size.
                charge_max: 3500,
                discharge_max: 3500,
                // Round-trip efficiency (0-1) is the user-facing control; run()
                // splits it evenly into charge/discharge efficiency (sqrt each).
                round_trip_efficiency: 0.8,
                // Dispatch strategy: 'greedy' (per-interval heuristic + the
                // scheduled windows below) or 'optimal' (globally near-optimal
                // perfect-foresight DP over the half-hourly agile prices; the
                // scheduled windows are then ignored — the DP subsumes them).
                dispatch: 'greedy',
                soc_levels: 100,   // SOC discretisation for 'optimal' (more = closer to LP)
                cycle_cost: 0,     // battery wear charged per kWh discharged (p/kWh), 'optimal' only
                // Forced peak discharge: empty remaining charge to load + grid in the window
                force_discharge_enable: false,
                force_discharge_start_hour: 16, // 4pm
                force_discharge_end_hour: 19,   // 7pmmax_runs
                // Overnight recharge from grid up to a target state of charge
                overnight_charge_enable: false,
                overnight_charge_start_hour: 0, // midnight
                overnight_charge_end_hour: 5,   // 5am
                overnight_charge_target_pct: 80
            },

            // tariff
            import_rate: 26, // p/kWh flat-rate import
            export_rate: 10, // p/kWh flat-rate export
            // Uniform multiplier on every import unit rate (feed, schedule or
            // flat), leaving export prices and standing charges unchanged —
            // 1.2 = a 20% rise in all import prices. Applied before battery
            // dispatch, so the optimiser sees the scaled prices.
            import_scale: 1,

            // Optional user-defined import tariff schedule. When set, the import
            // price for each interval comes from this time-of-day schedule rather
            // than the half-hourly Agile feed (series[3]); export stays at the flat
            // export_rate above. Shape: { schedule: [{ start: 'HH:MM', price }] }
            // where each entry's price (p/kWh, inc. VAT) applies from its start
            // time until the next entry, wrapping past midnight. null = use Agile.
            tariff: null,

            // Off-peak window. Used only to report how much grid import falls in
            // the window (annual.import_offpeak_kwh); it does not change battery
            // or EV dispatch. A caller applying a two-rate (peak/off-peak) tariff
            // can split the reported import on this volume.
            off_peak_start_hour: 0,
            off_peak_end_hour: 7,

            // SOC convergence: re-run feeding the final battery SOC back in as
            // the starting SOC, so the annual figures settle to a steady state.
            max_runs: 3
        };
    },

    // Run the simulation for the given parameters and return a result object.
    // Does not mutate the passed params object.
    run: function (params) {

        // ---- STEP 1: parameters ----
        // Merge over defaults so partial parameter sets work. Battery is merged
        // separately (onto a fresh default battery, so partial battery objects
        // keep defaults and the caller's object is never mutated).
        var p = Object.assign(this.defaultParams(), params || {});
        p.battery = Object.assign(this.defaultParams().battery, (params && params.battery) || {});

        // Round-trip efficiency is the single user-facing control; split it evenly
        // across charge and discharge so charge_eff * discharge_eff == round_trip.
        // (A caller may still pass charge_efficiency / discharge_efficiency directly
        // by omitting round_trip_efficiency.)
        if (p.battery.round_trip_efficiency != null) {
            var rt_eff = Math.sqrt(p.battery.round_trip_efficiency);
            p.battery.charge_efficiency = rt_eff;
            p.battery.discharge_efficiency = rt_eff;
        }

        var series = this.series;
        var data_start_time = this.data_start_time;
        var interval = this.interval;
        var time_at = this.time_at.bind(this);
        var measured_ev_at = this.measured_ev_at.bind(this);
        var input = this.input;

        let power_to_kwh = interval / 3600000;
        let max_runs = p.max_runs || 1;

        // ---- STEP 2: annual totals and normalisation factors ----
        // Derived demand totals (independent of the per-interval loop).
        // 'real' EV mode uses the recorded annual total, otherwise derive it
        // from annual mileage and efficiency.
        let heatpump_elec_kwh = p.heat_demand / p.heatpump_scop;
        let ev_elec_kwh = (p.ev_mode == 'real') ? input.ev_kwh : p.ev_miles / p.ev_efficiency;
        let total_elec_kwh = p.lac_demand + heatpump_elec_kwh + ev_elec_kwh;

        // Normalisation factors scale the raw shape series to the requested
        // annual energy figures: factor = (kWh we want) / (kWh the raw series
        // happens to contain). Multiplying every sample of a shape by its factor
        // preserves the shape exactly while making its annual total the
        // requested one. Solar is per-kWp, so it is additionally multiplied by
        // solar_kWp in the pre-pass below.
        let solar_normalisation_factor = p.solar_kWh_per_kWp / input.solar_kwh;
        let lac_normalisation_factor = p.lac_demand / input.lac_kwh;
        let heatpump_normalisation_factor = heatpump_elec_kwh / input.heatpump_kwh;

        let months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

        // EV: charge overnight at fixed power until the day's energy need is met
        let ev_daily_kwh = ev_elec_kwh / 365;

        // Battery charge/discharge power caps (W) come from p.battery.charge_max /
        // discharge_max — a real inverter rating, independent of the PV array size.
        // (Tying them to solar_kWp previously crippled battery-only arbitrage: with
        // no PV the cap collapsed to 0 and the DP could only inch the SOC one
        // quantisation level per interval.)
        let overnight_target_soc = p.battery.capacity * p.battery.overnight_charge_target_pct / 100;

        // ---- STEP 3: pre-pass, per-interval solar and demand ----
        // Pre-pass: solar generation (W) and total demand (W) per interval.
        // Neither depends on battery state, so we build them once here and reuse
        // them across every SOC-convergence pass and the optimal-dispatch DP.
        let n_intervals = series[0].data.length;
        let solar_w = new Array(n_intervals);
        let demand_w = new Array(n_intervals);
        // Per-load demand (W) kept alongside the blended total so grid / solar /
        // battery supply can later be attributed to each load by its share of
        // each interval's demand. lac carries lights+appliances+cooking.
        let lac_w = new Array(n_intervals);
        let hp_w = new Array(n_intervals);
        let ev_w = new Array(n_intervals);
        let prepass_ev_today = 0;
        let prepass_day = new Date(data_start_time).getDate();
        for (var pi = 0; pi < n_intervals; pi++) {
            let date = new Date(time_at(pi));
            let hour = date.getHours();
            // Fractional hour (e.g. 0.5 = 00:30) so the EV charge window can start
            // / end on a half-hour, matching tariff bands like Octopus Go (00:30).
            let hour_frac = hour + date.getMinutes() / 60;
            let solarpv = series[0].data[pi] * solar_normalisation_factor * p.solar_kWp;
            let lac = series[1].data[pi] * lac_normalisation_factor;
            let heatpump = series[2].data[pi] * heatpump_normalisation_factor;
            let ev = 0;
            if (p.ev_mode == 'real') {
                ev = measured_ev_at(pi);
            } else {
                if (date.getDate() != prepass_day) { prepass_day = date.getDate(); prepass_ev_today = 0; }
                if (ev_daily_kwh > 0 &&
                    hour_frac >= p.ev_charge_start_hour && hour_frac < p.ev_charge_end_hour &&
                    prepass_ev_today < ev_daily_kwh) {
                    ev = p.ev_charge_power * 1000;
                    let ev_kwh = ev * power_to_kwh;
                    if (prepass_ev_today + ev_kwh > ev_daily_kwh) {
                        ev_kwh = ev_daily_kwh - prepass_ev_today;
                        ev = ev_kwh / power_to_kwh;
                    }
                    prepass_ev_today += ev_kwh;
                }
            }
            solar_w[pi] = solarpv;
            lac_w[pi] = lac;
            hp_w[pi] = heatpump;
            ev_w[pi] = ev;
            demand_w[pi] = lac + heatpump + ev;
        }

        // ---- STEP 4: per-interval prices ----
        // Per-interval import / export prices (p/kWh). Each side is sourced
        // independently via p.tariff.import / p.tariff.export:
        //   'agile'    – the half-hourly feed (series[3] import, series[4] export)
        //   'cosy'     – the Octopus Cosy price feed (series[7], import only):
        //                the real historical rates, including price-cap resets,
        //                rather than a single period's band table
        //   'flat'     – the constant import_rate / export_rate
        //   'schedule' – a user-defined time-of-day band table (p.tariff.schedule)
        // Both default to the Agile feed (so an absent p.tariff = old behaviour).
        // Built once here so the DP and the main loop price against the same arrays.
        let tariff = p.tariff || {};
        let import_src = tariff.import || 'agile';
        let export_src = tariff.export || 'agile';
        // Older data files lack the Cosy series; fall back to pricing the
        // caller's band table so the build still runs (the synthetic dataset
        // carries a Cosy series, so this only fires on a stale data.json).
        if (import_src === 'cosy' && !(series[7] && series[7].data && series[7].data.length >= n_intervals)) {
            import_src = 'schedule';
        }
        let import_rate_arr = import_src === 'cosy' ? series[7].data : series[3].data;
        let export_rate_arr = series[4].data;
        let import_is_feed = (import_src === 'agile' || import_src === 'cosy');
        if (!import_is_feed || export_src !== 'agile') {
            // Time-of-day band lookup, built only when a side is 'schedule'. Bands
            // are {minutes-of-day, price, export}, sorted; minutes parsed from a
            // numeric `minutes` field or a 'HH:MM' `start` string. Export falls back
            // to the flat export_rate when a band omits it.
            let band_at = null;
            if (tariff.schedule && tariff.schedule.length) {
                let sched = tariff.schedule.map(function (e) {
                    var m = (typeof e.minutes === 'number') ? e.minutes
                        : (function (s) { var x = String(s).split(':'); return (+x[0]) * 60 + (+(x[1] || 0)); })(e.start);
                    return { minutes: m, price: e.price, export: (e.export != null ? e.export : p.export_rate) };
                }).sort(function (a, b) { return a.minutes - b.minutes; });
                // Latest band at or before the time of day; before the first start we
                // wrap to the last band (the overnight band).
                band_at = function (min_of_day) {
                    var band = sched[sched.length - 1];
                    for (var s = 0; s < sched.length; s++) {
                        if (min_of_day >= sched[s].minutes) band = sched[s]; else break;
                    }
                    return band;
                };
            }
            if (!import_is_feed) import_rate_arr = new Array(n_intervals);
            if (export_src !== 'agile') export_rate_arr = new Array(n_intervals);
            for (var ri = 0; ri < n_intervals; ri++) {
                var band = null;
                if ((import_src === 'schedule' || export_src === 'schedule') && band_at) {
                    let d = new Date(time_at(ri));
                    band = band_at(d.getHours() * 60 + d.getMinutes());
                }
                if (import_src === 'schedule') import_rate_arr[ri] = band.price;
                else if (import_src === 'flat') import_rate_arr[ri] = p.import_rate;
                if (export_src === 'schedule') export_rate_arr[ri] = band.export;
                else if (export_src === 'flat') export_rate_arr[ri] = p.export_rate;
            }
        }

        // Import-price scaling. Copied, never in place — the feed arrays are the
        // shared dataset series. p.import_rate is scaled too (our local merged
        // copy) so the flat-rate accounting (grid_cost_flat) stays consistent.
        if (p.import_scale !== 1 && p.import_scale > 0) {
            import_rate_arr = import_rate_arr.map(function (v) { return v * p.import_scale; });
            p.import_rate = p.import_rate * p.import_scale;
        }

        // ---- STEP 5: optional whole-year optimal battery schedule ----
        // Optimal dispatch: compute the whole-year schedule once, up front.
        // Perfect foresight over the half-hourly import/export prices.
        let optimal = (p.battery.dispatch === 'optimal' && p.battery.capacity > 0);
        let dp_charge_w, dp_discharge_w, dp_soc;
        if (optimal) {
            let sched = optimiseBatteryDP(solar_w, demand_w, import_rate_arr, export_rate_arr, {
                capacity: p.battery.capacity,
                soc_levels: p.battery.soc_levels,
                power_to_kwh: power_to_kwh,
                charge_efficiency: p.battery.charge_efficiency,
                discharge_efficiency: p.battery.discharge_efficiency,
                charge_max: p.battery.charge_max,
                discharge_max: p.battery.discharge_max,
                cycle_cost: p.battery.cycle_cost,
                initial_soc: p.battery.soc_start
            });
            dp_charge_w = sched.charge_w;
            dp_discharge_w = sched.discharge_w;
            dp_soc = sched.soc;
        }

        // Result holder, (re)populated by each pass below.
        var result;

        // ---- STEPS 6-7, wrapped in the SOC convergence loop ----
        // SOC convergence loop: feed the final SOC back in as the starting SOC
        // until it settles or we hit max_runs. Each pass re-simulates the whole
        // year from scratch (the accumulators below are rebuilt every pass), so
        // only the last pass's numbers survive into the result.
        let battery_soc_start = p.battery.soc_start;
        let run_count = 0;

        do {
            run_count++;

            // Monthly breakdown. `table` holds one row per month (the single
            // source of monthly figures, including the end-of-month battery SOC);
            // `timestamps` holds the [start, end] of each month for zooming.
            // The view derives its plot series from the table.
            let monthly = {
                table: [],
                timestamps: []
            };

            // power series for the power view
            let solar_data = [];
            let demand_data = [];
            let soc_data = [];

            // Running energy/cost totals. `annual` accumulates over the whole
            // year; `mtot` accumulates the current month and is reset at each
            // month boundary. Both share the same shape.
            let new_totals = function () {
                return {
                    solar_kwh: 0, demand_kwh: 0, import_kwh: 0, export_kwh: 0,
                    agile_import_cost: 0, agile_export_earnings: 0
                };
            };
            let add_interval = function (t, solar_kwh, demand_kwh, import_kwh, export_kwh, import_cost, export_earnings) {
                t.solar_kwh += solar_kwh;
                t.demand_kwh += demand_kwh;
                t.import_kwh += import_kwh;
                t.export_kwh += export_kwh;
                t.agile_import_cost += import_cost;
                t.agile_export_earnings += export_earnings;
            };
            let annual = new_totals();
            let mtot = new_totals();

            // Per-load electricity attribution. Each interval's grid import,
            // on-site solar and battery discharge are shared across the loads
            // present in that interval in proportion to their share of demand,
            // so the electricity each load (lac = baseload+cooking, heat pump,
            // EV) actually received can later be priced. grid_cost is the agile
            // (half-hourly) import cost; grid_cost_flat the flat-rate equivalent.
            let load_attr = {
                lac: { grid_kwh: 0, grid_cost: 0, grid_cost_flat: 0, solar_kwh: 0, battery_kwh: 0 },
                hp:  { grid_kwh: 0, grid_cost: 0, grid_cost_flat: 0, solar_kwh: 0, battery_kwh: 0 },
                ev:  { grid_kwh: 0, grid_cost: 0, grid_cost_flat: 0, solar_kwh: 0, battery_kwh: 0 }
            };
            // Battery energy sourcing, so a per-kWh cost can be put on the energy
            // the battery delivers: charge split into grid (priced at the import
            // rate) vs solar surplus (an opportunity cost = forgone export),
            // against the total energy discharged (to load or export).
            let bat_flow = {
                discharge_kwh: 0,
                charge_grid_kwh: 0, charge_grid_cost: 0, charge_grid_cost_flat: 0,
                charge_solar_kwh: 0
            };

            // Annual-only agile accumulators.
            // Cost of meeting all demand from agile import, no solar/battery (baseline for saving %)
            let annual_agile_no_solar_cost = 0;
            // Grid import that falls in the off-peak window (kWh).
            let annual_import_offpeak_kwh = 0;
            // Volume-weighted average agile price accumulators (p/kWh * kWh)
            let agile_import_rate_sum = 0;
            let agile_export_rate_sum = 0;

            // Half-hourly grid carbon intensity (series[6], gCO2/kWh), when the
            // data file carries it. Import carbon is the import in each interval
            // times that interval's intensity; export is credited the same way,
            // valuing exported solar at the grid intensity at the time of export.
            let carbon_arr = (series[6] && series[6].data && series[6].data.length >= n_intervals)
                ? series[6].data : null;
            let import_carbon_g = 0;   // gCO2 (import_kwh * g/kWh)
            let export_carbon_g = 0;

            let battery_soc = battery_soc_start;
            let month = new Date(data_start_time).getMonth();
            let month_start = data_start_time;

            let bat = p.battery;

            // Charge the battery with up to `power` (W), capping SOC at `cap`
            // (kWh) and applying charge losses. Returns the power actually drawn.
            let charge_battery = function (power, cap) {
                let charge = power;
                let soc_inc = charge * bat.charge_efficiency * power_to_kwh;
                if (battery_soc + soc_inc > cap) {
                    soc_inc = cap - battery_soc;
                    charge = soc_inc / power_to_kwh / bat.charge_efficiency;
                }
                battery_soc += soc_inc;
                return charge;
            };

            // Discharge the battery by up to `power` (W), limited by available
            // SOC and applying discharge losses. Returns the power delivered.
            let discharge_battery = function (power) {
                let discharge = power;
                let soc_dec = discharge / bat.discharge_efficiency * power_to_kwh;
                if (battery_soc - soc_dec < 0) {
                    soc_dec = battery_soc;
                    discharge = soc_dec / power_to_kwh * bat.discharge_efficiency;
                }
                battery_soc -= soc_dec;
                return discharge;
            };

            // ---- STEP 6: the main per-interval loop ----
            // solar - demand -> battery -> grid, then cost, attribute and
            // accumulate. One iteration is one 15-minute interval of the year.
            for (var i = 0; i < n_intervals; i++) {

                let time = time_at(i);
                let date = new Date(time);
                let hour = date.getHours();

                // Solar generation (W) and total demand (W), precomputed above.
                let solarpv = solar_w[i];
                let demand = demand_w[i];

                // Import / export rates (p/kWh) — Agile feed or, if a user-defined
                // tariff schedule is set, its time-of-day price (built above).
                let import_rate = import_rate_arr[i];
                let export_rate = export_rate_arr[i];

                // Balance of generation minus demand (W), before the battery.
                let balance = solarpv - demand;

                // Time-of-day windows for scheduled battery behaviour.
                let in_force_discharge = bat.force_discharge_enable &&
                    hour >= bat.force_discharge_start_hour && hour < bat.force_discharge_end_hour;
                let in_overnight_charge = bat.overnight_charge_enable &&
                    hour >= bat.overnight_charge_start_hour && hour < bat.overnight_charge_end_hour;

                // Battery: each branch adjusts `balance` by the power actually
                // charged (drawn from balance) or discharged (added to balance).
                // bat_charge_w / bat_discharge_w record those powers (W) so the
                // energy can be attributed and priced below.
                let bat_charge_w = 0, bat_discharge_w = 0;
                if (bat.capacity > 0) {
                    if (optimal) {
                        // Pre-computed globally near-optimal dispatch (see
                        // optimiseBatteryDP). charge/discharge are grid-side W;
                        // SOC is taken straight from the optimised trajectory.
                        bat_charge_w = dp_charge_w[i];
                        bat_discharge_w = dp_discharge_w[i];
                        balance -= bat_charge_w;
                        balance += bat_discharge_w;
                        battery_soc = dp_soc[i];
                    } else if (in_force_discharge) {
                        // Forced peak discharge: empty remaining charge to load + grid
                        bat_discharge_w = discharge_battery(bat.discharge_max);
                        balance += bat_discharge_w;
                    } else if (in_overnight_charge && battery_soc < overnight_target_soc) {
                        // Overnight recharge from grid up to the target SOC
                        bat_charge_w = charge_battery(bat.charge_max, overnight_target_soc);
                        balance -= bat_charge_w;
                    } else if (balance > 0) {
                        // Charge from solar surplus
                        bat_charge_w = charge_battery(balance, bat.capacity);
                        balance -= bat_charge_w;
                    } else {
                        // Discharge to meet demand
                        bat_discharge_w = discharge_battery(-balance);
                        balance += bat_discharge_w;
                    }
                }

                // Grid import / export for this interval (kWh).
                let import_kwh = (balance < 0 ? -balance : 0) * power_to_kwh;
                let export_kwh = (balance > 0 ? balance : 0) * power_to_kwh;
                let solar_kwh = solarpv * power_to_kwh;
                let demand_kwh = demand * power_to_kwh;

                // Agile cost / earnings for this interval (rates in p/kWh -> £)
                let import_cost = import_kwh * import_rate * 0.01;
                let export_earnings = export_kwh * export_rate * 0.01;

                add_interval(annual, solar_kwh, demand_kwh, import_kwh, export_kwh, import_cost, export_earnings);
                add_interval(mtot, solar_kwh, demand_kwh, import_kwh, export_kwh, import_cost, export_earnings);

                // ---- battery energy sourcing ----
                // Charge is met from solar surplus first (solar beyond this
                // interval's demand), then from the grid.
                let surplus_for_charge = solarpv - demand;
                if (surplus_for_charge < 0) surplus_for_charge = 0;
                let charge_solar_w = Math.min(bat_charge_w, surplus_for_charge);
                let charge_grid_kwh = (bat_charge_w - charge_solar_w) * power_to_kwh;
                bat_flow.discharge_kwh += bat_discharge_w * power_to_kwh;
                bat_flow.charge_solar_kwh += charge_solar_w * power_to_kwh;
                bat_flow.charge_grid_kwh += charge_grid_kwh;
                bat_flow.charge_grid_cost += charge_grid_kwh * import_rate * 0.01;
                bat_flow.charge_grid_cost_flat += charge_grid_kwh * p.import_rate * 0.01;

                // ---- per-load attribution ----
                // Demand not met from the grid is served on-site, split into
                // solar-direct (up to the on-site need) then battery. Each supply
                // source is then shared across the loads by their demand share.
                if (demand > 0) {
                    let onsite_kwh = demand_kwh - import_kwh;
                    if (onsite_kwh < 0) onsite_kwh = 0;
                    // The loads' own grid draw: total import less what went into
                    // the battery. When the battery grid-charges alongside the
                    // loads, import exceeds demand — the surplus is charging
                    // energy, already priced separately via bat_flow, so it must
                    // not be attributed to the loads too.
                    let grid_to_load_kwh = demand_kwh - onsite_kwh;
                    let solar_to_load_kwh = Math.min(solar_kwh, onsite_kwh);
                    let battery_to_load_kwh = onsite_kwh - solar_to_load_kwh;
                    let loads = [[load_attr.lac, lac_w[i]], [load_attr.hp, hp_w[i]], [load_attr.ev, ev_w[i]]];
                    for (var li = 0; li < loads.length; li++) {
                        let a = loads[li][0];
                        let share = loads[li][1] / demand;
                        let g = grid_to_load_kwh * share;
                        a.grid_kwh += g;
                        a.grid_cost += g * import_rate * 0.01;
                        a.grid_cost_flat += g * p.import_rate * 0.01;
                        a.solar_kwh += solar_to_load_kwh * share;
                        a.battery_kwh += battery_to_load_kwh * share;
                    }
                }

                // Grid import falling in the off-peak window (for two-rate tariffs)
                if (hour >= p.off_peak_start_hour && hour < p.off_peak_end_hour) {
                    annual_import_offpeak_kwh += import_kwh;
                }

                // Baseline: full demand imported at the agile import price (no solar/battery)
                annual_agile_no_solar_cost += demand_kwh * import_rate * 0.01;
                // For volume-weighted average agile prices
                agile_import_rate_sum += import_rate * import_kwh;
                agile_export_rate_sum += export_rate * export_kwh;

                // Grid carbon at this interval's intensity
                if (carbon_arr) {
                    let intensity = carbon_arr[i] || 0;
                    import_carbon_g += import_kwh * intensity;
                    export_carbon_g += export_kwh * intensity;
                }

                // Roll up monthly totals for graph and table at month boundaries.
                let lastMonth = month;
                month = date.getMonth();
                if (month != lastMonth) {
                    monthly.timestamps.push([month_start, time]);
                    month_start = time;

                    // Table row: month number/label, the month's totals, the
                    // end-of-month SOC, and two derived costs. The view plots its
                    // chart series straight off these rows.
                    monthly.table.push(Object.assign({ m: lastMonth + 1, month: months[lastMonth] }, mtot, {
                        soc: battery_soc,
                        agile_cost: mtot.agile_import_cost - mtot.agile_export_earnings,
                        flat_cost: (mtot.import_kwh * p.import_rate - mtot.export_kwh * p.export_rate) * 0.01
                    }));

                    mtot = new_totals();
                }

                // Store values only; timestamps are added when plotting.
                solar_data.push(solarpv);
                demand_data.push(demand);
                soc_data.push(battery_soc);
            }

            // ---- STEP 7: headline annual figures and the result object ----
            // Flat-rate cost (comparison baseline)
            let annual_cost = (annual.import_kwh * p.import_rate * 0.01) - (annual.export_kwh * p.export_rate * 0.01);
            let saving = 100 * (1 - (annual_cost / (p.import_rate * annual.demand_kwh * 0.01)));
            // Self-sufficiency: share of demand met locally (not imported)
            let prc_from_solar = 100 * (annual.demand_kwh - annual.import_kwh) / annual.demand_kwh;
            // Self-consumption: share of solar generation used on-site (not exported)
            let prc_self_consumption = annual.solar_kwh > 0 ? 100 * (annual.solar_kwh - annual.export_kwh) / annual.solar_kwh : 0;

            // Agile (half-hourly) tariff results
            let annual_agile_cost = annual.agile_import_cost - annual.agile_export_earnings;
            // Volume-weighted average agile prices (p/kWh)
            let avg_agile_import_rate = annual.import_kwh > 0 ? agile_import_rate_sum / annual.import_kwh : 0;
            let avg_agile_export_rate = annual.export_kwh > 0 ? agile_export_rate_sum / annual.export_kwh : 0;
            // Saving vs meeting all demand from agile import with no solar/battery
            let agile_saving = annual_agile_no_solar_cost > 0 ? 100 * (1 - (annual_agile_cost / annual_agile_no_solar_cost)) : 0;

            result = {
                // Annual (whole-year) results.
                annual: {
                    // derived demand
                    heatpump_elec_kwh: heatpump_elec_kwh,
                    ev_elec_kwh: ev_elec_kwh,
                    total_elec_kwh: total_elec_kwh,

                    // energy
                    solar_kwh: annual.solar_kwh,
                    demand_kwh: annual.demand_kwh,
                    import_kwh: annual.import_kwh,
                    import_offpeak_kwh: annual_import_offpeak_kwh,
                    export_kwh: annual.export_kwh,
                    prc_from_solar: prc_from_solar,
                    prc_self_consumption: prc_self_consumption,

                    // flat-rate tariff
                    cost: annual_cost,
                    saving: saving,

                    // agile tariff
                    agile_import_cost: annual.agile_import_cost,
                    agile_export_earnings: annual.agile_export_earnings,
                    agile_cost: annual_agile_cost,
                    agile_saving: agile_saving,
                    avg_agile_import_rate: avg_agile_import_rate,
                    avg_agile_export_rate: avg_agile_export_rate,

                    // half-hourly grid carbon (null when the dataset lacks the
                    // carbon intensity series)
                    import_co2_kg: carbon_arr ? import_carbon_g / 1000 : null,
                    export_co2_kg: carbon_arr ? export_carbon_g / 1000 : null,
                    // volume-weighted average intensity of import / export (g/kWh)
                    avg_import_intensity: (carbon_arr && annual.import_kwh > 0) ? import_carbon_g / annual.import_kwh : null,
                    avg_export_intensity: (carbon_arr && annual.export_kwh > 0) ? export_carbon_g / annual.export_kwh : null,

                    // per-load electricity attribution & battery energy sourcing
                    load_attr: load_attr,
                    battery_flow: bat_flow
                },

                // Monthly breakdown: one table row per month (the view derives
                // its plot series from these) plus the month boundary timestamps.
                monthly: monthly,

                // 15-minute power series (values only) for the power view
                solar_data: solar_data,
                demand_data: demand_data,
                soc_data: soc_data,

                // battery state
                battery_soc_end: battery_soc,
                run_count: run_count
            };

            // Feed the final SOC back in for the next pass.
            battery_soc_start = battery_soc;

        } while (!optimal && result.battery_soc_end > 10 && run_count < max_runs);

        return result;
    }
};

// ---- synthetic data ----
// A small seeded PRNG (mulberry32) and a generator that produces a realistic
// synthetic year in the same 8-series raw shape as the data file:
//   [0] solar [1] appliance [2] cooker [3] lighting
//   [4] heatpump [5] agile import p/kWh [6] agile export p/kWh [7] measured EV (W)
//   [8] grid carbon intensity gCO2/kWh
// load() falls back to this when the live data file can't be fetched, so any
// tool building on the model still has something to run against.
function mulberry32(a) {
    return function () {
        a |= 0; a = a + 0x6D2B79F5 | 0;
        var t = Math.imul(a ^ a >>> 15, 1 | a);
        t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
        return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
}

function generateSyntheticData() {
    var start = model.data_start_time;
    var interval = model.interval; // s
    var n = 365 * 96;
    var rnd = mulberry32(20250601);
    var solar = [], app = [], cook = [], light = [], hp = [], imp = [], exp = [], ev = [], carbon = [], cosy = [];
    var TWO_PI = Math.PI * 2;
    // per-day random factors
    var cloud = [], evNight = [];
    for (var d = 0; d < 366; d++) { cloud[d] = 0.55 + 0.45 * rnd(); evNight[d] = rnd(); }
    for (var i = 0; i < n; i++) {
        var t = start + i * interval * 1000;
        var dt = new Date(t);
        var h = dt.getHours() + dt.getMinutes() / 60;
        var doy = Math.floor((t - new Date(dt.getFullYear(), 0, 0).getTime()) / 86400000);
        var dayIdx = Math.floor(i / 96);
        // seasonal: 1 at midsummer (~day 172), 0 at midwinter
        var summer = 0.5 * (1 + Math.cos((doy - 172) / 365.25 * TWO_PI));
        // ---- solar ----
        var dayHalf = 3.6 + 3.2 * summer;           // half-day length in hours
        var s = 0;
        if (Math.abs(h - 13) < dayHalf) {
            var c = Math.cos(((h - 13) / dayHalf) * (Math.PI / 2));
            s = Math.pow(Math.max(0, c), 1.25) * (0.32 + 0.68 * summer) * cloud[dayIdx];
        }
        solar.push(s * 4000); // arbitrary W shape, gets normalised
        // ---- appliances (base + bumps) ----
        var a = 80 + 30 * Math.sin(h / 24 * TWO_PI);
        a += 220 * Math.exp(-Math.pow(h - 7.5, 2) / 1.5);  // morning
        a += 300 * Math.exp(-Math.pow(h - 19, 2) / 3.0);   // evening
        a += 40 * rnd();
        app.push(Math.max(20, a));
        // ---- cooker spikes ----
        var ck = 0;
        ck += 1500 * Math.exp(-Math.pow(h - 7.7, 2) / 0.12);
        ck += 900 * Math.exp(-Math.pow(h - 12.7, 2) / 0.15);
        ck += 2200 * Math.exp(-Math.pow(h - 18.4, 2) / 0.18);
        cook.push(ck);
        // ---- lighting (evening + early morning, seasonal) ----
        var darkness = 0.35 + 0.65 * (1 - summer);
        var lt = 0;
        lt += 180 * Math.exp(-Math.pow(h - 7, 2) / 2.0) * darkness;
        lt += 260 * Math.exp(-Math.pow(h - 21, 2) / 4.0) * darkness;
        light.push(lt);
        // ---- heat pump (electrical demand shape, seasonal) ----
        var winter = 1 - summer;
        var hpv = winter * (260 + 180 * Math.exp(-Math.pow(h - 7, 2) / 4) + 160 * Math.exp(-Math.pow(h - 18, 2) / 6) + 60 * Math.sin(h / 24 * TWO_PI));
        hp.push(Math.max(0, hpv));
        // ---- agile import p/kWh ----
        var ir = 22;
        if (h >= 0 && h < 5) ir = 10 + 3 * rnd();              // cheap overnight
        else if (h >= 10 && h < 15) ir = 15 + 5 * (1 - summer);   // midday solar dip
        else if (h >= 16 && h < 19.5) ir = 30 + 9 * rnd();      // evening peak
        else ir = 21 + 4 * Math.sin(h / 24 * TWO_PI);
        ir += (1 - summer) * 4 - 2;                          // a touch pricier in winter
        imp.push(Math.max(4, ir + (rnd() - 0.5) * 2));
        // ---- agile export p/kWh ----
        var er = 5 + 10 * Math.max(0, Math.cos(((h - 13) / 6) * (Math.PI / 2)));
        if (h >= 16 && h < 19.5) er = 12 + 4 * rnd();
        exp.push(Math.max(2, er + (rnd() - 0.5) * 1.5));
        // ---- measured EV (W) ----
        ev.push(0);
        // ---- grid carbon intensity gCO2/kWh ----
        // Higher in winter, dips with midday solar, bumps at the evening peak
        // when gas sets the margin.
        var ci = 130 + 70 * (1 - summer);
        ci -= 80 * summer * Math.max(0, Math.cos(((h - 13) / 6) * (Math.PI / 2)));
        if (h >= 16 && h < 19.5) ci += 40;
        carbon.push(Math.max(20, Math.round(ci + (rnd() - 0.5) * 20)));
        // ---- cosy import p/kWh (ex-VAT, like the real feed) ----
        // The fixed Cosy band structure at region K spring-2026 rates: cheap
        // windows 04-07 / 13-16 / 22-24, a teatime peak 16-19, day rate between.
        var cz = 25.36;
        if ((h >= 4 && h < 7) || (h >= 13 && h < 16) || h >= 22) cz = 12.45;
        else if (h >= 16 && h < 19) cz = 38.05;
        cosy.push(cz);
    }
    // EV: charge on ~64% of nights, from 00:30, 4-8 intervals at 7kW
    for (var d2 = 0; d2 < 365; d2++) {
        if (evNight[d2] < 0.64) {
            var base = d2 * 96 + 2; // ~00:30
            var len = 4 + Math.floor(rnd() * 5);
            for (var k = 0; k < len; k++) { if (base + k < n) ev[base + k] = 7000; }
        }
    }
    return [
        { name: 'solar', data: solar },
        { name: 'appliance', data: app },
        { name: 'cooker', data: cook },
        { name: 'lighting', data: light },
        { name: 'heatpump', data: hp },
        { name: 'agile_import', data: imp },
        { name: 'agile_export', data: exp },
        { name: 'measured_ev', data: ev },
        { name: 'carbon_intensity', data: carbon },
        { name: 'cosy_import', data: cosy }
    ];
}

// ---- optimal battery dispatch (dynamic programming) ----
// Near-optimal perfect-foresight dispatch. State-of-charge is discretised into
// `soc_levels` steps and a forward DP over the whole horizon finds the cheapest
// schedule against the half-hourly agile prices. It converges to the LP optimum
// as soc_levels grows, but is pure JS with no solver dependency.
//
// Why this captures most of the LP's value: a home battery cycles roughly daily,
// so cross-horizon SOC coupling is weak (the LP optimiser itself splits the year
// in half and barely loses anything). The DP handles the time-coupling, the
// asymmetric charge/discharge efficiency and the cycle cost exactly — only the
// SOC quantisation separates it from the LP optimum.
//
// All powers are grid-side watts, matching model.run()'s `balance` convention:
// charge_w is drawn from balance (before charge losses), discharge_w is added to
// balance (after discharge losses). Returns { charge_w, discharge_w, soc } arrays
// with one entry per interval (soc is kWh at the end of each interval).
function optimiseBatteryDP(solar_w, demand_w, import_rate, export_rate, opts) {
    var N = solar_w.length;
    var cap = opts.capacity;
    var K = Math.max(2, Math.round(opts.soc_levels || 100));   // SOC steps
    var nLev = K + 1;                                          // SOC levels (states)
    var step = cap / K;                                        // kWh per level
    var p2k = opts.power_to_kwh;                               // W * interval -> kWh
    var ceff = opts.charge_efficiency;
    var deff = opts.discharge_efficiency;
    var pmaxCh = opts.charge_max;                              // W
    var pmaxDch = opts.discharge_max;                          // W
    var cycle = (opts.cycle_cost || 0) * 0.01;                 // £ per grid-side kWh discharged
    var SOC_PEN = 1e-9;                                        // tie-break: prefer holding less

    // Reachable SOC-level change per slot, bounded by the power limits.
    var upLevels = Math.floor((pmaxCh * ceff * p2k) / step);   // charging raises SOC
    var dnLevels = Math.floor((pmaxDch / deff * p2k) / step);  // discharging lowers SOC
    if (upLevels < 1) upLevels = 1; if (upLevels > K) upLevels = K;
    if (dnLevels < 1) dnLevels = 1; if (dnLevels > K) dnLevels = K;

    // Battery grid power (W) and cycle cost (£) per SOC-level delta. Both depend
    // only on the delta, not on the slot or the absolute SOC, so precompute once.
    var dLo = -dnLevels, dHi = upLevels;
    var dN = dHi - dLo + 1;
    var batPower = new Float64Array(dN);   // >0 discharge (adds to balance), <0 charge
    var cycleCost = new Float64Array(dN);
    for (var d = dLo; d <= dHi; d++) {
        var dsoc = d * step;               // cell-side kWh change
        var di = d - dLo;
        if (dsoc >= 0) {                   // charging (d == 0 -> idle, zero power)
            var inKwh = dsoc / ceff;       // grid-side energy drawn
            batPower[di] = -(inKwh / p2k);
            cycleCost[di] = 0;
        } else {                           // discharging
            var outKwh = (-dsoc) * deff;   // grid-side energy delivered
            batPower[di] = outKwh / p2k;
            cycleCost[di] = cycle * outKwh;
        }
    }

    // SOC tie-break penalty per level (nudges the solver off degenerate plateaus).
    var pen = new Float64Array(nLev);
    for (var s = 0; s < nLev; s++) pen[s] = SOC_PEN * s * step;

    var INF = Infinity;
    var dp = new Float64Array(nLev); dp.fill(INF);
    var newdp = new Float64Array(nLev);
    var s0 = Math.round((opts.initial_soc || 0) / step);
    if (s0 < 0) s0 = 0; if (s0 > K) s0 = K;
    dp[s0] = 0;

    // choice[t*nLev + sp] = SOC level at the start of slot t that optimally
    // reaches level sp at its end (for backtracking the schedule afterwards).
    var choice = new Int16Array(N * nLev);

    for (var t = 0; t < N; t++) {
        newdp.fill(INF);
        var base = t * nLev;
        var net = solar_w[t] - demand_w[t];                     // W, before battery
        var ir = import_rate[t] * 0.01, er = export_rate[t] * 0.01;  // £/kWh
        for (var dd = dLo; dd <= dHi; dd++) {
            var idx = dd - dLo;
            var balance = net + batPower[idx];                  // W
            // Grid cost for this slot: import costs, export earns (negative cost).
            var slotCost = (balance < 0 ? (-balance) * p2k * ir : -(balance * p2k * er))
                         + cycleCost[idx];
            // Valid start levels s such that sp = s + dd stays within [0, K].
            var sStart = dd > 0 ? 0 : -dd;
            var sEnd = dd > 0 ? K - dd : K;
            for (var ss = sStart; ss <= sEnd; ss++) {
                var from = dp[ss];
                if (from === INF) continue;
                var sp = ss + dd;
                var cand = from + slotCost + pen[sp];
                if (cand < newdp[sp]) { newdp[sp] = cand; choice[base + sp] = ss; }
            }
        }
        var tmp = dp; dp = newdp; newdp = tmp;   // swap rows
    }

    // Cheapest terminal SOC, then backtrack to recover the dispatch + trajectory.
    var sBest = 0, best = INF;
    for (var se = 0; se < nLev; se++) if (dp[se] < best) { best = dp[se]; sBest = se; }

    var charge_w = new Float64Array(N);
    var discharge_w = new Float64Array(N);
    var soc = new Float64Array(N);
    var cur = sBest;
    for (var tb = N - 1; tb >= 0; tb--) {
        var prev = choice[tb * nLev + cur];
        var bp = batPower[(cur - prev) - dLo];
        if (bp < 0) charge_w[tb] = -bp; else discharge_w[tb] = bp;
        soc[tb] = cur * step;     // SOC at end of slot tb
        cur = prev;
    }
    return { charge_w: charge_w, discharge_w: discharge_w, soc: soc };
}

// Expose the generator on the model so callers in either environment can reach
// it (and so load()'s fallback works without a separate global script).
model.generateSyntheticData = generateSyntheticData;
model.mulberry32 = mulberry32;
model.optimiseBatteryDP = optimiseBatteryDP;

// Expose as a CommonJS module too, so the model can be unit-tested / reused
// outside the browser. Harmless in the browser where module is undefined.
if (typeof module !== 'undefined' && module.exports) {
    module.exports = model;
}
