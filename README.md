# Filefly

A desktop app that searches your local files by what's inside them, not just by name. It's built with Tauri 1, React, TypeScript, and Rust.

## Features

- **Local index:** scans the folders you add, recursively, into a SQLite database on your machine
- **Keyword search:** works offline and needs no API key
- **Semantic search (optional):** add a Gemini API key in Settings to embed file contents with `gemini-embedding-2-preview` and rank results by cosine similarity. If embedding fails, it falls back to keyword search.
- **AI file descriptions:** generates a summary of a file with `gemini-2.5-flash`. Images and PDFs under 5 MB are sent as-is; other files are sent as extracted text.
- **Text extraction** from code, config, and plain-text files, plus PDF, DOCX, PPTX, XLSX, ODT, ODP, ODS, and RTF
- Open a file, or reveal it in Explorer, from the results

> Privacy: keyword search never leaves your device. With AI turned on, file contents and queries are sent to the Google Gemini API.

## Prerequisites

- Node.js 18+
- Rust (stable)
- Windows: Visual Studio C++ Build Tools and WebView2

## Run

```bash
npm install
npm run tauri dev       # or double-click Start-Native-App.bat
```

Build an installer:

```bash
npm run tauri build
```

## Data

The index lives in `library.db`, inside the app data directory for the identifier `com.ai-file-search.app`. On Windows that's `%APPDATA%\com.ai-file-search.app\library.db`. The Gemini key is stored in the same database.

## Project structure

```
src/                     React frontend
  components/            Sidebar, Dashboard, SettingsModal
  services/              File, index and search calls into Tauri
  store/                 Zustand state
src-tauri/src/
  main.rs                app entry, command registration
  commands.rs            Tauri commands: search, index, describe, open/reveal
  scanner.rs             folder walking, text chunking, embedding
  text_utils.rs          text extraction per file type
  gemini.rs              Gemini embedding and generation client
  db.rs                  SQLite schema and connection
```
