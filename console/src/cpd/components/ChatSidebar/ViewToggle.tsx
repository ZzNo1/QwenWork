import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Dropdown } from "antd";
import type { MenuProps } from "antd";
import { Check, Folder, List, ListFilter } from "lucide-react";
import type { SidebarViewMode } from "@/cpd/hooks/useSidebarViewPreference";
import styles from "./index.module.less";

export interface ViewToggleProps {
  viewMode: SidebarViewMode;
  onChange: (mode: SidebarViewMode) => void;
}

/**
 * 会话视图切换（SPEC §3.8 / D7）：
 * 分区标题行末的 list-filter 图标钮，点击展开下拉（小标题「视图」+ 列表视图 / 目录视图），
 * 当前项右侧品牌紫勾选；选中当前视图不触发重渲染。
 * 按钮带 aria-haspopup / aria-label / aria-expanded（SPEC §8 无障碍）；
 * antd Dropdown 不代理触发器的 aria-expanded，借 onOpenChange 镜像开合状态
 * （保持非受控，菜单点击 / 外点关闭行为不变）。
 *
 * 2026-10-30 用户裁决：下拉顶部加分组小标题「视图」（对齐参考图），
 * 选项文案「工作目录视图」改为「目录视图」；分组用 antd `type: "group"` 实现，
 * 不改变选择逻辑（onClick key 仍为 list / dir）。
 */
export default function ViewToggle({ viewMode, onChange }: ViewToggleProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);

  const renderItemLabel = (label: string, active: boolean) => (
    <span className={styles.sbViewItem}>
      {label}
      {active && <Check size={14} className={styles.sbViewCheck} />}
    </span>
  );

  const items: MenuProps["items"] = [
    {
      type: "group",
      label: t("cpd.sidebar.viewMenuTitle", "View"),
      children: [
        {
          key: "list",
          icon: <List size={16} />,
          label: renderItemLabel(
            t("cpd.sidebar.listView", "List view"),
            viewMode === "list",
          ),
        },
        {
          key: "dir",
          icon: <Folder size={16} />,
          label: renderItemLabel(
            t("cpd.sidebar.projectView", "Directory view"),
            viewMode === "dir",
          ),
        },
      ],
    },
  ];

  const handleMenuClick: MenuProps["onClick"] = ({ key }) => {
    if (key === viewMode) return;
    onChange(key as SidebarViewMode);
  };

  return (
    <Dropdown
      trigger={["click"]}
      placement="bottomRight"
      rootClassName={styles.sbViewMenu}
      onOpenChange={setOpen}
      menu={{ items, onClick: handleMenuClick }}
    >
      <button
        type="button"
        className={styles.sbViewBtn}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={t("cpd.sidebar.switchView", "Switch session view")}
        title={t("cpd.sidebar.switchView", "Switch session view")}
      >
        <ListFilter size={14} />
      </button>
    </Dropdown>
  );
}
