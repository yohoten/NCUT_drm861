# NCUT 861 机器学习 · 专业课资料

北方工业大学 085411 大数据技术与工程 · 861 机器学习备考资料。

**在线阅读器：<https://yohoten.github.io/NCUT_drm861/>**

阅读器在浏览器内直接打开 PDF，支持全文搜索、目录跳转、缩放旋转、手机阅读与阅读进度记忆，所有进度只保存在本机浏览器。

> **当前状态：A1 登录门禁代码已接入，但默认关闭。**
> `assets/config.js` 里的 `enabled` 为 `false`，所以现在的线上页面仍是公开阅读器。
> 在完成 Supabase 配置、PDF 上传和公开仓库清理之前，不要把它当成“已经加密”。

## 功能

- 7 份资料、660 页，书架按“课程笔记 / 练习与真题”分组。
- PDF.js 本地化，不依赖外部 CDN；全文搜索、813 项目录、阅读进度。
- A1 登录门禁（可选）：Supabase Auth + 私有 Storage + 按用户/文档 ACL。
- `admin.html` 管理后台：用户角色/状态、每份资料的查看/下载权限、最近 100 条审计。
- 阅读器水印：登录后显示当前账号邮箱与打开时间（仅威慑，不阻止截图）。

## 资料清单

| 资料 | 页数 | 建议用途 | Storage 对象 |
| --- | ---: | --- | --- |
| 861 机器学习笔记 | 315 | 第一轮系统精读，建立知识框架 | `notes.pdf` |
| 从线性回归到 Transformer | 55 | 串联基础主线，建立直觉 | `basics.pdf` |
| 考点汇总与例题精讲 | 34 | 冲刺阶段考点速查与例题回看 | `keypoints.pdf` |
| 861 机器学习题库 | 170 | 第二轮分章刷题、查漏补缺 | `bank.pdf` |
| 2025–2026 真题回忆版 | 20 | 把握命题风格与题型分布 | `exams.pdf` |
| 模拟试卷（一）～（五） | 54 | 五套整卷计时训练 | `mocks.pdf` |
| 押题卷（3 套 · 试题版） | 12 | 考前限时自测、核对高频考点 | `predict.pdf` |

合计 7 份资料、660 页。

## 本地预览（不启用登录）

```bash
python -m http.server 8000
# 打开 http://localhost:8000/
```

不配置 Supabase 时，`assets/auth.js` 会直接放行，行为和原来的静态阅读器一致。

## 启用 Supabase 登录

### 1. 创建 Supabase 项目

在 <https://supabase.com/> 创建项目，记录：

- Project URL，例如 `https://abcdefgh.supabase.co`
- 前端 key：`anon` public key 或新的 `sb_publishable_...` publishable key（可以公开）
- 服务端 key：`service_role` 或新的 `sb_secret_...` secret key（**只在本地上传脚本里使用，绝不写入仓库**）

在 Supabase 左侧 **Project Settings → API Keys** 查看：

- **Publishable key**：`sb_publishable_...`，给前端用，受 RLS 限制，不能上传文件。
- **Secret keys**：`sb_secret_...`，服务端密钥，可绕过 RLS；没有就点 **Create new secret key**，只复制一次并妥善保存。
- **Legacy API keys**：旧版 `anon` / `service_role` JWT；`service_role` 也可以用于上传脚本。

上传脚本会拒绝 `sb_publishable_...`，这是正常的：它不是 secret key。

### 2. 执行数据库与 Storage 策略

打开 Supabase Dashboard → SQL Editor，整段执行 [`supabase/schema.sql`](supabase/schema.sql)。

它会创建：

- `profiles`：用户角色 `admin/viewer`、状态、有效期
- `documents`：7 份资料的元数据
- `document_acl`：每个用户对每份资料的 `can_view` / `can_download`
- `audit_log`：打开、下载、退出记录
- 私有 bucket `drm861` 及 RLS 策略

### 3. 配置前端

编辑 `assets/config.js`：

```js
window.DRM861_CONFIG = {
  enabled: true,
  supabaseUrl: 'https://你的项目.supabase.co',
  supabaseAnonKey: '你的 anon 或 sb_publishable_ key',
  bucket: 'drm861',
  signedUrlTtl: 300,
  studentEmailDomain: '' // 可选，例如 'ncut.edu.cn'
};
```

`anon` / `publishable` key 是公开密钥；`service_role` / `sb_secret_` 绝不能出现在这个文件里。

### 4. 创建用户与管理员

1. Supabase Dashboard → Authentication → Users，创建或邀请账号。
2. 新用户会自动生成 `profiles` 记录，默认是 `viewer`。
3. 建议在 Authentication → Providers → Email 关闭 “Allow new users to sign up”，只允许管理员创建/邀请账号。
4. 在 SQL Editor 把管理员账号改为 `admin`：

```sql
update public.profiles
set role = 'admin'
where email = 'admin@example.com';
```

4. 给普通用户授权（示例：授权全部 7 份，可看可下载）：

```sql
insert into public.document_acl (user_id, document_id, can_view, can_download)
select p.id, d.id, true, true
from public.profiles p
cross join public.documents d
where p.email = 'student@example.com'
on conflict (user_id, document_id) do update
set can_view = excluded.can_view,
    can_download = excluded.can_download;
```

