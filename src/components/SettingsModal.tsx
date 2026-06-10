import React, { useState } from 'react';
import { useStore } from '../store';
import { X, Key, ShieldCheck, Trash2, AlertTriangle } from 'lucide-react';

export const SettingsModal = () => {
    const { setSettingsOpen, setApiKey, clearDatabase } = useStore();
    const [key, setKey] = useState('');
    const [isClearing, setIsClearing] = useState(false);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (key.trim()) {
            await setApiKey(key.trim());
            setSettingsOpen(false);
        }
    };

    const handleClear = async () => {
        if (window.confirm('Are you sure you want to clear the entire database? This cannot be undone.')) {
            setIsClearing(true);
            try {
                await clearDatabase();
                alert('Database cleared successfully.');
                setSettingsOpen(false);
            } catch (err) {
                console.error(err);
                alert('Failed to clear database.');
            } finally {
                setIsClearing(false);
            }
        }
    };

    return (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-fade-in">
            <div className="bg-panel border border-border-subtle rounded-lg w-full max-w-md p-6 shadow-2xl relative animate-slide-up overflow-hidden">
                <button 
                    onClick={() => setSettingsOpen(false)} 
                    className="absolute top-4 right-4 text-text-muted hover:text-text-main transition-colors p-1 hover:bg-surface rounded"
                >
                    <X className="w-4 h-4" />
                </button>
                
                <div className="flex items-center gap-3 mb-6">
                    <div className="w-10 h-10 rounded-lg bg-surface flex items-center justify-center border border-border-subtle">
                        <Key className="w-5 h-5 text-accent" />
                    </div>
                    <div>
                        <h2 className="text-lg font-bold text-text-main tracking-tight">Configuration</h2>
                        <p className="text-xs text-text-muted">Manage your API connections & data</p>
                    </div>
                </div>
                
                <div className="space-y-6">
                    <form onSubmit={handleSubmit}>
                        <label className="block text-xs font-semibold uppercase tracking-wider text-text-muted mb-2">
                            Gemini API Key
                        </label>
                        <div className="relative group mb-2">
                            <input
                                type="password"
                                value={key}
                                onChange={(e) => setKey(e.target.value)}
                                placeholder="sk-..."
                                className="w-full bg-surface border border-border-subtle rounded-md px-3 py-2 text-sm text-text-main focus:border-accent focus:ring-1 focus:ring-accent/50 outline-none transition-all placeholder-text-muted/30 font-mono"
                                autoFocus
                            />
                            <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none opacity-0 group-focus-within:opacity-100 transition-opacity">
                                <ShieldCheck className="w-4 h-4 text-accent" />
                            </div>
                        </div>
                        <p className="text-[10px] text-text-muted leading-relaxed opacity-70 mb-4">
                            Your key is stored locally and never sent to our servers.
                        </p>
                        
                        <button 
                            type="submit"
                            disabled={!key.trim()}
                            className="w-full bg-accent hover:bg-accent-hover text-white font-medium text-sm py-2.5 rounded-md transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed active:scale-[0.98]"
                        >
                            Save API Key
                        </button>
                    </form>

                    <div className="pt-6 border-t border-border-subtle">
                        <div className="flex items-center gap-2 mb-4 text-red-500/80">
                            <AlertTriangle className="w-4 h-4" />
                            <span className="text-xs font-semibold uppercase tracking-wider">Danger Zone</span>
                        </div>
                        
                        <button 
                            type="button"
                            onClick={handleClear}
                            disabled={isClearing}
                            className="w-full bg-red-500/10 hover:bg-red-500/20 text-red-500 border border-red-500/20 font-medium text-sm py-2.5 rounded-md transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                        >
                            <Trash2 className="w-4 h-4" />
                            {isClearing ? 'Clearing...' : 'Clear Database & Reset Index'}
                        </button>
                        <p className="mt-2 text-[10px] text-text-muted text-center opacity-70">
                            Removes all indexed files and embeddings.
                        </p>
                    </div>
                </div>
            </div>
        </div>
    );
};
