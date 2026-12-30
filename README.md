# GuYanTools 插件市场

在 GuYanTools 打开「插件 → 插件市场」，点击「检查更新」，选择插件查看详情和版本。核对来源和权限后安装，再从已安装页面启用。已经通过本地目录或 ZIP 安装的同 ID 插件可在详情里勾选切换到市场版。原文件和插件数据会保留，权限和 Worker 运行方式需要重新确认。

## 安装来源

| 项目 | 值 |
| --- | --- |
| 市场 ID | `sakurapole` |
| 分支 | `main` |
| 目录 | [catalog.json](https://raw.githubusercontent.com/Sakurapole/guyantools-plugin-marketplace/main/catalog.json) |
| 公开安装包 | [GitHub Releases](https://github.com/Sakurapole/guyantools-plugin-marketplace/releases) |
| Ed25519 公钥指纹（SHA-256） | `18b4c9c11a3c9f97c4c940ac86151701831819dba430bc2c0204e9e5ee0e2e3b` |

请使用支持市场 ZIP 的桌面端。旧客户端可在 Releases 选择对应 ID 和版本的 ZIP 手动安装。GitHub 自动生成的 Source code 压缩包不含插件运行文件。使用公钥信任功能前请通过独立渠道核实以上指纹。仅签名有效不会自动授予任何权限。

- Worker 插件通过宿主权限访问数据和服务。对需要网络、包内服务或原生核心的插件，请先阅读权限说明。
- Windows 原生窗口、原生核心和包内程序可使用当前用户的系统权限。确认发布者和用途后再授权。平台限制以详情中的 `platforms` 为准。
- 映线市场版使用原创无声示例。用户自选图片、视频、插件设置和服务凭据留在本机。
- 保留的 Bilibili Media 0.2.7 使用早期 HTML 入口，当前共享 Worker 宿主不支持这一版本。

## 维护与审查

使用 [GuYanTools](https://github.com/Sakurapole/GuYanTools) 工作区的 `marketplace:build`、`marketplace:publish` 和 `marketplace:verify` 构建、审核与验证发行批次。市场仓库存放目录、分项索引和版本清单。安装包位于带版本标签的 Release，源码由各自的项目维护。

提交新版本时提供固定的 HTTPS 仓库、标签、完整提交、生产清单、ZIP 下载地址、摘要和签名。升级需保留原版本，不能复用已发布版本号或更换同 ID 的仓库。请不要提交密钥、会话、应用数据、绝对路径或二进制文件。维护者审查后使用市场密钥签署最终目录。

```sh
node scripts/validate-catalog.mjs
CATALOG_VALIDATE_REMOTE=1 node scripts/validate-catalog.mjs
```

本地检查验证目录签名、每个版本的身份、权限与能力、平台、包签名及分项索引。远程检查额外逐个读取固定提交中的清单，并重新下载发行包比对 SHA-256。宿主安装检查在发布工作区执行。
