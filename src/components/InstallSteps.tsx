const steps = [
  {
    title: 'Unduh APK',
    description: 'Simpan berkas APK terbaru dari GitHub Releases repo Dengerin.',
  },
  {
    title: 'Izinkan pemasangan',
    description: 'Saat diminta, aktifkan izin pemasangan dari browser.',
  },
  {
    title: 'Buka Dengerin',
    description: 'Pembaruan berikutnya otomatis langsung dari dalam aplikasi.',
  },
]

export default function InstallSteps() {
  return (
    <div className="grid gap-4 md:grid-cols-3">
      {steps.map((step, index) => (
        <div key={step.title} className="rounded-3xl bg-panel p-6 sm:p-7">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-elevated text-xs font-extrabold text-secondary">
            {index + 1}
          </span>
          <h3 className="mt-5 text-base font-extrabold tracking-[-0.02em]">{step.title}</h3>
          <p className="mt-2 text-sm leading-relaxed text-secondary">{step.description}</p>
        </div>
      ))}
    </div>
  )
}
