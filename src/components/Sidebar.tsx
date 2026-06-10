import { useEffect } from 'react';
import { useStore } from '../store';
import { fileService } from '../services/FileService';
import { Folder, Search, Settings, Plus, X, RefreshCw, Sparkles } from 'lucide-react';
import clsx from 'clsx';

export const Sidebar = () => {
    const folders = useStore((s) => s.folders);
    const progress = useStore((s) => s.progress);
    const loadFolders = useStore((s) => s.loadFolders);
    const refreshStats = useStore((s) => s.refreshStats);
    const removeFolder = useStore((s) => s.removeFolder);
    const addFolder = useStore((s) => s.addFolder);
    const refreshFolder = useStore((s) => s.refreshFolder);
    const embedFolder = useStore((s) => s.embedFolder);
    const selectedFolder = useStore((s) => s.selectedFolder);
    const setSelectedFolder = useStore((s) => s.setSelectedFolder);
    const setSettingsOpen = useStore((s) => s.setSettingsOpen);

    useEffect(() => {
        loadFolders();
        refreshStats();
        // Poll stats every 5 seconds
        const interval = setInterval(refreshStats, 5000);
        return () => clearInterval(interval);
    }, []);

    const handleAddFolder = async () => {
        try {
            const path = await fileService.selectFolder();
            if (path) {
                await addFolder(path);
            }
        } catch (err) {
            console.error(err);
        }
    };
    
    return (
        <aside className="w-64 bg-panel flex flex-col h-full border-r border-border-subtle select-none">
            {/* Header - Minimalist */}
            <div className="h-14 px-5 flex items-center justify-between border-b border-border-subtle bg-panel/50 backdrop-blur-sm z-10">
                <div className="flex items-center gap-2.5 opacity-90 hover:opacity-100 transition-opacity cursor-default">
                    <div className="w-2 h-2 rounded-full bg-accent shadow-[0_0_8px_rgba(255,93,93,0.6)]"></div>
                    <span className="font-mono text-sm tracking-tight text-text-main font-medium">Filefly</span>
                </div>
                <button 
                  onClick={() => setSettingsOpen(true)}
                  className="p-1.5 rounded-md hover:bg-surface text-text-muted hover:text-text-main transition-colors group"
                  title="Settings"
                >
                    <Settings className="w-4 h-4 group-hover:rotate-45 transition-transform duration-500 ease-out" />
                </button>
            </div>
            
            {/* Main Navigation */}
            <nav className="flex-1 px-3 py-4 space-y-6 overflow-y-auto scrollbar-hide">
                
                {/* Primary Actions */}
                <div className="space-y-0.5">
                    <button 
                      onClick={() => setSelectedFolder(null)}
                      className={clsx(
                        "w-full text-left px-3 py-2 rounded-md flex items-center gap-3 transition-all duration-200 group relative", 
                        selectedFolder === null 
                          ? "text-text-main bg-surface shadow-sm" 
                          : "text-text-muted hover:text-text-main hover:bg-surface/50"
                      )}
                    >
                        {selectedFolder === null && <div className="absolute left-0 w-1 h-4 bg-accent rounded-r-full"></div>}
                        <Search className={clsx("w-4 h-4 transition-colors", selectedFolder === null ? "text-accent" : "text-text-muted group-hover:text-text-main")} />
                        <span className="text-sm font-medium">All Files</span>
                    </button>
                </div>

                {/* Sources Section */}
                <div>
                    <div className="px-3 mb-2 flex items-center justify-between group">
                        <span className="text-[10px] font-bold text-text-muted uppercase tracking-widest opacity-60 group-hover:opacity-100 transition-opacity">Sources</span>
                        {folders.length > 0 && <button 
                          onClick={handleAddFolder}
                          className="opacity-0 group-hover:opacity-100 p-1 hover:bg-surface rounded-sm text-text-muted hover:text-accent transition-all"
                          title="Add local folder"
                        >
                          <Plus className="w-3 h-3" />
                        </button>}
                    </div>
                    
                    <div className="space-y-0.5">
                        {folders.length === 0 ? (
                           <div className="px-4 py-8 border border-dashed border-border-subtle rounded-lg text-center mx-2 group hover:border-text-muted transition-colors cursor-pointer" onClick={handleAddFolder}>
                              <p className="text-xs text-text-muted mb-2 group-hover:text-text-main">No folders indexed</p>
                              <span className="text-[10px] text-accent font-medium">+ Add Folder</span>
                           </div>
                        ) : (
                          folders.map((f, i) => {
                              const isEmbedded = f.embedded_count > 0;
                              const isFullyEmbedded = f.embedded_count >= f.files_count && f.files_count > 0;
                              
                              return (
                              <div key={i} className="group flex items-center relative pr-1">
                                  <button
                                      onClick={() => setSelectedFolder(f.path)}
                                      className={clsx(
                                          "flex-1 text-left px-3 py-1.5 rounded-md flex items-center gap-2.5 transition-all duration-200 text-sm truncate",
                                          selectedFolder === f.path 
                                            ? "text-text-main bg-surface" 
                                            : "text-text-muted hover:text-text-main hover:bg-surface/30"
                                      )}
                                      title={`${f.path}\nFiles: ${f.files_count}\nEmbedded: ${f.embedded_count}`}
                                  >
                                      <div className="relative">
                                          <Folder className={clsx("w-3.5 h-3.5 flex-shrink-0 transition-colors", selectedFolder === f.path ? "text-accent fill-accent/10" : "text-text-muted group-hover:text-text-main")} />
                                          {/* Status Dot */}
                                          <div className={clsx(
                                              "absolute -bottom-0.5 -right-0.5 w-1.5 h-1.5 rounded-full border border-panel",
                                              isFullyEmbedded ? "bg-green-500" : isEmbedded ? "bg-yellow-500" : "bg-gray-500"
                                          )} title={isFullyEmbedded ? "Fully Embedded" : isEmbedded ? "Partially Embedded" : "Not Embedded"}></div>
                                      </div>
                                      <span className="truncate opacity-90 flex-1">{f.path.split(/[/\\]/).pop()}</span>
                                  </button>
                                  
                                  <div className="absolute right-2 opacity-0 group-hover:opacity-100 flex items-center gap-1 transition-all bg-panel/80 backdrop-blur-sm rounded pl-1">
                                      {/* Embed Button */}
                                      <button
                                          onClick={(e) => { 
                                              e.stopPropagation(); 
                                              embedFolder(f.path); 
                                          }}
                                          className={clsx(
                                              "p-1 rounded transform scale-90 hover:scale-110 transition-transform",
                                              isFullyEmbedded ? "text-green-500 hover:bg-green-500/10" : "text-text-muted hover:text-accent hover:bg-accent/10"
                                          )}
                                          title={isFullyEmbedded ? "Re-embed (Update)" : "Embed for AI Search"}
                                      >
                                          <Sparkles className="w-3 h-3" />
                                      </button>

                                      {/* Reload Button */}
                                      <button
                                          onClick={(e) => { 
                                              e.stopPropagation(); 
                                              refreshFolder(f.path); 
                                          }}
                                          className="p-1 hover:bg-blue-500/10 hover:text-blue-400 rounded text-text-muted transform scale-90 hover:scale-110 transition-transform"
                                          title="Rescan for new files (No Embedding)"
                                      >
                                          <RefreshCw className="w-3 h-3" />
                                      </button>

                                      {/* Delete Button */}
                                      <button
                                          onClick={(e) => { e.stopPropagation(); removeFolder(f.path); }}
                                          className="p-1 hover:bg-red-500/10 hover:text-red-400 rounded text-text-muted transform scale-90 hover:scale-110 transition-transform"
                                          title="Stop indexing"
                                      >
                                          <X className="w-3 h-3" />
                                      </button>
                                  </div>
                              </div>
                              );
                          })
                        )}
                    </div>
                </div>
            </nav>

            {/* Micro-Footer - Stats */}
            <div className="p-4 border-t border-border-subtle bg-panel">
                <div className="text-[10px] font-bold text-text-muted uppercase tracking-widest mb-2 opacity-60">Status</div>
                <div className="flex flex-col gap-2">
                     <div className="flex items-center justify-between text-[10px] text-text-muted font-mono h-5">
                         {progress.message ? (
                             <>
                                <span className="truncate max-w-[150px] animate-pulse text-accent">{progress.message}</span>
                                <span>{Math.round(progress.percent)}%</span>
                             </>
                         ) : (
                             <span className="text-red-500/80 font-bold">Idle</span>
                         )}
                    </div>
                    {progress.message && (
                        <div className="h-1 w-full bg-surface rounded-full overflow-hidden">
                            <div 
                              className="h-full rounded-full transition-all duration-300 bg-accent"
                              style={{ width: `${Math.max(5, progress.percent)}%` }}
                            ></div>
                        </div>
                    )}
                </div>
            </div>
        </aside>
    );
};
