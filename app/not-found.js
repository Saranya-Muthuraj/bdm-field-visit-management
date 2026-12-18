import Link from "next/link";

export default function NotFound() {
  return (
    <div className="rounded-2xl border border-[#B5C9D9] bg-white p-6 space-y-4 max-w-xl mx-auto mt-6">
      <div className="space-y-1">
        <span className="inline-block rounded-md bg-[#DCEAF5] border border-[#B8D2E5] px-2 py-0.5 text-xs font-semibold text-[#28658F]">
          404 · Not Found
        </span>
        <h1 className="text-xl font-bold text-[#203449]">
          Requested record or page was not found
        </h1>
        <p className="text-sm text-[#687D90]">
          Check the outlet code, visit ID, or page route and try again.
        </p>
      </div>

      <div className="flex flex-wrap gap-2.5 pt-2 border-t border-[#B5C9D9]">
        <Link
          href="/bdm"
          className="rounded-xl bg-[#367BA8] px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[#28658F]"
        >
          BDM Dashboard
        </Link>
        <Link
          href="/outlets"
          className="rounded-xl border border-[#B5C9D9] bg-[#EDF2F7] px-4 py-2 text-xs sm:text-sm font-medium text-[#203449] hover:border-[#7FA6C3]"
        >
          Browse All Outlets
        </Link>
      </div>
    </div>
  );
}
