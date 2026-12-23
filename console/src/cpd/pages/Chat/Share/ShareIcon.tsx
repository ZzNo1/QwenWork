import React from "react";

interface ShareIconProps {
  className?: string;
  style?: React.CSSProperties;
}

/**
 * 分享图标（SVG）— 匹配设计稿中的箭头样式：
 * 从底部向左上方弯曲出发，指向右上角。
 */
export const ShareIcon: React.FC<ShareIconProps> = ({ className, style }) => (
  <svg
    className={className}
    style={style}
    width="1em"
    height="1em"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    {/* 箭头主体：从底部出发，向右上方弯曲 */}
    <path d="M18 8c-2.5-3-6.5-3.5-9.5-1.5C5.5 8.5 4.5 12 5.5 15" />
    {/* 箭头头部：指向右上角 */}
    <path d="M18 4v4h-4" />
  </svg>
);
