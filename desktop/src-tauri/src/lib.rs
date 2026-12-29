#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::net::TcpStream;
use std::path::PathBuf;
use std::process::{Child, Command, Stdio};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use std::time::Duration;
use std::io::Write;

use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Manager, WindowEvent};
use tauri_plugin_autostart::MacosLauncher;

/// Passed by the autostart entry: start in the tray, without opening the window.
const HIDDEN_ARG: &str = "--hidden";

// ── App state ────────────────────────────────────────────────────────────────

#[derive(Default)]
struct AppState {
    allow_exit: AtomicBool,
    java_process: Mutex<Option<Child>>,
}

// ── Helpers ──────────────────────────────────────────────────────────────────

/// Returns the path to uptimesentry.jar — sibling of the Tauri binary in production,
/// or relative to the workspace root in development.
fn find_jar() -> Option<PathBuf> {
    // 1. Same directory as the executable (production / installed)
    if let Ok(exe) = std::env::current_exe() {
        let candidate = exe.parent()?.join("uptimesentry.jar");
        if candidate.exists() {
            return Some(candidate);
        }
    }

    // 2. Development: `cargo run` executes in desktop/src-tauri, so the repo's target/ is two levels up.
    //    The second path keeps the previous layout (repo checked out one level deeper) working.
    for dev_candidate in [
        PathBuf::from("../../target/uptimesentry.jar"),
        PathBuf::from("../../Uptime-Sentry/target/uptimesentry.jar"),
    ] {
        if dev_candidate.exists() {
            return Some(dev_candidate);
        }
    }

    None
}

fn find_java_exe() -> PathBuf {
    // 1. Check bundled JRE in same directory as executable (production / installed)
    if let Ok(exe) = std::env::current_exe() {
        if let Some(parent) = exe.parent() {
            let candidate = parent.join("jre").join("bin").join("java.exe");
            if candidate.exists() {
                return candidate;
            }
        }
    }

    if let Ok(val) = std::env::var("JAVA_HOME") {
        let p = PathBuf::from(val).join("bin").join("java.exe");
        if p.exists() {
            return p;
        }
    }
    let fallback = PathBuf::from("C:\\Program Files\\Eclipse Adoptium\\jdk-21.0.12.8-hotspot\\bin\\java.exe");
    if fallback.exists() {
        return fallback;
    }
    PathBuf::from("java")
}

/// Launch the Java API server as a background subprocess.
fn launch_java(state: &AppState) {
    // A backend is already serving (e.g. started by dev.ps1 with its own data folder): use it
    // instead of starting a second one that would fail to bind the port.
    if TcpStream::connect(("127.0.0.1", 8765_u16)).is_ok() {
        println!("[UptimeSentry] A backend is already running on port 8765; using it.");
        return;
    }

    let jar = match find_jar() {
        Some(p) => p,
        None => {
            eprintln!("[UptimeSentry] uptimesentry.jar not found — backend not started.");
            return;
        }
    };

    // An installed copy keeps its data next to the program. Autostart launches with another working
    // folder (System32 on Windows), so set it instead of relying on the shortcut that started us.
    let install_dir = std::env::current_exe()
        .ok()
        .and_then(|exe| exe.parent().map(PathBuf::from))
        .filter(|dir| jar.parent() == Some(dir.as_path()));

    let java_bin = find_java_exe();
    println!("[UptimeSentry] Launching Java backend: {:?} with {:?}", jar, java_bin);

    let mut cmd = Command::new(java_bin);
    cmd.arg("-jar")
        .arg(&jar)
        .arg("--api");
    // The Vite dev server is a web page to the API; only a development build lets it in.
    if cfg!(debug_assertions) {
        cmd.arg("--dev");
    }
    if let Some(dir) = install_dir {
        cmd.current_dir(dir);
    }
    cmd.stdout(Stdio::inherit())
        .stderr(Stdio::inherit());
    // java.exe is a console program: without this flag Windows opens a console window for it
    // next to the app. The backend logs to sentry.log, so nothing is lost.
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    let child = cmd.spawn();

    match child {
        Ok(c) => {
            *state.java_process.lock().unwrap() = Some(c);
            // Wait until the API port is open (up to 10 s)
            wait_for_port(8765, 100);
            println!("[UptimeSentry] Java backend ready on port 8765.");
        }
        Err(e) => eprintln!("[UptimeSentry] Failed to start Java backend: {e}"),
    }
}

