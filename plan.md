# 第二站：Kakobuy Spreadsheet With QC — 商品导航优先改版

用户于2026-12-04明确批准方案一为主框架，并把方案二的QC细节检查清单嵌入首页底部及文章页。本轮只修改 `violetjesus058-hash/kakobuyspreadsheetwithqc`，不开始第三站，不修改已批准的第一站及其他仓库，完成后暂停供用户检查排版。

保留森林绿（#1B4332）与米白（#F5F3EE）和现有Work Sans字体，把户外手册改为严谨、清晰的商品/QC档案。撤掉森林风光、旅行打包、指南针山峰图标及对应主线。首屏使用微纹理绿色底、简明商品分类/预算选择器和同一商品的真实商品图与仓库QC图视觉锚点。图标使用鞋、卫衣、腕表、放大镜、尺寸尺等线性符号。不要把盾牌或QC参考说成验货保证。

首屏保留完整站名H1。顶部先承接找货需求：首页顺序为绿色首屏与筛选导航、商品分类、预算入口、真实QC对照与查看步骤、四篇实用指南、首页底部QC检查清单、Discord与FAQ。主要CTA均引向用户的ProductSite，分类和预算使用已支持的URL枚举，保留Kakobuy与站点归因，不制作假搜索/无接口的QC Finder。若ProductSite没有通用关键词参数，使用真实分类和预算组合的选择器而不是虚假全站搜索框。

商品与QC照片从用户提供的 `https://productsite-8wf.pages.dev/?view=styles&platform=kakobuy` 核对同一商品及其实际QC来源后取用，下载为本地静态素材，保留来源记录和清晰标注；不生成或冒充仓库实拍，不把不同商品照片拼成同商品对照。用户明确说明目标站有对应QC图片，旧说明“商品站没有QC图片”作废；是否可用qc=available参数与图片存在是两个问题，不未经核对就新增筛选承诺。不得复制竞品库存数字、每日更新、正品或无失效链接保证。

素材核对后的具体落地：已获取目录中的米白夹克与粉灰球鞋真实商品照片。选中记录没有提供可确认的仓库订单/拍摄信息，因此将其明确标为Catalog preview和Catalog photo reference，采用“商品照片＋QC核对步骤”的布局，而非声称已取得同款仓库QC对照。用户提到商品站有对应QC的现状继续沿用，查看说明区分目录商品图、可用QC参考以及经购买链接进入的代理QC；不因为这两张照片缺少来源信息就否认站点整体有QC。来源保存于scripts/asset-sources.json。真正的同款商品图/仓库QC实拍并排对照需取得明确对应来源后再替换，不以AI或普通商品摄影补造。

首页和四篇指南复用QCChecklist组件，覆盖款式/颜色、走线标签、尺寸测量、批次日期、瑕疵及退换期限。区分购买前的其他订单QC参考与购买后的本人订单仓库QC，照片不证明真实性、材质性能或之后批次一致。清单只在组件当前页面生命周期保存临时状态，不提交订单，不建立账户或持久存储。

项目结构保持VitePress静态生成与Cloudflare Pages部署。`.vitepress/theme`包含Layout、HomePage、共享QCChecklist、线性UI图标及site-data；`public/images`存储真实来源图片，`public`保存新logo/favicon、字体、robots、重定向及路由manifest；四篇Markdown为商品表格使用、QC照片阅读、尺寸/瑕疵检查与购物代理入门。新指南使用 `/spreadsheet-guide`、`/qc-photo-guide`、`/arrival-checks`、`/guide`。旧 `/layering-guide`、`/packing-guide` 301到相关新页。About/Privacy同步准确说明。源码位于 `sites/kakobuyspreadsheetwithqc/`，GitHub只同步第二站部署文件。

保留现有链接属性与按区块UTM：`platform=kakobuy`、`utm_source=kakobuy_withqc`、`utm_medium=referral`、target=_blank及nofollow sponsored noopener noreferrer。Discord沿用https://discord.gg/jtc399kUQV，仅找产品与售后讨论，不冒充官方退款渠道。SEO沿用约定域名https://kakobuyspreadsheetwithqc.com，全部英文、独立TDK、准确canonical/OG、FAQPage与BreadcrumbList、sitemap，排除README/TODO/plan。分享图继续后置，禁止自动发布。
