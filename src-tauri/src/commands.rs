use crate::gemini;

#[derive(serde::Serialize, serde::Deserialize, Clone)]
pub struct SearchResult {
    id: i64,
    path: String,
    filename: String,
    score: f32,
    snippet: String,
    modified_at: i64,
}

#[derive(serde::Serialize)]
pub struct Stats {
    indexed_files: i64,
    total_chunks: i64,
    status: String,
}

#[tauri::command]
pub async fn get_files_in_folder(
    folder_path: String,
    state: tauri::State<'_, super::AppState>,
) -> Result<Vec<SearchResult>, String> {
    // Return all files in this specific folder (non-recursive for browser view?)
    // Or recursive? User asked for "show the whole folder i am currently in".
    // Usually a file browser is non-recursive (immediate children), but search is recursive.
    // Let's do recursive for now as user asked to "find every file".
    
    let sql = format!(
        "SELECT id, path, filename, modified_at 
         FROM files 
         WHERE path LIKE '{}%' ORDER BY modified_at DESC LIMIT 500", 
         folder_path.replace("'", "''")
    );

    let rows = sqlx::query_as::<_, (i64, String, String, i64)>(&sql)
        .fetch_all(&state.db)
        .await
        .map_err(|e| e.to_string())?;

    let mut results = Vec::new();
    for (id, path, filename, modified_at) in rows {
        // Quick existence check to prune ghost files
        if std::path::Path::new(&path).exists() {
            results.push(SearchResult {
                id,
                path,
                filename,
                score: 100.0, // No score for browsing
                snippet: "".to_string(), // No snippet
                modified_at,
            });
        } else {
             // Lazy delete?
             // let _ = sqlx::query("DELETE FROM files WHERE id = ?").bind(id).execute(&state.db).await;
        }
    }
    Ok(results)
}

#[tauri::command]
pub async fn clear_database(state: tauri::State<'_, super::AppState>) -> Result<(), String> {
    sqlx::query("DELETE FROM file_chunks")
        .execute(&state.db)
        .await
        .map_err(|e| e.to_string())?;

    sqlx::query("DELETE FROM files")
        .execute(&state.db)
        .await
        .map_err(|e| e.to_string())?;

    // Also vacuum to reclaim space? Maybe later.
    Ok(())
}

#[tauri::command]
pub async fn set_api_key(
    key: String,
    state: tauri::State<'_, super::AppState>,
) -> Result<(), String> {
    sqlx::query("INSERT OR REPLACE INTO config (key, value) VALUES ('gemini_api_key', ?)")
        .bind(key)
        .execute(&state.db)
        .await
        .map_err(|e| e.to_string())?;
    Ok(())
}

fn cosine_similarity(a: &[f32], b: &[f32]) -> f32 {
    let dot_product: f32 = a.iter().zip(b).map(|(x, y)| x * y).sum();
    let norm_a: f32 = a.iter().map(|x| x * x).sum::<f32>().sqrt();
    let norm_b: f32 = b.iter().map(|x| x * x).sum::<f32>().sqrt();
    if norm_a == 0.0 || norm_b == 0.0 {
        0.0
    } else {
        dot_product / (norm_a * norm_b)
    }
}

