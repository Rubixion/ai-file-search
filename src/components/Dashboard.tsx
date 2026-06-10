import React, { useEffect, useState,  useRef, useMemo } from 'react';
import { convertFileSrc } from '@tauri-apps/api/tauri';
import { useStore } from '../store';
import { fileService } from '../services/FileService';
import { indexService } from '../services/IndexService';
import { Search, Loader2, FolderPlus, FileText, AlertCircle, File, Image, Film, Music, FileCode, Command, Maximize2, X, ChevronRight, Sparkles, ArrowDownUp, Check, ChevronDown } from 'lucide-react';
import clsx from 'clsx';

export const Dashboard = () => {
    const { searchQuery, setSearchQuery, performSearch, results, isLoading, selectedFolder, aiEnabled, toggleAi, folders } = useStore();
    const [selectedResult, setSelectedResult] = useState<any | null>(null);
    const [previewContent, setPreviewContent] = useState<string | null>(null);
    const [previewLoading, setPreviewLoading] = useState(false);
    const [previewError, setPreviewError] = useState<string | null>(null);
    const [aiSummary, setAiSummary] = useState<string | null>(null);
    const [aiSummaryLoading, setAiSummaryLoading] = useState(false);

    // Sorting State
    const [sortBy, setSortBy] = useState<'date' | 'name' | 'type' | 'score'>('date');
    const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
    const [isSortMenuOpen, setSortMenuOpen] = useState(false);
    const sortMenuRef = useRef<HTMLDivElement>(null);
    const previousSortBy = useRef<'date' | 'name' | 'type' | 'score'>('date');

    // Effect to handle outside click for sort menu
    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (sortMenuRef.current && !sortMenuRef.current.contains(event.target as Node)) {
                setSortMenuOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    // Switch default sort when AI is toggled
    useEffect(() => {
        if (aiEnabled) {
            previousSortBy.current = sortBy; // Save state before switching to AI mode
            setSortBy('score');
        } else {
            setSortBy(previousSortBy.current); // Restore state when leaving AI mode
        }
    }, [aiEnabled]);

    // Live search effect
    useEffect(() => {
        // Always search if query is empty (to show all files)
        if (!searchQuery) {
            performSearch('');
            return;
        }

        // If AI is disabled, search as you type (debounced)
        if (!aiEnabled) {
            const timer = setTimeout(() => {
                performSearch(searchQuery);
            }, 300);
            return () => clearTimeout(timer);
        }
        // If AI is enabled, we only search on Enter (handled by form submit), 
        // effectively disabling live search to save API calls.
    }, [searchQuery, aiEnabled, selectedFolder]);
    
    useEffect(() => {
        let unsubscribe: (() => void) | undefined;
        
        indexService.onProgress((status) => {
             
        }).then(u => unsubscribe = u);

        return () => { if (unsubscribe) unsubscribe(); };
    }, []);

    // Memoized sorted results
    const sortedResults = useMemo(() => {
        let sorted = [...results];
        sorted.sort((a, b) => {
            let diff = 0;
            if (sortBy === 'date') diff = a.modified_at - b.modified_at;
            if (sortBy === 'score') diff = a.score - b.score;
            if (sortBy === 'name') diff = a.filename.localeCompare(b.filename);
            if (sortBy === 'type') {
                 const typeA = a.filename.split('.').pop() || '';
                 const typeB = b.filename.split('.').pop() || '';
                 diff = typeA.localeCompare(typeB);
            }
            return sortOrder === 'asc' ? diff : -diff;
        });
        return sorted;
    }, [results, sortBy, sortOrder]);

    const handleSortOption = (type: 'date' | 'name' | 'type' | 'score') => {
        if (sortBy === type) {
            // Toggle order if clicking same type
            setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
        } else {
            setSortBy(type);
            setSortOrder('desc'); // Default to desc for new sort
        }
        setSortMenuOpen(false);
    };

    // Load preview when selection changes
    useEffect(() => {
        if (!selectedResult) {
            setPreviewContent(null);
            setPreviewError(null);
            setAiSummary(null);
            return;
        }

        // Reset UI states
        setPreviewLoading(true);
        setPreviewError(null);
        setPreviewContent(null);
        
        // AI State Reset
        setAiSummary(null);
        if (aiEnabled) setAiSummaryLoading(true);
        else setAiSummaryLoading(false);

        const loadContent = async () => {
            const ext = selectedResult.filename.split('.').pop()?.toLowerCase();
            const isText = ['txt', 'md', 'json', 'js', 'ts', 'css', 'html', 'rs', 'py', 'java', 'c', 'cpp', 'h', 'xml', 'yaml', 'yml', 'ini', 'toml', 'cfg', 'conf', 'sh', 'bat', 'ps1'].includes(ext || '');

            try {
                if (isText) {
                    const content = await fileService.readFileContent(selectedResult.path);
                    setPreviewContent(content.slice(0, 2000) + (content.length > 2000 ? '\n... (truncated)' : ''));
                } else if (['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'svg'].includes(ext || '')) {
                   setPreviewContent(fileService.getFileUrl(selectedResult.path));
                } else if (['mp4', 'webm', 'ogg', 'mov'].includes(ext || '')) {
                   setPreviewContent(fileService.getFileUrl(selectedResult.path));
                }
            } catch (err) {
                console.error("Failed to load preview:", err);
                setPreviewError("Preview not available for this file type or access denied.");
            } finally {
                setPreviewLoading(false);
            }
        };

        const loadAiSummary = async () => {
            if (!aiEnabled) return;
            try {
                const summary = await fileService.generateDescription(selectedResult.path);
                setAiSummary(summary);
            } catch (err) {
                console.error("AI Summary failed:", err);
                const msg = err instanceof Error ? err.message : String(err);
                setAiSummary(`Failed to generate: ${msg.replace('Gemini API Error:', '')}`);
            } finally {
                setAiSummaryLoading(false);
            }
        };

        loadContent();
        loadAiSummary();
    }, [selectedResult, aiEnabled]);

    const handleSearch = (e: React.FormEvent) => {
        e.preventDefault();
        performSearch(searchQuery);
        setSelectedResult(null); // Clear selection on new search
    };

    const handleResultClick = (result: any) => {
        setSelectedResult(result);
    };

    const handleResultDoubleClick = async (result: any) => {
        try {
            await fileService.openFile(result.path);
        } catch (error) {
            console.error('Failed to open file:', error);
        }
    };

    const [contextMenu, setContextMenu] = useState<{ x: number; y: number; result: any } | null>(null);

    // Close context menu on click elsewhere
    useEffect(() => {
        const handleClick = () => setContextMenu(null);
        window.addEventListener('click', handleClick);
        return () => window.removeEventListener('click', handleClick);
    }, []);

    const handleResultContextMenu = (e: React.MouseEvent, result: any) => {
        e.preventDefault();
        setContextMenu({ x: e.clientX, y: e.clientY, result });
    };

    const getThumbnail = (path: string, filename: string) => {
        const ext = filename.split('.').pop()?.toLowerCase();
        if (['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'svg'].includes(ext || '')) {
            return (
                <img 
                    src={fileService.getFileUrl(path)} 
                    alt={filename} 
                    className="w-full h-full object-cover rounded xs"
                    loading="lazy"
                />
            );
        }
        return null;
    };

    const renderContextMenu = () => {
        if (!contextMenu) return null;
        return (
            <div 
                className="fixed z-50 bg-panel border border-border-subtle shadow-xl rounded-md py-1 min-w-[160px] animate-in fade-in zoom-in-95 duration-100"
                style={{ top: contextMenu.y, left: contextMenu.x }}
                onClick={(e) => e.stopPropagation()} // Prevent closing when clicking inside
            >
                <div className="px-2 py-1.5 text-[10px] font-bold text-text-muted uppercase tracking-wider opacity-50 border-b border-border-subtle/50 mb-1 mx-2">
                    Actions
                </div>
                <button 
                    className="w-full text-left px-4 py-2 text-sm text-text-main hover:bg-surface-hover hover:text-accent flex items-center gap-2 transition-colors"
                    onClick={() => {
                        fileService.openFile(contextMenu.result.path);
                        setContextMenu(null);
                    }}
                >
                    <FolderPlus className="w-3.5 h-3.5" /> Open File
                </button>
                <button 
                    className="w-full text-left px-4 py-2 text-sm text-text-main hover:bg-surface-hover hover:text-accent flex items-center gap-2 transition-colors"
                    onClick={() => {
                         fileService.revealInExplorer(contextMenu.result.path);
                         setContextMenu(null);
                    }}
                >
                    <FolderPlus className="w-3.5 h-3.5" /> Open File Location
                </button>
            </div>
        );
    };

    const getFileIcon = (filename: string, path: string) => {
        // Try thumbnail first
        const thumb = getThumbnail(path, filename);
        if (thumb) return thumb;

        const ext = filename.split('.').pop()?.toLowerCase();
        if (['jpg', 'jpeg', 'png', 'webp', 'gif'].includes(ext || '')) return <Image className="w-5 h-5 text-purple-400" />;
        if (['mp4', 'mov', 'avi', 'mkv'].includes(ext || '')) return <Film className="w-5 h-5 text-pink-400" />;
        if (['mp3', 'wav', 'ogg'].includes(ext || '')) return <Music className="w-5 h-5 text-green-400" />;
        if (['js', 'ts', 'rs', 'py', 'json', 'html', 'css', 'jsx', 'tsx'].includes(ext || '')) return <FileCode className="w-5 h-5 text-yellow-400" />;
        if (ext === 'pdf') return <FileText className="w-5 h-5 text-red-400" />;
        return <File className="w-5 h-5 text-text-muted" />;
    };

    const renderPreview = () => {
        if (!selectedResult) return (
            <div className="flex flex-col items-center justify-center h-full text-text-muted opacity-40">
                <Maximize2 className="w-12 h-12 mb-4 stroke-1" />
                <p className="text-sm">Select a file to preview</p>
            </div>
        );

        const ext = selectedResult.filename.split('.').pop()?.toLowerCase();
        const isImage = ['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'svg'].includes(ext || '');
        const isVideo = ['mp4', 'webm', 'ogg', 'mov'].includes(ext || '');
        const isAudio = ['mp3', 'wav'].includes(ext || '');

        // Loading state for RAW content (essential)
        if (previewLoading) return (
             <div className="flex flex-col items-center justify-center h-full text-text-muted">
                <Loader2 className="w-8 h-8 animate-spin text-accent mb-4" />
                <p className="text-xs uppercase tracking-widest">Loading Preview...</p>
            </div>
        );

        // Prepare Content Component
        let ContentComponent;
        
        if (previewError) {
             ContentComponent = (
                <div className="flex flex-col items-center justify-center h-full text-text-muted text-center p-8">
                    <AlertCircle className="w-8 h-8 opacity-50 mb-4 text-accent" />
                    <p className="text-sm">{previewError}</p>
                    <div className="text-xs bg-surface/50 px-4 py-2 mt-4 rounded border border-border-subtle/50">
                        {selectedResult.filename}
                    </div>
                </div>
            );
        } else if (isImage && previewContent) {
            ContentComponent = (
                <div className="flex items-center justify-center h-full bg-black/20 p-4 min-h-0">
                    <img src={previewContent} alt="Preview" className="max-w-full max-h-full object-contain rounded-lg shadow-lg" />
                </div>
            );
        } else if (isVideo && previewContent) {
            ContentComponent = (
                 <div className="flex items-center justify-center h-full bg-black/20 p-4 min-h-0">
                    <video src={previewContent} controls className="max-w-full max-h-[60%] rounded-lg shadow-lg" />
                </div>
            )
        } else if (isAudio) {
             ContentComponent = (
                <div className="flex flex-col items-center justify-center h-full">
                    <div className="w-24 h-24 bg-panel rounded-full flex items-center justify-center mb-6 shadow-glow animate-pulse">
                        <Music className="w-10 h-10 text-accent" />
                    </div>
                    <audio src={convertFileSrc(selectedResult.path)} controls className="w-full max-w-xs" />
                </div>
             );
        } else if (previewContent && typeof previewContent === 'string') {
            ContentComponent = (
                <div className="h-full overflow-auto p-4 bg-panel font-mono text-xs text-text-muted/80 whitespace-pre-wrap leading-relaxed select-text">
                    {previewContent}
                </div>
            );
        } else {
            // Fallback for no preview available
            ContentComponent = (
                <div className="flex flex-col items-center justify-center h-full text-text-muted text-center p-8">
                    <div className="bg-surface p-6 rounded-full mb-4 ring-1 ring-border-subtle">
                         {getFileIcon(selectedResult.filename, selectedResult.path)}
                    </div>
                    <h3 className="text-lg font-medium text-text-main mb-1">{selectedResult.filename}</h3>
                    <p className="text-xs font-mono opacity-50 mb-6 truncate max-w-full px-4">{selectedResult.path}</p>
                    <div className="text-xs bg-surface/50 px-4 py-2 rounded border border-border-subtle/50">
                        Preview not available for this file type
                    </div>
                    <button 
                        onClick={() => handleResultDoubleClick(selectedResult)}
                        className="mt-6 text-xs text-accent hover:underline"
                    >
                        Open in default app ↗
                    </button>
                </div>
            );
        }

        return (
            <div className="flex flex-col h-full overflow-hidden relative">
                {/* AI Summary Section */}
                {aiEnabled && (
                    <div className={clsx(
                        "transition-all duration-500 ease-in-out border-b border-border-subtle bg-surface/30 backdrop-blur-sm z-10",
                        (aiSummaryLoading || aiSummary) ? "translate-y-0 opacity-100" : "-translate-y-4 opacity-0 h-0 overflow-hidden"
                    )}>
                        {aiSummaryLoading ? (
                            <div className="px-4 py-3 flex items-center gap-3 text-xs text-text-muted animate-pulse">
                                <Sparkles className="w-4 h-4 text-accent animate-spin-slow" />
                                <span>Generating AI analysis...</span>
                            </div>
                        ) : aiSummary ? (
                            <div className="px-4 py-3 flex items-start gap-3 group relative hover:bg-surface/50 transition-colors">
                                <Sparkles className="w-4 h-4 text-accent shrink-0 mt-0.5" />
                                <div className="text-xs text-text-main leading-relaxed selection:bg-accent/20">
                                    {aiSummary}
                                </div>
                            </div>
                        ) : null}
                    </div>
                )}
                
                {/* Main Content */}
                <div className="flex-1 overflow-hidden relative">
                    {ContentComponent}
                </div>
            </div>
        );
    };

    return (
        <main className="flex-1 bg-canvas flex flex-col h-full overflow-hidden relative selection:bg-accent selection:text-white">
            {/* Top Bar - Command Palette Style */}
            <div className="h-16 px-6 flex items-center justify-between border-b border-border-subtle bg-canvas/80 backdrop-blur-md z-20 sticky top-0">
                <div className="flex-1 max-w-2xl relative group">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted w-4 h-4 group-focus-within:text-accent transition-colors" />
                    <form onSubmit={handleSearch} className="w-full">
                        <input 
                            type="text" 
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder={selectedFolder 
                                ? `Search in /${selectedFolder.split(/[/\\]/).pop()}...` 
                                : "Search everywhere..."}
                            className="w-full bg-surface border border-transparent focus:border-border-subtle hover:bg-surface-hover rounded-md py-2 pl-10 pr-4 text-sm focus:outline-none focus:ring-1 focus:ring-accent/50 transition-all font-medium placeholder-text-muted/50 shadow-sm"
                            autoFocus
                        />
                    </form>
                    <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1 pointer-events-none">
                        <span className="text-[10px] text-text-muted bg-panel px-1.5 py-0.5 rounded border border-border-subtle">Enter</span>
                    </div>
                </div>

                <div className="flex items-center gap-4 ml-6 shrink-0">
                    <button 
                        onClick={() => toggleAi()}
                        className={clsx(
                            "flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-medium transition-all duration-300 border",
                            aiEnabled 
                                ? "bg-accent/10 border-accent/20 text-accent hover:bg-accent/20" 
                                : "bg-surface border-transparent text-text-muted hover:text-text-main"
                        )}
                        title={aiEnabled ? "AI Search Enabled (Using Embeddings)" : "Keyword Search Only (Fast)"}
                    >
                        <Sparkles className={clsx("w-3.5 h-3.5", aiEnabled && "fill-current")} />
                        <span>AI Search</span>
                    </button>

                    <div className="h-6 w-px bg-border-subtle mx-2" />

                    {/* Sort Dropdown */}
                    <div className="relative" ref={sortMenuRef}>
                        <button 
                            onClick={() => !aiEnabled && setSortMenuOpen(!isSortMenuOpen)}
                            className={clsx(
                                "flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-medium transition-all duration-300 border border-transparent",
                                aiEnabled ? "opacity-50 cursor-not-allowed text-text-muted" : "hover:bg-surface-hover cursor-pointer",
                                isSortMenuOpen && !aiEnabled ? "bg-surface text-text-main" : "text-text-muted"
                            )}
                            title={aiEnabled ? "Sorting disabled in AI mode" : "Sort Options"}
                            disabled={aiEnabled}
                        >
                            <ArrowDownUp className="w-3.5 h-3.5" />
                            <span>{sortBy === 'date' ? 'Date' : sortBy === 'name' ? 'Name' : sortBy === 'type' ? 'Type' : 'Score'}</span>
                            <ChevronDown className="w-3 h-3 opacity-50" />
                        </button>

                        {isSortMenuOpen && (
                            <div className="absolute right-0 top-full mt-2 w-48 bg-panel border border-border-subtle rounded-md shadow-xl z-50 py-1 animate-in fade-in zoom-in-95 duration-100">
                                <div className="px-3 py-2 text-[10px] font-bold text-text-muted uppercase tracking-wider border-b border-border-subtle/30 opacity-70">
                                    Sort By
                                </div>
                                {[
                                    { id: 'date', label: 'Date Modified' },
                                    { id: 'name', label: 'File Name' },
                                    { id: 'type', label: 'File Type' },
                                    ...(aiEnabled ? [{ id: 'score', label: 'Relevance Score' }] : [])
                                ].map((opt) => (
                                    <button
                                        key={opt.id}
                                        onClick={() => handleSortOption(opt.id as any)}
                                        className="w-full text-left px-4 py-2 text-xs text-text-main hover:bg-surface-hover hover:text-accent flex items-center justify-between group"
                                    >
                                        <span>{opt.label}</span>
                                        {sortBy === opt.id && <Check className="w-3 h-3 text-accent" />}
                                    </button>
                                ))}
                                
                                <div className="my-1 border-t border-border-subtle/30" />
                                
                                <div className="px-3 py-2 text-[10px] font-bold text-text-muted uppercase tracking-wider border-b border-border-subtle/30 opacity-70">
                                    Order
                                </div>
                                <div className="flex p-1 gap-1">
                                    <button 
                                        onClick={() => setSortOrder('asc')}
                                        className={clsx(
                                            "flex-1 py-1.5 text-xs rounded text-center transition-colors",
                                            sortOrder === 'asc' ? "bg-accent/10 text-accent" : "hover:bg-surface-hover text-text-muted"
                                        )}
                                    >
                                        Ascending
                                    </button>
                                    <button 
                                        onClick={() => setSortOrder('desc')}
                                        className={clsx(
                                            "flex-1 py-1.5 text-xs rounded text-center transition-colors",
                                            sortOrder === 'desc' ? "bg-accent/10 text-accent" : "hover:bg-surface-hover text-text-muted"
                                        )}
                                    >
                                        Descending
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Progress indicator removed as part of UI cleanup */}
                </div>
            </div>

            {/* AI Warning Banner: No Embedding Found */}
            {aiEnabled && selectedFolder && folders.find(f => f.path === selectedFolder)?.embedded_count === 0 && (
                <div className="flex items-center justify-center py-2 bg-red-500/10 border-b border-red-500/20 text-red-500 text-xs shadow-sm font-medium animate-in slide-in-from-top-2">
                    <AlertCircle className="w-3.5 h-3.5 mr-2 stroke-2" />
                    <span>This folder is not embedded. Click the Sparkles icon in the sidebar to enable AI search.</span>
                </div>
            )}

            {/* AI Warning Banner: All Files Empty */}
            {aiEnabled && !selectedFolder && folders.length > 0 && folders.every(f => f.embedded_count === 0) && (
                 <div className="flex items-center justify-center py-2 bg-red-500/10 border-b border-red-500/20 text-red-500 text-xs shadow-sm font-medium animate-in slide-in-from-top-2">
                    <AlertCircle className="w-3.5 h-3.5 mr-2 stroke-2" />
                    <span>No embedded content found. AI Search will fall back to keywords. Embed folders individually to enable AI.</span>
                </div>
            )}

            {/* AI Info Banner */}
            {aiEnabled && searchQuery && results.length > 0 && (
                <div className="flex items-center justify-center py-2 bg-yellow-500/10 border-b border-yellow-500/20 text-yellow-500 text-xs shadow-sm">
                    <AlertCircle className="w-3 h-3 mr-2" />
                    <span>AI enabled: Showing only content-analyzed files. Disable AI to search all filename matches.</span>
                </div>
            )}

            {/* Main Content Areas */}
            <div className="flex-1 flex overflow-hidden">
                
                {/* Results List Area */}
                <div className={clsx(
                    "flex-1 overflow-auto p-4 content-container transition-all duration-300",
                    selectedResult ? "pr-0" : "" // Remove padding right if preview is showing to make them flush
                )}>
                    {renderContextMenu()}
                    {results.length === 0 && !isLoading && !searchQuery && (
                        <div className="flex flex-col items-center justify-center h-[60vh] text-text-muted select-none animate-fade-in">
                            <div className="w-16 h-16 bg-surface rounded-2xl flex items-center justify-center mb-6 shadow-glow">
                                <Command className="w-8 h-8 text-accent opacity-80" />
                            </div>
                            <h3 className="text-lg font-medium text-text-main mb-2 tracking-tight">Ready to Index</h3>
                            <p className="max-w-xs text-center text-sm opacity-60 leading-relaxed">
                                Search naturally. Try "invoice from last week" or "video of a cat".
                            </p>
                        </div>
                    )}

                    {results.length === 0 && !isLoading && searchQuery && (
                        <div className="flex flex-col items-center justify-center h-[50vh] text-text-muted animate-fade-in">
                            <div className="w-12 h-12 rounded-full bg-surface flex items-center justify-center mb-4">
                                <AlertCircle className="w-6 h-6 text-text-muted opacity-50" />
                            </div>
                            <p className="text-sm font-medium">No results found</p>
                            <p className="text-xs opacity-50 mt-1">Try broadening your search terms.</p>
                        </div>
                    )}

                    {isLoading && (
                        <div className="flex flex-col items-center justify-center h-[50vh] animate-fade-in">
                            <Loader2 className="w-8 h-8 animate-spin text-accent mb-4" />
                            <p className="text-xs text-text-muted font-mono tracking-widest uppercase">Processing...</p>
                        </div>
                    )}

                    {sortedResults.length > 0 && (
                        <div className="mx-auto pb-10 animate-slide-up h-full">
                            <div className="flex items-center justify-between mb-4 px-2">
                                 <div className="flex items-center gap-2">
                                    <span className="text-[10px] font-bold text-text-muted uppercase tracking-widest border-b-2 border-accent pb-1">
                                        Results
                                    </span>
                                    {sortBy !== 'score' && (
                                        <span className="text-[10px] text-text-muted opacity-50">
                                            sorted by {sortBy} ({sortOrder})
                                        </span>
                                    )}
                                 </div>
                                <span className="text-[10px] text-text-muted font-mono">
                                    {sortedResults.length} found
                                </span>
                            </div>
                            
                            <div className={clsx("grid gap-2", selectedResult ? "grid-cols-1" : "grid-cols-1 md:grid-cols-2 lg:grid-cols-3")}>
                                {sortedResults.map((res, idx) => (
                                    <div 
                                        key={res.id} 
                                        onClick={() => handleResultClick(res)}
                                        onDoubleClick={(e) => handleResultContextMenu(e, res)}
                                        onContextMenu={(e) => handleResultContextMenu(e, res)}
                                        className={clsx(
                                            "group border p-3 rounded-lg transition-all cursor-pointer relative overflow-hidden select-none",
                                            selectedResult?.id === res.id 
                                                ? "bg-accent/5 border-accent/40 shadow-[inset_2px_0_0_0_#FF5D5D]" 
                                                : "bg-surface hover:bg-surface-hover border-border-subtle hover:border-text-muted/20"
                                        )}
                                        style={{ animationDelay: `${idx * 50}ms` }}
                                    >
                                        {/* Content Layout */}
                                        <div className="flex items-center gap-4 z-10 relative">
                                            <div className={clsx(
                                                "w-10 h-10 p-2 rounded-md border transition-colors flex items-center justify-center overflow-hidden",
                                                selectedResult?.id === res.id ? "bg-accent/10 border-accent/30" : "bg-panel border-border-subtle group-hover:border-accent/30"
                                            )}>
                                                {getFileIcon(res.filename, res.path)}
                                            </div>
                                            
                                            <div className="flex-1 min-w-0">
                                                <div className="flex items-center justify-between">
                                                    <h3 className={clsx(
                                                        "font-medium text-sm truncate pr-4 transition-colors",
                                                        selectedResult?.id === res.id ? "text-accent" : "text-text-main group-hover:text-accent"
                                                    )} title={res.filename}>
                                                        {res.filename}
                                                    </h3>
                                                    <div className="flex items-center gap-2 shrink-0">
                                                        {aiEnabled && searchQuery && (
                                                            <span className={clsx(
                                                                "text-[10px] font-mono px-1.5 py-0.5 rounded border",
                                                                Math.round(res.score) > 70 
                                                                    ? "bg-accent/10 text-accent border-accent/20" 
                                                                    : "bg-panel text-text-muted border-border-subtle"
                                                            )}>
                                                                {Math.round(res.score)}%
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>
                                                
                                                <p className="text-[10px] text-text-muted font-mono truncate opacity-60" title={res.path}>
                                                    {res.path}
                                                </p>
                                            </div>
                                            {/* Chevron indicating selection availability */}
                                            {selectedResult?.id !== res.id && (
                                                <ChevronRight className="w-4 h-4 text-text-muted opacity-0 group-hover:opacity-50 transition-opacity" />
                                            )}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </div>

                {/* Preview Pane */}
                {results.length > 0 && selectedResult && (
                    <aside className="w-[45%] border-l border-border-subtle bg-canvas/50 backdrop-blur-sm flex flex-col h-full animate-fade-in shadow-xl z-10">
                         {/* Preview Header */}
                        <div className="h-10 border-b border-border-subtle flex items-center justify-between px-4 bg-panel/50">
                            <span className="text-[10px] font-bold text-text-muted uppercase tracking-wider">Preview</span>
                            <button 
                                onClick={() => setSelectedResult(null)}
                                className="text-text-muted hover:text-text-main p-1 hover:bg-surface rounded-sm transition-colors"
                            >
                                <X className="w-3 h-3" />
                            </button>
                        </div>
                        
                        {/* Preview Content */}
                        <div className="flex-1 overflow-hidden relative group">
                            {renderPreview()}
                        </div>

                        {/* Preview Footer / Metadata */}
                        <div className="p-4 border-t border-border-subtle bg-panel/30 text-xs font-mono text-text-muted space-y-2">
                             {aiEnabled && searchQuery && (
                                 <div className="flex justify-between">
                                    <span className="opacity-50">Score</span>
                                    <span className="text-accent">{Math.round(selectedResult.score)}%</span>
                                </div>
                             )}
                            <div className="flex justify-between">
                                <span className="opacity-50">Type</span>
                                <span>{selectedResult.filename.split('.').pop()?.toUpperCase() || 'FILE'}</span>
                            </div>
                            <div className="flex justify-between">
                                <span className="opacity-50">Modified</span>
                                <span>{new Date(selectedResult.modified_at * 1000).toLocaleDateString()}</span>
                            </div>
                             <div className="pt-2 mt-2 border-t border-border-subtle/50 text-center">
                                <span className="opacity-40 text-[10px]">Double click to open file</span>
                            </div>
                        </div>
                    </aside>
                )}
            </div>
        </main>
    );
};
