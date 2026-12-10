<script src="https://cdn.jsdelivr.net/npm/vue@2"></script>

<style>
    #app { --hm-good: #0a7a2a; --hm-warn: #9a5b00; --hm-bad: #b42318; --hm-meter: #257de0; }
    #app .hm-card { border: 1px solid #e3e3e3; border-radius: 8px; padding: 16px 18px; margin-bottom: 18px; background: #fff; }
    #app .hm-card h5 { margin-bottom: 4px; }
    #app .hm-sub { color: #666; font-size: 14px; }
    #app .hm-infobox { background: #eef5fc; border-left: 3px solid #257de0; padding: 10px 12px; font-size: 14px; border-radius: 0 6px 6px 0; }
    #app .hm-warnbox { background: #fff6e5; border-left: 3px solid #d98a00; padding: 10px 12px; font-size: 14px; border-radius: 0 6px 6px 0; }

    #app .hm-badge { display: inline-block; padding: 2px 8px; border-radius: 10px; font-size: 13px; font-weight: 600; white-space: nowrap; border: 1px solid currentColor; }
    #app .hm-good { color: var(--hm-good); background: #e6f4ea; }
    #app .hm-warn { color: var(--hm-warn); background: #fff1d6; }
    #app .hm-bad { color: var(--hm-bad); background: #fde7e5; }
    #app .hm-neutral { color: #555; background: #f1f1f1; }

    #app .hm-table { font-size: 14px; }
    #app .hm-table th { font-weight: 600; font-size: 13px; color: #444; white-space: nowrap; vertical-align: bottom; }
    #app .hm-table td { vertical-align: middle; }
    #app .hm-table td.num, #app .hm-table th.num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
    #app .hm-muted { color: #888; font-size: 12px; }
    #app .hm-verify { color: #9a5b00; cursor: help; }
    #app .hm-swatch { display: inline-block; width: 14px; height: 3px; border-radius: 2px; vertical-align: middle; margin-right: 4px; }


    /* Head budget bar */
    #app .hm-budget { position: relative; height: 18px; min-width: 180px; background: #f4f4f4; border-radius: 3px; }
    #app .hm-budget .seg { position: absolute; top: 0; bottom: 0; }
    #app .hm-budget .rest { background: #b9bec5; border-radius: 3px 0 0 3px; }
    #app .hm-budget .meter { background: var(--hm-meter); border-left: 2px solid #fff; }
    #app .hm-budget .meter.over { background: repeating-linear-gradient(135deg, var(--hm-bad) 0 4px, #f3a39b 4px 8px); }
    #app .hm-budget .spare { background: #cfead6; }
    #app .hm-budget .margin, #app .hm-key .hm-key-margin { background: repeating-linear-gradient(135deg, #b9bec5 0 3px, #e4e6e9 3px 6px); }
    #app .hm-budget { overflow: visible; }
    #app .hm-budget .hm-clip { position: absolute; right: 2px; top: -1px; font-size: 13px; color: var(--hm-bad); font-weight: 700; }
    #app .hm-budget .avail { position: absolute; top: -3px; bottom: -3px; width: 2px; background: #222; }
    #app .hm-key span { display: inline-block; width: 12px; height: 10px; border-radius: 2px; margin: 0 4px 0 12px; vertical-align: middle; }

    #app .hm-chart { width: 100%; height: auto; display: block; font-size: 12px; }
    #app .hm-chart .grid { stroke: #00000014; }
    #app .hm-chart .axis { stroke: #999; }
    #app .hm-chart text { fill: #555; }
    #app .hm-tooltip { position: absolute; top: 10px; background: #fff; border: 1px solid #ddd; border-radius: 6px; padding: 6px 9px; font-size: 13px; pointer-events: none; box-shadow: 0 2px 6px #0001; white-space: nowrap; }
    #app details summary { cursor: pointer; font-weight: 600; }
    #app .formula { font-family: monospace; background: #f6f6f6; padding: 1px 5px; border-radius: 4px; }
    #app .hm-parts td { padding: 2px 8px 2px 0; font-size: 13px; }
</style>

