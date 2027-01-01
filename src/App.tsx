import { useEffect } from 'react';
import { ModMetaBar } from './components/layout/ModMetaBar';
import { ForgeWorkspace } from './components/forge/ForgeWorkspace';
import { SetBuilderWorkspace } from './components/set-builder/SetBuilderWorkspace';
import { ContentWorkspace } from './components/content/ContentWorkspace';
import { HandbookWorkspace } from './components/handbook/HandbookWorkspace';
import { CheckerWorkspace } from './components/checker/CheckerWorkspace';
import { setLang, t } from './core/i18n';
import { useForgeStore } from './store/useForgeStore';

export function App() {
  const activeTab = useForgeStore((s) => s.activeTab);
  const lang = useForgeStore((s) => s.lang);
  // Before any child renders, so every text of this pass uses the same language.
  setLang(lang);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = t(
      'Item Forge — Trình Tạo & Sửa Mod Vạn Kiếp Tu Tiên',
      'Item Forge — mod builder for Vạn Kiếp Tu Tiên',
    );
  }, [lang]);

  return (
    <div className="min-h-screen pb-14">
      <ModMetaBar />
      <main className="mx-auto max-w-7xl px-4 pt-5">
        {activeTab === 'forge' && <ForgeWorkspace />}
        {activeTab === 'set' && <SetBuilderWorkspace />}
        {activeTab === 'content' && <ContentWorkspace />}
        {activeTab === 'handbook' && <HandbookWorkspace />}
        {/* Stays mounted, so a finished report survives a look at another tab. */}
        <div hidden={activeTab !== 'checker'}>
          <CheckerWorkspace />
        </div>
      </main>
    </div>
  );
}

export default App;
