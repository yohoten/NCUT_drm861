/* =========================================================
   861 机器学习 · 资料阅读室
   Supabase 公开配置（A1：静态站点 + Supabase Auth）
   ---------------------------------------------------------
   anon key 是公开密钥，可以提交；service_role key 绝不能放这里。
   启用登录：填写 supabaseUrl / supabaseAnonKey，并把 enabled 改为 true。
   ========================================================= */
window.DRM861_CONFIG = {
  enabled: true,

  /* Supabase 项目设置 → API */
  supabaseUrl: 'https://rgvgmqloagwcyibggljy.supabase.co',
  supabaseAnonKey: 'sb_publishable_i6XYri_sxQL_-8vb92i9ww_TLWBzPaJ',

  /* 私有 Storage bucket 名称 */
  bucket: 'drm861',

  /* 登录后 PDF 签名 URL 有效期（秒） */
  signedUrlTtl: 300,

  /* 可选：允许只输入学号时自动补全的邮箱域名，例如 ncut.edu.cn */
  studentEmailDomain: ''
};
