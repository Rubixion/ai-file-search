#![cfg_attr(
    all(not(debug_assertions), target_os = "windows"),
    windows_subsystem = "windows"
)]

mod db;
mod commands;
mod scanner;
mod text_utils;
mod gemini;

use tauri::Manager;
pub use db::AppState;

// #[tokio::main]
fn main() {
    tauri::Builder::default()
        .setup(|app| {
            let handle = app.handle();
            tauri::async_runtime::block_on(async move {
                let db_pool = db::init_db(&handle).await.expect("failed to init db");
                handle.manage(AppState { db: db_pool });
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::search_files,
            commands::add_folder_to_index,
            commands::get_stats,
            commands::get_folders,
            commands::remove_folder,
            commands::set_api_key,
            commands::open_file_path,
            commands::reveal_in_explorer,
            commands::clear_database,
            commands::get_files_in_folder,
            commands::embed_folder,
            commands::refresh_folder,
            commands::generate_file_description
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
