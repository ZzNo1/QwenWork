import type { ReactNode } from "react";
import styles from "./index.module.less";

interface ComposerMetaRowProps {
  /** 左侧内容：工作目录选择器。 */
  leading?: ReactNode;
  /** 右侧内容：模型选择器。 */
  trailing?: ReactNode;
}

/** composer 输入框下方元信息行：左工作目录、右模型选择器，无边框。 */
export default function ComposerMetaRow({
  leading,
  trailing,
}: ComposerMetaRowProps) {
  if (!leading && !trailing) return null;

  return (
    <div className={styles.row}>
      <div className={styles.leading}>{leading}</div>
      {trailing ? <div className={styles.trailing}>{trailing}</div> : null}
    </div>
  );
}
