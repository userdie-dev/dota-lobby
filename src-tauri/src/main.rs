use std::{fs, process::Command};
use serde::{Deserialize, Serialize};
#[derive(Deserialize, Serialize)]
struct Capture { words: serde_json::Value, width: u32, height: u32, image: String }
fn script(name: &str, args: &[String]) -> Result<String, String> {
    let source = match name { "capture" => include_str!("../scripts/capture.ps1"), "scroll" => include_str!("../scripts/scroll.ps1"), _ => return Err("Unknown action".into()) };
    let file = std::env::temp_dir().join(format!("dota_lobby_{}.ps1", name));
    fs::write(&file, format!("\u{feff}{}", source)).map_err(|e| e.to_string())?;
    let output = Command::new("powershell.exe").args(["-NoProfile", "-ExecutionPolicy", "Bypass", "-File"]).arg(file).args(args).output().map_err(|e| e.to_string())?;
    if !output.status.success() { return Err(String::from_utf8_lossy(&output.stderr).to_string()); }
    Ok(String::from_utf8_lossy(&output.stdout).trim().to_string())
}
#[tauri::command]
fn capture() -> Result<Capture, String> {
    let raw = script("capture", &[])?;
    serde_json::from_str(&raw).map_err(|e| format!("OCR: {}: {}", e, raw))
}
#[tauri::command]
fn scroll(x: i32, y: i32, amount: i32) -> Result<(), String> { script("scroll", &[x.to_string(), y.to_string(), amount.to_string()]).map(|_| ()) }
#[tauri::command]
fn save_review(image: String, name: String) -> Result<String, String> {
    let dir = std::env::current_dir().map_err(|e| e.to_string())?.join("review");
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let target = dir.join(format!("{}.png", name.chars().filter(|c| c.is_ascii_alphanumeric() || *c == '-').collect::<String>()));
    fs::copy(image, &target).map_err(|e| e.to_string())?;
    Ok(target.to_string_lossy().into_owned())
}
fn main() { tauri::Builder::default().plugin(tauri_plugin_fs::init()).plugin(tauri_plugin_dialog::init()).invoke_handler(tauri::generate_handler![capture, scroll, save_review]).run(tauri::generate_context!()).expect("application error"); }
