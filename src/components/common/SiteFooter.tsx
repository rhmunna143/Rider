import Link from 'next/link';
import { strings } from '@/lib/strings';

export function SiteFooter() {
  return (
    <footer className="border-t border-slate-800/80 bg-[#080b10]">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:px-6 md:grid-cols-3">
        <div>
          <p className="font-[family-name:var(--font-space-grotesk)] text-lg font-bold text-white">
            {strings.app.name}
          </p>
          <p className="mt-2 max-w-sm text-sm text-slate-400">
            Browser-based 3D motorcycle journey grounded in the real Kushtia →
            Meherpur highway corridor. Keep left and ride safe.
          </p>
        </div>

        <div className="space-y-2 text-sm text-slate-400">
          <p className="font-semibold text-slate-200">Map & Data Attribution</p>
          <p>{strings.attribution.osm}</p>
          <p>{strings.attribution.srtm}</p>
          <p className="text-xs text-slate-500">{strings.attribution.geoNotice}</p>
        </div>

        <div className="space-y-2 text-sm">
          <p className="font-semibold text-slate-200">Links</p>
          <ul className="space-y-1.5 text-slate-400">
            <li>
              <Link href="/play" className="hover:text-emerald-400">
                Play Kushtia → Meherpur
              </Link>
            </li>
            <li>
              <Link href="/leaderboard" className="hover:text-emerald-400">
                National & District Leaderboards
              </Link>
            </li>
            <li>
              <Link href="/privacy" className="hover:text-emerald-400">
                Privacy Notice
              </Link>
            </li>
            <li>
              <a
                href={strings.developer.links.github}
                target="_blank"
                rel="noreferrer"
                className="hover:text-emerald-400"
              >
                GitHub ({strings.developer.handle})
              </a>
            </li>
          </ul>
        </div>
      </div>

      <div className="border-t border-slate-800/70 px-4 py-4 text-center text-xs text-slate-500">
        © {new Date().getFullYear()} {strings.developer.name} ({strings.developer.handle}) · English v1 (Bangla coming soon)
      </div>
    </footer>
  );
}