/// Poll localhost:PORT until it accepts connections or timeout is reached.
fn wait_for_port(port: u16, max_attempts: u32) {
    for _ in 0..max_attempts {
        if TcpStream::connect(("127.0.0.1", port)).is_ok() {
            return;
        }
        std::thread::sleep(Duration::from_millis(100));
    }
}

/// Request graceful shutdown via the REST endpoint.
fn request_backend_shutdown() {
    const SHUTDOWN_REQUEST: &str =
        "POST /api/runtime/shutdown HTTP/1.1\r\nHost: 127.0.0.1:8765\r\nContent-Length: 0\r\nConnection: close\r\n\r\n";
    if let Ok(mut stream) = TcpStream::connect(("127.0.0.1", 8765_u16)) {
        let _ = stream.set_write_timeout(Some(Duration::from_millis(500)));
        let _ = stream.write_all(SHUTDOWN_REQUEST.as_bytes());
    }
}

/// Kill the Java subprocess directly if still running.
fn kill_java(state: &AppState) {
    if let Ok(mut guard) = state.java_process.lock() {
        if let Some(mut child) = guard.take() {
            let _ = child.kill();
        }
    }
}

fn cleanup(state: &AppState) {
    request_backend_shutdown();
    std::thread::sleep(Duration::from_millis(400));
    kill_java(state);
}

// ── Window and tray ───────────────────────────────────────────────────────────

fn show_main(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

fn quit(app: &AppHandle) {
    let state = app.state::<AppState>();
    cleanup(&state);
    state.allow_exit.store(true, Ordering::SeqCst);
    app.exit(0);
}

/// Closing the window only hides it, so the tray is the way back in and the way out.
fn build_tray(app: &AppHandle) -> tauri::Result<()> {
    let open = MenuItem::with_id(app, "open", "Open Uptime Sentry", true, None::<&str>)?;
    let exit = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&open, &exit])?;

    let mut tray = TrayIconBuilder::with_id("main")
        .tooltip("Uptime Sentry")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id.as_ref() {
            "open" => show_main(app),
            "quit" => quit(app),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = event {
                show_main(tray.app_handle());
            }
        });
    if let Some(icon) = app.default_window_icon() {
        tray = tray.icon(icon.clone());
    }
    tray.build(app)?;
    Ok(())
}

// ── Tauri commands ────────────────────────────────────────────────────────────

#[tauri::command]
fn quit_application(app: AppHandle) {
    quit(&app);
}

// ── Entry point ───────────────────────────────────────────────────────────────

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        // Registered first: a second launch shows the running window instead of starting another tray icon.
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| show_main(app)))
        .plugin(tauri_plugin_autostart::init(MacosLauncher::LaunchAgent, Some(vec![HIDDEN_ARG])))
        .plugin(tauri_plugin_shell::init())
        .manage(AppState::default())
        .invoke_handler(tauri::generate_handler![quit_application])
        .setup(|app| {
            build_tray(app.handle())?;
            if !std::env::args().any(|a| a == HIDDEN_ARG) {
                show_main(app.handle());
            }
            let state = app.state::<AppState>();
            launch_java(&state);
            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                let state = window.state::<AppState>();
                if !state.allow_exit.load(Ordering::SeqCst) {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
        })
        .run(tauri::generate_context!())
        .expect("error while running Uptime Sentry");
}
