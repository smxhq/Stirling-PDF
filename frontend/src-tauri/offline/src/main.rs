use serde_json::Value;
use std::ffi::{c_int, c_void};
use std::io::Write;
use std::process::{Command, Stdio};
use tauri::{Manager, WebviewUrl, WebviewWindowBuilder};

#[repr(C)]
struct Comparison {
    arg: u32,
    op: u32,
    a: u64,
    b: u64,
}

#[link(name = "seccomp")]
extern "C" {
    fn seccomp_init(action: u32) -> *mut c_void;
    fn seccomp_syscall_resolve_name(name: *const std::ffi::c_char) -> c_int;
    fn seccomp_rule_add_array(ctx: *mut c_void, action: u32, nr: c_int, count: u32, cmp: *const Comparison) -> c_int;
    fn seccomp_load(ctx: *mut c_void) -> c_int;
    fn seccomp_release(ctx: *mut c_void);
}

fn isolate() {
    // Install before GTK creates any threads. Permit AF_UNIX for local display and IPC.
    unsafe {
        let ctx = seccomp_init(0x7fff0000);
        assert!(!ctx.is_null());
        let cmp = Comparison { arg: 0, op: 1, a: 1, b: 0 };
        for (name, count) in [(c"socket", 1), (c"io_uring_setup", 0)] {
            let syscall = seccomp_syscall_resolve_name(name.as_ptr());
            assert!(syscall >= 0);
            assert_eq!(seccomp_rule_add_array(ctx, 0x50001, syscall, count, &cmp), 0);
        }
        assert_eq!(seccomp_load(ctx), 0);
        seccomp_release(ctx);
    }
}

#[tauri::command]
async fn process_pdf(app: tauri::AppHandle, payload: Value) -> Result<Value, String> {
    let script = app.path().resource_dir().map_err(|e| e.to_string())?.join("offline/worker.py");
    tauri::async_runtime::spawn_blocking(move || {
        let mut child = Command::new("/usr/bin/python3")
            .arg("-I").arg(script)
            .stdin(Stdio::piped()).stdout(Stdio::piped())
            .spawn().map_err(|e| e.to_string())?;
        let write = child.stdin.take().unwrap().write_all(payload.to_string().as_bytes());
        let output = child.wait_with_output().map_err(|e| e.to_string())?;
        write.map_err(|e| e.to_string())?;
        if !output.status.success() {
            return Err("Local PDF worker failed".to_owned());
        }
        serde_json::from_slice(&output.stdout).map_err(|e| e.to_string())
    }).await.map_err(|e| e.to_string())?
}

fn main() {
    isolate();
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![process_pdf])
        .setup(|app| {
            WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
                .title("Stirling Offline")
                .inner_size(1280.0, 850.0)
                .on_navigation(|url| url.scheme() == "tauri" && url.host_str() == Some("localhost")
                    && url.port().is_none() && url.username().is_empty() && url.password().is_none())
                .on_new_window(|_, _| tauri::webview::NewWindowResponse::Deny)
                .build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("Unable to launch offline editor");
}
