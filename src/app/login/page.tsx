import Image from "next/image";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <main className="login">
      <Image src="/icons/icon-192.png" alt="" width={96} height={96} style={{ borderRadius: 22 }} priority />
      <h1>DearDiary</h1>
      <p>Connect your Google account once. Photos and videos are saved to Google Photos, everything else to your Google Drive.</p>
      {error && <p className="error">{error}</p>}
      <a className="save" href="/api/auth/login" style={{ maxWidth: 320, textDecoration: "none", marginTop: 12 }}>
        Connect Google
      </a>
      <p className="muted" style={{ marginTop: 18 }}>You stay connected on this phone for a year.</p>
    </main>
  );
}
