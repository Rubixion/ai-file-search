import { create } from 'zustand';
import { indexService } from '../services/IndexService';
import { searchService } from '../services/SearchService';
import { SearchResult, FolderStats as Stats, FolderInfo } from '../types';

export type { SearchResult, Stats, FolderInfo };

interface AppState {
  searchQuery: string;
  results: SearchResult[];
  folders: FolderInfo[];
  isLoading: boolean;
  progress: { message: string, percent: number };
  stats: Stats;
  selectedFolder: string | null;
  isSettingsOpen: boolean;
  aiEnabled: boolean;

  // Actions
  toggleAi: () => void;
  setSearchQuery: (q: string) => void;
  setSelectedFolder: (folder: string | null) => void;
  setSettingsOpen: (isOpen: boolean) => void;
  setProgress: (msg: string, percent: number) => void;
  setResults: (results: SearchResult[]) => void;
  setStats: (stats: Stats) => void;
  setFolders: (folders: FolderInfo[]) => void;
  
  // Async Actions
  addFolder: (path: string) => Promise<void>;
  removeFolder: (path: string) => Promise<void>;
  refreshFolder: (path: string) => Promise<void>;
  embedFolder: (path: string) => Promise<void>;
  setApiKey: (key: string) => Promise<void>;
  performSearch: (query: string) => Promise<void>;
  clearDatabase: () => Promise<void>;
  refreshStats: () => Promise<void>;
  loadFolders: () => Promise<void>;
}

export const useStore = create<AppState>((set, get) => ({
  searchQuery: '',
  results: [],
  folders: [],
  isLoading: false,
  progress: { message: '', percent: 0 },
  stats: { indexed_files: 0, total_chunks: 0, status: 'idle' },
  selectedFolder: null,
  isSettingsOpen: false,
  aiEnabled: false,

  toggleAi: () => set(state => ({ aiEnabled: !state.aiEnabled })),
  setSearchQuery: (q) => set({ searchQuery: q }),
  setSelectedFolder: (folder) => set({ selectedFolder: folder }),
  setSettingsOpen: (o) => set({ isSettingsOpen: o }),
  setProgress: (msg, percent) => set({ progress: { message: msg, percent } }),
  setResults: (results) => set({ results }),
  setStats: (stats) => set({ stats }),
  setFolders: (folders) => set({ folders }),

  addFolder: async (path) => {
    try {
      await indexService.addFolder(path);
      await get().loadFolders();
      await get().refreshStats();
    } catch (error) {
      console.error('Failed to add folder:', error);
    }
  },

  removeFolder: async (path) => {
    try {
      await indexService.removeFolder(path);
      const folders = await indexService.getFolders();
      // If we remove the selected folder, clear selection
      if (get().selectedFolder === path) {
        set({ selectedFolder: null });
      }
      set({ folders });
      await get().refreshStats();
    } catch (error) {
      console.error('Failed to remove folder:', error);
    }
  },

  refreshFolder: async (path) => {
    try {
      await indexService.refreshFolder(path);
      await get().loadFolders();
      await get().refreshStats();
      // Auto-refresh search results if we are viewing this folder (or all folders)
      const currentSelection = get().selectedFolder;
      if (!currentSelection || currentSelection === path) {
          await get().performSearch(get().searchQuery);
      }
    } catch (error) {
       console.error(error);
    }
  },

  embedFolder: async (path) => {
    try {
       await indexService.embedFolder(path);
       await get().loadFolders();
       await get().refreshStats();
    } catch (error) {
       console.error(error);
    }
  },

  setApiKey: async (key) => {
    try {
        await searchService.setApiKey(key);
    } catch (error) {
        console.error('Failed to save API key:', error);
    }
  },

  performSearch: async (query) => {
    const { selectedFolder, aiEnabled } = get();
    
    // If query is empty and no folder selected, clear results
    if (!query && !selectedFolder) {
        set({ results: [], isLoading: false });
        return;
    }

    set({ isLoading: true });
    try {
      const results = await searchService.search(query, selectedFolder || undefined, aiEnabled);
      set({ results });
    } catch (error) {
      console.error('Search failed:', error);
      set({ results: [] });
    } finally {
      set({ isLoading: false });
    }
  },

  clearDatabase: async () => {
    try {
      set({ isLoading: true });
      await indexService.clearDatabase();
      set({ results: [], folders: [], stats: { indexed_files: 0, total_chunks: 0, status: 'idle' }, selectedFolder: null });
      await get().refreshStats();
    } catch (e) {
      console.error('Error clearing database:', e);
    } finally {
      set({ isLoading: false });
    }
  },

  refreshStats: async () => {
    try {
      const stats = await indexService.getStats();
      set({ stats });
    } catch (e) {
      console.error('Error fetching stats:', e);
    }
  },

  loadFolders: async () => {
    try {
      const folders = await indexService.getFolders();
      set({ folders });
    } catch (e) {
      console.error('Error loading folders:', e);
    }
  }
}));
