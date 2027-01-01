<script src="https://cdn.jsdelivr.net/npm/vue@2"></script>

<?php $title = "EN12831 Ventilation Calculation"; ?>

<div class="container mt-3" style="max-width:1100px" id="app">
    <div class="row">
        <div class="col">
            <h3>EN12831 Ventilation Calculation</h3>
            <p>See source code for a reference implementation of the EN12831 ventilation calculation.</p>
        </div>
    </div>
    <hr>

    <!-- Example building: party walls left out of, or counted in, the external envelope area -->
    <div class="row mb-3">
        <div class="col">
            <label class="form-label"><b>Example</b></label>
            <select class="form-select" v-model="example" @change="apply_example(); update()">
                <option value="EN12831">Mid-terrace example without counting party walls in external envelope (EN 12831)</option>
                <option value="TM23">Mid-terrace example counting party walls as external envelope (MCS / CIBSE TM23)</option>
            </select>
        </div>
    </div>

    <div style="background-color:#f4f4f4; padding:10px; border-radius:5px;">
        <!-- Air permeability entry or estimation method selection -->
        <div class="row">
            <div class="col">
                <label class="form-label"><b>Air permeability entry or estimation method</b></label>
                <select class="form-select" v-model="air_permeability_calc_method" @change="update">

                    <option value="Test">Manual entry e.g from test result with envelope area entry and correction</option>
                    <option value="DHDG">Estimated from CIBSE DHDG minimum ventilation rates (Table 1.7)</option>
                    <option value="TableB6">EN 12831 Table B.6 default values by air tightness class</option>
                    <option value="MCSDefault">MCS heat load calculator default (12 m3/h.m2 @ 50 Pa)</option>
                    <!--
                    <option value="SAP">SAP based air permeability estimator</option>
                    -->
                </select>
            </div>
        </div>

        <!-- Manual entry with envelope area entry and correction -->
        <div v-if="air_permeability_calc_method=='Test'">
            <div class="row mt-3">
                <div class="col">
                    <label class="form-label">Air permeability test result</label>
                    <div class="input-group mb-3">
                        <input type="text" class="form-control" v-model.number="air_permeability_test_result" @change="update">
                        <span class="input-group-text">m<sup>3</sup>/h.m<sup>2</sup> @ 50 Pa</span>
                    </div>
                </div>
                <div class="col">
                    <label class="form-label">Envelope area from test</label>
                    <div class="input-group mb-3">
                        <input type="text" class="form-control" v-model.number="air_permeability_test_envelope_area" @change="update">
                        <span class="input-group-text">m<sup>2</sup></span>
                    </div>
                </div>
                <div class="col">
                    <label class="form-label">Envelope area from assessment</label>
                    <div class="input-group mb-3">
                        <input type="text" class="form-control" :value="zone.envelope_area | number(0)" disabled>
                        <span class="input-group-text">m<sup>2</sup></span>
                    </div>
                </div>                


                <div class="col">
                    <label class="form-label">Corrected air permeability</label>
                    <div class="input-group mb-3">
                        <input type="text" class="form-control" :value="air_permeability_test_corrected | number(1)" disabled>
                        <span class="input-group-text">m<sup>3</sup>/h.m<sup>2</sup> @ 50 Pa</span>
                    </div>
                </div>
            </div>
            <div class="row">
                <div class="col-3">
                    <label class="form-label" title="Openings that were sealed for the test (EN ISO 9972 method B), e.g. flues or lift shaft vents, but not trickle vents (ATDs), which are entered in the table">Sealed small openings</label>
                    <div class="input-group mb-3">
                        <input type="text" class="form-control" v-model.number="small_openings_area" @change="update">
                        <span class="input-group-text">cm<sup>2</sup></span>
                    </div>
                </div>
                <div class="col-3">
                    <label class="form-label">Added leakage (Formula 32)</label>
                    <div class="input-group mb-3">
                        <input type="text" class="form-control" :value="(2 * small_openings_area).toFixed(0)" disabled>
                        <span class="input-group-text">m<sup>3</sup>/h @ 50 Pa</span>
                    </div>
                </div>
            </div>
        </div>
        
        <!-- EN 12831 Table B.6 default air permeability -->
        <div v-if="air_permeability_calc_method=='TableB6'">
            <div class="row mt-3">
                <div class="col-6">
                    <label class="form-label">Air tightness class</label>
                    <div class="input-group mb-3">
                        <select class="form-select" v-model="air_tightness_class" @change="update">
                            <option value="I">I: test will be performed after completion, high requirement</option>
                            <option value="II">II: test will be performed after completion, mid-level requirement</option>
                            <option value="III">III: no test, mid-level requirement</option>
                            <option value="IV">IV: no test, low requirement</option>
                        </select>
                    </div>
                </div>
                <div class="col">
                    <label class="form-label">Air permeability</label>
                    <div class="input-group mb-3">
                        <input type="text" class="form-control" :value="qenv50 | number(0)" disabled>
                        <span class="input-group-text">m<sup>3</sup>/h.m<sup>2</sup> @ 50 Pa</span>
                    </div>
                </div>
                <div class="col">
                    <label class="form-label">n<sub>50</sub> (Formula 31)</label>
                    <div class="input-group mb-3">
                        <input type="text" class="form-control" :value="qenv50 * zone.envelope_area / zone.volume | number(1)" disabled>
                        <span class="input-group-text">h<sup>-1</sup> @ 50 Pa</span>
                    </div>
                </div>
            </div>
            <p style="font-size:14px; color:#666">Applied to the envelope area here, with no test envelope correction.
                Class IV may be assumed for existing buildings with no air tightness data if they have low requirements for internal
                temperature, store goods that are not sensitive to temperature, or have hardly any occupancy or many
                obvious leakages (Table B.6 note a). National values replace these where given.</p>
        </div>

        <!-- MCS heat load calculator default air permeability (v3.0.0 onwards) -->
        <div v-if="air_permeability_calc_method=='MCSDefault'">
            <div class="row mt-3">
                <div class="col">
                    <label class="form-label">Air permeability</label>
                    <div class="input-group mb-3">
                        <input type="text" class="form-control" :value="qenv50 | number(0)" disabled>
                        <span class="input-group-text">m<sup>3</sup>/h.m<sup>2</sup> @ 50 Pa</span>
                    </div>
                </div>
                <div class="col">
                    <label class="form-label">n<sub>50</sub> (Formula 31)</label>
                    <div class="input-group mb-3">
                        <input type="text" class="form-control" :value="qenv50 * zone.envelope_area / zone.volume | number(1)" disabled>
                        <span class="input-group-text">h<sup>-1</sup> @ 50 Pa</span>
                    </div>
                </div>
            </div>
            <p style="font-size:14px; color:#666">The default the MCS heat load calculator uses since v3.0.0 (April 2026)
                where no measured value is available, the same as Table B.6 class IV. Applied to the envelope area here,
                with no test envelope correction. The MCS calculator includes party walls in the envelope area of
                attached properties, so for those it will give a higher leakage than this.</p>
        </div>

        <!-- Estimated from CIBSE DHDG minimum ventilation rates (Table 1.7) -->
        <div v-if="air_permeability_calc_method=='DHDG'">
            <div class="row mt-3">
                <div class="col">
                    <label class="form-label">Number of bedrooms</label>
                    <div class="input-group mb-3">
                        <input type="text" class="form-control" v-model.number="number_of_bedrooms" @change="update">
                    </div>
                </div>
                <div class="col">
                    <label class="form-label">Total floor area</label>
                    <div class="input-group mb-3">
                        <input type="text" class="form-control" v-model.number="TFA" @change="update">
                        <span class="input-group-text">m<sup>2</sup></span>
                    </div>
                </div>
            </div>
            <div class="row">
                <div class="col">
                    <label class="form-label">Air permeability</label>
                    <div class="input-group mb-3">
                        <input type="text" class="form-control" :value="estimated_qenv50 | number(2)" disabled>
                        <span class="input-group-text">m<sup>3</sup>/h.m<sup>2</sup> @ 50 Pa</span>
                    </div>
                </div>

                <div class="col">
                    <label class="form-label">Air change rate</label>
                    <div class="input-group mb-3">
                        <input type="text" class="form-control" :value="estimated_ach | number(2)" disabled>
                        <span class="input-group-text">ACH</span>
                    </div>
                </div>
            </div>
        </div>
    </div>

    <hr>

    <div style="background-color:#f4f4f4; padding:10px; border-radius:5px;">
        <div class="row">
            <div class="col">
                <label class="form-label"><b>Volume flow ratio and exposed facades (Tables B.8 and B.9)</b></label>
            </div>
        </div>
        <div class="row">
            <div class="col">
                <label class="form-label">Exposed facades</label>
                <div class="input-group mb-3">
                    <select class="form-select" v-model="exposed_facades" @change="update">
                        <option value="one">1</option>
                        <option value="more">> 1</option>
                    </select>
                </div>
            </div>
            <div class="col" v-if="exposed_facades=='more'">
                <label class="form-label">Zone above ground</label>
                <div class="input-group mb-3">
                    <select class="form-select" v-model="zone_above_50m" @change="update">
                        <option :value="false">up to 50 m</option>
                        <option :value="true">over 50 m</option>
                    </select>
                </div>
            </div>
            <div class="col" v-if="exposed_facades=='more' && !zone_above_50m">
                <label class="form-label" title="Intensive: e.g. inner city centre or forest. Normal: loosely surrounded by a few buildings or trees. None: in the open">Shielding</label>
                <div class="input-group mb-3">
                    <select class="form-select" v-model="shielding" @change="update">
                        <option value="intensive">Intensive</option>
                        <option value="normal">Normal</option>
                        <option value="none">None</option>
                    </select>
                </div>
            </div>
            <div class="col">
                <label class="form-label" title="Height of the ventilation zone, e.g. the dwelling: up to 5 m for one storey, 5 to 10 m for two or three">Zone height</label>
                <div class="input-group mb-3">
                    <select class="form-select" v-model="zone_height" @change="update">
                        <option value="5">up to 5 m</option>
                        <option value="10">5 to 10 m</option>
                        <option value="20">10 to 20 m</option>
                        <option value="more">over 20 m</option>
                    </select>
                </div>
            </div>
        </div>
        <div class="row">
            <div class="col-3">
                <label class="form-label" title="Volume flow ratio">Result: f<sub>qv,z</sub> (Table B.8)</label>
                <div class="input-group mb-3">
                    <input type="text" class="form-control" :value="fqv_z" disabled>
                </div>
            </div>
            <div class="col-3">
                <label class="form-label" title="Adjustment factor for the number of exposed facades">Result: f<sub>fac,z</sub> (Table B.9)</label>
                <div class="input-group mb-3">
                    <input type="text" class="form-control" :value="ffac_z" disabled>
                </div>
            </div>
        </div>
    </div>

    <hr>

    <div class="row">
        <div class="col">
            <label class="form-label">Outside temperature</label>
            <div class="input-group mb-3">
                <input type="text" class="form-control" v-model.number="outside" @change="update">
                <span class="input-group-text">°C</span>
            </div>
        </div>
        <div class="col" v-if="!use_simplified_model">
            <label class="form-label">Mechanical ventilation?</label>
            <div class="input-group mb-3">
                <select class="form-select" v-model="has_mech_vent" @change="options_changed">
                    <option :value="false">No</option>
                    <option :value="true">Yes, supply and/or extract fans</option>
                </select>
            </div>
        </div>
        <div class="col" v-if="!use_simplified_model">
            <label class="form-label" title="Combustion appliances that take their air from the room, e.g. open fires and open-flued appliances">Combustion appliances?</label>
            <div class="input-group mb-3">
                <select class="form-select" v-model="has_combustion" @change="options_changed">
                    <option :value="false">No</option>
                    <option :value="true">Yes, e.g. open fire or open-flued appliance</option>
                </select>
            </div>
        </div>
        <div class="col">
            <template v-if="has_mech_vent && !use_simplified_model">
            <label class="form-label" title="At the design outside temperature (Formula 37): lower than the rated efficiency if frost protection or defrost reduces or bypasses the heat recovery">MVHR heat recovery efficiency</label>
            <div class="input-group mb-3">
                <input type="text" class="form-control" v-model.number="heat_recovery" @change="update">
                <span class="input-group-text">%</span>
            </div>
            </template>
        </div>
    </div>

    <div class="row">
        <div class="col-6">
            <label class="form-label">Trickle vent (ATD) design air flows</label>
            <div class="input-group mb-3">
                <select class="form-select" v-model="atd_method" @change="atd_method_changed">
                    <option value="B1">Known for each room (Formula B.1)</option>
                    <option value="B2">Known for the zone, shared by volume (B.2)</option>
                    <option value="B3">Not known: 0.3 h⁻¹ × zone volume (B.3)</option>
                </select>
            </div>
        </div>
        <div class="col-3" v-if="atd_method=='B2'">
            <label class="form-label">Zone total design air flow</label>
            <div class="input-group mb-3">
                <input type="text" class="form-control" v-model.number="atd_total_z" @change="update">
                <span class="input-group-text">m<sup>3</sup>/h</span>
            </div>
        </div>
        <div class="col-3" v-if="atd_method=='B3'">
            <label class="form-label">Zone total design air flow</label>
            <div class="input-group mb-3">
                <input type="text" class="form-control" :value="atd_total_estimated | number(1)" disabled>
                <span class="input-group-text">m<sup>3</sup>/h</span>
            </div>
        </div>
    </div>
    <p v-if="atd_method!='B1'" style="font-size:14px; color:#666">Tick the rooms with trickle vents in the
        table: the zone total is shared between them in proportion to their volume.</p>

    <div class="row">
        <div class="col">

            <!-- input table for rooms -->
            <table class="table table-bordered">
                <thead>
                    <tr>
                        <th>Room</th>
                        <th>Volume (m<sup>3</sup>)</th>
                        <th>External<br>Envelope<br>Area (m<sup>2</sup>)</th>
                        <th>Room Temp (°C)</th>
                        <th>Minimum air change rates<br>N<sub>min</sub> (h<sup>-1</sup>)</th>
                        <th>Air Terminal Device (ATD)<br>m3/hr</th>
                        <th v-if="!use_simplified_model && has_mech_vent">Supply<br>m3/hr</th>
                        <th v-if="!use_simplified_model && has_mech_vent">Extract<br>m3/hr</th>
                        <th v-if="!use_simplified_model && has_combustion" title="Air taken from the room by an open fire or open-flued appliance (Formula 26)">Combustion<br>air m3/hr</th>
                        <th style="width:130px">Ventilation<br>Heat Loss *Room*</th>
                        <th style="width:130px">Ventilation<br>Heat Loss *Zone*</th>
                        <th v-if="show_no_limits_comparison" style="width:130px">Ventilation<br>Heat Loss *Room*<br>No
                            Min</th>
                        <th v-if="show_no_limits_comparison" style="width:130px">Ventilation<br>Heat Loss *Zone*<br>No
                            Min</th>
                    </tr>
                </thead>
                <tbody>
                    <tr v-for="(room, index) in rooms" :key="index">
                        <td>{{ room.name }} </td>
                        <td><input type="number" class="form-control form-control-sm" v-model.number="room.volume"
                                @change="update"></td>
                        <td><input type="number" class="form-control form-control-sm"
                                v-model.number="room.envelope_area" @change="update"></td>
                        <td><input type="number" class="form-control form-control-sm" v-model.number="room.temperature"
                                @change="update"></td>
                        <td><input type="number" class="form-control form-control-sm" v-model.number="room.n_min"
                                @change="update"></td>
                        <td v-if="atd_method=='B1'"><input type="number" class="form-control form-control-sm"
                                v-model.number="room.qv_ATD_design_i" @change="update"></td>
                        <td v-else><input type="checkbox" v-model="room.has_ATD" @change="update">
                            {{ room.qv_ATD_design_i | number(1) }}</td>
                        <td v-if="!use_simplified_model && has_mech_vent"><input type="number" class="form-control form-control-sm"
                                v-model.number="room.qv_sup_i" @change="update"></td>
                        <td v-if="!use_simplified_model && has_mech_vent"><input type="number" class="form-control form-control-sm"
                                v-model.number="room.qv_exh_i" @change="update"></td>
                        <td v-if="!use_simplified_model && has_combustion"><input type="number" class="form-control form-control-sm"
                                v-model.number="room.qv_comb_i" @change="update"></td>
                        <td>{{ room.vent_heat_loss | number(0) }} W <span style="color:#666; font-size:12px">({{
                                room.qv_room / room.volume | number(2)}})</span></td>
                        <td>{{ room.vent_heat_loss_zone | number(0) }} W <span
                                style="color:#666; font-size:12px">({{room.qv_zone / room.volume | number(2)}})</span>
                        </td>

                        <!-- Show comparison with no limits -->
                        <td v-if="show_no_limits_comparison">
                            {{ room.vent_heat_loss_nl | number(0) }} W
                            <span style="color:#888; font-size:12px">
                                ({{room.qv_room_nl / room.volume | number(2)}})
                            </span>
                        </td>
                        <td v-if="show_no_limits_comparison">
                            {{ room.vent_heat_loss_zone_nl | number(0) }} W
                            <span style="color:#888; font-size:12px">
                                ({{room.qv_zone_nl / room.volume | number(2)}})
                            </span>
                        </td>
                    </tr>

                    <tr style="background-color: #f8f9fa;" :style="{ color: last_row_color }">
                        <td>Total</td>
                        <td>{{ zone.volume | number(1) }} m<sup>3</sup></td>
                        <td>{{ zone.envelope_area | number(1) }} m<sup>2</sup></td>
                        <td></td>
                        <td></td>
                        <td>{{ zone.qv_ATD_design_z | number(0) }} m<sup>3</sup>/h</td>
                        <td v-if="!use_simplified_model && has_mech_vent">{{ zone.qv_sup_z | number(0) }} m<sup>3</sup>/h</td>
                        <td v-if="!use_simplified_model && has_mech_vent">{{ zone.qv_exh_z | number(0) }} m<sup>3</sup>/h</td>
                        <td v-if="!use_simplified_model && has_combustion">{{ zone.qv_comb_z | number(0) }} m<sup>3</sup>/h</td>
                        <td>{{ zone.vent_heat_loss_rooms | number(0) }} W <span
                                style="color:#666; font-size:12px">({{zone.qv_rooms / zone.volume | number(2)}})</span>
                        </td>
                        <td>{{ zone.vent_heat_loss | number(0) }} W <span
                                style="color:#666; font-size:12px">({{zone.qv_zone / zone.volume | number(2)}})</span>
                        </td>

                        <!-- Show comparison with no limits -->
                        <td v-if="show_no_limits_comparison">{{ zone.vent_heat_loss_rooms_nl | number(0) }} W
                            <span style="color:#666; font-size:12px">({{100*(1-zone.vent_heat_loss_rooms_nl /
                                zone.vent_heat_loss_rooms) | number(2)}}%)</span>
                        </td>
                        <td v-if="show_no_limits_comparison">{{ zone.vent_heat_loss_nl | number(0) }} W
                            <span style="color:#666; font-size:12px">({{100*(1-zone.vent_heat_loss_nl /
                                zone.vent_heat_loss) | number(2)}}%)</span>
                        </td>
                    </tr>
                </tbody>
            </table>

            <p v-if="!use_simplified_model && (zone.qv_sup_z > 0 || zone.qv_exh_z > 0 || zone.qv_comb_z > 0)">
                <span v-if="zone.qv_sup_z > 0 || zone.qv_exh_z > 0">Extract air {{ zone.O_exh_z | number(1) }} °C (Formula 38), supply air after heat recovery
                {{ zone.O_rec_z | number(1) }} °C (Formula 37).</span>
                <span v-if="zone.qv_transfer_z > 0">Transfer air {{ zone.qv_transfer_z | number(0) }} m<sup>3</sup>/h
                    at {{ zone.O_transfer | number(1) }} °C.</span>
                Zone outside air {{ zone.qv_env_z | number(0) }} m<sup>3</sup>/h, f<sub>e,z</sub>
                {{ zone.fe_z | number(2) }}.
            </p>

            <div class="row">
                <div class="col">
                    <div class="input-group mb-3">
                        <span class="input-group-text">Use simplified natural ventilation + ATD calculation</span>
                        <span class="input-group-text"><input type="checkbox" v-model="use_simplified_model"
                                @change="update"></span>
                    </div>
                </div>
                <div class="col">
                    <div class="input-group mb-3">
                        <span class="input-group-text">Show no limits comparison</span>
                        <span class="input-group-text"><input type="checkbox" v-model="show_no_limits_comparison"
                                :disabled="!use_simplified_model" @change="update"></span>
                    </div>
                </div>
            </div>

            <p><b>Mechanical ventilation and combustion air (full calculation only):</b> Enter the supply and extract air flows of
                each room, e.g. from the MVHR commissioning sheet. Supply air enters at the temperature after heat
                recovery, worked out from the extract air temperature (Formulas 37 and 38); enter the heat recovery
                efficiency at the design outside temperature, which is lower than the rated figure if frost protection
                or defrost reduces it. A room with more air extracted than supplied, e.g. a bathroom, gets the
                difference as transfer air from the other rooms and heats it to its own temperature (Formulas 16 and
                17). Unbalanced extract raises the outside air drawn in through the envelope (Formulas 24 and 29).
                Combustion air taken from a room by an open fire or open-flued appliance is treated the same way as
                extract air (Formula 26).
                The simplified calculation is for natural ventilation only and ignores these flows.</p>

            <p><b>Minimum air change rates:</b> Earlier versions of the MCS heat load calculator set minimum air change
                rates to the values in CIBSE DHDG Table 3.8 (up to 3 ACH in pre-2000 bathrooms). Our reading of the
                standard was that this was the wrong approach: the minimums appear designed as a floor for very
                air-tight buildings, while for normal buildings the air-permeability equations give suitable results
                without artificially high limits. Since v3.0.0 (April 2026), the MCS calculator has used a minimum of
                0.5 ACH for most rooms and 0 ACH for internal rooms with no external envelope, in line with
                BS EN 12831-1:2017 Table B.7 and the 2026 CIBSE DHDG. It also now assumes a default air permeability of
                12 m<sup>3</sup>/h.m<sup>2</sup> @ 50 Pa where no measured value is available.
            </p>

            <p><b>External envelope areas:</b> The example calculation given here is a mid-terrace house, the external
                envelope areas do not include the party wall areas with the neighboring properties. This is consistent
                with EN 12831 definition 6.3.3.6 but is inconsistent with the CIBSE TM23 and ISO 9972 definition of
                envelope area. Earlier versions of the MCS heat load calculator also left party walls out, but since
                v3.0.0 (April 2026) it includes them for attached properties, following the CIBSE TM23 definition.
                How this is treated here may change in future.</p>
            <p>The blower door test for the example property above came to 8.4 m3/h.m2 @ 50 Pa, but this was calculated
                for an envelope area that included party walls (240 m2). This air-permeability rate entered above
                represents the same volume flow 8.4 m3/h.m2 x 240 m2 = 2016 m3/hr, but this is now divided by the
                smaller envelope area without the party walls of 133 m2. This results in a revised air-permeability
                value of 15.2 m3/h.m2.</p>

            <p><b>Building vs room heat loss</b>: Note that EN 12831-1:2017 calculates a different heat loss for rooms
                individually as compared to the zone as a whole. Rooms facing the wind will have cold air pushed into
                them. This air would then move, pre-warmed, to adjoining rooms on the other side of the building,
                resulting in higher heating requirements for wind-facing rooms than those on the leeward side. The
                latter halving reflects an averaging out of these effects across the entire building.</p>

        </div>
    </div>
