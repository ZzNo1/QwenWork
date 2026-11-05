import { FolderKanban } from "lucide-react";
import PlaceholderPage from "@/cpd/components/PlaceholderPage";

/**
 * 项目页（占位，2026-11-03 用户裁决）：
 * 入口先落地，页面功能后续以插件形式接入 —— 接管时替换本模块即可。
 */
export default function ProjectsPage() {
  return (
    <PlaceholderPage
      icon={FolderKanban}
      titleKey="nav.projects"
      defaultTitle="项目"
    />
  );
}
