//! A phone's chrome, in place of the desktop's sidebar and player bar (whenever the window
//! is a phone's width: `shell::narrow`): the tab bar along the bottom, and above it a mini
//! player while a song is loaded. Targets are 48 dp, with the labels under their icons.

use egui::{Align2, Color32, Pos2, Rect, Sense, Stroke, Ui, Vec2, pos2, vec2};

use super::widgets::{self, icon_at, named};
use super::{Action, App, LibTab, NpTab, Page, Repeat};
use crate::model::Track;
use crate::theme::{self, icon};

const NAV_H: f32 = 64.0;
const MINI_H: f32 = 64.0;
/// The least a finger should have to hit.
const TARGET: f32 = 48.0;
/// The player under now playing's cover: the song, the seek line, the buttons, the panels.
pub const PLAYER_H: f32 = 268.0;

/// The keyboard is up: what's typed in needs the room more than the tabs do.
fn keyboard() -> bool {
    #[cfg(target_os = "android")]
    return crate::android_keyboard();
    #[cfg(not(target_os = "android"))]
    false
}

/// The bottom panel's height: the tabs, and the mini player over them with a song loaded.
pub fn height(app: &App) -> f32 {
    if keyboard() {
        return 0.0;
    }
    NAV_H + if app.current().is_some() { MINI_H } else { 0.0 }
}

pub fn bar(app: &mut App, ui: &mut Ui) {
    if keyboard() {
        return;
    }
    let full = ui.max_rect();
    let mut tabs = full;
    if let Some(track) = app.current().cloned() {
        mini_player(app, ui, Rect::from_min_size(full.min, vec2(full.width(), MINI_H)), &track);
        tabs.min.y += MINI_H;
        super::bar_swipe::swipe(app, ui.ctx(), full.with_max_y(full.top() + MINI_H), "mini", None);
    }
    tab_bar(app, ui, tabs);
}

fn mini_player(app: &mut App, ui: &mut Ui, r: Rect, track: &Track) {
    // Anywhere on it opens Now playing; the buttons below take their own taps.
    if ui.interact(r, ui.scope_id().with("mini-open"), Sense::click()).clicked() {
        app.actions.push(Action::OpenNowPlaying(!app.np_open));
    }
    let accent = app.accent_color();
    let status = &app.audio.status;
    let total = status.duration().map(|d| d.as_secs_f32()).or(track.duration.map(|d| d as f32)).unwrap_or(0.0);
    if total > 0.0 {
        let done = (status.position_smooth().as_secs_f32() / total).clamp(0.0, 1.0);
        ui.painter().rect_filled(Rect::from_min_size(r.min, vec2(r.width(), 2.0)), 0.0, theme::glass(0.12));
        ui.painter().rect_filled(Rect::from_min_size(r.min, vec2(r.width() * done, 2.0)), 0.0, accent);
    }

    let cover = Rect::from_center_size(pos2(r.left() + 12.0 + 24.0, r.center().y + 1.0), Vec2::splat(48.0));
    widgets::paint_song_cover(ui, cover, track, 8.0);

    // Next, then play/pause to its left: each a 48 dp target.
    let next_c = pos2(r.right() - 8.0 - TARGET / 2.0, r.center().y);
    let play_c = pos2(next_c.x - TARGET, r.center().y);
    let playing = app.playing();
    let tap = |ui: &mut Ui, id: &str, c: Pos2, name: &str| -> (bool, Color32) {
        let resp = named(ui.interact(Rect::from_center_size(c, Vec2::splat(TARGET)), ui.scope_id().with(id), Sense::click()), name);
        (resp.clicked(), theme::with_alpha(theme::text(), if resp.is_pointer_button_down_on() { 0.55 } else { 1.0 }))
    };
    let (clicked, color) = tap(ui, "mini-play", play_c, if playing { crate::tr!("ui-pause") } else { crate::tr!("ui-play") });
    if playing {
        widgets::pause_bars(ui, play_c, 9.0, color);
    } else {
        widgets::play_triangle(ui, play_c, 10.0, color);
    }
    if clicked {
        app.toggle();
    }
    let (clicked, color) = tap(ui, "mini-next", next_c, crate::tr!("ui-next"));
    icon_at(ui, next_c, icon::SKIP_FORWARD, 22.0, color);
    if clicked {
        app.next();
    }

    // The song, in the room between the cover and the buttons.
    let x = cover.right() + 12.0;
    let room = (play_c.x - TARGET / 2.0 - 4.0 - x).max(40.0);
    let title = widgets::galley_based(ui, &track.title, theme::semibold(15.0), Color32::PLACEHOLDER, room, widgets::ui_base());
    let artist = widgets::galley_based(ui, &track.artist_line(), theme::regular(13.0), Color32::PLACEHOLDER, room, widgets::ui_base());
    let top = r.center().y + 1.0 - (title.size().y + artist.size().y + 2.0) / 2.0;
    let below = top + title.size().y + 2.0;
    ui.painter().galley(pos2(x, top), title, theme::text());
    ui.painter().galley(pos2(x, below), artist, theme::text_dim());
}

