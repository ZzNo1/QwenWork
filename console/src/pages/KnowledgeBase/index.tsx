import { Library } from "lucide-react";
import PlaceholderPage from "@/cpd/components/PlaceholderPage";

/**
 * 知识库页（占位，2026-11-03 用户裁决）：
 * 入口先落地，页面功能后续以插件形式接入 —— 接管时替换本模块即可。
 */
export default function KnowledgeBasePage() {
  return (
    <PlaceholderPage
      icon={Library}
      titleKey="nav.knowledgeBase"
      defaultTitle="知识库"
    />
  );
}
