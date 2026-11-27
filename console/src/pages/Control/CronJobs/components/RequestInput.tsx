import { useEffect, useRef, useState } from "react";
import { Input } from "@agentscope-ai/design";
import { Segmented } from "antd";
import { useTranslation } from "react-i18next";
import { useAppMessage } from "@/hooks/useAppMessage";
import { readText, wrapRequestText } from "./constants";
import styles from "../index.module.less";

interface RequestInputProps {
  value?: string;
  onChange?: (value: string) => void;
  id?: string;
}

export function RequestInput({ value = "", onChange, id }: RequestInputProps) {
  const { t } = useTranslation();
  const { message } = useAppMessage();
  // [ZzNo1|2026-11-27] 原因：文本/JSON 模式不持久化（后端 CronJob 契约无
  // 模式字段），此前按「可无损解包→文本模式」派生导致单文本任务每次编辑
  // 都以文本模式打开，与用户预期（请求内容进来应是 JSON 模式）不符。
  // 概述：初始与外部重置一律进 JSON 模式（Segmented 同步选中 JSON）；组件
  // 自身 emit 更新不触发重置（lastValue 已同步），用户切到文本模式后不会
  // 被拉回。
  const [jsonMode, setJsonMode] = useState(true);
  const [text, setText] = useState(() => readText(value) ?? "");
  const [jsonDraft, setJsonDraft] = useState(value);
  const lastValue = useRef(value);

  // Form resets, task edits and templates can replace the input externally.
  useEffect(() => {
    if (value === lastValue.current) return;
    lastValue.current = value;
    const plainText = readText(value);
    setText(plainText ?? "");
    setJsonDraft(value);
    setJsonMode(true);
  }, [value]);

  const emit = (next: string) => {
    lastValue.current = next;
    onChange?.(next);
  };

  const toggleMode = () => {
    if (jsonMode) {
      const plainText = readText(jsonDraft);
      // 无法无损解包（高级结构或格式错误）时阻止切换：切换会把手头的
      // JSON 降级成旧文本并覆盖表单值，自动保存后高级配置即丢失。
      if (jsonDraft.trim() && plainText === null) {
        message.warning({
          key: "request-mode-blocked",
          content: t("cpd.cronDrawer.cannotSwitchToText"),
        });
        return;
      }
      setText(plainText ?? "");
      emit(plainText?.trim() ? wrapRequestText(plainText) : "");
    } else {
      // 只从当前文本派生 JSON，不回填旧草稿：旧草稿可能来自被放弃的
      // 编辑轮次；空文本时保持空值，由 placeholder 骨架引导输入。
      const nextJson = text.trim() ? wrapRequestText(text) : "";
      setJsonDraft(nextJson);
      emit(nextJson);
    }
    setJsonMode(!jsonMode);
  };

  return (
    <div>
      <Input.TextArea
        id={id}
        rows={6}
        value={jsonMode ? jsonDraft : text}
        placeholder={
          jsonMode
            ? t("cpd.cronDrawer.requestJsonPlaceholder")
            : t("cronJobs.requestTextPlaceholder")
        }
        style={{
          height: 160,
          minHeight: 160,
          maxHeight: 160,
          resize: "none",
          overflowY: "auto",
          fontSize: 14,
          ...(jsonMode ? { fontFamily: "monospace" } : {}),
        }}
        onChange={(event) => {
          const next = event.target.value;
          if (jsonMode) {
            setJsonDraft(next);
            emit(next);
          } else {
            setText(next);
            const wrapped = next.trim() ? wrapRequestText(next) : "";
            setJsonDraft(wrapped);
            emit(wrapped);
          }
        }}
      />
      <div className={styles.requestInputMode}>
        {/* [ZzNo1|2026-11-27] 原因：旧的单一按钮显示的是「目标模式」文字，
        用户误以为当前格式就是按钮文字；且需与设计规范对齐（JSON 为主、默认
        尺寸、8px 圆角）。概述：Segmented 双选项滑块，JSON 模式在左、文本模
        式在右，滑块停留位即当前模式；去掉 size="small" 用默认 32px 高，8px
        圆角在 index.module.less 内提权覆盖（.jobEditor 统一定了 14px）；切
        换复用 toggleMode（JSON 不可无损解包时阻止并提示，滑块不动）。 */}
        <Segmented
          value={jsonMode ? "json" : "text"}
          options={[
            { value: "json", label: t("cronJobs.jsonMode") },
            { value: "text", label: t("cronJobs.textMode") },
          ]}
          onChange={(next) => {
            if (next === (jsonMode ? "json" : "text")) return;
            toggleMode();
          }}
        />
      </div>
    </div>
  );
}
