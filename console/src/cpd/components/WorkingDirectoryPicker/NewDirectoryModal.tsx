import { Input, Modal } from "antd";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { projectDirectoryApi } from "@/api/modules/projectDirectory";
import styles from "./index.module.less";

export interface NewDirectoryModalProps {
  open: boolean;
  existingNames: string[];
  onCancel: () => void;
  onCreated: (directory: { path: string; name: string }) => void;
}

/** 新建工作目录：前端先做非空与重名预检，再以 activate=false 创建。 */
export default function NewDirectoryModal({
  open,
  existingNames,
  onCancel,
  onCreated,
}: NewDirectoryModalProps) {
  const { t } = useTranslation();
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName("");
    setError(null);
    setIsCreating(false);
  }, [open]);

  const handleCancel = () => {
    if (isCreating) return;
    setName("");
    setError(null);
    onCancel();
  };

  const handleCreate = async () => {
    if (isCreating) return;
    const normalized = name.trim();
    if (!normalized) {
      setError(t("cpd.workingDirectoryPicker.emptyDirectoryName"));
      return;
    }
    if (
      existingNames.some(
        (existing) => existing.toLowerCase() === normalized.toLowerCase(),
      )
    ) {
      setError(t("cpd.workingDirectoryPicker.duplicateDirectoryName"));
      return;
    }

    setIsCreating(true);
    setError(null);
    try {
      const created = await projectDirectoryApi.create(normalized, false);
      onCreated(created);
      setName("");
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : t("cpd.workingDirectoryPicker.createFailed"),
      );
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <Modal
      cancelText={t("common.cancel")}
      closable={!isCreating}
      confirmLoading={isCreating}
      maskClosable={!isCreating}
      okText={t("common.create")}
      onCancel={handleCancel}
      onOk={() => void handleCreate()}
      open={open}
      title={t("cpd.workingDirectoryPicker.newDirectoryTitle")}
    >
      <div className={styles.modalBody}>
        <p className={styles.modalHint}>
          {t("cpd.workingDirectoryPicker.newDirectoryHint")}
        </p>
        <Input
          aria-label={t("cpd.workingDirectoryPicker.directoryNamePlaceholder")}
          autoFocus
          onChange={(event) => {
            setName(event.target.value);
            setError(null);
          }}
          onPressEnter={() => void handleCreate()}
          placeholder={t("cpd.workingDirectoryPicker.directoryNamePlaceholder")}
          value={name}
        />
        {error && (
          <div className={styles.modalError} role="alert">
            {error}
          </div>
        )}
      </div>
    </Modal>
  );
}
