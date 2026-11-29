# 香港薪俸税与税后工资计算器

繁体中文静态网站，用来对照香港薪俸税和税后工资。第一个支持的课税年度是 **2026/27**。

计算结果只供参考，不构成税务意见。薪金和税务资料只在访客自己的浏览器里处理，不会上传到服务器，也不会发给分析工具或第三方。课税年度 **2026/27** 的计算在 `tax-2026-27.js`，页面文案是繁体中文。

部署目标是 Cloudflare Pages 上的纯静态站点，不使用 Cloudflare Functions，也不使用 Vercel。

## 本地打开

不需要安装依赖，也不需要构建。

在仓库根目录执行：

```bash
python3 -m http.server 8080
```

然后用浏览器打开 <http://localhost:8080>。

也可以直接用浏览器打开根目录的 `index.html`。

核对计算：

```bash
node --test tax-2026-27.test.js
```

测试对照税务局单张和宪报后的 2026/27 款额。测试不需要安装依赖。

## Cloudflare Pages

在 Cloudflare 控制台新建 Pages 项目，连接到 GitHub 仓库 `wuwud2023/hk-salaries-tax`。

| 设置 | 值 |
| --- | --- |
| 生产分支（Production branch） | `main` |
| 框架预设（Framework preset） | `None` |
| 构建命令（Build command） | 留空 |
| 构建输出目录（Build output directory） | `/` |

站点文件在仓库根目录，包括 `index.html`。根目录保持默认，不要改到子目录。不要填写构建命令，也不要加入构建工具。如果控制台不允许构建命令留空，就填 `exit 0`，输出目录仍然是 `/`。

不要启用 Cloudflare Functions。不要添加 `functions/` 目录或 `_worker.js`。

本阶段不要绑定自定义域名，使用 Pages 分配的 `*.pages.dev` 地址即可。不要加入 Google AdSense 或任何统计脚本。
