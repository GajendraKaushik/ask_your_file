export function ServerStatusBanner({ isWakingUp }: { isWakingUp: boolean }) {
  if (!isWakingUp) return null;
  return (
    <p
      role="status"
      className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900"
    >
      Waking up the server… the first load after a quiet period can take up to a minute.
    </p>
  );
}
