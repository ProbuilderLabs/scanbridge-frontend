const repos = [
  { href: "https://github.com/ProbuilderLabs/scanbridge-contracts", label: "Contracts" },
  { href: "https://github.com/ProbuilderLabs/scanbridge-backend", label: "Backend" },
  { href: "https://github.com/ProbuilderLabs/scanbridge-frontend", label: "Frontend" },
];

export function SiteFooter() {
  return (
    <footer className="border-t border-slate-200">
      <div className="mx-auto flex max-w-6xl flex-wrap justify-between gap-4 px-6 py-7 text-sm text-slate-600 sm:px-8">
        <span>
          ScanBridge is open source, Apache 2.0. Not a diagnosis service: reports come from licensed
          specialists.
        </span>
        <nav aria-label="Source code" className="flex gap-5">
          {repos.map((r) => (
            <a key={r.href} href={r.href} className="text-teal-700 hover:text-teal-800">
              {r.label}
            </a>
          ))}
        </nav>
      </div>
    </footer>
  );
}
