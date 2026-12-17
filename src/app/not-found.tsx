/** Branded 404: a dead link from the group chat still ends somewhere useful. */
export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col justify-center px-7 sm:mx-auto sm:w-full sm:max-w-xl">
      <p className="label text-chalk-faint">404</p>
      <h1 className="display mt-5 text-[clamp(2.75rem,14vw,3.75rem)]">
        No season <span className="text-flag">here.</span>
      </h1>
      <p className="mt-4 text-[15px] leading-[1.55] text-chalk-dim">
        Wrong link, or a team this league never had.
      </p>
      <a
        href="/"
        className="label mt-8 inline-block self-start text-flag underline underline-offset-4 hover:text-chalk"
      >
        Make yours →
      </a>
    </main>
  );
}