</div>

<script>

    // Example building (mid-terrace 3 bed home)
    // envelope_area_ext: external walls, glazing, ground floor and loft, without party walls (EN 12831 6.3.3.6)
    // party_wall_area: party walls with the neighbouring properties, from the heatlossjs mid-terrace example,
    //                  added to the envelope area when they are counted (MCS v3.0.0 onwards / CIBSE TM23)
    var rooms = [
        { name: "Livingroom", volume: 56.93, envelope_area_ext: 36.72, party_wall_area: 17.28, temperature: 21, n_min: 0.5 },
        { name: "Hall", volume: 15.84, envelope_area_ext: 9.6, party_wall_area: 17.28, temperature: 18, n_min: 0.5 },
        { name: "Kitchen", volume: 17.28, envelope_area_ext: 20.16, party_wall_area: 7.2, temperature: 18, n_min: 0.5, qv_ATD_design_i: 10 },
        { name: "Bed 1", volume: 23.52, envelope_area_ext: 13.88, party_wall_area: 8.4, temperature: 18, n_min: 0.5 },
        { name: "Bed 2", volume: 20.74, envelope_area_ext: 14.88, party_wall_area: 7.68, temperature: 18, n_min: 0.5 },
        { name: "Bed 3", volume: 9.5, envelope_area_ext: 8.28, party_wall_area: 5.28, temperature: 18, n_min: 0.5 },
        { name: "Landing", volume: 19.01, envelope_area_ext: 7.92, party_wall_area: 10.56, temperature: 18, n_min: 0.0 },
        { name: "Bathroom", volume: 19.01, envelope_area_ext: 21.6, party_wall_area: 7.92, temperature: 22, n_min: 0.5, qv_ATD_design_i: 10 }
    ];

    // Initialize room properties if not defined
    for (var i = 0; i < rooms.length; i++) {
        var room = rooms[i];
        room.envelope_area = room.envelope_area_ext;    // set by apply_example
        if (room.qv_exh_i === undefined) room.qv_exh_i = 0;
        if (room.qv_comb_i === undefined) room.qv_comb_i = 0;
        if (room.qv_sup_i === undefined) room.qv_sup_i = 0;
        if (room.qv_ATD_design_i === undefined) room.qv_ATD_design_i = 0;
        room.has_ATD = room.qv_ATD_design_i > 0;        // room has trickle vents (Formulas B.2 and B.3)
        room.qv_ATD_entered = room.qv_ATD_design_i;     // design flow entered for the room (Formula B.1)

        room.vent_heat_loss = 0;      // Ventilation heat loss for the room
        room.vent_heat_loss_zone = 0; // Ventilation heat loss for the zone
        room.qv_room = 0;
        room.qv_zone = 0;
    }

    var app = new Vue({
        el: '#app',

        data: {
            // Options: 
            // - DHDG: Estimated from CIBSE DHDG minimum ventilation rates (Table 1.7)
            // - Test: Manual entry with envelope area entry and correction
            // - SAP: SAP based on air permeability estimator
            // - TableB6: EN 12831 Table B.6
            // - MCSDefault: MCS heat load calculator default, 12 m3/h.m2 @ 50 Pa (v3.0.0 onwards)
            air_permeability_calc_method: 'Test',

            // Example building:
            // - EN12831: party walls not counted in the external envelope area (EN 12831 6.3.3.6)
            // - TM23: party walls counted in the external envelope area (MCS v3.0.0 onwards / CIBSE TM23)
            example: 'EN12831',

            // Method Test:
            air_permeability_test_result: 8.4,          // m3/h/m2 @ 50 Pa
            air_permeability_test_envelope_area: 240,   // m2, envelope area used for the test result
            small_openings_area: 0,                     // cm2, small openings sealed during the test (Formula 32)

            // Method TableB6:
            air_tightness_class: 'III',                 // I, II, III or IV

            use_simplified_model: false, // Use simplified natural ventilation + ATD calculation
            show_no_limits_comparison: false, // Show comparison with no limits
            last_row_color: '#d4edda', // Used to flash the last row in the table

            TFA: 76.4,             // Total Floor Area in m2
            number_of_bedrooms: 3, // Number of bedrooms
            estimated_qenv50: 0,   // Estimated air permeability at 50 Pa in m3/h/m2
            estimated_ach: 0,      // Estimated air change rate in h-1

            outside: -2,

            // Density x specific heat capacity of air, Wh/(m3.K) (EN12831-1:2017 B.2.8)
            // Moist air at 18-22 °C at sea level is 0.334-0.339;
            rho_cp: 0.34,

            // MVHR heat recovery efficiency (%) at the design outside temperature (Formula 37)
            heat_recovery: 0,

            has_mech_vent: false,  // show the supply and extract air flow inputs
            has_combustion: false, // show the combustion air flow inputs

            // Trickle vent (ATD) design air flows (B.2.12): 'B1' entered for each room,
            // 'B2' zone total shared by room volume, 'B3' zone total estimated as 0.3 h-1 x zone volume
            atd_method: 'B1',
            atd_method_prev: 'B1',
            atd_total_z: 20,          // m3/h, zone total for B2
            atd_total_estimated: 0,   // m3/h, zone total used for B2 and B3
            
            qenv50: 15.2, // m3/h/m2

            // Inputs for Tables B.8 and B.9
            exposed_facades: 'more', // 'one' or 'more' than one exposed facade
            zone_above_50m: false,   // height of the zone above ground level over 50 m
            shielding: 'normal',     // 'intensive', 'normal' or 'none'
            zone_height: '10',       // zone height band: '5', '10', '20' or 'more' (m)

            // Volume flow factor
            fqv_z: 0.05, // Table B.8, set by lookup_fqv_ffac

            // Adjustment factor for the number of exposed facades
            ffac_z: 8, // Table B.9, set by lookup_fqv_ffac

            rooms: rooms,

            zone: {
                volume: 0,          // Total volume of the zone (sum of room volumes)
                envelope_area: 0,   // Total envelope area of the zone (sum of room envelope areas)

                qv_exh_z: 0,
                qv_comb_z: 0,
                qv_sup_z: 0,
                qv_ATD_design_z: 0,
            }
        },
        methods: {
            // Set each room's envelope area for the selected example
            apply_example: function () {
                for (var i = 0; i < this.rooms.length; i++) {
                    var room = this.rooms[i];
                    let A = room.envelope_area_ext + (this.example == 'TM23' ? room.party_wall_area : 0);
                    room.envelope_area = Math.round(A * 100) / 100; // m2
                }
            },

            update: function () {
                this.lookup_fqv_ffac();
                this.estimate_ATD();

                if (!this.use_simplified_model) {
                    this.full_EN12831_ventilation_calc();
                    this.show_no_limits_comparison = false;
                } else {
                    // Use the simplified natural ventilation + ATD calculation
                    this.natural_vent_plus_ATDs_only();

                    if (this.show_no_limits_comparison) {
                        // Show comparison with no limits
                        this.natural_vent_plus_ATDs_only_no_limits();
                    }
                }

                this.flash_last_row();
            },

            // Table B.8: volume flow ratio fqv,z and Table B.9: adjustment factor for the number of exposed facades ffac,z
            lookup_fqv_ffac: function () {
                // Zone height bands: up to 5 m, 5 to 10 m, 10 to 20 m, over 20 m
                let band = { '5': 0, '10': 1, '20': 2, 'more': 3 }[this.zone_height];
                let table_B8;
                if (this.exposed_facades == 'one') {
                    table_B8 = [0.03, 0.05, 0.08, 0.11];
                } else if (this.zone_above_50m) {
                    table_B8 = [0.09, 0.09, 0.09, 0.11];
                } else {
                    table_B8 = {
                        intensive: [0.03, 0.05, 0.08, 0.11],
                        normal:    [0.05, 0.05, 0.08, 0.11],
                        none:      [0.07, 0.07, 0.08, 0.11]
                    }[this.shielding];
                }
                this.fqv_z = table_B8[band];

                // Table B.9: 12 for one exposed facade, 8 for more than one
                this.ffac_z = this.exposed_facades == 'one' ? 12 : 8;
            },

            // B.2.12 Estimation of design data of external ATDs, when not known for each room (Formula B.1)
            estimate_ATD: function () {
                if (this.atd_method == 'B1') return;

                // Formula B.3: zone total from the internal volume of the whole zone
                let V_z = this.rooms.reduce((sum, room) => sum + room.volume, 0);
                let qv_ATD_design_z = this.atd_method == 'B3' ? 0.3 * V_z : this.atd_total_z; // m3/h
                this.atd_total_estimated = qv_ATD_design_z;

                // Formula B.2: shared between the rooms with ATDs in proportion to their volume
                let V_ATD = this.rooms.reduce((sum, room) => sum + (room.has_ATD ? room.volume : 0), 0);
                for (var i = 0; i < this.rooms.length; i++) {
                    var room = this.rooms[i];
                    room.qv_ATD_design_i = (room.has_ATD && V_ATD > 0) ? (room.volume / V_ATD) * qv_ATD_design_z : 0; // m3/h
                }
            },

            // Keeps the flows entered for each room (Formula B.1) while an estimate is shown
            atd_method_changed: function () {
                for (var i = 0; i < this.rooms.length; i++) {
                    var room = this.rooms[i];
                    if (this.atd_method_prev == 'B1') room.qv_ATD_entered = room.qv_ATD_design_i;
                    if (this.atd_method == 'B1') room.qv_ATD_design_i = room.qv_ATD_entered;
                }
                this.atd_method_prev = this.atd_method;
                this.update();
            },

            // Flows hidden by answering No are set to 0, so they are not used in the calculation
            options_changed: function () {
                for (var i = 0; i < this.rooms.length; i++) {
                    if (!this.has_mech_vent) { this.rooms[i].qv_sup_i = 0; this.rooms[i].qv_exh_i = 0; }
                    if (!this.has_combustion) this.rooms[i].qv_comb_i = 0;
                }
                this.update();
            },

            flash_last_row: function () {
                this.last_row_color = '#4444cc'; // Flash last row color
                setTimeout(() => {
                    this.last_row_color = '#000'; // Reset last row color
                }, 200);
            },

            dhdg_air_permeability_estimator: function () {
                // ------------------------------------------------------------------------------------
                // This calculator is not in EN12831-1:2017 (it was used in MCS heat load calculator versions before v3.0.0)
                // Calculate air permeability from minimum ventilation rates table 1.7 CIBSE DHDG

                // Table 1.7 Whole-building ventilation rates
                // Number of bedrooms        1, 2, 3, 4, 5
                let min_ventilation_rates = [13, 17, 21, 25, 29]; // l/s
                let min_ventilation_rate_ls_beds = min_ventilation_rates[this.number_of_bedrooms - 1]; // l/s

                // Note: In addition, the minimum ventilation rate would not be less than 0.3 l/s per m2 of internal floor area (this includes each floor).
                let min_ventilation_rate_ls_alt = this.TFA * 0.3; // l/s

                let min_ventilation_rate_ls = Math.max(min_ventilation_rate_ls_beds, min_ventilation_rate_ls_alt); // l/s

                // Convert to an air change rate
                let ach = (min_ventilation_rate_ls * 3.6) / this.zone.volume; // Convert to h-1

                // Convert to an air change rate at 50 Pa
                let n50 = ach * 20;

                // Calculate the air permeability at 50 Pa
                let p50 = n50 * this.zone.volume / this.zone.envelope_area; // m3/h/m2

                this.estimated_qenv50 = p50; // m3/h/m2 @ 50 Pa
                this.estimated_ach = ach; // h-1
            },

            // Zone volume and envelope area, and the air permeability at 50 Pa from the selected method.
            // Used by both the full and the simplified calculation.
            select_qenv50: function () {

                this.zone.volume = this.rooms.reduce((sum, room) => sum + room.volume, 0);                  // Total volume of the zone
                this.zone.envelope_area = this.rooms.reduce((sum, room) => sum + room.envelope_area, 0);    // Total envelope area of the zone

                if (this.air_permeability_calc_method === 'DHDG') {
                    this.dhdg_air_permeability_estimator();
                    this.qenv50 = this.estimated_qenv50; // m3/h/m2 @ 50 Pa
                } else if (this.air_permeability_calc_method === 'Test') {
                    // Manual entry with envelope area entry and correction
                    // Formula 32: small openings sealed during the test add 2 m3/h at 50 Pa for each cm2 of opening.
                    // Added to the measured total leakage, before it is spread over the envelope here (Formula 31)
                    let qv_small_open_50 = 2 * this.small_openings_area; // m3/h @ 50 Pa
                    this.air_permeability_test_corrected = ((this.air_permeability_test_result * this.air_permeability_test_envelope_area) + qv_small_open_50) / this.zone.envelope_area; // m3/h/m2 @ 50 Pa
                    this.qenv50 = this.air_permeability_test_corrected; // m3/h/m2 @ 50 Pa
                } else if (this.air_permeability_calc_method === 'SAP') {
                    // SAP based air permeability estimator
                    this.qenv50 = 15.0; // Placeholder value, replace with actual SAP calculation
                } else if (this.air_permeability_calc_method === 'TableB6') {
                    // EN 12831 Table B.6: default air permeability by air tightness class
                    let table_B6 = { I: 2, II: 3, III: 6, IV: 12 }; // m3/h/m2 @ 50 Pa
                    this.qenv50 = table_B6[this.air_tightness_class];
                } else if (this.air_permeability_calc_method === 'MCSDefault') {
                    // MCS heat load calculator default since v3.0.0, from BS EN 12831-1:2017 Table B.6 class IV
                    this.qenv50 = 12; // m3/h/m2 @ 50 Pa
                }
            },

            full_EN12831_ventilation_calc: function () {

                this.select_qenv50();

                // ------------------------------------------------------------------------------------
                // EN12831-1:2017 calculation section

                // Envelope of the ventilation zone (z)
                let Aenvz = this.zone.envelope_area; // m2

                // Specific air permeability of the envelope at 50pa
                let qenv50 = this.qenv50; // m3/h/m2

                // Exhaust air volume flow from the ventilation zone (z) (Sum of rooms, I)
                let qv_exh_z = 0; // m3/h

                // Combustion air volume flow from the ventilation zone (z) (Sum of rooms, I)
                let qv_comb_z = 0; // m3/h

                // Supply air volume flow from the ventilation zone (z) (Sum of rooms, I)
                let qv_sup_z = 0; // m3/h

                // Design air volume flow of the ATDs in the ventilation zone (z)
                let qv_ATD_design_z = 0; // m3/h

                // Sum of exhaust air volume flow x room temperature, for Formula 38
                let sum_exh_temp = 0;

                for (var i = 0; i < this.rooms.length; i++) {
                    var room = this.rooms[i];

                    // Formula 25
                    qv_exh_z += room.qv_exh_i;      // m3/h
                    sum_exh_temp += room.qv_exh_i * room.temperature;
                    // Formula 26
                    qv_comb_z += room.qv_comb_i;    // m3/h
                    // Formula 27
                    qv_sup_z += room.qv_sup_i;      // m3/h

                    // Formula B.1 (B.2.12 Estimation of design data of external ATDs)
                    // Use B.1 when the design volume flow of each single ATD or for each room with ATDs is known.
                    // Other forumlas are available when this is not known see B.2 & B.3
                    qv_ATD_design_z += room.qv_ATD_design_i; // m3/h

                }
                this.zone.qv_exh_z = qv_exh_z;                  // Update zone exhaust air volume flow
                this.zone.qv_comb_z = qv_comb_z;                // Update zone combustion air volume flow
                this.zone.qv_sup_z = qv_sup_z;                  // Update zone supply air volume flow
                this.zone.qv_ATD_design_z = qv_ATD_design_z;    // Update zone ATD design air volume flow

                // Formula 38: temperature of the exhaust air from the zone (z), extract flow weighted room temperature
                let O_exh_z = qv_exh_z > 0 ? sum_exh_temp / qv_exh_z : this.outside; // °C

                // Formula 37: temperature of the supply air into the zone (z) after heat recovery
                let O_rec_z = this.outside + (this.heat_recovery / 100) * (O_exh_z - this.outside); // °C

                // Air volume flow into the ventilation zone (z) through ATDs at a pressure difference of 50 Pa in accordance with Formula (30)
                // Pressure exponent for leakages
                let Vleak_z = 0.67; // Default value from B.2.13

                // Forula 30
                // The design pressure difference for the ATDs of a ventilation zone (z) may be estimated with delta p ATD,design,z = 4 Pa (page 71)
                let qv_ATD_50_z = qv_ATD_design_z * Math.pow((50 / 4), Vleak_z); // m3/h

                // ATD authority of the ATDs in zone (z) in accordance with Formula (22)
                // (0 with no leakage and no ATDs, q50 = 0)
                let a_ATD_z = (qv_ATD_50_z + (qenv50 * Aenvz)) > 0 ? qv_ATD_50_z / (qv_ATD_50_z + (qenv50 * Aenvz)) : 0;

                // Orientation factor (default: 2, B.2.14)
                let fdir_z = 2;

                // Formula 29 (fe,z) (page 38)
                // Adjustment factor taking into account the additional pressure difference due to unbalanced ventilation in accordance with Formula 29
                // (1 with no leakage and no ATDs, q50 = 0: there is then no additional infiltration to adjust)
                let fe_z_part = ((qenv50 * Aenvz) + qv_ATD_50_z) > 0 ? (qv_exh_z + qv_comb_z - qv_sup_z) / ((qenv50 * Aenvz) + qv_ATD_50_z) : 0;
                let fe_z = 1 / (1 + (this.ffac_z / this.fqv_z) * Math.pow(fe_z_part, 2));

                // 6.3.3.3.5 Air volume flow through additional infiltration into the zone (z) (page 37)
                let qv_inf_add_z = ((qenv50 * Aenvz) + qv_ATD_50_z) * this.fqv_z * fe_z;

                // 6.3.3.3.4 External air volume flow into the ventilation zone (z) through the building envelope (page 37)
                let qv_env_z = Math.max(qv_exh_z + qv_comb_z - qv_sup_z, 0) + qv_inf_add_z;

                // External air volume flow into the zone (z) through ATDs in accordance with Formula (21)
                let qv_ATD_z = a_ATD_z * qv_env_z;

                // Formula 20 (page 36)
                let qv_leak_z = (1 - a_ATD_z) * qv_env_z;

                // Transfer air (Formulas 16 & 17): air extracted from a room beyond what is supplied to it comes
                // from other rooms. Which rooms is not known, so it arrives at a mean temperature: of the rooms with
                // supply air to spare, weighted by that surplus, and for any part the supply does not cover,
                // of the rooms the outside air comes into, weighted by their leakage and ATD flow (Formula 19).
                let qv_transfer_z = 0, qv_spare_z = 0, sum_spare_temp = 0, sum_leak = 0, sum_leak_temp = 0;
                for (var i = 0; i < this.rooms.length; i++) {
                    var room = this.rooms[i];
                    let transfer = Math.max(room.qv_exh_i + room.qv_comb_i - room.qv_sup_i, 0);
                    let spare = Math.max(room.qv_sup_i - room.qv_exh_i - room.qv_comb_i, 0);
                    qv_transfer_z += transfer;
                    qv_spare_z += spare;
                    sum_spare_temp += spare * room.temperature;
                    if (transfer == 0) {
                        let leak = (qv_leak_z * (room.envelope_area / Aenvz)) + (qv_ATD_design_z > 0 ? (qv_ATD_z * (room.qv_ATD_design_i / qv_ATD_design_z)) : 0);
                        sum_leak += leak;
                        sum_leak_temp += leak * room.temperature;
                    }
                }
                let O_transfer = O_exh_z; // °C
                if (qv_transfer_z > 0) {
                    let from_supply = Math.min(qv_spare_z, qv_transfer_z);
                    let from_outside = qv_transfer_z - from_supply;
                    let O_spare = qv_spare_z > 0 ? sum_spare_temp / qv_spare_z : O_exh_z;
                    let O_leak = sum_leak > 0 ? sum_leak_temp / sum_leak : O_exh_z;
                    O_transfer = (from_supply * O_spare + from_outside * O_leak) / qv_transfer_z;
                }

                this.zone.qv_env_z = qv_env_z;
                this.zone.fe_z = fe_z;
                this.zone.O_exh_z = O_exh_z;
                this.zone.O_rec_z = O_rec_z;
                this.zone.qv_transfer_z = qv_transfer_z;
                this.zone.O_transfer = O_transfer;

                for (var i = 0; i < this.rooms.length; i++) {
                    var room = this.rooms[i];

                    // Design air volume flow of the ATDs in the ventilation room (I)
                    let plus_ATD = (qv_ATD_design_z > 0 ? (qv_ATD_z * (room.qv_ATD_design_i / qv_ATD_design_z)) : 0);

                    // Formula 19 (page 35)
                    // external air volume flow into the room (i) through leakages and ATDs in accordance with 6.3.3.3.2
                    let qv_leak_plus_ATD_i = (qv_leak_z * (room.envelope_area / Aenvz)) + plus_ATD;

                    // 6.3.3.3.2 External air volume flow into the room (I) through the building envelope
                    // (0 when no outside air enters the zone, e.g. q50 = 0 with no ATDs: only the minimum air flows then apply, as in 6.3.3.2)
                    let qv_env_i = qv_env_z > 0 ? (qv_inf_add_z / qv_env_z) * Math.min(qv_env_z, qv_leak_plus_ATD_i * fdir_z) + ((qv_env_z - qv_inf_add_z) / qv_env_z) * qv_leak_plus_ATD_i : 0;

                    let qv_min_i = room.n_min * room.volume; // m3/h

                    // 6.3.3.3.1 Heated space (17)
                    let qv_exh_i = room.qv_exh_i; // m3/h
                    let qv_comb_i = room.qv_comb_i; // m3/h
                    let qv_sup_i = room.qv_sup_i; // m3/h

                    let qv_open_i = 0;      // m3/h (not used in this example)
                    let qv_transfer_ij = Math.max(qv_exh_i + qv_comb_i - qv_sup_i, 0); // m3/h, see transfer air above
                    let O_transfer_ij = O_transfer;  // °C

                    // 6.3.3.3.3 Technical air volume flow into the room (i)
                    let qv_techn_i = Math.max(qv_sup_i + qv_transfer_ij, qv_exh_i + qv_comb_i);

                    room.vent_heat_loss = this.rho_cp * (
                        (Math.max(qv_env_i + qv_open_i, qv_min_i - qv_techn_i) * (room.temperature - this.outside)) +
                        (qv_sup_i * (room.temperature - O_rec_z)) +
                        (qv_transfer_ij * (room.temperature - O_transfer_ij))
                    );

                    // 6.3.3.3.1 Zone (16)
                    // ratio between the minimum air volume flows of single rooms (i) that are part of the considered zone (z) and the resulting air volume flow of the zone (z)
                    // 1 room = 1
                    // >1 rooms = 0.5
                    let fi_z = this.rooms.length > 1 ? 0.5 : 1;

                    room.vent_heat_loss_zone = this.rho_cp * (
                        (Math.max(qv_leak_plus_ATD_i + qv_open_i, (fi_z * qv_min_i) - qv_techn_i) * (room.temperature - this.outside)) +
                        (qv_sup_i * (room.temperature - O_rec_z)) +
                        (qv_transfer_ij * (room.temperature - O_transfer_ij))
                    );

                    // Used for calculating the effective air change rates (not part of the standard)
                    room.qv_room = room.vent_heat_loss / (this.rho_cp * (room.temperature - this.outside));
                    room.qv_zone = room.vent_heat_loss_zone / (this.rho_cp * (room.temperature - this.outside));
                }

                this.zone.vent_heat_loss_rooms = this.rooms.reduce((sum, room) => sum + room.vent_heat_loss, 0);
                this.zone.vent_heat_loss = this.rooms.reduce((sum, room) => sum + room.vent_heat_loss_zone, 0); // Total ventilation heat loss for the zone

                this.zone.qv_rooms = this.rooms.reduce((sum, room) => sum + room.qv_room, 0);
                this.zone.qv_zone = this.rooms.reduce((sum, room) => sum + room.qv_zone, 0);
            },

            // ------------------------------------------------------------------------------------------------
            // Simplification: Natural ventilation with ATDs only (no extract, supply & combustion factors)
            // ------------------------------------------------------------------------------------------------
            natural_vent_plus_ATDs_only: function () {

                this.select_qenv50();
                this.zone.qv_ATD_design_z = this.rooms.reduce((sum, room) => sum + room.qv_ATD_design_i, 0);// Total ATD volume flow

                this.n50 = (this.qenv50 * this.zone.envelope_area) / this.zone.volume;                      // Air change rate at 50 Pa in h-1
                this.ACH = this.n50 * this.fqv_z;                                                            // Air change rate in h-1

                // ------------------------------------------------------------------------------------
                // EN12831-1:2017 calculation section

                // Envelope of the ventilation zone (z)
                let Aenvz = this.zone.envelope_area;

                // 
                let ATD_factor = Math.pow(50 / 4, 0.67) * this.fqv_z;

                // air-permeability under normal conditions (m3/h.m2)
                let qenv = this.qenv50 * this.fqv_z;

                // External air volume flow into the whole zone (z): leakage plus ATDs.
                // With no fans fe,z = 1, so Formulas 24 & 28 reduce to (qenv50 * Aenvz + qv_ATD_50_z) * fqv_z
                let qv_env_z = (qenv * Aenvz) + (this.zone.qv_ATD_design_z * ATD_factor);

                for (var i = 0; i < this.rooms.length; i++) {
                    var room = this.rooms[i];

                    // --------------------------------------------------------------------------
                    // The calculation of the ATD volume flow is significantly simplified when 
                    // there are no extract, supply & combustion factors to take into account.
                    // It is only proportional to the ATD volume flow for the room.
                    let qv_ATD = room.qv_ATD_design_i * ATD_factor;

                    // The calculation for qv_leak_plus_ATD_i also simplifies out when 
                    // there are no extract, supply & combustion factors to take into account.
                    // It becomes only proportional to:
                    // the air-permeability test result (qenv50) divide by 20 x room.envelope_area
                    let qv_leak_plus_ATD_i = (qenv * room.envelope_area) + qv_ATD;

                    // 6.3.3.3.2 External air volume flow into the room (I) through the building envelope
                    // Double leakage or whole zone which ever is smaller
                    // qv_env_z is only going to be smaller if the room has more than half of the
                    // zone's leakage + ATD flow
                    let fdir_z = 2; // Orientation factor (default: 2, B.2.14)
                    let qv_env_i = Math.min(qv_env_z, qv_leak_plus_ATD_i * fdir_z);

                    // Calculate minimum volume flow rate
                    let qv_min_i = room.n_min * room.volume; // m3/h

                    // Mark that this room used the minimum room value
                    room.used_min_room = (qv_min_i > qv_env_i) ? true : false;

                    // Apply minimum volume flow rate 
                    if (qv_min_i > qv_env_i) qv_env_i = qv_min_i;

                    // 6.3.3.3.1 Heated space (17)
                    room.vent_heat_loss = this.rho_cp * qv_env_i * (room.temperature - this.outside);

                    // Apply minimum volume flow rate 
                    let fi_z = 0.5; // 1 room = 1, >1 rooms = 0.5

                    // Mark that this room used the minimum zone value
                    room.used_min_zone = (qv_min_i * fi_z > qv_leak_plus_ATD_i) ? true : false;

                    if (qv_min_i * fi_z > qv_leak_plus_ATD_i) qv_leak_plus_ATD_i = qv_min_i * fi_z;

                    // 6.3.3.3.1 Zone (16)
                    room.vent_heat_loss_zone = this.rho_cp * qv_leak_plus_ATD_i * (room.temperature - this.outside);

                    room.qv_room = qv_env_i;           // m3/h
                    room.qv_zone = qv_leak_plus_ATD_i; // m3/hr
                }

                this.zone.vent_heat_loss_rooms = this.rooms.reduce((sum, room) => sum + room.vent_heat_loss, 0);
                this.zone.vent_heat_loss = this.rooms.reduce((sum, room) => sum + room.vent_heat_loss_zone, 0); // Total ventilation heat loss for the zone

                this.zone.qv_rooms = this.rooms.reduce((sum, room) => sum + room.qv_room, 0);
                this.zone.qv_zone = this.rooms.reduce((sum, room) => sum + room.qv_zone, 0);
            },


            // ------------------------------------------------------------------------------------------------
            // The simplest form: natural ventilation with ATDs only, no minimum volume flow rates
            // ------------------------------------------------------------------------------------------------
            natural_vent_plus_ATDs_only_no_limits: function () {
                let Aenvz = this.zone.envelope_area;
                let ATD_factor = Math.pow(50 / 4, 0.67) * this.fqv_z;
                let qenv = this.qenv50 * this.fqv_z;

                for (var i = 0; i < this.rooms.length; i++) {
                    var room = this.rooms[i];

                    let qv_ATD = room.qv_ATD_design_i * ATD_factor;
                    let qv_leak_plus_ATD_i = (qenv * room.envelope_area) + qv_ATD;

                    let fdir_z = 2; // Orientation factor (default: 2, B.2.14)

                    // 6.3.3.3.1 Heated space (17)
                    room.vent_heat_loss_nl = this.rho_cp * qv_leak_plus_ATD_i * fdir_z * (room.temperature - this.outside);
                    // 6.3.3.3.1 Zone (16)
                    room.vent_heat_loss_zone_nl = this.rho_cp * qv_leak_plus_ATD_i * (room.temperature - this.outside);

                    room.qv_room_nl = qv_leak_plus_ATD_i * fdir_z; // m3/h
                    room.qv_zone_nl = qv_leak_plus_ATD_i; // m3/hr
                }

                this.zone.vent_heat_loss_rooms_nl = this.rooms.reduce((sum, room) => sum + room.vent_heat_loss_nl, 0);
                this.zone.vent_heat_loss_nl = this.rooms.reduce((sum, room) => sum + room.vent_heat_loss_zone_nl, 0); // Total ventilation heat loss for the zone

                this.zone.qv_rooms_nl = this.rooms.reduce((sum, room) => sum + room.qv_room_nl, 0);
                this.zone.qv_zone_nl = this.rooms.reduce((sum, room) => sum + room.qv_zone_nl, 0);
            }

        },
        filters: {
            number: function (value, decimals) {
                if (!value) return '';
                return parseFloat(value).toFixed(decimals);
            }
        }
    });
    app.apply_example();
    app.update();
</script>