import { useSearchParams } from "react-router-dom";
import { MarketplaceHeader } from "./components/MarketplaceHeader";
import AppCenterPage from "../AppCenter";
import PluginManagerPage from "../Settings/PluginManager";
import { InstallQueuePanel, MarketPanel } from "../Settings/Market/MarketPanel";
import {
  useMarketInstall,
  type InstallTarget,
  type MarketInstallController,
} from "../Settings/Market/useMarketInstall";
import { useAgentStore } from "../../stores/agentStore";
import styles from "./index.module.less";

function getSkillMarketTarget(value: string | null): InstallTarget {
  return value === "pool" ? "pool" : "workspace";
}

function SkillMarketplace({
  installTarget,
  install,
}: {
  installTarget: InstallTarget;
  install: MarketInstallController;
}) {
  return (
    <div className={styles.page}>
      {/* [ZzNo1|2026-11-09] 用户裁决：暂时只提供 Skills，隐藏 应用/插件/Skills 分段切换器 */}
      <MarketplaceHeader activeSection="skills" showSectionSwitch={false} />
      <MarketPanel installTarget={installTarget} install={install} />
    </div>
  );
}

export default function MarketplacePage() {
  const [searchParams] = useSearchParams();
  // [ZzNo1|2026-11-09] 原因：用户裁决扩展页暂时只提供 Skills 能力
  // 概述：无 tab 参数时默认进入 Skills（原默认 Apps），显式 ?tab=plugins/apps 仍可直达
  const tab = searchParams.get("tab") ?? "skills";
  const selectedAgent = useAgentStore((state) => state.selectedAgent);
  const install = useMarketInstall({ selectedAgent });

  let content = <AppCenterPage />;
  if (tab === "plugins") {
    content = <PluginManagerPage />;
  } else if (tab === "skills") {
    content = (
      <SkillMarketplace
        installTarget={getSkillMarketTarget(searchParams.get("target"))}
        install={install}
      />
    );
  }

  return (
    <>
      {content}
      {install.queue.length > 0 && (
        <InstallQueuePanel
          queue={install.queue}
          onClearCompleted={install.clearFinished}
          onCancel={install.cancel}
          onRetry={install.retry}
        />
      )}
    </>
  );
}