/// Now playing's player on a phone, in `r` under the cover or the panel in its place.
pub fn player(app: &mut App, ui: &mut Ui, r: Rect, now: f64) {
    let Some(track) = app.current().cloned() else { return };
    let mut child = ui.new_child(egui::UiBuilder::new().scope_id(egui::Id::unique("phone-player")).max_rect(r));
    let ui = &mut child;
    let button = |ui: &mut Ui, id: &str, c: Pos2, size: f32, name: &str| -> (bool, f32) {
        let resp = named(ui.interact(Rect::from_center_size(c, Vec2::splat(size)), ui.scope_id().with(id), Sense::click()), name);
        (resp.clicked(), if resp.is_pointer_button_down_on() { 0.55 } else { 1.0 })
    };

    // The song, and its heart at the end of the row.
    let heart = pos2(r.right() - TARGET / 2.0 + 10.0, r.top() + 28.0);
    let room = heart.x - TARGET / 2.0 - 4.0 - r.left();
    widgets::text_at(ui, pos2(r.left(), r.top() + 6.0), &track.title, theme::bold(21.0), theme::text(), room);
    widgets::linked_text(ui, pos2(r.left(), r.top() + 34.0), &track.artist_line(), &track.artists, theme::regular(15.0), theme::text_dim(), room, &mut app.actions);
    let liked = app.heard_liked();
    let (clicked, alpha) = button(ui, "like", heart, TARGET, if liked { crate::tr!("ui-unlike") } else { crate::tr!("ui-like-song") });
    let ink = theme::with_alpha(if liked { app.accent_color() } else { theme::text() }, alpha);
    widgets::heart(ui, heart, 22.0, if liked { 1.0 } else { 0.0 }, ink, ink);
    if clicked && let Some(action) = app.heard_like_action(!liked) {
        app.actions.push(action);
    }

    // The seek line, a finger's height of it, and the times under its ends.
    let times = super::nowplaying::song_times(app, &track);
    let seek = Rect::from_min_size(pos2(r.left(), r.top() + 62.0), vec2(r.width(), 36.0));
    super::nowplaying::seek_line(app, ui, seek, ui.scope_id().with("seek"), times, Color32::WHITE);
    let font = theme::regular(12.5);
    let y = seek.bottom() + 2.0;
    widgets::time_at(ui, pos2(r.left(), y), Align2::LEFT_CENTER, &super::fmt_time(times.0 as u32), font.clone(), theme::text_dim());
    if times.1 > 0.0 {
        widgets::time_at(ui, pos2(r.right(), y), Align2::RIGHT_CENTER, &super::fmt_end(times.0, times.1, app.time_left), font, theme::text_dim());
    }

    // Shuffle, previous, play, next, repeat, evenly across.
    let y = r.top() + 156.0;
    let at = |i: f32| pos2(egui::lerp(r.left() + 14.0..=r.right() - 14.0, i / 4.0), y);
    let accent = app.accent_color();
    let lit = |on: bool| if on { accent } else { theme::text() };
    let shuffled = app.queue.shuffled();
    let (clicked, a) = button(ui, "shuffle", at(0.0), TARGET, crate::tr!("ui-shuffle"));
    icon_at(ui, at(0.0), icon::SHUFFLE, 21.0, theme::with_alpha(lit(shuffled), a));
    if clicked {
        app.toggle_shuffle();
    }
    let (clicked, a) = button(ui, "previous", at(1.0), 56.0, crate::tr!("ui-previous"));
    icon_at(ui, at(1.0), icon::SKIP_BACK, 28.0, theme::with_alpha(theme::text(), a));
    if clicked {
        app.prev();
    }
    let playing = app.playing();
    let (clicked, a) = button(ui, "play", at(2.0), 72.0, if playing { crate::tr!("ui-pause") } else { crate::tr!("ui-play") });
    ui.painter().circle_filled(at(2.0), if a < 1.0 { 32.0 } else { 34.0 }, Color32::WHITE);
    let dark = Color32::from_gray(15);
    if app.buffering {
        // Going round until it plays.
        let turn = now as f32 * 6.0;
        let arc = (0..20).map(|i| at(2.0) + Vec2::angled(turn + i as f32 * 0.22) * 13.0).collect();
        ui.painter().add(egui::Shape::line(arc, Stroke::new(3.0, dark)));
        ui.ctx().request_repaint_after(std::time::Duration::from_millis(33));
    } else if playing {
        widgets::pause_bars(ui, at(2.0), 11.0, dark);
    } else {
        widgets::play_triangle(ui, at(2.0), 12.0, dark);
    }
    if clicked {
        app.toggle();
    }
    let (clicked, a) = button(ui, "next", at(3.0), 56.0, crate::tr!("ui-next"));
    icon_at(ui, at(3.0), icon::SKIP_FORWARD, 28.0, theme::with_alpha(theme::text(), a));
    if clicked {
        app.next();
    }
    let (clicked, a) = button(ui, "repeat", at(4.0), TARGET, crate::tr!("ui-repeat"));
    let glyph = if app.queue.repeat == Repeat::One { icon::REPEAT_1 } else { icon::REPEAT };
    icon_at(ui, at(4.0), glyph, 21.0, theme::with_alpha(lit(app.queue.repeat != Repeat::Off), a));
    if clicked {
        app.queue.repeat = app.queue.repeat.next();
    }

    // What shows in the cover's place, again to put the cover back.
    let mut tabs = vec![(NpTab::UpNext, crate::tr!("ui-up-next")), (NpTab::Lyrics, crate::tr!("settings-lyrics")), (NpTab::Related, crate::tr!("player-related"))];
    if app.show_comments {
        tabs.push((NpTab::Comments, crate::tr!("player-comments")));
    }
    let w = r.width() / tabs.len() as f32;
    for (i, (tab, label)) in tabs.into_iter().enumerate() {
        let cell = Rect::from_min_size(pos2(r.left() + w * i as f32, r.bottom() - TARGET - 4.0), vec2(w, TARGET));
        let off = tab == NpTab::Lyrics && app.no_lyrics();
        let on = app.np_tab == tab && !off;
        let resp = named(ui.interact(cell, ui.scope_id().with(("panel", i)), if off { Sense::hover() } else { Sense::click() }), label);
        if on {
            ui.painter().rect_filled(cell.shrink2(vec2(3.0, 6.0)), 18.0, theme::glass(0.14));
        }
        let color = if on { theme::text() } else { theme::with_alpha(theme::text_dim(), if off { 0.4 } else { 1.0 }) };
        let text = widgets::galley_based(ui, label, theme::semibold(14.0), Color32::PLACEHOLDER, w - 8.0, widgets::ui_base());
        ui.painter().galley(cell.center() - text.size() / 2.0, text, color);
        if resp.clicked() {
            app.np_tab = if on { NpTab::Art } else { tab };
        }
    }
}

