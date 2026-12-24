'use client'

export function PrintButton({ label }: { label: string }) {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="btn-primary min-h-[44px] print:hidden"
    >
      {label}
    </button>
  )
}
