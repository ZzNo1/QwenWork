import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "@/test/common_setup";
import LanguageSwitcher from "./index";

// vi.hoisted ensures variables are initialized before vi.mock hoisting
const { mockChangeLanguage, mockUpdateLanguage, i18nState } = vi.hoisted(
  () => ({
    mockChangeLanguage: vi.fn(),
    mockUpdateLanguage: vi.fn().mockResolvedValue(undefined),
    // 可变的当前语言，用于覆盖「历史语言不在受支持列表里」的兜底分支
    i18nState: { currentLanguage: "en" },
  }),
);

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    i18n: {
      language: i18nState.currentLanguage,
      resolvedLanguage: i18nState.currentLanguage,
      changeLanguage: mockChangeLanguage,
    },
    t: (k: string) => k,
  }),
}));

vi.mock("@/api/modules/language", () => ({
  settingsApi: { updateLanguage: mockUpdateLanguage },
}));

vi.mock("@agentscope-ai/design", () => ({
  Dropdown: ({
    children,
    menu,
  }: {
    children: React.ReactNode;
    menu: { items: Array<{ key: string; label: string; onClick: () => void }> };
  }) => (
    <div>
      {children}
      <ul role="menu">
        {menu.items?.map((item) => (
          <li key={item.key} role="menuitem" onClick={item.onClick}>
            {item.label}
          </li>
        ))}
      </ul>
    </div>
  ),
}));

describe("LanguageSwitcher", () => {
  beforeEach(() => {
    localStorage.clear();
    i18nState.currentLanguage = "en";
  });
  afterEach(() => vi.clearAllMocks());

  it("renders the language switcher button", () => {
    renderWithProviders(<LanguageSwitcher />);
    expect(screen.getByRole("button")).toBeInTheDocument();
  });

  it("keeps an icon on the button for a language outside the supported list", () => {
    // 语言清单收敛为中/英后，历史选择过 ja 的用户在图标表里查不到图标，
    // 按钮必须仍有兜底图标，否则会渲染成一块空白
    i18nState.currentLanguage = "ja";
    renderWithProviders(<LanguageSwitcher />);
    expect(screen.getByRole("button").querySelector("svg")).toBeInTheDocument();
  });

  it("shows only the supported Chinese and English options", () => {
    renderWithProviders(<LanguageSwitcher />);
    expect(screen.getByText("English")).toBeInTheDocument();
    expect(screen.getByText("简体中文")).toBeInTheDocument();
    expect(screen.queryByText("日本語")).not.toBeInTheDocument();
    expect(screen.queryByText("Русский")).not.toBeInTheDocument();
    expect(screen.queryByText("Português (Brasil)")).not.toBeInTheDocument();
    expect(screen.queryByText("Bahasa Indonesia")).not.toBeInTheDocument();
    expect(screen.queryByText("Tiếng Việt")).not.toBeInTheDocument();
  });

  it("calls i18n.changeLanguage when a language option is clicked", async () => {
    const user = userEvent.setup();
    renderWithProviders(<LanguageSwitcher />);
    await user.click(screen.getByText("简体中文"));
    expect(mockChangeLanguage).toHaveBeenCalledWith("zh");
  });

  it("writes selected language to localStorage", async () => {
    const user = userEvent.setup();
    renderWithProviders(<LanguageSwitcher />);
    await user.click(screen.getByText("简体中文"));
    expect(localStorage.getItem("language")).toBe("zh");
  });

  it("calls settingsApi.updateLanguage after switching language", async () => {
    const user = userEvent.setup();
    renderWithProviders(<LanguageSwitcher />);
    await user.click(screen.getByText("English"));
    expect(mockUpdateLanguage).toHaveBeenCalledWith("en");
  });
});
