import { FileService, FileMetadata } from '../types';
import { open } from '@tauri-apps/api/dialog';
import { open as openShell } from '@tauri-apps/api/shell';
import { readTextFile, readDir } from '@tauri-apps/api/fs';
import { invoke } from '@tauri-apps/api/tauri';

import { convertFileSrc } from '@tauri-apps/api/tauri';

const isTauri = typeof window !== 'undefined' && '__TAURI__' in window;

export class TauriFileService implements FileService {
  getFileUrl(path: string): string {
      if (!isTauri) return path; // In web mock, just return path (maybe object URL?)
      return convertFileSrc(path);
  }

  async selectFolder(): Promise<string | null> {
    if (!isTauri) return null;
    try {
      const selected = await open({
        directory: true,
        multiple: false,
      });
      return typeof selected === 'string' ? selected : null;
    } catch (error) {
      console.error('Failed to select folder:', error);
      return null;
    }
  }

  async openFile(path: string): Promise<void> {
    if (!isTauri) {
      console.log('Mock opening file:', path);
      return;
    }
    try {
      await invoke('open_file_path', { path });
    } catch (error) {
      console.error('Failed to open file via Rust command, trying shell:', error);
      try {
        await openShell(path);
      } catch (shellError) {
        console.error('Failed to open file:', shellError);
      }
    }
  }

  async revealInExplorer(path: string): Promise<void> {
    if (!isTauri) return;
    try {
        // Platform specific reveal
        // On Windows 'explorer /select,path'
        // On Mac 'open -R path'
        // But for now let's just use openShell(dirname) or a custom command
        await invoke('reveal_in_explorer', { path });
    } catch (error) {
      console.error('Failed to reveal file:', error);
    }
  }

  async readFileContent(path: string): Promise<string> {
    if (!isTauri) return `Mock content for ${path}`;
    try {
      return await readTextFile(path);
    } catch (error) {
        console.error('Failed to read file:', error);
        throw error;
    }
  }

  async getFiles(path: string): Promise<FileMetadata[]> {
      if (!isTauri) return [];
      try {
          const entries = await readDir(path);
          return entries.map(entry => ({
              path: entry.path,
              name: entry.name || '',
              isDirectory: !!entry.children,
              // file size/type not always returned by basic readDir, may need custom command
          }));
      } catch (error) {
          console.error('Failed to list files:', error);
          return [];
      }
  }

  async generateDescription(path: string): Promise<string> {
    if (!isTauri) return "Mock AI description for " + path;
    try {
      return await invoke('generate_file_description', { path });
    } catch (error) {
       console.error('Failed to generate description:', error);
       throw error;
    }
  }
}

export const fileService = new TauriFileService();
