//! Weather & Climatic Condition Presets (Pure Rust)

#[repr(u32)]
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum WeatherId {
    Clear = 0,
    Crosswind = 1,
    HeavyRain = 2,
    Thunderstorm = 3,
    DenseFog = 4,
    NightClear = 5,
}

#[repr(C)]
#[derive(Clone, Copy, Debug)]
pub struct WeatherConditions {
    pub id: WeatherId,
    pub wind_x: f64,
    pub wind_z: f64,
    pub gust_amp: f64,
    pub turbulence: f64,
    pub temp_offset_c: f64,
    pub wet_runway: bool,
    pub rain_intensity: f64,
    pub fog_density: f64,
    pub night_factor: f64,
}

impl WeatherConditions {
    pub const fn preset(id: WeatherId) -> Self {
        match id {
            WeatherId::Clear => Self {
                id,
                wind_x: 1.5,
                wind_z: -1.0,
                gust_amp: 0.4,
                turbulence: 0.12,
                temp_offset_c: 9.0,
                wet_runway: false,
                rain_intensity: 0.0,
                fog_density: 0.00014,
                night_factor: 0.0,
            },
            WeatherId::Crosswind => Self {
                id,
                wind_x: -9.2,
                wind_z: 2.5,
                gust_amp: 4.8,
                turbulence: 0.85,
                temp_offset_c: 6.0,
                wet_runway: false,
                rain_intensity: 0.0,
                fog_density: 0.00028,
                night_factor: 0.0,
            },
            WeatherId::HeavyRain => Self {
                id,
                wind_x: 5.8,
                wind_z: 3.0,
                gust_amp: 2.4,
                turbulence: 0.65,
                temp_offset_c: 2.0,
                wet_runway: true,
                rain_intensity: 1.0,
                fog_density: 0.00095,
                night_factor: 0.25,
            },
            WeatherId::Thunderstorm => Self {
                id,
                wind_x: -11.5,
                wind_z: 4.5,
                gust_amp: 7.2,
                turbulence: 1.85,
                temp_offset_c: 1.0,
                wet_runway: true,
                rain_intensity: 1.4,
                fog_density: 0.00125,
                night_factor: 0.55,
            },
            WeatherId::DenseFog => Self {
                id,
                wind_x: 0.5,
                wind_z: 0.0,
                gust_amp: 0.2,
                turbulence: 0.08,
                temp_offset_c: -3.0,
                wet_runway: true,
                rain_intensity: 0.0,
                fog_density: 0.00225,
                night_factor: 0.30,
            },
            WeatherId::NightClear => Self {
                id,
                wind_x: 2.8,
                wind_z: -1.5,
                gust_amp: 0.7,
                turbulence: 0.16,
                temp_offset_c: -1.0,
                wet_runway: false,
                rain_intensity: 0.0,
                fog_density: 0.00030,
                night_factor: 1.0,
            },
        }
    }

    pub const fn metar(id: WeatherId) -> &'static str {
        match id {
            WeatherId::Clear => "FWKI 1400Z 09004KT 9999 FEW045 24/11 Q1018",
            WeatherId::Crosswind => "FWKI 1400Z 26018G28KT 9999 SCT032 21/12 Q1014",
            WeatherId::HeavyRain => "FWKI 1400Z 21012G18KT 3200 +RA OVC014 17/16 Q1009",
            WeatherId::Thunderstorm => "FWKI 1400Z 24022G35KT 1800 +TSRA BKN008CB 16/15 Q1004",
            WeatherId::DenseFog => "FWKI 0530Z 00000KT 0600 FG VV002 12/12 Q1020",
            WeatherId::NightClear => "FWKI 2100Z 11006KT 9999 FEW060 14/09 Q1019",
        }
    }

    pub fn from_u32(v: u32) -> WeatherId {
        match v {
            1 => WeatherId::Crosswind,
            2 => WeatherId::HeavyRain,
            3 => WeatherId::Thunderstorm,
            4 => WeatherId::DenseFog,
            5 => WeatherId::NightClear,
            _ => WeatherId::Clear,
        }
    }
}
