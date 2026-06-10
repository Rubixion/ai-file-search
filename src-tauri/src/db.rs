use sqlx::{sqlite::SqlitePoolOptions, Pool, Sqlite};
use std::fs;

pub struct AppState {
    pub db: Pool<Sqlite>,
}

pub async fn init_db(app_handle: &tauri::AppHandle) -> Result<Pool<Sqlite>, String> {
    let app_dir = app_handle.path_resolver().app_data_dir().ok_or("Failed to get app data dir")?;
    fs::create_dir_all(&app_dir).map_err(|e| e.to_string())?;
    
    let db_path = app_dir.join("library.db");
    let db_url = format!("sqlite://{}?mode=rwc", db_path.to_string_lossy());

    let pool = SqlitePoolOptions::new()
        .max_connections(5)
        .connect(&db_url)
        .await
        .map_err(|e| e.to_string())?;

    sqlx::query(
        "CREATE TABLE IF NOT EXISTS files (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            path TEXT NOT NULL UNIQUE,
            filename TEXT NOT NULL,
            extension TEXT,
            size INTEGER,
            modified_at INTEGER,
            indexed_at INTEGER,
            hash TEXT,
            status TEXT DEFAULT 'pending'
        );",
    )
    .execute(&pool)
    .await
    .map_err(|e| e.to_string())?;

    sqlx::query(
        "CREATE TABLE IF NOT EXISTS file_chunks (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            file_id INTEGER NOT NULL,
            chunk_index INTEGER,
            content TEXT,
            embedding TEXT,
            FOREIGN KEY(file_id) REFERENCES files(id)
        );",
    )
    .execute(&pool)
    .await
    .map_err(|e| e.to_string())?;

    // Migration to add embedding column if it doesn't exist (for existing DBs)
    let _ = sqlx::query("ALTER TABLE file_chunks ADD COLUMN embedding TEXT;")
        .execute(&pool)
        .await;

    sqlx::query(
        "CREATE TABLE IF NOT EXISTS config (
            key TEXT PRIMARY KEY,
            value TEXT
        );",
    )
    .execute(&pool)
    .await
    .map_err(|e| e.to_string())?;

    sqlx::query(
        "CREATE TABLE IF NOT EXISTS folders (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            path TEXT NOT NULL UNIQUE,
            created_at INTEGER
        );",
    )
    .execute(&pool)
    .await
    .map_err(|e| e.to_string())?;

    Ok(pool)
}
