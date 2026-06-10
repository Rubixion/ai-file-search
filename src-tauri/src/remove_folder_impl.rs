#[tauri::command]
pub async fn remove_folder(
    path: String,
    state: tauri::State<'_, super::AppState>,
) -> Result<(), String> {
    let pool = &state.db;
    
    // 1. Delete from folders table
    sqlx::query("DELETE FROM folders WHERE path = ?")
        .bind(&path)
        .execute(pool)
        .await
        .map_err(|e| e.to_string())?;

    // 2. Identify files to remove (path starts with folder path)
    let path_pattern = format!("{}%", path);
    
    // We get the IDs first to clean up chunks (if cascade not enabled)
    let file_ids: Vec<i64> = sqlx::query_scalar("SELECT id FROM files WHERE path LIKE ?")
        .bind(&path_pattern)
        .fetch_all(pool)
        .await
        .unwrap_or_default();

    if !file_ids.is_empty() {
        // Construct a query string for IN clause is tricky with bind, 
        // so we'll just loop or do a specific subquery delete if possible.
        // Doing subquery delete is safer and cleaner.

        // Delete chunks
        sqlx::query("DELETE FROM file_chunks WHERE file_id IN (SELECT id FROM files WHERE path LIKE ?)")
            .bind(&path_pattern)
            .execute(pool)
            .await
            .map_err(|e| e.to_string())?;

        // Delete files
        sqlx::query("DELETE FROM files WHERE path LIKE ?")
            .bind(&path_pattern)
            .execute(pool)
            .await
            .map_err(|e| e.to_string())?;
    }

    Ok(())
}