use sqlx::{Pool, Sqlite};
use walkdir::WalkDir;
use std::path::Path;
use chrono::Utc;
use tauri::Manager;
use crate::text_utils::{extract_text_from_file, chunk_text};
use crate::gemini;

#[derive(Clone, serde::Serialize)]
struct ProgressDetail {
    path: String,
    status: String,
    total: u64,
}

pub async fn scan_folder(pool: Pool<Sqlite>, path: String, app_handle: tauri::AppHandle, enable_embedding: bool) {
    let root_path = Path::new(&path);
    if !root_path.exists() {
        return;
    }

    // Get API Key for embeddings
    let api_key: Option<String> = sqlx::query_scalar("SELECT value FROM config WHERE key = 'gemini_api_key'")
        .fetch_optional(&pool)
        .await
        .unwrap_or(None);

    // Initial count for progress (approximate, since we filter later)
    let total_files = WalkDir::new(root_path).into_iter().count() as u64;
    let mut processed_files = 0;

    let walker = WalkDir::new(root_path).into_iter();

    for entry in walker.filter_map(|e| e.ok()) {
        processed_files += 1;
        let file_path = entry.path().to_string_lossy().to_string();
        if !entry.file_type().is_file() {
            continue;
        }

        let file_path = entry.path().to_string_lossy().to_string();
        
        // Use a simpler string/path for event emission to avoid long paths freezing UI
        let _ = app_handle.emit_all("indexing-progress", ProgressDetail {
            path: file_path.clone(),
            status: "scanning".into(),
            total: 0
        });

        // 1. Get Metadata
        let metadata = match entry.metadata() {
            Ok(m) => m,
            Err(_) => continue,
        };

        let size = metadata.len() as i64;
        let modified_at = metadata.modified().ok()
            .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
            .map(|d| d.as_secs() as i64)
            .unwrap_or(0);
            
        let extension = entry.path().extension()
            .and_then(|e| e.to_str())
            .unwrap_or("")
            .to_lowercase();

        let filename = entry.file_name().to_string_lossy().to_string();

        // 2. Check if modified
        let existing: Option<(i64, i64)> = sqlx::query_as(
            "SELECT id, modified_at FROM files WHERE path = ?"
        )
        .bind(&file_path)
        .fetch_optional(&pool)
        .await
        .unwrap_or(None);

        if let Some((fid, db_modified)) = existing {
             // Check if valid embeddings exist. If 0, re-index.
             let count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM file_chunks WHERE file_id = ? AND embedding IS NOT NULL")
                 .bind(fid)
                 .fetch_one(&pool)
                 .await
                 .unwrap_or(0);

             if db_modified == modified_at && count > 0 {
                 continue; // Skip if not modified AND has valid embeddings
             }
        }

        let _ = app_handle.emit_all("indexing-progress", ProgressDetail {
            path: file_path.clone(),
            status: "extracting".into(),
            total: (processed_files * 100) / (total_files.max(1)),
        });

        // 3. Process Content based on Type
        let now = Utc::now().timestamp();
        let mut text_content = String::new();
        let mut embedding_type: Option<gemini::ContentType> = None;

        match extension.as_str() {
            // Text & Code & Configs
            "txt" | "md" | "json" | "csv" | "tsv" | "xml" | "yaml" | "yml" | "html" | "htm" | 
            "js" | "ts" | "jsx" | "tsx" | "rs" | "py" | "java" | "c" | "cpp" | "h" | "hpp" | "cs" | 
            "go" | "php" | "rb" | "swift" | "kt" | "kts" | "sh" | "bash" | "zsh" | "bat" | "ps1" | 
            "sql" | "ini" | "cfg" | "conf" | "properties" | "toml" | "log" |
            // Documents (Text Extraction)
            "docx" | "odt" | "pptx" | "odp" | "xlsx" | "ods" | "rtf"  => {
                text_content = extract_text_from_file(entry.path(), &extension).unwrap_or_default();
            },
            "pdf" => {
                 // Hybrid approach: Extract text for keyword search, but also try to get a visual embedding if small
                 text_content = extract_text_from_file(entry.path(), &extension).unwrap_or_default();
                 
                 if size < 10_000_000 { // 10MB limit for PDF binary upload to be safe
                     if let Ok(bytes) = std::fs::read(entry.path()) {
                        embedding_type = Some(gemini::ContentType::Pdf(bytes));
                     }
                 }
            },
            "png" | "jpg" | "jpeg" | "webp" | "heic" | "bmp" => {
                // Image embedding
                if size < 20_000_000 { // 20MB limit
                    if let Ok(bytes) = std::fs::read(entry.path()) {
                        let mime = mime_guess::from_path(entry.path()).first_or_text_plain().to_string();
                        embedding_type = Some(gemini::ContentType::Image(bytes, mime));
                    }
                }
            },
            "mp4" | "mov" | "avi" | "mkv" | "webm" => {
                // Video embedding
                if size < 50_000_000 { // 50MB safety limit for now
                    if let Ok(bytes) = std::fs::read(entry.path()) {
                        let mime = mime_guess::from_path(entry.path()).first_or_text_plain().to_string();
                        embedding_type = Some(gemini::ContentType::Video(bytes, mime));
                    }
                }
            },
            "mp3" | "wav" | "ogg" | "m4a" | "flac" => {
                // Audio embedding
                if size < 20_000_000 { // 20MB limit
                    if let Ok(bytes) = std::fs::read(entry.path()) {
                        let mime = mime_guess::from_path(entry.path()).first_or_text_plain().to_string();
                        embedding_type = Some(gemini::ContentType::Audio(bytes, mime));
                    }
                }
            },
            _ => { /* Unsupported for AI but we still index metadata for normal search */ } 
        }
        
        let mut file_id = 0;
        
        // 4. Insert/Update File
        if let Some((id, _)) = existing {
             let _ = sqlx::query(
                "UPDATE files SET size=?, modified_at=?, indexed_at=?, status='done' WHERE id=?"
             )
             .bind(size)
             .bind(modified_at)
             .bind(now)
             .bind(id)
             .execute(&pool)
             .await;
             file_id = id;
        } else {
             let res = sqlx::query(
                "INSERT INTO files (path, filename, extension, size, modified_at, indexed_at, status) VALUES (?, ?, ?, ?, ?, ?, 'done')"
             )
             .bind(entry.path().to_string_lossy().to_string())
             .bind(&filename)
             .bind(&extension)
             .bind(size)
             .bind(modified_at)
             .bind(now)
             .execute(&pool)
             .await;

             match res {
                Ok(r) => file_id = r.last_insert_rowid(),
                Err(_) => continue
             }
        }

        // 5. Chunk and Store (Text and/or Binary)
        let _ = sqlx::query("DELETE FROM file_chunks WHERE file_id = ?").bind(file_id).execute(&pool).await;
        
        // Track current chunk index
        let mut current_chunk_idx = 0;

        if let Some(content_type) = embedding_type {
            // Binary content (Image/Video/Audio/PDF Visual)
             let mut embedding_json: Option<String> = None;
             if enable_embedding {
                if let Some(ref key) = api_key {
                    let _ = app_handle.emit_all("indexing-progress", ProgressDetail {
                        path: format!("Embedding media: {}", filename),
                        status: "embedding".into(),
                        total: (processed_files * 100) / (total_files.max(1))
                    });

                    if let Ok(emb) = gemini::get_embedding(key, content_type, false).await {
                        embedding_json = Some(serde_json::to_string(&emb).unwrap_or_default());
                        // Rate limit: 1 request per second approx
                        tokio::time::sleep(std::time::Duration::from_millis(500)).await;
                    }
                }
             }
 
             let _ = sqlx::query(
                 "INSERT INTO file_chunks (file_id, chunk_index, content, embedding) VALUES (?, ?, ?, ?)"
              )
              .bind(file_id)
              .bind(current_chunk_idx)
              .bind("[Media/Visual Content]") // Placeholder for text search
              .bind(embedding_json)
              .execute(&pool)
              .await;
              current_chunk_idx += 1;
        }
        
        if !text_content.is_empty() {
             // Text content (for PDF text layer, or just regular text files)
             // Increased chunk size to 4000
             let chunks = chunk_text(&text_content, 4000); 
             for (idx, chunk) in chunks.iter().enumerate() {
                 
                 let mut embedding_json: Option<String> = None;
                 if enable_embedding {
                    if let Some(ref key) = api_key {
                        let _ = app_handle.emit_all("indexing-progress", ProgressDetail {
                            path: format!("Embedding text chunk {}/{}", idx + 1, chunks.len()),
                            status: "embedding".into(),
                            total: (processed_files * 100) / (total_files.max(1))
                        });

                        if let Ok(emb) = gemini::get_embedding(key, gemini::ContentType::Text(chunk.clone()), false).await {
                            embedding_json = Some(serde_json::to_string(&emb).unwrap_or_default());
                            tokio::time::sleep(std::time::Duration::from_millis(500)).await;
                        }
                    }
                 }

                 let _ = sqlx::query(
                    "INSERT INTO file_chunks (file_id, chunk_index, content, embedding) VALUES (?, ?, ?, ?)"
                 )
                 .bind(file_id)
                 .bind(current_chunk_idx)
                 .bind(chunk)
                 .bind(embedding_json)
                 .execute(&pool)
                 .await;
                 current_chunk_idx += 1;
             }
        }
    }
    
    let _ = app_handle.emit_all("indexing-progress", ProgressDetail {
        path: "Done".into(),
        status: "idle".into(),
        total: 100
    });
}
