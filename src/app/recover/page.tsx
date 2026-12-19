"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useI18n } from "@/components/common/I18nProvider";
import { restoreAccountFromToken } from "@/lib/local/account";
import { syncNow } from "@/lib/local/sync";
export default function RecoverPage() {
  const { t } = useI18n();
  const [code, setCode] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const hash = window.location.hash.replace(/^#/, "");
    if (hash) setCode(hash);
  }, []);

  async function recover() {
    setBusy(true);
    setStatus(t("recovering"));
    try {
      await restoreAccountFromToken(code);
      await syncNow();
      setStatus(t("recover_ok"));
      setTimeout(() => {
        window.location.href = "/";
      }, 600);
    } catch (e) {
      setStatus(e instanceof Error ? e.message : t("recover_fail"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page-scroll safe-top px-4">
      <Link href="/" className="pill-btn mt-4 inline-flex">
        ← {t("back")}
      </Link>
      <h1 className="page-title mt-6">{t("recover_title")}</h1>
      <p className="page-sub">{t("recover_help")}</p>
      <textarea
        className="field min-h-28 mb-3"
        placeholder={t("recover_placeholder")}
        value={code}
        onChange={(e) => setCode(e.target.value)}
      />
      <button
        className="pill-btn pill-accent w-full justify-center py-3"
        disabled={busy || !code.trim()}
        onClick={() => void recover()}
      >
        {busy ? t("processing") : t("recover_action")}
      </button>
      {status && <p className="text-sm mt-3 text-[var(--text-secondary)]">{status}</p>}
    </div>
  );
}