只授权单份资料时，把 `cross join public.documents d` 改成 `cross join (select 'notes'::text as id) d`，或直接在管理后台勾选。

5. Authentication → URL Configuration：

- Site URL：`https://yohoten.github.io/NCUT_drm861/`
- Redirect URLs：`https://yohoten.github.io/NCUT_drm861/`、`https://yohoten.github.io/NCUT_drm861/admin.html`
- 本地调试再加 `http://localhost:8000/` 和 `http://localhost:8000/admin.html`

### 5. 上传 PDF 到私有 Storage

在仓库根目录：

```powershell
$env:SUPABASE_URL = "https://你的项目.supabase.co"
$env:SUPABASE_SERVICE_ROLE_KEY = "你的 service_role 或 sb_secret_ key"
node scripts/upload-pdfs.mjs
Remove-Item Env:SUPABASE_SERVICE_ROLE_KEY
```

脚本会：

- 校验 7 个本地 PDF；
- 计算 SHA-256；
- 上传为 `notes.pdf`、`basics.pdf` … `predict.pdf`（避免中文文件名在签名 URL 中的编码问题）；
- 写入/更新 `documents` 表。

先 dry-run 可只检查文件：

```powershell
node scripts/upload-pdfs.mjs --dry-run
```

### 6. 管理后台

管理员登录后，书架右上角头像菜单会出现“管理后台”，或直接访问：

```text
https://yohoten.github.io/NCUT_drm861/admin.html
```

可修改：

- 用户角色：只读 / 管理员
- 账号状态：正常 / 停用
- 每份资料的可查看、可下载权限
- 查看最近 100 条审计日志

创建/邀请用户仍需在 Supabase Authentication 中完成；管理后台不持有 service_role。

## 把 PDF 移出公开仓库（必须做）

仅把 PDF 上传到私有 Storage **不等于** 公开仓库里的旧文件消失了。只要 `*.pdf` 还在 `main` 历史里，别人仍然可以通过 GitHub 页面、raw 链接或旧提交拿到。

确认 Supabase 上传和登录流程可用后，按下面步骤处理（会重写历史，执行前先备份并取得仓库所有者确认）：

```powershell
# 1. 停止跟踪 PDF（保留本地文件）
git rm --cached -- "*.pdf"
git commit -m "停止在公开仓库中跟踪 PDF"

# 2. 安装 git-filter-repo（只需一次）
pip install git-filter-repo

# 3. 从全部历史中移除 PDF
git filter-repo --path-glob "*.pdf" --invert-paths

# 4. 强制推送（确认没有其他协作者后再执行）
git push --force-with-lease origin main
```

然后：

- 在 GitHub 仓库 Settings → Pages 确认仍从 `main` / root 发布；
- 如果曾经有独立的旧 Pages 仓库或旧域名，停用它，确保旧地址 404；
- 在 GitHub Support 请求清理旧提交/缓存（force-push 后仍可能有不可达对象或缓存）；
- 到 Google/Bing 的 URL 移除工具提交旧 PDF 链接；
- 注意：公开 fork、搜索引擎缓存、已下载副本无法由本仓库收回。

`.gitignore` 已加入 `*.pdf`，防止以后误提交。

## 安全边界（A1）

这是“挡住普通访客”的方案，不是商业 DRM：

- 静态 GitHub Pages 无法设置 HttpOnly Cookie，Supabase JWT 存在浏览器 `localStorage`；XSS 可以读走会话。
- PDF 通过 5 分钟签名 URL 交给 PDF.js；拿到 URL 的人在有效期内可以直接访问。
- `can_download` 只控制前端按钮和 ACL 数据；Storage 签名 URL 一旦发出，无法对单次下载再次鉴权。
- 账号状态/有效期在登录和打开页面时检查；已发出的签名 URL 不会因随后停用账号而立即失效。
- 水印只是威慑，不能阻止截图或拍照。
- 真正的“每次 PDF 请求都验 ACL + HttpOnly Cookie”需要同源边缘后端（Cloudflare Worker/Vercel + Supabase），属于 A2。

如果资料需要严格保密，请不要使用公开 GitHub 仓库 + GitHub Pages，改用私有部署或商业 DRM。

## 目录结构

```text
.
├─ index.html                 # 书架 + 阅读器 + 登录门禁
├─ admin.html                 # 管理后台（仅 admin）
├─ assets/
│  ├─ app.js                  # 阅读器逻辑
│  ├─ auth.js                 # Supabase Auth / ACL / 签名 URL
│  ├─ admin.js                # 用户、ACL、审计
│  ├─ config.js               # 公开配置（anon key）
│  └─ styles.css
├─ supabase/schema.sql        # 表、RLS、私有 bucket、种子数据
├─ scripts/upload-pdfs.mjs    # 上传 PDF + 写 documents
├─ vendor/pdfjs/              # 本地 PDF.js
└─ vendor/supabase/           # 本地 supabase-js UMD
```

## 说明

资料整理仅供个人复习使用，版权归原作者所有。请只向确实需要复习的同学授权，不要公开转发 PDF 或签名链接。