fn tab_bar(app: &mut App, ui: &mut Ui, r: Rect) {
    ui.painter().hline(r.x_range(), r.top(), Stroke::new(1.0, theme::glass(0.08)));
    let page = app.page.clone();
    let settings = app.settings_open;
    let tabs = [
        (icon::HOUSE, crate::tr!("settings-home"), Page::Home, page == Page::Home && !settings),
        (icon::COMPASS, crate::tr!("nav-explore"), Page::Explore, matches!(page, Page::Explore | Page::NewReleases | Page::Mood(_)) && !settings),
        (icon::LIBRARY, crate::tr!("nav-library"), Page::Library(LibTab::Playlists), matches!(page, Page::Library(_)) && !settings),
        (icon::SETTINGS, crate::tr!("settings-title"), Page::Settings, settings),
    ];
    let w = r.width() / tabs.len() as f32;
    let accent = app.accent_color();
    for (i, (glyph, label, target, selected)) in tabs.into_iter().enumerate() {
        let cell = Rect::from_min_size(pos2(r.left() + w * i as f32, r.top()), vec2(w, r.height()));
        let resp = named(ui.interact(cell, ui.scope_id().with(("tab", i)), Sense::click()), label);
        let color = if selected { accent } else { theme::text_dim() };
        let color = theme::with_alpha(color, if resp.is_pointer_button_down_on() { 0.6 } else { 1.0 });
        let icon_c = pos2(cell.center().x, cell.top() + 22.0);
        if selected {
            ui.painter().rect_filled(Rect::from_center_size(icon_c, vec2(56.0, 30.0)), 15.0, theme::with_alpha(accent, 0.18));
        }
        icon_at(ui, icon_c, glyph, 20.0, color);
        let font = if selected { theme::semibold(11.5) } else { theme::regular(11.5) };
        let text = widgets::galley_based(ui, label, font, Color32::PLACEHOLDER, cell.width() - 4.0, widgets::ui_base());
        ui.painter().galley(pos2(cell.center().x - text.size().x / 2.0, cell.top() + 40.0), text, color);
        if resp.clicked() {
            app.actions.push(Action::Go(target));
        }
    }
}