<div class="container mt-3" style="max-width:1100px" id="app">
    <div class="row">
        <div class="col">
            <div class="d-flex flex-wrap justify-content-between align-items-center gap-2">
                <h3 class="mb-2">Heat meter pressure drop</h3>
                <div class="d-flex align-items-center gap-3 mb-2">
                    <div class="btn-group btn-group-sm" role="group" aria-label="Pressure unit">
                        <span class="hm-sub align-self-center me-2">Show pressure in</span>
                        <button type="button" class="btn" :class="punit=='m' ? 'btn-primary' : 'btn-outline-primary'" @click="punit='m'">m head</button>
                        <button type="button" class="btn" :class="punit=='kpa' ? 'btn-primary' : 'btn-outline-primary'" @click="punit='kpa'">kPa</button>
                    </div>
                    <span v-if="share_msg" class="hm-sub">{{ share_msg }}</span>
                    <button type="button" class="btn btn-sm btn-outline-secondary" @click="share" title="Put these inputs in the address bar and copy the link">Share configuration</button>
                </div>
            </div>
            <p class="mb-2">How to choose the right heat meter for your system:</p>
            <ol class="mb-3">
                <li><b>Find your design flow rate.</b> Pick your heat pump and enter its maximum output and design ΔT.</li>
                <li><b>Describe the rest of the circuit.</b> Its pipework, valves and emitters use up part of the pump's head before the meter does.</li>
                <li><b>Choose a meter</b> whose qp covers the design flow and that fits within the pump's remaining head.
                    Larger sizes lose less pressure. The loss costs a little pump electricity, or a little flow and COP if the pump is already flat out.</li>
            </ol>
        </div>
    </div>

    <!-- 1. Heat pump and flow -->
    <div class="hm-card">
        <h5>1. Heat pump and flow rate</h5>
        <div class="row mt-2">
            <div class="col-md-4">
                <label class="form-label">Heat pump (pump curve)</label>
                <select class="form-select mb-3" v-model="hp_id" @change="choose_hp">
                    <option value="unknown">I don't know the pump curve</option>
                    <optgroup v-for="g in hp_families" :label="g.family">
                        <option v-for="h in g.models" :value="h.id">{{ h.model }}</option>
                    </optgroup>
                    <option value="custom">Custom: enter two points</option>
                </select>
            </div>
            <div class="col-md-2 col-6">
                <label class="form-label">Max output</label>
                <div class="input-group mb-3">
                    <input type="number" step="0.5" min="0" class="form-control" v-model.number="heat_kw" :disabled="flow_fixed">
                    <span class="input-group-text">kW</span>
                </div>
            </div>
            <div class="col-md-2 col-6">
                <label class="form-label">Design ΔT</label>
                <div class="input-group mb-3">
                    <input type="number" step="0.5" min="0.5" class="form-control" v-model.number="dt">
                    <span class="input-group-text">K</span>
                </div>
            </div>
            <div class="col-md-2 col-6">
                <label class="form-label">Fluid</label>
                <select class="form-select mb-3" v-model="fluid">
                    <option v-for="(f,key) in fluids" :value="key">{{ f.name }}</option>
                </select>
            </div>
            <div class="col-md-2 col-6">
                <label class="form-label">Design flow</label>
                <div class="input-group mb-1">
                    <input type="number" step="0.5" min="0" class="form-control" v-if="flow_fixed" v-model.number="flow_lmin">
                    <input type="text" class="form-control" v-else :value="q_design | toFixed(1)" disabled>
                    <span class="input-group-text">L/min</span>
                </div>
                <div class="form-check mb-2">
                    <input class="form-check-input" type="checkbox" id="flowfixed" v-model="flow_fixed">
                    <label class="form-check-label hm-sub" for="flowfixed">Enter flow</label>
                </div>
            </div>
        </div>

        <div class="row" v-if="hp_id=='custom'">
            <div class="col-md-3 col-6">
                <label class="form-label">Head at zero flow</label>
                <div class="input-group mb-3"><input type="number" :step="punit_step" class="form-control" v-model.number="custom_h0_u"><span class="input-group-text">{{ punit_label }}</span></div>
            </div>
            <div class="col-md-4 col-12">
                <label class="form-label">Head at</label>
                <div class="input-group mb-3">
                    <input type="number" :step="punit_step" class="form-control" style="min-width:4.5em" v-model.number="custom_h1_u"><span class="input-group-text">{{ punit_label }} at</span>
                    <input type="number" step="1" class="form-control" style="min-width:4em" v-model.number="custom_q1"><span class="input-group-text">L/min</span>
                </div>
            </div>
            <div class="col-md-5 hm-sub">Read two points off the curve of head available at the heat pump's connections, at full pump speed. The curve between them is assumed to be a parabola.</div>
        </div>

        <div class="hm-sub">
            Design flow <b>{{ q_m3h | toFixed(2) }} m³/h</b> ({{ q_design | toFixed(1) }} L/min)<span v-if="flow_fixed && dt>0">, which carries {{ heat_at_flow_kw | toFixed(1) }} kW at {{ dt }} K</span>.
            <span v-if="fluid!='water'">Glycol needs {{ glycol_extra_flow_pct | toFixed(0) }}% more flow than water for the same heat.</span>
            <span v-if="hp">Pump available head at this flow: <b>{{ pf(avail_kpa) }}</b>.</span>
        </div>
        <div v-if="hp && hp.notes" class="hm-muted mt-1">{{ hp.notes }}</div>
        <div v-if="hp && hp.source" class="hm-muted">Source: <a :href="hp.source" target="_blank" rel="noopener">{{ hp.source_name || 'manufacturer data' }}</a><span v-if="hp.page">, page {{ hp.page }}</span> · confidence: {{ hp.confidence }}</div>
        <div v-if="hp && hp.max_flow_lmin && q_design > hp.max_flow_lmin * 1.02" class="hm-warnbox mt-2">
            The design flow is above this heat pump's maximum permitted flow of {{ hp.max_flow_lmin | toFixed(1) }} L/min. Use a wider ΔT or check the sizing.
        </div>
        <div v-if="hp && hp.min_flow_lmin && q_design < hp.min_flow_lmin * 0.98" class="hm-warnbox mt-2">
            The design flow is below this heat pump's minimum flow of {{ hp.min_flow_lmin | toFixed(1) }} L/min.
        </div>
    </div>

    <!-- 2. Rest of circuit -->
    <div class="hm-card">
        <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
            <h5 class="mb-0">2. The rest of the circuit</h5>
            <div class="btn-group btn-group-sm" role="group">
                <button type="button" class="btn" :class="rest_mode=='estimate' ? 'btn-primary' : 'btn-outline-primary'" @click="rest_mode='estimate'">Estimate it</button>
                <button type="button" class="btn" :class="rest_mode=='direct' ? 'btn-primary' : 'btn-outline-primary'" @click="rest_mode='direct'">I know it</button>
            </div>
        </div>

        <div v-if="rest_mode=='direct'" class="row">
            <div class="col-md-4">
                <label class="form-label">Pressure loss of everything except the meter, at design flow</label>
                <div class="input-group mb-3"><input type="number" :step="punit_step" min="0" class="form-control" v-model.number="rest_direct_u"><span class="input-group-text">{{ punit_label }}</span></div>
            </div>
        </div>

        <div v-else class="row">
            <div class="col-lg-7">
                <div class="row">
                    <div class="col-md-3 col-6">
                        <label class="form-label">System</label>
                        <select class="form-select mb-3" :value="system" @change="set_system($event.target.value)" :title="system_note">
                            <option value="open">Open loop</option>
                            <option value="buffer">Buffer / low loss header</option>
                        </select>
                    </div>
                    <div class="col-md-3 col-6">
                        <label class="form-label">Primary pipe</label>
                        <select class="form-select mb-3" v-model.number="pipe_size" title="Copper pipe, EN 1057 R250">
                            <option v-for="(p,key) in pipes" :value="key">{{ key }}mm</option>
                        </select>
                    </div>
                    <div class="col-md-3 col-6">
                        <label class="form-label">Flow + return</label>
                        <div class="input-group mb-3"><input type="number" step="1" min="0" class="form-control" v-model.number="pipe_len"><span class="input-group-text">m</span></div>
                    </div>
                    <div class="col-md-3 col-6">
                        <label class="form-label">Elbows</label>
                        <input type="number" step="1" min="0" class="form-control mb-3" v-model.number="pipe_bends">
                    </div>
                </div>
                <label class="form-label">Valves and filters <span class="hm-muted">(typical Kv, check datasheets)</span></label>
                <div v-for="(c,i) in components" class="input-group input-group-sm mb-1">
                    <div class="input-group-text"><input class="form-check-input mt-0" type="checkbox" v-model="c.on"></div>
                    <input type="text" class="form-control" v-model="c.name">
                    <span class="input-group-text">Kv</span>
                    <input type="number" step="0.1" min="0" class="form-control" style="max-width:80px" v-model.number="c.kv">
                    <select class="form-select" style="flex:0 0 100px" title="Pick a product from datasheet values" @change="apply_preset(c, $event)">
                        <option value="">Preset</option>
                        <optgroup v-for="g in preset_groups(c)" :label="g.label">
                            <option v-for="p in g.items" :value="p.kv">{{ p.name }}: Kv {{ p.kv }}</option>
                        </optgroup>
                    </select>
                    <button class="btn btn-outline-secondary" type="button" @click="remove_component(i)" title="Remove">✕</button>
                </div>
                <button class="btn btn-sm btn-link px-0" type="button" @click="add_component">+ add a component</button>
                <label class="form-label d-block mt-2 mb-1">Distribution and index emitter allowance <span class="hm-muted">(at ΔT 5)</span></label>
                <div class="input-group input-group-sm mb-1">
                    <input type="number" :step="punit_step" min="0" class="form-control" style="max-width:90px" v-model.number="emitter_u">
                    <span class="input-group-text">{{ punit_label }}</span>
                    <select class="form-select" title="Typical allowances for different pipework layouts" @change="apply_emitter_preset($event)">
                        <option value="">Pick a typical layout…</option>
                        <option v-for="p in emitter_presets" :value="p.m">{{ pf(m_to_kpa_fl(p.m)) }}: {{ p.name }}</option>
                        <option value="0">{{ pf(0) }}: buffer or low loss header (emitters on their own pump)</option>
                    </select>
                </div>
                <div class="hm-muted mb-1">
                    Everything past the primary pipework: distribution spine, branches, the index radiator or UFH loop and its valves.
                    <span v-if="emitter_m > 0 && Math.abs(emitter_scale - 1) > 0.01">At your ΔT {{ dt_actual | toFixed(1) }} K this is <b>{{ pf(m_to_kpa_fl(emitter_eff_m)) }}</b> (losses scale with flow², so with (5/ΔT)²).</span>
                </div>
                <div class="hm-muted">
                    Rough capacity at ΔT 5: 15mm ≈ 1.5 kW, 22mm ≈ 4.5 kW (300 Pa/m); microbore tails sized to ~1 m/s: 8mm ≈ 0.75 kW, 10mm ≈ 1.25 kW per radiator.
                    Loading beyond this mostly means the pump runs flat out at slightly lower flow, which costs little: a radiator on half its design flow still gives ~88% of its output.
                </div>
                <div class="row mt-2 align-items-center">
                    <div class="col-auto"><label class="form-label mb-0">Margin for uncertainty and fouling</label></div>
                    <div class="col-auto"><div class="input-group input-group-sm"><input type="number" step="5" min="0" class="form-control" style="max-width:70px" v-model.number="margin_pct"><span class="input-group-text">%</span></div></div>
                </div>
                <div class="hm-muted">Added to the circuit losses for a worst-case check only: the flow must stay above the heat pump's minimum{{ hp && hp.min_flow_lmin ? ' (' + hp.min_flow_lmin + ' L/min)' : '' }} and the ΔT at full output within 7 K. Costs use the best estimate.</div>
            </div>
            <div class="col-lg-5">
                <table class="hm-parts mt-2">
                    <tr v-for="p in rest_parts"><td>{{ p.name }}</td><td class="text-end">{{ pf(p.kpa) }}</td></tr>
                    <tr style="border-top:1px solid #ccc"><td><b>Rest of circuit</b></td><td class="text-end"><b>{{ pf(rest_kpa) }}</b></td></tr>
                    <tr v-if="hp"><td>Pump available at design flow</td><td class="text-end">{{ pf(avail_kpa) }}</td></tr>
                    <tr v-if="hp"><td>Spare head before the meter</td><td class="text-end" :style="{color: base.margin<0 ? 'var(--hm-bad)' : 'var(--hm-good)'}"><b>{{ pf(base.margin) }}</b></td></tr>
                    <tr v-if="worst_base"><td>Worst case (+{{ margin_pct }}% losses), no meter</td><td class="text-end" :style="{color: worst_base.fail ? 'var(--hm-bad)' : ''}">{{ worst_base.q | toFixed(1) }} L/min, ΔT {{ worst_base.dt | toFixed(1) }} K</td></tr>
                </table>
                <div class="hm-muted mt-2">Primary pipe velocity {{ primary_velocity | toFixed(2) }} m/s<span v-if="primary_velocity>1.2"> — high, a bigger pipe would cut this loss a lot</span>.</div>
            </div>
        </div>
        <div v-if="worst_base && worst_base.below_min" class="hm-warnbox mt-2">
            With {{ margin_pct }}% more circuit loss (dirty filters, estimate error) the flow could fall to {{ worst_base.q | toFixed(1) }} L/min even without a meter,
            below this heat pump's minimum of {{ hp.min_flow_lmin }} L/min. Reduce the circuit's losses before choosing a meter.
        </div>
        <div v-if="hp && base_short" class="mt-2" :class="base_short.ok ? 'hm-infobox' : 'hm-warnbox'">
            Even without a meter the pump only reaches about {{ base_short.q | toFixed(1) }} L/min of the {{ q_design | toFixed(1) }} L/min design flow,
            so at full output the ΔT would be about {{ base_short.dt | toFixed(1) }} K.
            <template v-if="base_short.ok">
                <template v-if="suggest_dt">
                    Consider designing for a ΔT of {{ suggest_dt.dt }} K, which allows for the {{ margin_pct }}% margin<span v-if="suggest_dt.with_meter"> and the meters compared below</span>.
                    <button type="button" class="btn btn-sm btn-link p-0 align-baseline" @click="apply_dt(suggest_dt.dt)">{{ flow_fixed ? 'Use ' + (Math.round(flow_from_heat_q(suggest_dt.dt) * 10) / 10) + ' L/min' : 'Use ΔT ' + suggest_dt.dt + ' K' }}</button>
                </template>
            </template>
            <template v-else>
                The first option is still to accept a wider ΔT, but above about 7 K it becomes worth reducing the circuit's losses.
                <span v-if="base_short.big && base_short.big.kind !== 'direct'">The largest loss is the {{ base_short.big.name.charAt(0).toLowerCase() + base_short.big.name.slice(1) }} ({{ pf(base_short.big.kpa) }}, {{ base_short.share | toFixed(0) }}% of the circuit). {{ base_short.tip }}</span>
            </template>
        </div>
    </div>

    <!-- 3. Meters -->
    <div class="hm-card">
        <div class="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-2">
            <div>
                <h5>3. Heat meters</h5>
                <div class="hm-sub" v-if="hp">Each bar is the pump's head budget at design flow: <span class="hm-key"><span style="background:#b9bec5;margin-left:0"></span>rest of circuit<span class="hm-key-margin" v-if="margin_kpa > 0"></span><template v-if="margin_kpa > 0">margin</template><span style="background:var(--hm-meter)"></span>meter<span style="background:#cfead6"></span>spare<span style="background:#222;width:2px"></span>pump available head</span></div>
                <div class="hm-sub" v-else>Pick the heat pump above to see each meter against the pump's head budget. Without it, results show the meter's share of the circuit's resistance.</div>
            </div>
            <div class="btn-group" role="group" aria-label="Which meters to show">
                <button type="button" class="btn btn-sm" :class="brand=='shop' ? 'btn-primary' : 'btn-outline-primary'" @click="brand='shop'">OpenEnergyMonitor shop</button>
                <button type="button" class="btn btn-sm" :class="brand=='all' ? 'btn-primary' : 'btn-outline-primary'" @click="brand='all'">All brands</button>
            </div>
        </div>
        <div class="d-flex flex-wrap gap-3 align-items-center mb-2">
            <div class="form-check mb-0">
                <input class="form-check-input" type="checkbox" id="details" v-model="show_details">
                <label class="form-check-label hm-sub" for="details">Show details</label>
            </div>
            <div class="form-check mb-0" v-if="brand=='all'">
                <input class="form-check-input" type="checkbox" id="showall" v-model="show_all">
                <label class="form-check-label hm-sub" for="showall">Include sizes too small or over 10× too big</label>
            </div>
            <select class="form-select form-select-sm" style="width:auto" v-model="sort_key">
                <option value="qp">Sort by size (qp)</option>
                <option value="head">Sort by pressure drop</option>
                <option value="family">Sort by meter</option>
            </select>
            <span class="hm-sub" v-if="fluid!='water'">With glycol, check the meter is approved for it (Glycol column under details).</span>
        </div>
        <div class="table-responsive">
            <table class="table table-sm table-hover hm-table">
                <thead>
                    <tr>
                        <th title="Plot on the chart below">Plot</th>
                        <th>Meter</th>
                        <th>Size</th>
                        <th class="num">qp<br>(m³/h)</th>
                        <th class="num">Flow<br>/ qp</th>
                        <th class="num">Meter<br>loss</th>
                        <template v-if="show_details">
                            <th title="Approved for use with glycol">Glycol</th>
                            <th class="num">Δp at qp<br>(bar)</th>
                            <th class="num" title="Flow in m³/h that gives 1 bar loss">Kv</th>
                            <th class="num">≈ m of<br>{{ equiv_pipe }}mm</th>
                            <th class="num">Share of<br>circuit</th>
                            <th class="num" v-if="hp">Flow, pump<br>flat out</th>
                        </template>
                        <th style="min-width:170px; width:24%">Head budget at design flow</th>
                        <th class="num" v-if="any_price" title="Indicative OpenEnergyMonitor shop price, ex VAT">Price<br>ex VAT</th>
                        <th class="num" title="Extra pump electricity, plus a COP penalty if the meter pushes the pump past flat out">Pump cost<br>/ yr</th>
                        <th>Result</th>
                    </tr>
                </thead>
                <tbody>
                    <tr v-for="r in visible_rows">
                        <td><input type="checkbox" class="form-check-input" :checked="compare.indexOf(r.m.id)>=0" :disabled="compare.indexOf(r.m.id)<0 && compare.length>=4" @change="toggle_compare(r.m.id)"
                            :style="compare.indexOf(r.m.id)>=0 ? {backgroundColor: colours[compare.indexOf(r.m.id)], borderColor: colours[compare.indexOf(r.m.id)]} : {}"></td>
                        <td>{{ r.m.family }}
                            <div class="hm-muted">{{ r.m.type }}<span v-if="r.m.range">, {{ r.m.range }}</span>
                                <span v-if="r.m.shop"> · <a :href="r.m.shop" target="_blank" rel="noopener">shop ↗</a></span>
                            </div>
                        </td>
                        <td>{{ meter_size(r.m) }} <span v-if="r.m.verify" class="hm-verify" :title="r.m.verify">⚠</span></td>
                        <td class="num">{{ r.m.qp }}<span v-if="r.m.qmax_only" class="hm-muted" title="Maximum of measuring range, not an EN 1434 qp">*</span></td>
                        <td class="num">{{ r.ratio*100 | toFixed(0) }}%</td>
                        <td class="num">{{ pf(r.kpa) }}<div class="hm-muted">{{ pf_alt(r.kpa) }}</div></td>
                        <template v-if="show_details">
                            <td>{{ glycol_text(r.m.glycol) }}</td>
                            <td class="num">{{ r.m.dp | toFixed(3) }}</td>
                            <td class="num">{{ r.m.kv | toFixed(2) }}</td>
                            <td class="num">{{ r.equiv_m | toFixed(1) }}</td>
                            <td class="num">{{ r.e.share*100 | toFixed(0) }}%</td>
                            <td class="num" v-if="hp">{{ Math.min(r.e.q_with, 999) | toFixed(1) }}</td>
                        </template>
                        <td>
                            <div class="hm-budget" :title="'Rest ' + pf(rest_kpa) + ' + margin ' + pf(margin_kpa) + ' + meter ' + pf(r.kpa) + (hp ? ', pump ' + pf(avail_kpa) : '')">
                                <div class="seg rest" :style="{left:0, width: bar(r).rest+'%'}"></div>
                                <div v-if="bar(r).margin > 0" class="seg margin" :style="{left: bar(r).rest+'%', width: bar(r).margin+'%'}"></div>
                                <div class="seg meter" :class="{over: hp && (r.status=='short' || r.status=='small' && r.e.margin_kpa < 0)}" :style="{left: (bar(r).rest+bar(r).margin)+'%', width: bar(r).meter+'%'}"></div>
                                <div v-if="bar(r).avail !== null && bar(r).avail > bar(r).rest + bar(r).margin + bar(r).meter" class="seg spare" :style="{left: (bar(r).rest+bar(r).margin+bar(r).meter)+'%', width: (bar(r).avail-bar(r).rest-bar(r).margin-bar(r).meter)+'%'}"></div>
                                <div v-if="bar(r).avail !== null" class="avail" :style="{left: Math.min(bar(r).avail, 100)+'%'}"></div>
                                <div v-if="bar(r).clipped" class="hm-clip">»</div>
                            </div>
                        </td>
                        <td class="num" v-if="any_price"><span v-if="r.m.price">£{{ r.m.price }}</span><span v-else class="hm-muted">–</span></td>
                        <td class="num" :title="r.cop_cost > 0 ? 'Extra pump electricity £' + r.elec_cost.toFixed(2) + ' + COP penalty £' + r.cop_cost.toFixed(2) + ' (' + (r.cop_pen*100).toFixed(3) + '% of heat pump electricity)' : 'Extra pump electricity'">£{{ r.cost | toFixed(2) }}
                        </td>
                        <td>
                            <span class="hm-badge" :class="status_chip(r).cls">{{ status_chip(r).text }}</span>
                            <div class="hm-muted">{{ status_chip(r).sub }}</div>
                            <div v-if="r.worst && r.status !== 'small'" class="hm-muted" :style="{color: r.worst.fail ? 'var(--hm-bad)' : ''}"
                                :title="'Worst case with +' + margin_pct + '% circuit losses, pump flat out'">
                                worst {{ r.worst.q | toFixed(1) }} L/min<span v-if="r.worst.below_min"> &lt; min</span><span v-if="r.worst.dt_high">, ΔT {{ r.worst.dt | toFixed(1) }} K</span>
                            </div>
                            <div v-if="r.oversized" class="hm-muted">large for this flow</div>
                            <div v-if="r.m.glycol===false && fluid!='water'" class="hm-muted" style="color:var(--hm-bad)">not for glycol</div>
                        </td>
                    </tr>
                    <tr v-if="!visible_rows.length"><td colspan="16" class="hm-sub">No meter sizes in range. Tick "include sizes too small" to see them all.</td></tr>
                </tbody>
            </table>
        </div>
        <div class="hm-muted" v-if="brand=='all'">* SIKA VVX20 is a vortex flow sensor, not a MID approved heat meter. The figure shown is the top of its measuring range.</div>
        <div class="hm-muted" v-else>Showing the meters in the <a href="https://shop.openenergymonitor.com/heat-meters/" target="_blank" rel="noopener">OpenEnergyMonitor shop</a>. Switch to "All brands" to compare other makes. Prices are indicative, ex VAT, December 2026.</div>
    </div>

    <!-- 4. Chart -->
    <div class="hm-card">
        <h5>4. Pump and system curves</h5>
        <p class="hm-sub">The flow you get is where the pump curve (black) crosses the system curve. Grey is the circuit without a meter, coloured lines add each meter ticked in the table above (up to four).
            <span v-if="!hp">Pick a heat pump to see its pump curve.</span></p>
        <div style="position:relative">
            <svg ref="chart" class="hm-chart" viewBox="0 0 760 360" @mousemove="chart_move" @mouseleave="chart_leave" role="img" aria-label="Pump curve and system curves with and without each heat meter">
                <line v-for="t in y_ticks" class="grid" :x1="chart.ml" :x2="chart.ml+plot_w" :y1="sy(t)" :y2="sy(t)"></line>
                <text v-for="t in y_ticks" :x="chart.ml-6" :y="sy(t)+4" text-anchor="end">{{ t }}</text>
                <line v-for="t in x_ticks" class="grid" :x1="sx(t)" :x2="sx(t)" :y1="chart.mt" :y2="chart.mt+plot_h"></line>
                <text v-for="t in x_ticks" :x="sx(t)" :y="chart.mt+plot_h+16" text-anchor="middle">{{ t }}</text>
                <line class="axis" :x1="chart.ml" :x2="chart.ml+plot_w" :y1="chart.mt+plot_h" :y2="chart.mt+plot_h"></line>
                <text :x="chart.ml+plot_w/2" :y="chart.h-6" text-anchor="middle">Flow rate (L/min)</text>
                <text :transform="'translate(14,'+(chart.mt+plot_h/2)+') rotate(-90)'" text-anchor="middle">{{ punit=='kpa' ? 'Pressure (kPa)' : 'Head (m)' }}</text>

                <line :x1="sx(q_design)" :x2="sx(q_design)" :y1="chart.mt" :y2="chart.mt+plot_h" stroke="#333" stroke-dasharray="4 3"></line>
                <text :x="sx(q_design)+4" :y="chart.mt+12" style="fill:#333">design {{ q_design | toFixed(1) }}</text>

                <path v-if="pump" :d="pump_path" fill="none" stroke="#222" stroke-width="2.5"></path>
                <path :d="rest_curve.path" fill="none" stroke="#999" stroke-width="2" stroke-dasharray="6 3"></path>

                <g v-for="c in curves">
                    <path :d="c.path" fill="none" :stroke="c.colour" stroke-width="2" stroke-linejoin="round"></path>
                    <circle v-if="c.op" :cx="c.op.x" :cy="c.op.y" r="5" fill="#fff" :stroke="c.colour" stroke-width="2.5"></circle>
                </g>
                <text v-for="l in curve_labels" :x="Math.min(l.x, chart.ml+plot_w)+6" :y="l.y+4" :style="{fill: l.colour}">{{ l.text }}</text>

                <line v-if="hover_info" :x1="hover_info.x" :x2="hover_info.x" :y1="chart.mt" :y2="chart.mt+plot_h" stroke="#0006"></line>
            </svg>
            <div v-if="hover_info" class="hm-tooltip" :style="hover_info.left ? {left: (hover_info.x/chart.w*100-1)+'%', transform:'translateX(-100%)'} : {left: (hover_info.x/chart.w*100+1)+'%'}">
                <b>{{ hover_info.q | toFixed(1) }} L/min</b>
                <div v-for="i in hover_info.items"><span class="hm-swatch" :style="{background:i.colour}"></span>{{ i.name }}: <b>{{ i.head | toFixed(punit=='kpa' ? 1 : 2) }} {{ punit_label }}</b></div>
            </div>
        </div>
        <div class="mt-2 hm-sub">
            <span v-if="pump" style="margin-right:14px"><span class="hm-swatch" style="background:#222"></span>Pump available head (max speed)</span>
            <span style="margin-right:14px"><span class="hm-swatch" style="background:#999"></span>Circuit without meter</span>
            <span v-for="c in curves" style="margin-right:14px"><span class="hm-swatch" :style="{background:c.colour}"></span>+ {{ c.name }}</span>
            <span v-if="pump && curves.length"> · circles: where the pump settles at full speed</span>
        </div>
    </div>

    <!-- 5. Settings -->
    <div class="hm-card">
        <a href="#" @click.prevent="show_settings=!show_settings"><b>{{ show_settings ? '▾' : '▸' }} Cost assumptions</b></a>
        <div v-if="show_settings" class="mt-3">
            <div class="row">
                <div class="col-md-2 col-6">
                    <label class="form-label">Electricity price</label>
                    <div class="input-group mb-3"><input type="number" step="0.01" min="0" class="form-control" v-model.number="elec_price"><span class="input-group-text">£/kWh</span></div>
                </div>
                <div class="col-md-2 col-6">
                    <label class="form-label">Pump running</label>
                    <div class="input-group mb-3"><input type="number" step="100" min="0" class="form-control" v-model.number="pump_hours"><span class="input-group-text">h/yr</span></div>
                </div>
                <div class="col-md-2 col-6">
                    <label class="form-label">Pump efficiency</label>
                    <div class="input-group mb-3"><input type="number" step="5" min="5" max="90" class="form-control" v-model.number="pump_eff"><span class="input-group-text">%</span></div>
                </div>
                <div class="col-md-2 col-6">
                    <label class="form-label">Annual heat</label>
                    <div class="input-group mb-3"><input type="number" step="500" min="0" class="form-control" v-model.number="annual_heat"><span class="input-group-text">kWh</span></div>
                </div>
                <div class="col-md-2 col-6">
                    <label class="form-label">SCOP</label>
                    <input type="number" step="0.1" min="1" class="form-control mb-3" v-model.number="scop">
                </div>
                <div class="col-md-2 col-6">
                    <label class="form-label">COP change</label>
                    <div class="input-group mb-3"><input type="number" step="0.1" min="0" class="form-control" v-model.number="cop_sens"><span class="input-group-text">%/K</span></div>
                </div>
            </div>
            <div class="row">
                <div class="col-md-3 col-6">
                    <label class="form-label">Compare with pipe</label>
                    <select class="form-select mb-3" v-model.number="equiv_pipe">
                        <option v-for="(p,key) in pipes" :value="key">{{ p.name }}</option>
                    </select>
                </div>
                <div class="col-md-9 hm-sub pt-md-4">
                    Average load while the pump runs: {{ load_factor*100 | toFixed(0) }}% of design ({{ annual_heat }} kWh over {{ pump_hours }} h).
                    Heat pump electricity: {{ annual_elec | toFixed(0) }} kWh/yr.
                </div>
            </div>
        </div>
    </div>

    <!-- 6. Method -->
    <div class="hm-card">
        <details>
            <summary>How this is calculated</summary>
            <div class="mt-2" style="font-size:14px">
                <p><b>Design flow.</b> <span class="formula">Q = P / (ρ · cp · ΔT)</span>. For water at about 35 °C, ρ·cp ≈ 4,150 kJ/m³K. Glycol properties are approximate values at about 35 °C.</p>
                <p><b>Meter loss.</b> From the manufacturer's loss Δp<sub>qp</sub> at nominal flow qp: <span class="formula">Kv = qp / √Δp<sub>qp</sub></span>, then
                    <span class="formula">Δp [bar] = SG · (Q / Kv)²</span>. Valves and filters use the same formula with their own Kv.
                    Components in series add their losses, so a pair of identical valves (flow and return) acts as one with Kv / √2. The isolation and antifreeze presets are given per pair.
                    Preset Kv values come from manufacturers' datasheets; the ADEY and Fernox filter figures are read off their pressure-drop graphs.</p>
                <p><b>Pipework.</b> Darcy-Weisbach with the Colebrook-White friction factor, plus K · ρv²/2 for each elbow.</p>
                <p><b>Worst case.</b> The circuit losses are raised by the margin ({{ margin_pct }}%) for estimate error and filters, strainers and sludge building up, and the pump is run flat out.
                    A meter fails this check if, with it fitted, the flow falls below the heat pump's minimum flow or the ΔT at full output goes above 7 K when it would not without the meter.
                    Running costs are worked out at the best estimate, without the margin.</p>
                <p><b>Distribution and index emitter.</b> An allowance at ΔT 5, scaled by (5/ΔT)² to the design ΔT since every flow in the circuit scales with 1/ΔT.
                    The presets come from modelled index circuits for typical UK layouts: the same pipe model, standard TRVs (Kv 0.73) and lockshields (Kv 2.5).
                    The 15mm and 22mm capacities are for 300 Pa/m. The microbore limits follow installer guidance of about 1 m/s per radiator tail, which uses more head (about 2 kPa/m) but over short single-radiator runs.</p>
                <p><b>Pump curves.</b> The head available at the heat pump's water connections at full pump speed, read off manufacturers' published curves (the unit's own internal losses are already taken off).
                    Curves are drawn for water at about 20 °C. The confidence shown with each curve says how it was obtained. Curves without an official "available head" figure are an upper bound.</p>
                <p><b>Operating point.</b> Everything in the circuit loses pressure roughly in proportion to flow², so the circuit is a parabola through its loss at design flow.
                    Where it crosses the pump curve is the flow you get with the pump flat out. Adding the meter steepens the parabola.</p>
                <p><b>What it costs.</b> If the pump has head to spare at design flow, it slows down less to hold the flow: extra electricity
                    <span class="formula">W = Δp · Q / η</span> over the running hours. If the meter needs more head than the pump has spare, the pump goes flat out (electricity for the spare head it uses up)
                    and the flow falls for the rest. For the same heat, ΔT rises in proportion,
                    and keeping the same mean emitter temperature the flow temperature rises by half the extra ΔT. That costs about {{ cop_sens }}% COP per K.
                    The rise scales with the load, so it is multiplied by the average load while the pump runs ({{ load_factor*100 | toFixed(0) }}% here).</p>
                <p><b>Without a pump curve.</b> The meter's share of the circuit's total resistance r gives the flow lost if the pump's head stayed the same:
                    <span class="formula">1 − √(1 − r)</span>. A real pump curve rises as flow falls, so the real loss is smaller: this is the worst case.</p>
                <p><b>qp and sizing.</b> Under EN 1434, qp is the flow the meter can carry continuously and qs = 2 × qp only for short periods. A heat pump runs at its design flow for hours, so the design flow should not exceed qp.</p>
                <p><b>Data.</b> Meter and pump figures are from manufacturer datasheets. Check the current datasheet for the exact variant before ordering.</p>
            </div>
        </details>
    </div>
</div>

<script src="<?php echo $path; ?>meters.js?v=14"></script>
<script src="<?php echo $path; ?>heatpumps.js?v=14"></script>
<script src="<?php echo $path; ?>model.js?v=14"></script>
<script src="<?php echo $path; ?>app.js?v=14"></script>
