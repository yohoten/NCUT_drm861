#!/usr/bin/env node
/**
 * 上传 861 资料 PDF 到 Supabase 私有 Storage，并写入 documents 表。
 *
 * 用法（在仓库根目录）：
 *   PowerShell:
 *     $env:SUPABASE_URL="https://xxxx.supabase.co"
 *     $env:SUPABASE_SERVICE_ROLE_KEY="sb_secret_... 或 eyJ..."
 *     node scripts/upload-pdfs.mjs
 *
 *   dry run:
 *     node scripts/upload-pdfs.mjs --dry-run
 *
 * 说明：
 * - service_role key 只在本机环境变量中使用，绝不提交到仓库或前端。
 * - 上传不会删除本地 PDF；上传并验证后，再执行 README 中的历史清理步骤。
 * - 需要先执行 supabase/schema.sql（创建 bucket、documents、RLS）。
 */
import { createHash } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';

const ROOT = process.cwd();
const SUPABASE_URL = String(process.env.SUPABASE_URL || '').replace(/\/+$/, '');
const SERVICE_KEY = String(process.env.SUPABASE_SERVICE_ROLE_KEY || '');
const BUCKET = String(process.env.SUPABASE_BUCKET || 'drm861');
const DRY_RUN = process.argv.includes('--dry-run');

const DOCS = [
  { id: 'notes', title: '861 机器学习笔记', file: '北方工业大学861机器学习笔记.pdf', pages: 315 },
  { id: 'basics', title: '从线性回归到 Transformer', file: '机器学习基础笔记——从线性回归到 Transformer 的十三条主线.pdf', pages: 55 },
  { id: 'keypoints', title: '考点汇总与例题精讲', file: '861机器学习_考点汇总与例题精讲.pdf', pages: 34 },
  { id: 'bank', title: '861 机器学习题库', file: '北方工业大学861机器学习题库.pdf', pages: 170 },
  { id: 'exams', title: '2025–2026 真题回忆版', file: '北方工业大学_861机器学习【2025-2026真题回忆版2套】.pdf', pages: 20 },
  { id: 'mocks', title: '模拟试卷（一）～（五）', file: '北方工业大学 861 机器学习模拟试卷（一）~（五）.pdf', pages: 54 },
  { id: 'predict', title: '押题卷（3 套 · 试题版）', file: '北方工业大学861机器学习押题卷（3套-试题版）.pdf', pages: 12 }
];

function fail(message) {
  console.error('\n[失败] ' + message);
  process.exit(1);
}

function headers(extra) {
  return Object.assign({
    apikey: SERVICE_KEY,
    Authorization: 'Bearer ' + SERVICE_KEY
  }, extra || {});
}

async function checkResponse(response, label) {
  if (response.ok) return;
  const text = await response.text().catch(function () { return ''; });
  throw new Error(label + ' HTTP ' + response.status + (text ? '\n' + text.slice(0, 1200) : ''));
}

async function main() {
  if (!DRY_RUN && (!SUPABASE_URL || !SERVICE_KEY)) {
    fail('请先设置 SUPABASE_URL 与 SUPABASE_SERVICE_ROLE_KEY 环境变量。');
  }
  if (SUPABASE_URL && SUPABASE_URL.indexOf('http') !== 0) {
    fail('SUPABASE_URL 必须以 https:// 开头。');
  }
  if (!DRY_RUN && SERVICE_KEY.startsWith('sb_publishable_')) {
    fail('你填的是 publishable key（前端公开密钥），它不能上传文件。请改用 Secret key（sb_secret_...）或旧版 service_role key。');
  }
  if (!DRY_RUN && SERVICE_KEY.length < 100 && !SERVICE_KEY.startsWith('sb_secret_')) {
    fail('SUPABASE_SERVICE_ROLE_KEY 看起来不像有效的 service_role / sb_secret_ key。');
  }

  console.log('项目：' + (SUPABASE_URL || '（dry-run，未配置）'));
  console.log('Bucket：' + BUCKET);
  console.log(DRY_RUN ? '模式：dry-run（只检查文件，不写入）\n' : '模式：上传并写入 documents\n');

  const rows = [];
  for (const doc of DOCS) {
    const fullPath = path.join(ROOT, doc.file);
    let info;
    try {
      info = await stat(fullPath);
    } catch (error) {
      fail('缺少文件：' + doc.file);
    }
    if (!info.isFile() || info.size < 1024) {
      fail('文件无效：' + doc.file);
    }

    const bytes = await readFile(fullPath);
    const checksum = createHash('sha256').update(bytes).digest('hex');
    const storagePath = doc.id + '.pdf';
    const objectPath = encodeURIComponent(storagePath);

    rows.push({
      id: doc.id,
      title: doc.title,
      storage_path: storagePath,
      pages: doc.pages,
      checksum: checksum
    });

    console.log(
      '- ' + doc.id.padEnd(9) +
      ' ' + String(bytes.length).padStart(9) + ' bytes' +
      '  ' + storagePath + '  ← ' + doc.file
    );

    if (DRY_RUN) continue;

    const upload = await fetch(SUPABASE_URL + '/storage/v1/object/' + BUCKET + '/' + objectPath, {
      method: 'POST',
      headers: headers({
        'Content-Type': 'application/pdf',
        'Cache-Control': '3600',
        'x-upsert': 'true'
      }),
      body: bytes
    });
    await checkResponse(upload, '上传 ' + doc.file);
  }

  if (DRY_RUN) {
    console.log('\n[dry-run] 7 个文件均存在，未写入 Supabase。');
    return;
  }

  const upsert = await fetch(SUPABASE_URL + '/rest/v1/documents?on_conflict=id', {
    method: 'POST',
    headers: headers({
      'Content-Type': 'application/json',
      Prefer: 'resolution=merge-duplicates,return=minimal'
    }),
    body: JSON.stringify(rows)
  });
  await checkResponse(upsert, '写入 documents');

  console.log('\n[完成] 7 个 PDF 已上传到私有 bucket，documents 元数据已更新。');
  console.log('下一步：按 README 执行 PDF 出库与 git 历史清理；不要把 service_role / sb_secret_ 写入前端。');
}

main().catch(function (error) {
  fail(error && error.stack ? error.stack : String(error));
});
