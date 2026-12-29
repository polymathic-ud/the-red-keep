import React, { useState } from 'react';
import { VaultProvider, useVault } from './state/VaultContext';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { ThroneHall } from './components/ThroneHall';
import { CodexEditor } from './components/CodexEditor';
import { OracleChat } from './components/OracleChat';
import { SmallCouncil } from './components/SmallCouncil';
import { WarTable } from './components/WarTable';
import { ArchiveForge } from './components/ArchiveForge';
import { CommandPalette } from './components/CommandPalette';
import { QuickCapture } from './components/QuickCapture';
import { SettingsModal } from './components/SettingsModal';
import { SectorPromptModal } from './components/SectorPromptModal';
import { MisplacedAuditModal } from './components/MisplacedAuditModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ThroneCrest } from './components/Icons';

function RedKeepShell() {
  const { ready, activeView, zenMode, toast } = useVault();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  if (!ready) {
    return (
      <div style={{ height: '100vh', display: 'grid', placeItems: 'center', background: 'var(--bg-abyss)' }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14 }}>
          <ThroneCrest size={42} color="#c89b5a" />
          <div style={{ fontFamily: 'var(--font-display)', letterSpacing: '0.18em', fontSize: 13, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>
            Opening the Red Keep…
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={`rk-shell ${sidebarCollapsed || zenMode ? 'sidebar-collapsed' : ''}`}>
      <Sidebar mobileOpen={mobileOpen} onCloseMobile={() => setMobileOpen(false)} />
      <div className="rk-main">
        <TopBar
          sidebarCollapsed={sidebarCollapsed}
          onToggleSidebar={() => {
            if (window.innerWidth <= 820) setMobileOpen((v) => !v);
            else setSidebarCollapsed((v) => !v);
          }}
        />
        <div className="rk-stage">
          <ErrorBoundary key={activeView}>
            {activeView === 'throne' && <ThroneHall />}
            {activeView === 'codex' && <CodexEditor />}
            {activeView === 'oracle' && <OracleChat />}
            {activeView === 'council' && <SmallCouncil />}
            {activeView === 'wartable' && <WarTable />}
            {activeView === 'archive' && <ArchiveForge />}
          </ErrorBoundary>
        </div>
      </div>

      <CommandPalette />
      <QuickCapture />
      <SettingsModal />
      <SectorPromptModal />
      <MisplacedAuditModal />

      {toast && (
        <div key={toast.id} className="rk-toast" role="status">
          <span className="rk-domain-dot" style={{ background: toast.tone === 'warn' ? '#d4a359' : '#c4453d' }} />
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <VaultProvider>
      <RedKeepShell />
    </VaultProvider>
  );
}
