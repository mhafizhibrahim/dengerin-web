import { useState } from 'react'

const items = [
  {
    question: 'Bagaimana cara mengizinkan pemasangan APK di Android?',
    answer: [
      'Android standar: buka Pengaturan → Keamanan → aktifkan izin pemasangan untuk browser yang Anda pakai, lalu buka lagi file APK-nya.',
      'One UI (Samsung): Pengaturan → Aplikasi → pilih browser → Instal aplikasi tidak dikenal → Izinkan.',
      'MIUI/Xiaomi: Pengaturan → Aplikasi → Izin aplikasi → Pemasangan aplikasi → pilih browser → Izinkan.',
    ],
  },
  {
    question: 'Pembaruan dari v1.2.0 ke v1.3.0, apakah lagu disukai dan playlist hilang?',
    answer: [
      'Tidak. Cukup install menimpa versi lama tanpa uninstall.',
      'Tanda tangan APK sama dan rantai migrasi database aman, jadi data lokal tetap ada.',
    ],
  },
  {
    question: 'Bagaimana memverifikasi keaslian file APK?',
    answer: [
      'Hitung SHA-256 file yang Anda unduh, lalu samakan dengan checksum di halaman Pembaruan.',
      'Windows: certutil -hashfile Dengerin-v1.3.0.apk SHA256. macOS/Linux: shasum -a 256 Dengerin-v1.3.0.apk.',
    ],
  },
]

export default function FaqAccordion() {
  const [open, setOpen] = useState<number | null>(0)

  return (
    <div className="mt-8 space-y-3">
      {items.map((item, index) => {
        const isOpen = open === index
        return (
          <div key={item.question} className="rounded-3xl bg-panel p-6 sm:p-7">
            <button
              type="button"
              onClick={() => setOpen(isOpen ? null : index)}
              aria-expanded={isOpen}
              className="flex w-full items-start justify-between gap-4 text-left"
            >
              <span className="text-sm font-bold leading-snug text-ink sm:text-base">
                {item.question}
              </span>
              <span
                aria-hidden="true"
                className={`shrink-0 text-xl leading-none text-secondary transition-transform duration-300 ease-soft ${
                  isOpen ? 'rotate-45' : ''
                }`}
              >
                +
              </span>
            </button>
            {isOpen && (
              <div className="animate-reveal-soft mt-5 space-y-3 text-sm leading-relaxed text-secondary">
                {item.answer.map((paragraph) => (
                  <p key={paragraph}>{paragraph}</p>
                ))}
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
