import { SearchService, SearchResult } from '../types';
import { invoke } from '@tauri-apps/api/tauri';

const isTauri = typeof window !== 'undefined' && '__TAURI__' in window;

export class TauriSearchService implements SearchService {
  async search(query: string, folder?: string, aiEnabled: boolean = true): Promise<SearchResult[]> {
    if (!isTauri) {
      console.log('Mock search query:', query, aiEnabled);
      return [];
    }
    
    try {
      if (!query && folder) {
          // If browsing (no query), maybe use get_files_in_folder?
          const results = await invoke<SearchResult[]>('get_files_in_folder', { folderPath: folder });
          return results;
      }
      
      const results = await invoke<SearchResult[]>('search_files', { 
        query, 
        folderPath: folder || null,
        aiEnabled
      });
      return results;
    } catch (error) {
      console.error('Failed to search files:', error);
      return [];
    }
  }

  async setApiKey(key: string): Promise<void> {
    if (!isTauri) return;
    try {
      await invoke('set_api_key', { key });
    } catch (error) {
      console.error('Failed to set API key:', error);
      throw error;
    }
  }
}

export const searchService = new TauriSearchService();

