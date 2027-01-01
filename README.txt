SIR / Self-Improving Replicator
来源 https://sir.computer/#/

安装 Node.js 22 或更新版本，无需 npm install。Windows 解压后在本文件夹操作。
联网版 双击 Start.cmd，再访问 http://127.0.0.1:45328/#/
离线版 双击 Offline.cmd，再访问 http://127.0.0.1:45329/#/
启动命令分别为 node server.cjs 与 node server.cjs --offline。已运行时直接打开对应网址即可，重复启动会提示端口占用。
服务仅监听本机。手动启动的服务可用 Ctrl+C 关闭。若需换端口，请在命令行设置 SIR_PORT 后直接运行 Node 命令。
也可用普通 HTTP 静态服务器以本文件夹为根目录访问 site/preview.html#/ 使用快照。请勿用 file:// 直接加载子目录内的网页。

site/ 是原站浏览器可获取的 HTML、CSS 和脚本，含训练数据、图表、Worker、按需载入脚本。site/index.html 和 live.js 保持原始内容。
local-live.js 是运行版适配，首次快照即显示真实 CA，离线时固定时间。local-status.js 在联网等待过长时提供快照入口。
site/preview.html、snapshot-index.js、offline.js 为本地快照入口。snapshot/ 保存公开接口响应及其 URL、时间和类型，文件名为请求路径的 SHA-256。
routes.txt 记录测试路径与快照项目入口。preview.png 是实际联网首页截图。

快照覆盖 SIR.0 至 SIR.25、持有人、全屏图表、交易、关系网络、发行台、项目列表、活动、训练、历史档案、机制和自画像等。保存了采集时 359 条项目及活动详情与 137 个发行项目的图表响应。不同接口的采集时间有差别。
联网版只读转发原站公开 GET 请求与事件流。历史翻页、搜索、实时变动、未缓存的钱包和币种明细需要源站在线。原站未提供的代币图片沿用原页面的字母占位。
本备份不包含原站私有数据库、AI 任务执行器或交易后端。表单仅供查看，不转发 POST，不要用真实钱包在副本操作。外部链接仍指向各自的网站。
