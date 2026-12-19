# SAIG T03 ｜ 飞书交表速查

三张表共用以下版本信息，每单单独附对应材料。Bun 21 项全通过，Playwright 三端联调和重启回读通过，外域请求与浏览器错误均为 0。附 19 张高清截图和 3 份单页 A4 说明。

- 选手编号　11
- 公开仓　https://github.com/jiuxiao1999-netizen/saig-t03-taoxianju-shop
- 版本　v1.0.3
- 公网总台 https://shop.wcy0926lzy.com/　手机点单 /m　后厨 /kitchen。推荐与评价草稿已接入 DeepSeek，限流或超时自动回退本地。
- 手机 https://shop.wcy0926lzy.com/m　后厨 https://shop.wcy0926lzy.com/kitchen
- Release　https://github.com/jiuxiao1999-netizen/saig-t03-taoxianju-shop/releases/tag/v1.0.3
- Release ZIP　https://github.com/jiuxiao1999-netizen/saig-t03-taoxianju-shop/releases/download/v1.0.3/saig-t03-taoxianju-shop-v1.0.3.zip
- 标签源码 ZIP　https://github.com/jiuxiao1999-netizen/saig-t03-taoxianju-shop/archive/refs/tags/v1.0.3.zip
- 启动　预装 Bun，解压进入项目目录执行 `./start.sh`，访问 http://127.0.0.1:8750 。演示数据为模拟数据，消息只作本地记录。


## #17 扫码点单智能体 · A · 80

- 选手编号　11
- 项目　陶仙居鱼籽炸酱面 · 扫码点单智能体
- 亮点　让顾客按口味和预算点餐，让后厨按同一张单出餐。顾客在 /m 选餐，本地规则从在售菜单匹配口味和预算。店主在 / 调价，服务端按库存和现价结算。/kitchen 轮询新单并回写制作状态。菜单新增、修改及推荐语均查广告用语词表，命中返回 HTTP 400。售罄商品即使留在旧购物车也应返回 409。
- 数据　下单 2 / 2，推荐 2 / 2，字号及按钮 22.4 / 56 px，同步及停售响应 0.84s / 409，到单及终态 0.83s / 已出餐
- 说明附件　`deliverables/order-17/ONE_PAGE_GUIDE.pdf`
- 截图　`deliverables/order-17/screenshots/` 下分别附扫码入口与大字点餐、助手推荐与下单回执、后厨单卡与小票、店主改价与售罄拦截
- 演示视频（本地拟用名）　`T03-11-order-17-demo.mp4`
- 演示提纲　[扫码点单智能体五分钟脚本](deliverables/order-17/DEMO_SCRIPT_5MIN.md)

## #19 外卖评价回复助手 · C · 40

- 选手编号　11
- 项目　陶仙居鱼籽炸酱面 · 外卖评价回复助手
- 亮点　把需要处理的差评交给店主，逐条核对后再回复。总台 / 导入脱敏评价，本地规则识别情绪，提取菜品和问题。草稿、店主确认记录与待处理数共享同一份 SQLite 数据。只处理收到的评价。发布须 operator_confirmed 为 true，并检查电话、证件号、详细地址、真实全名及广告用语。发布仅更新本地记录。
- 数据　导入 3 / 3，分类 50/50 · 100%，告警延迟及数量 0.07s / 6→7，草稿 2 / 2，拦截与发布 拒 2 / 发 1
- 说明附件　`deliverables/order-19/ONE_PAGE_GUIDE.pdf`
- 截图　`deliverables/order-19/screenshots/` 下分别附三类评价统计、差评提醒与针对性草稿、隐私拦截、确认后状态与待处理数
- 演示视频（本地拟用名）　`T03-11-order-19-demo.mp4`
- 演示提纲　[外卖评价回复助手五分钟脚本](deliverables/order-19/DEMO_SCRIPT_5MIN.md)

## #21 老顾客复购助手 · B · 60

- 选手编号　11
- 项目　陶仙居鱼籽炸酱面 · 老顾客复购助手
- 亮点　让顾客自己决定是否接收提醒，让店主看清领券后的回店情况。/m 会员中心连接本地订单、积分与券记录。总台 / 汇总复购和核销，提醒接口逐人读库校验并写审计日志。提醒默认关闭。仅 active 且 marketing_consent = 1 可记模拟发送。未授权或退订的单人请求返回 HTTP 403，批量逐人标记拦截原因。
- 数据　入会 1 次 / 未授权，积分及券 +20 分 / 1 张，核销 减 5 元 / 1 次，授权拦截 403 / 2 次，复购及核销率 66.7% · 44.4%
- 说明附件　`deliverables/order-21/ONE_PAGE_GUIDE.pdf`
- 截图　`deliverables/order-21/screenshots/` 下分别附入会默认授权与领券、下单抵扣和积分、复购与核销看板、退订拒发与审计日志
- 演示视频（本地拟用名）　`T03-11-order-21-demo.mp4`
- 演示提纲　[老顾客复购助手五分钟脚本](deliverables/order-21/DEMO_SCRIPT_5MIN.md)

提交前逐单核对 SHA、实测数字、截图脱敏、单页 PDF 和视频播放。视频留本地，按交表要求另附。
