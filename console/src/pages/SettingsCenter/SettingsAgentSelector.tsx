/**
 * SettingsAgentSelector — 设置侧边栏「默认智能体」选择器。
 *
 * 变更记录：
 * - [ZzNo1|2026-10-29] 原因：手测反馈 v1.3 概述：选项精简为图标+名称（去状态点与 backend 小字），
 *   图标 16px/1.75 与侧栏菜单项同规格，保证与菜单图标同一垂直线
 */
import { Select } from "antd";
import { Bot } from "lucide-react";
import { useEffect, useMemo } from "react";
import { useTranslation } from "react-i18next";

import { useAgentStore } from "@/stores/agentStore";
import { getAgentDisplayName } from "@/utils/agentDisplayName";
import { isAgentAvailableInChat } from "@/utils/agentVisibility";
import styles from "./index.module.less";

export default function SettingsAgentSelector() {
  const { t } = useTranslation();
  const { selectedAgent, agents, setSelectedAgent, refreshAgents } =
    useAgentStore();
  const availableAgents = useMemo(
    () =>
      agents.filter((agent) => agent.enabled && isAgentAvailableInChat(agent)),
    [agents],
  );

  useEffect(() => {
    if (agents.length === 0) void refreshAgents().catch(() => {});
  }, [agents.length, refreshAgents]);

  return (
    <div className={styles.settingsAgentSelector}>
      <Select
        aria-label={t("agent.selectAgent")}
        className={styles.settingsAgentSelect}
        value={selectedAgent}
        onChange={(agentId) => setSelectedAgent(agentId)}
        options={availableAgents.map((agent) => ({
          value: agent.id,
          label: getAgentDisplayName(agent, t),
        }))}
        labelRender={({ label }) => (
          <span className={styles.settingsAgentOptionIdentity}>
            <Bot size={16} strokeWidth={1.75} />
            <span>{label}</span>
          </span>
        )}
        optionRender={({ label }) => (
          <span className={styles.settingsAgentOptionIdentity}>
            <Bot size={16} strokeWidth={1.75} />
            <span>{label}</span>
          </span>
        )}
      />
    </div>
  );
}
