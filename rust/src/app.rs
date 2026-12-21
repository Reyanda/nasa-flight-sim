//! Pure Rust Flight App Controller: Camera Presets, Coach Callouts & HUD Telemetry Snapshot

use crate::physics::{compute_v_speeds, EndState, FlightPhase, FlightState, M_TO_FT, RAD};
use crate::weather::{WeatherConditions, WeatherId};

#[repr(u32)]
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum CameraView {
    Cockpit = 0,
    PilotCloseUp = 1,
    Chase = 2,
    Quarter = 3,
    Wing = 4,
    Side = 5,
    Tower = 6,
}

impl CameraView {
    pub fn next(self) -> Self {
        match self {
            Self::Cockpit => Self::PilotCloseUp,
            Self::PilotCloseUp => Self::Chase,
            Self::Chase => Self::Quarter,
            Self::Quarter => Self::Wing,
            Self::Wing => Self::Side,
            Self::Side => Self::Tower,
            Self::Tower => Self::Cockpit,
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum CoachLevel {
    Info,
    Good,
    Caution,
    Warn,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct CoachCallout {
    pub level: CoachLevel,
    pub message: String,
}

pub fn compute_flight_coach(s: &FlightState) -> CoachCallout {
    let vs = compute_v_speeds(s.mass_kg, s.flaps);
    if s.stalled {
        return CoachCallout { level: CoachLevel::Warn, message: "STALL — NOSE DOWN & FULL THROTTLE".into() };
    }
    if s.pull_up_warning {
        return CoachCallout { level: CoachLevel::Warn, message: "PULL UP — ADD FULL POWER & PITCH UP".into() };
    }
    if s.tailstrike_warning {
        return CoachCallout { level: CoachLevel::Warn, message: "TAILSTRIKE RISK — LOWER NOSE BELOW 11°".into() };
    }
    if s.gear_warning {
        return CoachCallout { level: CoachLevel::Warn, message: "LANDING GEAR UP — EXTEND GEAR".into() };
    }
    if s.overspeed {
        return CoachCallout { level: CoachLevel::Caution, message: "OVERSPEED — REDUCE THROTTLE".into() };
    }

    if s.phase == FlightPhase::Takeoff {
        if s.on_ground {
            if s.throttle < 0.75 {
                return CoachCallout { level: CoachLevel::Info, message: "SET TOGA THRUST TO 100% N1".into() };
            }
            if s.ias_kt < 75.0 {
                return CoachCallout { level: CoachLevel::Info, message: format!("ACCELERATING ({:.0} KT) · HOLD CENTERLINE", s.ias_kt) };
            }
            if s.ias_kt < vs.v1 {
                return CoachCallout { level: CoachLevel::Good, message: format!("80 KT ALIVE — APPROACHING V1 ({:.0} KT)", vs.v1) };
            }
            if s.ias_kt < vs.v_r {
                return CoachCallout { level: CoachLevel::Good, message: format!("V1 ({:.0} KT) — GO · ROTATE AT VR {:.0} KT", vs.v1, vs.v_r) };
            }
            return CoachCallout { level: CoachLevel::Caution, message: format!("ROTATE (VR {:.0} KT) — PULL UP TO 10°–12°", vs.v_r) };
        }
        if s.gear_down && s.vs_fpm > 200.0 {
            return CoachCallout { level: CoachLevel::Good, message: "POSITIVE RATE — GEAR UP".into() };
        }
        if s.flaps > 0 && s.ias_kt > vs.v2 + 12.0 {
            return CoachCallout { level: CoachLevel::Good, message: format!("V2+10 ({:.0} KT) — RETRACT FLAPS", vs.v2 + 10.0) };
        }
        return CoachCallout { level: CoachLevel::Info, message: format!("CLIMB AT V2+15 ({:.0} KT)", vs.v2 + 15.0) };
    }

    if s.on_ground {
        return CoachCallout { level: CoachLevel::Good, message: "TOUCHDOWN — SPOILERS · REV THRUST · BRAKES".into() };
    }
    let agl_ft = s.y * M_TO_FT;
    if agl_ft < 55.0 {
        return CoachCallout { level: CoachLevel::Caution, message: "FLARE (+3° TO +5°) & IDLE THROTTLE".into() };
    }
    if s.ias_kt < vs.v_ref - 8.0 {
        return CoachCallout { level: CoachLevel::Caution, message: format!("SLOW — ADD POWER FOR VREF {:.0} KT", vs.v_ref) };
    }
    if s.x.abs() > 14.0 {
        return CoachCallout { level: CoachLevel::Caution, message: if s.x > 0.0 { "BANK LEFT TO CENTER".into() } else { "BANK RIGHT TO CENTER".into() } };
    }
    if s.ils_gs_dev < -0.45 {
        return CoachCallout { level: CoachLevel::Caution, message: "LOW ON GLIDESLOPE — ADD POWER".into() };
    }
    if s.ils_gs_dev > 0.45 {
        return CoachCallout { level: CoachLevel::Caution, message: "HIGH ON GLIDESLOPE — REDUCE POWER".into() };
    }
    CoachCallout { level: CoachLevel::Good, message: format!("STABILIZED ON ILS · HOLD VREF {:.0} KT", vs.v_ref) }
}

pub fn format_heading(heading_rad: f64) -> String {
    let raw = (((heading_rad * RAD) % 360.0) + 360.0) % 360.0;
    let rounded = raw.round() as i32 % 360;
    format!("{rounded:03}°")
}

pub fn end_state_message(s: &FlightState) -> Option<String> {
    match s.end_state {
        EndState::Flying => None,
        EndState::TouchdownOk => Some(format!("TOUCHDOWN {}/100 ({} FPM)", s.touchdown_score, s.touchdown_vs_fpm)),
        EndState::CrashBelly => Some("Belly landing — gear retracted.".into()),
        EndState::CrashUndershoot => Some(format!("Undershoot — {:.0} m short of RWY 14.", s.z)),
        EndState::CrashOvershoot => Some("Overshoot — past end of RWY 14.".into()),
        EndState::CrashOffLateral => Some(format!("Off runway — {:.0} m off centerline.", s.x.abs())),
        EndState::CrashWingStrike => Some("Wing strike — excessive bank angle.".into()),
        EndState::CrashHardLanding => Some(format!("Hard landing — {} FPM.", s.touchdown_vs_fpm)),
    }
}

pub struct FlightApp {
    pub state: FlightState,
    pub weather_id: WeatherId,
    pub camera: CameraView,
    pub hud_enabled: bool,
}

impl FlightApp {
    pub fn new(phase: FlightPhase) -> Self {
        Self {
            state: FlightState::new(phase),
            weather_id: WeatherId::Clear,
            camera: CameraView::Cockpit,
            hud_enabled: true,
        }
    }

    pub fn weather(&self) -> WeatherConditions {
        WeatherConditions::preset(self.weather_id)
    }

    pub fn cycle_camera(&mut self) {
        self.camera = self.camera.next();
    }
}
