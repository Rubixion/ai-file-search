# Filefly

A desktop application for local AI-powered file search.
Built with Tauri, React, TypeScript, and Rust.

## Prerequisites

- Node.js (v18+)
- Rust (latest stable)
- Visual Studio C++ Build Tools (on Windows)

## Setup

1. Install frontend dependencies:
   ```bash
   npm install
   ```

2. Run the development server:
   ```bash
   npm run tauri dev
   ```

   This will compile the Rust backend and launch the React frontend in a window.

## Features

- **Local Indexing**: Scans folders recursively and stores metadata in a local SQLite database (`AppData/ai-file-search/library.db`).
- **Hybrid Search**: (Planned) Semantic search using embeddings + Keyword matching.
- **Privacy First**: Files never leave your device. Only metadata and embeddings are stored locally.

## Project Structure

- `src/`: React frontend code.
  - `components/`: UI components (Sidebar, Dashboard).
  - `store/`: State management (Zustand).
  - `types/`: Shared TypeScript interfaces.
- `src-tauri/`: Rust backend code.
  - `src/main.rs`: Application entry point.
  - `src/db.rs`: SQLite database schema and connection.
  - `src/commands.rs`: API endpoints exposed to frontend.
  - `src/scanner.rs`: File system scanning logic.
  - `src/embeddings.rs`: embedding generation placeholder.

## Configuration

The database is stored in your OS AppData directory.
On Windows: `%APPDATA%\com.ai-file-search.app\library.db`
