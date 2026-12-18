"use client";

import Link from "next/link";
import { useEffect } from "react";

export default function AppError({ error, retry, reset }) {
  useEffect(() => {
    console.error("Application route error:", error);
  }, [error]);

  function handleRetry() {
    if (typeof retry === "function") {
      retry();
    } else if (typeof reset === "function") {
      reset();
    }
  }

  return (
    <div className="rounded-2xl border border-[#B5C9D9] bg-white p-6 space-y-4 max-w-xl mx-auto mt-6">
      <div className="space-y-1">
        <span className="inline-block rounded-md bg-[#FCE5E5] border border-[#F3C5C5] px-2 py-0.5 text-xs font-semibold text-[#C94F4F]">
          Unexpected Error
        </span>
        <h1 className="text-xl font-bold text-[#203449]">
          Unable to load this page
        </h1>
        <p className="text-sm text-[#687D90]">
          An unexpected problem occurred while loading data. Your saved database records are safe.
        </p>
      </div>

      <div className="flex flex-wrap gap-2.5 pt-2 border-t border-[#B5C9D9]">
        <button
          type="button"
          onClick={handleRetry}
          className="rounded-xl bg-[#367BA8] px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[#28658F]"
        >
          Try Again
        </button>
        <Link
          href="/bdm"
          className="rounded-xl border border-[#B5C9D9] bg-[#EDF2F7] px-4 py-2 text-xs sm:text-sm font-medium text-[#203449] hover:border-[#7FA6C3]"
        >
          Return to Dashboard
        </Link>
      </div>
    </div>
  );
}
