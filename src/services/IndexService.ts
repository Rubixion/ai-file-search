import { IndexService, FolderStats, FolderInfo } from '../types';
import { invoke } from '@tauri-apps/api/tauri';
import { listen } from '@tauri-apps/api/event';

const isTauri = typeof window !== 'undefined' && '__TAURI__' in window;

export class TauriIndexService implements IndexService {
  async clearDatabase(): Promise<void> {
    if (!isTauri) return;
    try {
      await invoke('clear_database');
    } catch (error) {
      console.error('Failed to clear database:', error);
      throw error;
    }
  }

  async onProgress(callback: (data: { status: string; path: string; total: number }) => void): Promise<() => void> {
    if (!isTauri) return () => {};
    // Event 'indexing-progress' payload: { path: string, status: string, total: number }
    const unlisten = await listen<{ path: string; status: string; total: number }>('indexing-progress', (event) => {
        callback(event.payload);
    });
    return unlisten;
  }


  async addFolder(path: string): Promise<void> {
    if (!isTauri) {
      console.log('Mock add folder:', path);
      return;
    }
    try {
      await invoke('add_folder_to_index', { path });
    } catch (error) {
      console.error('Failed to add folder:', error);
      throw error;
    }
  }

  async removeFolder(path: string): Promise<void> {
    if (!isTauri) {
      console.log('Mock remove folder:', path);
      return;
    }
    try {
      await invoke('remove_folder', { path });
    } catch (error) {
      console.error('Failed to remove folder:', error);
      throw error;
    }
  }

  async getStats(): Promise<FolderStats> {
    if (!isTauri) {
      return { 
        indexed_files: 123, 
        total_chunks: 456, 
        status: 'idle' 
      };
    }
    try {
      const stats = await invoke<FolderStats>('get_stats');
      return stats;
    } catch (error) {
      console.error('Failed to get stats:', error);
      return { indexed_files: 0, total_chunks: 0, status: 'error' };
    }
  }

  async getFolders(): Promise<FolderInfo[]> {
    if (!isTauri) return [{path: '/mock/folder/1', files_count: 10, embedded_count: 5}, {path: '/mock/folder/2', files_count: 20, embedded_count: 0}];
    try {
      const folders = await invoke<FolderInfo[]>('get_folders');
      return folders;
    } catch (error) {
      console.error('Failed to get folders:', error);
      return [];
    }
  }

  async refreshFolder(path: string): Promise<void> {
    if (!isTauri) return;
    return invoke('refresh_folder', { path });
  }

  async embedFolder(path: string): Promise<void> {
    if (!isTauri) return;
    return invoke('embed_folder', { path });
  }
}

export const indexService = new TauriIndexService();
