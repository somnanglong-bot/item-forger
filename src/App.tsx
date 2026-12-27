import { ModMetaBar } from './components/layout/ModMetaBar';
import { ForgeWorkspace } from './components/forge/ForgeWorkspace';
import { SetBuilderWorkspace } from './components/set-builder/SetBuilderWorkspace';
import { CheckerWorkspace } from './components/checker/CheckerWorkspace';
import { useForgeStore } from './store/useForgeStore';

export function App() {
  const activeTab = useForgeStore((s) => s.activeTab);

  return (
    <div className="min-h-screen pb-14">
      <ModMetaBar />
      <main className="mx-auto max-w-7xl px-4 pt-5">
        {activeTab === 'forge' && <ForgeWorkspace />}
        {activeTab === 'set' && <SetBuilderWorkspace />}
        {activeTab === 'checker' && <CheckerWorkspace />}
      </main>
    </div>
  );
}

export default App;
