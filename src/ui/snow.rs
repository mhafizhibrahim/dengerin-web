//! Gentle seasonal snow over Home, drawn only when the theme asks for it. Each flake's
//! position is derived from the frame's time and its own index, so there is no state to keep,
//! no RNG, no allocation per frame, and no frames at all when the snow isn't visible.

use std::time::{Duration, SystemTime, UNIX_EPOCH};

use egui::{Color32, Shape, Ui, pos2};

use crate::preset::HomeSnow;

/// Slow snow needs far fewer frames than the screen's refresh.
pub(super) const FRAME_GAP: Duration = Duration::from_millis(80);

/// Whether the Home snow is animating right now: the repaint decision, made before drawing.
pub(super) fn active(app: &super::App) -> bool {
    app.page == super::Page::Home
        && !app.fullscreen
        && !app.np_open
        && !app.mini.busy()
        && !crate::theme::anim_off()
        && app.look().app.home_snow.as_ref().is_some_and(|s| in_season(local_md(), s))
}

/// Paint the snow over the Home viewport, when the theme and the season ask for it.
pub(super) fn paint(app: &super::App, ui: &Ui, now: f64) {
    let Some(snow) = app.look().app.home_snow.as_ref().filter(|s| !crate::theme::anim_off() && in_season(local_md(), s)) else {
        return;
    };
    // Stay inside the page itself: never over the top bar or the player bar (including
    // where a theme lets the page run underneath their glass).
    let [top, bottom] = app.page_insets;
    let clip = ui.clip_rect();
    let rect = clip.with_min_y(clip.top() + top).with_max_y((clip.bottom() - bottom).max(clip.top() + top));
    let w = rect.width().max(1.0);
    let h = rect.height().max(1.0);
    let t = now as f32;
    let tint = crate::preset::hex(&snow.tint).unwrap_or(Color32::WHITE);
    let painter = ui.painter();
    for i in 0..snow.flakes.min(128) {
        let n = i as u64;
        let x0 = unit(n, 1);
        let y0 = unit(n, 2);
        let speed = lerp(snow.speed[0], snow.speed[1], unit(n, 3));
        let radius = lerp(snow.radius[0], snow.radius[1], unit(n, 4));
        let sway = lerp(snow.sway[0], snow.sway[1], unit(n, 5));
        let phase = unit(n, 6) * std::f32::consts::TAU;
        let base_alpha = lerp(snow.alpha[0], snow.alpha[1], unit(n, 7));

        // Falling with a slow sideways drift, both wrapped inside the Home viewport.
        let y = (y0 + t * speed / h).fract();
        let drift = (t * 0.45 + phase).sin() * sway;
        let x = rect.left() + (x0 * w + drift).rem_euclid(w);

        // Fade in and out near the edges: a flake never pops in when it wraps around.
        let edge = (y / 0.1).min((1.0 - y) / 0.1).clamp(0.0, 1.0);
        let edge = edge * edge * (3.0 - 2.0 * edge);
        let alpha = (base_alpha * edge * 255.0).round() as u8;
        if alpha == 0 {
            continue;
        }
        let color = Color32::from_rgba_unmultiplied(tint.r(), tint.g(), tint.b(), alpha);
        painter.add(Shape::circle_filled(pos2(x, rect.top() + y * h), radius, color));
    }
}

/// Whether the `(month, day)` falls in the snow's season, which may wrap over New Year.
fn in_season((m, d): (u8, u8), snow: &HomeSnow) -> bool {
    let key = (m as u16) * 32 + d as u16;
    let from = snow.from.0 as u16 * 32 + snow.from.1 as u16;
    let until = snow.until.0 as u16 * 32 + snow.until.1 as u16;
    if from <= until {
        (from..=until).contains(&key)
    } else {
        key >= from || key <= until
    }
}

