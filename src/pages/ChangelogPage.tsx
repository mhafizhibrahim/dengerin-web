import DownloadCard from '../components/DownloadCard'
import { ArrowRightIcon } from '../components/Icons'
import Reveal from '../components/Reveal'
import SpotlightCard from '../components/SpotlightCard'
import { GITHUB_REPO, ISSUES_URL, isPlaceholderRepo } from '../config/release'
import { useRelease } from '../hooks/useRelease'
import { useReleaseHistory } from '../hooks/useReleaseHistory'

export default function ChangelogPage() {
  const history = useReleaseHistory()
  const { release } = useRelease()
  const downloads = release.downloadCount ?? 0
  const showDownloads = !isPlaceholderRepo(GITHUB_REPO) && downloads > 0

  return (
    <div className="mx-auto max-w-7xl px-5 pb-28 pt-32 sm:px-8 sm:pt-40">
      <header className="max-w-2xl">
        <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-muted">Pembaruan</p>
        <h1 className="mt-4 text-3xl font-extrabold leading-tight tracking-[-0.04em] sm:text-4xl">
          Pembaruan &amp; unduhan
        </h1>
        <p className="mt-4 text-base leading-relaxed text-secondary">
          Versi terbaru, catatan perubahan, dan berkas yang siap dipasang.
        </p>
        {showDownloads && (
          <span className="mt-5 inline-flex items-center gap-2.5 rounded-full bg-elevated px-4 py-2 text-[11px] font-semibold text-secondary">
            <span className="h-1.5 w-1.5 rounded-full bg-accent" />
            Diunduh {downloads.toLocaleString('id-ID')} kali
          </span>
        )}
      </header>

      <Reveal className="mt-12">
        <SpotlightCard className="rounded-3xl">
          <DownloadCard />
        </SpotlightCard>
      </Reveal>

      <Reveal>
        <section className="mt-20">
          <h2 className="text-2xl font-extrabold tracking-[-0.04em] sm:text-3xl">
            Riwayat rilis
          </h2>
          <div className="mt-8 space-y-4">
            {history.map((entry) => (
              <article key={entry.version} className="rounded-3xl bg-panel p-7 sm:p-8">
                <div className="flex flex-wrap items-baseline justify-between gap-3">
                  <h3 className="text-xl font-extrabold tracking-[-0.03em]">{entry.version}</h3>
                  {entry.date && <span className="text-xs text-muted">{entry.date}</span>}
                </div>

                {entry.notes.length > 0 ? (
                  <ul className="mt-6 space-y-4">
                    {entry.notes.map((note) => (
                      <li key={note} className="flex gap-3.5">
                        <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-secondary/60" />
                        <p className="text-sm leading-relaxed text-secondary">{note}</p>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-5 text-sm text-muted">
                    Tidak ada catatan rinci untuk versi ini.
                  </p>
                )}

                {entry.url && (
                  <a
                    href={entry.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-6 inline-block text-xs font-semibold text-secondary hover:text-ink"
                  >
                    Lihat rincian di GitHub
                  </a>
                )}
              </article>
            ))}
          </div>
        </section>
      </Reveal>

      <div className="mt-16">
        <a
          href={ISSUES_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 text-sm font-bold text-secondary hover:text-ink"
        >
          Laporkan Bug / Saran
          <ArrowRightIcon className="h-4 w-4" />
        </a>
      </div>
    </div>
  )
}
