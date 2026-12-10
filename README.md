# Personal POS & Inventory System（个人 POS 与进销存系统）

支持 **中文 / English / ភាសាខ្មែរ（柬文）** 三语切换与 **USD / KHR（瑞尔）** 实时折算，零第三方依赖、100% 免费。

## 使用方式

### 方式一：免费托管到 GitHub Pages（推荐，手机电脑随时打开）
直接将根目录下的 `index.html`、`i18n.js`、`store.js`、`app.js` 推送到你的 GitHub 仓库，并在仓库 `Settings → Pages` 开启 `main` 分支根目录部署。
- 所有数据自动保存在浏览器本地 `localStorage`，包含完整进货加权成本、库存扣减、退单回补、收入/毛利/净利报表。
- 在右上角「设置」中支持 **一键导出/导入 JSON 备份**，以及一键导出 CSV。

### 方式二：本机 SQLite 服务模式（可选）
在电脑终端运行：
```bash
./start.sh
# 或
python3 pos_server.py --port 8000
```
浏览器打开 `http://127.0.0.1:8000` 即可自动切换为本机 SQLite 持久化数据库模式。
