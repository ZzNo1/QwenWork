import { useEffect, useState } from "react";
import { getApiToken } from "@/api/config";
import { authApi } from "@/api/modules/auth";
import { hubApi } from "@/api/modules/hub";
import { DEFAULT_AVATAR, useLocalAvatar } from "@/stores/localAvatarStore";

/**
 * 侧边栏身份态（迁移自旧 Sidebar 的 auth 逻辑，行为不变）：
 * auth 状态 + 本地头像，并监听 qwenpaw:auth-changed 重新加载头像。
 * hub 模式下额外读取管理员角色与用户名（侧栏管理员入口 / 账号弹窗使用）。
 */
export function useSidebarAuth() {
  const localAvatar = useLocalAvatar((state) =>
    state.selected ? state.images[state.selected] : undefined,
  );
  const [authEnabled, setAuthEnabled] = useState(false);
  const [hubAdmin, setHubAdmin] = useState(false);
  const [hubUsername, setHubUsername] = useState("");
  const [authUsername, setAuthUsername] = useState("");

  useEffect(() => {
    const reload = () => {
      useLocalAvatar.getState().reset();
      if (getApiToken()) {
        void useLocalAvatar
          .getState()
          .load()
          .catch(() => {});
      }
    };
    void useLocalAvatar
      .getState()
      .load()
      .catch(() => {});
    window.addEventListener("qwenpaw:auth-changed", reload);
    return () => window.removeEventListener("qwenpaw:auth-changed", reload);
  }, []);

  useEffect(() => {
    authApi
      .getStatus()
      .then(async (res) => {
        setAuthEnabled(res.enabled);
        if (res.mode === "hub") {
          const user = await hubApi.me();
          setHubAdmin(user.role === "admin");
          setHubUsername(user.username);
          setAuthUsername(user.username);
        } else if (res.enabled) {
          const user = await authApi.getCurrentUser();
          setAuthUsername(user.username);
        }
      })
      .catch(() => {
        // 身份信息读取失败时保持本地模式展示（与旧行为一致）
      });
  }, []);

  return {
    authEnabled,
    hubAdmin,
    hubUsername,
    authUsername,
    localAvatar: localAvatar ?? DEFAULT_AVATAR,
  };
}
