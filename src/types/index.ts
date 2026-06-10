export interface FolderInfo {
  path: string;
  files_count: number;
  embedded_count: number;
}

export interface FileMetadata {
  path: string;
  name: string;
  isDirectory: boolean;
  size?: number;
  lastModified?: number;
  type?: string;
}

export interface SearchResult {
  id: number;
  path: string;
  filename: string;
  score: number;
  snippet: string;
  modified_at: number;
}

export interface FolderStats {
  indexed_files: number;
  total_chunks: number;
  status: 'idle' | 'scanning' | 'error';
}

export interface FileService {
  selectFolder: () => Promise<string | null>;
  openFile: (path: string) => Promise<void>;
  revealInExplorer: (path: string) => Promise<void>;
  readFileContent: (path: string) => Promise<string>;
  getFiles: (path: string) => Promise<FileMetadata[]>;
  getFileUrl: (path: string) => string;
  generateDescription: (path: string) => Promise<string>;
}

export interface IndexService {
  addFolder: (path: string) => Promise<void>;
  removeFolder: (path: string) => Promise<void>;
  clearDatabase: () => Promise<void>;
  getStats: () => Promise<FolderStats>;
  getFolders: () => Promise<FolderInfo[]>;
  refreshFolder: (path: string) => Promise<void>;
  embedFolder: (path: string) => Promise<void>;
  onProgress: (callback: (data: { status: string; path: string; total: number }) => void) => Promise<() => void>;
}

export interface SearchService {
  search: (query: string, folder: string | undefined, aiEnabled: boolean) => Promise<SearchResult[]>;
  setApiKey: (key: string) => Promise<void>;
}
