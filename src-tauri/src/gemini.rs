use serde::{Deserialize, Serialize};
use reqwest::Client;
use std::error::Error;
use base64::{Engine as _, engine::general_purpose};

pub enum ContentType {
    Text(String),
    Image(Vec<u8>, String), // data, mime_type
    Video(Vec<u8>, String),
    Audio(Vec<u8>, String),
    Pdf(Vec<u8>),
}


#[derive(Serialize)]
#[serde(untagged)]
enum Part {
    Text { text: String },
    Blob { 
        #[serde(rename = "inlineData")]
        inline_data: InlineData 
    },
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct InlineData {
    mime_type: String,
    data: String,
}

#[derive(Deserialize, Debug)]
struct EmbedResponse {
    embedding: Option<Embedding>,
    error: Option<ApiError>,
}

#[derive(Deserialize, Debug)]
struct Embedding {
    values: Vec<f32>,
}

#[derive(Deserialize, Debug)]
#[allow(dead_code)]
struct ApiError {
    code: i32,
    message: String,
    status: String,
}

// The correct model for multimodal (text, image, video) embeddings is gemini-embedding-2-preview.
// text-embedding-004 is text-only and often gives 404 on this endpoint or doesn't support images.
const GEMINI_EMBED_MODEL: &str = "models/gemini-embedding-2-preview"; 
const GEMINI_GENERATE_MODEL: &str = "models/gemini-2.5-flash"; // User requested 2.5 Flash

#[derive(Serialize)]
struct GenerateContentRequest {
    contents: Vec<Content>,
}

#[derive(Serialize)]
struct Content {
    parts: Vec<Part>,
}

#[derive(Deserialize)]
struct GenerateContentResponse {
    candidates: Option<Vec<Candidate>>,
    error: Option<ApiError>,
}

#[derive(Deserialize)]
struct Candidate {
    content: Option<CandidateContent>, // Make optional for safety blocked responses
    finishReason: Option<String>,
}

#[derive(Deserialize)]
struct CandidateContent {
    parts: Vec<ResponsePart>,
}

#[derive(Deserialize)]
struct ResponsePart {
    text: Option<String>,
}


pub async fn get_embedding(api_key: &str, content: ContentType, is_query: bool) -> Result<Vec<f32>, Box<dyn Error + Send + Sync>> {
    let client = Client::new();
    
    // Convert inputs to parts
    let parts = match content {
        ContentType::Text(text) => vec![Part::Text { text }],
        ContentType::Image(data, mime) | 
        ContentType::Video(data, mime) | 
        ContentType::Audio(data, mime) => vec![Part::Blob { 
            inline_data: InlineData {
                mime_type: mime,
                data: general_purpose::STANDARD.encode(data),
            }
        }],
        ContentType::Pdf(data) => vec![Part::Blob {
             inline_data: InlineData {
                 mime_type: "application/pdf".to_string(),
                 data: general_purpose::STANDARD.encode(data),
             }
        }]
    };

    let url = format!(
        "https://generativelanguage.googleapis.com/v1beta/{}:embedContent?key={}",
        GEMINI_EMBED_MODEL, api_key
    );

    let task_type = if is_query { "RETRIEVAL_QUERY" } else { "RETRIEVAL_DOCUMENT" };

    let request_body = serde_json::json!({
        "content": {
            "parts": parts
        },
        "taskType": task_type
    });

    let resp = client.post(&url)
        .json(&request_body)
        .send()
        .await
        .map_err(|e| Box::new(e) as Box<dyn Error + Send + Sync>)?;
        
    if !resp.status().is_success() {
        let error_text = resp.text().await.map_err(|e| Box::new(e) as Box<dyn Error + Send + Sync>)?;
        return Err(format!("API Error ({}): {}", GEMINI_EMBED_MODEL, error_text).into());
    }

    let result: EmbedResponse = resp.json().await.map_err(|e| Box::new(e) as Box<dyn Error + Send + Sync>)?;

    if let Some(err) = result.error { 
        return Err(format!("Gemini API Error: {} (Code {})", err.message, err.code).into());
    }

    match result.embedding {
        Some(e) => Ok(e.values),
        None => Err("No embedding returned".into())
    }
}

pub async fn generate_description(api_key: &str, content: ContentType) -> Result<String, Box<dyn Error + Send + Sync>> {
    let client = Client::new();
    
    // Convert inputs to parts
    let mut parts = match content {
        ContentType::Text(text) => vec![Part::Text { text }],
        ContentType::Image(data, mime) | 
        ContentType::Video(data, mime) | 
        ContentType::Audio(data, mime) => vec![Part::Blob { 
            inline_data: InlineData {
                mime_type: mime,
                data: general_purpose::STANDARD.encode(data),
            }
        }],
        ContentType::Pdf(data) => vec![Part::Blob {
             inline_data: InlineData {
                 mime_type: "application/pdf".to_string(),
                 data: general_purpose::STANDARD.encode(data),
             }
        }]
    };

    // Add prompt
    parts.push(Part::Text { text: "\n\nProvide a short, concise description of this file (max 2-3 sentences). Focus on the main topic or key visual elements. If you cannot see or analyze the file content, respond ONLY with: 'Description could not be generated for this file.'".to_string() });

    let url = format!(
        "https://generativelanguage.googleapis.com/v1beta/{}:generateContent?key={}",
        GEMINI_GENERATE_MODEL, api_key
    );

    let request_body = serde_json::json!({
        "contents": [{
            "parts": parts
        }]
    });

    let resp = client.post(&url)
        .json(&request_body)
        .send()
        .await
        .map_err(|e| Box::new(e) as Box<dyn Error + Send + Sync>)?;
        
    if !resp.status().is_success() {
        let error_text = resp.text().await.map_err(|e| Box::new(e) as Box<dyn Error + Send + Sync>)?;
        return Err(format!("API Error ({}): {}", GEMINI_GENERATE_MODEL, error_text).into());
    }

    let result: GenerateContentResponse = resp.json().await.map_err(|e| Box::new(e) as Box<dyn Error + Send + Sync>)?;

    if let Some(err) = result.error { 
        return Err(format!("Gemini API Error: {} (Code {})", err.message, err.code).into());
    }

    if let Some(mut candidates) = result.candidates {
        if let Some(candidate) = candidates.pop() {
            if let Some(content) = candidate.content {
                if let Some(part) = content.parts.first() {
                    if let Some(text) = &part.text {
                        return Ok(text.clone());
                    }
                }
            } else if let Some(reason) = candidate.finishReason {
                return Err(format!("Gemini finished with reason: {}", reason).into());
            }
        }
    }

    Err("No description generated".into())
}
