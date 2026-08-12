import "./globals.css";
import Link from "next/link";

export const metadata = {
  title: "Lotes Dashboard",
  description: "Visualização e relatórios dos lotes do DynamoDB",
};

export default function RootLayout({ children }) {
  return (
    <html lang="pt-BR">
      <body className="min-h-screen text-slate-800">
        <nav className="border-b border-slate-200 bg-white">
          <div className="mx-auto flex max-w-6xl gap-4 px-6 py-3 text-sm">
            <Link href="/" className="font-medium hover:text-sky-600">
              Lotes
            </Link>
            <Link href="/orfaos" className="font-medium hover:text-sky-600">
              Boletos órfãos
            </Link>
          </div>
        </nav>
        {children}
      </body>
    </html>
  );
}
