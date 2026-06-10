import { useEffect } from 'react';
import { Sidebar } from './components/Sidebar';
import { Dashboard } from './components/Dashboard';
import { SettingsModal } from './components/SettingsModal';
import { useStore } from './store';
import { indexService } from './services/IndexService';
import './index.css';

function App() {
  const isSettingsOpen = useStore((s) => s.isSettingsOpen);
  const setProgress = useStore((s) => s.setProgress);

  useEffect(() => {
    let unlisten: (() => void) | undefined;

    const setupListener = async () => {
      unlisten = await indexService.onProgress((data) => {
        // data has { path, status, total (percent) }
        if (data.status === 'idle' || data.path === 'Done') {
            setProgress('', 0);
        } else {
            setProgress(`${data.status}: ${data.path}`, data.total);
        }
      });
    };

    setupListener();

    return () => {
      if (unlisten) unlisten();
    };
  }, [setProgress]);

  return (
    <div className="flex h-screen w-screen bg-canvas text-text-main overflow-hidden font-sans relative selection:bg-accent selection:text-white">
      <Sidebar />
      <Dashboard />
      {isSettingsOpen && <SettingsModal />}
    </div>
  );
}

export default App;
