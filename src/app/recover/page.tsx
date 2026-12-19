"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { restoreAccountFromToken } from "@/lib/local/account";
import { syncNow } from "@/lib/local/sync";

export default function RecoverPage() {
  const [code, setCode] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const hash = window.location.hash.replace(/^#/, "");
    if (hash) setCode(hash);
  }, []);

  async function recover() {
    setBusy(true);
    setStatus("正在恢复…");
    try {
      await restoreAccountFromToken(code);
      await syncNow();
      setStatus("恢复成功，正在进入日历…");
      setTimeout(() => {
        window.location.href = "/";
      }, 600);
    } catch (e) {
      setStatus(e instanceof Error ? e.message : "恢复失败");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page-scroll safe-top px-4">
      <Link href="/" className="pill-btn mt-4 inline-flex">
        ← 返回
      </Link>
      <h1 className="page-title mt-6">恢复账号</h1>
      <p className="page-sub">
        粘贴恢复码，或打开专属链接（/recover#token）。Token 只存在于浏览器，不会写入服务器日志。
      </p>
      <textarea
        className="field min-h-28 mb-3"
        placeholder="粘贴恢复码"
        value={code}
        onChange={(e) => setCode(e.target.value)}
      />
      <button
        className="pill-btn pill-accent w-full justify-center py-3"
        disabled={busy || !code.trim()}
        onClick={() => void recover()}
      >
        {busy ? "处理中…" : "恢复并同步"}
      </button>
      {status && <p className="text-sm mt-3 text-[var(--text-secondary)]">{status}</p>}
    </div>
  );
}
