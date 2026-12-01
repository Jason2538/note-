import React, { useEffect, useState } from 'react';
import { getOrCreateSettings } from './db/database';
import { configureNativeStatusBar } from './utils/nativeBridge';
import { Dashboard } from './components/Dashboard/Dashboard';
import { SplitViewEditor } from './components/Editor/SplitViewEditor';

export function App() {
  const [activeNotebookId, setActiveNotebookId] = useState<string | null>(null);

  useEffect(() => {
    getOrCreateSettings().then((s) => {
      configureNativeStatusBar(s.theme === 'dark', activeNotebookId !== null);
    });
  }, [activeNotebookId]);

  if (activeNotebookId) {
    return (
      <SplitViewEditor
        notebookId={activeNotebookId}
        onBack={() => setActiveNotebookId(null)}
      />
    );
  }

  return <Dashboard onOpenNotebook={(id) => setActiveNotebookId(id)} />;
}

export default App;
