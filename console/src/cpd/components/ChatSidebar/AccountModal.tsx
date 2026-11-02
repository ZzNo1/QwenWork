import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, Divider, Form, Input, Modal, Popconfirm } from "antd";
import { RotateCw } from "lucide-react";
import { clearAuthToken } from "@/api/config";
import { authApi } from "@/api/modules/auth";
import { hubApi } from "@/api/modules/hub";
import { useAppMessage } from "@/hooks/useAppMessage";
import styles from "./index.module.less";

export interface AccountModalProps {
  open: boolean;
  onClose: () => void;
  /** hub 模式：仅改密码 + 运行时重启入口（不展示用户名/当前密码表单） */
  hubMode: boolean;
  hubUsername: string;
}

/**
 * 账号设置弹窗（自旧 Sidebar 原样迁移表单与提交逻辑，行为不变）。
 * 保存成功后清理 token 并跳转登录页（沿用旧行为）。
 */
export default function AccountModal({
  open,
  onClose,
  hubMode,
  hubUsername,
}: AccountModalProps) {
  const { t } = useTranslation();
  const { message } = useAppMessage();
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const [runtimeRestarting, setRuntimeRestarting] = useState(false);

  // 打开时重置表单（等 Form 挂载后执行，避免 destroyOnHidden 下的实例未连接警告）
  useEffect(() => {
    if (open) form.resetFields();
  }, [form, open]);

  const handleUpdateProfile = async (values: {
    currentPassword?: string;
    newUsername?: string;
    newPassword?: string;
  }) => {
    const trimmedUsername = values.newUsername?.trim() || undefined;
    const trimmedPassword = values.newPassword?.trim() || undefined;

    if (values.newPassword && !trimmedPassword) {
      message.error(t("account.passwordEmpty"));
      return;
    }
    if (values.newUsername && !trimmedUsername) {
      message.error(t("account.usernameEmpty"));
      return;
    }
    if (!hubMode && !trimmedUsername && !trimmedPassword) {
      message.warning(t("account.nothingToUpdate"));
      return;
    }

    setLoading(true);
    try {
      if (hubMode) {
        if (!trimmedPassword) {
          message.warning(t("account.passwordRequired"));
          return;
        }
        await hubApi.changePassword(trimmedPassword);
      } else {
        await authApi.updateProfile(
          values.currentPassword || "",
          trimmedUsername,
          trimmedPassword,
        );
      }
      message.success(t("account.updateSuccess"));
      onClose();
      form.resetFields();
      clearAuthToken();
      window.location.href = "/login";
    } catch (err: unknown) {
      const raw = err instanceof Error ? err.message : "";
      let msg = t("account.updateFailed");
      if (raw.includes("password is incorrect")) {
        msg = t("account.wrongPassword");
      } else if (raw.includes("Nothing to update")) {
        msg = t("account.nothingToUpdate");
      } else if (raw.includes("cannot be empty")) {
        msg = t("account.nothingToUpdate");
      } else if (raw) {
        msg = raw;
      }
      message.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleRestartRuntime = async () => {
    setRuntimeRestarting(true);
    try {
      await hubApi.restartOwnRuntime();
      message.success(t("account.runtimeRestartSuccess"));
      window.location.reload();
    } catch (error: unknown) {
      message.error(
        error instanceof Error
          ? error.message
          : t("account.runtimeRestartFailed"),
      );
    } finally {
      setRuntimeRestarting(false);
    }
  };

  return (
    <Modal
      open={open}
      onCancel={onClose}
      title={t("account.title")}
      footer={null}
      destroyOnHidden
      centered
    >
      <Form form={form} layout="vertical" onFinish={handleUpdateProfile}>
        {hubMode ? (
          <div className={styles.sbAccountIdentity}>
            <span>{t("account.username")}</span>
            <strong>{hubUsername}</strong>
          </div>
        ) : (
          <>
            <Form.Item
              name="currentPassword"
              label={t("account.currentPassword")}
              rules={[
                {
                  required: true,
                  message: t("account.currentPasswordRequired"),
                },
              ]}
            >
              <Input.Password />
            </Form.Item>
            <Form.Item name="newUsername" label={t("account.newUsername")}>
              <Input placeholder={t("account.newUsernamePlaceholder")} />
            </Form.Item>
          </>
        )}
        <Form.Item
          name="newPassword"
          label={t("account.newPassword")}
          rules={
            hubMode
              ? [
                  { required: true, message: t("account.passwordRequired") },
                  { min: 8, message: t("hub.validation.passwordMin") },
                ]
              : undefined
          }
        >
          <Input.Password
            placeholder={t(
              hubMode
                ? "account.hubPasswordPlaceholder"
                : "account.newPasswordPlaceholder",
            )}
          />
        </Form.Item>
        <Form.Item
          name="confirmPassword"
          label={t("account.confirmPassword")}
          dependencies={["newPassword"]}
          rules={[
            ({ getFieldValue }) => ({
              validator(_, value) {
                if (!value && !getFieldValue("newPassword")) {
                  return Promise.resolve();
                }
                if (value === getFieldValue("newPassword")) {
                  return Promise.resolve();
                }
                return Promise.reject(new Error(t("account.passwordMismatch")));
              },
            }),
          ]}
        >
          <Input.Password
            placeholder={t("account.confirmPasswordPlaceholder")}
          />
        </Form.Item>
        <Form.Item>
          <Button type="primary" htmlType="submit" loading={loading} block>
            {t("account.save")}
          </Button>
        </Form.Item>
        {hubMode && (
          <div className={styles.sbRuntimeRecovery}>
            <Divider />
            <strong>{t("account.runtimeTitle")}</strong>
            <p>{t("account.runtimeDescription")}</p>
            <Popconfirm
              title={t("account.runtimeRestartConfirmTitle")}
              description={t("account.runtimeRestartConfirmDescription")}
              onConfirm={handleRestartRuntime}
              okText={t("account.runtimeRestart")}
              cancelText={t("common.cancel")}
            >
              <Button
                icon={<RotateCw size={16} />}
                loading={runtimeRestarting}
                block
              >
                {t("account.runtimeRestart")}
              </Button>
            </Popconfirm>
          </div>
        )}
      </Form>
    </Modal>
  );
}