/// The listener's calendar month and day. Windows converts the UTC clock into the system's
/// local time zone (DST included); elsewhere the season's 18-day span makes UTC close enough
/// without pulling in a time-zone database.
fn local_md() -> (u8, u8) {
    let secs = SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default().as_secs();
    let days = (secs / 86_400) as i64;
    let (_, month, day) = ymd_from_days(days);
    #[cfg(windows)]
    {
        let (year, ..) = ymd_from_days(days);
        use windows::Win32::Foundation::SYSTEMTIME;
        use windows::Win32::System::Time::SystemTimeToTzSpecificLocalTime;
        let sod = (secs % 86_400) as u32;
        let utc = SYSTEMTIME {
            wYear: year,
            wMonth: month as u16,
            wDayOfWeek: (days + 4).rem_euclid(7) as u16,
            wDay: day as u16,
            wHour: (sod / 3600) as u16,
            wMinute: ((sod / 60) % 60) as u16,
            wSecond: (sod % 60) as u16,
            wMilliseconds: 0,
        };
        let mut local = SYSTEMTIME::default();
        // SAFETY: both pointers are valid `SYSTEMTIME` values, and `None` asks for the
        // system's current time zone.
        let ok = unsafe { SystemTimeToTzSpecificLocalTime(None, &utc, &mut local) };
        if ok.is_ok() && (1..=12).contains(&local.wMonth) && (1..=31).contains(&local.wDay) {
            return (local.wMonth as u8, local.wDay as u8);
        }
    }
    (month, day)
}

/// Gregorian `(year, month, day)` for days since 1970-01-01 (Howard Hinnant's civil_from_days).
fn ymd_from_days(days: i64) -> (u16, u8, u8) {
    let z = days + 719_468;
    let era = if z >= 0 { z } else { z - 146_096 } / 146_097;
    let doe = (z - era * 146_097) as u64;
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let y = yoe as i64 + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    (if m <= 2 { y + 1 } else { y } as u16, m as u8, d as u8)
}

fn lerp(a: f32, b: f32, t: f32) -> f32 {
    a + (b - a) * t
}

/// A stable pseudo-random `0..1` for flake `n` and property `salt`.
fn unit(n: u64, salt: u64) -> f32 {
    let mut x = n.wrapping_mul(0x9e37_79b9_7f4a_7c15).wrapping_add(salt.wrapping_mul(0xbf58_476d_1ce4_e5b9));
    x = (x ^ (x >> 30)).wrapping_mul(0xbf58_476d_1ce4_e5b9);
    x = (x ^ (x >> 27)).wrapping_mul(0x94d0_49bb_1331_11eb);
    ((x ^ (x >> 31)) as u32) as f32 / u32::MAX as f32
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn snow_is_only_in_the_christmas_season() {
        let snow = HomeSnow::default();
        assert!(!in_season((12, 19), &snow));
        assert!(in_season((12, 20), &snow));
        assert!(in_season((12, 25), &snow));
        assert!(in_season((12, 31), &snow));
        assert!(in_season((1, 1), &snow));
        assert!(in_season((1, 6), &snow));
        assert!(!in_season((1, 7), &snow));
        assert!(!in_season((6, 15), &snow));

        let spring = HomeSnow { from: (3, 1), until: (4, 30), ..HomeSnow::default() };
        assert!(!in_season((2, 28), &spring));
        assert!(in_season((3, 1), &spring));
        assert!(in_season((4, 30), &spring));
        assert!(!in_season((5, 1), &spring));
    }

    #[test]
    fn days_since_epoch_give_the_calendar_date() {
        assert_eq!(ymd_from_days(0), (1970, 1, 1));
        assert_eq!(ymd_from_days(364), (1970, 12, 31));
        assert_eq!(ymd_from_days(20_812), (2026, 12, 25));
    }

    #[test]
    fn flake_properties_are_stable_and_spread_out() {
        for salt in 1..=7 {
            let values: Vec<f32> = (0..32).map(|i| unit(i, salt)).collect();
            assert!(values.iter().all(|v| (0.0..=1.0).contains(v)));
            assert!(values.iter().copied().fold(f32::MIN, f32::max) - values.iter().copied().fold(f32::MAX, f32::min) > 0.8, "salt {salt}");
        }
        assert_eq!(unit(3, 2), unit(3, 2));
    }
}
