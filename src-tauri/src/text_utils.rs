use std::path::Path;
use anyhow::Result;
use std::fs::File;
use std::io::Read;
use xml::reader::{EventReader, XmlEvent};

pub fn extract_text_from_file(path: &Path, extension: &str) -> Result<String> {
    match extension.to_lowercase().as_str() {
        // Plain Text & Code
        "txt" | "md" | "json" | "csv" | "tsv" | "xml" | "yaml" | "yml" | "html" | "htm" | 
        "js" | "ts" | "jsx" | "tsx" | "rs" | "py" | "java" | "c" | "cpp" | "h" | "hpp" | "cs" | 
        "go" | "php" | "rb" | "swift" | "kt" | "kts" | "sh" | "bash" | "zsh" | "bat" | "ps1" | 
        "sql" | "ini" | "cfg" | "conf" | "properties" | "toml" | "log" => {
            // Read as string directly
            std::fs::read_to_string(path).map_err(|e| e.into())
        },
        
        // PDF
        "pdf" => extract_pdf_text(path),
        
        // Office & OpenDocument (Zipped XML)
        "docx" | "odt" => extract_zipped_xml(path, &["word/document.xml", "content.xml"]),
        "pptx" | "odp" => extract_zipped_xml_wildcard(path, "ppt/slides/slide", "content.xml"),
        "xlsx" | "ods" => extract_zipped_xml(path, &["xl/sharedStrings.xml", "content.xml"]),
        
        // RTF (Rich Text) - Basic stripping
        "rtf" => extract_rtf_text(path),
        
        _ => Ok(String::new()),
    }
}

// Extract text from ZIP-based formats (DOCX, ODT, XLSX, ODS)
fn extract_zipped_xml(path: &Path, key_files: &[&str]) -> Result<String> {
    let file = File::open(path)?;
    // Use BufReader for better performance/compatibility
    let reader = std::io::BufReader::new(file);
    let mut archive = zip::ZipArchive::new(reader)?;
    let mut text = String::new();

    for i in 0..archive.len() {
        let mut file = archive.by_index(i)?;
        let name = file.name().replace("\\", "/"); // Normalize slashes
        
        if key_files.iter().any(|k| name.ends_with(k)) {
            let mut content = String::new();
            // Read to string might fail if encoding is weird, but XML should be utf-8
            if file.read_to_string(&mut content).is_ok() {
                text.push_str(&strip_xml_tags(&content));
                text.push(' ');
            }
        }
    }
    Ok(text)
}

// Extract from files matching a prefix (like slides in PPTX)
fn extract_zipped_xml_wildcard(path: &Path, prefix: &str, alt: &str) -> Result<String> {
    let file = File::open(path)?;
    let reader = std::io::BufReader::new(file);
    let mut archive = zip::ZipArchive::new(reader)?;
    let mut text = String::new();

    for i in 0..archive.len() {
        let mut file = archive.by_index(i)?;
        let name = file.name().replace("\\", "/");
        
        if name.starts_with(prefix) || name == alt {
             let mut content = String::new();
             if file.read_to_string(&mut content).is_ok() {
                text.push_str(&strip_xml_tags(&content));
                text.push(' ');
             }
        }
    }
    Ok(text)
}

// Simple XML tag stripper
fn strip_xml_tags(xml_content: &str) -> String {
    let parser = EventReader::from_str(xml_content);
    let mut text = String::new();
    for e in parser {
        if let Ok(XmlEvent::Characters(s)) = e {
            text.push_str(&s);
            text.push(' ');
        }
    }
    text
}

// Basic RTF parser (very crude, just strips {} and \)
fn extract_rtf_text(path: &Path) -> Result<String> {
    let content = std::fs::read_to_string(path)?;
    // This is a placeholder. Real RTF parsing is complex.
    // For now, we return plain text if it looks like plain text, or maybe just raw content 
    // hoping the search engine handles it.
    // A better approach is usually ignoring control words starting with \
    let mut text = String::new();
    let mut in_control = false;
    for c in content.chars() {
        if c == '\\' { in_control = true; continue; }
        if c == '{' || c == '}' || c == '\n' || c == '\r' { in_control = false; continue; }
        if in_control {
            if c.is_whitespace() { in_control = false; }
            continue;
        }
        text.push(c);
    }
    Ok(text)
}

fn extract_pdf_text(path: &Path) -> Result<String> {
    let doc = lopdf::Document::load(path)?;
    let mut text = String::new();
    let pages = doc.get_pages();
    for (&page_num, _) in pages.iter() {
         let content = doc.extract_text(&[page_num])?;
         text.push_str(&content);
         text.push(' ');
    }
    Ok(text)
}

pub fn chunk_text(text: &str, chunk_size: usize) -> Vec<String> {
    let mut chunks = Vec::new();
    let mut current_chunk = String::new();
    
    // Simple word-based chunking for now
    for word in text.split_whitespace() {
        if current_chunk.len() + word.len() > chunk_size {
            chunks.push(current_chunk);
            current_chunk = String::new();
        }
        if !current_chunk.is_empty() {
            current_chunk.push(' ');
        }
        current_chunk.push_str(word);
    }
    if !current_chunk.is_empty() {
        chunks.push(current_chunk);
    }
    
    if chunks.is_empty() && !text.is_empty() {
        chunks.push(text.to_string());
    }
    
    chunks
}