#[tauri::command]
pub async fn generate_file_description(
    path: String,
    state: tauri::State<'_, super::AppState>,
) -> Result<String, String> {
    // 1. Get API Key from DB
    let row: Option<(String,)> = sqlx::query_as("SELECT value FROM config WHERE key = 'gemini_api_key'")
        .fetch_optional(&state.db)
        .await
        .map_err(|e| e.to_string())?;

    let api_key = row.map(|r| r.0).ok_or("Gemini API key not found. Please set it in Settings.")?;

    // 2. Prepare content
    let path_obj = std::path::Path::new(&path);
    if !path_obj.exists() {
        return Err("File not found".to_string());
    }

    let ext = path_obj.extension().and_then(|s| s.to_str()).unwrap_or("").to_lowercase();
    let mime_type = mime_guess::from_path(&path).first_or_octet_stream().to_string();

    // Decide content type
    let content = if ["jpg", "jpeg", "png", "webp", "gif"].contains(&ext.as_str()) {
        let data = std::fs::read(&path).map_err(|e| e.to_string())?;
        gemini::ContentType::Image(data, mime_type)
    } else if ext == "pdf" {
        // Evaluate size, if small enough send raw PDF for better understanding
        let metadata = std::fs::metadata(&path).map_err(|e| e.to_string())?;
        if metadata.len() < 5 * 1024 * 1024 { // 5MB limit for inline blob
             let data = std::fs::read(&path).map_err(|e| e.to_string())?;
             gemini::ContentType::Pdf(data)
        } else {
             let text = crate::text_utils::extract_text_from_file(&path_obj, &ext).map_err(|e| e.to_string())?;
             gemini::ContentType::Text(text.chars().take(30000).collect())
        }
    } else {
        // Text-based fallback
        let text = crate::text_utils::extract_text_from_file(&path_obj, &ext).map_err(|e| e.to_string())?;
        // Truncate to avoid excessive token usage if huge
        gemini::ContentType::Text(text.chars().take(30000).collect())
    };

    // 3. Call Gemini
    gemini::generate_description(&api_key, content).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn open_file_path(path: String) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("cmd")
            .args(["/C", "start", "", &path])
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .arg(&path)
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    #[cfg(target_os = "linux")]
    {
        std::process::Command::new("xdg-open")
            .arg(&path)
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
pub async fn reveal_in_explorer(path: String) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("explorer")
            .args(["/select,", &path])
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .args(["-R", &path])
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    #[cfg(target_os = "linux")]
    {
        let path = std::path::Path::new(&path);
        let parent = path.parent().unwrap_or(path);
        std::process::Command::new("xdg-open")
            .arg(parent)
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
pub async fn search_files(
    query: String,
    folder_path: Option<String>,
    ai_enabled: bool,
    state: tauri::State<'_, super::AppState>,
) -> Result<Vec<SearchResult>, String> {
    // 0. Auto-prune ghost files (Basic check on result set would be too slow, 
    // so we trust the index BUT we should probably run a background cleanup or check existence on match)
    // For now, let's just proceed.

    // Check for API Key
    // Only use AI if query is not empty
    let api_key: Option<String> = if ai_enabled && !query.trim().is_empty() {
        sqlx::query_scalar("SELECT value FROM config WHERE key = 'gemini_api_key'")
            .fetch_optional(&state.db)
            .await
            .unwrap_or(None)
    } else {
        None
    };

    if let Some(key) = api_key {
        println!("Performing Semantic Search for: {}", query);
        // 1. Get embedding for query (is_query = true)
        let query_embedding = match gemini::get_embedding(&key, gemini::ContentType::Text(query.clone()), true).await {
            Ok(emb) => emb,
            Err(e) => {
                println!("Embedding failed: {}", e);
                return perform_keyword_search(&query, folder_path, &state.db).await;
            }
        };

        // 2. Fetch all chunks with embeddings
        // Optimization: In real app, use vector DB. Here we scan.
        // Filter by folder path first to reduce scan size if provided
        let sql = if let Some(ref f) = folder_path {
             // For recursive search, ensure we use LIKE 'folder%'
             // The frontend might pass "C:/Users/name/folder"
             // We want "C:/Users/name/folder%"
             format!(
                "SELECT c.file_id, c.content, c.embedding, f.path, f.filename, f.modified_at 
                 FROM file_chunks c 
                 JOIN files f ON c.file_id = f.id 
                 WHERE c.embedding IS NOT NULL AND f.path LIKE '{}%'", 
                 f.replace("'", "''") // Poor man's escape, better to use bind but LIKE is tricky with bind in some drivers
             )
        } else {
            "SELECT c.file_id, c.content, c.embedding, f.path, f.filename, f.modified_at 
             FROM file_chunks c 
             JOIN files f ON c.file_id = f.id 
             WHERE c.embedding IS NOT NULL".to_string()
        };

        let rows = sqlx::query_as::<_, (i64, String, String, String, String, i64)>(&sql)
            .fetch_all(&state.db)
            .await
            .map_err(|e| e.to_string())?;
            
        use std::collections::HashMap;
        let mut best_results: HashMap<i64, (f32, SearchResult)> = HashMap::new();

        // Prepare query keywords for boosting
        let query_lower = query.to_lowercase();
        let query_terms: Vec<&str> = query_lower.split_whitespace().collect();

        for (file_id, content, embedding_json, path, filename, modified_at) in rows {
            if let Ok(embedding) = serde_json::from_str::<Vec<f32>>(&embedding_json) {
                let raw_score = cosine_similarity(&query_embedding, &embedding);
                let mut score = raw_score;

                // Determine file category
                let ext = std::path::Path::new(&filename)
                    .extension()
                    .and_then(|e| e.to_str())
                    .unwrap_or("")
                    .to_lowercase();
                
                // Content types that use multimodal embeddings (Image, Video, Audio)
                // These often have lower raw similarity scores than pure Text-to-Text.
                let is_media = ["png", "jpg", "jpeg", "webp", "heic", "bmp", "mp4", "mov", "avi", "mkv", "webm", "mp3", "wav", "m4a", "flac", "ogg"].contains(&ext.as_str());

                // SCORING ADJUSTMENT
                if raw_score > 0.0 {
                    if is_media {
                        // Media Curve:
                        // Separating "Okay" (0.35+) from "Noise" (<0.30).
                        if raw_score > 0.32 {
                            // Boost valid media signals to 80-100% range
                            // 0.35 -> 0.8 + 0.03 = 0.83
                            // 0.50 -> 0.8 + 0.18 = 0.98
                            score = 0.8 + (raw_score - 0.32);
                        } else {
                            // Keep noise low
                            // 0.28 -> 0.28
                            score = raw_score; 
                        }
                    } else {
                        // Text Curve:
                        // Aggressively suppress text to filter out "general document noise" (often 0.6-0.7).
                        // 0.63 (Chem/Cat noise) -> 0.63^3 = 0.25 (25%)
                        // 0.80 (Strong match) -> 0.8^3 = 0.51 (51%)
                        // 0.90 (Exact) -> 0.73 (73%)
                        score = raw_score.powf(3.0);
                    }
                }

                // Filename Bonus
                // "Cat" (3 chars) in "Application" -> Weak Bonus
                // "Math" (4 chars) in "Math Test" -> Strong/Max Bonus
                let filename_lower = filename.to_lowercase();
                if filename_lower.contains(&query_lower) {
                    if query_lower.len() > 3 {
                        score = 1.0; // Force max for explicit keywords > 3 chars
                    } else {
                        // Weak bonus for short substrings to avoid noise
                        score += 0.4;
                    }
                } else if !query_terms.is_empty() {
                    let mut matched_terms = 0;
                    for term in &query_terms {
                         if term.len() > 3 && filename_lower.contains(term) {
                             matched_terms += 1;
                         }
                    }
                    if matched_terms > 0 {
                        score += 0.2 * matched_terms as f32;
                    }
                }
                
                score = score.clamp(0.0, 1.0);

                // Lower threshold to show more results (was 0.15)
                if score > 0.01 { 
                    let result_entry = (score, SearchResult {
                        id: file_id,
                        path,
                        filename,
                        score: score * 100.0, // Convert to percentage
                        snippet: content.chars().take(200).collect(),
                        modified_at
                    });

                    // Keep only the highest scoring chunk for each file
                    best_results.entry(file_id)
                        .and_modify(|e| {
                            if score > e.0 {
                                *e = result_entry.clone();
                            }
                        })
                        .or_insert(result_entry);
                }
            }
        }

        let mut scored_results: Vec<(f32, SearchResult)> = best_results.into_values().collect();

        // Sort by score descending
        scored_results.sort_by(|a, b| b.0.partial_cmp(&a.0).unwrap_or(std::cmp::Ordering::Equal));
        
        // Return top 200
        return Ok(scored_results.into_iter().take(200).map(|(_, r)| r).collect());
    }

    // Fallback
    perform_keyword_search(&query, folder_path, &state.db).await
}

async fn perform_keyword_search(
    query: &str,
    folder_path: Option<String>,
    pool: &sqlx::Pool<sqlx::Sqlite>
) -> Result<Vec<SearchResult>, String> {
    
    // If query is empty, just list files (limit 500) sorted by date
    if query.trim().is_empty() {
        let base_sql = "SELECT id, path, filename, '' as content, status, modified_at FROM files";
        let sql = if let Some(ref f) = folder_path {
             format!("{} WHERE path LIKE ? ORDER BY modified_at DESC LIMIT 500", base_sql)
        } else {
             format!("{} ORDER BY modified_at DESC LIMIT 500", base_sql)
        };
        
        let mut builder = sqlx::query_as::<_, (i64, String, String, String, String, i64)>(&sql);
        if let Some(ref path) = folder_path {
            let p_like = format!("{}%", path);
            builder = builder.bind(p_like);
        }
        
        let rows = builder.fetch_all(pool).await.map_err(|e| e.to_string())?;
        
        return Ok(rows.into_iter().map(|(id, path, filename, content, _, modified_at)| {
             SearchResult {
                 id, path, filename, score: 0.0, snippet: content, modified_at
             }
        }).collect());
    }

    let like_query = format!("%{}%", query);
    
    let query_sql = r#"
        SELECT DISTINCT f.id, f.path, f.filename, 
               coalesce(c.content, '') as content, 
               f.status, f.modified_at
        FROM files f
        LEFT JOIN file_chunks c ON f.id = c.file_id
        WHERE f.filename LIKE ?
    "#;

    // Increased LIMIT to 500 to show "all files"
    let final_sql = if let Some(ref _path) = folder_path {
        format!("{} AND f.path LIKE ? LIMIT 500", query_sql)
    } else {
        format!("{} LIMIT 500", query_sql)
    };

    let mut query_builder = sqlx::query_as::<_, (i64, String, String, String, String, i64)>(&final_sql)
        .bind(&like_query);

    if let Some(ref path) = folder_path {
         let path_pattern = format!("{}%", path);
         query_builder = query_builder.bind(path_pattern);
    };

    let rows = query_builder
    .fetch_all(pool)
    .await
    .map_err(|e| e.to_string())?;

    let mut results = Vec::new();
    for row in rows {
        let (id, path, filename, content, _, modified_at) = row;
        
        // Simple scoring based on match
        let score = if filename.to_lowercase().contains(&query.to_lowercase()) {
            1.0
        } else {
            0.5
        };

        // Create a snippet safely
        // Fix: Don't slice by bytes on UTF-8 strings.
        let snippet = if !content.is_empty() {
             // Just take first 100 chars, keyword search doesn't get context highlighting yet to keep it safe
             content.chars().take(100).collect::<String>()
        } else {
             "".to_string()
        };

        results.push(SearchResult {
            id,
            path,
            filename,
            score,
            snippet,
            modified_at
        });
    }

    Ok(results)
}

#[tauri::command]
pub async fn add_folder_to_index(
    path: String,
    app: tauri::AppHandle,
    state: tauri::State<'_, super::AppState>,
) -> Result<String, String> {
    // Save folder to watched list
    let now = chrono::Utc::now().timestamp();
    sqlx::query("INSERT OR IGNORE INTO folders (path, created_at) VALUES (?, ?)")
        .bind(&path)
        .bind(now)
        .execute(&state.db)
        .await
        .map_err(|e| e.to_string())?;

    // Spawn scanning in background
    let db_clone = state.db.clone();
    let app_handle = app.clone();
    let path_clone = path.clone();
    
    // By default, adding a folder does NOT embed (wastes API). User must click Embed.
    // Fixed: Ensure the function signature matches.
    tauri::async_runtime::spawn(async move {
        crate::scanner::scan_folder(db_clone, path_clone, app_handle, false).await;
    });

    Ok("Scanning started".into())
}

#[tauri::command]
pub async fn refresh_folder(
    path: String,
    app: tauri::AppHandle,
    state: tauri::State<'_, super::AppState>,
) -> Result<String, String> {
    // Re-trigger scan for files (no embedding, just check for new/deleted files)
    let db_clone = state.db.clone();
    let app_handle = app.clone();
    let path_clone = path.clone();
    
    tauri::async_runtime::spawn(async move {
        // First arg is db, second is path, third is app, fourth is enable_embedding
        crate::scanner::scan_folder(db_clone, path_clone, app_handle, false).await;
    });

    Ok("Rescan started".into())
}

#[tauri::command]
pub async fn embed_folder(
    path: String,
    app: tauri::AppHandle,
    state: tauri::State<'_, super::AppState>,
) -> Result<String, String> {
    // Explicitly enable embedding
    let db_clone = state.db.clone();
    let app_handle = app.clone();
    let path_clone = path.clone();
    
    tauri::async_runtime::spawn(async move {
        crate::scanner::scan_folder(db_clone, path_clone, app_handle, true).await;
    });

    Ok("Embedding started".into())
}

#[tauri::command]
pub async fn get_stats(
    state: tauri::State<'_, super::AppState>,
) -> Result<Stats, String> {
    let files_count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM files")
        .fetch_one(&state.db)
        .await
        .unwrap_or(0);

    let chunks_count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM file_chunks")
        .fetch_one(&state.db)
        .await
        .unwrap_or(0);
        
    Ok(Stats {
        indexed_files: files_count,
        total_chunks: chunks_count,
        status: "idle".into() // Dynamic status would need atomic state
    })
}

#[derive(serde::Serialize)]
pub struct FolderInfo {
    path: String,
    files_count: i64,
    embedded_count: i64,
}

#[tauri::command]
pub async fn get_folders_legacy(
    state: tauri::State<'_, super::AppState>,
) -> Result<Vec<String>, String> {
    let folders: Vec<String> = sqlx::query_scalar("SELECT path FROM folders")
        .fetch_all(&state.db)
        .await
        .map_err(|e| e.to_string())?;
    Ok(folders)
}

#[tauri::command]
pub async fn get_folders(
    state: tauri::State<'_, super::AppState>,
) -> Result<Vec<FolderInfo>, String> {
    // 1. Get folders
    let folders: Vec<String> = sqlx::query_scalar("SELECT path FROM folders")
        .fetch_all(&state.db)
        .await
        .map_err(|e| e.to_string())?;

    let mut result = Vec::new();

    // 2. Aggregate stats for each folder
    // This is N+1 but folders are usually few.
    for path in folders {
        let pattern = format!("{}%", path);
        
        let total: i64 = sqlx::query_scalar(
            "SELECT COUNT(id) FROM files WHERE path LIKE ?"
        )
        .bind(&pattern)
        .fetch_one(&state.db)
        .await
        .unwrap_or(0);

        // Files that have AT LEAST ONE embedded chunk
        let embedded: i64 = sqlx::query_scalar(
            "SELECT COUNT(DISTINCT f.id) 
             FROM files f
             JOIN file_chunks c ON f.id = c.file_id
             WHERE f.path LIKE ? AND c.embedding IS NOT NULL"
        )
        .bind(&pattern)
        .fetch_one(&state.db)
        .await
        .unwrap_or(0);

        result.push(FolderInfo {
            path,
            files_count: total,
            embedded_count: embedded
        });
    }

    Ok(result)
}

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
